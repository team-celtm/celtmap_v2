from uuid import uuid4
from io import BytesIO
from pypdf import PdfReader
from test_classroom import env
from test_portal import unlock
from app import auth, platform, ai_guidance


def test_guidance_schema_constrains_references_and_rejects_unknown_ids(monkeypatch):
    import json
    import pytest
    payload={'practice':[{'id':'exercise-one'}],'evidence':[{'id':'evidence-one'}]}
    content={'summary':'Practice the missing API reasoning skills next.','recommendations':[{'exerciseId':'exercise-one','reason':'Review retry handling.'}],'evidenceInsights':[]}
    def response(system,data,schema):
        assert schema['$defs']['Recommendation']['properties']['exerciseId']['enum']==['exercise-one']
        assert schema['$defs']['EvidenceInsight']['properties']['evidenceId']['enum']==['evidence-one']
        return json.dumps(content)
    monkeypatch.setattr(ai_guidance,'request_json',response)
    assert ai_guidance.generate(payload)['recommendations'][0]['exerciseId']=='exercise-one'
    content['recommendations'][0]['exerciseId']='invented-record'
    with pytest.raises(ValueError,match='unknown record'):
        ai_guidance.generate(payload)


def test_passport_pdf_is_private_and_contains_real_readings(env):
    c, use, users = env
    assert use("student").get("/api/passport").status_code == 403
    unlock(env)
    response = use("student").get("/api/passport")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF-")
    text = " ".join(
        p.extract_text() for p in PdfReader(BytesIO(response.content)).pages
    )
    assert (
        "Skill Passport" in text and "student" in text and "Capability readings" in text
    )
    assert "outsider" not in text
    assert use("student").get("/api/passport?format=json").json()["name"] == "student"


def test_separate_platform_session_and_staff_activation(env, monkeypatch):
    c, use, users = env
    client = use("admin")
    assert client.get("/api/super-admin/workspace").status_code == 401
    email = f"{uuid4()}@example.invalid"
    owner = {"id": str(uuid4()), "email": email, "email_confirmed_at": "2026-01-01"}

    def provider(method, path, **kwargs):
        if path == "user":
            return owner
        if path.startswith("signup"):
            return {}
        return {
            "user": owner,
            "access_token": "platform-test-token",
            "refresh_token": "platform-refresh-token",
        }

    monkeypatch.setattr(platform, "provider", provider)
    assert (
        client.post(
            "/api/super-admin/login",
            json={"email": email, "password": "test-password-only"},
        ).status_code
        == 403
    )
    c.execute("INSERT INTO platform_admins(email) VALUES(%s)", (email,))
    response = client.post(
        "/api/super-admin/login",
        json={"email": email, "password": "test-password-only"},
    )
    assert response.status_code == 200
    cookies = ";".join(response.headers.get_list("set-cookie"))
    assert (
        "celtm_platform_access" in cookies
        and "celtm_access=" not in cookies
        and "HttpOnly" in cookies
    )
    assert client.get("/api/super-admin/workspace").status_code == 200
    iid = client.post(
        "/api/super-admin/institutions", json={"name": "Platform managed test"}
    ).json()["id"]
    staff_email = f"{uuid4()}@example.invalid"
    result = client.post(
        "/api/super-admin/staff",
        json={"email": staff_email, "institutionId": iid, "role": "teacher"},
    )
    assert result.status_code == 201, result.text
    token = result.json()["activationPath"].split("token=")[1]
    assert (
        client.post(
            "/api/auth/signup",
            json={
                "email": staff_email,
                "password": "test-password-only",
                "institutionId": iid,
            },
        ).status_code
        == 403
    )
    body = {"token": token, "password": "test-password-only", "name": "Test teacher"}
    assert client.post("/api/staff/activate", json=body).status_code == 200
    assert client.post("/api/staff/activate", json=body).status_code == 400
    assert (
        use("teacher")
        .post(
            "/api/staff-access",
            json={
                "email": f"{uuid4()}@example.invalid",
                "institutionId": str(users["teacher"]["institution_id"]),
                "role": "teacher",
            },
        )
        .status_code
        == 403
    )
    assert (
        use("admin")
        .post(
            "/api/staff-access",
            json={
                "email": f"{uuid4()}@example.invalid",
                "institutionId": iid,
                "role": "teacher",
            },
        )
        .status_code
        == 403
    )
    result = use("admin").post(
        "/api/staff-access",
        json={
            "email": f"{uuid4()}@example.invalid",
            "institutionId": str(users["admin"]["institution_id"]),
            "role": "teacher",
        },
    )
    assert result.status_code == 201
    token = result.json()["activationPath"].split("token=")[1]
    c.execute("UPDATE staff_activations SET expires_at=now()-interval '1 second'")
    assert (
        client.post("/api/staff/activate", json={**body, "token": token}).status_code
        == 400
    )
    assert client.post("/api/super-admin/logout").status_code == 200
    assert client.get("/api/super-admin/workspace").status_code == 401


def test_ai_cache_invalidates_without_changing_scores(env, monkeypatch):
    c, use, users = env
    unlock(env)
    monkeypatch.setenv("AI_ENABLED", "true")
    calls = []

    def generate(payload):
        calls.append(payload)
        return {
            "summary": "Review retry safety using your existing API evidence.",
            "recommendations": [],
            "evidenceInsights": [],
        }

    monkeypatch.setattr(ai_guidance, "generate", generate)
    before = use("student").get("/api/learner").json()["fit"]
    assert use("student").post("/api/ai/guidance").json()["status"] == "pending"
    cached = use("student").post("/api/ai/guidance").json()
    assert cached["status"] == "ready" and len(calls) == 1
    assert use("student").get("/api/learner").json()["fit"] == before
    assert "email" not in calls[0] and "name" not in calls[0]
    use("student").patch("/api/profile", json={"careerId": "appeng"})
    c.execute("UPDATE ai_guidance SET updated_at=now()-interval '20 seconds'")
    assert use("student").post("/api/ai/guidance").json()["status"] == "pending"
    assert len(calls) == 2
    # Provider outages do not break the portal or invent guidance.
    c.execute(
        "UPDATE ai_guidance SET status='failed',updated_at=now()-interval '11 minutes'"
    )
    monkeypatch.setattr(
        ai_guidance,
        "generate",
        lambda _: (_ for _ in ()).throw(ValueError("test outage")),
    )
    use("student").post("/api/ai/guidance")
    assert use("student").post("/api/ai/guidance").json()["status"] == "failed"
    assert use("student").get("/api/learner").status_code == 200


def test_ai_questions_are_drafts_with_authorization_and_rate_limit(env, monkeypatch):
    import json

    c, use, users = env
    monkeypatch.setenv("AI_ENABLED", "true")
    sample = {
        "stem": "An API retries a write after a connection timeout. Which design prevents duplicate records while preserving authorization?",
        "options": [
            "Use a scoped idempotency key and unique constraint",
            "Retry without a key",
            "Disable permission checks",
            "Trust browser timestamps",
        ],
        "correct": 0,
        "explanation": "A scoped idempotency key and unique constraint make retries safe while maintaining permission checks. The other options either duplicate work or weaken authorization.",
    }
    monkeypatch.setattr(ai_guidance, "request_json", lambda *args: json.dumps(sample))
    body = {"dimension": "sys", "topic": "API retries", "difficulty": "Medium"}
    assert use("student").post("/api/ai/question-draft", json=body).status_code == 403
    before = c.execute("SELECT count(*) n FROM question_versions").fetchone()["n"]
    result = use("teacher").post("/api/ai/question-draft", json=body)
    assert result.status_code == 200, result.text
    assert "teacher validation" in result.json()["provenance"]
    assert (
        c.execute("SELECT count(*) n FROM question_versions").fetchone()["n"] == before
    )
    assert use("teacher").post("/api/ai/question-draft", json=body).status_code == 429
    assert (
        use("teacher").post("/api/staff/questions", json=result.json()).status_code
        == 201
    )
    assert (
        c.execute(
            "SELECT status FROM question_versions WHERE stem=%s", (sample["stem"],)
        ).fetchone()["status"]
        == "draft"
    )


def test_staff_login_cannot_fall_back_to_student_or_promote_admins(env,monkeypatch):
    c,use,users=env
    identity=dict(users['teacher'])
    def provider(*args,**kwargs):
        return {'user':{'id':str(identity['id']),'email':identity['email'],'email_confirmed_at':'2026-01-01'},'access_token':'test-access','refresh_token':'test-refresh'}
    monkeypatch.setattr(auth,'provider',provider)
    client=use('student')
    credentials={'email':identity['email'],'password':'test-password-only'}
    assert client.post('/api/auth/login',json=credentials).status_code==403
    assert client.post('/api/auth/login',json={**credentials,'portal':'staff'}).status_code==200
    identity.update(users['student'])
    assert client.post('/api/auth/login',json={**credentials,'portal':'staff'}).status_code==403
    assert use('admin').post('/api/account-invites',json={'email':f'{uuid4()}@example.invalid','role':'admin'}).status_code==403
    assert use('admin').post('/api/staff-access',json={'email':users['admin']['email'],'institutionId':str(users['admin']['institution_id']),'role':'teacher'}).status_code==403
