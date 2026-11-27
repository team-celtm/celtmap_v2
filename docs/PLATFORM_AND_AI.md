# Platform access, AI and PDF export

## Entry points

- Students: normal portal sign-in/signup at `/`.
- Institution administrators and teachers: `/staff`. No staff self-registration is available. The existing Student/Teacher controls retain their design and navigate between the respective entry points.
- Platform owner: `/super-admin`, with its own login and HttpOnly cookies scoped to `/api/super-admin`. Student/staff sessions cannot authorize platform endpoints.

The initial platform email is `celtm.global@gmail.com`. Its private seven-day setup link is in `SUPER_ADMIN_SETUP.private.txt` (ignored by Git). Open it locally, choose a password, confirm the email, then sign in at `/super-admin`. The application does not store a plaintext password. The address is reserved; setup and email confirmation still require the owner.

The platform owner creates an institution and assigns an institution administrator or teacher email. The returned private activation link is shared internally. Institution administrators may also issue teacher links for their own institution through the existing Invite Faculty action. Teachers cannot assign access. Student accounts and cross-institution staff emails cannot be repurposed by this flow. Institution-admin assignments remain platform-owned.

Activation links expire after seven days and are stored only as hashes. A replacement invalidates earlier links. Users choose their own password and confirm mailbox ownership through Supabase. Role and institution come from server reservations, never signup metadata. Existing verified staff sign in directly at `/staff`.

No automatic invitation email is sent when a link is created. Opening an activation link and submitting the form requests Supabase's confirmation email. Delivery depends on the Supabase email service/SMTP. Add the local origins plus `/staff` and `/super-admin` to Supabase Auth redirect allowlists; `configure_smtp.py` now includes these when explicitly applied with management credentials. The existing database and publishable keys do not authorize changing hosted Auth configuration.

To reissue a platform setup link locally, a trusted operator can run `python manage_institutions.py --grant-platform-admin celtm.global@gmail.com` from backend. This rejects email addresses already attached to student/institution profiles.

## AI behavior

`AI_ENABLED=true` uses the existing private V1 OpenAI key and configured chat model. A live provider check succeeded using synthetic evidence. No Gemini key is needed.

- Evidence interpretation: summaries and limitations based on extracted text, rendered in the existing evidence cards.
- Personalized guidance: current goals, provisional/assessed readings and reviewed work inform the existing dashboard copy and roadmap recommendations.
- Question drafting: Draft with AI inside the existing question editor populates an editable draft. Save Draft for Review uses the existing duplicate checks and review/approval workflow. AI never automatically publishes an assessment question.

Guidance is cached by input fingerprint, processed after the HTTP response, and regenerated when relevant records change. A failed provider request leaves existing evidence and scores intact, reports AI unavailable, and retries later. Interrupted pending work can be retried on the next portal visit. This is a small-process background implementation, not a distributed job queue.

The backend uses a strict structured-output schema constrained to actual exercise/evidence identifiers, then validates the result again. Live guidance for the current learner was generated successfully. AI cannot write grades, readiness scores, roles or approval decisions. Question requests are limited to one per staff member per minute. Student guidance has a short cooldown and per-input caching.

Evidence excerpts, goal, capability readings and reviewed-work feedback are sent to OpenAI. Direct profile name/email fields are excluded, and common email/phone forms are redacted from prose. This is not complete anonymization of resume text. No answer keys from active assessments are sent. API costs apply to these enabled features.

Reference used for JSON response handling: https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat . Responses are also validated in application code.

## Skill Passport

The existing Download PDF button fetches an authenticated PDF built from the learner's current persisted readings. It includes institution, career, capability table, evidence record, generation time and scoring conditions. It is a pilot skill record, not a proctored certificate. `/api/passport?format=json` remains available for integrations.

## Validation and remaining activation step

The production frontend builds successfully. Tests exercise PDF privacy and contents, distinct platform cookies, staff activation expiry/replay, institution permissions, AI cache invalidation and provider failure, and draft-only AI questions. Browser checks exercise the current student UI, institution review flow, and super-admin provisioning UI using rollback-only records. The live OpenAI guidance record reached ready with actual learner inputs.

The owner still needs to open the private setup link, choose a password and complete mailbox confirmation. Actual email delivery is not asserted by automated tests; these tests never send real signup messages. The private link is not a password and expires after seven days.

## Operator-provisioned test access update

At the owner's request, `zs4951@srmist.edu.in` and `celtm.global@gmail.com` now have activated test login accounts. Their requested password was stored as a bcrypt hash. Both sign-in endpoints and dashboard APIs were verified successfully. Earlier setup links for those two addresses were invalidated. This direct provisioning does not validate SMTP or the normal email-confirmation journey.
