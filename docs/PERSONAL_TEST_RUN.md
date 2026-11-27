# CELTM V2 personal test run

## Start the app

Backend terminal, from `backend`:

```powershell
python -m pip install -r requirements.txt
python migrate.py
python seed_samples.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Frontend terminal, from `frontend`:

```powershell
npm install
npm run dev
```

Open http://localhost:5173. Health endpoint: http://localhost:5173/api/health.
The credentials in backend/.env belong to the new Supabase project. Migrations are additive and checksummed; no V1 schema or question bank was imported.

## Accounts and institution selection

- The previous Auth account, empty application profile and reserved access for `zian.surani@gmail.com` were removed at your request. Its identities and sessions were deleted by Supabase's FK cascades. No work or class data existed on that account.
- If you have already registered again, use your existing login. Do not delete or recreate that account. New registrations choose SRMIST and confirm their email. No password is stored in these docs.
- `zs4951@srmist.edu.in` remains the SRMIST institution administrator email. Existing verified staff use `/staff`; otherwise the super-admin issues a private activation link. Staff do not use student signup.
- Institution selection appears only on signup. Subsequent sign-ins use email and password and route according to the server-assigned role.
- The signup registry comes from the database. Selecting an institution grants student affiliation only; it does not grant teacher/admin privileges or automatically enroll someone in a class.
- SRMIST is the initial provisioned institution. A trusted operator can add another with `python manage_institutions.py --add "Institution name"`. To grant platform administration to a verified institution administrator, use `python manage_institutions.py --grant-platform-admin EMAIL`. No institution administrator is automatically a platform super administrator.

## Student acceptance flow

1. Create account, select SRMIST, confirm email and sign in.
2. The main dashboard has the hero avatar, blurred content and the evidence-unlock popup. The gate is keyboard accessible and cannot be dismissed to access the other student pages.
3. Choose Add evidence, choose a career goal, and upload a readable PDF/DOCX/TXT/MD resume, paste evidence text, or add a supported profile/project link.
4. Save evidence. The dashboard unlocks. Refresh and sign in again: your goal, institution and evidence persist, with no repeat institution dropdown.
5. Evidence uploads extract text locally. GitHub links fetch public repository metadata, subject to GitHub availability/rate limits. LinkedIn links are saved only; there is no automatic LinkedIn scraping or ownership verification. Extracted keywords are provisional signals, not verified skills.
6. Open Assessment. Five sample assessments contain 15 distinct authored scenario questions. Each sample has three questions, a 15-minute server deadline and three permitted attempts. This intentionally small pool repeats on retakes and is labelled accordingly.
7. Enter the test lobby and start an assessment. Select answers and use Next; choices update immediately while saving in the background. Wait for the saved message before refreshing, then resume the active assessment. Submit and review the server-calculated score and explanations. Answer keys are withheld until submission and feedback release. Missing answers count as incorrect.
8. Open Practice. Five sample exercises are in the database. Submit a written response and optional link; it remains pending until an authorized teacher or institution admin reviews it. Submission alone does not increase capability.
9. Career Fit saves your target. Capability Reading separates graded scores from provisional document signals. Roadmap orders exercises by gaps and persists checklist progress without awarding readiness points. It also suggests matching teacher-shared resources for assessed gaps when available.
10. Skills Passport downloads an actual PDF of your evidence and results, labelled as a pilot record, not a proctored certification.
11. Opportunities and Weekly Briefing show institution-published content or honest empty states. Weekly activity counts use your stored records. Freshness retains the original interactive graph as an explicitly illustrative scenario; it does not change saved readiness scores.
12. Removing your last evidence item locks the dashboard again. Existing assessment/practice history is retained.

## Institution acceptance flow

1. Sign in at `/staff` with the verified institution-admin email.
2. Classes / Classroom setup: create a class, reserve a teacher account's role, and add verified student/teacher emails as class members. Role reservation does not send an invitation email.
3. Learning Materials: create a real file/link resource. Use one of the six capability dimension names as its skill tag if it should participate in dimension-based learning suggestions.
4. Assignments: publish an assignment with a real rubric and optional deadline. Link rubric criteria to skills explicitly. Student Practice > Your classroom exposes assigned work and notes.
5. Submit work as the student, then grade the latest version as staff. Skill-linked low scores propose matching resources; approve them to make the classroom recommendation visible to the student.
6. Assignments: review pending practice work in the existing review queue with a score and feedback. Only assigned teachers or same-institution admins can review it.
7. Question Bank: add a new scenario, distinct answer options, correct answer, explanation and provenance. Exact duplicates are rejected; high text similarity flags review. Teachers cannot approve their own versions. Admin approval is explicit and audited. Revised versions do not modify existing attempt snapshots. Shared sample questions are read-only.
8. Assessments: select a class and approved questions, set a timer, and publish. Teacher-created assessments withhold feedback until Release feedback is selected. Student attempts and recorded visibility signals are available to staff.
9. Students: inspect actual individual evidence and results. Reports: export actual institution records using the existing export control. No fake benchmarks, placements or classmates are seeded.
10. Staff & Settings: update the institution name and reserve account access. Publication APIs remain available; publication authoring has no control in the approved settings design. Unsupported global proctoring controls do not enforce security; assessment-specific settings do.

## Assessment security and pilot limits

- Timers, answer validation, ownership, attempt limits and final scoring are server-enforced. Submitting twice is safe; submitted answers cannot be changed. An expired attempt is finalized when accessed or when its learner portal is read.
- Questions and options are shuffled in an immutable server-side attempt snapshot. Samples are small fixed pools, not an adaptive psychometric bank.
- SEB-mode assessments require a Browser Exam Key and validate the documented request hash against the configured public URL. Ordinary browser requests are rejected. The actual installed SEB client, encrypted .seb file, URL filtering, quit behavior and supervised exam conditions still need device testing. Synthetic request-hash integration tests are not a real-device SEB certification.
- No website or browser can guarantee that cheating is impossible. Visibility events are review signals and never automatic cheating verdicts.
- Initial career fit uses explicit pilot curriculum targets. Unassessed dimensions get document keyword signals capped at 30; graded dimensions use latest assessment observations and teacher-reviewed work. This is not a validated industry-readiness instrument.
- Files are private and limited to 10 MB, temporarily stored as Postgres bytea. Move large libraries to private object storage before scaling. No code execution or malware scanning is provided.
- OpenAI is enabled for cached evidence/learning guidance and staff question drafts. The V1 key passed a synthetic live check. Grades and permissions remain server-enforced. See PLATFORM_AND_AI.md for setup, data sent and limits.

## SMTP: what is needed

Yes, hosted Supabase Auth SMTP can be configured from this repository using `backend/configure_smtp.py`. Adding SMTP variables to the app alone does not configure hosted Auth.

Supply these in the ignored backend/.env:

- SMTP_HOST and SMTP_PORT
- SMTP_USER and SMTP_PASSWORD (provider SMTP credential or app password)
- SMTP_FROM_EMAIL and SMTP_SENDER_NAME
- SUPABASE_ACCESS_TOKEN: a Supabase personal/management access token authorized for this project. The publishable key and Postgres password cannot configure Auth settings.

Run `python configure_smtp.py` to validate that the variables are present without changing anything. Run `python configure_smtp.py --apply` only when ready to apply them. The script configures SMTP, keeps email confirmation enabled, and sets the local callback URLs. It does not send email or print credentials. Actual signup/recovery delivery remains to be tested after configuration. A verified sender/domain may also be required by your SMTP provider.

Official references:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/redirect-urls
- https://safeexambrowser.org/developer/seb-integration.html

## Developer validation

`python -m pytest tests -q` uses Postgres transactions with complete rollback. Browser tests require Vite running on 127.0.0.1:5173, Python Playwright and installed Edge. Their auth identity is overridden only inside tests; API routes and DB persistence are real. No development auth bypass exists in the running app and tests send no real emails.

`npm run build` runs TypeScript and creates the production frontend bundle. Mock data modules and demo role shortcuts were removed. Test fixtures are not production seed data. The seed script only creates the explicit sample curriculum and career targets, never users, grades or activity.
