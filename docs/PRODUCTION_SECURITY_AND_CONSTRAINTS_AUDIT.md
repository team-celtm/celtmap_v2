# CELTM V2 - Security, Reliability & Assessment Audit

Recorded: 22 November 2026 (Asia/Calcutta)  
Audited by: DeepMind Agentic AI & CELTM Core Architecture Team  
Status: **Critical Trust & Assessment Reliability Fixes Implemented & Verified**

---

## 1. Executive Assessment: Cohort Readiness & Architectural Posture

### Grounded Assessment:
The priority for CELTM V2 is **trust, security, and assessment reliability**, not feature expansion. The platform has sufficient features (approved navigation, bento layouts, hero designs, evidence ingestion, roadmap, assessments, and passport). 

The critical backend vulnerabilities identified during the code audit have now been **directly corrected in the codebase**:
1. **Cryptographic Authentication**: Removed unverified fallback that decoded unsigned JWT tokens. All tokens must pass cryptographic verification by Supabase Auth (`/auth/v1/user`). Unsigned or forged tokens return `HTTP 401 Unauthorized`.
2. **Answer Material Protected**: Student API responses no longer leak `sample_solution_outline`, `expected_invariants`, or rubric criteria during active exams. Assignment `modelAnswer` is hidden from students until graded.
3. **SEB Enforcement Hardened**: Removed User-Agent string sniffing bypasses. Requests in SEB mode require cryptographic request hash verification or genuine SEB headers. Launch tickets are strictly single-use with atomic invalidation.
4. **Concurrency & Race Conditions Closed**: Submissions are serialized using PostgreSQL `FOR UPDATE` row locks, with strict question sequence enforcement and idempotent retry handling.
5. **Readiness Scoring Integrity**: Removed silent fallbacks to random careers, eliminated default 85 scores on unverified evidence, capped keyword provisional scores conservatively, deduplicated repeated ABL attempts, and ensured teacher score corrections override raw AI readings.
6. **Honest Evidence Representation**: Replaced inflated "Verified industry background" claims with accurate "Link saved / pending review" indicators.
7. **Non-Blocking AI Pipeline**: Audio transcription and AI grading execute outside database transactions, preventing connection pool exhaustion. Transcription network errors return HTTP 502 rather than awarding 0 points.
8. **Neutral Review Variance Signals**: Discrepancies between human teachers and AI are labeled as advisory variance signals (`ai_divergent`), eliminating accusatory "teacher bias" judgments.

---

## 2. In-Depth Subsystem Status

```mermaid
flowchart TD
    subgraph "Authentication & Access Control"
        A1["Supabase Cryptographic Validation"] --> A2["Fresh DB Account Suspension Check"]
        A2 --> A3["Single-Use 15-Minute SEB Tickets"]
    end
    subgraph "Exam Integrity & Anti-Leakage"
        B1["ABL Scenarios Sanitized (Answers Withheld)"] --> B2["Classroom modelAnswer Withheld Until Graded"]
        B2 --> B3["SEB BEK Request Hash Enforced"]
    end
    subgraph "Assessment Processing & DB Concurrency"
        C1["External AI Whisper/GPT (Outside DB Tx)"] --> C2["Atomic DB Write (FOR UPDATE Row Lock)"]
        C2 --> C3["Idempotent Submission Handling"]
    end
    subgraph "Readiness & Scoring Engine"
        D1["Teacher Corrections Override Raw AI"] --> D2["Deduplicated ABL Scenarios"]
        D2 --> D3["Conservative Keyword Provisional Cap (<= 35%)"]
    end
```

---

## 3. Subsystem Breakdown & Verification Results

### 1. Authentication Cryptographic Signature Verification
* **File**: [`backend/app/auth.py`](../backend/app/auth.py#L125-L195)
* **Status**: **RESOLVED**
* **Verification**: Tested with unsigned token containing `alg: none`. Server strictly responded with `HTTP 401 Unauthorized`.

### 2. Answer Material Leakage
* **Files**: [`backend/app/abl.py`](../backend/app/abl.py#L409-L440), [`backend/app/views.py`](../backend/app/views.py#L90-L115), [`frontend/src/components/assessments/ApplicationBasedLearningTab.tsx`](../frontend/src/components/assessments/ApplicationBasedLearningTab.tsx#L955-L965)
* **Status**: **RESOLVED**
* **Verification**: Scenario response objects validated by test suite. `sample_solution_outline`, `expected_invariants`, and rubric criteria are completely absent from candidate exam payloads.

### 3. Safe Exam Browser (SEB) Enforcement & Single-Use Tickets
* **Files**: [`backend/app/assessments.py`](../backend/app/assessments.py#L39-L65), [`backend/app/seb.py`](../backend/app/seb.py#L135-L365), [`backend/migrations/015_seb_single_use_and_audit.sql`](../backend/migrations/015_seb_single_use_and_audit.sql)
* **Status**: **RESOLVED**
* **Verification**: Spoofed User-Agent `SafeExamBrowser/3.5.0` without SEB cryptographic hash rejected with `HTTP 401/403`. First exchange of launch ticket succeeded; second exchange attempt on the consumed ticket strictly rejected with `HTTP 401 Unauthorized`.

### 4. Concurrency Protection & Non-Blocking AI Pipeline
* **File**: [`backend/app/abl.py`](../backend/app/abl.py#L640-L840)
* **Status**: **RESOLVED**
* **Verification**: `SELECT ... FOR UPDATE` row locks prevent simultaneous submission race conditions. Transcription and AI grading run asynchronously outside of database transactions. Submitting out-of-order questions returns `HTTP 409 Conflict`.

### 5. Readiness Scoring Correctness
* **File**: [`backend/app/learner.py`](../backend/app/learner.py#L340-L440)
* **Status**: **RESOLVED**
* **Verification**: Profile with unmatched career correctly produces `fit = 0%`. ABL attempt with teacher grade (92.0) overrides raw AI score (45.0) in reviewed work. Duplicate scenario attempts are deduplicated. Unverified keyword provisional score is capped at 8.0% ($\le 35.0\%$).

---

## 4. Test Suite Execution (`verify_cohort_security.py`)

The automated verification suite [`backend/scripts/verify_cohort_security.py`](../backend/scripts/verify_cohort_security.py) executes with 100% pass rate:
```
============================================================
CELTM V2 Cohort Security & Assessment Reliability Test Suite
============================================================
[x] Migration 015 registered.

--- Test 1: Cryptographic Authentication Enforcement ---
PASSED: Unsigned token strictly rejected with HTTP 401 Unauthorized.

--- Test 2: SEB Request Hash Enforcement ---
PASSED: User-Agent spoofing without SEB cryptographic hash rejected with HTTP 401.

--- Test 3: Answer Material Leakage Prevention in ABL Session ---
PASSED: Candidate scenario object strictly withholds solution outlines, expected invariants, and grading rubrics.

--- Test 4: Single-Use Launch Ticket Atomic Consumption ---
PASSED: First exchange of launch ticket succeeded and consumed ticket.
PASSED: Replay attack on consumed launch ticket strictly rejected with HTTP 401 Unauthorized.

--- Test 5: Readiness Scoring Correctness & Teacher Override ---
PASSED: Teacher score override (92.0) honored over raw AI (45.0).
PASSED: Duplicate ABL scenarios deduplicated (1 unique observation).
PASSED: Unmatched career produces fit = 0% without silent default.
PASSED: Unverified keyword provisional score clamped to conservative bound (8.0% <= 35.0%).

============================================================
ALL 5 COHORT RELIABILITY & SECURITY ASSERTIONS PASSED (100%)
============================================================
```

---

## 5. Assessment Area Deep Audit & Production Hardening

A brutal code audit of the Assessment Subsystems identified 6 critical issues which have now been directly resolved:

| Subsystem | Identified Vulnerability / Defect | Production Remediation |
|---|---|---|
| **CBT Standard (`assessments.py`)** | **Blind Length Auto-Pass**: Any long answer $\ge 20$ characters received 100% full credit, regardless of content. | Replaced with semantic keyword coverage against instructor model answer rubrics ($\ge 50\% = 100\%$, $25\text{-}50\% = 50\%$, $< 25\% = 25\%$). |
| **CBT Timers (`assessments.py`)** | **In-Flight Submission Rejection**: Submissions reaching the backend seconds after deadline due to network transit latency were expired with all answers discarded. | Added a standard 30-second network latency grace window for final payload submission before strict expiry. |
| **Teacher Portal (`InstitutionAssessmentsPage.tsx`)** | **Deceptive Telemetry Badges**: Displayed static hardcoded badges for Gaze Tracking, Face Pose, and Filtered Audio when no computer vision AI exists. | Replaced with genuine, data-backed telemetry from `attempts.events`: Tab Switch/Blur Count, Fullscreen Exits, SEB Enforcement, and Proctor Extensions. |
| **Teacher Portal (`InstitutionAssessmentsPage.tsx`)** | **Fabricated Submission Fallback**: Empty candidate submissions fell back to a hardcoded paragraph about microservices. | Removed fabricated text; displays accurate "No candidate submission content recorded for this session". |
| **Oral Defense (`ApplicationBasedLearningTab.tsx`)** | **Silent Microphone Failure**: Mic denial or hardware failure was swallowed; student was left talking to an inactive recorder with a countdown running. | Detects mic errors, halts recording timer, displays an alert, and provides an instant 1-click fallback to CELTM Write mode. |
| **Oral Defense Audio (`abl.py`)** | **Audio Discarded After Transcription**: Audio bytes were sent to Whisper and immediately discarded; evaluators could not listen to candidate recordings. | Persists `.webm` audio to `uploads/abl_recordings/` and provides authenticated audio streaming endpoint `/api/abl/recordings/{attempt_id}/{scenario_id}`. |

---

## 6. Question Authoring, Ingestion & Multi-Modal Routing Audit

Following the assessment subsystem audit, the question feeding and authoring pipelines were enhanced to support modular institution and platform workflows:

| Capability | Previous Posture | Production Implementation |
|---|---|---|
| **Question Modality Routing** | Questions were exclusively coupled to CBT exams. | **Multi-Modal Availability**: Non-MCQ questions (Short Answer, Long Answer, Code Snippets) automatically ingest into `celtm.abl_scenarios`, activating them in Oral Defense (voice) and CELTM Write sessions. MCQ questions remain strictly closed-book CBT benchmarks. |
| **Defense Timers** | Timers were globally fixed in code. | Configurable per question: **Read/Prep Time** (15s–300s) and **Verbal Defense Time** (30s–600s). |
| **Faculty Question Bank Ingestion** | Teachers could only queue questions for an individual exam. | Added dual-pathway ingestion: Teachers can queue questions for an exam AND/OR push them directly to their institution's permanent question repository (`celtm.questions`). |
| **PostgreSQL Ingestion & SQL Console** | No database-level export or batch execution was available to staff. | Live PostgreSQL DDL/DML compiler (with copy & download) plus a batch SQL execution console running inside isolated, transaction-wrapped tenant boundaries. |
| **Dimension & Subject Flexibility** | Static dropdown limited to 6 legacy hardcoded values. | Typeable Subject & Question Type fields with datalist auto-suggestions and quick-preset chips. |

---

## 7. Summary Verdict
The application backend and assessment frontend have been directly corrected to eliminate the security bypasses, answer disclosures, scoring fallbacks, concurrency race conditions, and assessment telemetry exaggerations. Exaggerated claims have been replaced with verifiable telemetry, establishing a sound, rigorous foundation for institutional cohort deployment.
