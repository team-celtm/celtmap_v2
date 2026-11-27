"""Read models matching the approved UI; all inputs are permission-scoped records."""

from fastapi import APIRouter, Depends
from .auth import current_user
from .db import transaction, read_batch

router = APIRouter(prefix="/api", tags=["Workspace"])


def iso(v):
    return v.isoformat() if v else ""


def sid(v):
    return str(v) if v else ""


@router.get("/workspace")
def workspace(user=Depends(current_user)):
    with transaction() as c:
        if user["role"] == "admin":
            classes = c.execute(
                "SELECT * FROM classes WHERE institution_id=%s ORDER BY name",
                (user["institution_id"],),
            ).fetchall()
        else:
            classes = c.execute(
                "SELECT c.* FROM classes c JOIN class_memberships m ON m.class_id=c.id WHERE m.user_id=%s AND c.institution_id=%s ORDER BY c.name",
                (user["id"], user["institution_id"]),
            ).fetchall()
        ids = [r["id"] for r in classes]
        classmap = {r["id"]: r for r in classes}
        members = c.execute(
            "SELECT p.*,m.class_id FROM profiles p JOIN class_memberships m ON m.user_id=p.id WHERE m.class_id=ANY(%s)",
            (ids,),
        ).fetchall()
        member_counts = {
            cid: sum(p["role"] == "student" and p["class_id"] == cid for p in members)
            for cid in ids
        }
        if user["role"] == "student":
            members = [p for p in members if p["id"] == user["id"]]
        assignments = c.execute(
            "SELECT * FROM assignments WHERE class_id=ANY(%s) AND (%s<>'student' OR status='published') ORDER BY created_at DESC",
            (ids, user["role"]),
        ).fetchall()
        aids = [a["id"] for a in assignments]
        amap = {a["id"]: a for a in assignments}
        batch = read_batch(c, [
            ("""SELECT s.*,p.name student_name,p.avatar student_avatar,f.name file_name,f.size file_size,
                          e.id evaluation_id,e.scores,e.total,e.feedback,e.status grading_status,e.created_at evaluated_at,reviewer.name reviewer
                          FROM submissions s JOIN profiles p ON p.id=s.student_id LEFT JOIN files f ON f.id=s.file_id
                          LEFT JOIN LATERAL (SELECT * FROM evaluations WHERE submission_id=s.id ORDER BY revision DESC LIMIT 1) e ON true
                          LEFT JOIN profiles reviewer ON reviewer.id=e.reviewer_id
                          WHERE s.assignment_id=ANY(%s) AND (%s<>'student' OR s.student_id=%s)
                          ORDER BY s.submitted_at DESC,s.version DESC""",(aids, user["role"], user["id"])),
            ("SELECT * FROM skills ORDER BY name",None),
            ("SELECT * FROM assignment_skills WHERE assignment_id=ANY(%s)",(aids,)),
            ("SELECT af.*,f.name,f.size,f.media_type FROM assignment_files af JOIN files f ON f.id=af.file_id WHERE assignment_id=ANY(%s)",(aids,)),
            ("SELECT m.*,p.name author_name FROM materials m JOIN profiles p ON p.id=m.author_id WHERE class_id=ANY(%s) ORDER BY created_at DESC",(ids,)),
            ("""SELECT r.*,s.student_id,s.version,a.class_id,p.name student_name,p.avatar,m.title,m.format,k.name skill_name
                        FROM recommendations r JOIN submissions s ON s.id=r.submission_id JOIN assignments a ON a.id=s.assignment_id
                        JOIN profiles p ON p.id=s.student_id JOIN materials m ON m.id=r.material_id JOIN skills k ON k.id=r.skill_id
                        WHERE a.class_id=ANY(%s) AND r.status<>'superseded' AND (%s<>'student' OR (s.student_id=%s AND r.status='approved'))""",(ids, user["role"], user["id"])),
            ("""SELECT o.*,k.name FROM skill_observations o JOIN skills k ON k.id=o.skill_id
             JOIN evaluations e ON e.id=o.evaluation_id JOIN submissions s ON s.id=e.submission_id JOIN assignments a ON a.id=s.assignment_id
             WHERE a.class_id=ANY(%s) AND (%s<>'student' OR s.student_id=%s)
             AND NOT EXISTS(SELECT 1 FROM evaluations e2 WHERE e2.submission_id=s.id AND e2.revision>e.revision)
             AND NOT EXISTS(SELECT 1 FROM submissions s2 WHERE s2.assignment_id=s.assignment_id AND s2.student_id=s.student_id AND s2.version>s.version)
             ORDER BY e.created_at DESC""",(ids, user["role"], user["id"])),
            ("SELECT name FROM institutions WHERE id=%s",(user["institution_id"],)),
        ])
        subs = batch[0]
        latest = {}
        for s in subs:
            key = (s["assignment_id"], s["student_id"])
            if key not in latest or s["version"] > latest[key]["version"]:
                latest[key] = s
        skills = batch[1]
        skillmap = {r["id"]: r["name"] for r in skills}
        askills = batch[2]
        afiles = batch[3]
        materials = batch[4]
        recs = batch[5]
        assignment_views = []
        for a in assignments:
            current = [s for (aid, _), s in latest.items() if aid == a["id"]]
            graded = sum(s["grading_status"] == "graded" for s in current)
            state = a["status"]
            class_students = member_counts.get(a["class_id"], 0)
            if state == "published" and current:
                if (
                    graded == class_students
                    and class_students > 0
                ):
                    state = "completed"
                elif graded < len(current):
                    state = "to-review"
            is_staff = user["role"] in ("admin", "teacher")
            student_has_graded = False
            if not is_staff and user["role"] == "student":
                student_has_graded = any(
                    s["assignment_id"] == a["id"] and s["student_id"] == user["id"] and s.get("grading_status") == "graded"
                    for s in subs
                )
            show_model_answer = is_staff or student_has_graded
            assignment_views.append(
                dict(
                    id=sid(a["id"]),
                    classId=sid(a["class_id"]),
                    className=classmap.get(a["class_id"], {}).get("name", "Institution workspace"),
                    title=a["title"],
                    instructions=a["instructions"],
                    dueDate=iso(a["due_at"]),
                    latePolicy=a["late_policy"],
                    submissionFormat=a["submission_format"],
                    maxScore=float(a["max_score"]),
                    status=state,
                    resubmissionAllowed=a["resubmission_allowed"],
                    rubric=a["rubric"],
                    modelAnswer=(a.get("model_answer") or "") if show_model_answer else "",
                    isAssessment=bool(a.get("is_assessment")),
                    requiresSeb=bool(a.get("requires_seb")),
                    submissionsCount=len(current),
                    gradedCount=graded,
                    totalStudents=member_counts[a["class_id"]],
                    relevantSkills=[
                        skillmap[r["skill_id"]]
                        for r in askills
                        if r["assignment_id"] == a["id"]
                    ],
                    attachments=[
                        dict(
                            id=sid(f["file_id"]),
                            name=f["name"],
                            size=str(f["size"]),
                            type=f["media_type"],
                            url="/api/files/" + sid(f["file_id"]),
                        )
                        for f in afiles
                        if f["assignment_id"] == a["id"]
                    ],
                )
            )
        submission_views = []
        for s in subs:
            a = amap[s["assignment_id"]]
            submission_views.append(
                dict(
                    id=sid(s["id"]),
                    assignmentId=sid(a["id"]),
                    assignmentTitle=a["title"],
                    studentId=sid(s["student_id"]),
                    studentName=s["student_name"],
                    studentAvatar=s["student_avatar"],
                    classId=sid(a["class_id"]),
                    className=classmap[a["class_id"]]["name"],
                    submittedAt=iso(s["submitted_at"]),
                    version=s["version"],
                    submissionType=s["submission_type"],
                    submissionContent=s["content"],
                    submissionUrl=("/api/files/" + sid(s["file_id"]))
                    if s["file_id"]
                    else s["url"],
                    fileName=s["file_name"],
                    fileSize=str(s["file_size"]) if s["file_size"] else None,
                    submissionStatus="late"
                    if s["late"]
                    else ("resubmitted" if s["version"] > 1 else "submitted"),
                    gradingStatus=s["grading_status"] or "pending",
                    criterionScores=s["scores"] or {},
                    totalScore=float(s["total"]) if s["total"] is not None else None,
                    feedback=s["feedback"] or "",
                    evaluatorName=s["reviewer"],
                    evaluatedAt=iso(s["evaluated_at"]),
                    aiScore=float(s["ai_score"]) if s.get("ai_score") is not None else None,
                    aiFeedback=s.get("ai_feedback") or "",
                    aiProbability=float(s.get("ai_probability") or 0),
                    scoreDeviation=float(s["score_deviation"]) if s.get("score_deviation") is not None else None,
                    concordanceStatus=s.get("concordance_status") or "pending",
                    biasFlagDirection=s.get("bias_flag_direction") or "none",
                    plagiarismReport=s.get("plagiarism_report") or {},
                    isLatest=latest[(s["assignment_id"], s["student_id"])]["id"]
                    == s["id"],
                )
            )
        observations = batch[6]
        students = []
        for p in members:
            if p["role"] != "student":
                continue
            mine = [
                s
                for s in latest.values()
                if s["student_id"] == p["id"]
                and amap[s["assignment_id"]]["class_id"] == p["class_id"]
            ]
            count = sum(
                a["class_id"] == p["class_id"] and a["status"] != "draft"
                for a in assignments
            )
            students.append(
                dict(
                    id=sid(p["id"]),
                    studentId=p["email"],
                    name=p["name"],
                    email=p["email"],
                    classId=sid(p["class_id"]),
                    className=classmap[p["class_id"]]["name"],
                    department=classmap[p["class_id"]]["department"],
                    careerGoal=p["career_goal"],
                    avatar=p["avatar"],
                    assignmentCompletionPct=round(100 * len(mine) / count)
                    if count
                    else 0,
                    assessmentCompletionPct=0,
                    overallFitPct=0,
                    readinessStatus="Not assessed",
                    latestActivity="Assignment submitted"
                    if mine
                    else "No activity yet",
                    latestActivityTime=iso(mine[0]["submitted_at"]) if mine else "",
                    status="on-track",
                    demonstratedSkills=[],
                    priorityGaps=[],
                    nextRecommendedAction="Review assigned work",
                    passportData=dict(
                        passportNumber="Not issued",
                        issueDate="",
                        verifiedTier="Not assessed",
                        dpdpCompliant=False,
                        hash="",
                        proctoredHours=0,
                    ),
                )
            )
        class_views = []
        for row in classes:
            assigned = [a for a in assignment_views if a["classId"] == sid(row["id"])]
            class_views.append(
                dict(
                    id=sid(row["id"]),
                    name=row["name"],
                    code=row["code"],
                    department=row["department"],
                    semester=row["semester"],
                    year=row["year"],
                    assignedTeacherIds=[
                        sid(p["id"])
                        for p in members
                        if p["class_id"] == row["id"] and p["role"] == "teacher"
                    ],
                    studentCount=member_counts[row["id"]],
                    averageFitPct=0,
                    activeAssignmentsCount=sum(
                        a["status"] != "draft" for a in assigned
                    ),
                    upcomingAssessmentsCount=0,
                    commonSkillGaps=[],
                    completionPct=0,
                )
            )
        institution = (
            (batch[7][0] if batch[7] else None)
            if user["institution_id"]
            else None
        )
        return dict(
            user=user,
            institutionName=institution["name"] if institution else "",
            staffUser=dict(
                id=sid(user["id"]),
                name=user["name"],
                email=user["email"],
                role=user["role"],
                title=user["role"].title(),
                department=institution["name"] if institution else "",
                avatar=user["avatar"],
                assignedClassIds=[sid(x) for x in ids],
            ),
            classes=class_views,
            students=students,
            assignments=assignment_views,
            submissions=submission_views,
            assessments=[],
            liveAttempts=[],
            questions=[],
            materials=[
                dict(
                    id=sid(m["id"]),
                    title=m["title"],
                    format=m["format"],
                    targetSkill=skillmap.get(m["skill_id"], ""),
                    topic=m["topic"],
                    level=m["level"],
                    estimatedEffort=m["effort"],
                    sharedClassIds=[sid(m["class_id"])],
                    url=("/api/files/" + sid(m["file_id"]))
                    if m["file_id"]
                    else m["url"],
                    addedDate=iso(m["created_at"]),
                    authorName=m["author_name"],
                    downloadsCount=0,
                )
                for m in materials
            ],
            recommendations=[
                dict(
                    id=sid(r["id"]),
                    studentId=sid(r["student_id"]),
                    studentName=r["student_name"],
                    studentAvatar=r["avatar"],
                    classId=sid(r["class_id"]),
                    className=classmap[r["class_id"]]["name"],
                    identifiedGap=r["skill_name"],
                    reason=r["reason"],
                    materialId=sid(r["material_id"]),
                    materialTitle=r["title"],
                    materialFormat=r["format"],
                    targetSkill=r["skill_name"],
                    status=r["status"],
                    submissionId=sid(r["submission_id"]),
                    submissionVersion=r["version"],
                )
                for r in recs
            ],
            skills=[dict(id=sid(s["id"]), name=s["name"]) for s in skills],
            skillObservations=observations,
            implementation={
                "assignments": True,
                "assessments": True,
                "sebRequestValidation": True,
                "readinessPilot": True,
                "aiRequired": False,
            },
        )
