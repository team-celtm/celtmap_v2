import { uploadFile, api } from '../../lib/api';
import React, { useState } from 'react';
import { useStaff, LearningMaterialItem } from '../../context/StaffContext';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from '../../components/ui/ModalPortal';

interface InstitutionMaterialsPageProps {
  isUploadModalOpen?: boolean;
  onCloseUploadModal?: () => void;
}

export const InstitutionMaterialsPage: React.FC<InstitutionMaterialsPageProps> = ({
  isUploadModalOpen = false,
  onCloseUploadModal,
}) => {
  const {
    staffUser,
    materials,
    recommendations,
    classes,
    portal,
    reload,
    addLearningMaterial,
    approveRecommendation,
    dismissRecommendation,
    replaceRecommendation,
  } = useStaff();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'library' | 'recommendations' | 'class-briefings'>('library');
  const [localUploadOpen, setLocalUploadOpen] = useState(false);
  const [selectedMaterialForPreview, setSelectedMaterialForPreview] = useState<LearningMaterialItem | null>(null);

  // Class Weekly Briefing state
  const [briefingModalOpen, setBriefingModalOpen] = useState(false);
  const [briefingClassId, setBriefingClassId] = useState('');
  const [briefingTitle, setBriefingTitle] = useState('');
  const [briefingDimension, setBriefingDimension] = useState('sys');
  const [briefingBody, setBriefingBody] = useState('');
  const [briefingUrl, setBriefingUrl] = useState('');
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [briefingError, setBriefingError] = useState('');

  const briefingsList = (portal?.publications || []).filter((p: any) => p.kind === 'briefing');

  const handleCreateBriefing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!briefingTitle.trim() || !briefingBody.trim()) return;
    setBriefingBusy(true);
    setBriefingError('');
    try {
      await api('/staff/publications', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'briefing',
          title: briefingTitle.trim(),
          body: briefingBody.trim(),
          url: briefingUrl.trim() || undefined,
          classId: briefingClassId || undefined,
          dimension: briefingDimension || undefined,
        }),
      });
      setBriefingTitle('');
      setBriefingBody('');
      setBriefingUrl('');
      setBriefingModalOpen(false);
      showToast('Class Weekly Briefing published successfully!');
      await reload();
    } catch (err) {
      setBriefingError((err as Error).message);
    } finally {
      setBriefingBusy(false);
    }
  };

  const handleDeleteBriefing = async (pid: string) => {
    if (!confirm('Are you sure you want to delete this weekly briefing?')) return;
    try {
      await api(`/staff/publications/${pid}`, { method: 'DELETE' });
      showToast('Weekly briefing removed.');
      await reload();
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  // Replacement modal state
  const [replacingRecId, setReplacingRecId] = useState<string | null>(null);

  // Upload form state
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<'pdf' | 'notebook' | 'slides' | 'link'>('pdf');
  const [targetSkill, setTargetSkill] = useState('');
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [effort, setEffort] = useState('45 mins');
  const [selectedClassId, setSelectedClassId] = useState('');

  const [resourceUrl, setResourceUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const pendingRecs = recommendations.filter((r) => r.status === 'pending');

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setBusy(true); setFormError('');
    try {
    const uploaded=file ? await uploadFile(file) : undefined;
    await addLearningMaterial({
      title,
      format,
      targetSkill,
      topic,
      level,
      estimatedEffort: effort,
      sharedClassIds: [selectedClassId || classes[0]?.id || ''],
      url: uploaded ? undefined : resourceUrl, fileId: uploaded?.id,
      fileSize: uploaded ? String(uploaded.size) : undefined,
      authorName: staffUser.name,
    });

    setTitle('');
    setLocalUploadOpen(false);
    if (onCloseUploadModal) onCloseUploadModal();
    setResourceUrl(''); setFile(null);
    showToast('Learning material uploaded and published successfully!');
    } catch(e) {setFormError(e instanceof Error ? e.message : 'Unable to save');} finally {setBusy(false);}
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Learning Materials Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Curated Curriculum Vault
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-purple-300 animate-pulse" />
              <span className="text-purple-200 text-xs font-mono">
                {materials.length} Materials · {pendingRecs.length} Remedials Pending
              </span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Learning Materials & Recommendations
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              Publish notes, slides, and notebooks tagged by skill. Approve targeted remedial recommendations triggered by completed evaluations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start md:self-auto">
            <button
              onClick={() => { setActiveTab('class-briefings'); setBriefingModalOpen(true); }}
              className="px-4 py-2.5 rounded-full bg-purple-500/30 hover:bg-purple-500/40 text-white border border-purple-300/30 font-semibold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">campaign</span>
              <span>Publish Weekly Briefing</span>
            </button>
            <button
              onClick={() => setLocalUploadOpen(true)}
              className="px-5 py-2.5 rounded-full bg-white text-purple-950 font-bold text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Upload New Material</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Main Two Tabs: Library · Recommendations */}
      <div className="flex items-center gap-2 border-b border-outline-variant/20 text-xs pb-1">
        <button
          onClick={() => setActiveTab('library')}
          className={`flex items-center gap-2 py-2.5 px-4 rounded-full font-semibold transition-all cursor-pointer ${
            activeTab === 'library'
              ? 'bg-purple-600 text-white font-bold shadow-xs'
              : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">menu_book</span>
          <span>Institution Library</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container font-bold text-on-surface-variant">
            {materials.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('recommendations')}
          className={`flex items-center gap-2 py-2.5 px-4 rounded-full font-semibold transition-all cursor-pointer ${
            activeTab === 'recommendations'
              ? 'bg-purple-600 text-white font-bold shadow-xs'
              : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">recommend</span>
          <span>Evaluation Recommendation Queue</span>
          {pendingRecs.length > 0 && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-bold">
              {pendingRecs.length} Actionable
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('class-briefings')}
          className={`flex items-center gap-2 py-2.5 px-4 rounded-full font-semibold transition-all cursor-pointer ${
            activeTab === 'class-briefings'
              ? 'bg-purple-600 text-white font-bold shadow-xs'
              : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">campaign</span>
          <span>Class Weekly Briefings</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container font-bold text-on-surface-variant">
            {briefingsList.length}
          </span>
        </button>
      </div>

      {/* TAB 1: LIBRARY */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {materials.map((mat) => (
              <div
                key={mat.id}
                className="p-6 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex flex-col justify-between gap-4 hover:border-purple-600/40 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-mono text-[10px] font-bold uppercase">
                      {mat.format}
                    </span>
                    <span className="text-xs font-mono text-on-surface-variant">{mat.level}</span>
                  </div>

                  <h3 className="font-display font-bold text-base text-on-surface leading-snug">{mat.title}</h3>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-1.5 text-purple-600 dark:text-purple-400 font-semibold">
                      <span className="material-symbols-outlined text-[16px]">target</span>
                      <span>Target Skill: {mat.targetSkill}</span>
                    </div>
                    <div className="text-on-surface-variant text-[11px]">Topic: {mat.topic}</div>
                    <div className="text-on-surface-variant font-mono text-[11px]">Effort: {mat.estimatedEffort}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between gap-2">
                  <button
                    onClick={() => setSelectedMaterialForPreview(mat)}
                    className="flex-1 py-2 px-3 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface transition-colors cursor-pointer text-center"
                  >
                    View Details
                  </button>
                  <span className="flex-1 text-center text-xs text-on-surface-variant">Shared with {mat.sharedClassIds.map(id=>classes.find(c=>c.id===id)?.name || 'class').join(', ')}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      

      {/* TAB 2: RECOMMENDATIONS QUEUE (Evaluation -> Identify Gap -> Select Material -> Approve) */}
      {activeTab === 'recommendations' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 text-xs space-y-1">
            <span className="font-bold text-on-surface flex items-center gap-1.5">
              <span className="material-symbols-outlined text-purple-600 text-[18px]">info</span>
              <span>Closed-Loop Evaluation Guidance Trigger</span>
            </span>
            <p className="text-on-surface-variant leading-relaxed">
              These recommendations were generated directly from completed assessment and assignment evaluations. Once approved, the target material immediately appears in the learner’s personalized Roadmap and Practice Lab.
            </p>
          </div>

          <div className="space-y-3">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className={`p-5 rounded-[2.5rem] border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5 transition-all ${
                  rec.status === 'approved'
                    ? 'bg-emerald-500/5 border-emerald-500/30'
                    : rec.status === 'dismissed'
                    ? 'bg-surface-container-low opacity-60 border-outline-variant/20'
                    : 'bg-surface-container-lowest dark:bg-[#121215] border-outline-variant/30'
                }`}
              >
                {/* Left: Student & Reason */}
                <div className="flex items-start gap-4 min-w-0">
                  <img src={rec.studentAvatar} alt={rec.studentName} className="w-12 h-12 rounded-full object-cover shrink-0 ring-2 ring-purple-600/20" />
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-on-surface">{rec.studentName}</span>
                      <span className="text-[11px] font-mono text-on-surface-variant">({rec.className})</span>
                      {rec.status === 'approved' && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-mono text-[10px] font-bold uppercase">
                          ✓ Approved to Roadmap
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-rose-500">
                      Identified Gap: {rec.identifiedGap}
                    </span>
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      <strong>Evaluation Trigger:</strong> {rec.reason}
                    </p>
                  </div>
                </div>

                {/* Center: Recommended Material Card */}
                <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-1 text-xs md:max-w-xs shrink-0">
                  <span className="text-[10px] font-mono uppercase font-bold text-primary">Suggested Resource:</span>
                  <span className="font-bold text-on-surface line-clamp-1">{rec.materialTitle}</span>
                  <span className="text-[11px] text-on-surface-variant font-mono">Format: {rec.materialFormat.toUpperCase()}</span>
                </div>

                {/* Right: Actions (Approve, Replace, Dismiss) */}
                {rec.status === 'pending' ? (
                  <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
                    <button
                      onClick={() => setReplacingRecId(rec.id)}
                      className="px-3.5 py-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface transition-colors cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      onClick={() => dismissRecommendation(rec.id)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-on-surface-variant hover:text-rose-500 transition-colors cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      onClick={() => approveRecommendation(rec.id)}
                      className="px-4 py-1.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                    >
                      Approve Recommendation
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-mono text-on-surface-variant font-semibold">
                    {rec.status === 'approved' ? 'Active in Learner Roadmap' : 'Dismissed by Faculty'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CLASS WEEKLY BRIEFINGS */}
      {activeTab === 'class-briefings' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-surface-container-low border border-outline-variant/30">
            <div>
              <h3 className="font-headline font-bold text-lg text-on-surface">
                Class Weekly Briefings
              </h3>
              <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                Publish weekly technical briefings, invariant updates, and core objectives targeted directly to students in your cohort.
              </p>
            </div>
            <button
              onClick={() => {
                setBriefingClassId(classes[0]?.id || '');
                setBriefingModalOpen(true);
              }}
              className="px-5 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Publish Class Briefing</span>
            </button>
          </div>

          {briefingsList.length === 0 ? (
            <div className="p-12 rounded-3xl bg-surface-container-low text-center text-xs text-on-surface-variant border border-outline-variant/20 space-y-2">
              <span className="material-symbols-outlined text-[36px] text-on-surface-variant/40 block">campaign</span>
              <p className="font-semibold text-sm text-on-surface">No class briefings published yet</p>
              <p className="text-on-surface-variant max-w-md mx-auto">
                Click &quot;Publish Class Briefing&quot; above to post weekly technical objectives and reading updates to your students.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {briefingsList.map((b: any) => (
                <div
                  key={b.id}
                  className="p-6 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex flex-col justify-between gap-4 hover:border-purple-600/40 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-mono text-[10px] font-bold uppercase">
                        {b.class_name ? `Class · ${b.class_name}` : 'Institution-wide'}
                      </span>
                      {b.dimension && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          {b.dimension.toUpperCase()}
                        </span>
                      )}
                    </div>

                    <h4 className="font-headline font-bold text-base text-on-surface leading-snug">
                      {b.title}
                    </h4>

                    <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed">
                      {b.body}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-xs text-on-surface-variant">
                    <span className="font-mono text-[10px]">
                      {new Date(b.created_at).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-2">
                      {b.url && (
                        <a
                          href={b.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-purple-600 dark:text-purple-400 font-bold text-xs hover:underline flex items-center gap-0.5"
                        >
                          <span>Link</span>
                          <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                        </a>
                      )}
                      <button
                        onClick={() => handleDeleteBriefing(b.id)}
                        className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PUBLISH CLASS WEEKLY BRIEFING MODAL */}
      <ModalPortal isOpen={briefingModalOpen} onClose={() => setBriefingModalOpen(false)}>
        <div className="w-full max-w-lg max-h-[90vh] overflow-hidden bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col text-xs font-sans">
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-purple-600 text-[22px]">campaign</span>
                <h3 className="font-headline font-bold text-lg text-on-surface">
                  Publish Class Weekly Briefing
                </h3>
              </div>
              <button
                onClick={() => setBriefingModalOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {briefingError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold">
                {briefingError}
              </div>
            )}

            <form onSubmit={handleCreateBriefing} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-on-surface">Target Class / Cohort</label>
                <select
                  value={briefingClassId}
                  onChange={(e) => setBriefingClassId(e.target.value)}
                  className="w-full p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 cursor-pointer"
                >
                  <option value="">Institution-wide (All Students)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-on-surface">Briefing Headline / Title</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={200}
                  placeholder="e.g. Week 4: KV Cache Memory Management & Quantization Invariants"
                  value={briefingTitle}
                  onChange={(e) => setBriefingTitle(e.target.value)}
                  className="w-full p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-on-surface">Capability Dimension</label>
                  <select
                    value={briefingDimension}
                    onChange={(e) => setBriefingDimension(e.target.value)}
                    className="w-full p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 cursor-pointer"
                  >
                    <option value="sys">Systems & Engineering Craft (SYS)</option>
                    <option value="ai">Applied AI Fluency (AIF)</option>
                    <option value="dat">Data Reasoning (DAT)</option>
                    <option value="fra">Problem Framing (FRA)</option>
                    <option value="com">Communication & Influence (COM)</option>
                    <option value="del">Delivery & Ownership (DEL)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-on-surface">
                    Resource / Paper URL <span className="text-on-surface-variant font-normal">(optional)</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={briefingUrl}
                    onChange={(e) => setBriefingUrl(e.target.value)}
                    className="w-full p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs font-mono focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-on-surface">Briefing Content & Invariants</label>
                <textarea
                  required
                  minLength={10}
                  maxLength={10000}
                  rows={5}
                  placeholder="Provide core takeaways, technical updates, common pitfalls, and requirements for your students this week..."
                  value={briefingBody}
                  onChange={(e) => setBriefingBody(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 leading-relaxed placeholder:text-on-surface-variant/40"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setBriefingModalOpen(false)}
                  className="px-4 py-2 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={briefingBusy}
                  className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-50"
                >
                  {briefingBusy ? 'Publishing...' : 'Publish Briefing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </ModalPortal>

      {/* 3. UPLOAD MATERIAL MODAL */}
      <ModalPortal
        isOpen={localUploadOpen || isUploadModalOpen}
        onClose={() => {
          setLocalUploadOpen(false);
          if (onCloseUploadModal) onCloseUploadModal();
        }}
      >
        <div className="w-full max-w-lg max-h-[90vh] overflow-hidden bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col text-xs">
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-purple-600 text-[22px]">upload_file</span>
              <h3 className="font-headline font-bold text-lg text-on-surface">Upload Learning Material</h3>
            </div>
            <button
              onClick={() => {
                setLocalUploadOpen(false);
                if (onCloseUploadModal) onCloseUploadModal();
              }}
              className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <form onSubmit={handleUploadSubmit} className="space-y-4">
            {formError && <p role="alert" className="text-red-500">{formError}</p>}
            <label className="block">Class<select required value={selectedClassId || classes[0]?.id || ''} onChange={e=>setSelectedClassId(e.target.value)} className="w-full p-3 rounded-xl bg-surface-container">{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="block">Resource URL<input type="url" required={!file} value={resourceUrl} onChange={e=>setResourceUrl(e.target.value)} className="w-full p-3 rounded-xl bg-surface-container" /></label>
            <label className="block">Or upload a file (maximum 10 MB)<input type="file" onChange={e=>setFile(e.target.files?.[0] || null)} className="w-full p-3" /></label>
            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Material Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Distributed Training with PyTorch FSDP"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Material Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as typeof format)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                >
                  <option value="pdf">PDF Document</option>
                  <option value="notebook">Jupyter Notebook</option>
                  <option value="slides">Presentation Slides</option>
                  <option value="link">External Web Resource</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Target Skill Tag</label>
                <input
                  type="text"
                  value={targetSkill}
                  onChange={(e) => setTargetSkill(e.target.value)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Curriculum Level</label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as typeof level)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Estimated Effort</label>
                <input
                  type="text"
                  value={effort}
                  onChange={(e) => setEffort(e.target.value)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface font-mono"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Topic Description</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Memory Sharding & Parallel Tensors"
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant/20">
              <button
                type="button"
                onClick={() => {
                  setLocalUploadOpen(false);
                  if (onCloseUploadModal) onCloseUploadModal();
                }}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit" disabled={busy || !classes.length}
                className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs cursor-pointer"
              >
                Add to Institution Vault
              </button>
            </div>
          </form>
          </div>
        </div>
      </ModalPortal>

      <ModalPortal isOpen={!!selectedMaterialForPreview} onClose={()=>setSelectedMaterialForPreview(null)}>
        {selectedMaterialForPreview && <div className="p-6 bg-surface-container-lowest rounded-3xl max-w-lg space-y-4">
          <h3 className="font-bold text-lg">{selectedMaterialForPreview.title}</h3><p>{selectedMaterialForPreview.topic}</p>
          <a href={selectedMaterialForPreview.url} target="_blank" rel="noreferrer" className="text-purple-600 underline">Open learning material</a>
          <button className="block" onClick={()=>setSelectedMaterialForPreview(null)}>Close</button>
        </div>}
      </ModalPortal>
      {/* 4. REPLACE RECOMMENDATION PICKER MODAL */}
      <ModalPortal isOpen={Boolean(replacingRecId)} onClose={() => setReplacingRecId(null)}>
        {replacingRecId && (
          <div className="w-full max-w-lg max-h-[90vh] overflow-hidden bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col text-xs">
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4 pr-5">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <h3 className="font-headline font-bold text-base text-on-surface">Select Alternative Resource</h3>
              <button
                onClick={() => setReplacingRecId(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {materials.filter(mat=>{const rec=recommendations.find(r=>r.id===replacingRecId);return rec && mat.targetSkill===rec.targetSkill && mat.sharedClassIds.includes(rec.classId);}).map((mat) => (
                <div
                  key={mat.id}
                  onClick={() => {
                    replaceRecommendation(replacingRecId, mat.id);
                    setReplacingRecId(null);
                  }}
                  className="p-3.5 rounded-2xl bg-surface-container-low hover:bg-purple-600/10 border border-outline-variant/20 cursor-pointer flex items-center justify-between transition-colors"
                >
                  <div className="flex flex-col">
                    <span className="font-bold text-on-surface">{mat.title}</span>
                    <span className="text-[11px] text-on-surface-variant">
                      {mat.format.toUpperCase()} · Skill: {mat.targetSkill}
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-primary text-[20px]">swap_horiz</span>
                </div>
              ))}
            </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
