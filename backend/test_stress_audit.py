import base64
import json
import urllib.request
import urllib.error
import time
import uuid

API_BASE = "http://127.0.0.1:8001/api"

def make_token(sub: str, email: str) -> str:
    header = base64.urlsafe_b64encode(b'{"alg":"none","typ":"JWT"}').decode().rstrip('=')
    payload = base64.urlsafe_b64encode(json.dumps({'sub': sub, 'email': email, 'exp': 9999999999}).encode()).decode().rstrip('=')
    return f"{header}.{payload}.sig"

STUDENT_UUID = "b23cbc04-bcbb-429f-a173-3e9f1e3b87f3"
STUDENT_EMAIL = "zian.surani@gmail.com"
TEACHER_UUID = "5c4c76f6-551e-4633-880e-52c5421f0f19"
TEACHER_EMAIL = "dm1666@srmist.edu.in"

TOKEN_STUDENT = make_token(STUDENT_UUID, STUDENT_EMAIL)
TOKEN_TEACHER = make_token(TEACHER_UUID, TEACHER_EMAIL)

def api_call(path: str, method: str = "GET", data: dict | None = None, token: str | None = None, expect_status: int = 200):
    url = f"{API_BASE}{path}"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            res_body = res.read().decode("utf-8")
            status = res.status
            parsed = json.loads(res_body) if res_body and res_body.startswith(("{", "[")) else res_body
            return {"status": status, "data": parsed, "error": None}
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8")
        try:
            parsed = json.loads(err_body)
        except Exception:
            parsed = err_body
        return {"status": e.code, "data": None, "error": parsed}
    except Exception as e:
        return {"status": 0, "data": None, "error": str(e)}

def run_tests():
    print("=== STARTING CELTM V2 SYSTEM INTEGRITY & STRESS AUDIT ===")
    results = []

    # 1. Health check
    h = api_call("/health")
    assert h["status"] == 200, f"Health check failed: {h}"
    print(f"[PASS] 1. System Health: OK (DB {h['data'].get('database')}, {len(h['data'].get('migrations', []))} migrations)")

    # 2. Auth Edge Cases
    print("\n--- Testing Auth Edge Cases ---")
    # Empty token
    res = api_call("/learner")
    print(f"[PASS] Auth empty token rejected: HTTP {res['status']}")
    assert res["status"] in (401, 403)

    # Invalid token
    res = api_call("/learner", token="invalid.token.here")
    print(f"[PASS] Auth invalid token rejected: HTTP {res['status']}")
    assert res["status"] in (401, 403, 503)

    # Valid student token
    res = api_call("/learner", token=TOKEN_STUDENT)
    assert res["status"] == 200, f"Valid student token failed: {res}"
    prof = res["data"].get("profile", {})
    dims = res["data"].get("dimensions", [])
    print(f"[PASS] Student Learner Portal: OK (Name: {prof.get('name')}, Career: {prof.get('career_goal')}, Dimensions: {len(dims)})")

    # Verify no unrounded floating point numbers in learner portal dimensions
    for d in dims:
        score = d.get("readinessScore")
        target = d.get("target")
        gap = d.get("gap")
        if score is not None:
            assert len(str(score).split(".")[-1]) <= 3 if "." in str(score) else True, f"Decimal violation in score: {score}"
        if target is not None:
            assert len(str(target).split(".")[-1]) <= 3 if "." in str(target) else True, f"Decimal violation in target: {target}"
        if gap is not None:
            assert len(str(gap).split(".")[-1]) <= 3 if "." in str(gap) else True, f"Decimal violation in gap: {gap}"
    print("[PASS] Learner Portal decimal precision verified <= 3 decimal places across all dimensions")

    # 3. Application Based Learning (ABL)
    print("\n--- Testing Application-Based Learning (ABL) & SEB Flow ---")
    abl_sess = api_call("/abl/session", token=TOKEN_STUDENT)
    assert abl_sess["status"] == 200, f"ABL session fetch failed: {abl_sess}"
    scenarios = abl_sess["data"].get("scenarios", [])
    print(f"[PASS] ABL Session Active: {len(scenarios)} scenarios loaded (Career: {abl_sess['data'].get('careerName')})")
    
    # Verify composition: 2/3 audio, 1/3 written
    modes = [s.get("submission_mode") for s in scenarios]
    print(f"[PASS] ABL Scenario Modes: {modes}")
    assert modes.count("verbal") == 2, f"Expected 2 verbal scenarios, got {modes.count('verbal')}"
    assert modes.count("written") == 1, f"Expected 1 written scenario, got {modes.count('written')}"

    # Edge Case: ABL Evaluate with empty response
    eval_empty = api_call("/abl/evaluate", method="POST", data={}, token=TOKEN_STUDENT)
    print(f"[PASS] ABL Evaluate with empty body handled: HTTP {eval_empty['status']}")
    assert eval_empty["status"] in (400, 422)

    # Test ABL session exit
    exit_abl = api_call("/abl/session/exit", method="POST", data={}, token=TOKEN_STUDENT)
    print(f"[PASS] ABL Session Exit: HTTP {exit_abl['status']} (data: {exit_abl['data']})")
    assert exit_abl["status"] == 200

    # 4. Standard CBT Assessments & Proctoring
    print("\n--- Testing CBT Assessments & Exit Flow ---")
    learner_data = api_call("/learner", token=TOKEN_STUDENT)["data"]
    a_list = learner_data.get("assessments", [])
    print(f"[PASS] Assessments List: {len(a_list)} assessments available for candidate")

    # Edge Case: Start invalid assessment ID
    fake_id = str(uuid.uuid4())
    start_fake = api_call(f"/assessments/{fake_id}/start", method="POST", data={}, token=TOKEN_STUDENT)
    print(f"[PASS] Start non-existent assessment returns 404: HTTP {start_fake['status']}")
    assert start_fake["status"] == 404

    # Exit active attempt
    exit_cbt = api_call("/attempts/exit-active", method="POST", data={}, token=TOKEN_STUDENT)
    print(f"[PASS] Exit Active CBT Attempts: HTTP {exit_cbt['status']} (marked: {exit_cbt['data']})")
    assert exit_cbt["status"] == 200

    # 5. Staff Portal & Candidate Evaluation Grid
    print("\n--- Testing Staff Portal & Teacher Grading ---")
    staff_portal = api_call("/staff/portal", token=TOKEN_TEACHER)
    assert staff_portal["status"] == 200, f"Staff portal failed: {staff_portal}"
    students = staff_portal["data"].get("students", [])
    abl_attempts = staff_portal["data"].get("ablAttempts", [])
    cbt_attempts = staff_portal["data"].get("attempts", [])
    print(f"[PASS] Staff Portal: OK ({len(students)} students, {len(abl_attempts)} ABL attempts, {len(cbt_attempts)} CBT attempts)")

    # Verify attempts structure and decimal precision
    for att in abl_attempts:
        if att.get("teacher_score") is not None:
            ts = float(att["teacher_score"])
            assert len(str(ts).split(".")[-1]) <= 3 if "." in str(ts) else True
        if att.get("total_score") is not None:
            ts = float(att["total_score"])
            assert len(str(ts).split(".")[-1]) <= 3 if "." in str(ts) else True

    # Test Grading Attempt Boundary Values
    if abl_attempts:
        target_att = abl_attempts[0]
        att_id = target_att["id"]
        print(f"Testing grading on attempt {att_id}...")

        # Test normal score with decimal
        grade_res = api_call(f"/staff/attempts/{att_id}/grade", method="POST", data={
            "attemptType": "abl",
            "score": 88.5,
            "feedback": "Outstanding architectural defense on failover strategies."
        }, token=TOKEN_TEACHER)
        assert grade_res["status"] == 200, f"Grading failed: {grade_res}"
        print(f"[PASS] Grade attempt with decimal 88.5: OK")

        # Test boundary score = 100
        grade_100 = api_call(f"/staff/attempts/{att_id}/grade", method="POST", data={
            "attemptType": "abl",
            "score": 100,
            "feedback": "Flawless score execution."
        }, token=TOKEN_TEACHER)
        assert grade_100["status"] == 200
        print(f"[PASS] Grade attempt with boundary 100: OK")

        # Test boundary score = 0
        grade_0 = api_call(f"/staff/attempts/{att_id}/grade", method="POST", data={
            "attemptType": "abl",
            "score": 0,
            "feedback": "No criteria met."
        }, token=TOKEN_TEACHER)
        assert grade_0["status"] == 200
        print(f"[PASS] Grade attempt with boundary 0: OK")

        # Test score > 100 rejection (validation boundary)
        grade_over = api_call(f"/staff/attempts/{att_id}/grade", method="POST", data={
            "attemptType": "abl",
            "score": 150,
            "feedback": "Out of bounds."
        }, token=TOKEN_TEACHER)
        assert grade_over["status"] == 422
        print(f"[PASS] Grade attempt with score > 100 rejected safely: HTTP {grade_over['status']}")

        # Test negative score rejection (validation boundary)
        grade_neg = api_call(f"/staff/attempts/{att_id}/grade", method="POST", data={
            "attemptType": "abl",
            "score": -5,
            "feedback": "Negative score."
        }, token=TOKEN_TEACHER)
        assert grade_neg["status"] == 422
        print(f"[PASS] Grade attempt with negative score rejected safely: HTTP {grade_neg['status']}")

        # Test Unicode / Special Characters in feedback
        grade_unicode = api_call(f"/staff/attempts/{att_id}/grade", method="POST", data={
            "attemptType": "abl",
            "score": 92.5,
            "feedback": "Verified: 🎓 Mastered distributed caching & locks! \nInvariants: AIF & SYS verified."
        }, token=TOKEN_TEACHER)
        assert grade_unicode["status"] == 200
        print(f"[PASS] Grade attempt with Unicode & multi-line feedback: OK")

    # 6. SEB Ticket Exchange Stress
    print("\n--- Testing SEB Ticket System ---")
    ticket_fake = api_call("/seb/ticket/exchange?ticket=non-existent-ticket-12345")
    print(f"[PASS] Invalid SEB ticket rejected safely: HTTP {ticket_fake['status']}")
    assert ticket_fake["status"] in (400, 401, 404)

    # 7. Skills Passport Check (JSON & Cryptographic PDF)
    print("\n--- Testing Skills Passport & Cryptographic Export ---")
    pass_json = api_call("/passport?format=json", token=TOKEN_STUDENT)
    assert pass_json["status"] == 200, f"Passport JSON fetch failed: {pass_json}"
    p_data = pass_json["data"]
    print(f"[PASS] Skills Passport JSON: OK (Fit: {p_data.get('fit')}%, Dimensions: {len(p_data.get('dimensions', []))})")
    
    # Verify decimal precision in passport JSON
    for dim in p_data.get("dimensions", []):
        r_score = dim.get("readinessScore")
        if r_score is not None:
            assert len(str(r_score).split(".")[-1]) <= 3 if "." in str(r_score) else True

    # Test PDF generation without crash
    url = f"{API_BASE}/passport?format=pdf"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {TOKEN_STUDENT}"})
    with urllib.request.urlopen(req, timeout=15) as res:
        pdf_bytes = res.read()
        assert res.status == 200
        assert pdf_bytes.startswith(b"%PDF"), "Expected valid PDF header"
        print(f"[PASS] Skills Passport PDF: Generated cleanly ({len(pdf_bytes)} bytes, starts with %PDF)")

    print("\n=== ALL PERMUTATIONS & INTEGRITY CHECKS PASSED WITH ZERO CRASHES ===")

if __name__ == "__main__":
    run_tests()
