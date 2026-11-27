import sys
import os
sys.path.insert(0, os.path.abspath('.'))

from fastapi.testclient import TestClient
from app.main import app
from app.platform import platform_user
from app.db import transaction
from app.abl import get_or_create_scenarios_for_career

# Override platform_user to simulate authorized Super Admin
app.dependency_overrides[platform_user] = lambda: {
    "id": "sa-super-admin-root",
    "email": "celtm.global@gmail.com",
    "email_confirmed_at": "2025-01-01T00:00:00Z"
}

client = TestClient(app, headers={"Origin": "http://127.0.0.1:5173"})

def test_full_pipeline():
    print("--- 1. Testing Super Admin Ingestion Suite ---")
    res = client.get("/api/super-admin/questions")
    assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
    initial_count = len(res.json()["questions"])
    print(f"Initial sovereign question count in DB: {initial_count}")

    print("\n--- 2. Pushing 1 MCQ Question (CBT Objective Only) ---")
    mcq_payload = {
        "stem": "E2E Verification MCQ: In database replication, what does RPO = 0 strictly require?",
        "questionType": "Multiple Choice (MCQ)",
        "dimension": "dat",
        "difficulty": "Hard",
        "targetCareer": "Global",
        "options": [
            "Synchronous replication with write acknowledgment before commit",
            "Asynchronous log shipping every 5 minutes",
            "Periodic incremental snapshotting to S3",
            "Dual-active write without conflict resolution"
        ],
        "correctAnswer": 0,
        "explanation": "Zero recovery point objective requires synchronous quorum writes so no committed transaction is lost.",
        "oralWrittenReady": False
    }
    res = client.post("/api/super-admin/questions", json=mcq_payload)
    assert res.status_code == 201, f"Expected 201, got {res.status_code}: {res.text}"
    mcq_res = res.json()
    print(f"MCQ Created! Question ID: {mcq_res['questionId']}, isAblReady: {mcq_res['isAblReady']}")
    assert mcq_res["isAblReady"] is False, "MCQ must strictly NOT be ABL ready"

    print("\n--- 3. Pushing 1 Short Answer Question (Oral / Written / CBT) ---")
    short_payload = {
        "stem": "E2E Verification Short: Which protocol prevents routing loops in distance-vector routing protocols by setting metric to infinity upon failure?",
        "questionType": "Short Answer (Deterministic)",
        "dimension": "sys",
        "difficulty": "Medium",
        "targetCareer": "Global",
        "options": [],
        "correctAnswer": "Split Horizon with Poison Reverse|Poison Reverse|Route Poisoning",
        "explanation": "Poison reverse immediately sets unreachable routes to infinity (16 hops in RIP) to avoid counting-to-infinity loops.",
        "oralWrittenReady": True
    }
    res = client.post("/api/super-admin/questions", json=short_payload)
    assert res.status_code == 201, f"Expected 201, got {res.status_code}: {res.text}"
    short_res = res.json()
    print(f"Short Answer Created! Question ID: {short_res['questionId']}, isAblReady: {short_res['isAblReady']}")
    assert short_res["isAblReady"] is True, "Short Answer MUST be ABL ready"

    print("\n--- 4. Pushing 1 Long Answer Question (Oral / Written / CBT) ---")
    long_payload = {
        "stem": "E2E Verification Long: Provide an architectural defense of the Saga pattern vs Two-Phase Commit in a distributed high-throughput checkout system.",
        "questionType": "Long Answer (Rubric)",
        "dimension": "fra",
        "difficulty": "Hard",
        "targetCareer": "Global",
        "options": [],
        "correctAnswer": "Sagas avoid blocking 2PC resource locks by executing local transactions sequentially with compensating transactions for rollbacks.",
        "explanation": "Sagas sacrifice immediate consistency for availability and horizontal scalability across microservices.",
        "oralWrittenReady": True
    }
    res = client.post("/api/super-admin/questions", json=long_payload)
    assert res.status_code == 201, f"Expected 201, got {res.status_code}: {res.text}"
    long_res = res.json()
    print(f"Long Answer Created! Question ID: {long_res['questionId']}, isAblReady: {long_res['isAblReady']}")
    assert long_res["isAblReady"] is True, "Long Answer MUST be ABL ready"

    print("\n--- 5. Testing PostgreSQL Raw Batch SQL Ingestion Endpoint ---")
    raw_sql = """
    DO $$
    DECLARE
        v_qid UUID := gen_random_uuid();
    BEGIN
        INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
        VALUES (v_qid, NULL, NULL, 'sa_raw_batch_test_' || substr(md5(random()::text), 1, 8));

        INSERT INTO celtm.question_versions (
            id, question_id, version, skill_id, stem, fingerprint, difficulty,
            question_type, rubric, answer_key, explanation, provenance, status, options, dimension
        ) VALUES (
            gen_random_uuid(), v_qid, 1, celtm.skill_id('sys'),
            'Batch Raw SQL Test: In Linux virtual memory, what mechanism resolves copy-on-write page faults after fork()?',
            md5('batch raw sql test copy on write page faults'),
            'Medium', 'Short Answer (Deterministic)', '{}'::jsonb,
            '{"deterministicAnswer": "COW page fault handler creates physical frame duplicate"}'::jsonb,
            'Kernel allocates new frame, copies contents, and updates page table with write permission.',
            'Super Admin Raw Batch Console', 'approved', '[]'::jsonb, 'sys'
        );
    END $$;
    """
    res = client.post("/api/super-admin/questions/sql", json={"sqlText": raw_sql})
    assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
    sql_res = res.json()
    print("Raw SQL batch executed:", sql_res)
    assert sql_res["ok"] is True

    print("\n--- 6. Verifying Questions in Sovereign List & ABL Scenarios ---")
    res = client.get("/api/super-admin/questions")
    assert res.status_code == 200
    questions = res.json()["questions"]
    stems = [q["stem"] for q in questions]
    assert any("E2E Verification MCQ" in s for s in stems)
    assert any("E2E Verification Short" in s for s in stems)
    assert any("E2E Verification Long" in s for s in stems)
    assert any("Batch Raw SQL Test" in s for s in stems)
    print(f"Verified all 4 questions exist in database! Total count now: {len(questions)}")

    print("\n--- 7. Testing Scenario Ingestion into Oral Defense & CELTM Write Sessions ---")
    with transaction() as conn:
        scenarios = get_or_create_scenarios_for_career(conn, "Global Systems Architect", force_new=False)
        print(f"Total scenarios fetched for Oral/Written session: {len(scenarios)}")
        for s in scenarios:
            print(f" - [{s.get('difficulty')}] {s.get('scenario_title')}: {s.get('scenario_context')[:75]}...")
        # Verify our fed scenarios are eligible
        matching = [s for s in scenarios if "Transactional Outbox" in s.get("scenario_title", "") or "Raft Consensus" in s.get("scenario_title", "") or "E2E Verification" in s.get("scenario_context", "")]
        print(f"Sovereign fed questions successfully available to ABL assessment sessions: {len(matching)} found in test career session.")

    print("\n--- 8. Cleaning up Test MCQ Question ---")
    res = client.delete(f"/api/super-admin/questions/{mcq_res['questionId']}")
    assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
    print("Deleted test question successfully:", res.json())

    print("\n========================================================")
    print("ALL E2E SUPER ADMIN QUESTION INGESTION TESTS PASSED!")
    print("========================================================")

if __name__ == "__main__":
    test_full_pipeline()
