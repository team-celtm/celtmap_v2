# CELTM V2: backend, secure assessments, and teacher workflows

Recorded: 2026-11-06 (Asia/Calcutta)

## Purpose and status

This document preserves the last two development recommendations discussed with the user. It is a planning handoff, not a claim that these features are implemented. Saving this document does not authorize database migrations or implementation.

The user requested a new question database, retention of V1 login and admin/teacher workflows, and a simpler, lightweight platform. The proposed teacher assignment workflow belongs within Practice. Map V1's actual permissions before implementing a distinct teacher role; do not assume a complete teacher workspace already exists.

## 1. Backend and secure assessment recommendation

### Architecture and scope

Use one modular backend application and the new Supabase database. Preserve useful V1 behavior, but rebuild its scoring rules and data relationships.

| Module | Responsibilities |
| --- | --- |
| Accounts and permissions | Student authentication, admin access, explicitly scoped teacher permissions |
| Evidence | Resume extraction, uploads, profile links, processing status, deduplication, review status |
| Careers and skills | Role catalog, concrete skill requirements, learner target selection |
| Question bank | Fresh questions, skill mapping, versioning, duplicate checks, teacher review, publication |
| Assessments | Assignments, balanced question selection, attempts, autosave, server deadlines, grading, history |
| Capability and passport | Evidence-backed skill observations, versioned scoring, passport snapshots |
| Roadmap and practice | Recommended actions, submissions, feedback, reassessment |
| Staff operations | Student progress, assessment management, question review, audit history |

Keep Opportunities, Freshness, and Weekly briefing in the approved UI. Their initial backend implementations can use curated opportunities, evidence-age reminders, and teacher/admin-published briefings.

Reuse V1 question snapshots, answer persistence, file handling, and appropriate administrative workflows. Do not transplant arbitrary readiness formulas or duplicate stored score representations.

### Question quality

A new database alone does not fix question quality. Use a draft -> duplicate check -> review -> publish -> monitor/retire lifecycle. Each published question needs a specific skill, answer or rubric, explanation, difficulty, and provenance. Flag both exact duplicates and reworded equivalents. AI-generated questions enter review, not automatic publication.

Freeze published versions used by attempts. Avoid recently exposed questions and disclose inadequate pool size rather than silently repeating questions. Distinguish practice exposure from formal assessment evidence.

### Two assessment modes

| Property | Practice | Formal assessment |
| --- | --- | --- |
| Access | Ordinary browser | Restricted browser for designated exams |
| Resources | Allowed according to the exercise | Explicitly allowed resources |
| Feedback | Immediate where appropriate | After submission or exam closure |
| Attempts | Repeatable | Teacher-configured limits |
| Passport effect | Practice history; evaluated work may create observations | Evaluated evidence with conditions recorded |

### Backend-enforced safeguards

- Keep answer keys and grading secrets off the frontend.
- Authorize every attempt and answer request.
- Enforce deadlines using server time, including after reconnection.
- Snapshot the questions and rubric used for an attempt.
- Select balanced question sets and randomize answer order where semantically valid.
- Prevent simultaneous active sessions for an attempt, with controlled recovery.
- Autosave answers; preserve progress through interruptions.
- Make submission retry-safe and prevent answer changes after final submission.
- Delay explanations until the assessment window closes where appropriate.
- Audit teacher overrides and record integrity events for review.

### Security limits

Never promise a cheating-proof environment. A normal website cannot lock down a student's device, and even a restricted browser cannot prevent use of a separate phone or outside assistance.

Fullscreen exits and page-visibility changes are signals, not proof of cheating. Do not automatically fail students merely after a small number of focus changes. Account for accessibility tools, interruptions, and connectivity problems; provide reviewable events and clear rules.

### Recommended free software: Safe Exam Browser (SEB)

Use SEB for teacher-designated formal exams, while keeping routine practice in a normal browser. SEB is free/open-source and provides configurable restrictions on supported Windows, macOS, and iOS devices. Device compatibility must be checked before scheduling a restricted exam.

Proposed flow:

1. Student reads assessment instructions and device requirements.
2. Compatibility check and a mock exam verify the setup.
3. Launch secure assessment opens the configured exam in SEB.
4. Backend verifies the permitted exam configuration/browser using the documented SEB integration mechanism.
5. A focused exam screen provides progress, autosave, and submission.
6. Final submission ends the attempt and permits a controlled exit.

Implement the documented Browser Exam Key/configuration validation. Do not rely on a browser-name or user-agent check alone. Confirm supported protocol and platform behavior during implementation.

Free software does not eliminate hosting, implementation, support, or invigilation costs. For higher-stakes passport verification, combine controlled assessments with supervision or a brief teacher review of the student's work. Defer automated webcam/gaze-based accusations from the first release.

Sources checked during the discussion:

- https://safeexambrowser.org/about_overview_en.html
- https://safeexambrowser.org/developer/seb-integration.html
- https://www.safeexambrowser.org/alliance/benefits.html
- https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API/Guide
- https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event

### Configuration status

The session-pooler connection was tested successfully with SSL and a read-only transaction. At that check, the public schema had zero tables. This is historical verification, not a guarantee of the current schema state.

Configuration was saved locally in `backend/.env`; root and backend `.gitignore` files exclude environment files. No schema was created as part of the connection check. Do not copy credentials into this handoff, frontend code, or version control. Verify configuration loading when implementing the backend.

## 2. Teacher assignments and notes within Practice

### Product boundary

Build a focused classroom assignment workflow, not a full Google Classroom replacement:

Teacher assigns work -> student submits evidence -> teacher evaluates it -> relevant skill observations and roadmap progress update.

Keep the approved top-level navigation unchanged. Within Practice, provide:

- Recommended practice
- Class assignments
- Notes & resources

Teachers manage these through their separate workspace.

### Initial feature set

| Teacher | Student |
| --- | --- |
| Select an authorized class/cohort | See materials and work assigned to their class |
| Publish notes, files, and resource links | View/download learning materials |
| Create assignments with instructions, deadline, and attachments | Read requirements; submit files, links, or text |
| Attach relevant skills and a simple rubric | See evaluation criteria before submission |
| Review submissions and give feedback | See Submitted, Needs revision, Reviewed, or Late status |
| Allow resubmission | Submit revisions while retaining previous versions |

### Scoring and access rules

- Reading notes or downloading resources does not increase readiness.
- Submission is not verification.
- A teacher evaluation can create skill evidence when supported by a skill-linked rubric. A generic homework grade must not automatically change readiness.
- Preserve the review, rubric version, submission version, and reviewer supporting each observation.
- Teachers access only their authorized classes; students access class materials and their own submissions.
- Treat ordinary assignments as open-resource work. Use the separate formal Assessment flow for controlled exam conditions.
- Keep student files in private object storage with permission-controlled retrieval.

### Data concepts

Introduce explicit classes/cohorts, memberships, teaching materials, assignments, submission versions, and reviews. Reuse shared identity, skill, evidence, storage, and audit entities rather than creating parallel systems. Distinguish classroom assignments from formal exam assignments in naming and behavior.

### Defer from the initial release

Classroom chat, attendance tracking, live classes, parent accounts, and a complex gradebook.

## Suggested implementation order

1. Confirm roles, class membership, and permissions.
2. Design the new schema and versioned question-review workflow.
3. Implement reliable server-controlled assessments and result history.
4. Implement teacher materials, assignments, submission versions, and review.
5. Connect reviewed outcomes to skill observations, roadmaps, and passport history.
6. Integrate and test SEB for designated formal exams.

Keep ordinary student workflows lightweight throughout. Record the conditions under which evidence was assessed rather than treating all results as equally verified.
