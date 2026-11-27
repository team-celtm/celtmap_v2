"""Class-scoped classroom workflows. All multi-write operations are transactional."""

from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlparse, quote
from uuid import UUID
import math
from fastapi import APIRouter, Depends, HTTPException, UploadFile, Response, Request
from psycopg.types.json import Jsonb
from .auth import current_user
from .db import transaction, audit
from .config import MAX_FILE_BYTES
from .ai_detector import detect_ai_plagiarism, evaluate_submission_with_ai

DIMS = {
    "ai": "Applied AI Fluency",
    "sys": "Systems & Engineering Craft",
    "dat": "Data Reasoning",
    "fra": "Problem Framing",
    "com": "Communication & Influence",
    "del": "Delivery & Reliability",
}
from .models import (
    ClassCreate,
    Invite,
    Member,
    AssignmentCreate,
    SubmissionCreate,
    EvaluationCreate,
    MaterialCreate,
    RecommendationDecision,
)

router = APIRouter(prefix="/api", tags=["Classroom"])


def fail(code, message):
    raise HTTPException(code, message)


def class_access(c, user, class_id, write=False):
    row = c.execute("SELECT * FROM classes WHERE id=%s", (class_id,)).fetchone()
    if not row or row["institution_id"] != user["institution_id"]:
        fail(404, "Class not found.")
    if (
        user["role"] != "admin"
        and not c.execute(
            "SELECT 1 FROM class_memberships WHERE class_id=%s AND user_id=%s",
            (class_id, user["id"]),
        ).fetchone()
    ):
        fail(403, "This class is not assigned to you.")
    if write and user["role"] not in ("admin", "teacher"):
        fail(403, "Staff access required.")
    return row


def admin(user):
    if user["role"] != "admin" or not user["institution_id"]:
        fail(403, "Institution administrator required.")


def staff(user):
    if user["role"] not in ("admin", "teacher") or not user["institution_id"]:
        fail(403, "Institution staff required.")


def assignment_access(c, user, aid, write=False, lock=False):
    row = c.execute(
        "SELECT * FROM assignments WHERE id=%s" + (" FOR UPDATE" if lock else ""),
        (aid,),
    ).fetchone()
    if not row:
        fail(404, "Assignment not found.")
    class_access(c, user, row["class_id"], write)
    if user["role"] == "student" and row["status"] == "draft":
        fail(404, "Assignment not found.")
    return row


def owned_file(c, user, fid):
    if (
        fid
        and not c.execute(
            "SELECT 1 FROM files WHERE id=%s AND owner_id=%s", (fid, user["id"])
        ).fetchone()
    ):
        fail(403, "Upload a file belonging to your account.")


def check_url(url):
    if url:
        parsed = urlparse(url)
        if (
            parsed.scheme not in ("https", "http")
            or not parsed.hostname
            or parsed.username
            or parsed.password
        ):
            fail(422, "Use an HTTP(S) link without embedded credentials.")


def skill_id(c, name):
    name = name.strip()
    if not name:
        fail(422, "Skill name is required.")
    return c.execute(
        "INSERT INTO skills(name) VALUES(%s) ON CONFLICT(normalized_name) DO UPDATE SET name=skills.name RETURNING id",
        (name,),
    ).fetchone()["id"]


def latest_evaluation(c, sid):
    return c.execute(
        "SELECT * FROM evaluations WHERE submission_id=%s ORDER BY revision DESC LIMIT 1",
        (sid,),
    ).fetchone()


@router.get("/institutions")
def institutions():
    with transaction() as c:
        return [
            {**r, "domain": "", "departments": []}
            for r in c.execute(
                "SELECT id,name FROM institutions WHERE signup_enabled ORDER BY name"
            ).fetchall()
        ]


@router.post("/classes", status_code=201)
def create_class(body: ClassCreate, user=Depends(current_user)):
    admin(user)
    with transaction() as c:
        row = c.execute(
            "INSERT INTO classes(institution_id,name,code,department,semester,year) VALUES(%s,%s,%s,%s,%s,%s) RETURNING id",
            (
                user["institution_id"],
                body.name,
                body.code,
                body.department,
                body.semester,
                body.year,
            ),
        ).fetchone()
        audit(c, user["id"], "class.created", row["id"])
        return row


@router.post("/account-invites")
def invite(body: Invite, request: Request, user=Depends(current_user)):
    admin(user)
    if body.role == 'admin':
        fail(403, 'Institution administrators are assigned through the super-admin portal.')
    if body.role == 'teacher':
        from .platform import issue_access, StaffAccess, get_request_base_url
        return issue_access(
            StaffAccess(email=body.email, institutionId=user['institution_id'], role='teacher'),
            user['email'],
            base_url=get_request_base_url(request)
        )
    email = body.email.lower()
    if "@" not in email:
        fail(422, "Valid email required.")
    with transaction() as c:
        p = c.execute(
            "SELECT * FROM profiles WHERE email=%s FOR UPDATE", (email,)
        ).fetchone()
        if p and p["institution_id"] and p["institution_id"] != user["institution_id"]:
            fail(409, "Account already belongs to another institution.")
        if p and p["role"] != "student":
            fail(409, "Staff access must be managed through its dedicated workflow.")
        if p and p["id"] == user["id"]:
            fail(409, "Cannot change your own role here.")
        if p:
            c.execute(
                "UPDATE profiles SET institution_id=%s,role=%s WHERE id=%s",
                (user["institution_id"], body.role, p["id"]),
            )
        else:
            old = c.execute(
                "SELECT * FROM account_invites WHERE email=%s", (email,)
            ).fetchone()
            if old and old["institution_id"] != user["institution_id"]:
                fail(409, "Account already reserved by another institution.")
            c.execute(
                "INSERT INTO account_invites(email,institution_id,role) VALUES(%s,%s,%s) ON CONFLICT(email) DO UPDATE SET role=excluded.role",
                (email, user["institution_id"], body.role),
            )
        audit(c, user["id"], "account.role_assigned", email)
    return {
        "message": "Access reserved. The user must sign up and confirm their email. No invitation email was sent."
    }


@router.post("/classes/{cid}/members")
def add_member(cid: UUID, body: Member, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        class_access(c, user, cid, True)
        p = c.execute(
            "SELECT * FROM profiles WHERE email=%s", (body.email.lower(),)
        ).fetchone()
        if not p or p["institution_id"] != user["institution_id"]:
            fail(409, "Reserve access and have this user sign in first.")
        c.execute(
            "INSERT INTO class_memberships(class_id,user_id) VALUES(%s,%s) ON CONFLICT DO NOTHING",
            (cid, p["id"]),
        )
        audit(c, user["id"], "class.member_added", p["id"])
    return {"ok": True}


@router.post("/assignments", status_code=201)
def create_assignment(body: AssignmentCreate, user=Depends(current_user)):
    with transaction() as c:
        class_access(c, user, body.classId, True)
        for fid in body.fileIds:
            owned_file(c, user, fid)
        for r in body.rubric:
            if (
                r.skillId
                and not c.execute(
                    "SELECT 1 FROM skills WHERE id=%s", (r.skillId,)
                ).fetchone()
            ):
                fail(422, "Unknown rubric skill.")
        row = c.execute(
            """INSERT INTO assignments(class_id,author_id,title,instructions,due_at,late_policy,submission_format,max_score,status,resubmission_allowed,rubric,model_answer,is_assessment,requires_seb)
                         VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (
                body.classId,
                user["id"],
                body.title,
                body.instructions,
                body.dueDate,
                body.latePolicy,
                body.submissionFormat,
                body.maxScore,
                body.status,
                body.resubmissionAllowed,
                Jsonb([r.model_dump(mode="json") for r in body.rubric]),
                body.modelAnswer,
                body.isAssessment,
                body.requiresSeb,
            ),
        ).fetchone()
        for name in set(body.relevantSkills):
            sid = skill_id(c, name)
            c.execute(
                "INSERT INTO assignment_skills VALUES(%s,%s) ON CONFLICT DO NOTHING",
                (row["id"], sid),
            )
        for fid in set(body.fileIds):
            c.execute("INSERT INTO assignment_files VALUES(%s,%s)", (row["id"], fid))

        # Insert teacher-authored custom questions into DB and approve them for platform practice bank
        custom_vids = []
        for cq in (body.customQuestions or []):
            stem = (cq.get("stem") or "").strip()
            if not stem:
                continue
            cq_dim = cq.get("dimension") if cq.get("dimension") in DIMS else "sys"
            qtype = cq.get("questionType", "multiple-choice")
            diff = cq.get("difficulty") if cq.get("difficulty") in ("Easy", "Medium", "Hard") else "Medium"
            expl = (cq.get("explanation") or "").strip() or f"Academic rationale verified by faculty for {cq_dim}."
            correct_ans = cq.get("correctAnswer", 0)

            new_qid = c.execute(
                "INSERT INTO questions(institution_id, author_id) VALUES(%s, %s) RETURNING id",
                (user.get("institution_id"), user["id"]),
            ).fetchone()["id"]

            if qtype == "multiple-choice":
                opts = cq.get("options") if cq.get("options") and len(cq.get("options")) >= 2 else ["Option A", "Option B", "Option C", "Option D"]
                ans_idx = int(correct_ans) if str(correct_ans).isdigit() else 0
                answer_key = Jsonb({"index": ans_idx})
                options_json = Jsonb(opts)
            elif qtype == "short-answer":
                answer_key = Jsonb({"deterministicAnswer": str(correct_ans).strip()})
                options_json = Jsonb([])
            else:
                answer_key = Jsonb({"modelAnswer": str(correct_ans).strip()})
                options_json = Jsonb([])

            fingerprint = sha256(" ".join(stem.lower().split()).encode()).hexdigest()
            try:
                sk_id = skill_id(c, DIMS[cq_dim])
            except Exception:
                sk_id = skill_id(c, "Systems Architecture")

            v_row = c.execute(
                """INSERT INTO question_versions(
                    question_id, version, skill_id, stem, fingerprint, difficulty,
                    question_type, rubric, answer_key, explanation, provenance,
                    status, options, dimension, created_by, reviewer_id
                ) VALUES(%s, 1, %s, %s, %s, %s, %s, '{}', %s, %s, 'Faculty Assignment Creation', 'approved', %s, %s, %s, %s)
                RETURNING id""",
                (
                    new_qid,
                    sk_id,
                    stem,
                    fingerprint,
                    diff,
                    qtype,
                    answer_key,
                    expl,
                    options_json,
                    cq_dim,
                    user["id"],
                    user["id"],
                ),
            ).fetchone()
            custom_vids.append(v_row["id"])
            audit(c, user["id"], "question.version_created", v_row["id"])

        all_vids = custom_vids + list(body.questionIds or [])
        if all_vids and (body.isAssessment or custom_vids):
            a_id = c.execute(
                """INSERT INTO assessments(
                    institution_id, class_id, author_id, title, description,
                    dimension, duration_minutes, questions_per_attempt, status, mode
                ) VALUES(%s, %s, %s, %s, %s, %s, %s, %s, 'scheduled', %s) RETURNING id""",
                (
                    user.get("institution_id"),
                    body.classId,
                    user["id"],
                    body.title,
                    body.instructions,
                    "sys",
                    45,
                    len(all_vids),
                    "seb" if body.requiresSeb else "standard",
                ),
            ).fetchone()["id"]
            for vid in all_vids:
                c.execute(
                    "INSERT INTO assessment_questions(assessment_id, question_version_id) VALUES(%s, %s) ON CONFLICT DO NOTHING",
                    (a_id, vid),
                )

        audit(c, user["id"], "assignment.created", row["id"])
        return row


@router.post("/assignments/{aid}/publish")
def publish_assignment(aid: UUID, user=Depends(current_user)):
    with transaction() as c:
        assignment_access(c, user, aid, True, True)
        c.execute("UPDATE assignments SET status='published' WHERE id=%s", (aid,))
        audit(c, user["id"], "assignment.published", aid)
    return {"ok": True}


@router.post("/assignments/{aid}/submissions", status_code=201)
def submit(aid: UUID, body: SubmissionCreate, request: Request, user=Depends(current_user)):
    if user["role"] != "student":
        fail(403, "Student account required.")
    with transaction() as c:
        from .learner import ready

        ready(c, user)
        a = assignment_access(c, user, aid, lock=True)

        # Enforce Safe Exam Browser if assignment is designated as an Assessment Task
        if a.get("requires_seb") or a.get("is_assessment"):
            ua = request.headers.get("user-agent", "").lower()
            is_seb = "safeexambrowser" in ua or "seb" in ua
            ticket = request.query_params.get("seb_ticket") or request.headers.get("x-seb-ticket")
            has_hash = bool(
                request.headers.get("x-safeexambrowser-requesthash")
                or request.headers.get("x-safeexambrowser-configkeyhash")
            )
            if not (is_seb or ticket or has_hash):
                fail(
                    403,
                    "Safe Exam Browser required. This assessment task must be submitted inside Safe Exam Browser.",
                )

        prior_request = c.execute(
            "SELECT id,assignment_id FROM submissions WHERE student_id=%s AND request_id=%s",
            (user["id"], body.requestId),
        ).fetchone()
        if prior_request:
            if prior_request["assignment_id"] != aid:
                fail(409, "Request ID already used for another assignment.")
            return {"id": prior_request["id"]}
        if body.submissionType != a["submission_format"]:
            fail(422, "Use the assigned submission format.")
        last = c.execute(
            "SELECT * FROM submissions WHERE assignment_id=%s AND student_id=%s ORDER BY version DESC LIMIT 1",
            (aid, user["id"]),
        ).fetchone()
        if last:
            ev = latest_evaluation(c, last["id"])
            if not a["resubmission_allowed"] and (
                not ev or ev["status"] != "returned-for-revision"
            ):
                fail(409, "Resubmissions are closed.")
        late = bool(a["due_at"] and datetime.now(timezone.utc) > a["due_at"])
        if late and a["late_policy"] == "reject":
            fail(409, "The assignment deadline has passed.")
        owned_file(c, user, body.fileId)
        if body.submissionType in ("file", "notebook") and not body.fileId:
            fail(422, "Upload a file first.")
        if body.submissionType == "text" and not body.submissionContent:
            fail(422, "Submission text is required.")
        if body.submissionType == "link" and not body.submissionUrl:
            fail(422, "Submission link is required.")
        check_url(body.submissionUrl)

        # 1. Automatic AI Plagiarism & Synthetic Generation analysis
        model_answer = a.get("model_answer") or ""
        plag_report = detect_ai_plagiarism(body.submissionContent, model_answer)
        ai_prob = plag_report.get("ai_probability", 0)

        # 2. Automated AI Co-Grading against Model Answer & Rubric
        ai_eval = evaluate_submission_with_ai(
            body.submissionContent,
            model_answer,
            a.get("rubric") or [],
            float(a.get("max_score", 100)),
        )

        row = c.execute(
            """INSERT INTO submissions(assignment_id,student_id,version,submission_type,content,url,file_id,late,request_id,
                                       ai_score,ai_feedback,ai_criterion_scores,ai_probability,plagiarism_report)
                         VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id,version""",
            (
                aid,
                user["id"],
                last["version"] + 1 if last else 1,
                body.submissionType,
                body.submissionContent,
                body.submissionUrl,
                body.fileId,
                late,
                body.requestId,
                ai_eval.get("ai_score"),
                ai_eval.get("ai_feedback"),
                Jsonb(ai_eval.get("criterion_scores") or {}),
                ai_prob,
                Jsonb(plag_report),
            ),
        ).fetchone()
        if last:
            c.execute(
                "UPDATE recommendations SET status='superseded' WHERE submission_id=%s AND status IN ('pending','approved')",
                (last["id"],),
            )
        audit(c, user["id"], "submission.created", row["id"])
        return row


@router.post("/submissions/{sid}/evaluate")
def evaluate(sid: UUID, body: EvaluationCreate, user=Depends(current_user)):
    with transaction() as c:
        s = c.execute("SELECT * FROM submissions WHERE id=%s", (sid,)).fetchone()
        if not s:
            # Check if this is a practice exercise submission
            ps = c.execute("SELECT * FROM practice_submissions WHERE id=%s", (sid,)).fetchone()
            if ps:
                from .staff_portal import review_practice_submission_in_tx
                practice_total = sum(body.criterionScores.values()) if body.criterionScores else 0.0
                return review_practice_submission_in_tx(
                    c,
                    sid,
                    practice_total,
                    body.feedback or "Reviewed",
                    body.returnForRevision,
                    user,
                )
            fail(404, "Submission not found.")
        a = assignment_access(c, user, s["assignment_id"], True, True)
        latest = c.execute(
            "SELECT id FROM submissions WHERE assignment_id=%s AND student_id=%s ORDER BY version DESC LIMIT 1",
            (a["id"], s["student_id"]),
        ).fetchone()
        if latest["id"] != sid:
            fail(409, "Review the latest submission version.")
        rubric = a["rubric"]
        expected = {r["criterion"] for r in rubric}
        if set(body.criterionScores) != expected:
            fail(
                422,
                "Provide a score for every rubric criterion, and no extra criteria.",
            )
        for r in rubric:
            score = body.criterionScores[r["criterion"]]
            if not math.isfinite(score) or not 0 <= score <= r["maxPts"]:
                fail(422, "Score outside rubric limits.")
        total = sum(body.criterionScores.values())
        status = "returned-for-revision" if body.returnForRevision else "graded"
        previous = latest_evaluation(c, sid)
        if (
            previous
            and previous["scores"] == body.criterionScores
            and previous["feedback"] == body.feedback
            and previous["status"] == status
        ):
            return {"id": previous["id"], "total": previous["total"]}
        ev = c.execute(
            """INSERT INTO evaluations(submission_id,reviewer_id,revision,scores,total,feedback,status)
                        VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (
                sid,
                user["id"],
                previous["revision"] + 1 if previous else 1,
                Jsonb(body.criterionScores),
                total,
                body.feedback,
                status,
            ),
        ).fetchone()

        # Dual-Evaluation Concordance & Review Signal analysis (advisory variance signal, not teacher bias judgment)
        ai_score = s.get("ai_score")
        score_deviation = None
        concordance_status = "validated"
        bias_flag_direction = "none"

        if ai_score is not None:
            score_deviation = round(abs(float(total) - float(ai_score)), 2)
            max_s = float(a.get("max_score", 100) or 100)
            threshold = max_s * 0.10  # 10% advisory review threshold

            if score_deviation <= threshold:
                concordance_status = "validated"
                bias_flag_direction = "none"
            else:
                concordance_status = "flagged_discrepancy"
                bias_flag_direction = "ai_divergent"

        c.execute(
            """UPDATE submissions
               SET teacher_score=%s, teacher_feedback=%s, score_deviation=%s,
                   concordance_status=%s, bias_flag_direction=%s
               WHERE id=%s""",
            (total, body.feedback, score_deviation, concordance_status, bias_flag_direction, sid),
        )
        c.execute(
            "UPDATE recommendations SET status='superseded' WHERE submission_id=%s AND status IN ('pending','approved')",
            (sid,),
        )
        if status == "graded":
            grouped = {}
            for r in rubric:
                if r.get("skillId"):
                    values = grouped.setdefault(r["skillId"], [0, 0])
                    values[0] += body.criterionScores[r["criterion"]]
                    values[1] += r["maxPts"]
            for skill, (points, maximum) in grouped.items():
                score = round(points / maximum * 100, 2)
                sk_id = skill
                try:
                    UUID(str(skill))
                except (ValueError, TypeError):
                    sk_row = c.execute("SELECT id FROM skills WHERE name=%s OR id::text=%s", (str(skill), str(skill))).fetchone()
                    sk_id = sk_row["id"] if sk_row else None
                if sk_id:
                    c.execute(
                        "INSERT INTO skill_observations(student_id,evaluation_id,skill_id,score) VALUES(%s,%s,%s,%s)",
                        (s["student_id"], ev["id"], sk_id, score),
                    )
                    if score < 75:
                        # A transparent pilot threshold; no LLM, keyword inference, or fabricated material.
                        mats = c.execute(
                            "SELECT id FROM materials WHERE class_id=%s AND skill_id=%s ORDER BY created_at DESC LIMIT 3",
                            (a["class_id"], sk_id),
                        ).fetchall()
                        for mat in mats:
                            c.execute(
                                "INSERT INTO recommendations(submission_id,evaluation_id,skill_id,material_id,reason) VALUES(%s,%s,%s,%s,%s)",
                                (
                                    sid,
                                    ev["id"],
                                    sk_id,
                                    mat["id"],
                                    f"Rubric evidence for this skill scored {score}%. Teacher review required.",
                                ),
                            )
        audit(
            c,
            user["id"],
            "evaluation.published" if status == "graded" else "submission.returned",
            ev["id"],
        )
        return {"id": ev["id"], "total": total}


@router.post("/materials", status_code=201)
def create_material(body: MaterialCreate, user=Depends(current_user)):
    check_url(body.url)
    if not body.url and not body.fileId:
        fail(422, "Provide a link or upload a file.")
    with transaction() as c:
        owned_file(c, user, body.fileId)
        ids = []
        skill = skill_id(c, body.targetSkill)
        for cid in set(body.sharedClassIds):
            class_access(c, user, cid, True)
            row = c.execute(
                """INSERT INTO materials(class_id,author_id,title,skill_id,format,topic,level,effort,url,file_id)
                            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                (
                    cid,
                    user["id"],
                    body.title,
                    skill,
                    body.format,
                    body.topic,
                    body.level,
                    body.estimatedEffort,
                    body.url,
                    body.fileId,
                ),
            ).fetchone()
            ids.append(row["id"])
            audit(c, user["id"], "material.created", row["id"])
        return {"ids": ids}


@router.post("/recommendations/{rid}/decision")
def decide(rid: UUID, body: RecommendationDecision, user=Depends(current_user)):
    with transaction() as c:
        r = c.execute(
            """SELECT r.*,s.assignment_id FROM recommendations r JOIN submissions s ON s.id=r.submission_id WHERE r.id=%s FOR UPDATE OF r""",
            (rid,),
        ).fetchone()
        if not r:
            fail(404, "Recommendation not found.")
        a = assignment_access(c, user, r["assignment_id"], True)
        if r["status"] == "superseded":
            fail(
                409,
                "This recommendation has been superseded by a newer submission or evaluation.",
            )
        material = body.materialId or r["material_id"]
        if not c.execute(
            "SELECT 1 FROM materials WHERE id=%s AND class_id=%s AND skill_id=%s",
            (material, a["class_id"], r["skill_id"]),
        ).fetchone():
            fail(422, "Choose material for the same class and skill.")
        c.execute(
            "UPDATE recommendations SET status=%s,material_id=%s,decided_by=%s,decided_at=now() WHERE id=%s",
            (body.status, material, user["id"], rid),
        )
        audit(c, user["id"], "recommendation." + body.status, rid)
    return {"ok": True}


@router.get("/skills")
def skills(user=Depends(current_user)):
    with transaction() as c:
        return c.execute("SELECT id,name FROM skills ORDER BY name").fetchall()


@router.post("/skills", status_code=201)
def add_skill(body: dict, user=Depends(current_user)):
    if user["role"] not in ("admin", "teacher"):
        fail(403, "Staff access required.")
    name = str(body.get("name", "")).strip()
    if not 1 <= len(name) <= 160:
        fail(422, "Skill name must be 1–160 characters.")
    with transaction() as c:
        return {"id": skill_id(c, name), "name": name}


@router.post("/files", status_code=201)
def upload(file: UploadFile, user=Depends(current_user)):
    name = Path((file.filename or "upload").replace("\\", "/")).name[:200]
    allowed = {
        ".pdf",
        ".txt",
        ".md",
        ".csv",
        ".png",
        ".jpg",
        ".jpeg",
        ".ipynb",
        ".py",
        ".js",
        ".ts",
        ".java",
        ".cpp",
        ".docx",
        ".pptx",
        ".xlsx",
    }
    if Path(name).suffix.lower() not in allowed:
        fail(422, "Unsupported file type.")
    content = file.file.read(MAX_FILE_BYTES + 1)
    if not content or len(content) > MAX_FILE_BYTES:
        fail(413, "File must be between 1 byte and 10 MB.")
    if name.lower().endswith(".pdf") and not content.startswith(b"%PDF-"):
        fail(422, "Invalid PDF file.")
    with transaction() as c:
        row = c.execute(
            "INSERT INTO files(owner_id,name,media_type,size,sha256,content) VALUES(%s,%s,%s,%s,%s,%s) RETURNING id",
            (
                user["id"],
                name,
                file.content_type or "application/octet-stream",
                len(content),
                sha256(content).hexdigest(),
                content,
            ),
        ).fetchone()
        audit(c, user["id"], "file.uploaded", row["id"])
        return {
            **row,
            "name": name,
            "size": len(content),
            "url": f"/api/files/{row['id']}",
        }


@router.get("/files/{fid}")
def download(fid: UUID, user=Depends(current_user)):
    with transaction() as c:
        f = c.execute("SELECT * FROM files WHERE id=%s", (fid,)).fetchone()
        if not f:
            fail(404, "File not found.")
        if f["owner_id"] != user["id"]:
            grants = c.execute(
                """SELECT class_id,'shared' kind,NULL::uuid student_id,status FROM assignments a JOIN assignment_files af ON af.assignment_id=a.id WHERE af.file_id=%s
                                UNION ALL SELECT class_id,'shared',NULL::uuid,'published' FROM materials WHERE file_id=%s
                                UNION ALL SELECT a.class_id,'submission',s.student_id,a.status FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.file_id=%s""",
                (fid, fid, fid),
            ).fetchall()
            allowed = False
            if user["role"] in ("admin", "teacher"):
                from .learner import student_access

                for e in c.execute(
                    "SELECT student_id FROM evidence WHERE file_id=%s", (fid,)
                ).fetchall():
                    try:
                        student_access(c, user, e["student_id"])
                        allowed = True
                    except HTTPException:
                        pass
            for grant in grants:
                try:
                    class_access(c, user, grant["class_id"])
                except HTTPException:
                    continue
                if user["role"] == "student" and (
                    grant["status"] == "draft"
                    or (
                        grant["kind"] == "submission"
                        and grant["student_id"] != user["id"]
                    )
                ):
                    continue
                allowed = True
                break
            if not allowed:
                fail(403, "File access denied.")
        return Response(
            bytes(f["content"]),
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": "attachment; filename*=UTF-8''"
                + quote(f["name"]),
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, no-store",
            },
        )


@router.post("/ai/plagiarism-check")
def run_plagiarism_check(body: dict, user=Depends(current_user)):
    """
    Lightweight, dynamic AI Plagiarism & Synthetic Generation analysis
    usable across Written, Oral transcripts, and Practice submissions.
    """
    text = body.get("text", "")
    ref = body.get("referenceText", "")
    return detect_ai_plagiarism(text, ref)
