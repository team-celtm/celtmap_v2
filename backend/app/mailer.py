"""SMTP and Supabase Auth email dispatching module."""

import smtplib
import ssl
from html import escape
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
import httpx
from .config import (
    SUPABASE_URL,
    SUPABASE_KEY,
    SUPABASE_SERVICE_ROLE_KEY,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_FROM_EMAIL,
    SMTP_SENDER_NAME,
    AUTH_REDIRECT_URL,
    BREVO_API_KEY,
)


def get_smtp_status() -> dict:
    """Return safe metadata about current email delivery capabilities."""
    has_smtp = bool(SMTP_HOST and SMTP_USER and SMTP_PASSWORD)
    has_brevo_api = bool(BREVO_API_KEY)
    has_service_key = bool(SUPABASE_SERVICE_ROLE_KEY)
    return {
        "configured": has_smtp or has_brevo_api or has_service_key,
        "delivery_verified": False,
        "hosted_auth_smtp": "Managed in Supabase; delivery not verified by this status.",
        "has_direct_smtp": has_smtp,
        "has_brevo_api": has_brevo_api,
        "has_supabase_admin": has_service_key,
        "smtp_host": SMTP_HOST if has_smtp else None,
        "smtp_port": SMTP_PORT if has_smtp else None,
        "sender_email": SMTP_FROM_EMAIL,
        "sender_name": SMTP_SENDER_NAME,
    }


def _send_brevo_api(to_email: str, subject: str, html_content: str, text_content: str | None = None) -> dict:
    """Deliver an email directly via Brevo REST API (https://api.brevo.com/v3/smtp/email)."""
    if not BREVO_API_KEY:
        return {"sent": False, "method": "brevo_api", "message": "BREVO_API_KEY not configured."}
    try:
        payload = {
            "sender": {"name": SMTP_SENDER_NAME, "email": SMTP_FROM_EMAIL},
            "to": [{"email": to_email}],
            "subject": subject,
            "htmlContent": html_content,
        }
        if text_content and text_content.strip():
            payload["textContent"] = text_content.strip()
        else:
            payload["textContent"] = f"{subject} - CELTM Academic Platform Notification."

        with httpx.Client(timeout=15) as client:
            resp = client.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": BREVO_API_KEY.strip(),
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                json=payload,
            )
            if resp.is_success:
                return {"sent": True, "method": "brevo_api", "message": f"Email delivered to {to_email} via Brevo API."}
            err_detail = "Delivery rejected"
            try:
                err_detail = resp.json().get("message", resp.text)
            except Exception:
                err_detail = resp.text
            return {"sent": False, "method": "brevo_api", "message": f"Brevo API error ({resp.status_code}): {err_detail}"}
    except Exception as e:
        return {"sent": False, "method": "brevo_api", "message": f"Brevo API connection failed: {e}"}


def _send_direct_smtp(to_email: str, subject: str, html_content: str, text_content: str | None = None) -> dict:
    """Deliver an email directly via configured SMTP server using smtplib."""
    if not (SMTP_HOST and SMTP_USER and SMTP_PASSWORD):
        return {
            "sent": False,
            "method": "smtp",
            "message": "SMTP host, user, or password is not configured in environment.",
        }

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = formataddr((SMTP_SENDER_NAME, SMTP_FROM_EMAIL))
    msg["To"] = to_email

    if text_content:
        msg.attach(MIMEText(text_content, "plain", "utf-8"))
    msg.attach(MIMEText(html_content, "html", "utf-8"))

    try:
        if SMTP_PORT == 465:
            server = smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=12, context=ssl.create_default_context())
        else:
            server = smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=12)
            server.ehlo()
            server.starttls(context=ssl.create_default_context())
            server.ehlo()

        server.login(SMTP_USER, SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()
        return {"sent": True, "method": "smtp", "message": f"Email delivered to {to_email} via SMTP ({SMTP_HOST})."}
    except Exception as e:
        return {
            "sent": False,
            "method": "smtp",
            "message": "SMTP delivery failed. Check the provider logs and credentials; no plaintext fallback was attempted.",
        }


def _hosted_staff_invite(email: str) -> dict:
    """Use Supabase's custom Invite template for institution-reserved accounts."""
    try:
        with httpx.Client(timeout=15) as client:
            result=client.post(SUPABASE_URL+'/auth/v1/invite',params={'redirect_to':AUTH_REDIRECT_URL.rstrip('/')+'/staff'},headers={'apikey':SUPABASE_SERVICE_ROLE_KEY,'Authorization':'Bearer '+SUPABASE_SERVICE_ROLE_KEY},json={'email':email})
        if result.is_success:
            return {'sent':True,'method':'supabase_admin','message':'Supabase accepted the invitation email.'}
        return {'sent':False,'method':'supabase_admin','message':'Hosted invitation was rejected. Existing users can sign in or reset their password; the private activation link is also available.'}
    except httpx.HTTPError:
        return {'sent':False,'method':'supabase_admin','message':'Hosted invitation service unavailable; use the private activation link.'}


def send_staff_invite_email(email: str, role: str, institution_name: str, activation_url: str, recipient_name: str | None = None) -> dict:
    """Send an invitation email to newly provisioned staff using Supabase Admin or direct SMTP."""
    role_display = "Campus Administrator" if role == "admin" else "Faculty / Instructor"
    subject = f"Invitation to join CELTM - {institution_name}"

    institution_name = escape(institution_name)
    activation_url = escape(activation_url, quote=True)
    greeting = f"Hello {escape(recipient_name)}," if recipient_name else "Hello,"
    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8f9fc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8f9fc; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" max-width="580" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; background-color: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); border: 1px solid #e2e8f0;">
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #6b21a8 0%, #4338ca 100%); padding: 36px 32px; text-align: left;">
              <span style="display: inline-block; padding: 4px 12px; background: rgba(255, 255, 255, 0.2); border-radius: 999px; font-size: 11px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 12px;">
                CELTM Platform Staff Invitation
              </span>
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">
                Welcome to CELTM
              </h1>
              <p style="margin: 8px 0 0 0; font-size: 14px; color: rgba(255, 255, 255, 0.85); line-height: 1.5;">
                {institution_name}
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 36px 32px;">
              <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                {greeting}
              </p>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                You have been provisioned as an authorized <strong>{role_display}</strong> on the CELTM Academic Platform for <strong>{institution_name}</strong>.
              </p>
              <p style="margin: 0 0 28px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                To set your faculty profile name, choose your sovereign password, and activate your institutional faculty portal, please click the secure link below:
              </p>

              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 28px;">
                <tr>
                  <td align="center">
                    <a href="{activation_url}" target="_blank" style="display: inline-block; padding: 14px 32px; background: #7c3aed; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; border-radius: 999px; box-shadow: 0 4px 14px rgba(124, 58, 237, 0.4); text-align: center;">
                      Activate Faculty Account &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Fallback Direct Link -->
              <div style="background-color: #f1f5f9; border-radius: 12px; padding: 16px; margin-bottom: 24px; word-break: break-all;">
                <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em;">
                  Or copy and paste this activation link directly:
                </p>
                <a href="{activation_url}" style="font-size: 12px; color: #4f46e5; text-decoration: underline;">
                  {activation_url}
                </a>
              </div>

              <!-- Security Notice -->
              <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #94a3b8;">
                &bull; This private single-use activation link is valid for 7 days.<br>
                &bull; If you did not anticipate this access grant, please contact your campus administration.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                &copy; CELTM Academic Learning & Assessment Platform. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    text_content = f"""Welcome to CELTM

You have been granted access as {role_display} for {institution_name}.
Activate your account and set your password here:
{activation_url}

This private activation link is valid for 7 days.
"""

    # Delivery order: Direct Brevo API -> Direct SMTP -> Supabase Admin Hosted Invite
    if BREVO_API_KEY:
        res = _send_brevo_api(email, subject, html_content, text_content)
        if res.get("sent"):
            return res
    if SMTP_HOST and SMTP_USER and SMTP_PASSWORD:
        res = _send_direct_smtp(email, subject, html_content, text_content)
        if res.get("sent"):
            return res
    if SUPABASE_SERVICE_ROLE_KEY:
        return _hosted_staff_invite(email)
    return {
        "sent": False,
        "method": "none",
        "message": "Custom staff invitation email is not configured. Add BREVO_API_KEY or SMTP credentials to backend/.env, or share the generated private activation link.",
    }



def send_test_email(to_email: str) -> dict:
    """Send a diagnostic test email to confirm email delivery functionality."""
    if not (BREVO_API_KEY or (SMTP_HOST and SMTP_USER and SMTP_PASSWORD)):
        return {
            "ok": False,
            "error": "Email delivery credentials (BREVO_API_KEY or SMTP_HOST/USER/PASSWORD) are not set in the backend environment.",
        }

    provider_name = "Brevo REST API" if BREVO_API_KEY else f"SMTP ({SMTP_HOST}:{SMTP_PORT})"
    subject = "CELTM Email Diagnostic Verification Test"
    html_content = f"""<!DOCTYPE html>
<html>
<body style="font-family: sans-serif; background-color: #f8f9fc; padding: 24px;">
  <div style="max-width: 500px; background: #ffffff; padding: 24px; border-radius: 16px; border: 1px solid #e2e8f0;">
    <h2 style="color: #10b981; margin-top: 0;">&check; CELTM Mail Delivery Operational</h2>
    <p>This diagnostic email confirms that the CELTM backend is successfully connected to your email delivery provider.</p>
    <ul>
      <li><strong>Delivery Method:</strong> {provider_name}</li>
      <li><strong>Sender:</strong> {SMTP_SENDER_NAME} &lt;{SMTP_FROM_EMAIL}&gt;</li>
      <li><strong>Recipient:</strong> {to_email}</li>
    </ul>
    <p style="font-size: 12px; color: #64748b;">Dispatched from the CELTM Platform Sovereign Console.</p>
  </div>
</body>
</html>"""

    if BREVO_API_KEY:
        result = _send_brevo_api(to_email, subject, html_content, "CELTM Email Operational Test Message.")
        if result.get("sent"):
            return {"ok": True, "message": result.get("message")}
        if not (SMTP_HOST and SMTP_USER and SMTP_PASSWORD):
            return {"ok": False, "error": result.get("message")}

    result = _send_direct_smtp(to_email, subject, html_content, "CELTM SMTP Operational Test Message.")
    if result.get("sent"):
        return {"ok": True, "message": result.get("message")}
    return {"ok": False, "error": result.get("message")}

