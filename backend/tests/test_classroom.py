"""Integration tests use the configured Postgres DB, with all test rows rolled back."""

from contextlib import contextmanager
from uuid import uuid4
import pytest
import psycopg
from psycopg.rows import dict_row
from fastapi.testclient import TestClient
from fastapi import HTTPException
from app import auth, workflows, views, main, learner, assessments, staff_portal, platform, ai_guidance, seb, abl
from app.config import DATABASE_URL


@pytest.fixture
def env(monkeypatch):
    monkeypatch.setenv("AI_ENABLED","false")
    monkeypatch.setattr(platform,"send_staff_invite_email",lambda **kwargs:{"sent":False,"message":"Email disabled in rollback tests."})
    c = psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=15)
    c.execute("SET search_path TO celtm,public")

    @contextmanager
    def tx():
        with c.transaction():
            yield c

    for module in (auth, workflows, views, main, learner, assessments, staff_portal, platform, ai_guidance, seb, abl):
        monkeypatch.setattr(module, "transaction", tx)
    inst = c.execute(
        "INSERT INTO institutions(name) VALUES('Rollback test') RETURNING id"
    ).fetchone()["id"]
    other = c.execute(
        "INSERT INTO institutions(name) VALUES('Other rollback test') RETURNING id"
    ).fetchone()["id"]
    users = {}
    for label, role, iid in [
        ("admin", "admin", inst),
        ("teacher", "teacher", inst),
        ("student", "student", inst),
        ("peer", "student", inst),
        ("outsider", "admin", other),
    ]:
        uid = uuid4()
        users[label] = c.execute(
            "INSERT INTO profiles(id,email,name,institution_id,role) VALUES(%s,%s,%s,%s,%s) RETURNING *",
            (uid, f"{uid}@example.invalid", label, iid, role),
        ).fetchone()
    actor = {"user": users["admin"]}
    main.app.dependency_overrides[auth.current_user] = lambda: actor["user"]
    client = TestClient(main.app, headers={"Origin": "http://localhost:5173"})

    def as_user(label):
        actor["user"] = users[label]
        return client

    try:
        yield c, as_user, users
    finally:
        main.app.dependency_overrides.clear()
        client.close()
        c.rollback()
        c.close()


def make_class(env):
    c, use, users = env
    r = use("admin").post("/api/classes", json={"name": "Test", "code": str(uuid4())})
    assert r.status_code == 201, r.text
    cid = r.json()["id"]
    for label in ["teacher", "student", "peer"]:
        r = use("admin").post(
            f"/api/classes/{cid}/members", json={"email": users[label]["email"]}
        )
        assert r.status_code == 200, r.text
    return cid


def make_assignment(env, cid, **extra):
    c, use, users = env
    for label in ("student", "peer"):
        c.execute(
            "UPDATE profiles SET career_id='software' WHERE id=%s",
            (users[label]["id"],),
        )
        c.execute(
            "INSERT INTO evidence(student_id,kind,title,body,fingerprint) VALUES(%s,'resume','Test evidence','Database testing and delivery experience for classroom access.',%s)",
            (users[label]["id"], str(uuid4())),
        )
    skill = use("teacher").post("/api/skills", json={"name": str(uuid4())}).json()["id"]
    body = {
        "classId": cid,
        "title": "Explain transactions",
        "instructions": "Show reasoning",
        "submissionFormat": "text",
        "maxScore": 100,
        "rubric": [{"criterion": "Reasoning", "maxPts": 100, "skillId": skill}],
        **extra,
    }
    r = use("teacher").post("/api/assignments", json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"], skill


def test_grade_recommendation_revision_and_scope(env):
    c, use, users = env
    cid = make_class(env)
    aid, skill = make_assignment(env, cid)
    skillname = c.execute("SELECT name FROM skills WHERE id=%s", (skill,)).fetchone()[
        "name"
    ]
    r = use("teacher").post(
        "/api/materials",
        json={
            "title": "Transactions notes",
            "sharedClassIds": [cid],
            "targetSkill": skillname,
            "url": "https://example.org/notes",
        },
    )
    assert r.status_code == 201, r.text
    assert use("outsider").post(f"/api/assignments/{aid}/publish").status_code == 404
    assert (
        use("student").post("/api/classes", json={"name": "x", "code": "x"}).status_code
        == 403
    )
    body = {
        "submissionType": "text",
        "submissionContent": "My reasoning",
        "requestId": str(uuid4()),
    }
    r = use("student").post(f"/api/assignments/{aid}/submissions", json=body)
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    assert (
        use("student")
        .post(f"/api/assignments/{aid}/submissions", json=body)
        .json()["id"]
        == sid
    )
    assert not use("peer").get("/api/workspace").json()["submissions"]
    grade = {
        "criterionScores": {"Reasoning": 50},
        "feedback": "Revise isolation levels",
    }
    assert (
        use("student").post(f"/api/submissions/{sid}/evaluate", json=grade).status_code
        == 403
    )
    assert (
        use("teacher")
        .post(
            f"/api/submissions/{sid}/evaluate",
            json={**grade, "criterionScores": {"Reasoning": 101}},
        )
        .status_code
        == 422
    )
    r = use("teacher").post(f"/api/submissions/{sid}/evaluate", json=grade)
    assert r.status_code == 200, r.text
    eid = r.json()["id"]
    assert (
        use("teacher").post(f"/api/submissions/{sid}/evaluate", json=grade).json()["id"]
        == eid
    )
    teacher = use("teacher").get("/api/workspace")
    assert teacher.status_code == 200, teacher.text
    rec = teacher.json()["recommendations"][0]
    assert use("student").get("/api/workspace").json()["recommendations"] == []
    assert (
        use("teacher")
        .post(f"/api/recommendations/{rec['id']}/decision", json={"status": "approved"})
        .status_code
        == 200
    )
    student = use("student").get("/api/workspace").json()
    assert (
        len(student["recommendations"]) == 1 and len(student["skillObservations"]) == 1
    )
    body["requestId"] = str(uuid4())
    assert (
        use("student")
        .post(f"/api/assignments/{aid}/submissions", json=body)
        .json()["version"]
        == 2
    )
    assert (
        use("teacher").post(f"/api/submissions/{sid}/evaluate", json=grade).status_code
        == 409
    )
    student = use("student").get("/api/workspace").json()
    assert not student["recommendations"] and not student["skillObservations"]


def test_deadlines_drafts_file_privacy(env):
    c, use, users = env
    cid = make_class(env)
    aid, _ = make_assignment(
        env, cid, dueDate="2020-01-01T00:00:00Z", latePolicy="reject"
    )
    body = {
        "submissionType": "text",
        "submissionContent": "Late",
        "requestId": str(uuid4()),
    }
    assert (
        use("student")
        .post(f"/api/assignments/{aid}/submissions", json=body)
        .status_code
        == 409
    )
    draft, _ = make_assignment(env, cid, status="draft")
    assert (
        use("student")
        .post(f"/api/assignments/{draft}/submissions", json=body)
        .status_code
        == 404
    )
    aid, _ = make_assignment(env, cid, submissionFormat="file")
    f = use("student").post(
        "/api/files",
        files={"file": ("answer.txt", b"private student answer", "text/plain")},
    )
    assert f.status_code == 201, f.text
    fid = f.json()["id"]
    assert use("teacher").get(f"/api/files/{fid}").status_code == 403
    r = use("student").post(
        f"/api/assignments/{aid}/submissions",
        json={"submissionType": "file", "fileId": fid, "requestId": str(uuid4())},
    )
    assert r.status_code == 201, r.text
    assert use("teacher").get(f"/api/files/{fid}").content == b"private student answer"
    assert use("peer").get(f"/api/files/{fid}").status_code == 403
    assert use("outsider").get(f"/api/files/{fid}").status_code == 403
    assert (
        use("student")
        .post("/api/files", files={"file": ("bad.pdf", b"not pdf", "application/pdf")})
        .status_code
        == 422
    )


def test_verified_email_invite_and_no_metadata_escalation(env):
    c, use, users = env
    email = f"{uuid4()}@example.invalid"
    uid = uuid4()
    r = use("admin").post(
        "/api/account-invites", json={"email": email, "role": "teacher"}
    )
    assert r.status_code == 200, r.text
    data = {
        "id": str(uid),
        "email": email,
        "user_metadata": {"role": "admin", "name": "Verified teacher"},
    }
    with pytest.raises(HTTPException):
        auth.ensure_profile(data)
    p = auth.ensure_profile({**data, "email_confirmed_at": "2026-01-01T00:00:00Z"})
    assert (
        p["role"] == "teacher"
        and p["institution_id"] == users["admin"]["institution_id"]
    )
    p = auth.ensure_profile(
        {
            "id": str(uuid4()),
            "email": f"{uuid4()}@example.invalid",
            "email_confirmed_at": "2026-01-01T00:00:00Z",
            "user_metadata": {"role": "admin"},
        }
    )
    assert p["role"] == "student" and p["institution_id"] is None


def test_origin_and_unauthenticated_boundary(env):
    c, use, users = env
    assert (
        use("admin")
        .post(
            "/api/classes",
            json={"name": "Bad", "code": "Bad"},
            headers={"Origin": "https://other.example"},
        )
        .status_code
        == 403
    )
    main.app.dependency_overrides.clear()
    assert use("student").get("/api/workspace").status_code == 401
    assert use("student").get("/api/health").json()["database"] == "connected"
    rows = c.execute(
        "SELECT relname,relrowsecurity FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='celtm' AND relkind='r'"
    ).fetchall()
    assert rows and all(r["relrowsecurity"] for r in rows)
    assert not c.execute(
        "SELECT has_schema_privilege('anon','celtm','USAGE') allowed"
    ).fetchone()["allowed"]


def test_auth_cookies_and_signup_payload(env, monkeypatch):
    c, use, users = env
    seen = []
    uid = uuid4()
    email = f"{uid}@example.invalid"

    def fake_provider(method, path, **kwargs):
        seen.append((method, path, kwargs))
        return {
            "user": {
                "id": str(uid),
                "email": email,
                "email_confirmed_at": "2026-01-01T00:00:00Z",
                "user_metadata": {"name": "Test", "role": "admin"},
            },
            "access_token": "test-access",
            "refresh_token": "test-refresh",
            "expires_in": 3600,
        }

    monkeypatch.setattr(auth, "provider", fake_provider)
    client = use("student")
    response = client.post(
        "/api/auth/login", json={"email": email, "password": "test-password-only"}
    )
    assert response.status_code == 200, response.text
    assert response.json()["role"] == "student"
    assert "access_token" not in response.json()
    cookies = response.headers.get_list("set-cookie")
    assert len(cookies) == 2 and all(
        "HttpOnly" in cookie and "SameSite=lax" in cookie for cookie in cookies
    )
    response = client.post(
        "/api/auth/signup",
        json={
            "email": email,
            "password": "test-password-only",
            "name": "Name",
            "role": "admin",
            "institutionId": str(users["admin"]["institution_id"]),
        },
    )
    assert response.status_code == 200
    assert seen[-1][2]["body"]["data"] == {
        "name": "Name",
        "institution_id": str(users["admin"]["institution_id"]),
    }
    response = client.post("/api/auth/logout")
    assert response.status_code == 200 and not client.cookies.get("celtm_access")
