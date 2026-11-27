import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
DATABASE_URL = os.getenv("DATABASE_URL", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", os.getenv("SUPABASE_KEY", ""))
ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,https://celtmap.celtm.com,https://celtmap.vercel.app",
    ).split(",")
    if o.strip()
]
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
MAX_FILE_BYTES = 10 * 1024 * 1024
AUTH_REDIRECT_URL = os.getenv("AUTH_REDIRECT_URL", os.getenv("PUBLIC_APP_URL", "http://127.0.0.1:5173"))
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", SMTP_USER or "noreply@celtm.com")
SMTP_SENDER_NAME = os.getenv("SMTP_SENDER_NAME", "CELTM Academic Platform")
BREVO_API_KEY = os.getenv("BREVO_API_KEY", "")

PUBLIC_APP_URL = os.getenv("PUBLIC_APP_URL", "http://127.0.0.1:5173").rstrip("/")
