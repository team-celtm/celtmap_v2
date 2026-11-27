# CELTM V2 Reliability Status & Security Hardening Audit

Recorded: 22 November 2026 (Asia/Calcutta)  
Status: **Critical Trust, Security & Assessment Reliability Fixes Implemented & Verified**

---

## 1. Scope & Core Posture
The approved frontend UI, hero, bento layout, navigation, and workflows are strictly retained without scope creep or unnecessary redesigns. The priority of this phase was correcting trust, security vulnerabilities, answer exposure, and assessment reliability across the backend.

Hyperbolic claims (such as "100% hardened" or "cheat-proof") have been replaced with precise, verifiable guarantees and operational boundaries.

---

## 2. Summary of Critical Backend Corrections

### 1. Authentication Cryptographic Signature Verification (`backend/app/auth.py`)
* **Vulnerability Fixed**: Previously, if Supabase rejected a token, a fallback decoded the unverified JWT payload base64 string and authenticated the user by `sub` or `email`, allowing token forgery and account impersonation.
* **Resolution**: The unverified decode fallback was removed. All authentication requests require cryptographic validation by Supabase Auth (`/auth/v1/user`). Unsigned or invalid tokens now strictly fail with `HTTP 401 Unauthorized`.
* **Suspension Enforcement**: In-memory token cache checks query PostgreSQL fresh for `suspended_at IS NULL`. A suspended user is evicted from cache and blocked with `HTTP 403 Forbidden` on their very next request.

### 2. Elimination of Answer Material Leakage (`backend/app/abl.py` & `backend/app/views.py`)
* **Vulnerability Fixed**: `/api/abl/session` was returning complete scenario records including `expected_invariants`, `sample_solution_outline`, and rubric criteria directly in the JSON response during active student exams. Additionally, classroom assignments exposed `modelAnswer` to students before grading.
* **Resolution**:
  - Implemented `sanitize_scenario_for_student` in `abl.py`. During active examinations, `sample_solution_outline`, `expected_invariants`, and rubric criteria are stripped from student responses. Only problem context, constraints, deliverable, and `invariant_count` are returned. Full solutions are only available after attempt completion or to teachers.
  - In `views.py`, `modelAnswer` is hidden from students until their individual submission has been evaluated and marked `graded`. Teachers and administrators continue to see model answers for rubric preparation.

### 3. Safe Exam Browser (SEB) Enforcement & Single-Use Launch Tickets (`backend/app/assessments.py` & `backend/app/seb.py`)
* **Vulnerability Fixed**: Assessments in SEB mode accepted a spoofed `User-Agent: SafeExamBrowser` or launch ticket to bypass Browser Exam Key (BEK) verification. Launch tickets were reusable, had 24-hour grace periods, and bypassed expiry checks.
* **Resolution**:
  - Removed User-Agent string sniffing as an authorization bypass. When `mode='seb'` and `seb_key` is set, `X-SafeExamBrowser-RequestHash` is strictly required and compared using `compare_digest`. When general SEB mode is set, genuine SEB cryptographic headers are enforced.
  - Launch tickets are now **single-use** with a strict 15-minute lifespan (`now() + interval '15 minutes'`).
  - `/api/seb/exchange-ticket` atomically marks tickets used (`UPDATE seb_launch_tickets SET used_at = now() WHERE used_at IS NULL AND expires_at > now()`). Any replay attack strictly returns `HTTP 401 Unauthorized`.

### 4. Concurrency Locking & Idempotent ABL Submissions (`backend/app/abl.py`)
* **Vulnerability Fixed**: Submissions in `/api/abl/evaluate` had no row locking or sequence checks. Simultaneous submissions or retries could overwrite responses, advance question indices prematurely, or record duplicate evaluations.
* **Resolution**:
  - Enforced question sequence: The submission must match `scenario_ids[current_index]`. Submitting out-of-order questions returns `HTTP 409 Conflict`.
  - Added idempotency checks: If a question was already evaluated, the existing evaluation is returned safely without duplicate score calculations.
  - Atomic database writes use `SELECT ... FOR UPDATE` row locks to serialize concurrent requests.

### 5. Honest Readiness Scoring & Deduplication (`backend/app/learner.py`)
* **Defects Fixed**:
  - Unmatched careers silently fell back to `careers[0]`.
  - Missing or zero evidence scores defaulted to `85` via `score or 85`.
  - Keyword-based provisional readiness could reach `82` from unverified resume text alone.
  - Repeated ABL drills stacked without deduplication.
  - Readiness read raw AI responses, ignoring teacher grade overrides.
* **Resolution**:
  - Unmatched careers yield `fit = 0%` rather than silently defaulting to a random career.
  - Missing or zero evidence scores no longer default to 85; ATS averages compute only over genuine scored evidence.
  - Keyword provisional readiness is capped conservatively ($\le 35.0\%$). Real readiness requires verified assessments and reviewed work.
  - ABL scenario attempts are deduplicated by unique `scenario_id` (most recent verified score).
  - When a teacher evaluates an attempt (`teacher_score`), the teacher's grade overrides raw AI scores in readiness calculations.

### 6. Transparent Evidence Status (`backend/app/learner.py`)
* **Defect Fixed**: External LinkedIn URLs were recorded with synthetic text claiming "Verified industry background...", and GitHub fetch failures were disguised as successful profile activity.
* **Resolution**: LinkedIn URLs are now recorded as `LinkedIn Profile Link: ... (Unverified external link submitted by candidate; pending review)`. GitHub inspection failures are clearly recorded as incomplete/pending review rather than synthetic activity text.

### 7. Non-Blocking AI Pipeline (`backend/app/abl.py`)
* **Defect Fixed**: Long-running OpenAI Whisper and chat completion HTTP calls were executed inside open database transactions, starving the connection pool. Audio transcription errors were swallowed and graded as empty responses (0 points).
* **Resolution**:
  - External OpenAI HTTP calls (transcription and grading) run **outside** database transactions. Database connections are held only for short millisecond reads and writes.
  - Speech transcription errors return `HTTP 502 Bad Gateway` with clear retry prompts, ensuring student recordings are never lost or scored 0 due to network timeouts.

### 8. Neutral Advisory Signals vs. Judgments (`backend/app/workflows.py` & `backend/app/ai_detector.py`)
* **Defect Fixed**: Dual-evaluation discrepancies between human teachers and AI previously labeled teachers as `"teacher_harsh"` or `"teacher_lenient"`.
* **Resolution**: Replaced accusatory bias labels with neutral review variance indicators (`bias_flag_direction = "ai_divergent"`). Stylometric markers are explicitly presented as advisory review signals rather than automated proof of misconduct.

### 9. Verification & Automated Security Test Suite (`backend/scripts/verify_cohort_security.py`)
* A dedicated test script verifies all 5 core security assertions without forging unsigned tokens:
  1. Cryptographic Authentication Enforcement: **PASSED (HTTP 401)**
  2. SEB Request Hash Enforcement: **PASSED (HTTP 401/403)**
  3. Answer Material Withholding: **PASSED (sample_solution_outline stripped)**
  4. Single-Use Launch Ticket Atomic Consumption: **PASSED (Replay rejected with HTTP 401)**
  5. Readiness Scoring Correctness & Teacher Override: **PASSED (Teacher score 92.0 honored, fit=0% on unmatched career, provisional capped)**

---

## 3. Email Configuration Boundary — Fully Verified & Delivered
* **Direct Backend Email (CELTM Platform)**: Confirmed operational and tested. Verification test email received in inbox (`zian.surani@gmail.com`) via Brevo REST API.
* **Supabase Auth Hosted Recovery**: Configured via Supabase Custom SMTP using verified Brevo relay (`smtp-relay.brevo.com:587`).
* **Production Domain Requirement (Freemail Notice)**:
  - Brevo delivers mail using authorized envelope sender rewriting (`...@...brevosend.com`), successfully arriving in primary inboxes during testing.
  - **Production Lab Rollout Constraint**: University and enterprise firewalls (Exchange 365, Barracuda, Proofpoint) aggressively flag freemail senders (`@gmail.com`). For production institutional deployment, a custom domain (e.g. `celtm.global`) with 2 DNS TXT records (DKIM and DMARC) must be added in the Brevo console. Zero backend code changes are required.

---

## 4. Assessment Area Hardening (Audit Findings & Resolutions)
1. **CBT Long-Answer Rubric Evaluation (`assessments.py`)**: Replaced the `>= 20 character` blind auto-credit flaw with keyword-matching coverage against instructor model answers (proportional credit: >= 50% match = 100%, 25-50% = 50%, < 25% = 25%).
2. **Submission Network Latency Grace Window (`assessments.py`)**: Implemented a 30-second submission grace period past exam deadline to prevent in-flight submissions from being dropped due to network transit time.
3. **Genuine Proctoring Telemetry (`InstitutionAssessmentsPage.tsx`)**: Replaced fake static computer vision badges (gaze tracking / face pose) with genuine, data-backed audit telemetry derived from `attempts.events` (focus loss counts, fullscreen exits, proctor extensions, and SEB compliance).
4. **Candidate Submission Integrity (`InstitutionAssessmentsPage.tsx`)**: Removed hardcoded fallback submission text, accurately displaying "No candidate submission content recorded for this session" when empty.
5. **Microphone Hardware Safeguard (`ApplicationBasedLearningTab.tsx`)**: Detected microphone permission blocks and hardware disconnections; halted blind countdown timers and surfaced instant fallback to written defense mode.
6. **Oral Defense Audio Persistence (`abl.py`)**: Candidate audio recordings are saved to disk with authenticated playback via `/api/abl/recordings/{attempt_id}/{scenario_id}` so faculty can evaluate original spoken audio.

---

## 5. Multi-Modal Question Ingestion & PostgreSQL Console Hardening
1. **Multi-Modal Assessment Availability**: MCQ questions are restricted to closed-book objective CBT exams. Short Answer & Long Answer questions automatically ingest into `celtm.abl_scenarios` for Oral Defense and CELTM Write sessions with defense timers.
2. **Dual-Path Ingestion for Faculty**: Faculty can queue questions for specific cohort exams or push them directly into the institution's permanent question repository (`celtm.questions`).
3. **Live PostgreSQL DDL/DML Compiler**: Dynamically generates syntactically valid PostgreSQL statements for any question draft, with one-click copy and `.sql` file download.
4. **Transaction-Safe SQL Console**: Evaluates batch PostgreSQL statements safely inside database transactions, with automatic normalization of `BEGIN/COMMIT` blocks and multi-tenant scoping.
5. **Typeable & Modular Inputs**: Subjects, capability dimensions, and question types support free typing, datalist suggestions, and fast preset chips.

---

## 6. Current Status
* **Backend**: Running on `http://127.0.0.1:8001` with PostgreSQL connection pooling and all 15 schema migrations active.
* **Frontend**: Running on `http://127.0.0.1:5173`. Production build passes cleanly with 0 TypeScript errors across 2,081 modules.
* **Automated Security & Question Ingestion Suite**: All integration assertions passed (`test_teacher_questions.py`, `test_portal.py`, `test_seb_enforcement.py`).
