"""Institution-scoped management, question review, reporting and publications."""

from difflib import SequenceMatcher
import json
from hashlib import sha256
from uuid import UUID
from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends
from pydantic import Field, model_validator
from psycopg.types.json import Jsonb
from .auth import current_user
from .db import transaction, audit, read_batch
from .models import Model
from .workflows import admin, class_access, skill_id, check_url, fail
from .learner import DIMS, student_access, portal_data, calculate_reading
from .abl import normalize_career_slug

router = APIRouter(prefix="/api/staff", tags=["Institution management"])


def staff(user):
    if user["role"] not in ("admin", "teacher") or not user["institution_id"]:
        fail(403, "Institution staff required.")


def summary(c, user):
    staff(user)
    students = c.execute(
        "SELECT id,name,email,career_goal,career_id,career_goal_profile,onboarding_completed_at FROM profiles WHERE institution_id=%s AND role='student' ORDER BY name",
        (user["institution_id"],),
    ).fetchall()
    ids = [p["id"] for p in students]
    readings = read_batch(c, [
        ("SELECT * FROM careers",None),
        ("SELECT student_id,status,signals FROM evidence WHERE student_id=ANY(%s)",(ids,)),
        ("SELECT t.student_id,t.assessment_id,t.status,t.snapshot,t.answers,a.feedback_released FROM attempts t JOIN assessments a ON a.id=t.assessment_id WHERE t.student_id=ANY(%s) ORDER BY t.started_at DESC",(ids,)),
        ("SELECT p.student_id,p.exercise_id,p.status,p.score,e.dimension FROM practice_submissions p JOIN practice_exercises e ON e.id=p.exercise_id WHERE p.student_id=ANY(%s) ORDER BY p.created_at DESC",(ids,)),
        ("SELECT o.student_id,o.score,k.name FROM skill_observations o JOIN skills k ON k.id=o.skill_id JOIN evaluations e ON e.id=o.evaluation_id JOIN submissions s ON s.id=e.submission_id WHERE o.student_id=ANY(%s) AND e.status='graded' AND NOT EXISTS(SELECT 1 FROM evaluations n WHERE n.submission_id=s.id AND n.revision>e.revision) AND NOT EXISTS(SELECT 1 FROM submissions n WHERE n.assignment_id=s.assignment_id AND n.student_id=s.student_id AND n.version>s.version)",(ids,)),
    ])
    for student in students:
        dimension_readings,fit=calculate_reading(student,readings[0],*[[r for r in group if r["student_id"]==student["id"]] for group in readings[1:]])
        student.update(dimensions=dimension_readings,fit=fit)
    batch = read_batch(c, [
        ("SELECT t.id,t.assessment_id,t.student_id,t.status,t.score,t.started_at,t.deadline,t.submitted_at,t.events,t.answers,jsonb_array_length(t.snapshot) question_count,(SELECT count(*) FROM jsonb_object_keys(t.answers)) answers_saved,a.title,a.mode,p.name student_name FROM attempts t JOIN assessments a ON a.id=t.assessment_id JOIN profiles p ON p.id=t.student_id WHERE t.student_id=ANY(%s) ORDER BY t.started_at DESC",(ids,)),
        ("SELECT s.*,e.title,e.rubric,p.name student_name FROM practice_submissions s JOIN practice_exercises e ON e.id=s.exercise_id JOIN profiles p ON p.id=s.student_id WHERE s.student_id=ANY(%s) ORDER BY s.created_at DESC",(ids,)),
        ("SELECT v.*,q.institution_id,q.sample_key,q.author_id FROM question_versions v JOIN questions q ON q.id=v.question_id WHERE (q.institution_id IS NULL OR q.institution_id=%s) AND NOT EXISTS(SELECT 1 FROM question_versions n WHERE n.question_id=v.question_id AND n.version>v.version) ORDER BY v.created_at DESC",(user["institution_id"],)),
        ("SELECT id,title,description,class_id,status,mode,feedback_released,duration_minutes,attempt_limit,sample_key,dimension,coalesce(questions_per_attempt,(SELECT count(*) FROM assessment_questions aq WHERE aq.assessment_id=assessments.id)) question_count FROM assessments WHERE (institution_id IS NULL OR institution_id=%s) AND (class_id IS NULL OR %s='admin' OR EXISTS(SELECT 1 FROM class_memberships m WHERE m.class_id=assessments.class_id AND m.user_id=%s)) ORDER BY created_at DESC",(user["institution_id"], user["role"], user["id"])),
        ("SELECT p.*, cl.name class_name, pr.name author_name, pr.email author_email FROM publications p LEFT JOIN classes cl ON cl.id=p.class_id LEFT JOIN profiles pr ON pr.id=p.author_id WHERE (p.institution_id IS NULL OR p.institution_id=%s) ORDER BY p.created_at DESC",(user["institution_id"],)),
        ("SELECT id,name,signup_enabled,details FROM institutions WHERE id=%s",(user["institution_id"],)),
        ("SELECT 1 FROM platform_admins WHERE email=%s",(user["email"],)),
        ("SELECT id,name,email,role,avatar,suspended_at FROM profiles WHERE institution_id=%s AND role IN ('admin','teacher') AND (%s='admin' OR id=%s) ORDER BY name",(user["institution_id"],user["role"],user["id"])),
    ])
    abl_attempts = c.execute(
        """SELECT t.id, t.student_id, t.career_name, t.status, t.total_score,
                  t.feedback_summary, t.teacher_evaluated, t.teacher_score, t.teacher_feedback,
                  t.created_at, t.completed_at, t.responses, t.readiness_impact,
                  t.current_index, coalesce(jsonb_array_length(t.scenario_ids), 3) as question_count,
                  p.name as student_name
           FROM abl_attempts t
           JOIN profiles p ON p.id=t.student_id
           WHERE t.student_id=ANY(%s)
           ORDER BY t.created_at DESC""",
        (ids,),
    ).fetchall()
    attempts = batch[0]
    practice = batch[1]
    questions = batch[2]
    assessments = batch[3]
    publications = batch[4]
    institution = (batch[5][0] if batch[5] else None)
    platform = bool(
        (batch[6][0] if batch[6] else None)
    )
    return {
        "staffMembers": batch[7],
        "students": students,
        "attempts": attempts,
        "ablAttempts": abl_attempts,
        "practiceSubmissions": practice,
        "questions": questions,
        "assessments": assessments,
        "publications": publications,
        "institution": institution,
        "isPlatformAdmin": platform,
        "dimensions": DIMS,
    }


@router.get("/portal")
def get_portal(user=Depends(current_user)):
    with transaction() as c:
        return summary(c, user)


@router.get("/students/{sid}")
def student(sid: UUID, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        return portal_data(c, student_access(c, user, sid))


@router.get("/report")
def report(user=Depends(current_user)):
    from fastapi.encoders import jsonable_encoder
    from fastapi.responses import JSONResponse

    with transaction() as c:
        data = summary(c, user)
        result = {
            k: data[k]
            for k in ("institution", "students", "attempts", "practiceSubmissions")
        }
        audit(c, user["id"], "institution.report_exported", user["institution_id"])
    return JSONResponse(
        jsonable_encoder(result),
        headers={
            "Content-Disposition": 'attachment; filename="celtm-institution-report.json"'
        },
    )


class Review(Model):
    score: float = Field(ge=0, le=100)
    feedback: str = Field(min_length=1, max_length=10000)
    returnForRevision: bool = False


class Extension(Model):
    minutes: int = Field(ge=1, le=60)
    reason: str = Field(min_length=10, max_length=1000)


@router.post("/attempts/{tid}/extend")
def extend_attempt(tid: UUID, body: Extension, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        t=c.execute("SELECT t.*,a.institution_id,a.class_id,a.closes_at FROM attempts t JOIN assessments a ON a.id=t.assessment_id WHERE t.id=%s FOR UPDATE OF t",(tid,)).fetchone()
        if not t or t["institution_id"]!=user["institution_id"]:
            fail(404,"Institution attempt not found.")
        student_access(c,user,t["student_id"])
        if t["class_id"]:
            class_access(c,user,t["class_id"],True)
        if t["status"]!='in_progress' or t["deadline"]<=datetime.now(timezone.utc):
            fail(409,"Only an active attempt can receive an extension.")
        event={"kind":"extension","minutes":body.minutes,"reason":body.reason,"at":datetime.now(timezone.utc).isoformat(),"actor":str(user["id"])}
        c.execute("UPDATE attempts SET deadline=LEAST(deadline+(%s * interval '1 minute'),%s),events=events||%s::jsonb WHERE id=%s",(body.minutes,t["closes_at"],Jsonb([event]),tid))
        audit(c,user["id"],"assessment.extended",tid)
    return {"ok":True}


class AttemptGradeBody(Model):
    score: float = Field(ge=0, le=100)
    feedback: str = Field(default="", max_length=5000)
    attemptType: str = Field(default="cbt", pattern="^(cbt|abl)$", alias="attempt_type")

    class Config:
        populate_by_name = True


@router.post("/attempts/{aid}/grade")
def grade_attempt(aid: UUID, body: AttemptGradeBody, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        if body.attemptType == "abl":
            att = c.execute("SELECT * FROM abl_attempts WHERE id=%s", (aid,)).fetchone()
            if not att:
                fail(404, "ABL Attempt not found.")
            student_access(c, user, att["student_id"])
            c.execute(
                """UPDATE abl_attempts 
                   SET total_score=%s, teacher_score=%s, teacher_feedback=%s, teacher_evaluated=TRUE, status='completed', completed_at=coalesce(completed_at, now()) 
                   WHERE id=%s""",
                (body.score, body.score, body.feedback, aid),
            )
            audit(c, user["id"], "abl.graded", aid)
        else:
            att = c.execute("SELECT t.*, a.institution_id, a.class_id FROM attempts t JOIN assessments a ON a.id=t.assessment_id WHERE t.id=%s", (aid,)).fetchone()
            if not att or att["institution_id"] != user["institution_id"]:
                fail(404, "Assessment attempt not found.")
            student_access(c, user, att["student_id"])
            event = {
                "kind": "teacher_grade",
                "score": body.score,
                "feedback": body.feedback,
                "at": datetime.now(timezone.utc).isoformat(),
                "actor": str(user["id"]),
            }
            c.execute(
                "UPDATE attempts SET score=%s, status='completed', events=events||%s::jsonb WHERE id=%s",
                (body.score, Jsonb([event]), aid),
            )
            audit(c, user["id"], "attempt.graded", aid)
    return {"ok": True, "score": body.score}


def review_practice_submission_in_tx(c, sid: UUID, score: float, feedback: str, return_for_revision: bool, user):
    staff(user)
    s = c.execute(
        "SELECT * FROM practice_submissions WHERE id=%s FOR UPDATE", (sid,)
    ).fetchone()
    if not s:
        fail(404, "Submission not found.")
    student_access(c, user, s["student_id"])
    newest = c.execute(
        "SELECT id FROM practice_submissions WHERE exercise_id=%s AND student_id=%s ORDER BY created_at DESC LIMIT 1",
        (s["exercise_id"], s["student_id"]),
    ).fetchone()
    if newest and newest["id"] != sid:
        fail(409, "Review the latest submission.")
    clean_fb = (feedback or "Reviewed").strip()
    if len(clean_fb) < 5:
        clean_fb += " (Faculty review verified)"
    c.execute(
        "UPDATE practice_submissions SET score=%s,feedback=%s,status=%s,reviewer_id=%s,reviewed_at=now() WHERE id=%s",
        (
            score,
            clean_fb,
            "revision_requested" if return_for_revision else "reviewed",
            user["id"],
            sid,
        ),
    )
    if not return_for_revision:
        c.execute("""
            INSERT INTO roadmap_progress (student_id, exercise_id, status)
            VALUES (%s, %s, 'done')
            ON CONFLICT (student_id, exercise_id) DO UPDATE SET status = 'done'
        """, (s["student_id"], s["exercise_id"]))
    audit(c, user["id"], "practice.reviewed", sid)
    return {"ok": True, "id": sid, "total": score}


@router.post("/practice/{sid}/review")
def review(sid: UUID, body: Review, user=Depends(current_user)):
    with transaction() as c:
        return review_practice_submission_in_tx(c, sid, body.score, body.feedback, body.returnForRevision, user)



class QuestionCreate(Model):
    stem: str = Field(min_length=30, max_length=5000)
    dimension: str
    options: list[str] = Field(min_length=3, max_length=6)
    correct: int = Field(ge=0, le=5)
    explanation: str = Field(min_length=20, max_length=5000)
    provenance: str = Field(min_length=5, max_length=1000)
    difficulty: str = Field(pattern="^(Easy|Medium|Hard)$")

    @model_validator(mode="after")
    def valid(self):
        if self.dimension not in DIMS:
            raise ValueError("Unknown dimension.")
        if (
            self.correct >= len(self.options)
            or any(not o.strip() or len(o) > 2000 for o in self.options)
            or len(set(o.strip().lower() for o in self.options)) != len(self.options)
        ):
            raise ValueError(
                "Provide distinct non-empty options and a valid answer index."
            )
        return self


def save_question(c, user, body, qid=None):
    c.execute(
        "SELECT pg_advisory_xact_lock(hashtextextended(%s,0))",
        ("question-bank:" + str(user["institution_id"]),),
    )
    normalized = " ".join(body.stem.lower().split())
    fingerprint = sha256(normalized.encode()).hexdigest()
    existing = c.execute(
        "SELECT v.stem,v.fingerprint FROM question_versions v JOIN questions q ON q.id=v.question_id WHERE (q.institution_id IS NULL OR q.institution_id=%s) AND (%s::uuid IS NULL OR q.id<>%s)",
        (user["institution_id"], qid, qid),
    ).fetchall()
    if any(r["fingerprint"] == fingerprint for r in existing):
        fail(409, "An identical question already exists.")
    similar = any(
        SequenceMatcher(None, normalized, " ".join(r["stem"].lower().split())).ratio()
        >= 0.85
        for r in existing
    )
    if qid:
        q = c.execute(
            "SELECT * FROM questions WHERE id=%s AND institution_id=%s FOR UPDATE",
            (qid, user["institution_id"]),
        ).fetchone()
        if not q:
            fail(404, "Question not found or is a shared sample.")
        version = c.execute(
            "SELECT coalesce(max(version),0)+1 n FROM question_versions WHERE question_id=%s",
            (qid,),
        ).fetchone()["n"]
    else:
        qid = c.execute(
            "INSERT INTO questions(institution_id,author_id) VALUES(%s,%s) RETURNING id",
            (user["institution_id"], user["id"]),
        ).fetchone()["id"]
        version = 1
    skill = skill_id(c, DIMS[body.dimension])
    row = c.execute(
        "INSERT INTO question_versions(question_id,version,skill_id,stem,fingerprint,difficulty,question_type,rubric,answer_key,explanation,provenance,status,options,dimension,created_by) VALUES(%s,%s,%s,%s,%s,%s,'multiple-choice','{}',%s,%s,%s,%s,%s,%s,%s) RETURNING id",
        (
            qid,
            version,
            skill,
            body.stem,
            fingerprint,
            body.difficulty,
            Jsonb({"index": body.correct}),
            body.explanation,
            body.provenance,
            "needs-review" if similar else "draft",
            Jsonb(body.options),
            body.dimension,
            user["id"],
        ),
    ).fetchone()
    audit(c, user["id"], "question.version_created", row["id"])
    return {**row, "similarityFlag": similar, "version": version}


@router.post("/questions", status_code=201)
def create_question(body: QuestionCreate, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        return save_question(c, user, body)


@router.post("/questions/{qid}/versions", status_code=201)
def revise_question(qid: UUID, body: QuestionCreate, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        return save_question(c, user, body, qid)


class QuestionStatus(Model):
    status: str = Field(pattern="^(needs-review|approved|retired)$")


@router.post("/question-versions/{vid}/status")
def question_status(vid: UUID, body: QuestionStatus, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        q = c.execute(
            "SELECT v.*,q.author_id FROM question_versions v JOIN questions q ON q.id=v.question_id WHERE v.id=%s AND q.institution_id=%s FOR UPDATE OF v",
            (vid, user["institution_id"]),
        ).fetchone()
        if not q:
            fail(404, "Question not found or is a shared sample.")
        if (
            body.status == "approved"
            and (q["created_by"] or q["author_id"]) == user["id"]
            and user["role"] != "admin"
        ):
            fail(403, "A different teacher or administrator must review this question.")
        c.execute(
            "UPDATE question_versions SET status=%s,reviewer_id=%s WHERE id=%s",
            (body.status, user["id"], vid),
        )
        audit(c, user["id"], "question." + body.status, vid)
    return {"ok": True}


class CustomQuestionInput(Model):
    stem: str = Field(min_length=3, max_length=2500)
    questionType: str = Field(default="multiple-choice", min_length=1, max_length=100)
    options: list[str] = Field(default_factory=list)
    correctAnswer: Any = 0
    explanation: str = Field(default="", max_length=2500)
    difficulty: str = Field(default="Balanced")
    dimension: str = Field(default="sys", min_length=1, max_length=100)
    oralWrittenReady: bool = Field(default=True)
    readTimeSeconds: int = Field(default=45, ge=10, le=600)
    verbalTimeSeconds: int = Field(default=90, ge=20, le=1200)
    targetCareer: str = Field(default="Global", max_length=200)


class StaffSqlExecute(Model):
    sqlText: str = Field(min_length=5, max_length=50000)


@router.post("/questions/feed", status_code=201)
def feed_staff_question(body: CustomQuestionInput, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        cq_dim = body.dimension.strip() if body.dimension and body.dimension.strip() else "sys"
        normalized = " ".join(body.stem.lower().split())
        fingerprint = sha256(normalized.encode()).hexdigest()
        skill_name = DIMS.get(cq_dim.lower(), cq_dim)
        skill = skill_id(c, skill_name)

        new_qid = c.execute(
            """INSERT INTO questions(institution_id, author_id, sample_key)
               VALUES(%s, %s, %s)
               ON CONFLICT (sample_key) DO UPDATE SET institution_id=EXCLUDED.institution_id
               RETURNING id""",
            (user["institution_id"], user["id"], "inst_" + fingerprint[:16]),
        ).fetchone()["id"]

        norm_type = body.questionType.lower()
        is_mcq = "choice" in norm_type or "mcq" in norm_type or "true" in norm_type or (body.options and len(body.options) >= 2)
        if is_mcq:
            opts = body.options if body.options and len(body.options) >= 2 else ["Option A", "Option B", "Option C", "Option D"]
            ans_idx = int(body.correctAnswer) if str(body.correctAnswer).isdigit() else 0
            answer_key = Jsonb({"index": ans_idx})
            options_json = Jsonb(opts)
        elif "short" in norm_type or "fill" in norm_type or "det" in norm_type or "numeric" in norm_type:
            det_ans = str(body.correctAnswer).strip()
            answer_key = Jsonb({"deterministicAnswer": det_ans})
            options_json = Jsonb([])
        else:
            model_ans = str(body.correctAnswer).strip()
            answer_key = Jsonb({"modelAnswer": model_ans})
            options_json = Jsonb([])

        diff = body.difficulty if body.difficulty in ("Easy", "Medium", "Hard") else "Medium"
        expl = body.explanation.strip() or f"Academic rationale verified by faculty for {cq_dim}."

        v_row = c.execute(
            """INSERT INTO question_versions(
                question_id, version, skill_id, stem, fingerprint, difficulty,
                question_type, rubric, answer_key, explanation, provenance,
                status, options, dimension, created_by, reviewer_id
            ) VALUES(%s, 1, %s, %s, %s, %s, %s, '{}', %s, %s, 'Faculty Sovereign Ingestion', 'approved', %s, %s, %s, %s)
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
                new_qid,
                skill,
                body.stem.strip(),
                fingerprint,
                diff,
                body.questionType.strip(),
                answer_key,
                expl,
                options_json,
                cq_dim,
                user["id"],
                user["id"],
            ),
        ).fetchone()
        vid = v_row["id"]

        scenario_id = None
        if not is_mcq and body.oralWrittenReady:
            target_slug = "global" if "global" in body.targetCareer.lower() or "all" in body.targetCareer.lower() else normalize_career_slug(body.targetCareer)
            first_line = body.stem.strip().split("\n")[0][:80]
            title = first_line + ("..." if len(body.stem.strip()) > 80 else "")
            answer_str = str(body.correctAnswer).strip()
            rubric = [
                {"criterion": f"Demonstrated invariant understanding of {cq_dim}", "weight": 40},
                {"criterion": "Technical trade-off justification & error handling", "weight": 30},
                {"criterion": "Architecture feasibility & system constraints", "weight": 30},
            ]
            invariants = [s.strip() for s in answer_str.split("|") if s.strip()] if "short" in norm_type else [answer_str[:120]]
            read_sec = body.readTimeSeconds or 45
            verbal_sec = body.verbalTimeSeconds or 90

            existing_sc = c.execute("SELECT id FROM abl_scenarios WHERE scenario_context=%s", (body.stem.strip(),)).fetchone()
            if existing_sc:
                scenario_id = existing_sc["id"]
                c.execute(
                    """UPDATE abl_scenarios
                       SET career_id=%s, career_name=%s, difficulty=%s, dimension=%s, scenario_title=%s,
                           read_time_seconds=%s, verbal_time_seconds=%s, rubric_criteria=%s, expected_invariants=%s, sample_solution_outline=%s
                       WHERE id=%s""",
                    (target_slug, body.targetCareer.strip(), diff.lower(), cq_dim, title, read_sec, verbal_sec, Jsonb(rubric), Jsonb(invariants), answer_str, scenario_id)
                )
            else:
                sc_row = c.execute(
                    """INSERT INTO abl_scenarios(
                        career_id, career_name, difficulty, dimension, scenario_title,
                        scenario_context, read_time_seconds, verbal_time_seconds,
                        rubric_criteria, expected_invariants, sample_solution_outline
                    ) VALUES(%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id""",
                    (target_slug, body.targetCareer.strip(), diff.lower(), cq_dim, title, body.stem.strip(), read_sec, verbal_sec, Jsonb(rubric), Jsonb(invariants), answer_str)
                ).fetchone()
                scenario_id = sc_row["id"]

        audit(c, user["id"], "question.feed", str(vid), {
            "is_mcq": is_mcq,
            "is_abl_ready": bool(scenario_id),
            "dimension": cq_dim
        })
        return {
            "ok": True,
            "questionId": str(new_qid),
            "versionId": str(vid),
            "scenarioId": str(scenario_id) if scenario_id else None,
            "isMcq": is_mcq,
            "isAblReady": bool(scenario_id),
        }


@router.post("/questions/sql")
def execute_staff_sql(body: StaffSqlExecute, user=Depends(current_user)):
    staff(user)
    cleaned = body.sqlText.strip()
    disallowed = ["drop database", "alter user", "drop role", "truncate auth.", "drop table", "truncate"]
    lower = cleaned.lower()
    for d in disallowed:
        if d in lower:
            fail(400, f"Disallowed statement pattern detected: {d}")

    # Strip standalone BEGIN / COMMIT wrappers so transaction() manages atomicity safely
    statements = []
    for raw_stmt in cleaned.split(";"):
        s = raw_stmt.strip()
        if not s:
            continue
        s_lower = s.lower()
        if s_lower in ("begin", "begin transaction", "commit", "commit transaction", "end"):
            continue
        statements.append(s)

    exec_sql = ";\n".join(statements)
    if not exec_sql.strip():
        return {"ok": True, "message": "No actionable SQL statements found.", "rowCount": 0}

    with transaction() as c:
        cur = c.execute(exec_sql)
        row_count = cur.rowcount if cur and hasattr(cur, "rowcount") else -1
        audit(c, user["id"], "staff.sql_executed", "batch", {"actor": user["email"], "length": len(cleaned)})
        return {"ok": True, "message": "PostgreSQL batch script executed successfully.", "rowCount": row_count}


class AssessmentCreate(Model):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=5000)
    classId: UUID
    dimension: str = Field(default="sys", min_length=1, max_length=100)
    questionIds: list[UUID] = Field(default_factory=list, max_length=500)
    customQuestions: list[CustomQuestionInput] = Field(default_factory=list)
    durationMinutes: int = Field(ge=1, le=180, default=20)
    attemptLimit: int = Field(ge=1, le=20, default=1)
    mode: str = Field(default="browser", pattern="^(browser|seb)$")
    sebKey: str | None = Field(default=None, pattern="^[a-fA-F0-9]{64}$")
    feedbackReleased: bool = False
    questionsPerAttempt: int | None = Field(default=None, ge=1, le=50)
    difficulty: str = Field(default="Balanced", pattern="^(Balanced|Advanced|Foundational)$")
    opensAt: datetime | None = None
    closesAt: datetime | None = None

    @model_validator(mode="after")
    def window_valid(self):
        for value in (self.opensAt, self.closesAt):
            if value and value.tzinfo is None:
                raise ValueError("Use timezone-aware assessment windows.")
        if self.opensAt and self.closesAt and self.closesAt <= self.opensAt:
            raise ValueError("Closing time must follow opening time.")
        total_pool = len(set(self.questionIds)) + len(self.customQuestions)
        if total_pool == 0:
            raise ValueError("Select pool questions or add custom questions.")
        if self.questionsPerAttempt and self.questionsPerAttempt > total_pool:
            self.questionsPerAttempt = total_pool
        return self


@router.post("/assessments", status_code=201)
def create_assessment(body: AssessmentCreate, user=Depends(current_user)):
    staff(user)
    if not body.dimension or not body.dimension.strip():
        fail(422, "Subject / Capability Dimension is required.")
    if body.mode == "seb" and not body.sebKey:
        fail(422, "Provide the Browser Exam Key from your SEB configuration.")
    with transaction() as c:
        class_access(c, user, body.classId, True)
        for qid in set(body.questionIds):
            if not c.execute(
                "SELECT 1 FROM question_versions v JOIN questions q ON q.id=v.question_id WHERE v.id=%s AND v.status='approved' AND (q.institution_id IS NULL OR q.institution_id=%s)",
                (qid, user["institution_id"]),
            ).fetchone():
                fail(422, "Select approved questions accessible to your institution.")

        # Insert teacher-authored custom questions into DB and approve them
        custom_version_ids = []
        for cq in body.customQuestions:
            cq_dim = cq.dimension.strip() if cq.dimension and cq.dimension.strip() else body.dimension.strip()
            normalized = " ".join(cq.stem.lower().split())
            fingerprint = sha256(normalized.encode()).hexdigest()
            # Dynamically map preset dimension to readable name or register custom subject in celtm.skills
            skill_name = DIMS.get(cq_dim.lower(), cq_dim)
            skill = skill_id(c, skill_name)

            new_qid = c.execute(
                """INSERT INTO questions(institution_id, author_id, sample_key)
                   VALUES(%s, %s, %s)
                   ON CONFLICT (sample_key) DO UPDATE SET institution_id=EXCLUDED.institution_id
                   RETURNING id""",
                (user["institution_id"], user["id"], "inst_" + fingerprint[:16]),
            ).fetchone()["id"]

            norm_type = cq.questionType.lower()
            is_mcq = "choice" in norm_type or "mcq" in norm_type or "true" in norm_type or (cq.options and len(cq.options) >= 2)
            if is_mcq:
                opts = cq.options if cq.options and len(cq.options) >= 2 else ["Option A", "Option B", "Option C", "Option D"]
                ans_idx = int(cq.correctAnswer) if str(cq.correctAnswer).isdigit() else 0
                answer_key = Jsonb({"index": ans_idx})
                options_json = Jsonb(opts)
            elif "short" in norm_type or "fill" in norm_type or "det" in norm_type or "numeric" in norm_type:
                det_ans = str(cq.correctAnswer).strip()
                answer_key = Jsonb({"deterministicAnswer": det_ans})
                options_json = Jsonb([])
            else:
                model_ans = str(cq.correctAnswer).strip()
                answer_key = Jsonb({"modelAnswer": model_ans})
                options_json = Jsonb([])

            diff = cq.difficulty if cq.difficulty in ("Easy", "Medium", "Hard") else "Medium"
            expl = cq.explanation.strip() or f"Academic rationale verified by faculty for {cq_dim}."

            v_row = c.execute(
                """INSERT INTO question_versions(
                    question_id, version, skill_id, stem, fingerprint, difficulty,
                    question_type, rubric, answer_key, explanation, provenance,
                    status, options, dimension, created_by, reviewer_id
                ) VALUES(%s, 1, %s, %s, %s, %s, %s, '{}', %s, %s, 'Faculty Assessment Creation', 'approved', %s, %s, %s, %s)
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
                    new_qid,
                    skill,
                    cq.stem.strip(),
                    fingerprint,
                    diff,
                    cq.questionType.strip(),
                    answer_key,
                    expl,
                    options_json,
                    cq_dim,
                    user["id"],
                    user["id"],
                ),
            ).fetchone()
            custom_version_ids.append(v_row["id"])

            # Ingest non-MCQ questions into Oral Defense & CELTM Write Scenarios
            if not is_mcq and getattr(cq, "oralWrittenReady", True):
                cls_row = c.execute("SELECT name FROM classes WHERE id=%s", (body.classId,)).fetchone()
                class_name = cls_row["name"] if cls_row else cq_dim
                target_slug = normalize_career_slug(class_name)
                first_line = cq.stem.strip().split("\n")[0][:80]
                title = first_line + ("..." if len(cq.stem.strip()) > 80 else "")
                answer_str = str(cq.correctAnswer).strip()
                rubric = [
                    {"criterion": f"Demonstrated invariant understanding of {cq_dim}", "weight": 40},
                    {"criterion": "Technical trade-off justification & error handling", "weight": 30},
                    {"criterion": "Architecture feasibility & system constraints", "weight": 30},
                ]
                invariants = [s.strip() for s in answer_str.split("|") if s.strip()] if "short" in norm_type else [answer_str[:120]]
                read_sec = getattr(cq, "readTimeSeconds", 45) or 45
                verbal_sec = getattr(cq, "verbalTimeSeconds", 90) or 90

                existing_sc = c.execute("SELECT id FROM abl_scenarios WHERE scenario_context=%s", (cq.stem.strip(),)).fetchone()
                if existing_sc:
                    c.execute(
                        """UPDATE abl_scenarios
                           SET career_id=%s, career_name=%s, difficulty=%s, dimension=%s, scenario_title=%s,
                               read_time_seconds=%s, verbal_time_seconds=%s, rubric_criteria=%s, expected_invariants=%s, sample_solution_outline=%s
                           WHERE id=%s""",
                        (target_slug, class_name, diff.lower(), cq_dim, title, read_sec, verbal_sec, Jsonb(rubric), Jsonb(invariants), answer_str, existing_sc["id"])
                    )
                else:
                    c.execute(
                        """INSERT INTO abl_scenarios(
                            career_id, career_name, difficulty, dimension, scenario_title,
                            scenario_context, read_time_seconds, verbal_time_seconds,
                            rubric_criteria, expected_invariants, sample_solution_outline
                        ) VALUES(%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                        (target_slug, class_name, diff.lower(), cq_dim, title, cq.stem.strip(), read_sec, verbal_sec, Jsonb(rubric), Jsonb(invariants), answer_str)
                    )
            custom_version_ids.append(v_row["id"])
            audit(c, user["id"], "question.version_created", v_row["id"])

        a = c.execute(
            "INSERT INTO assessments(institution_id,class_id,author_id,title,description,dimension,duration_minutes,attempt_limit,status,mode,seb_key,feedback_released) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,'published',%s,%s,%s) RETURNING id",
            (
                user["institution_id"],
                body.classId,
                user["id"],
                body.title,
                body.description,
                body.dimension.strip(),
                body.durationMinutes,
                body.attemptLimit,
                body.mode,
                body.sebKey.lower() if body.sebKey else None,
                body.feedbackReleased,
            ),
        ).fetchone()

        all_qids = list(set(body.questionIds) | set(custom_version_ids))
        q_per_attempt = body.questionsPerAttempt or len(all_qids)
        c.execute(
            "UPDATE assessments SET opens_at=%s,closes_at=%s,questions_per_attempt=%s,difficulty=%s WHERE id=%s",
            (body.opensAt, body.closesAt, q_per_attempt, body.difficulty, a["id"]),
        )
        for qid in all_qids:
            c.execute("INSERT INTO assessment_questions VALUES(%s,%s)", (a["id"], qid))
        audit(c, user["id"], "assessment.published", a["id"])
        return a


@router.post("/assessments/{aid}/release")
def release(aid: UUID, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        a = c.execute(
            "SELECT * FROM assessments WHERE id=%s AND institution_id=%s",
            (aid, user["institution_id"]),
        ).fetchone()
        if not a:
            fail(404, "Assessment not found.")
        if a["class_id"]:
            class_access(c, user, a["class_id"], True)
        c.execute("UPDATE assessments SET feedback_released=true WHERE id=%s", (aid,))
        audit(c, user["id"], "assessment.feedback_released", aid)
    return {"ok": True}


class AblScheduleCreate(Model):
    title: str = Field(min_length=3, max_length=200)
    instructions: str = Field(default="Complete the progressive defense scenarios under Safe Exam Browser proctoring.", max_length=5000)
    classId: UUID
    careerName: str = Field(default="AI Application Engineer", min_length=2, max_length=150)
    durationMinutes: int = Field(ge=5, le=180, default=30)
    mode: str = Field(default="seb", pattern="^(seb|browser)$")
    submissionMode: str = Field(default="verbal", pattern="^(verbal|written)$")
    sebKey: str | None = None
    opensAt: datetime | None = None
    closesAt: datetime | None = None

    @model_validator(mode='after')
    def window_valid(self):
        for value in (self.opensAt, self.closesAt):
            if value and value.tzinfo is None:
                raise ValueError('Use timezone-aware assessment windows.')
        if self.opensAt and self.closesAt and self.closesAt <= self.opensAt:
            raise ValueError('Closing time must follow opening time.')
        return self


@router.post("/abl/schedule", status_code=201)
def schedule_abl_assessment(body: AblScheduleCreate, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        class_access(c, user, body.classId, True)
        from .abl import get_or_create_scenarios_for_career
        scenarios = get_or_create_scenarios_for_career(c, body.careerName)

        # Prefix title and encode mode in description
        prefix = "[CELTM Write]" if body.submissionMode == "written" else "[Oral Defense]"
        full_title = body.title if prefix in body.title else f"{prefix} {body.title}"
        desc = f"Mode: {body.submissionMode}. {body.instructions}"

        # Create scheduled assessment entry
        a = c.execute(
            """INSERT INTO assessments(institution_id, class_id, author_id, title, description,
                                      dimension, duration_minutes, attempt_limit, status, mode,
                                      seb_key, feedback_released, opens_at, closes_at, questions_per_attempt)
               VALUES(%s, %s, %s, %s, %s, 'sys', %s, 1, 'published', %s, %s, false, %s, %s, 3)
               RETURNING *""",
            (
                user["institution_id"],
                body.classId,
                user["id"],
                full_title,
                desc,
                body.durationMinutes,
                body.mode,
                body.sebKey.lower() if body.sebKey else None,
                body.opensAt,
                body.closesAt,
            ),
        ).fetchone()

        audit(c, user["id"], "abl.scheduled", a["id"])
        return {
            "ok": True,
            "assessment": a,
            "scenarioCount": len(scenarios),
            "careerName": body.careerName,
            "submissionMode": body.submissionMode,
        }


class PublicationCreate(Model):
    requirements: dict[str, float] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_requirements(self):
        if any(k not in DIMS or not 0<v<=100 for k,v in self.requirements.items()):
            raise ValueError("Requirements must use capability IDs and thresholds above 0 up to 100.")
        return self

    kind: str = Field(pattern="^(opportunity|briefing)$")
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=10, max_length=10000)
    url: str | None = Field(default=None, max_length=2048)
    classId: UUID | None = None
    dimension: str | None = None


@router.post("/publications", status_code=201)
def publication(body: PublicationCreate, user=Depends(current_user)):
    staff(user)
    check_url(body.url)
    with transaction() as c:
        if body.classId:
            class_access(c, user, body.classId, True)
        row = c.execute(
            """INSERT INTO publications(institution_id,author_id,kind,title,body,url,requirements,class_id,dimension)
               VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (
                user["institution_id"],
                user["id"],
                body.kind,
                body.title.strip(),
                body.body.strip(),
                body.url.strip() if body.url else None,
                Jsonb(body.requirements),
                body.classId,
                body.dimension,
            ),
        ).fetchone()
        audit(c, user["id"], "publication.created", row["id"])
        return row


@router.delete("/publications/{pid}", status_code=200)
def delete_staff_publication(pid: UUID, user=Depends(current_user)):
    staff(user)
    with transaction() as c:
        deleted = c.execute(
            "DELETE FROM publications WHERE id=%s AND institution_id=%s RETURNING id",
            (pid, user["institution_id"]),
        ).fetchone()
        if not deleted:
            raise HTTPException(404, "Publication not found or not in your institution.")
        audit(c, user["id"], "publication.deleted", str(pid))
        return {"ok": True, "id": str(pid)}


class InstitutionUpdate(Model):
    details: dict | None = None
    name: str = Field(min_length=2, max_length=160)
    signupEnabled: bool = True


@router.patch("/institution")
def institution(body: InstitutionUpdate, user=Depends(current_user)):
    admin(user)
    if body.details is not None and len(json.dumps(body.details).encode())>32768:
        fail(422,"Institution preferences are too large.")
    with transaction() as c:
        c.execute(
            "UPDATE institutions SET name=%s,signup_enabled=%s WHERE id=%s",
            (body.name, body.signupEnabled, user["institution_id"]),
        )
        audit(c, user["id"], "institution.updated", user["institution_id"])
        if body.details is not None:
            c.execute("UPDATE institutions SET details=%s WHERE id=%s",(Jsonb(body.details),user["institution_id"]))
    return {"ok": True}


@router.post("/institutions", status_code=201)
def institution_create(body: InstitutionUpdate, user=Depends(current_user)):
    with transaction() as c:
        if not c.execute(
            "SELECT 1 FROM platform_admins WHERE email=%s", (user["email"],)
        ).fetchone():
            fail(403, "Platform super administrator required.")
        row = c.execute(
            "INSERT INTO institutions(name,signup_enabled) VALUES(%s,%s) RETURNING id",
            (body.name, body.signupEnabled),
        ).fetchone()
        audit(c, user["id"], "institution.created", row["id"])
        return row


class AccessState(Model):
    suspended: bool


@router.patch("/members/{member_id}/access")
def member_access(member_id: UUID, body: AccessState, user=Depends(current_user)):
    admin(user)
    with transaction() as c:
        member=c.execute("SELECT * FROM profiles WHERE id=%s AND institution_id=%s FOR UPDATE",(member_id,user['institution_id'])).fetchone()
        if not member: fail(404,"Institution member not found.")
        if member['role']=='admin' or member_id==user['id']: fail(403,"Institution administrators must be managed by the platform owner.")
        c.execute("UPDATE profiles SET suspended_at=CASE WHEN %s THEN now() ELSE NULL END WHERE id=%s",(body.suspended,member_id))
        audit(c,user['id'],'member.suspended' if body.suspended else 'member.restored',member_id)
    return {"ok":True}
