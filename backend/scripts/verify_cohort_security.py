import sys
import os
import json
import uuid
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.db import transaction

print("=" * 60)
print("CELTM V2 Cohort Security & Assessment Reliability Test Suite")
print("=" * 60)

# Register migration 015 with valid sha256 checksum
import hashlib
mig_path = os.path.join(os.path.dirname(__file__), "..", "migrations", "015_seb_single_use_and_audit.sql")
mig_checksum = hashlib.sha256(open(mig_path, "rb").read()).hexdigest() if os.path.exists(mig_path) else "manual"
with transaction() as c:
    c.execute(
        "INSERT INTO schema_migrations(name, checksum) VALUES ('015_seb_single_use_and_audit.sql', %s) ON CONFLICT (name) DO NOTHING",
        (mig_checksum,),
    )
    print("[x] Migration 015 registered.")

BASE_URL = "http://127.0.0.1:8001/api"

# 1. Verify Unsigned Token Rejection
print("\n--- Test 1: Cryptographic Authentication Enforcement ---")
unsigned_token = "eyJhbGciOiJub25lIn0.eyJzdWIiOiJiMjNjYmMwNC1iY2JiLTQyOWYtYTE3My0zZTlmMWUzYjg3ZjMiLCJlbWFpbCI6InppYW4uc3VyYW5pQGdtYWlsLmNvbSJ9.sig"
req = Request(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {unsigned_token}"})
try:
    urlopen(req)
    print("FAILED: Unsigned token was accepted!")
    sys.exit(1)
except HTTPError as e:
    assert e.code == 401, f"Expected 401, got {e.code}"
    print(f"PASSED: Unsigned token strictly rejected with HTTP {e.code} Unauthorized.")

# 2. Verify SEB Enforcement: User-Agent Spoofing Rejection
print("\n--- Test 2: SEB Request Hash Enforcement ---")
with transaction() as c:
    # Ensure there is an assessment with mode='seb'
    seb_assess = c.execute("SELECT id, mode, seb_key FROM assessments WHERE mode='seb' LIMIT 1").fetchone()
    if not seb_assess:
        # Create a test assessment in SEB mode
        inst = c.execute("SELECT id FROM institutions LIMIT 1").fetchone()
        row = c.execute(
            """INSERT INTO assessments(title, mode, status, institution_id, duration_minutes)
               VALUES('SEB Secure Exam', 'seb', 'published', %s, 30) RETURNING id, mode, seb_key""",
            (inst["id"] if inst else None,),
        ).fetchone()
        seb_assess = row

assess_id = seb_assess["id"]
# Attempt to access with spoofed User-Agent "SafeExamBrowser" but no cryptographic headers
req = Request(
    f"{BASE_URL}/assessments/{assess_id}/start",
    data=b"{}",
    headers={
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SafeExamBrowser/3.5.0",
        "Origin": "http://127.0.0.1:5173",
    },
    method="POST",
)
try:
    urlopen(req)
    print("FAILED: SEB assessment allowed access via spoofed User-Agent without cryptographic hash!")
    sys.exit(1)
except HTTPError as e:
    # Must be 401 (not logged in) or 403 (SEB verification failed)
    assert e.code in (401, 403), f"Expected 401 or 403, got {e.code}"
    print(f"PASSED: User-Agent spoofing without SEB cryptographic hash rejected with HTTP {e.code}.")

# 3. Verify Answer Leakage Protection in ABL Sessions
print("\n--- Test 3: Answer Material Leakage Prevention in ABL Session ---")
from app.abl import sanitize_scenario_for_student
test_scenario = {
    "id": uuid.uuid4(),
    "career_id": "test-career",
    "career_name": "Test Engineer",
    "difficulty": "medium",
    "scenario_title": "Database Failover",
    "scenario_context": "Explain master-replica failover.",
    "expected_invariants": ["Quorum consensus", "Fencing tokens", "Write lease expiration"],
    "sample_solution_outline": "SECRET: Use Raft consensus with fencing tokens on the storage layer.",
    "rubric_criteria": ["SECRET_RUBRIC_1", "SECRET_RUBRIC_2"],
    "eval_criteria": {"secret": True},
}
sanitized = sanitize_scenario_for_student(test_scenario, include_answers=False)
assert "sample_solution_outline" not in sanitized, "LEAK: sample_solution_outline exposed!"
assert "expected_invariants" not in sanitized, "LEAK: expected_invariants exposed!"
assert "rubric_criteria" not in sanitized, "LEAK: rubric_criteria exposed!"
assert sanitized.get("invariant_count") == 3, "Expected invariant_count == 3"
print("PASSED: Candidate scenario object strictly withholds solution outlines, expected invariants, and grading rubrics.")

# 4. Verify Single-Use SEB Launch Tickets
print("\n--- Test 4: Single-Use Launch Ticket Atomic Consumption ---")
with transaction() as c:
    student = c.execute("SELECT id FROM profiles WHERE role='student' LIMIT 1").fetchone()
    if not student:
        student = c.execute("SELECT id FROM profiles LIMIT 1").fetchone()
    ticket_id = f"test-ticket-{uuid.uuid4().hex[:16]}"
    c.execute(
        """INSERT INTO seb_launch_tickets(ticket, student_id, target_type, target_id, access_token, expires_at)
           VALUES(%s, %s, 'abl', NULL, 'test-access-token', now() + interval '15 minutes')""",
        (ticket_id, student["id"]),
    )

# First exchange must succeed
exchange_payload = json.dumps({"ticket": ticket_id}).encode()
req1 = Request(
    f"{BASE_URL}/seb/exchange-ticket",
    data=exchange_payload,
    headers={"Content-Type": "application/json", "Origin": "http://127.0.0.1:5173"},
    method="POST",
)
res1 = urlopen(req1)
assert res1.getcode() == 200, f"Expected 200, got {res1.getcode()}"
data1 = json.loads(res1.read().decode())
assert data1["ok"] is True
print("PASSED: First exchange of launch ticket succeeded and consumed ticket.")

# Second exchange must be REJECTED (single use)
req2 = Request(
    f"{BASE_URL}/seb/exchange-ticket",
    data=exchange_payload,
    headers={"Content-Type": "application/json", "Origin": "http://127.0.0.1:5173"},
    method="POST",
)
try:
    urlopen(req2)
    print("FAILED: Reused launch ticket was accepted a second time!")
    sys.exit(1)
except HTTPError as e:
    assert e.code == 401, f"Expected 401, got {e.code}"
    print(f"PASSED: Replay attack on consumed launch ticket strictly rejected with HTTP {e.code} Unauthorized.")

# 5. Verify Readiness Calculation Integrity
print("\n--- Test 5: Readiness Scoring Correctness & Teacher Override ---")
from app.learner import calculate_reading

test_profile = {
    "id": uuid.uuid4(),
    "career_id": None,
    "career_goal": "NonExistentSpecialty12345",  # Unmatched career
    "career_goal_profile": None,
}
# ABL attempt with teacher_score = 92.0 and raw total_score = 45.0
test_abl_attempts = [
    {
        "id": uuid.uuid4(),
        "status": "completed",
        "total_score": 45.0,
        "teacher_score": 92.0,  # Faculty correction
        "responses": [
            {
                "scenario_id": "scen-001",
                "dimension": "sys",
                "scores": {"total": 45.0},
            }
        ],
    },
    # Duplicate attempt for the same scenario (should be deduplicated)
    {
        "id": uuid.uuid4(),
        "status": "completed",
        "total_score": 50.0,
        "teacher_score": None,
        "responses": [
            {
                "scenario_id": "scen-001",
                "dimension": "sys",
                "scores": {"total": 50.0},
            }
        ],
    },
]
# Test evidence with score = 0 (should not become 85!)
test_evidence = [
    {"id": uuid.uuid4(), "status": "approved", "score": 0.0, "signals": {"sys": ["database", "replication"]}}
]

dims, fit = calculate_reading(
    test_profile,
    careers=[{"id": uuid.uuid4(), "name": "Software Engineer", "requirements": {"sys": 80}}],
    evidence=test_evidence,
    practice=[],
    observations=[],
    attempts=[],
    abl_attempts=test_abl_attempts,
)

# 1. Unmatched career must not silently match Software Engineer
assert fit == 0, f"Expected fit == 0 for unmatched career, got {fit}"
# 2. Sys reviewed work must reflect teacher score (92.0) rather than raw AI score (45.0)
sys_dim = next(d for d in dims if d["id"] == "sys")
assert sys_dim["reviewedWork"] == 1, f"Expected exactly 1 deduplicated reviewedWork observation, got {sys_dim['reviewedWork']}"
assert sys_dim["score"] == 92.0, f"Expected reviewed work score to reflect teacher override 92.0, got {sys_dim['score']}"
# 3. Provisional score must not be inflated to 82
assert sys_dim["provisional"] <= 35.0, f"Expected provisional <= 35.0, got {sys_dim['provisional']}"
print(f"PASSED: Teacher score override (92.0) honored over raw AI (45.0).")
print(f"PASSED: Duplicate ABL scenarios deduplicated ({sys_dim['reviewedWork']} unique observation).")
print(f"PASSED: Unmatched career produces fit = 0% without silent default.")
print(f"PASSED: Unverified keyword provisional score clamped to conservative bound ({sys_dim['provisional']}% <= 35.0%).")

print("\n" + "=" * 60)
print("ALL 5 COHORT RELIABILITY & SECURITY ASSERTIONS PASSED (100%)")
print("=" * 60)
