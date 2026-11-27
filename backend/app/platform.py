"""Separate platform login and institution-issued staff activation."""

import re
from hashlib import sha256
from secrets import token_urlsafe
from uuid import UUID
from urllib.parse import quote, unquote
from typing import Any
from fastapi import APIRouter, Depends, Request, Response, HTTPException
from pydantic import BaseModel, Field
from psycopg.types.json import Jsonb
from .auth import provider, current_user, Credentials
from .config import COOKIE_SECURE, AUTH_REDIRECT_URL
from .db import transaction, audit
from .mailer import send_staff_invite_email, send_test_email, get_smtp_status
from .workflows import check_url, skill_id
from .learner import DIMS
from .abl import normalize_career_slug

router = APIRouter(prefix="/api", tags=["Platform administration"])


def platform_user(request: Request):
    token = request.cookies.get("celtm_platform_access")
    if not token:
        raise HTTPException(401, "Sign in to the super-admin portal.")
    user = provider("GET", "user", token=token)
    check_platform(user)
    return user


def check_platform(user):
    if not user.get("email_confirmed_at"):
        raise HTTPException(403, "Verified platform account required.")
    with transaction() as c:
        if not c.execute(
            "SELECT 1 FROM platform_admins WHERE email=%s", (user["email"].lower(),)
        ).fetchone():
            raise HTTPException(
                403, "This account has no platform administrator access."
            )


def session(response, data):
    for name, value, age in [
        ("access", data["access_token"], int(data.get("expires_in", 3600))),
        ("refresh", data["refresh_token"], 30 * 86400),
    ]:
        response.set_cookie(
            "celtm_platform_" + name,
            value,
            httponly=True,
            secure=COOKIE_SECURE,
            samesite="strict",
            path="/api/super-admin",
            max_age=age,
        )


@router.post("/super-admin/login")
def login(body: Credentials, response: Response):
    data = provider(
        "POST",
        "token?grant_type=password",
        body={"email": body.email, "password": body.password},
    )
    check_platform(data["user"])
    session(response, data)
    return {"email": data["user"]["email"]}


@router.post("/super-admin/refresh")
def refresh(request: Request, response: Response):
    token = request.cookies.get("celtm_platform_refresh")
    if not token:
        raise HTTPException(401, "Sign in again.")
    data = provider(
        "POST", "token?grant_type=refresh_token", body={"refresh_token": token}
    )
    check_platform(data["user"])
    session(response, data)
    return {"email": data["user"]["email"]}


@router.post("/super-admin/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get("celtm_platform_access")
    if token:
        try:
            provider("POST", "logout", token=token)
        except HTTPException:
            pass
    for name in ("access", "refresh"):
        response.delete_cookie("celtm_platform_" + name, path="/api/super-admin")
    return {"ok": True}


class Recovery(BaseModel):
    email: str = Field(min_length=3, max_length=254)


@router.post("/super-admin/recover")
def recover(body: Recovery):
    with transaction() as c:
        exists = c.execute(
            "SELECT 1 FROM platform_admins WHERE email=%s",
            (body.email.strip().lower(),),
        ).fetchone()
    if exists:
        provider(
            "POST",
            "recover?redirect_to="
            + quote(AUTH_REDIRECT_URL.rstrip("/") + "/super-admin", safe=""),
            body={"email": body.email},
        )
    return {
        "message": "If this is a registered platform account, check its email for reset instructions."
    }


@router.get("/super-admin/workspace")
def workspace(user=Depends(platform_user)):
    with transaction() as c:
        return {
            "email": user["email"],
            "institutions": c.execute(
                "SELECT id,name,signup_enabled FROM institutions ORDER BY name"
            ).fetchall(),
            "staff": c.execute(
                "SELECT email,name,role,institution_id FROM profiles WHERE role IN ('admin','teacher') ORDER BY email"
            ).fetchall(),
            "pending": c.execute(
                "SELECT email,role,institution_id FROM account_invites WHERE role IN ('admin','teacher') ORDER BY email"
            ).fetchall(),
            "publications": c.execute(
                """SELECT p.id, p.institution_id, p.author_id, p.kind, p.title, p.body, p.url, p.requirements, p.dimension, p.created_at,
                          i.name institution_name
                   FROM publications p
                   LEFT JOIN institutions i ON i.id=p.institution_id
                   ORDER BY p.created_at DESC"""
            ).fetchall(),
            "questions": c.execute(
                """SELECT v.id version_id, q.id question_id, v.stem, v.question_type, v.dimension, v.difficulty,
                          v.options, v.answer_key, v.explanation, v.status, v.created_at,
                          EXISTS(SELECT 1 FROM abl_scenarios a WHERE a.scenario_context = v.stem OR a.scenario_context LIKE ('%' || v.stem || '%')) is_abl_ready
                   FROM question_versions v
                   JOIN questions q ON q.id=v.question_id
                   WHERE q.institution_id IS NULL
                   ORDER BY v.created_at DESC
                   LIMIT 200"""
            ).fetchall(),
        }


class PlatformPublicationCreate(BaseModel):
    kind: str = Field(pattern="^(opportunity|briefing)$")
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=10, max_length=10000)
    url: str | None = Field(default=None, max_length=2048)
    dimension: str | None = None
    requirements: dict[str, float] = Field(default_factory=dict)
    institutionId: UUID | None = None


@router.post("/super-admin/publications", status_code=201)
def super_admin_publication(body: PlatformPublicationCreate, user=Depends(platform_user)):
    check_url(body.url)
    with transaction() as c:
        row = c.execute(
            """INSERT INTO publications(institution_id, author_id, kind, title, body, url, requirements, dimension)
               VALUES(%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
            (
                body.institutionId,
                None,
                body.kind,
                body.title.strip(),
                body.body.strip(),
                body.url.strip() if body.url else None,
                Jsonb(body.requirements),
                body.dimension,
            ),
        ).fetchone()
        audit(c, None, "platform.publication_created", str(row["id"]), {"kind": body.kind, "title": body.title})
        return row


@router.delete("/super-admin/publications/{pid}", status_code=200)
def super_admin_delete_publication(pid: UUID, user=Depends(platform_user)):
    with transaction() as c:
        deleted = c.execute("DELETE FROM publications WHERE id=%s RETURNING id", (pid,)).fetchone()
        if not deleted:
            raise HTTPException(404, "Publication not found.")
        audit(c, None, "platform.publication_deleted", str(pid))
        return {"ok": True, "id": str(pid)}


class SuperAdminQuestionCreate(BaseModel):
    stem: str = Field(min_length=3, max_length=5000)
    questionType: str = Field(default="multiple-choice", min_length=1, max_length=100)
    dimension: str = Field(default="sys", min_length=1, max_length=100)
    difficulty: str = Field(default="Medium")
    targetCareer: str = Field(default="Global / All Specializations", max_length=200)
    options: list[str] = Field(default_factory=list)
    correctAnswer: Any = 0
    explanation: str = Field(default="", max_length=5000)
    oralWrittenReady: bool = True
    readTimeSeconds: int = Field(default=60, ge=15, le=300)
    verbalTimeSeconds: int = Field(default=120, ge=30, le=600)


class SuperAdminSqlExecute(BaseModel):
    sqlText: str = Field(min_length=5, max_length=50000)


@router.get("/super-admin/questions")
def list_super_admin_questions(user=Depends(platform_user)):
    with transaction() as c:
        rows = c.execute(
            """SELECT v.id version_id, q.id question_id, v.stem, v.question_type, v.dimension, v.difficulty,
                      v.options, v.answer_key, v.explanation, v.status, v.created_at,
                      EXISTS(SELECT 1 FROM abl_scenarios a WHERE a.scenario_context = v.stem OR a.scenario_context LIKE ('%' || v.stem || '%')) is_abl_ready
               FROM question_versions v
               JOIN questions q ON q.id=v.question_id
               WHERE q.institution_id IS NULL
               ORDER BY v.created_at DESC
               LIMIT 200"""
        ).fetchall()
        return {"questions": rows}


@router.post("/super-admin/questions", status_code=201)
def create_super_admin_question(body: SuperAdminQuestionCreate, user=Depends(platform_user)):
    with transaction() as c:
        normalized = " ".join(body.stem.lower().split())
        fingerprint = sha256(normalized.encode()).hexdigest()
        skill_name = DIMS.get(body.dimension.lower(), body.dimension)
        skill = skill_id(c, skill_name)

        qid = c.execute(
            """INSERT INTO questions(institution_id, author_id, sample_key)
               VALUES(NULL, NULL, %s)
               ON CONFLICT (sample_key) DO UPDATE SET institution_id=NULL
               RETURNING id""",
            ("sa_" + fingerprint[:16],),
        ).fetchone()["id"]

        norm_type = body.questionType.lower()
        is_mcq = "choice" in norm_type or "mcq" in norm_type or "true" in norm_type or (body.options and len(body.options) >= 2)

        if is_mcq:
            opts = body.options if body.options and len(body.options) >= 2 else ["Option A", "Option B", "Option C", "Option D"]
            ans_idx = int(body.correctAnswer) if str(body.correctAnswer).isdigit() else 0
            answer_key = Jsonb({"index": ans_idx})
            options_json = Jsonb(opts)
        elif "short" in norm_type or "det" in norm_type or "fill" in norm_type or "numeric" in norm_type:
            det_ans = str(body.correctAnswer).strip()
            answer_key = Jsonb({"deterministicAnswer": det_ans})
            options_json = Jsonb([])
        else:
            model_ans = str(body.correctAnswer).strip()
            answer_key = Jsonb({"modelAnswer": model_ans})
            options_json = Jsonb([])

        diff = body.difficulty if body.difficulty in ("Easy", "Medium", "Hard") else "Medium"
        expl = body.explanation.strip() or f"Academic rationale verified by Super Admin for {body.dimension}."

        vid = c.execute(
            """INSERT INTO question_versions(
                question_id, version, skill_id, stem, fingerprint, difficulty,
                question_type, rubric, answer_key, explanation, provenance,
                status, options, dimension
            ) VALUES(%s, 1, %s, %s, %s, %s, %s, '{}', %s, %s, 'Super Admin Sovereign Bank', 'approved', %s, %s)
            ON CONFLICT (question_id, version) DO UPDATE SET
                stem=EXCLUDED.stem,
                answer_key=EXCLUDED.answer_key,
                options=EXCLUDED.options,
                explanation=EXCLUDED.explanation,
                difficulty=EXCLUDED.difficulty,
                question_type=EXCLUDED.question_type,
                dimension=EXCLUDED.dimension
            RETURNING id""",
            (
                qid,
                skill,
                body.stem.strip(),
                fingerprint,
                diff,
                body.questionType.strip(),
                answer_key,
                expl,
                options_json,
                body.dimension.strip(),
            ),
        ).fetchone()["id"]

        scenario_id = None
        if not is_mcq and body.oralWrittenReady:
            target_slug = "global" if "global" in body.targetCareer.lower() or "all" in body.targetCareer.lower() else normalize_career_slug(body.targetCareer)
            first_line = body.stem.strip().split("\n")[0][:80]
            title = first_line + ("..." if len(body.stem.strip()) > 80 else "")

            answer_str = str(body.correctAnswer).strip()
            rubric = [
                {"criterion": f"Demonstrated invariant understanding of {body.dimension}", "weight": 40},
                {"criterion": "Technical trade-off justification & error handling", "weight": 30},
                {"criterion": "Architecture feasibility & system constraints", "weight": 30},
            ]
            invariants = [s.strip() for s in answer_str.split("|") if s.strip()] if "short" in norm_type else [answer_str[:120]]

            existing_sc = c.execute(
                "SELECT id FROM abl_scenarios WHERE scenario_context=%s",
                (body.stem.strip(),),
            ).fetchone()
            if existing_sc:
                scenario_id = existing_sc["id"]
                c.execute(
                    """UPDATE abl_scenarios
                       SET career_id=%s, career_name=%s, difficulty=%s, dimension=%s, scenario_title=%s,
                           read_time_seconds=%s, verbal_time_seconds=%s, rubric_criteria=%s, expected_invariants=%s, sample_solution_outline=%s
                       WHERE id=%s""",
                    (
                        target_slug,
                        body.targetCareer.strip(),
                        diff.lower(),
                        body.dimension.strip(),
                        title,
                        body.readTimeSeconds,
                        body.verbalTimeSeconds,
                        Jsonb(rubric),
                        Jsonb(invariants),
                        answer_str,
                        scenario_id,
                    ),
                )
            else:
                sc_row = c.execute(
                    """INSERT INTO abl_scenarios(
                        career_id, career_name, difficulty, dimension, scenario_title,
                        scenario_context, read_time_seconds, verbal_time_seconds,
                        rubric_criteria, expected_invariants, sample_solution_outline
                    ) VALUES(%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id""",
                    (
                        target_slug,
                        body.targetCareer.strip(),
                        diff.lower(),
                        body.dimension.strip(),
                        title,
                        body.stem.strip(),
                        body.readTimeSeconds,
                        body.verbalTimeSeconds,
                        Jsonb(rubric),
                        Jsonb(invariants),
                        answer_str,
                    ),
                ).fetchone()
                scenario_id = sc_row["id"]

        audit(c, None, "platform.question_created", str(vid), {
            "question_type": body.questionType,
            "dimension": body.dimension,
            "is_mcq": is_mcq,
            "is_abl_ready": bool(scenario_id),
        })
        return {
            "ok": True,
            "questionId": str(qid),
            "versionId": str(vid),
            "scenarioId": str(scenario_id) if scenario_id else None,
            "isMcq": is_mcq,
            "isAblReady": bool(scenario_id),
        }


@router.post("/super-admin/questions/sql")
def execute_super_admin_sql(body: SuperAdminSqlExecute, user=Depends(platform_user)):
    cleaned = body.sqlText.strip()
    disallowed = ["drop database", "alter user", "drop role", "truncate auth."]
    lower = cleaned.lower()
    for d in disallowed:
        if d in lower:
            raise HTTPException(400, f"Disallowed statement pattern detected: {d}")

    with transaction() as c:
        cur = c.execute(cleaned)
        row_count = cur.rowcount if cur and hasattr(cur, "rowcount") else -1
        audit(c, None, "platform.sql_executed", "batch", {"actor": user["email"], "length": len(cleaned)})
        return {"ok": True, "message": "PostgreSQL script executed successfully.", "rowCount": row_count}


@router.delete("/super-admin/questions/{qid}")
def delete_super_admin_question(qid: UUID, user=Depends(platform_user)):
    with transaction() as c:
        stems = c.execute("SELECT stem FROM question_versions WHERE question_id=%s", (qid,)).fetchall()
        for st in stems:
            c.execute("DELETE FROM abl_scenarios WHERE scenario_context=%s", (st["stem"],))
        c.execute("DELETE FROM question_versions WHERE question_id=%s", (qid,))
        c.execute("DELETE FROM questions WHERE id=%s", (qid,))
        audit(c, None, "platform.question_deleted", str(qid))
        return {"ok": True, "deleted": str(qid)}


class Institution(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    signupEnabled: bool = True


@router.post("/super-admin/institutions", status_code=201)
def institution(body: Institution, user=Depends(platform_user)):
    with transaction() as c:
        row = c.execute(
            "INSERT INTO institutions(name,signup_enabled) VALUES(%s,%s) RETURNING id",
            (body.name.strip(), body.signupEnabled),
        ).fetchone()
        # Platform identities need not be learner/institution profiles.
        audit(
            c,
            None,
            "platform.institution_created",
            str(row["id"]),
            {"actor": user["email"]},
        )
        return row


class StaffAccess(BaseModel):
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=254)
    institutionId: UUID
    role: str = Field(pattern="^(admin|teacher)$")
    name: str | None = Field(default=None, max_length=120)


def parse_name_and_email(entry: str) -> tuple[str | None, str | None]:
    entry = entry.strip()
    if not entry:
        return None, None
    # Check for "Name <email@domain.com>" or Name <email@domain.com>
    angle_match = re.search(r'^(.*?)\s*<([^\s@]+@[^\s@]+\.[^\s@]+)>$', entry)
    if angle_match:
        name = angle_match.group(1).strip().strip('"\'')
        email = angle_match.group(2).strip().lower()
        return name or None, email
    # Check for "Name, email@domain.com"
    comma_match = re.search(r'^(.*?)[,;]\s*([^\s@]+@[^\s@]+\.[^\s@]+)$', entry)
    if comma_match:
        name = comma_match.group(1).strip().strip('"\'')
        email = comma_match.group(2).strip().lower()
        return name or None, email
    # Check if entry is plain email
    email_match = re.search(r'([^\s@]+@[^\s@]+\.[^\s@]+)', entry)
    if email_match:
        return None, email_match.group(1).strip().lower()
    return None, None


def get_request_base_url(request: Request | None = None) -> str:
    if request:
        host = request.headers.get("x-forwarded-host") or request.headers.get("host")
        proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
        if host and not (host.startswith("localhost") or host.startswith("127.0.0.1")):
            return f"{proto}://{host}"
    return AUTH_REDIRECT_URL.rstrip("/")


def issue_access(body, actor, platform_actor=False, base_url: str | None = None):
    email = body.email.strip().lower()
    faculty_name = (getattr(body, "name", None) or "").strip()
    with transaction() as c:
        c.execute(
            "SELECT pg_advisory_xact_lock(hashtextextended(%s,0))", ("staff:" + email,)
        )
        if c.execute(
            "SELECT 1 FROM platform_admins WHERE email=%s", (email,)
        ).fetchone():
            raise HTTPException(
                409, "A platform account cannot also be institution staff."
            )
        inst = c.execute(
            "SELECT name FROM institutions WHERE id=%s", (body.institutionId,)
        ).fetchone()
        if not inst:
            raise HTTPException(404, "Institution not found.")
        institution_name = inst["name"]

        old = c.execute(
            "SELECT institution_id,role FROM profiles WHERE email=%s UNION ALL SELECT institution_id,role FROM account_invites WHERE email=%s",
            (email, email),
        ).fetchall()
        if not platform_actor and any(r["role"] == "admin" for r in old):
            raise HTTPException(403, "Only the super-admin may change institution administrator access.")
        if any(
            r["institution_id"] != body.institutionId or r["role"] == "student"
            for r in old
        ):
            raise HTTPException(
                409,
                "Use a separate staff email; this email is assigned to another institution or a student account.",
            )
        c.execute(
            "INSERT INTO account_invites(email,institution_id,role) VALUES(%s,%s,%s) ON CONFLICT(email) DO UPDATE SET role=excluded.role",
            (email, body.institutionId, body.role),
        )
        if faculty_name:
            c.execute("UPDATE profiles SET role=%s, name=%s WHERE email=%s", (body.role, faculty_name, email))
        else:
            c.execute("UPDATE profiles SET role=%s WHERE email=%s", (body.role, email))
        c.execute(
            "UPDATE staff_activations SET used_at=now() WHERE email=%s AND used_at IS NULL",
            (email,),
        )
        token = token_urlsafe(32)
        c.execute(
            "INSERT INTO staff_activations(token_hash,email,institution_id,role) VALUES(%s,%s,%s,%s)",
            (sha256(token.encode()).hexdigest(), email, body.institutionId, body.role),
        )
        audit(
            c,
            None,
            "staff.activation_issued",
            email,
            {"actor": actor, "role": body.role, "name": faculty_name or None},
        )

    if faculty_name:
        activation_path = f"/staff/activate?token={token}&name={quote(faculty_name)}"
    else:
        activation_path = f"/staff/activate?token={token}"
    base = (base_url or AUTH_REDIRECT_URL).rstrip("/")
    activation_url = base + activation_path
    mail_result = send_staff_invite_email(
        email=email,
        role=body.role,
        institution_name=institution_name,
        activation_url=activation_url,
        recipient_name=faculty_name or None,
    )

    if mail_result.get("sent"):
        msg = f"Staff account provisioned. An invitation email was sent to {email}. You can also share the activation link directly."
    else:
        msg = f"Staff account provisioned. ({mail_result.get('message', 'Email unconfigured')}). Share the activation link directly."

    return {
        "activationPath": activation_path,
        "activationUrl": activation_url,
        "email": email,
        "name": faculty_name or None,
        "emailSent": bool(mail_result.get("sent")),
        "emailStatus": mail_result.get("message", ""),
        "message": msg,
    }


@router.post("/super-admin/staff", status_code=201)
def provision(body: StaffAccess, request: Request, user=Depends(platform_user)):
    return issue_access(body, user["email"], platform_actor=True, base_url=get_request_base_url(request))


class BulkStaffItem(BaseModel):
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=254)
    name: str | None = Field(default=None, max_length=120)


class BulkStaffAccess(BaseModel):
    emails: list[str] = Field(default_factory=list, max_length=200)
    entries: list[BulkStaffItem] | None = None
    institutionId: UUID
    role: str = Field(default="teacher", pattern="^(admin|teacher)$")


@router.post("/super-admin/staff/bulk", status_code=200)
def provision_bulk(body: BulkStaffAccess, request: Request, user=Depends(platform_user)):
    results = []
    seen = set()
    cleaned_items: list[tuple[str | None, str]] = []
    base_url = get_request_base_url(request)

    # Process structured entries if provided
    if body.entries:
        for item in body.entries:
            em = item.email.strip().lower()
            if em and em not in seen:
                seen.add(em)
                cleaned_items.append((item.name.strip() if item.name else None, em))

    # Process raw email strings (which can be 'Name <email>' or plain emails)
    for raw in body.emails:
        parsed_name, parsed_email = parse_name_and_email(raw)
        if parsed_email and parsed_email not in seen:
            seen.add(parsed_email)
            cleaned_items.append((parsed_name, parsed_email))

    for name, email in cleaned_items:
        try:
            single = StaffAccess(name=name, email=email, institutionId=body.institutionId, role=body.role)
            res = issue_access(single, user["email"], platform_actor=True, base_url=base_url)
            results.append({
                "email": email,
                "name": name,
                "status": "success",
                "activationPath": res["activationPath"],
                "activationUrl": res.get("activationUrl", base_url + res["activationPath"]),
                "emailSent": res.get("emailSent", False),
                "emailStatus": res.get("emailStatus", ""),
                "message": res["message"],
            })
        except HTTPException as he:
            results.append({
                "email": email,
                "name": name,
                "status": "error",
                "message": he.detail,
                "activationPath": None,
                "activationUrl": None,
                "emailSent": False,
                "emailStatus": he.detail,
            })
        except Exception as ex:
            results.append({
                "email": email,
                "name": name,
                "status": "error",
                "message": str(ex),
                "activationPath": None,
                "activationUrl": None,
                "emailSent": False,
                "emailStatus": str(ex),
            })

    total = len(results)
    successful = sum(1 for r in results if r["status"] == "success")
    failed = total - successful
    emails_sent = sum(1 for r in results if r.get("emailSent"))

    return {
        "total": total,
        "successful": successful,
        "failed": failed,
        "emailsSent": emails_sent,
        "results": results,
    }


class SmtpTestRequest(BaseModel):
    email: str | None = None


@router.get("/super-admin/smtp/status")
def smtp_status(user=Depends(platform_user)):
    return get_smtp_status()


@router.post("/super-admin/smtp/test")
def smtp_test(body: SmtpTestRequest, user=Depends(platform_user)):
    target_email = (body.email or user["email"]).strip()
    if get_smtp_status().get('has_supabase_admin') and not get_smtp_status().get('has_direct_smtp'):
        # Hosted Auth exposes template actions, not arbitrary diagnostic messages.
        # Test only the authenticated platform owner's mailbox.
        provider('POST','recover?redirect_to='+quote(AUTH_REDIRECT_URL.rstrip('/')+'/super-admin',safe=''),body={'email':user['email']})
        return {'ok':True,'message':'Password-reset test requested for your platform email. Your password is unchanged unless you complete the reset.'}
    result = send_test_email(target_email)
    if not result.get("ok"):
        raise HTTPException(400, result.get("error", "Failed to dispatch test email."))
    return result


@router.post("/staff-access", status_code=201)
def institution_staff(body: StaffAccess, request: Request, user=Depends(current_user)):
    if (
        user["role"] != "admin"
        or user["institution_id"] != body.institutionId
        or body.role != "teacher"
    ):
        raise HTTPException(
            403,
            "Institution administrators may provision teachers in their own institution only.",
        )
    return issue_access(body, user["email"], base_url=get_request_base_url(request))


class Activation(BaseModel):
    token: str = Field(min_length=32, max_length=100)
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=12, max_length=256)


@router.post("/super-admin/activate")
def activate_platform(body: Activation):
    digest = sha256(body.token.encode()).hexdigest()
    with transaction() as c:
        row = c.execute(
            "SELECT * FROM platform_activations WHERE token_hash=%s AND used_at IS NULL AND expires_at>now() FOR UPDATE",
            (digest,),
        ).fetchone()
        if not row:
            raise HTTPException(400, "Platform setup link is invalid or expired.")
        provider(
            "POST",
            "signup?redirect_to="
            + quote(AUTH_REDIRECT_URL.rstrip("/") + "/super-admin", safe=""),
            body={
                "email": row["email"],
                "password": body.password,
                "data": {"name": body.name},
            },
        )
        c.execute(
            "UPDATE platform_activations SET used_at=now() WHERE token_hash=%s",
            (digest,),
        )
    return {
        "message": "Check your platform email to confirm the account, then use super-admin sign in."
    }


@router.post("/staff/activate")
def activate(body: Activation):
    digest = sha256(body.token.encode()).hexdigest()
    faculty_name = body.name.strip()
    with transaction() as c:
        row = c.execute(
            "SELECT * FROM staff_activations WHERE token_hash=%s AND used_at IS NULL AND expires_at>now() FOR UPDATE",
            (digest,),
        ).fetchone()
        if not row:
            raise HTTPException(
                400, "Activation link is invalid or expired. Contact your institution."
            )
        provider(
            "POST",
            "signup?redirect_to="
            + quote(AUTH_REDIRECT_URL.rstrip("/") + "/staff", safe=""),
            body={
                "email": row["email"],
                "password": body.password,
                "data": {
                    "name": faculty_name,
                    "institution_id": str(row["institution_id"]),
                },
            },
        )
        c.execute("UPDATE profiles SET name=%s WHERE email=%s", (faculty_name, row["email"]))
        c.execute(
            "UPDATE staff_activations SET used_at=now() WHERE token_hash=%s", (digest,)
        )
    return {
        "message": "Check your institution email to confirm the account, then sign in at /staff. If already registered, use sign in or password recovery."
    }
