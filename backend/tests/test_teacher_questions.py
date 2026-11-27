import pytest
from test_classroom import env, make_class

def test_teacher_question_feed_mcq_and_multimodal(env):
    c, use, users = env
    
    # 1. Teacher feeds an MCQ question (CBT only)
    mcq_data = {
        "stem": "In event-driven microservices, what mechanism guarantees at-least-once message delivery?",
        "questionType": "Multiple Choice (MCQ)",
        "options": ["Transactional Outbox Pattern", "Direct REST Call", "Local In-Memory Queue", "Two-Phase Commit only"],
        "correctAnswer": 0,
        "explanation": "The Transactional Outbox pattern guarantees message persistence within the local database transaction.",
        "difficulty": "Medium",
        "dimension": "Distributed Systems",
        "oralWrittenReady": False,
        "readTimeSeconds": 45,
        "verbalTimeSeconds": 90,
        "targetCareer": "Global"
    }
    r = use("teacher").post("/api/staff/questions/feed", json=mcq_data)
    assert r.status_code in (200, 201), r.text
    res = r.json()
    assert res["ok"] is True
    assert res["isAblReady"] is False
    qid = res["questionId"]

    # Verify in DB: question exists with teacher's institution_id
    q_row = c.execute("SELECT * FROM celtm.questions WHERE id = %s", (qid,)).fetchone()
    assert q_row is not None
    assert str(q_row["institution_id"]) == str(users["teacher"]["institution_id"])

    # 2. Teacher feeds a Non-MCQ question (Short Answer -> Oral Defense & CELTM Write ready)
    short_data = {
        "stem": "Explain how the Raft consensus algorithm handles leader election split votes.",
        "questionType": "Short Answer (Deterministic)",
        "options": [],
        "correctAnswer": "Randomized election timeouts|Random election timer",
        "explanation": "Randomized election timeouts reduce the likelihood of split votes by staggering candidate restarts.",
        "difficulty": "Hard",
        "dimension": "Distributed Systems",
        "oralWrittenReady": True,
        "readTimeSeconds": 30,
        "verbalTimeSeconds": 75,
        "targetCareer": "Backend Systems Architect"
    }
    r2 = use("teacher").post("/api/staff/questions/feed", json=short_data)
    assert r2.status_code in (200, 201), r2.text
    res2 = r2.json()
    assert res2["ok"] is True
    assert res2["isAblReady"] is True
    qid2 = res2["questionId"]

    # Verify in DB: abl_scenarios contains the ingested scenario
    abl_row = c.execute(
        "SELECT * FROM celtm.abl_scenarios WHERE scenario_context = %s",
        (short_data["stem"],)
    ).fetchone()
    assert abl_row is not None
    assert abl_row["read_time_seconds"] == 30
    assert abl_row["verbal_time_seconds"] == 75
    assert "raft" in abl_row["scenario_context"].lower()

    # 3. Student cannot access staff question feeding endpoint
    r_student = use("student").post("/api/staff/questions/feed", json=mcq_data)
    assert r_student.status_code == 403

def test_teacher_question_sql_batch_execution(env):
    c, use, users = env
    
    sql_batch = f"""
    BEGIN;
    INSERT INTO celtm.questions (id, institution_id, sample_key)
    VALUES (gen_random_uuid(), '{users["teacher"]["institution_id"]}', 'inst_batch_test_1')
    ON CONFLICT (sample_key) DO NOTHING;
    COMMIT;
    """
    r = use("teacher").post("/api/staff/questions/sql", json={"sqlText": sql_batch})
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["ok"] is True

    # Student cannot run raw SQL
    r_student = use("student").post("/api/staff/questions/sql", json={"sqlText": sql_batch})
    assert r_student.status_code == 403
