import secrets
import time
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from .auth import current_user, optional_user
from .config import PUBLIC_APP_URL
from .db import transaction


def fail(status_code: int, detail: str):
    raise HTTPException(status_code=status_code, detail=detail)

router = APIRouter(prefix="/api", tags=["seb"])


def escape_xml(text: str) -> str:
    if not text:
        return ""
    return (
        str(text)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )


def create_seb_xml(
    start_url: str,
    seb_key: str | None = None,
    allow_audio: bool = False,
    allow_video: bool = False,
    quit_url: str | None = None,
    exam_title: str = "CELTM Safe Exam",
    admin_password_hash: str | None = None,
) -> str:
    """
    Generates a standard XML Plist configuration compatible with Safe Exam Browser 3.x+
    (Windows, macOS, iOS).
    """
    safe_start_url = escape_xml(start_url)
    actual_quit_url = quit_url or f"{PUBLIC_APP_URL}/assessments?seb_quit=true"
    safe_quit_url = escape_xml(actual_quit_url)
    safe_title = escape_xml(exam_title)
    safe_key = escape_xml(seb_key) if seb_key else ""

    audio_capture_xml = "<key>allowAudioCapture</key>\n\t\t<true/>" if allow_audio else "<key>allowAudioCapture</key>\n\t\t<false/>"
    video_capture_xml = "<key>allowVideoCapture</key>\n\t\t<true/>" if allow_video else "<key>allowVideoCapture</key>\n\t\t<false/>"
    seb_key_xml = f"<key>browserExamKey</key>\n\t\t<string>{safe_key}</string>" if safe_key else ""
    admin_pw_xml = f"<key>hashedAdminPassword</key>\n\t\t<string>{escape_xml(admin_password_hash)}</string>" if admin_password_hash else ""

    return f"""<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>originatorVersion</key>
\t<string>SEB_Win_3.5.0</string>
\t<key>startURL</key>
\t<string>{safe_start_url}</string>
\t<key>sebConfigPurpose</key>
\t<integer>0</integer>
\t<key>allowPreferencesWindow</key>
\t<false/>
\t<key>sendBrowserExamKey</key>
\t<true/>
\t{seb_key_xml}
\t{audio_capture_xml}
\t{video_capture_xml}
\t{admin_pw_xml}
\t<key>allowQuit</key>
\t<true/>
\t<key>quitURL</key>
\t<string>{safe_quit_url}</string>
\t<key>browserViewMode</key>
\t<integer>0</integer>
\t<key>allowSwitchTo3rdPartyApps</key>
\t<false/>
\t<key>allowVirtualMachine</key>
\t<false/>
\t<key>blockScreenShots</key>
\t<true/>
\t<key>allowSpellCheck</key>
\t<false/>
\t<key>allowDictionaryLookup</key>
\t<false/>
\t<key>showTaskBar</key>
\t<true/>
\t<key>showReloadButton</key>
\t<true/>
\t<key>showTime</key>
\t<true/>
\t<key>title</key>
\t<string>{safe_title}</string>
</dict>
</plist>
"""


def resolve_base_url(request: Request, client_origin: str | None = None) -> str:
    if client_origin and (client_origin.startswith("http://") or client_origin.startswith("https://")):
        return client_origin.rstrip("/")
    origin = request.headers.get("origin")
    if origin and (origin.startswith("http://") or origin.startswith("https://")):
        return origin.rstrip("/")
    referer = request.headers.get("referer")
    if referer:
        from urllib.parse import urlparse
        parsed = urlparse(referer)
        if parsed.scheme and parsed.netloc:
            if not parsed.netloc.endswith(":8001"):
                return f"{parsed.scheme}://{parsed.netloc}"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    if host and not host.endswith(":8001"):
        scheme = "https" if request.headers.get("x-forwarded-proto") == "https" or request.url.scheme == "https" else "http"
        return f"{scheme}://{host}"
    return PUBLIC_APP_URL


@router.post("/seb/launch-ticket")
def create_seb_launch_ticket(payload: dict, request: Request, user=Depends(current_user)):
    """
    Creates an authorized SEB launch ticket from the student's active browser session.
    Returns 1-click seb:// protocol link and .seb file download link embedding the ticket.
    """
    target_type = payload.get("targetType") or "abl"
    target_id = payload.get("targetId")
    client_origin = payload.get("clientOrigin")
    client_host = payload.get("clientHost")
    ticket = secrets.token_urlsafe(32)

    auth_token = request.cookies.get("celtm_access") or ""
    if not auth_token:
        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            auth_token = auth_header[7:]

    with transaction() as c:
        c.execute(
            """INSERT INTO seb_launch_tickets(ticket, student_id, target_type, target_id, access_token, expires_at)
               VALUES(%s, %s, %s, %s, %s, now() + interval '15 minutes')""",
            (ticket, user["id"], target_type, target_id, auth_token),
        )

    base_url = resolve_base_url(request, client_origin)
    default_netloc = urlparse(PUBLIC_APP_URL).netloc or "celtmap.celtm.com"
    host = client_host or request.headers.get("x-forwarded-host") or request.headers.get("host") or default_netloc
    if (host.startswith("localhost") or host.startswith("127.0.0.1") or host.endswith(":8001")) and not ("localhost" in PUBLIC_APP_URL or "127.0.0.1" in PUBLIC_APP_URL):
        host = default_netloc

    if target_type == "abl":
        config_path = f"/api/abl/seb-config/{ticket}.seb"
        direct_url = f"{base_url}/?seb=1&seb_ticket={ticket}&tab=abl"
    else:
        config_path = f"/api/assessments/{target_id}/seb-config/{ticket}.seb"
        direct_url = f"{base_url}/?seb=1&seb_ticket={ticket}&assessmentId={target_id}"

    proto_prefix = "sebs://" if base_url.startswith("https://") else "seb://"
    protocol_url = f"{proto_prefix}{host}{config_path}"

    return {
        "ok": True,
        "ticket": ticket,
        "downloadUrl": config_path,
        "protocolUrl": protocol_url,
        "directUrl": direct_url,
    }


@router.api_route("/assessments/{aid}/seb-config/{ticket}.seb", methods=["GET", "HEAD"])
@router.api_route("/assessments/{aid}/seb-config.seb", methods=["GET", "HEAD"])
@router.api_route("/assessments/{aid}/seb-config", methods=["GET", "HEAD"])
def get_assessment_seb_config(aid: UUID, request: Request, ticket: str | None = None, user=Depends(optional_user)):
    """
    Downloads the pre-configured .seb configuration file for a specific assessment.
    Accepts either an active session or an authorized ticket.
    """
    raw_ticket = ticket or request.query_params.get("ticket")
    effective_ticket = raw_ticket.removesuffix(".seb") if raw_ticket else None
    auth_token = ""

    with transaction() as c:
        a = c.execute(
            "SELECT id, title, description, mode, seb_key, institution_id, class_id, dimension FROM assessments WHERE id=%s",
            (aid,),
        ).fetchone()
        if not a:
            fail(404, "Assessment not found.")

        if effective_ticket:
            row = c.execute(
                "SELECT * FROM seb_launch_tickets WHERE ticket=%s AND expires_at > now()",
                (effective_ticket,),
            ).fetchone()
            if row:
                auth_token = row.get("access_token") or ""
        elif user:
            token = request.cookies.get("celtm_access") or ""
            effective_ticket = secrets.token_urlsafe(32)
            c.execute(
                """INSERT INTO seb_launch_tickets(ticket, student_id, target_type, target_id, access_token, expires_at)
                   VALUES(%s, %s, %s, %s, %s, now() + interval '15 minutes')""",
                (effective_ticket, user["id"], "assessment", str(aid), token),
            )
        else:
            token = request.cookies.get("celtm_access")
            auth_header = request.headers.get("authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header[7:]
            if token:
                try:
                    from .auth import provider, ensure_profile
                    prof = ensure_profile(provider("GET", "user", token=token))
                    effective_ticket = secrets.token_urlsafe(32)
                    c.execute(
                        """INSERT INTO seb_launch_tickets(ticket, student_id, target_type, target_id, access_token, expires_at)
                           VALUES(%s, %s, %s, %s, %s, now() + interval '15 minutes')""",
                        (effective_ticket, prof["id"], "assessment", str(aid), token),
                    )
                except Exception:
                    effective_ticket = None

        base_url = resolve_base_url(request)
        is_abl = a.get("dimension") == "sys" or "[CELTM Write]" in (a.get("title") or "") or "[Oral Defense]" in (a.get("title") or "") or "Mode: written" in (a.get("description") or "") or "Mode: verbal" in (a.get("description") or "")
        tab_param = "&tab=abl" if is_abl else ""
        if effective_ticket:
            start_url = f"{base_url}/?seb=1&seb_ticket={effective_ticket}&assessmentId={aid}{tab_param}"
        else:
            start_url = f"{base_url}/?seb=1&assessmentId={aid}{tab_param}"
        quit_url = f"{base_url}/?seb_quit=true"

        xml_content = create_seb_xml(
            start_url=start_url,
            seb_key=a.get("seb_key"),
            allow_audio=True,
            allow_video=True,
            quit_url=quit_url,
            exam_title=f"CELTM Exam - {a['title']}",
        )

        return Response(
            content=xml_content,
            media_type="application/seb",
            headers={
                "Content-Disposition": f'attachment; filename="celtm-exam-{aid}.seb"',
                "Cache-Control": "no-cache, no-store, must-revalidate",
            },
        )


@router.api_route("/abl/seb-config/{ticket}.seb", methods=["GET", "HEAD"])
@router.api_route("/abl/seb-config.seb", methods=["GET", "HEAD"])
@router.api_route("/abl/seb-config", methods=["GET", "HEAD"])
def get_abl_seb_config(request: Request, ticket: str | None = None, user=Depends(optional_user)):
    """
    Downloads the .seb configuration specifically configured for Application-Based Learning (ABL),
    enabling microphone audio capture for oral verbal defenses while locking the workstation.
    Accepts either an active session or an authorized ticket from SEB.
    """
    raw_ticket = ticket or request.query_params.get("ticket")
    effective_ticket = raw_ticket.removesuffix(".seb") if raw_ticket else None

    with transaction() as c:
        if effective_ticket:
            row = c.execute(
                "SELECT * FROM seb_launch_tickets WHERE ticket=%s AND expires_at > now()",
                (effective_ticket,),
            ).fetchone()
            if not row:
                effective_ticket = None
        elif user:
            token = request.cookies.get("celtm_access") or ""
            effective_ticket = secrets.token_urlsafe(32)
            c.execute(
                """INSERT INTO seb_launch_tickets(ticket, student_id, target_type, target_id, access_token, expires_at)
                   VALUES(%s, %s, %s, %s, %s, now() + interval '15 minutes')""",
                (effective_ticket, user["id"], "abl", None, token),
            )
        else:
            token = request.cookies.get("celtm_access")
            auth_header = request.headers.get("authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header[7:]
            if token:
                try:
                    from .auth import provider, ensure_profile
                    prof = ensure_profile(provider("GET", "user", token=token))
                    effective_ticket = secrets.token_urlsafe(32)
                    c.execute(
                        """INSERT INTO seb_launch_tickets(ticket, student_id, target_type, target_id, access_token, expires_at)
                           VALUES(%s, %s, %s, %s, %s, now() + interval '15 minutes')""",
                        (effective_ticket, prof["id"], "abl", None, token or ""),
                    )
                except Exception:
                    effective_ticket = None

        base_url = resolve_base_url(request)
        if effective_ticket:
            start_url = f"{base_url}/?seb=1&seb_ticket={effective_ticket}&tab=abl"
        else:
            start_url = f"{base_url}/?seb=1&tab=abl"
        quit_url = f"{base_url}/?seb_quit=true"

        xml_content = create_seb_xml(
            start_url=start_url,
            seb_key=None,
            allow_audio=True,
            allow_video=True,
            quit_url=quit_url,
            exam_title="CELTM Application-Based Learning Oral Defense",
        )

        return Response(
            content=xml_content,
            media_type="application/seb",
            headers={
                "Content-Disposition": 'attachment; filename="celtm-abl-oral-defense.seb"',
                "Cache-Control": "no-cache, no-store, must-revalidate",
            },
        )


@router.post("/seb/exchange-ticket")
def exchange_seb_ticket(payload: dict, response: Response):
    """
    Exchanges an authorized single-use launch ticket for active session credentials
    so the student is instantly logged in inside the locked SEB webview.
    Enforces atomic consumption (single-use), strict expiry, and fresh suspension checks.
    """
    ticket = (payload.get("ticket") or "").strip()
    if not ticket:
        fail(400, "Missing ticket")

    with transaction() as c:
        # Atomic single-use consumption: mark used_at immediately
        ticket_row = c.execute(
            """UPDATE seb_launch_tickets
               SET used_at = now()
               WHERE ticket=%s AND used_at IS NULL AND expires_at > now()
               RETURNING target_type, target_id, access_token, student_id""",
            (ticket,),
        ).fetchone()

        if not ticket_row:
            fail(401, "Invalid, expired, or already used SEB launch ticket.")

        student_prof = c.execute("SELECT * FROM profiles WHERE id=%s", (ticket_row["student_id"],)).fetchone()
        if not student_prof:
            fail(404, "Student profile record not found.")

        if student_prof.get("suspended_at"):
            fail(403, "Your account is suspended. Contact your institution.")

        from .auth import set_session, TOKEN_CACHE
        user_dict = dict(student_prof)
        user_dict["id"] = str(user_dict["id"])
        if user_dict.get("institution_id"):
            user_dict["institution_id"] = str(user_dict["institution_id"])
        if user_dict.get("career_id"):
            user_dict["career_id"] = str(user_dict["career_id"])
        if user_dict.get("onboarding_completed_at"):
            user_dict["onboarding_completed_at"] = str(user_dict["onboarding_completed_at"])

        now_sec = time.time()
        effective_token = ticket_row.get("access_token") or ticket
        set_session(response, {"access_token": effective_token, "refresh_token": ""})
        # Cache for at most 300 seconds (5 mins) instead of indefinite 24 hours
        TOKEN_CACHE[effective_token] = (user_dict, now_sec + 300)

        return {
            "ok": True,
            "user": user_dict,
            "targetType": ticket_row["target_type"],
            "targetId": ticket_row["target_id"],
            "accessToken": effective_token,
        }


@router.get("/seb/verify")
def verify_seb_environment(request: Request):
    """
    Checks if the incoming request is originating from Safe Exam Browser.
    Detects SEB User-Agent header or SEB request hash.
    """
    ua = request.headers.get("user-agent", "")
    is_seb_ua = "safeexambrowser" in ua.lower() or "seb" in ua.lower()
    has_seb_header = bool(
        request.headers.get("x-safeexambrowser-requesthash")
        or request.headers.get("x-safeexambrowser-configkeyhash")
    )
    return {
        "isSeb": is_seb_ua or has_seb_header,
        "userAgent": ua,
        "hasRequestHash": has_seb_header,
    }


@router.get("/seb/generate-key")
def generate_seb_key():
    """
    Generates a cryptographically strong 64-hex character Browser Exam Key (BEK)
    for faculty creating new SEB-locked assessments.
    """
    return {"sebKey": secrets.token_hex(32)}
