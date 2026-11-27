"""Configure hosted Supabase Auth SMTP only when invoked explicitly with --apply.
Never prints secrets or sends a test message. See docs/PERSONAL_TEST_RUN.md.
"""

import argparse
import os
from urllib.parse import urlparse
import httpx
from app.config import SUPABASE_URL, AUTH_REDIRECT_URL, ORIGINS

parser = argparse.ArgumentParser()
parser.add_argument(
    "--apply",
    action="store_true",
    help="Apply SMTP settings to the configured Supabase project",
)
args = parser.parse_args()
required = [
    "SUPABASE_ACCESS_TOKEN",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "SMTP_FROM_EMAIL",
    "SMTP_SENDER_NAME",
]
missing = [key for key in required if not os.getenv(key)]
if missing:
    raise SystemExit("Missing environment variables: " + ", ".join(missing))
project = urlparse(SUPABASE_URL).hostname.split(".")[0]
if not args.apply:
    print(
        "SMTP configuration is complete locally. No remote settings changed. Use --apply when ready."
    )
    raise SystemExit(0)
payload = {
    "external_email_enabled": True,
    "mailer_autoconfirm": False,
    "smtp_host": os.environ["SMTP_HOST"],
    "smtp_port": str(int(os.environ["SMTP_PORT"])),
    "smtp_user": os.environ["SMTP_USER"],
    "smtp_pass": os.environ["SMTP_PASSWORD"],
    "smtp_admin_email": os.environ["SMTP_FROM_EMAIL"],
    "smtp_sender_name": os.environ["SMTP_SENDER_NAME"],
    "site_url": AUTH_REDIRECT_URL,
    "uri_allow_list": ",".join(url.rstrip("/")+path for url in ORIGINS for path in ("", "/staff", "/super-admin")),
}
try:
    r = httpx.patch(
        f"https://api.supabase.com/v1/projects/{project}/config/auth",
        headers={"Authorization": "Bearer " + os.environ["SUPABASE_ACCESS_TOKEN"]},
        json=payload,
        timeout=30,
    )
except httpx.HTTPError:
    raise SystemExit(
        "Supabase Management API could not be reached. No response body or secrets logged."
    )
if not r.is_success:
    raise SystemExit(
        f"Supabase rejected the configuration (HTTP {r.status_code}). Check token permissions and SMTP settings."
    )
print(
    "SMTP and local callback settings applied. No test email sent; verify signup and password recovery in the app."
)
