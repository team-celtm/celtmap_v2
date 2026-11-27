# CELTM V2 - Automated Test Suite Reference

This document details the test specifications, test vectors, assertions, boundary conditions, and failure-handling procedures for automated testing across the **CELTM V2** codebase.

---

## 1. Test Suite Directory

| Test File | Category | Runner | Scope |
| :--- | :--- | :--- | :--- |
| [`backend/test_stress_audit.py`](file:///c:/Users/zians/Downloads/CELTM%20V2/backend/test_stress_audit.py) | End-to-End Stress & Permutations | `python` | Auth, ABL, CBT, Teacher Grading, PDF, Boundaries, Decimals |
| [`backend/tests/test_abl_seb.py`](file:///c:/Users/zians/Downloads/CELTM%20V2/backend/tests/test_abl_seb.py) | Integration & SEB Flow | `pytest` | Session preloading, on-demand generation, scoring, SEB exchange |
| [`backend/tests/test_portal.py`](file:///c:/Users/zians/Downloads/CELTM%20V2/backend/tests/test_portal.py) | Learner Portal & Evidence | `pytest` | Evidence submission, scoring, radar dimensions |
| [`backend/tests/test_seb_enforcement.py`](file:///c:/Users/zians/Downloads/CELTM%20V2/backend/tests/test_seb_enforcement.py) | Security & Proctoring | `pytest` | Browser header enforcement, ticket revocation |
| [`frontend/src`](file:///c:/Users/zians/Downloads/CELTM%20V2/frontend/src) | Type Checking & Bundling | `npm run build` | TypeScript verification across all 2,081 UI modules |

---

## 2. End-to-End Stress Test Specification (`test_stress_audit.py`)

### Test 1: System Health & Migration Parity
* **Endpoint**: `GET /api/health`
* **Test Vectors**: No credentials.
* **Assertions**:
  * Status code is `200`.
  * `database` field equals `"connected"`.
  * `migrations` array contains all 14 database migrations (`001_foundation.sql` through `014_celtm_write_dual_eval.sql`).

---

### Test 2: Authentication Resiliency & Token Boundaries
* **Endpoints**: `GET /api/learner`
* **Test Vectors**:
  1. No `Authorization` header.
  2. Malformed token string (`"invalid.token.here"`).
  3. Valid JWT token for student (`b23cbc04-bcbb-429f-a173-3e9f1e3b87f3`).
* **Assertions**:
  * Vectors 1 and 2 return `401 Unauthorized`.
  * Vector 3 returns `200 OK` with full profile and radar dimension data.
  * Checks decimal precision across all 6 capability dimensions (`readinessScore`, `target`, `gap`): every value must have $\le 3$ decimal places.

---

### Test 3: Application-Based Learning (ABL) & SEB Mode Distribution
* **Endpoints**:
  * `GET /api/abl/session`
  * `POST /api/abl/evaluate`
  * `POST /api/abl/session/exit`
* **Test Vectors**:
  1. Fetch active session.
  2. POST evaluate with empty payload `{}`.
  3. POST evaluate with candidate transcript.
  4. POST session exit.
* **Assertions**:
  * Active session returns exactly 3 scenarios.
  * Verified composition: exactly **2 verbal (Audio Defense)** scenarios and **1 written (CELTM Write)** scenario.
  * Empty evaluate payload safely returns `422 Unprocessable Entity` or `400 Bad Request` without an unhandled server exception.
  * Session exit returns `200 OK` with `{"ok": True}`, marking active attempts as completed.

---

### Test 4: CBT Assessment Lifecycle & Edge Cases
* **Endpoints**:
  * `GET /api/learner` (candidate assessment pool)
  * `POST /api/assessments/{aid}/start`
  * `POST /api/attempts/exit-active`
* **Test Vectors**:
  1. Start non-existent assessment UUID (`00000000-0000-0000-0000-000000000000`).
  2. Exit all active CBT attempts.
* **Assertions**:
  * Non-existent ID returns `404 Not Found` (never 500).
  * Exit active CBT attempts returns `200 OK` and marks any pending browser session as submitted.

---

### Test 5: Teacher Grading Boundary Values & Input Sanitization
* **Endpoint**: `POST /api/staff/attempts/{aid}/grade`
* **Payload Structure**:
  ```json
  {
    "attemptType": "abl",
    "score": 88.5,
    "feedback": "Evaluation notes."
  }
  ```
* **Boundary Test Vectors**:
  1. **Decimal Score**: `score = 88.5` $\rightarrow$ Expect `200 OK`.
  2. **Upper Boundary**: `score = 100.0` $\rightarrow$ Expect `200 OK`.
  3. **Lower Boundary**: `score = 0.0` $\rightarrow$ Expect `200 OK`.
  4. **Overflow Score**: `score = 150.0` $\rightarrow$ Expect `422 Validation Error` (Field `score` exceeds 100).
  5. **Negative Score**: `score = -5.0` $\rightarrow$ Expect `422 Validation Error` (Field `score` below 0).
  6. **Unicode & Multi-line Feedback**: `feedback = "Verified: 🎓 Mastered distributed caching & locks! \nInvariants: AIF & SYS verified."` $\rightarrow$ Expect `200 OK`.
* **Database Side Effects**:
  * Verified attempt record in PostgreSQL has `teacher_evaluated = TRUE`, `teacher_score = score`, and `status = 'completed'`.

---

### Test 6: Safe Exam Browser (SEB) Ticket Security
* **Endpoint**: `GET /api/seb/ticket/exchange?ticket=non-existent-ticket-12345`
* **Test Vectors**: Non-existent, corrupted, or expired SEB launch ticket.
* **Assertions**:
  * Safely returns `404 Not Found` or `401 Unauthorized` without leaking database stack traces.

---

### Test 7: Skills Passport Multi-Format Verification
* **Endpoints**:
  * `GET /api/passport?format=json`
  * `GET /api/passport?format=pdf`
* **Assertions**:
  * JSON request returns `200 OK` with valid `fit` percentage and all capability dimensions formatted to $\le 3$ decimal places.
  * PDF request returns `200 OK` with `Content-Type: application/pdf` and binary stream beginning with `%PDF-1.4`.

---

## 3. Running All Verification Suites in CI/CD

To run the full suite in automated testing or deployment pipelines:

```bash
# 1. Start application backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 &

# 2. Run Python integration test suite
python -m pytest backend/tests/test_abl_seb.py -v

# 3. Run full permutation stress test
python -u backend/test_stress_audit.py

# 4. Run frontend compilation test
npm --prefix frontend run build
```
All commands must terminate with exit code `0` before code merge or deployment.
