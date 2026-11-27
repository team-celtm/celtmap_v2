# CELTM email flows

## Existing controls
- Student login OTP requests and verifies the current email code, then refreshes the signed-in account.
- Forgot password (student, institution, super-admin) sends the appropriate recovery email and opens code entry. Email reset links also open password setup.
- Signup confirmation popup links to code entry/resend. Signup links establish an authorized session.
- Settings > Change email supports confirmation links and links to code entry. With secure email change enabled, both inboxes may require confirmation; the first verification can return a pending state.
- Invitation links/codes use staff role reservations created by an institution or super-admin. They cannot assign arbitrary roles from an email or URL.
- Password setup accepts a reauthentication nonce and can request one when required. Reauthentication codes are sent to Supabase password update, never treated as login codes.

The shared code-entry page is /auth/verify?type=recovery&portal=staff. Supported types: signup, email (login OTP), recovery, invite, email_change. Portals: student, staff, super-admin. Hash-based callback credentials are removed from the URL immediately and retained only in memory. Tokens are verified with Supabase before session cookies are established. Super-admin cookies remain separate.

## Your custom Supabase templates
Keep your HTML design. Use live Supabase placeholders, not hard-coded codes or links:
- Confirm signup: {{ .ConfirmationURL }} and/or {{ .Token }}.
- Invite user: {{ .ConfirmationURL }} and/or {{ .Token }}.
- Magic link / OTP: {{ .ConfirmationURL }} and/or {{ .Token }}.
- Change email: {{ .ConfirmationURL }} and/or {{ .Token }}; secure changes can require both inboxes.
- Reset password: {{ .ConfirmationURL }} and/or {{ .Token }}.
- Reauthentication: {{ .Token }}; enter it in the password form's reauthentication field.

Do not reuse a reauthentication subject/body for Reset password: the token purpose is determined by the provider request, not by the displayed subject. Set expiration copy to match actual Supabase configuration; the UI accepts variable-length codes rather than assuming six digits.

Supabase URL Configuration must use the actual local app origin http://127.0.0.1:5173 and allow its callback paths (including /staff and /super-admin). Also allow localhost:5173 only if that hostname is used. Production must use your HTTPS origin. The backend now defaults Auth redirects to the canonical 127.0.0.1:5173 origin unless overridden in .env.

## Automatic institution invitations
When SUPABASE_SERVICE_ROLE_KEY is present in backend/.env, authorized institution provisioning requests Supabase's Invite email using your hosted SMTP/template. Never put this key in frontend variables. Existing-user invite rejection falls back to the existing manual link and clear status; an existing user may sign in or recover their password. Without the key, directly configured backend SMTP can send the manual activation link. Otherwise manual private activation links remain available. Configuring SMTP in Supabase alone does not supply backend administrative API credentials.

## Validation boundary
Provider-contract tests and a browser code-to-password/reauthentication test use synthetic tokens; they do not send email, change real passwords, or prove every hosted template is configured correctly. SMTP delivery was previously confirmed by the user. Complete real inbox acceptance with newly requested codes/links for each flow after verifying hosted templates and redirect configuration.

## Configuration verified
The private backend service-role credential passed a read-only Supabase admin request (HTTP 200). Automatic invitation support is enabled when the backend loads this credential. The existing super-admin SMTP test button uses a clearly labeled password-reset test to the signed-in owner when only hosted SMTP is available; it does not send to arbitrary supplied recipients. Real invitation delivery still needs an intended staff recipient, not an automated test account.

Final validation (9 November 2026): production frontend build passed; 15 email-flow checks passed, including the synthetic browser code/password/nonce flow; four browser checks passed covering that flow plus the existing student, institution and super-admin workflows. Live frontend proxy health reports database connected. Hosted template contents/redirect allowlists were not changed or independently inspected.
