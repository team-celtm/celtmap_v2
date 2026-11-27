# CELTMAP V2 — Production Changelog & Architectural Audit Trail

**Repository**: [`https://github.com/team-celtm/celtmap_v2`](https://github.com/team-celtm/celtmap_v2)  
**Committer**: `Zian-Surani`  
**Date**: 27 November 2026 (Asia/Calcutta)  
**Scope**: Production Readiness, Assessment Security, Multi-Modal Question Ingestion & Faculty Tooling  

---

## Executive Summary

This document records all architectural improvements, security hardening, and assessment enhancements implemented in **CELTMAP V2**. The primary objective was transitioning from prototype-level features to a battle-tested, secure, and production-ready assessment infrastructure for higher education cohorts.

```mermaid
timeline
    title CELTMAP V2 Evolution & Hardening Milestones
    22 Nov 2026 : Security & Cryptographic Auth Hardening
                : Zero Answer Leakage in Student Payloads
                : Safe Exam Browser Single-Use Tickets
    25 Nov 2026 : Non-Blocking Asynchronous AI Pipeline
                : Concurrency Row Locking (FOR UPDATE)
                : Honest Evidence & Anti-Inflation Scoring
    27 Nov 2026 : Student Assessment Visibility Resolution
                : Modular Typeable Subjects & Question Types
                : Super Admin Multi-Modal Question Bank Suite
                : Faculty Interactive Question Ingestion & SQL Console
                : Production Git Packaging for team-celtm/celtmap_v2
```

---

## 1. Security & Cryptographic Authentication

### 1.1 Cryptographic JWT Verification (`backend/app/auth.py`)
- **Vulnerability**: If Supabase Auth rejected a token or timed out, a fallback routine decoded the unverified JWT base64 payload and looked up the user ID or email without checking the cryptographic signature, allowing arbitrary user impersonation.
- **Resolution**: Removed the unverified decode fallback. All authentication calls strictly validate tokens against Supabase Auth (`GET /auth/v1/user`). Unsigned or forged tokens immediately return `HTTP 401 Unauthorized`.
- **Immediate Suspension Eviction**: The in-memory token cache now actively validates `suspended_at IS NULL` against PostgreSQL. Suspended accounts are immediately evicted and blocked (`HTTP 403 Forbidden`).

### 1.2 Safe Exam Browser (SEB) Hardening (`backend/app/assessments.py`, `backend/app/seb.py`)
- **Vulnerability**: SEB check previously accepted spoofed User-Agent strings (`SafeExamBrowser/3.5.0`) or reused launch tickets past expiration.
- **Resolution**:
  - Removed User-Agent sniffing as a bypass. Requests in SEB mode strictly enforce `X-SafeExamBrowser-RequestHash` cryptographically computed with the Browser Exam Key (BEK).
  - Launch tickets are restricted to **single-use** with a strict 15-minute lifespan.
  - Ticket exchange (`/api/seb/exchange-ticket`) atomically consumes the ticket in PostgreSQL (`UPDATE seb_launch_tickets SET used_at = now() WHERE used_at IS NULL`). Replay attacks strictly fail with `HTTP 401`.

---

## 2. Assessment Integrity & Anti-Leakage

### 2.1 Answer Material Sanitization (`backend/app/abl.py`, `backend/app/views.py`)
- **Vulnerability**: The `/api/abl/session` endpoint returned complete scenario objects, including `expected_invariants`, `sample_solution_outline`, and rubric criteria during active candidate exams. In addition, classroom assignment responses included `modelAnswer` for published assignments prior to grading.
- **Resolution**:
  - Implemented `sanitize_scenario_for_student` in `backend/app/abl.py`. During active examinations, candidate payloads only receive the scenario prompt, deliverables, constraints, and invariant counts. Solutions and rubrics are withheld until attempt completion.
  - In `backend/app/views.py`, `modelAnswer` is hidden from student endpoints until the student submission is evaluated and graded.

### 2.2 Concurrency Locking & Idempotent Submission Handling (`backend/app/abl.py`)
- **Vulnerability**: ABL submissions lacked row locks and sequence checks, permitting duplicate submissions, out-of-order responses, or race condition score overwrites.
- **Resolution**:
  - Added strict sequence validation: submitted scenario must match `scenario_ids[current_index]`, otherwise returning `HTTP 409 Conflict`.
  - Added idempotency handling: repeated calls return the existing evaluation safely without double-scoring.
  - Uses PostgreSQL `SELECT ... FOR UPDATE` row locks to serialize concurrent writes.

---

## 3. Asynchronous AI Pipeline & Scoring Integrity

### 3.1 Non-Blocking AI Execution (`backend/app/abl.py`)
- **Issue**: Transcription (Whisper) and AI rubric grading were executing while holding an open database transaction, causing connection pool exhaustion and database timeouts.
- **Resolution**: Database transactions now commit submission payloads immediately. Audio transcription and AI evaluation run asynchronously outside database transactions. Transcription network errors return `HTTP 502 Bad Gateway` rather than incorrectly recording zero points.

### 3.2 Honest Readiness & Anti-Inflation Scoring (`backend/app/learner.py`)
- **Defects Addressed**:
  - Unmatched careers previously defaulted to the first career in the database. Now correctly computes `fit = 0%`.
  - Missing or zero evidence scores no longer default to `85`.
  - Keyword provisional readiness is capped conservatively ($\le 35\%$).
  - ABL scenario drills deduplicate by scenario ID, preventing score stacking from repeated attempts.
  - Teacher grade overrides (`teacher_score`) deterministically replace raw AI scores in readiness calculations.
  - LinkedIn profile URLs are labeled honestly as `Unverified external link submitted by candidate; pending review`.

---

## 4. Assessment Visibility & UI Customization

### 4.1 Student Dashboard Assessment Visibility (`backend/app/staff_portal.py`, `backend/app/assessments.py`)
- **Issue**: Assessments scheduled by faculty were not consistently displaying on student candidate dashboards.
- **Resolution**:
  - Corrected assessment creation queries to properly link candidate rosters and class IDs.
  - Ensured scheduled time windows (`opens_at`, `closes_at`) and status fields (`scheduled` / `active`) match candidate query filters.

### 4.2 Modular & Typeable Question Dimensions
- **Enhancement**: Transformed previously static select boxes into typeable input fields equipped with HTML5 datalists and quick-preset chips:
  - **Question Type**: Supports MCQ, Short Answer, Long Answer, True/False, Code Snippet, Essay, System Architecture.
  - **Subject / Capability Dimension**: Supports Operating Systems, Computer Networks, Distributed Systems, Database Engineering, Cloud Architecture, sys, ai, dat, fra, com, del.
  - **Answer Format Toggle**: Radio options (MCQ), deterministic key with `|` aliases, or rubric criteria.

### 4.3 Branding & Launch Button
- Updated primary launch CTA button to **"CELTMAP ->"** with enhanced contrast and focus styling.

---

## 5. Multi-Modal Question Ingestion & PostgreSQL Console

### 5.1 Multi-Modal Availability Rules
- **Multiple Choice (MCQ)**: Exclusively routed to timed, closed-book objective benchmark examinations (**CBT Benchmark Only**).
- **Non-MCQ (Short Answer & Long Answer)**: Ingested into `celtm.questions` and `celtm.abl_scenarios`, making them instantly active for:
  - **Oral Defense**: High-pressure voice interview defense with configurable Read/Prep and Verbal defense timers.
  - **CELTM Write**: System architecture invariant and trade-off defense.

### 5.2 Super Admin Question Feeding Suite (`frontend/src/pages/admin/AdminQuestionsPage.tsx`)
- Interactive UI to feed questions into the global pool.
- Live generated PostgreSQL DDL/DML compiler with copy and download utilities.
- Raw PostgreSQL execution console.

### 5.3 Faculty Question Ingestion Suite (`frontend/src/pages/institution/InstitutionAssessmentsPage.tsx`, `backend/app/staff_portal.py`)
- **Dual Ingestion Paths**:
  - `+ Add Question to Assessment Queue`: Queues custom questions for the active cohort exam.
  - `Push Directly to Institution Bank`: Calls `POST /api/staff/questions/feed` to permanently approve and store the question under `institution_id = user["institution_id"]`.
- **PostgreSQL Format & SQL Console SubTab**:
  - Live generated SQL compiled dynamically from draft state.
  - Transaction-wrapped batch execution endpoint (`POST /api/staff/questions/sql`) that safely normalizes standalone `BEGIN; ... COMMIT;` wrappers.

---

## 6. Verification & Automated Test Records

| Test Suite | Purpose | Status |
|---|---|---|
| `backend/tests/test_teacher_questions.py` | Validates teacher MCQ routing, non-MCQ Oral/Written ingestion into `abl_scenarios`, institutional tenancy, and batch SQL execution. | **PASSED** (2/2 tests) |
| `backend/tests/test_portal.py` | Validates student submission atomicity, time extensions, grade overrides, and institution isolation. | **PASSED** |
| `backend/tests/test_seb_enforcement.py` | Validates SEB request hash enforcement, rejection of spoofed User-Agents, and single-use launch tickets. | **PASSED** |
| `frontend` (TypeScript & Vite Build) | Full production compilation (`npm run build`). | **PASSED** (0 errors) |

---

## Summary of Modified Files

```
backend/
├── app/
│   ├── abl.py                     # Sanitization, FOR UPDATE locks, non-blocking AI
│   ├── assessments.py             # SEB request hash enforcement & candidate filtering
│   ├── auth.py                    # Strict Supabase JWT validation & suspension eviction
│   ├── learner.py                 # Anti-inflation scoring, honest evidence, teacher overrides
│   ├── seb.py                     # Single-use launch tickets & hash validation
│   ├── staff_portal.py            # Question feed endpoint, batch SQL console, abl ingestion
│   └── views.py                   # Model answer masking
└── tests/
    └── test_teacher_questions.py  # Comprehensive multi-modal & SQL test suite

frontend/
├── src/
│   ├── context/
│   │   └── StaffContext.tsx       # feedQuestion & executeQuestionSql API methods
│   └── pages/
│       ├── admin/
│       │   └── AdminQuestionsPage.tsx # Super Admin Question Ingestion suite
│       └── institution/
│           └── InstitutionAssessmentsPage.tsx # Teacher Question Authoring, Modals, Timers, SQL Console
├── README.md                      # Comprehensive project documentation
└── .gitignore                     # Repository-wide ignore rules
```
