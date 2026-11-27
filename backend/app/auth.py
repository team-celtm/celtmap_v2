from uuid import UUID
from urllib.parse import quote
import time
import base64
import json
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from .config import SUPABASE_URL, SUPABASE_KEY, COOKIE_SECURE, AUTH_REDIRECT_URL
from .db import transaction

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
auth_client = httpx.Client(timeout=20)
TOKEN_CACHE: dict[str, tuple[dict, float]] = {}


def provider(method, path, *, body=None, token=None):
    headers = {"apikey": SUPABASE_KEY}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        r = auth_client.request(
            method,
            SUPABASE_URL + "/auth/v1/" + path,
            headers=headers,
            json=body,
            timeout=20,
        )
    except httpx.HTTPError:
        raise HTTPException(503, "Authentication provider unavailable; please retry.")
    if r.status_code >= 400:
        if r.status_code == 429:
            raise HTTPException(429, "Too many authentication requests. Please wait.")
        err_msg = "Authentication request could not be completed."
        try:
            data = r.json()
            err_msg = data.get("msg") or data.get("message") or data.get("error_description") or err_msg
        except Exception:
            pass
        raise HTTPException(
            401
            if path
            in ("user", "token?grant_type=password", "token?grant_type=refresh_token")
            else 400,
            err_msg
            if not path.startswith("token")
            else "Authentication failed. Check your credentials and email confirmation.",
        )
    return r.json() if r.content else {}


def set_session(response, data):
    response.set_cookie(
        "celtm_access",
        data["access_token"],
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=int(data.get("expires_in", 3600)),
        path="/api",
    )
    response.set_cookie(
        "celtm_refresh",
        data["refresh_token"],
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=30 * 86400,
        path="/api/auth",
    )


def ensure_profile(user):
    if not user.get("email_confirmed_at"):
        raise HTTPException(403, "Confirm your email before accessing CELTM.")
    uid = UUID(user["id"])
    email = user["email"].lower()
    name = str((user.get("user_metadata") or {}).get("name") or email.split("@")[0])[
        :120
    ]
    with transaction() as c:
        if c.execute("SELECT 1 FROM platform_admins WHERE email=%s",(email,)).fetchone():
            raise HTTPException(403,"Use the separate super-admin portal.")
        existing = c.execute(
            "SELECT p.*, EXISTS(SELECT 1 FROM account_invites i WHERE i.email=%s) AS pending_invite FROM profiles p WHERE p.id=%s",
            (email, uid),
        ).fetchone()
        if existing:
            if existing.get("suspended_at"):
                raise HTTPException(403,"Your account is suspended. Contact your institution.")
            pending = existing.pop("pending_invite")
            if not pending and existing["email"] == email:
                return existing
        institution = None
        raw = (user.get("user_metadata") or {}).get("institution_id")
        if raw:
            try:
                institution = UUID(str(raw))
            except ValueError:
                pass
            if (
                institution
                and not c.execute(
                    "SELECT 1 FROM institutions WHERE id=%s AND signup_enabled",
                    (institution,),
                ).fetchone()
            ):
                institution = None
        c.execute(
            "INSERT INTO profiles(id,email,name,institution_id) VALUES(%s,%s,%s,%s) ON CONFLICT(id) DO UPDATE SET email=excluded.email",
            (uid, email, name, institution),
        )
        invite = c.execute(
            "SELECT * FROM account_invites WHERE email=%s FOR UPDATE", (email,)
        ).fetchone()
        if invite:
            c.execute(
                "UPDATE profiles SET role=%s,institution_id=%s WHERE id=%s",
                (invite["role"], invite["institution_id"], uid),
            )
            c.execute("DELETE FROM account_invites WHERE email=%s", (email,))
        return c.execute("SELECT * FROM profiles WHERE id=%s", (uid,)).fetchone()


def current_user(request: Request):
    now = time.time()

    # 0. Check SEB launch ticket header or query param
    ticket = request.headers.get("x-seb-ticket") or request.query_params.get("seb_ticket")
    if ticket:
        with transaction() as c:
            row = c.execute(
                """SELECT p.* FROM seb_launch_tickets t 
                   JOIN profiles p ON p.id=t.student_id 
                   WHERE t.ticket=%s AND t.expires_at > now()""",
                (ticket,),
            ).fetchone()
            if row:
                if row.get("suspended_at"):
                    raise HTTPException(403, "Your account is suspended. Contact your institution.")
                return dict(row)

    token = request.cookies.get("celtm_access")
    auth = request.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        token = auth[7:]
    if not token:
        raise HTTPException(401, "Sign in to continue.")

    # 1. Check in-memory cache with fresh suspension verification
    cached = TOKEN_CACHE.get(token)
    if cached and cached[1] > now:
        with transaction() as c:
            susp = c.execute("SELECT suspended_at FROM profiles WHERE id=%s", (cached[0]["id"],)).fetchone()
            if susp and susp.get("suspended_at"):
                TOKEN_CACHE.pop(token, None)
                raise HTTPException(403, "Your account is suspended. Contact your institution.")
        return cached[0]

    # 2. Check if token matches an unexpired registered seb ticket or token
    with transaction() as c:
        row = c.execute(
            """SELECT p.* FROM seb_launch_tickets t 
               JOIN profiles p ON p.id=t.student_id 
               WHERE (t.ticket=%s OR t.access_token=%s) AND t.expires_at > now()""",
            (token, token),
        ).fetchone()
        if row:
            if row.get("suspended_at"):
                raise HTTPException(403, "Your account is suspended. Contact your institution.")
            prof = dict(row)
            TOKEN_CACHE[token] = (prof, now + 300)
            return prof

    # 3. Authenticate against Supabase provider - strictly reject invalid/unsigned tokens
    try:
        user_data = provider("GET", "user", token=token)
        profile = ensure_profile(user_data)
        TOKEN_CACHE[token] = (profile, now + 300)
        return profile
    except HTTPException:
        # Supabase rejected the token. Strictly reject without fallback.
        raise HTTPException(401, "Sign in to continue.")


def optional_user(request: Request):
    try:
        from .main import app
        if current_user in app.dependency_overrides:
            override = app.dependency_overrides[current_user]
            return override() if callable(override) else override
    except Exception:
        pass
    try:
        return current_user(request)
    except HTTPException:
        return None


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=256)
    name: str = Field(default="", max_length=120)
    institutionId: UUID | None = None
    portal: str = Field(default="student", pattern="^(student|staff)$")


@router.post("/login")
def login(body: Credentials, response: Response):
    data = provider(
        "POST",
        "token?grant_type=password",
        body={"email": body.email, "password": body.password},
    )
    with transaction() as c:
        if c.execute("SELECT 1 FROM platform_admins WHERE email=%s",(data['user']['email'].lower(),)).fetchone():
            raise HTTPException(403,"Use the separate super-admin sign-in.")
    user = ensure_profile(data["user"])
    if (body.portal == 'staff') != (user['role'] in ('admin','teacher')):
        raise HTTPException(403,"Use the sign-in page assigned to your account.")
    set_session(response, data)
    return user


@router.post("/signup")
def signup(body: Credentials):
    with transaction() as c:
        email=body.email.strip().lower()
        if c.execute("SELECT 1 FROM account_invites WHERE email=%s AND role IN ('admin','teacher') UNION ALL SELECT 1 FROM profiles WHERE email=%s AND role IN ('admin','teacher') UNION ALL SELECT 1 FROM platform_admins WHERE email=%s",(email,email,email)).fetchone():
            raise HTTPException(403,"Staff accounts require an institution-issued activation link. Use /staff if already activated.")
        if (
            not body.institutionId
            or not c.execute(
                "SELECT 1 FROM institutions WHERE id=%s AND signup_enabled",
                (body.institutionId,),
            ).fetchone()
        ):
            raise HTTPException(422, "Select an institution from the available list.")
    provider(
        "POST",
        "signup?redirect_to=" + quote(AUTH_REDIRECT_URL, safe=""),
        body={
            "email": body.email,
            "password": body.password,
            "data": {"name": body.name, "institution_id": str(body.institutionId)},
        },
    )
    return {"message": "Check your email to confirm your account, then sign in."}


@router.post("/refresh")
def refresh(request: Request, response: Response):
    token = request.cookies.get("celtm_refresh")
    if not token:
        raise HTTPException(401, "Sign in again.")
    data = provider(
        "POST", "token?grant_type=refresh_token", body={"refresh_token": token}
    )
    user = ensure_profile(data["user"])
    set_session(response, data)
    return user


@router.get("/me")
def me(user=Depends(current_user)):
    return user


class EmailBody(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    portal: str = Field(default="student",pattern="^(student|staff)$")


@router.post("/recover")
def recover(body: EmailBody):
    provider(
        "POST",
        "recover?redirect_to=" + quote(AUTH_REDIRECT_URL.rstrip("/") + ("/staff" if body.portal == "staff" else ""), safe=""),
        body={"email": body.email},
    )
    return {
        "message": "If the account exists, a password reset email has been requested."
    }


class PasswordBody(BaseModel):
    password: str = Field(min_length=8, max_length=256)
    accessToken: str = Field(min_length=20, max_length=8192)
    nonce: str | None = Field(default=None, min_length=6, max_length=64)


@router.post("/password")
def password(body: PasswordBody):
    provider("PUT", "user", token=body.accessToken, body={"password": body.password, **({"nonce":body.nonce} if body.nonce else {})})
    return {"message": "Password changed. Sign in with your new password."}


class OtpBody(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    portal: str = Field(default="student", pattern="^(student|staff)$")


@router.post("/otp")
def request_otp(body: OtpBody):
    email = body.email.strip().lower()
    redirect_target = AUTH_REDIRECT_URL.rstrip("/") + ("/staff" if body.portal == "staff" else "")
    provider(
        "POST",
        "otp?redirect_to=" + quote(redirect_target,safe=""),
        body={
            "email": email,
            "create_user": False,
            "email_redirect_to": redirect_target,
        },
    )
    return {
        "message": f"A passwordless magic link / OTP has been requested for {email}. Check your inbox to sign in."
    }


class OtpVerifyBody(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    token: str = Field(min_length=6, max_length=64)
    portal: str = Field(default="student", pattern="^(student|staff)$")


@router.post("/otp/verify")
def verify_otp(body: OtpVerifyBody, response: Response):
    data = provider(
        "POST",
        "verify",
        body={
            "type": "email",
            "email": body.email.strip().lower(),
            "token": body.token.strip(),
        },
    )
    user = ensure_profile(data["user"])
    if (body.portal == "staff") != (user["role"] in ("admin", "teacher")):
        raise HTTPException(403, "Use the sign-in page assigned to your account.")
    set_session(response, data)
    return user


class ChangeEmailBody(BaseModel):
    newEmail: str = Field(min_length=3, max_length=254)


@router.post("/change-email")
def change_email(body: ChangeEmailBody, request: Request, user=Depends(current_user)):
    token = request.cookies.get("celtm_access")
    auth_header = request.headers.get("authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    if not token:
        raise HTTPException(401, "Sign in to update email.")

    new_email = body.newEmail.strip().lower()
    if new_email == user["email"].lower():
        raise HTTPException(400, "The new email address cannot be identical to your current email.")

    with transaction() as c:
        if c.execute("SELECT 1 FROM account_invites WHERE email=%s UNION ALL SELECT 1 FROM platform_admins WHERE email=%s UNION ALL SELECT 1 FROM profiles WHERE email=%s AND id<>%s",(new_email,new_email,new_email,user['id'])).fetchone():
            raise HTTPException(409,'This email is already assigned to another account or invitation.')
    provider("PUT", "user?redirect_to=" + quote(AUTH_REDIRECT_URL + ('/staff' if user['role']!='student' else ''),safe=""), token=token, body={"email": new_email})
    return {
        "message": f"Verification email sent to {new_email}. Use the confirmation link or code. If secure email change is enabled, confirm both your current and new email addresses."
    }


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get("celtm_access")
    if token:
        try:
            provider("POST", "logout", token=token)
        except HTTPException:
            pass
    response.delete_cookie("celtm_access", path="/api")
    response.delete_cookie("celtm_refresh", path="/api/auth")
    return {"ok": True}


class EmailVerification(BaseModel):
    type: str = Field(pattern="^(signup|email|magiclink|recovery|invite|email_change)$")
    email: str | None = Field(default=None,max_length=254)
    token: str | None = Field(default=None,min_length=6,max_length=64)
    tokenHash: str | None = Field(default=None,min_length=10,max_length=512)
    portal: str = Field(default="student",pattern="^(student|staff|super-admin)$")


def email_session(data, response, portal, action):
    identity=data.get('user')
    if not data.get('access_token') or not identity:
        return {'status':'confirmation_pending','message':'Confirmation accepted. Check the other email address too if secure email change is enabled.'}
    if portal=='super-admin':
        from .platform import check_platform, session
        check_platform(identity)
        if action not in ('recovery','invite'): session(response,data)
        destination='/super-admin'
    else:
        if action=='invite':
            with transaction() as c:
                if not c.execute("SELECT 1 FROM account_invites WHERE email=%s AND role IN ('teacher','admin') UNION ALL SELECT 1 FROM profiles WHERE id=%s AND role IN ('teacher','admin')",(identity['email'].lower(),UUID(identity['id']))).fetchone():
                    raise HTTPException(403,'Your institution must assign staff access before this invitation can be accepted.')
        user=ensure_profile(identity)
        if (portal=='staff') != (user['role'] in ('teacher','admin')):
            raise HTTPException(403,'Use the sign-in page assigned to your account.')
        if action not in ('recovery','invite'): set_session(response,data)
        destination='/staff' if portal=='staff' else '/'
    if action in ('recovery','invite'):
        return {'status':'password_required','accessToken':data['access_token'],'destination':destination}
    return {'status':'verified','destination':destination}


@router.post('/email/verify')
def verify_email_action(body: EmailVerification,response: Response):
    payload={'type':body.type}
    if body.tokenHash: payload['token_hash']=body.tokenHash
    elif body.email and body.token: payload.update(email=body.email.strip().lower(),token=body.token.strip())
    else: raise HTTPException(422,'Enter your email and code, or use the complete email link.')
    return email_session(provider('POST','verify',body=payload),response,body.portal,body.type)


class EmailCallback(BaseModel):
    accessToken: str = Field(min_length=20,max_length=8192)
    refreshToken: str = Field(min_length=6,max_length=8192)
    portal: str = Field(default='student',pattern='^(student|staff|super-admin)$')


@router.post('/email/session')
def email_callback(body: EmailCallback,response: Response):
    # Validate both tokens with the provider; never trust identity/role from the URL.
    original=provider('GET','user',token=body.accessToken)
    data=provider('POST','token?grant_type=refresh_token',body={'refresh_token':body.refreshToken})
    if original['id']!=data['user']['id']: raise HTTPException(403,'Email session does not match.')
    return email_session(data,response,body.portal,'email')


class ResendConfirmation(BaseModel):
    portal: str = Field(default='student',pattern='^(student|staff|super-admin)$')
    email: str = Field(min_length=3,max_length=254)
    type: str = Field(default='signup',pattern='^(signup|email_change)$')


@router.post('/email/resend')
def resend_confirmation(body: ResendConfirmation):
    provider('POST','resend?redirect_to='+quote(AUTH_REDIRECT_URL.rstrip('/')+('/'+body.portal if body.portal!='student' else ''),safe=''),body={'type':body.type,'email':body.email.strip().lower()})
    return {'message':'If eligible, a new confirmation email has been requested.'}


class Reauthentication(BaseModel):
    accessToken: str = Field(min_length=20,max_length=8192)


@router.post('/reauthenticate')
def reauthenticate(body: Reauthentication):
    provider('GET','reauthenticate',token=body.accessToken)
    return {'message':'Enter the reauthentication code from your email when saving your new password.'}
