# CELTM V2 backend

A single FastAPI application using the new Supabase Auth and Postgres project. The fixed student/institution navigation and hero avatar are retained. Pages now use saved records rather than demo profiles and results.

See [Personal test run](../docs/PERSONAL_TEST_RUN.md) for account setup, test steps, SMTP configuration and known pilot limits.

## Run

```powershell
python -m pip install -r requirements.txt
python migrate.py
python seed_samples.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Run `npm run dev` from `frontend`, then open http://localhost:5173. The frontend proxies `/api` to port 8001. Existing backend/.env is ignored; .env.example documents variables without secrets.

## Implemented

- Verified Supabase authentication with HttpOnly cookies, signup-only institution selection and reserved staff roles.
- Persistent evidence onboarding, dashboard gate, local PDF/DOCX/text extraction, public GitHub metadata and recorded LinkedIn/project links.
- Career selection, transparent pilot capability readings, roadmap progress, learning suggestions and JSON passport export.
- Five sample assessments (15 questions), five sample practice exercises, server snapshots, autosave, timers, grading, results and attempt limits.
- Classroom permissions, assignments, private attachments, versioned submissions, rubric grading and teacher-approved material recommendations.
- Teacher practice review, institution student records, question version/review/duplicate workflow, class assessments, feedback release, publications and JSON reports.
- Restricted-assessment Browser Exam Key request validation. Actual SEB device/configuration testing remains outstanding.

## Database structure

All application tables live in the private `celtm` schema with RLS enabled and browser grants revoked. Backend operations explicitly enforce role, institution, class and ownership scopes. The privileged DB URL is never sent to the browser.

- Accounts: institutions, platform_admins, profiles, account_invites, classes, class_memberships.
- Evidence and capability inputs: careers, skills, evidence, skill_observations.
- Classroom: assignments, assignment_skills, assignment_files, files, submissions, evaluations, materials, recommendations.
- Assessments: questions, question_versions, assessments, assessment_questions, attempts.
- Practice and activity: practice_exercises, practice_submissions, roadmap_progress, publications, saved_publications, audit_events.

Migrations are additive and checksummed. Seed runs are idempotent; they preserve published content and never insert user progress. Question/attempt snapshots keep answer keys server-side.

## Validation and limitations

Run `python -m pytest tests -q` with Vite running for browser tests; tests roll back their DB rows. Run `npm run build` in frontend. Real SMTP delivery and a configured SEB client still need external setup/testing. The readiness formula is explicitly a pilot heuristic, not validated industry calibration. Private file bodies use Postgres bytea with a 10 MB cap for this pilot; production object storage, upload scanning and deployment hardening are separate work.

No OpenAI or Gemini API is required for the implemented pilot. V1 OpenAI configuration is retained server-side with AI_ENABLED=false.
