import React, { useState, useEffect, useRef } from "react";
import { useLearner, Exercise } from "../context/LearnerContext";
import { useAuth } from "../context/AuthContext";
import { useNavigation } from "../context/NavigationContext";
import { api, uploadFile } from "../lib/api";
import {
  Page,
  Empty,
  card,
  field,
  button,
  useOperation,
  when,
} from "../components/ui/PortalUI";
import { ClassroomPanel } from "../components/ui/ClassroomPanel";

function Readings() {
  const { data } = useLearner();
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
      {data?.dimensions.map((d) => (
        <div key={d.id} className={card}>
          <h3 className="font-semibold">{d.name}</h3>
          <div className="flex items-end justify-between my-4">
            <strong className="text-3xl">
              {d.score === null ? "Not assessed" : `${d.score}%`}
            </strong>
            <span className="text-xs text-on-surface-variant">
              Target {d.target}%
            </span>
          </div>
          <progress
            className="w-full accent-purple-600"
            max={100}
            value={d.score ?? d.provisional}
          />
          <p className="text-xs mt-2 text-on-surface-variant">
            {d.score === null
              ? `Provisional document signal: ${d.provisional}/100`
              : `${d.observations} graded observations`}
          </p>
        </div>
      ))}
    </div>
  );
}
function ScoringNote() {
  const { data } = useLearner();
  return (
    <details className="text-xs text-on-surface-variant">
      <summary className="cursor-pointer">How these pilot scores work</summary>
      <p className="mt-2">{data?.scoringNote}</p>
    </details>
  );
}

export function DashboardPage() {
  const { data } = useLearner();
  const { user } = useAuth();
  const { setActiveTab } = useNavigation();
  return (
    <Page title="Your next step starts here">
      <section
        className={`${card} relative overflow-hidden bg-gradient-to-br from-purple-600/15 via-surface-container-lowest to-indigo-500/10 flex flex-col-reverse sm:flex-row items-center justify-between gap-8 p-8 sm:p-12`}
      >
        <div className="space-y-4 max-w-xl">
          <span className="text-sm text-purple-600 font-semibold">
            {data?.institution || "Your learning workspace"}
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">
            Welcome, {user?.name.split(" ")[0] || "student"}.
          </h2>
          <p className="text-on-surface-variant">
            {data?.profile.career_goal ||
              "Choose where you want your skills to take you."}
          </p>
          <button
            className={button}
            onClick={() =>
              setActiveTab(data?.unlocked ? "assessment" : "evidence-intake")
            }
          >
            {data?.unlocked
              ? "Take your next assessment"
              : "Add your first evidence"}
          </button>
        </div>
        <div className="relative w-52 h-52 sm:w-56 sm:h-56 shrink-0 rounded-full p-1.5 avatar-animated avatar-aura-glow bg-gradient-to-tr from-purple-500 via-indigo-500 to-pink-500 shadow-2xl">
          <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-purple-500/40 via-transparent to-indigo-500/40 avatar-spin-ring pointer-events-none" />
          <img
            src={user?.avatar || "/avatars/avatar-1.png"}
            alt="Your student avatar"
            className="w-full h-full object-cover rounded-full bg-surface-container"
          />
        </div>
      </section>
      <div className="grid sm:grid-cols-3 gap-4">
        {[
          [
            "Pilot career fit",
            data?.unlocked ? `${data.fit ?? 0}%` : "Not assessed",
          ],
          ["Evidence added", data?.evidence.length ?? 0],
          [
            "Assessments completed",
            data?.attempts.filter((a) => a.status !== "in_progress").length ??
              0,
          ],
        ].map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-sm text-on-surface-variant">{label}</p>
            <strong className="text-3xl block mt-3">{value}</strong>
          </div>
        ))}
      </div>
      <ScoringNote />
      <Readings />
      {data?.unlocked && <ClassroomPanel />}
    </Page>
  );
}

export function EvidenceIntakePage() {
  const { data, reload } = useLearner();
  const { refresh } = useAuth();
  const { setActiveTab } = useNavigation();
  const op = useOperation();
  const [kind, setKind] = useState("resume");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [career, setCareer] = useState("");
  const [institution, setInstitution] = useState("");
  const [institutions, setInstitutions] = useState<
    { id: string; name: string }[]
  >([]);
  useEffect(() => {
    void api<{ id: string; name: string }[]>("/institutions")
      .then(setInstitutions)
      .catch(() => {});
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await op.run(async () => {
      await api("/profile", {
        method: "PATCH",
        body: JSON.stringify({
          careerId: career || data?.profile.career_id,
          institutionId: data?.profile.institution_id || institution,
        }),
      });
      const uploaded = file ? await uploadFile(file) : undefined;
      await api("/evidence", {
        method: "POST",
        body: JSON.stringify({
          kind,
          title,
          body,
          url: url || undefined,
          fileId: uploaded?.id,
        }),
      });
      await reload();
      await refresh();
    }, "Evidence saved. Your portal is unlocked.");
    if (ok) {
      setTitle("");
      setBody("");
      setUrl("");
      setFile(null);
      setActiveTab("dashboard");
    }
  };
  return (
    <Page
      title="Evidence intake"
      description="Start with your resume or a profile link. Add your goal so CELTM can suggest what to work on next."
    >
      {op.notice}
      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={submit} className={`${card} space-y-4`}>
          {!data?.profile.institution_id && (
            <label className="block">
              Institution
              <select
                required
                className={field}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
              >
                <option value="">Choose your institution</option>
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            Career goal
            <select
              required
              className={field}
              value={career || data?.profile.career_id || ""}
              onChange={(e) => setCareer(e.target.value)}
            >
              <option value="">Choose your goal</option>
              {data?.careers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Evidence type
            <select
              className={field}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              {["resume", "github", "linkedin", "project", "certificate"].map(
                (k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="block">
            Title
            <input
              required
              maxLength={180}
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="My current resume"
            />
          </label>
          <label className="block">
            Upload a document
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className={field}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <label className="block">
            Or add a link
            <input
              type="url"
              className={field}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/your-profile"
            />
          </label>
          <label className="block">
            Or paste evidence text
            <textarea
              className={field}
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Your experience, skills and projects..."
            />
          </label>
          <p className="text-xs text-on-surface-variant">
            PDF, DOCX, TXT or MD, up to 10 MB. Text is extracted locally. GitHub
            public metadata is fetched; LinkedIn links are recorded only.
            Neither proves profile ownership or verified skill.
          </p>
          <button disabled={op.busy} className={button}>
            {op.busy ? "Saving evidence..." : "Save evidence"}
          </button>
        </form>
        <section className="space-y-4">
          <h2 className="text-lg font-bold">Your evidence</h2>
          {!data?.evidence.length && (
            <Empty>No evidence yet. Your first item unlocks the portal.</Empty>
          )}
          {data?.evidence.map((e) => (
            <article key={e.id} className={card}>
              <h3 className="font-semibold">{e.title}</h3>
              <p className="text-xs my-2">
                {e.kind} | {e.status} | {when(e.created_at)}
              </p>
              {(e.url || e.file_id) && (
                <a
                  className="text-purple-600 underline text-sm"
                  href={e.url || `/api/files/${e.file_id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open evidence
                </a>
              )}
              <button
                className="text-red-500 text-sm ml-4"
                disabled={op.busy}
                onClick={() =>
                  void op.run(async () => {
                    await api(`/evidence/${e.id}`, { method: "DELETE" });
                    await reload();
                    await refresh();
                  }, "Evidence removed.")
                }
              >
                Remove
              </button>
            </article>
          ))}
        </section>
      </div>
    </Page>
  );
}

export function CareerFitPage() {
  const { data, reload } = useLearner();
  const { refresh } = useAuth();
  const op = useOperation();
  return (
    <Page
      title="Career fit"
      description="Compare your evidence with your chosen direction. Targets are pilot benchmarks."
    >
      {op.notice}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {data?.careers.map((c) => (
          <article
            className={`${card} ${data.profile.career_id === c.id ? "ring-2 ring-purple-500" : ""}`}
            key={c.id}
          >
            <h2 className="font-bold text-xl">{c.name}</h2>
            <p className="text-sm my-4 text-on-surface-variant">
              {c.description}
            </p>
            <button
              className={button}
              disabled={op.busy || data.profile.career_id === c.id}
              onClick={() =>
                void op.run(async () => {
                  await api("/profile", {
                    method: "PATCH",
                    body: JSON.stringify({ careerId: c.id }),
                  });
                  await reload();
                  await refresh();
                })
              }
            >
              {data.profile.career_id === c.id
                ? "Current goal"
                : "Choose this goal"}
            </button>
          </article>
        ))}
      </div>
      <Readings />
      <ScoringNote />
    </Page>
  );
}
export function CapabilityReadingPage() {
  return (
    <Page
      title="Capability reading"
      description="See assessed results separately from provisional document signals."
    >
      <Readings />
      <ScoringNote />
    </Page>
  );
}
export function SkillsPassportPage() {
  const { data } = useLearner();
  return (
    <Page
      title="Skills Passport"
      description="A record of your current evidence and learning results, with their assessment conditions."
    >
      <section className={`${card} flex flex-wrap justify-between gap-4`}>
        <div>
          <h2 className="font-bold text-2xl">{data?.profile.name}</h2>
          <p>
            {data?.institution} | {data?.profile.career_goal}
          </p>
          <p className="text-xs mt-3">
            Pilot record | {data?.scoringVersion} | Not a proctored certificate
          </p>
        </div>
        <a href="/api/passport" className={`${button} self-start`}>
          Download passport JSON
        </a>
      </section>
      <Readings />
      <ScoringNote />
      <section className={card}>
        <h2 className="font-bold mb-3">Assessment history</h2>
        {!data?.attempts.length && <Empty>No assessments completed yet.</Empty>}
        {data?.attempts.map((a) => (
          <p key={a.id} className="py-3 border-b border-outline-variant/20">
            {a.title} | {a.status} |{" "}
            {a.score === null ? "Result not released" : `${a.score}%`} |{" "}
            {when(a.submitted_at)}
          </p>
        ))}
      </section>
    </Page>
  );
}

export function PracticePage() {
  const { data, reload } = useLearner();
  const op = useOperation();
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const request = useRef(crypto.randomUUID());
  const { searchQuery } = useNavigation();
  return (
    <Page
      title="Practice"
      description="Build evidence through deliberate practice and teacher feedback."
    >
      <ClassroomPanel />
      {op.notice}
      <section className="grid lg:grid-cols-2 gap-4">
        {data?.practice
          .filter((p) =>
            `${p.title} ${p.description}`
              .toLowerCase()
              .includes(searchQuery.toLowerCase()),
          )
          .map((p) => (
            <article className={card} key={p.id}>
              <span className="text-xs text-purple-600">
                {p.sample_key ? "Sample exercise" : "Institution exercise"} |{" "}
                {p.estimated_minutes} minutes
              </span>
              <h2 className="font-bold text-xl mt-2">{p.title}</h2>
              <p className="text-sm text-on-surface-variant my-3">
                {p.description}
              </p>
              <button
                className={button}
                onClick={() => {
                  setSelected(p);
                  setBody("");
                  setUrl("");
                  request.current = crypto.randomUUID();
                }}
              >
                Work on this
              </button>
              {data.practiceSubmissions
                .filter((s) => s.exercise_id === p.id)
                .slice(0, 1)
                .map((s) => (
                  <p key={s.id} className="text-sm mt-3">
                    Latest: {s.status.replace(/_/g, " ")}
                    {s.score !== null && s.status === "reviewed"
                      ? ` | ${s.score}%`
                      : ""}
                    {s.feedback && ` | ${s.feedback}`}
                  </p>
                ))}
            </article>
          ))}
      </section>
      {selected && (
        <form
          className={`${card} space-y-4`}
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await op.run(async () => {
                await api(`/practice/${selected.id}/submissions`, {
                  method: "POST",
                  body: JSON.stringify({
                    body,
                    url: url || undefined,
                    requestId: request.current,
                  }),
                });
                await reload();
              }, "Submission saved for teacher review. No automatic capability points were awarded.")
            )
              setSelected(null);
          }}
        >
          <h2 className="font-bold text-xl">{selected.title}</h2>
          <ul className="list-disc pl-5 text-sm">
            {selected.rubric.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <label className="block">
            Your response
            <textarea
              autoFocus
              required
              minLength={40}
              maxLength={30000}
              className={field}
              rows={7}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <label className="block">
            Supporting link (optional)
            <input
              type="url"
              className={field}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <button className={button} disabled={op.busy}>
            Submit for review
          </button>
          <button
            type="button"
            className="ml-4"
            onClick={() => setSelected(null)}
          >
            Cancel
          </button>
        </form>
      )}
    </Page>
  );
}
export function RoadmapPage() {
  const { data, reload } = useLearner();
  const op = useOperation();
  const ordered = [...(data?.practice || [])].sort(
    (a, b) =>
      (data?.dimensions.find((d) => d.id === b.dimension)?.gap || 0) -
      (data?.dimensions.find((d) => d.id === a.dimension)?.gap || 0),
  );
  return (
    <Page
      title="Roadmap"
      description="Suggested practice is ordered by gaps against your selected goal. Checklist progress does not change readiness."
    >
      {op.notice}
      {!!data?.learningSuggestions.length && (
        <section className={card}>
          <h2 className="font-bold text-xl mb-4">
            Suggested learning material
          </h2>
          <div className="grid md:grid-cols-2 gap-3">
            {data.learningSuggestions.map((m) => (
              <a
                key={m.id}
                href={m.url}
                target="_blank"
                rel="noreferrer"
                className="p-4 rounded-xl bg-surface-container"
              >
                <strong>{m.title}</strong>
                <p className="text-xs mt-2">{m.reason}</p>
              </a>
            ))}
          </div>
        </section>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        {ordered.map((p, i) => (
          <article className={card} key={p.id}>
            <span className="text-purple-600 text-sm">Step {i + 1}</span>
            <h2 className="font-bold text-xl my-2">{p.title}</h2>
            <p className="text-sm mb-4">{p.description}</p>
            <label>
              Progress
              <select
                className={field}
                disabled={op.busy}
                value={
                  data?.roadmapProgress.find((r) => r.exercise_id === p.id)
                    ?.status || "planned"
                }
                onChange={(e) =>
                  void op.run(async () => {
                    await api(`/roadmap/${p.id}`, {
                      method: "POST",
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    await reload();
                  })
                }
              >
                {["planned", "in_progress", "done"].map((s) => (
                  <option value={s} key={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </label>
          </article>
        ))}
      </div>
    </Page>
  );
}

function Publications({ kind }: { kind: "opportunity" | "briefing" }) {
  const { data, reload } = useLearner();
  const op = useOperation();
  const items = data?.publications.filter((p) => p.kind === kind) || [];
  return (
    <>
      {op.notice}
      {!items.length && (
        <Empty>
          Your institution has not published any{" "}
          {kind === "opportunity" ? "opportunities" : "briefings"} yet.
        </Empty>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        {items.map((p) => (
          <article className={card} key={p.id}>
            <h2 className="font-bold text-xl">{p.title}</h2>
            <p className="whitespace-pre-wrap my-4 text-sm">{p.body}</p>
            <p className="text-xs mb-4">Published {when(p.created_at)}</p>
            {p.url && (
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="text-purple-600 underline mr-4"
              >
                Open details
              </a>
            )}
            <button
              className={button}
              disabled={p.saved || op.busy}
              onClick={() =>
                void op.run(async () => {
                  await api(`/publications/${p.id}/save`, { method: "POST" });
                  await reload();
                })
              }
            >
              {p.saved ? "Saved" : "Save"}
            </button>
          </article>
        ))}
      </div>
    </>
  );
}
export function OpportunitiesPage() {
  return (
    <Page
      title="Opportunities"
      description="Real opportunities published by your institution."
    >
      <Publications kind="opportunity" />
    </Page>
  );
}
export function WeeklyBriefingPage() {
  const { data } = useLearner();
  const week = Date.now() - 7 * 86400000;
  return (
    <Page
      title="Weekly briefing"
      description="Your actual activity from the last seven days."
    >
      <div className="grid sm:grid-cols-3 gap-4">
        {[
          [
            "Evidence added",
            data?.evidence.filter((e) => Date.parse(e.created_at) >= week)
              .length || 0,
          ],
          [
            "Assessments submitted",
            data?.attempts.filter(
              (a) => a.submitted_at && Date.parse(a.submitted_at) >= week,
            ).length || 0,
          ],
          [
            "Practice submissions",
            data?.practiceSubmissions.filter(
              (s) => Date.parse(s.created_at) >= week,
            ).length || 0,
          ],
        ].map(([label, n]) => (
          <div className={card} key={label}>
            <p>{label}</p>
            <strong className="text-3xl">{n}</strong>
          </div>
        ))}
      </div>
      <Publications kind="briefing" />
    </Page>
  );
}
export function FreshnessPage() {
  const { data } = useLearner();
  return (
    <Page
      title="Freshness"
      description="See when evidence was added. Age alone does not prove that a skill has decayed."
    >
      <div className="grid md:grid-cols-2 gap-4">
        {data?.evidence.map((e) => {
          const days = Math.max(
            0,
            Math.floor((Date.now() - Date.parse(e.created_at)) / 86400000),
          );
          return (
            <article className={card} key={e.id}>
              <h2 className="font-bold">{e.title}</h2>
              <strong className="text-3xl block my-3">{days} days</strong>
              <p className="text-sm">
                Since upload |{" "}
                {days >= 90
                  ? "Consider adding updated evidence"
                  : "Recently added evidence"}
              </p>
            </article>
          );
        })}
      </div>
    </Page>
  );
}
export function SettingsPage() {
  const { user, refresh } = useAuth();
  const { data, reload } = useLearner();
  const { setUserAvatar } = useNavigation();
  const op = useOperation();
  const [name, setName] = useState(user?.name || "");
  return (
    <Page title="Settings" description="Manage your saved profile.">
      {op.notice}
      <form
        className={`${card} space-y-4 max-w-xl`}
        onSubmit={(e) => {
          e.preventDefault();
          void op.run(async () => {
            await api("/profile", {
              method: "PATCH",
              body: JSON.stringify({ name }),
            });
            await refresh();
            await reload();
          });
        }}
      >
        <label className="block">
          Name
          <input
            required
            className={field}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <p className="text-sm">Email: {user?.email}</p>
        <p className="text-sm">
          Institution: {data?.institution || "Not selected"}. Contact your
          administrator to transfer.
        </p>
        <button className={button} disabled={op.busy}>
          Save profile
        </button>
      </form>
      <section className={card}>
        <h2 className="font-bold mb-4">Your avatar</h2>
        <div className="flex gap-4 flex-wrap">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              disabled={op.busy}
              aria-label={`Choose avatar ${n}`}
              onClick={() =>
                void op.run(async () => {
                  const avatar = `/avatars/avatar-${n}.png`;
                  await api("/profile", {
                    method: "PATCH",
                    body: JSON.stringify({ avatar }),
                  });
                  setUserAvatar(avatar);
                  await refresh();
                  await reload();
                })
              }
            >
              <img
                alt={`Avatar ${n}`}
                className="w-20 h-20 rounded-full"
                src={`/avatars/avatar-${n}.png`}
              />
            </button>
          ))}
        </div>
      </section>
    </Page>
  );
}
