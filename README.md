# CELTMAP V2 — Continuous Engineering & Leadership Talent Mapping Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Frontend: React 19](https://img.shields.io/badge/Frontend-React%2019%20%7C%20TypeScript%20%7C%20Vite-61DAFB.svg)](frontend)
[![Backend: FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.11-009688.svg)](backend)
[![Database: PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%20%7C%20Supabase-336791.svg)](backend/migrations)
[![Security: Hardened](https://img.shields.io/badge/Security-Cryptographic%20SEB%20%26%20JWT-10B981.svg)](docs/PRODUCTION_SECURITY_AND_CONSTRAINTS_AUDIT.md)

**CELTMAP** is an enterprise talent-mapping, verifiable skill credentialing, and multi-modal assessment platform designed for engineering universities and technical institutions. It transitions institutions away from unverified resume self-claims by pairing automated evidence verification, continuous curriculum mapping, and multi-modal assessment defenses into a tamper-evident **Verifiable Skill Passport**.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph "Student Experience"
        S1["Candidate Registration & Onboarding"] --> S2["Resume / Portfolio / GitHub Ingestion"]
        S2 --> S3["Deterministic Invariant Roadmap & Gaps"]
        S3 --> S4["Multi-Modal Assessment Defense"]
        S4 --> S5["Tamper-Evident Skill Passport"]
    end

    subgraph "Assessment Delivery Engine"
        A1["CBT Objective Benchmark Exams (MCQ)"]
        A2["Oral Defense (Spoken Voice Interview)"]
        A3["CELTM Write (Architecture & Invariant Defense)"]
        A4["Safe Exam Browser (SEB) Cryptographic Gate"]
    end

    subgraph "Faculty & Admin Operations"
        F1["Modular Assessment Authoring"] --> F2["Push 1 Question / Cohort Queue"]
        F1 --> F3["Direct Institution Bank Ingestion"]
        F1 --> F4["PostgreSQL DDL/DML Compiler & Batch SQL"]
        F5["Student Progress, Analytics & Grade Overrides"]
    end

    subgraph "High-Integrity Backend (FastAPI + PostgreSQL)"
        B1["Supabase Cryptographic JWT Verification"]
        B2["PostgreSQL FOR UPDATE Concurrency Locks"]
        B3["Non-Blocking Asynchronous AI Pipeline (Whisper + GPT)"]
        B4["Sanitized Question Delivery (Zero Answer Leakage)"]
    end

    S4 --> A1 & A2 & A3
    A4 -.-> A1 & A3
    F2 & F3 & F4 --> B4
    B1 & B2 & B3 & B4 --> S4
    F5 --> S5
```

---

## ✨ Core Platform Capabilities

### 1. Multi-Modal Assessment Engine
- **Closed-Book Objective Benchmarks (MCQ)**: Timed, deterministic computer-based examinations with secure client-side and server-side state evaluation.
- **Oral Defense (`verbal`)**: High-fidelity conversational oral defense sessions evaluating architecture invariants, technical trade-offs, and reasoning under pressure. Includes configurable **Read / Prep** and **Verbal Defense** timers.
- **CELTM Write (`written`)**: In-depth written problem synthesis requiring system architecture defense, trade-off justification, and invariant proofs.
- **Safe Exam Browser (SEB) Hardening**: Cryptographic Browser Exam Key (BEK) request hash verification (`X-SafeExamBrowser-RequestHash`) and atomic, single-use 15-minute launch tickets.

### 2. Faculty & Super Admin Question Ingestion Suite
- **Push 1 Question (Interactive UI)**: Authors custom questions on the fly with modular, typeable Question Types (MCQ, Short Answer, Long Answer, Code Snippet, System Architecture) and typeable Subject/Capability Dimensions.
- **Multi-Modal Routing**: Non-MCQ questions automatically feed into both the institution's question pool (`celtm.questions`) and scenario repository (`celtm.abl_scenarios`) for immediate use in Oral Defense and CELTM Write assessments.
- **PostgreSQL Format Availability**:
  - Live generated DDL/DML syntax compiler with **Copy SQL** and **Download .sql** utilities.
  - Raw PostgreSQL **Batch Execution Console** with automatic `BEGIN; ... COMMIT;` transaction unwrapping and institutional tenancy boundaries.

### 3. Trust, Security & Concurrency
- **Cryptographic JWT Validation**: Direct verification via Supabase Auth (`/auth/v1/user`). Unsigned or forged tokens are strictly rejected with `HTTP 401 Unauthorized`.
- **Zero Answer Leakage**: All student payloads (`/api/abl/session`, `/api/assessments/*`, `/api/classroom/*`) are cryptographically sanitized. Expected invariants, sample solution outlines, and model answers are stripped until grading completes.
- **Atomic Concurrency Protection**: High-throughput student submissions use PostgreSQL `SELECT ... FOR UPDATE` row locks to prevent duplicate progression, overwrite collisions, and race conditions.
- **Non-Blocking AI Pipeline**: Audio transcription (Whisper) and rubric scoring (GPT-4o) execute asynchronously outside open database transactions, preserving database connection pool health.
- **Honest Readiness Scoring**: Unmatched careers yield `0% fit` rather than defaulting arbitrarily; keyword provisional readiness is strictly capped ($\le 35\%$), and faculty grade corrections deterministically override raw AI scoring.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Lucide / Material Symbols, KaTeX |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic V2, Starlette |
| **Database** | PostgreSQL 15+ (Supabase connection pooler via `psycopg` & `psycopg_pool`) |
| **AI & Voice Services** | OpenAI Whisper API (transcription), OpenAI GPT-4o (rubric evaluation) |
| **Proctoring** | Safe Exam Browser (SEB) with Browser Exam Key (BEK) request hashing |
| **Testing** | Pytest, Hypothesis, FastAPI TestClient, Vitest |

---

## 📁 Repository Structure

```
CELTMAP V2/
├── backend/                        # FastAPI Application & Migrations
│   ├── app/
│   │   ├── abl.py                  # Application-Based Learning & Multi-Modal Assessment
│   │   ├── assessments.py          # CBT Assessments, Scheduling & Attempt Tracking
│   │   ├── auth.py                 # Cryptographic Authentication & Role Verification
│   │   ├── db.py                   # Psycopg Connection Pool & Transaction Manager
│   │   ├── learner.py              # Skill Passport, Evidence Ingestion & Readiness Engine
│   │   ├── seb.py                  # Safe Exam Browser (SEB) Cryptographic Verification
│   │   ├── staff_portal.py         # Faculty Workflows, Question Feeding & SQL Console
│   │   └── views.py                # Student Classroom & Sanitized Submission Views
│   ├── migrations/                 # PostgreSQL DDL/DML Schema Migrations
│   └── tests/                      # Automated Integration & Security Test Suites
├── frontend/                       # Vite + React 19 TypeScript Application
│   ├── src/
│   │   ├── components/             # Bento Cards, Glassmorphic UI & Defense Modals
│   │   ├── context/                # StaffContext, AuthContext, CandidateContext
│   │   ├── pages/
│   │   │   ├── candidate/          # Student Dashboard, Assessment Room, Passport
│   │   │   ├── institution/        # Institution Assessments, Question Bank, Analytics
│   │   │   └── admin/              # Super Admin Question Feeder & Institutional Config
│   │   └── index.css               # Design System & Styling Tokens
├── docs/                           # Architecture, Audit & Security Documentation
│   ├── CHANGELOG_V2_PRODUCTION_AUDIT.md # Comprehensive Record of V2 Updates
│   ├── PRODUCTION_SECURITY_AND_CONSTRAINTS_AUDIT.md # Security Audit
│   └── V2_RELIABILITY_STATUS.md    # Assessment Reliability Verification Report
└── .gitignore                      # Git Ignore Configuration
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or later
- **Python**: v3.11.0 or later
- **PostgreSQL**: v15.0 or later (or Supabase project)

### 1. Environment Setup

Copy the environment template in the `backend/` directory:
```bash
cp backend/.env.example backend/.env
```

Configure your environment variables:
```ini
DATABASE_URL=postgresql://postgres:[PASSWORD]@[HOST]:[PORT]/postgres?sslmode=require
SUPABASE_URL=https://[YOUR_PROJECT_REF].supabase.co
SUPABASE_KEY=[YOUR_SUPABASE_SERVICE_ROLE_OR_ANON_KEY]
AI_ENABLED=true
OPENAI_API_KEY=sk-...
PUBLIC_APP_URL=http://localhost:5173
```

### 2. Backend Installation & Startup

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```
The FastAPI documentation will be available at `http://127.0.0.1:8001/docs`.

### 3. Frontend Installation & Startup

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
Open `http://127.0.0.1:5173` in your browser.

---

## 🧪 Testing & Verification

Run the automated integration and security test suite:
```bash
pytest -o pythonpath=backend backend/tests/test_teacher_questions.py
pytest -o pythonpath=backend backend/tests/test_portal.py
pytest -o pythonpath=backend backend/tests/test_seb_enforcement.py
```

Run frontend production bundle validation:
```bash
npm --prefix "frontend" run build
```

---

## 🔒 Security Posture & Responsible Disclosure
CELTMAP V2 enforces zero-trust evaluation:
1. All client payloads are sanitized against schema definitions via Pydantic V2.
2. In-flight examination payloads never contain answer keys, rubrics, or expected invariants.
3. Account suspensions take effect immediately across all active token sessions without delay.
4. For security audit reports and threat modeling details, refer to [`docs/PRODUCTION_SECURITY_AND_CONSTRAINTS_AUDIT.md`](docs/PRODUCTION_SECURITY_AND_CONSTRAINTS_AUDIT.md).

---

## 📄 License & Maintainers
- **Author / Committer**: `Zian-Surani` (zian.surani@gmail.com)
- **Organization**: `team-celtm`
- **Repository**: [https://github.com/team-celtm/celtmap_v2](https://github.com/team-celtm/celtmap_v2)
- **License**: MIT
