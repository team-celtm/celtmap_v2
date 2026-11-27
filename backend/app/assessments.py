"""Server-owned questions, attempt snapshots, deadlines, autosave and grading."""

from datetime import datetime, timezone, timedelta
from hashlib import sha256
from hmac import compare_digest
from random import SystemRandom
from uuid import UUID
from typing import Any
from fastapi import APIRouter, Depends, Request
from pydantic import Field
from psycopg.types.json import Jsonb
from .auth import current_user
from .db import transaction, audit, read_batch
from .models import Model
from .learner import ready
from .workflows import fail, class_access
from .config import PUBLIC_APP_URL

router = APIRouter(prefix="/api", tags=["Assessments"])
rng = SystemRandom()


def assessment_access(c, user, aid):
    a = c.execute("SELECT * FROM assessments WHERE id=%s", (aid,)).fetchone()
    if (
        not a
        or a["status"] != "published"
        or (a["institution_id"] and a["institution_id"] != user["institution_id"])
    ):
        fail(404, "Assessment not found.")
    if a["class_id"]:
        class_access(c, user, a["class_id"])
    now=datetime.now(timezone.utc)
    if a.get('opens_at') and now<a['opens_at']: fail(403,'This assessment is not open yet.')
    if a.get('closes_at') and now>=a['closes_at']: fail(403,'This assessment window has closed.')
    return a


def seb_check(request: Request, a: dict):
    if a.get("mode") != "seb":
        return

    # 1. If Browser Exam Key (BEK) is configured, enforce cryptographic request hash
    if a.get("seb_key"):
        url = PUBLIC_APP_URL + request.url.path
        if request.url.query:
            url += "?" + request.url.query
        expected = sha256((url + a["seb_key"]).encode()).hexdigest()
        supplied = request.headers.get("X-SafeExamBrowser-RequestHash", "")
        if not supplied or not compare_digest(expected, supplied):
            fail(403, "Safe Exam Browser key mismatch or missing request hash. Re-launch via the approved configuration.")
        return

    # 2. If general SEB mode is required, enforce genuine SEB cryptographic header presence
    has_hash = bool(
        request.headers.get("x-safeexambrowser-requesthash")
        or request.headers.get("x-safeexambrowser-configkeyhash")
    )
    if not has_hash:
        fail(403, "Safe Exam Browser required. This assessment must be completed within an active Safe Exam Browser instance.")


def finalize(c, t, status="submitted"):
    if t["status"] != "in_progress":
        return t
    answers = t["answers"]
    snapshot = t["snapshot"]
    total = len(snapshot)
    if total == 0:
        score = 0.0
    else:
        correct_count = 0.0
        for q in snapshot:
            qtype = str(q.get("type") or "multiple-choice").lower()
            user_ans = answers.get(q["id"])
            has_options = bool(q.get("options") and len(q["options"]) > 0)
            if has_options or "choice" in qtype or "mcq" in qtype or "true" in qtype:
                if user_ans is not None and str(user_ans).strip() != "" and int(user_ans) == q.get("correct"):
                    correct_count += 1.0
            elif "short" in qtype or "det" in qtype or "fill" in qtype or "numeric" in qtype:
                expected = str(q.get("correct", "")).strip().lower()
                user_str = str(user_ans or "").strip().lower()
                aliases = [a.strip() for a in expected.split("|") if a.strip()]
                if user_str and (user_str == expected or user_str in aliases):
                    correct_count += 1.0
            else:  # long-answer, essay, rubric, code snippet
                expected = str(q.get("correct", "")).strip().lower()
                user_str = str(user_ans or "").strip().lower()
                if user_str and len(user_str) >= 20:
                    if expected:
                        # Extract significant keywords (>= 4 characters) from model answer
                        cleaned_words = "".join(ch if ch.isalnum() else " " for ch in expected).split()
                        keywords = [w for w in set(cleaned_words) if len(w) >= 4]
                        if keywords:
                            user_clean = "".join(ch if ch.isalnum() else " " for ch in user_str)
                            user_tokens = set(user_clean.split())
                            matches = sum(1 for kw in keywords if kw in user_tokens)
                            ratio = matches / len(keywords)
                            if ratio >= 0.5:
                                correct_count += 1.0
                            elif ratio >= 0.25:
                                correct_count += 0.5
                            else:
                                correct_count += 0.25
                        else:
                            correct_count += 0.5
                    else:
                        # No model answer provided in question snapshot; award provisional baseline credit
                        correct_count += 0.5
        score = round((correct_count / total) * 100, 2)
    return c.execute(
        "UPDATE attempts SET status=%s,score=%s,submitted_at=now() WHERE id=%s RETURNING *",
        (status, score, t["id"]),
    ).fetchone()


def public_attempt(t, a):
    done = t["status"] != "in_progress"
    released = done and a["feedback_released"]
    questions = []
    for q in t["snapshot"]:
        item = {k: q[k] for k in ("id", "stem", "options", "dimension") if k in q}
        item["type"] = q.get("type", "multiple-choice")
        if released:
            item.update(correct=q.get("correct"), explanation=q.get("explanation"))
        questions.append(item)
    return {
        "id": t["id"],
        "assessmentId": a["id"],
        "title": a["title"],
        "status": t["status"],
        "deadline": t["deadline"],
        "startedAt": t["started_at"],
        "submittedAt": t["submitted_at"],
        "answers": t["answers"],
        "questions": questions,
        "score": t["score"] if released else None,
        "feedbackReleased": released,
        "mode": a["mode"],
        "sample": bool(a["sample_key"]),
    }


@router.post("/assessments/{aid}/start")
def start(aid: UUID, request: Request, user=Depends(current_user)):
    if user["role"] != "student":
        fail(403, "Student account required.")
    with transaction() as c:
        ready(c, user)
        a = assessment_access(c, user, aid)
        seb_check(request, a)
        # Serialize all starts for this student, including concurrent browser tabs.
        c.execute("SELECT id FROM profiles WHERE id=%s FOR UPDATE", (user["id"],))
        is_reattempt = request.query_params.get("reattempt") in ("true", "1", "yes")
        active = c.execute(
            "SELECT * FROM attempts WHERE assessment_id=%s AND student_id=%s AND status='in_progress' FOR UPDATE",
            (aid, user["id"]),
        ).fetchone()
        if active:
            if active["deadline"] <= datetime.now(timezone.utc):
                active = finalize(c, active, "expired")
            elif is_reattempt:
                active = finalize(c, active, "submitted")
            else:
                return public_attempt(active, a)
        count = c.execute(
            "SELECT count(*) n FROM attempts WHERE assessment_id=%s AND student_id=%s",
            (aid, user["id"]),
        ).fetchone()["n"]
        if count >= a["attempt_limit"] and not is_reattempt:
            is_reattempt = True
        rows = c.execute(
            "SELECT v.* FROM assessment_questions aq JOIN question_versions v ON v.id=aq.question_version_id WHERE aq.assessment_id=%s AND v.status='approved'",
            (aid,),
        ).fetchall()
        expected = c.execute(
            "SELECT count(*) n FROM assessment_questions WHERE assessment_id=%s", (aid,)
        ).fetchone()["n"]
        if not rows or len(rows) != expected:
            fail(
                409,
                "This assessment needs updated approved questions. Ask your teacher to publish a replacement.",
            )
        requested=a.get('questions_per_attempt') or len(rows)
        if len(rows)<requested: fail(409,'Not enough approved questions remain in this pool.')
        exposure=c.execute("SELECT q->>'id' id,count(*) n FROM attempts t CROSS JOIN LATERAL jsonb_array_elements(t.snapshot) q WHERE student_id=%s GROUP BY q->>'id'",(user['id'],)).fetchall()
        seen={r['id']:r['n'] for r in exposure}
        rng.shuffle(rows)
        rows.sort(key=lambda q:seen.get(str(q['id']),0))
        if a.get('difficulty') in ('Foundational','Advanced'):
            preferred='Easy' if a['difficulty']=='Foundational' else 'Hard'
            rows.sort(key=lambda q:(seen.get(str(q['id']),0),q['difficulty']!=preferred))
        else:
            balanced=[]
            while rows and len(balanced)<requested:
                for level in ('Easy','Medium','Hard'):
                    candidates=[q for q in rows if q['difficulty']==level]
                    if candidates and len(balanced)<requested:
                        minimum=min(seen.get(str(q['id']),0) for q in rows)
                        choice=candidates[0] if seen.get(str(candidates[0]['id']),0)==minimum else rows[0]
                        balanced.append(choice);rows.remove(choice)
            rows=balanced
        rows=rows[:requested]
        snapshot = []
        rng.shuffle(rows)
        for q in rows:
            raw_type = q.get("question_type") or "multiple-choice"
            norm_type = raw_type.lower()
            has_opts = bool(q.get("options") and len(q["options"]) > 0)
            if has_opts or "choice" in norm_type or "mcq" in norm_type or "true" in norm_type:
                opts = q.get("options") if has_opts else ["True", "False"]
                order = list(range(len(opts)))
                rng.shuffle(order)
                raw_idx = q["answer_key"].get("index", 0) if isinstance(q.get("answer_key"), dict) else 0
                correct_idx = order.index(raw_idx) if 0 <= raw_idx < len(order) else 0
                snapshot.append(
                    {
                        "id": str(q["id"]),
                        "stem": q["stem"],
                        "dimension": q["dimension"],
                        "type": raw_type,
                        "options": [opts[i] for i in order],
                        "correct": correct_idx,
                        "explanation": q["explanation"],
                    }
                )
            elif "short" in norm_type or "det" in norm_type or "fill" in norm_type or "numeric" in norm_type:
                ans_key = q["answer_key"] if isinstance(q.get("answer_key"), dict) else {}
                det_ans = ans_key.get("deterministicAnswer") or ans_key.get("answer") or ""
                snapshot.append(
                    {
                        "id": str(q["id"]),
                        "stem": q["stem"],
                        "dimension": q["dimension"],
                        "type": raw_type,
                        "options": [],
                        "correct": str(det_ans).strip(),
                        "explanation": q["explanation"],
                    }
                )
            else:  # long-answer, essay, rubric, code snippet
                ans_key = q["answer_key"] if isinstance(q.get("answer_key"), dict) else {}
                model_ans = ans_key.get("modelAnswer") or ""
                snapshot.append(
                    {
                        "id": str(q["id"]),
                        "stem": q["stem"],
                        "dimension": q["dimension"],
                        "type": raw_type,
                        "options": [],
                        "correct": str(model_ans).strip(),
                        "explanation": q["explanation"],
                    }
                )
        deadline = datetime.now(timezone.utc) + timedelta(minutes=a["duration_minutes"])
        if a.get('closes_at'): deadline=min(deadline,a['closes_at'])
        t = c.execute(
            "INSERT INTO attempts(assessment_id,student_id,snapshot,deadline) VALUES(%s,%s,%s,%s) RETURNING *",
            (aid, user["id"], Jsonb(snapshot), deadline),
        ).fetchone()
        audit(c, user["id"], "assessment.started", t["id"])
        return public_attempt(t, a)


def owned_attempt(c, user, tid, request):
    rows = read_batch(c, [
        ("SELECT * FROM attempts WHERE id=%s AND student_id=%s FOR UPDATE", (tid, user["id"])),
        ("SELECT a.* FROM assessments a JOIN attempts t ON t.assessment_id=a.id WHERE t.id=%s AND t.student_id=%s", (tid, user["id"])),
    ])
    if not rows[0]:
        fail(404, "Attempt not found.")
    t, a = rows[0][0], rows[1][0]
    if a["institution_id"] and a["institution_id"] != user["institution_id"]:
        fail(403, "Assessment access changed.")
    if a["class_id"]:
        class_access(c, user, a["class_id"])
    if t["status"] == "in_progress":
        seb_check(request, a)
    # Allow 30-second network latency grace window for final payload submission before strict expiry
    grace_deadline = t["deadline"] + timedelta(seconds=30)
    if t["status"] == "in_progress" and datetime.now(timezone.utc) > grace_deadline:
        t = finalize(c, t, "expired")
    return t, a


@router.post("/attempts/exit-active")
def exit_active_attempts(request: Request, user=Depends(current_user)):
    with transaction() as c:
        ready(c, user)
        actives = c.execute(
            "SELECT * FROM attempts WHERE student_id=%s AND status='in_progress' FOR UPDATE",
            (user["id"],),
        ).fetchall()
        finalized = []
        for t in actives:
            fin = finalize(c, t, "submitted")
            audit(c, user["id"], "assessment.exited", t["id"])
            finalized.append(str(fin["id"]))
        return {"ok": True, "finalized": finalized}


@router.get("/attempts/{tid}")
def get_attempt(tid: UUID, request: Request, user=Depends(current_user)):
    with transaction() as c:
        ready(c, user)
        t, a = owned_attempt(c, user, tid, request)
        return public_attempt(t, a)


class Answers(Model):
    answers: dict[str, Any]


@router.post("/attempts/{tid}/answers")
def save_answers(
    tid: UUID, body: Answers, request: Request, user=Depends(current_user)
):
    with transaction() as c:
        ready(c, user)
        t, a = owned_attempt(c, user, tid, request)
        if t["status"] != "in_progress":
            return public_attempt(t, a)
        snapshot_lookup = {q["id"]: q for q in t["snapshot"]}
        for qid, val in body.answers.items():
            if qid not in snapshot_lookup:
                fail(422, "Answer is not part of this attempt.")
            q_meta = snapshot_lookup[qid]
            qtype = q_meta.get("type", "multiple-choice")
            if qtype == "multiple-choice" and q_meta.get("options"):
                if isinstance(val, int) and not (0 <= val < len(q_meta["options"])):
                    fail(422, f"Option index {val} is invalid.")
        answers = {**t["answers"], **body.answers}
        t = c.execute(
            "UPDATE attempts SET answers=%s WHERE id=%s RETURNING *",
            (Jsonb(answers), tid),
        ).fetchone()
        return public_attempt(t, a)


@router.post("/attempts/{tid}/submit")
def submit_attempt(tid: UUID, request: Request, body: Answers | None = None, user=Depends(current_user)):
    with transaction() as c:
        ready(c, user)
        t, a = owned_attempt(c, user, tid, request)
        if t["status"] == "in_progress":
            if body:
                snapshot_lookup = {q["id"]: q for q in t["snapshot"]}
                for qid, val in body.answers.items():
                    if qid not in snapshot_lookup:
                        fail(422, "Answer is not part of this attempt.")
                t["answers"] = {**t["answers"], **body.answers}
                c.execute("UPDATE attempts SET answers=%s WHERE id=%s", (Jsonb(t["answers"]), tid))
            t = finalize(c, t)
            audit(c, user["id"], "assessment.submitted", tid)
        return public_attempt(t, a)


@router.post("/attempts/{tid}/exit")
def exit_attempt(tid: UUID, request: Request, body: Answers | None = None, user=Depends(current_user)):
    with transaction() as c:
        ready(c, user)
        t, a = owned_attempt(c, user, tid, request)
        if t["status"] == "in_progress":
            if body and body.answers:
                snapshot_lookup = {q["id"]: q for q in t["snapshot"]}
                for qid, val in body.answers.items():
                    if qid in snapshot_lookup:
                        t["answers"][qid] = val
                c.execute("UPDATE attempts SET answers=%s WHERE id=%s", (Jsonb(t["answers"]), tid))
            t = finalize(c, t, "submitted")
            audit(c, user["id"], "assessment.exited", tid)
        return public_attempt(t, a)


class IntegrityEvent(Model):
    kind: str = Field(pattern="^(hidden|fullscreen_exit)$")


@router.post("/attempts/{tid}/events")
def event(
    tid: UUID, body: IntegrityEvent, request: Request, user=Depends(current_user)
):
    with transaction() as c:
        t, a = owned_attempt(c, user, tid, request)
        if t["status"] == "in_progress" and len(t["events"]) < 200:
            events = t["events"] + [
                {"kind": body.kind, "at": datetime.now(timezone.utc).isoformat()}
            ]
            c.execute("UPDATE attempts SET events=%s WHERE id=%s", (Jsonb(events), tid))
    return {"ok": True}
