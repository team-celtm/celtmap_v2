import React, { useState, useEffect, useCallback } from "react";
import { api } from "../../lib/api";
import { useStaff } from "../../context/StaffContext";
import { useAuth } from "../../context/AuthContext";
import { PortalData } from "../../context/LearnerContext";
import {
  Page,
  Empty,
  card,
  field,
  button,
  useOperation,
  when,
} from "../../components/ui/PortalUI";
import { ClassroomSetup } from "../../components/institution/ClassroomSetup";
interface StaffData {
  students: any[];
  attempts: any[];
  practiceSubmissions: any[];
  questions: any[];
  assessments: any[];
  publications: any[];
  institution: { id: string; name: string; signup_enabled: boolean };
  isPlatformAdmin: boolean;
  dimensions: Record<string, string>;
}
function usePortal() {
  const [data, setData] = useState<StaffData | null>(null);
  const [error, setError] = useState("");
  const { user } = useAuth();
  const reload = useCallback(async () => {
    try {
      setData(await api<StaffData>("/staff/portal"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load");
      throw e;
    }
  }, [user?.id]);
  useEffect(() => {
    void reload().catch(() => {});
  }, [reload]);
  return {
    data,
    reload,
    notice: error ? (
      <p role="alert">
        {error}
        <button onClick={() => void reload().catch(() => {})}>Retry</button>
      </p>
    ) : null,
  };
}
function PracticeReview({
  submission,
  reload,
}: {
  submission: any;
  reload: () => Promise<void>;
}) {
  const op = useOperation();
  const [score, setScore] = useState("");
  const [feedback, setFeedback] = useState("");
  return (
    <details className={card}>
      <summary className="font-semibold cursor-pointer">
        {submission.student_name} | {submission.title} | {submission.status}
      </summary>
      <p className="whitespace-pre-wrap my-4 text-sm">{submission.body}</p>
      {submission.url && (
        <a
          href={submission.url}
          target="_blank"
          rel="noreferrer"
          className="text-purple-600 underline"
        >
          Open submitted link
        </a>
      )}
      <ul className="list-disc pl-4 my-3 text-sm">
        {submission.rubric.map((r: string) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {op.notice}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void op.run(async () => {
            await api(`/staff/practice/${submission.id}/review`, {
              method: "POST",
              body: JSON.stringify({ score: Number(score), feedback }),
            });
            await reload();
          });
        }}
      >
        <label className="block">
          Score out of 100
          <input
            required
            type="number"
            min={0}
            max={100}
            className={field}
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </label>
        <label className="block">
          Feedback
          <textarea
            required
            className={field}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </label>
        <button disabled={op.busy} className={button}>
          Publish review
        </button>
      </form>
    </details>
  );
}
export function InstitutionOverviewPage() {
  const p = usePortal();
  const { classes, assignments } = useStaff();
  return (
    <Page
      title={p.data?.institution.name || "Institution overview"}
      description="Actual student activity and work awaiting review."
    >
      {p.notice}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ["Students", p.data?.students.length || 0],
          ["Classes", classes.length],
          ["Assignments", assignments.length],
          [
            "Completed attempts",
            p.data?.attempts.filter((a) => a.status !== "in_progress").length ||
              0,
          ],
        ].map(([label, n]) => (
          <div className={card} key={label}>
            <p>{label}</p>
            <strong className="text-3xl">{n}</strong>
          </div>
        ))}
      </div>
      <h2 className="font-bold text-xl">Practice awaiting review</h2>
      {!p.data?.practiceSubmissions.some((s) => s.status === "pending") && (
        <Empty>No practice submissions awaiting review.</Empty>
      )}
      {p.data?.practiceSubmissions
        .filter((s) => s.status === "pending")
        .map((s) => (
          <PracticeReview key={s.id} submission={s} reload={p.reload} />
        ))}
    </Page>
  );
}
export function InstitutionStudentsPage() {
  const p = usePortal();
  const op = useOperation();
  const [student, setStudent] = useState<PortalData | null>(null);
  return (
    <Page
      title="Students"
      description="Students in your institution or assigned classes."
    >
      {p.notice}
      {op.notice}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {p.data?.students.map((s) => (
          <button
            className={`${card} text-left`}
            key={s.id}
            onClick={() =>
              void op.run(
                async () =>
                  setStudent(await api<PortalData>(`/staff/students/${s.id}`)),
                "Student record loaded.",
              )
            }
          >
            <strong>{s.name}</strong>
            <p className="text-sm">{s.email}</p>
            <p className="text-xs mt-2">
              {s.onboarding_completed_at
                ? "Evidence added"
                : "Onboarding pending"}{" "}
              | {s.career_goal || "Goal not chosen"}
            </p>
          </button>
        ))}
      </div>
      {!p.data?.students.length && (
        <Empty>
          No students yet. Students select your institution at signup; class
          membership is assigned separately.
        </Empty>
      )}
      {student && (
        <section className={card}>
          <h2 className="font-bold text-xl">{student.profile.name}</h2>
          <p className="my-3">
            Pilot career fit: {student.fit ?? "Not assessed"}
            {student.fit !== null ? "%" : ""}
          </p>
          <div className="grid md:grid-cols-2 gap-3">
            {student.dimensions.map((d) => (
              <div key={d.id} className="p-3 rounded-xl bg-surface-container">
                <strong>{d.name}</strong>
                <p>
                  {d.score === null ? "Not assessed" : `${d.score}%`} |
                  provisional signal {d.provisional}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs my-4">{student.scoringNote}</p>
          <h3 className="font-bold">Evidence</h3>
          {student.evidence.map((e) => (
            <p key={e.id} className="py-2">
              {e.title} | {e.status}{" "}
              {(e.url || e.file_id) && (
                <a
                  className="text-purple-600 underline"
                  target="_blank"
                  rel="noreferrer"
                  href={e.url || `/api/files/${e.file_id}`}
                >
                  Open
                </a>
              )}
            </p>
          ))}
          <h3 className="font-bold mt-3">Assessment results</h3>
          {student.attempts.map((a) => (
            <p key={a.id}>
              {a.title} | {a.status} | {a.score ?? "Not released"}
            </p>
          ))}
        </section>
      )}
    </Page>
  );
}
export function InstitutionClassesPage() {
  const { classes, students, assignments } = useStaff();
  return (
    <Page
      title="Classes & cohorts"
      description="Create classes and assign verified accounts to them."
    >
      <ClassroomSetup />
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {classes.map((c) => (
          <article className={card} key={c.id}>
            <span className="text-purple-600 text-xs">{c.code}</span>
            <h2 className="font-bold text-xl my-2">{c.name}</h2>
            <p>
              {c.studentCount} students |{" "}
              {assignments.filter((a) => a.classId === c.id).length} assignments
            </p>
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer">Student members</summary>
              {students
                .filter((s) => s.classId === c.id)
                .map((s) => (
                  <p key={s.id} className="mt-2">
                    {s.name} | {s.email}
                  </p>
                ))}
            </details>
          </article>
        ))}
      </div>
      {!classes.length && <Empty>No classes yet.</Empty>}
    </Page>
  );
}
export function InstitutionQuestionBankPage() {
  const p = usePortal();
  const op = useOperation();
  const [stem, setStem] = useState("");
  const [dimension, setDimension] = useState("sys");
  const [choices, setChoices] = useState(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [source, setSource] = useState("");
  const [difficulty, setDifficulty] = useState("Medium");
  const [revision, setRevision] = useState<string | null>(null);
  return (
    <Page
      title="Question bank"
      description="Create, check duplicates, review and publish immutable question versions. Shared samples are labelled."
    >
      {p.notice}
      {op.notice}
      <details className={card} open={!!revision || undefined}>
        <summary className="font-bold cursor-pointer">
          {revision ? "Create a revised version" : "Add a question"}
        </summary>
        <form
          className="space-y-4 mt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await op.run(async () => {
                await api(
                  revision
                    ? `/staff/questions/${revision}/versions`
                    : "/staff/questions",
                  {
                    method: "POST",
                    body: JSON.stringify({
                      stem,
                      dimension,
                      options: choices,
                      correct,
                      explanation,
                      provenance: source,
                      difficulty,
                    }),
                  },
                );
                await p.reload();
              }, "Draft saved. Review it before publishing.")
            ) {
              setStem("");
              setChoices(["", "", "", ""]);
              setExplanation("");
              setSource("");
              setRevision(null);
            }
          }}
        >
          <label className="block">
            Scenario / question
            <textarea
              required
              minLength={30}
              className={field}
              value={stem}
              onChange={(e) => setStem(e.target.value)}
            />
          </label>
          <label className="block">
            Dimension
            <select
              className={field}
              value={dimension}
              onChange={(e) => setDimension(e.target.value)}
            >
              {Object.entries(p.data?.dimensions || {}).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {choices.map((v, i) => (
            <label className="block" key={i}>
              Option {i + 1}
              <input
                required
                className={field}
                value={v}
                onChange={(e) =>
                  setChoices(
                    choices.map((x, j) => (j === i ? e.target.value : x)),
                  )
                }
              />
            </label>
          ))}
          <label className="block">
            Correct option
            <select
              className={field}
              value={correct}
              onChange={(e) => setCorrect(Number(e.target.value))}
            >
              {choices.map((_, i) => (
                <option value={i} key={i}>
                  Option {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Explanation
            <textarea
              required
              minLength={20}
              className={field}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </label>
          <label className="block">
            Source / provenance
            <input
              required
              minLength={5}
              className={field}
              value={source}
              onChange={(e) => setSource(e.target.value)}
            />
          </label>
          <label className="block">
            Difficulty
            <select
              className={field}
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              {["Easy", "Medium", "Hard"].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <button className={button} disabled={op.busy}>
            Save draft
          </button>
          {revision && (
            <button
              type="button"
              className="ml-4"
              onClick={() => setRevision(null)}
            >
              Cancel revision
            </button>
          )}
        </form>
      </details>
      <section className="space-y-3">
        {p.data?.questions.map((q) => (
          <details key={q.id} className={card}>
            <summary className="font-semibold cursor-pointer">
              {q.stem}{" "}
              <span className="text-xs font-normal">
                | v{q.version} | {q.status}
                {q.sample_key ? " | Sample" : ""}
              </span>
            </summary>
            <ol className="list-decimal pl-5 my-4 text-sm">
              {q.options.map((o: string, i: number) => (
                <li key={i}>
                  {o}
                  {q.answer_key.index === i ? " (correct)" : ""}
                </li>
              ))}
            </ol>
            <p className="text-sm">{q.explanation}</p>
            <p className="text-xs my-3">Source: {q.provenance}</p>
            {!q.sample_key && (
              <div className="flex flex-wrap gap-3">
                {["needs-review", "approved", "retired"].map((status) => (
                  <button
                    key={status}
                    className={button}
                    disabled={op.busy || q.status === status}
                    onClick={() =>
                      void op.run(async () => {
                        await api(`/staff/question-versions/${q.id}/status`, {
                          method: "POST",
                          body: JSON.stringify({ status }),
                        });
                        await p.reload();
                      })
                    }
                  >
                    {status}
                  </button>
                ))}
                <button
                  className="text-purple-600"
                  onClick={() => {
                    setRevision(q.question_id);
                    setStem(q.stem);
                    setChoices(q.options);
                    setCorrect(q.answer_key.index);
                    setDimension(q.dimension);
                    setExplanation(q.explanation);
                    setSource(q.provenance);
                    setDifficulty(q.difficulty);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Revise as new version
                </button>
              </div>
            )}
          </details>
        ))}
      </section>
    </Page>
  );
}
export function InstitutionAssessmentsPage() {
  const p = usePortal();
  const { classes } = useStaff();
  const op = useOperation();
  const [title, setTitle] = useState("");
  const [classId, setClassId] = useState("");
  const [duration, setDuration] = useState(20);
  const [dimension, setDimension] = useState("sys");
  const [ids, setIds] = useState<string[]>([]);
  const [mode, setMode] = useState("browser");
  const [sebKey, setSebKey] = useState("");
  return (
    <Page
      title="Assessments"
      description="Assign approved questions to a class. Server timers and scoring apply in both browser modes."
    >
      {p.notice}
      {op.notice}
      <details className={card}>
        <summary className="font-bold cursor-pointer">
          Create class assessment
        </summary>
        <form
          className="space-y-4 mt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await op.run(async () => {
                await api("/staff/assessments", {
                  method: "POST",
                  body: JSON.stringify({
                    title,
                    classId: classId || classes[0]?.id,
                    dimension,
                    durationMinutes: duration,
                    questionIds: ids,
                    mode,
                    sebKey: mode === "seb" ? sebKey : undefined,
                  }),
                });
                await p.reload();
              }, "Assessment published. Feedback is withheld until you release it.")
            ) {
              setTitle("");
              setIds([]);
            }
          }}
        >
          <label className="block">
            Title
            <input
              className={field}
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="block">
            Class
            <select
              className={field}
              required
              value={classId || classes[0]?.id || ""}
              onChange={(e) => setClassId(e.target.value)}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Dimension
            <select
              className={field}
              value={dimension}
              onChange={(e) => setDimension(e.target.value)}
            >
              {Object.entries(p.data?.dimensions || {}).map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Minutes
            <input
              className={field}
              type="number"
              min={1}
              max={180}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </label>
          <label className="block">
            Mode
            <select
              className={field}
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="browser">Ordinary browser</option>
              <option value="seb">Safe Exam Browser</option>
            </select>
          </label>
          {mode === "seb" && (
            <label className="block">
              Browser Exam Key (64 hexadecimal characters)
              <input
                required
                pattern="[a-fA-F0-9]{64}"
                type="password"
                className={field}
                value={sebKey}
                onChange={(e) => setSebKey(e.target.value)}
              />
              <span className="text-xs">
                Use a separately tested SEB configuration with request hashes
                enabled. A normal browser will be rejected.
              </span>
            </label>
          )}
          <fieldset className="space-y-2">
            <legend className="font-semibold">Approved questions</legend>
            {p.data?.questions
              .filter((q) => q.status === "approved")
              .map((q) => (
                <label
                  key={q.id}
                  className="flex gap-3 p-3 rounded-xl bg-surface-container"
                >
                  <input
                    type="checkbox"
                    checked={ids.includes(q.id)}
                    onChange={(e) =>
                      setIds(
                        e.target.checked
                          ? [...ids, q.id]
                          : ids.filter((id) => id !== q.id),
                      )
                    }
                  />
                  <span className="text-sm">{q.stem}</span>
                </label>
              ))}
          </fieldset>
          <button
            disabled={op.busy || !ids.length || !classes.length}
            className={button}
          >
            Publish assessment
          </button>
        </form>
      </details>
      <div className="grid md:grid-cols-2 gap-4">
        {p.data?.assessments.map((a) => (
          <article className={card} key={a.id}>
            <h2 className="font-bold">{a.title}</h2>
            <p className="text-sm my-3">
              {a.sample_key ? "Shared sample" : a.mode} | {a.duration_minutes}{" "}
              minutes |{" "}
              {a.feedback_released ? "Feedback released" : "Feedback withheld"}
            </p>
            {!a.sample_key && !a.feedback_released && (
              <button
                className={button}
                disabled={op.busy}
                onClick={() =>
                  void op.run(async () => {
                    await api(`/staff/assessments/${a.id}/release`, {
                      method: "POST",
                    });
                    await p.reload();
                  })
                }
              >
                Release feedback
              </button>
            )}
          </article>
        ))}
      </div>
      <section className={card}>
        <h2 className="font-bold mb-4">Student attempts</h2>
        {!p.data?.attempts.length && <Empty>No student attempts yet.</Empty>}
        {p.data?.attempts.map((a) => (
          <p key={a.id} className="py-3 border-b border-outline-variant/20">
            {a.student_name} | {a.title} | {a.status} | {a.score ?? "Pending"} |{" "}
            {a.events.length} visibility events (review signals, not cheating
            verdicts)
          </p>
        ))}
      </section>
    </Page>
  );
}
export function InstitutionReportsPage() {
  const p = usePortal();
  return (
    <Page
      title="Reports"
      description="Export saved student and assessment records. No benchmark or placement statistics are fabricated."
    >
      {p.notice}
      <a className={button} href="/api/staff/report">
        Download institution report JSON
      </a>
      <section className={`${card} mt-6 overflow-x-auto`}>
        <table className="w-full text-sm text-left">
          <thead>
            <tr>
              <th className="p-3">Student</th>
              <th>Assessment attempts</th>
              <th>Practice submissions</th>
              <th>Onboarding</th>
            </tr>
          </thead>
          <tbody>
            {p.data?.students.map((s) => (
              <tr key={s.id} className="border-t border-outline-variant/20">
                <td className="p-3">{s.name}</td>
                <td>
                  {p.data?.attempts.filter((a) => a.student_id === s.id).length}
                </td>
                <td>
                  {
                    p.data?.practiceSubmissions.filter(
                      (a) => a.student_id === s.id,
                    ).length
                  }
                </td>
                <td>{s.onboarding_completed_at ? "Complete" : "Pending"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!p.data?.students.length && (
          <Empty>No student records to report yet.</Empty>
        )}
      </section>
    </Page>
  );
}
export function InstitutionSettingsPage() {
  const p = usePortal();
  const { user } = useAuth();
  const op = useOperation();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("briefing");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [newInstitute, setNewInstitute] = useState("");
  if (user?.role !== "admin")
    return (
      <Page title="Settings">
        <Empty>Institution administrator access required.</Empty>
      </Page>
    );
  return (
    <Page
      title="Staff & settings"
      description="Manage access, institution details and published learning updates."
    >
      {p.notice}
      {op.notice}
      <ClassroomSetup />
      <form
        className={`${card} space-y-3`}
        onSubmit={(e) => {
          e.preventDefault();
          void op.run(async () => {
            await api("/staff/institution", {
              method: "PATCH",
              body: JSON.stringify({
                name: name || p.data?.institution.name,
                signupEnabled: p.data?.institution.signup_enabled,
              }),
            });
            await p.reload();
          });
        }}
      >
        <label className="block">
          Institution name
          <input
            required
            className={field}
            value={name || p.data?.institution.name || ""}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button className={button} disabled={op.busy}>
          Save institution
        </button>
      </form>
      <form
        className={`${card} space-y-4`}
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await op.run(async () => {
              await api("/staff/publications", {
                method: "POST",
                body: JSON.stringify({
                  kind,
                  title,
                  body,
                  url: url || undefined,
                }),
              });
              await p.reload();
            }, "Published to student accounts.")
          ) {
            setTitle("");
            setBody("");
            setUrl("");
          }
        }}
      >
        <h2 className="font-bold text-xl">Publish an update</h2>
        <label className="block">
          Type
          <select
            className={field}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="briefing">Weekly briefing</option>
            <option value="opportunity">Opportunity</option>
          </select>
        </label>
        <label className="block">
          Title
          <input
            required
            minLength={3}
            className={field}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="block">
          Details
          <textarea
            required
            minLength={10}
            className={field}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <label className="block">
          Link (optional)
          <input
            type="url"
            className={field}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <button className={button} disabled={op.busy}>
          Publish
        </button>
      </form>
      {p.data?.isPlatformAdmin && (
        <form
          className={`${card} space-y-4`}
          onSubmit={(e) => {
            e.preventDefault();
            void op.run(async () => {
              await api("/staff/institutions", {
                method: "POST",
                body: JSON.stringify({ name: newInstitute }),
              });
            }, "Institution added to signup dropdown.");
          }}
        >
          <h2 className="font-bold">Super admin: add institution</h2>
          <input
            aria-label="New institution name"
            required
            className={field}
            value={newInstitute}
            onChange={(e) => setNewInstitute(e.target.value)}
          />
          <button disabled={op.busy} className={button}>
            Add institution
          </button>
        </form>
      )}
      <section className={card}>
        <h2 className="font-bold">Published updates</h2>
        {p.data?.publications.map((v) => (
          <p className="py-3" key={v.id}>
            {v.title} | {v.kind} | {when(v.created_at)}
          </p>
        ))}
      </section>
    </Page>
  );
}
