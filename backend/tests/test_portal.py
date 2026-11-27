from uuid import uuid4
from hashlib import sha256
from test_classroom import env, make_class
from app import auth
from app.config import PUBLIC_APP_URL


def unlock(env, label="student"):
    c, use, users = env
    r = use(label).patch("/api/profile", json={"careerId": "software"})
    assert r.status_code == 200, r.text
    r = use(label).post(
        "/api/evidence",
        json={
            "kind": "resume",
            "title": "Test resume",
            "body": "I built a Python API and SQL database project with testing and deployment documentation.",
        },
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_atomic_submission_and_scoped_extension(env):
    c,use,users=env
    cid=make_class(env)
    unlock(env)
    qids=[str(r['id']) for r in c.execute("SELECT v.id FROM question_versions v JOIN questions q ON q.id=v.question_id WHERE q.sample_key IS NOT NULL AND v.dimension='sys' AND v.status='approved' LIMIT 3").fetchall()]
    response=use('admin').post('/api/staff/assessments',json={'title':'Atomic submission test','classId':str(cid),'dimension':'sys','questionIds':qids,'durationMinutes':10,'attemptLimit':2,'feedbackReleased':True})
    assert response.status_code==201,response.text
    aid=response.json()['id']
    attempt=use('student').post(f'/api/assessments/{aid}/start').json()
    tid=attempt['id']
    assert use('outsider').post(f'/api/staff/attempts/{tid}/extend',json={'minutes':5,'reason':'Authorized connectivity interruption'}).status_code==404
    assert use('student').post(f'/api/staff/attempts/{tid}/extend',json={'minutes':5,'reason':'Trying to extend own time'}).status_code==403
    assert use('teacher').post(f'/api/staff/attempts/{tid}/extend',json={'minutes':5,'reason':'Authorized connectivity interruption'}).status_code==200
    assert use('student').get(f'/api/attempts/{tid}').json()['deadline']>attempt['deadline']
    snapshot=c.execute('SELECT snapshot FROM attempts WHERE id=%s',(tid,)).fetchone()['snapshot']
    answers={q['id']:q['correct'] for q in snapshot}
    bad=use('student').post(f'/api/attempts/{tid}/submit',json={'answers':{'not-a-question':0}})
    assert bad.status_code==422
    # No preceding autosave is needed: final choices and grading commit together.
    result=use('student').post(f'/api/attempts/{tid}/submit',json={'answers':answers})
    assert result.status_code==200,result.text
    assert result.json()['score']==100 and result.json()['answers']==answers
    assert use('student').post(f'/api/attempts/{tid}/submit',json={'answers':{}}).json()['answers']==answers
    assert use('teacher').post(f'/api/staff/attempts/{tid}/extend',json={'minutes':5,'reason':'Cannot extend submitted work'}).status_code==409
    learner=use('student').get('/api/learner').json()
    staff=use('admin').get('/api/staff/portal').json()
    student=next(s for s in staff['students'] if s['id']==str(users['student']['id']))
    assert student['fit']==learner['fit'] and student['dimensions']==learner['dimensions']
    tid=use('student').post(f'/api/assessments/{aid}/start').json()['id']
    c.execute("UPDATE attempts SET deadline=now()-interval '1 second' WHERE id=%s",(tid,))
    late=use('student').post(f'/api/attempts/{tid}/submit',json={'answers':answers}).json()
    assert late['status']=='expired' and late['answers']=={} and late['score']==0


def test_onboarding_gate_persistence_and_institution_scope(env):
    c, use, users = env
    r = use("student").get("/api/learner")
    assert r.status_code == 200, r.text
    assert not r.json()["unlocked"] and not r.json()["assessments"]
    aid = c.execute(
        "SELECT id FROM assessments WHERE sample_key='sample-assessment-1'"
    ).fetchone()["id"]
    assert use("student").post(f"/api/assessments/{aid}/start").status_code == 403
    eid = unlock(env)
    data = use("student").get("/api/learner").json()
    assert (
        data["unlocked"]
        and len(data["assessments"]) == 5
        and len(data["practice"]) == 5
    )
    assert all(d["score"] is None for d in data["dimensions"])
    assert use("student").get("/api/learner").json()["unlocked"]
    assert (
        use("student")
        .patch(
            "/api/profile",
            json={"institutionId": str(users["outsider"]["institution_id"])},
        )
        .status_code
        == 409
    )
    assert use("peer").delete(f"/api/evidence/{eid}").status_code == 404
    assert use("student").delete(f"/api/evidence/{eid}").status_code == 200
    assert not use("student").get("/api/learner").json()["unlocked"]


def test_attempt_keys_autosave_grading_expiry_and_idempotency(env):
    c, use, users = env
    unlock(env)
    unlock(env, "peer")
    aid = c.execute(
        "SELECT id FROM assessments WHERE sample_key='sample-assessment-1'"
    ).fetchone()["id"]
    response = use("student").post(f"/api/assessments/{aid}/start")
    assert response.status_code == 200, response.text
    attempt = response.json()
    tid = attempt["id"]
    assert len(attempt["questions"]) == 3
    assert all(
        "correct" not in q and "explanation" not in q for q in attempt["questions"]
    )
    assert use("student").post(f"/api/assessments/{aid}/start").json()["id"] == tid
    assert use("peer").get(f"/api/attempts/{tid}").status_code == 404
    snapshot = c.execute(
        "SELECT snapshot FROM attempts WHERE id=%s", (tid,)
    ).fetchone()["snapshot"]
    answers = {q["id"]: q["correct"] for q in snapshot}
    r = use("student").post(f"/api/attempts/{tid}/answers", json={"answers": answers})
    assert r.status_code == 200, r.text
    assert use("student").get(f"/api/attempts/{tid}").json()["answers"] == answers
    assert use("student").post(f"/api/attempts/{tid}/submit").json()["score"] == 100
    assert use("student").post(f"/api/attempts/{tid}/submit").json()["score"] == 100
    r = use("student").post(
        f"/api/attempts/{tid}/answers",
        json={"answers": {q["id"]: (q["correct"] + 1) % 4 for q in snapshot}},
    )
    assert r.json()["score"] == 100 and r.json()["answers"] == answers
    data = use("student").get("/api/learner").json()
    assert next(d for d in data["dimensions"] if d["id"] == "sys")["score"] == 100
    tid = use("student").post(f"/api/assessments/{aid}/start").json()["id"]
    c.execute(
        "UPDATE attempts SET deadline=now()-interval '1 second' WHERE id=%s", (tid,)
    )
    r = use("student").post(f"/api/attempts/{tid}/answers", json={"answers": answers})
    assert (
        r.json()["status"] == "expired"
        and r.json()["score"] == 0
        and r.json()["answers"] == {}
    )
    assert (
        c.execute("SELECT status FROM attempts WHERE id=%s", (tid,)).fetchone()[
            "status"
        ]
        == "expired"
    )


def test_practice_requires_review_and_publications_are_real(env):
    c, use, users = env
    make_class(env)
    unlock(env)
    data = use("student").get("/api/learner").json()
    eid = data["practice"][0]["id"]
    r = use("student").post(
        f"/api/practice/{eid}/submissions",
        json={
            "body": "A real test response long enough to require review before any score is assigned.",
            "requestId": str(uuid4()),
        },
    )
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    assert all(
        d["score"] is None
        for d in use("student").get("/api/learner").json()["dimensions"]
    )
    assert (
        use("outsider")
        .post(
            f"/api/staff/practice/{sid}/review",
            json={"score": 80, "feedback": "Good reasoning"},
        )
        .status_code
        == 404
    )
    r = use("teacher").post(
        f"/api/staff/practice/{sid}/review",
        json={"score": 80, "feedback": "Good reasoning"},
    )
    assert r.status_code == 200, r.text
    assert any(
        d["score"] == 80
        for d in use("student").get("/api/learner").json()["dimensions"]
    )
    r = use("admin").post(
        "/api/staff/publications",
        json={
            "kind": "briefing",
            "title": "Test update",
            "body": "An actual institution update created by this test.",
        },
    )
    assert r.status_code == 201, r.text
    assert (
        use("student").post(f"/api/publications/{r.json()['id']}/save").status_code
        == 200
    )
    assert use("student").get("/api/learner").json()["publications"][0]["saved"]
    assert use("peer").get("/api/staff/portal").status_code == 403
    assert use("teacher").get("/api/staff/portal").status_code == 200


def test_question_duplicates_review_and_seb_request_validation(env):
    c, use, users = env
    cid = make_class(env)
    unlock(env)
    body = {
        "stem": f"A unique scenario {uuid4()} asks which operation is atomic and authorized?",
        "dimension": "sys",
        "options": [
            "Atomic check and write",
            "Separate reads",
            "No authorization",
            "Client filtering",
        ],
        "correct": 0,
        "explanation": "The operation must validate access and update state atomically.",
        "provenance": "Authored for integration test",
        "difficulty": "Medium",
    }
    r = use("teacher").post("/api/staff/questions", json=body)
    assert r.status_code == 201, r.text
    vid = r.json()["id"]
    assert use("teacher").post("/api/staff/questions", json=body).status_code == 409
    assert (
        use("teacher")
        .post(f"/api/staff/question-versions/{vid}/status", json={"status": "approved"})
        .status_code
        == 403
    )
    assert (
        use("admin")
        .post(f"/api/staff/question-versions/{vid}/status", json={"status": "approved"})
        .status_code
        == 200
    )
    r = use("teacher").post(
        "/api/staff/assessments",
        json={
            "title": "Restricted test",
            "classId": cid,
            "dimension": "sys",
            "questionIds": [vid],
            "mode": "seb",
            "sebKey": "a" * 64,
        },
    )
    assert r.status_code == 201, r.text
    aid = r.json()["id"]
    path = f"/api/assessments/{aid}/start"
    assert use("student").post(path).status_code == 403
    digest = sha256((PUBLIC_APP_URL + path + "a" * 64).encode()).hexdigest()
    r = use("student").post(path, headers={"X-SafeExamBrowser-RequestHash": digest})
    assert r.status_code == 200, r.text
    tid = r.json()["id"]
    path = f"/api/attempts/{tid}/submit"
    digest = sha256((PUBLIC_APP_URL + path + "a" * 64).encode()).hexdigest()
    r = use("student").post(path, headers={"X-SafeExamBrowser-RequestHash": digest})
    assert r.status_code == 200, r.text
    assert r.json()["score"] is None and not r.json()["feedbackReleased"]
    assert (
        use("teacher").post(f"/api/staff/assessments/{aid}/release").status_code == 200
    )
    assert use("student").get(f"/api/attempts/{tid}").json()["score"] == 0


def test_signup_institution_is_validated_and_only_assigned_once(env, monkeypatch):
    c, use, users = env
    calls = []
    monkeypatch.setattr(
        auth, "provider", lambda *args, **kwargs: calls.append(kwargs) or {}
    )
    assert (
        use("student")
        .post(
            "/api/auth/signup",
            json={"email": "new@example.invalid", "password": "test-password"},
        )
        .status_code
        == 422
    )
    inst = str(users["admin"]["institution_id"])
    assert (
        use("student")
        .post(
            "/api/auth/signup",
            json={
                "email": "new@example.invalid",
                "password": "test-password",
                "institutionId": inst,
            },
        )
        .status_code
        == 200
    )
    assert calls[-1]["body"]["data"]["institution_id"] == inst
    user = {
        "id": str(uuid4()),
        "email": f"{uuid4()}@example.invalid",
        "email_confirmed_at": "2026-01-01T00:00:00Z",
        "user_metadata": {"institution_id": inst, "role": "admin"},
    }
    p = auth.ensure_profile(user)
    assert p["role"] == "student" and str(p["institution_id"]) == inst
    user["user_metadata"]["institution_id"] = str(users["outsider"]["institution_id"])
    assert str(auth.ensure_profile(user)["institution_id"]) == inst
