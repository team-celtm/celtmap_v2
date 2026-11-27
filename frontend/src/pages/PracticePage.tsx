import { ClassroomPanel } from '../components/ui/ClassroomPanel';
import React, { useState, useMemo } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { EmployerProblem, getDimension } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { QuickPracticeToolsModal } from '../components/tools/QuickPracticeToolsModal';
import { uploadFile } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CeltmWriteEditor } from '../components/assessments/CeltmWriteEditor';
import { formatNum } from '../lib/format';

export const PracticePage: React.FC = () => {
  const { problems, solvedProblems, submitProblem, gaps, target } = useCapability();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<'all' | 'gaps' | 'short' | 'solved'>('gaps');
  const [selectedProblem, setSelectedProblem] = useState<EmployerProblem | null>(null);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [activePracticeTool, setActivePracticeTool] = useState<string | null>(null);
  const [submitTab, setSubmitTab] = useState<'writer' | 'link' | 'file'>('writer');
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEscapeKey(() => {
    if (isSubmitModalOpen) setIsSubmitModalOpen(false);
    if (activePracticeTool) setActivePracticeTool(null);
  }, Boolean(isSubmitModalOpen || activePracticeTool));

  // Top gap dimension
  const topGap = gaps.length > 0 ? gaps[0] : null;

  // Robust helper to check if a problem is solved by ID or Title
  const isProblemSolved = (p: EmployerProblem) => {
    const pid = String(p.id).toLowerCase();
    const pTitle = p.t.trim().toLowerCase();
    return solvedProblems.some((s) => {
      const str = String(s).toLowerCase();
      return str === pid || str === pTitle;
    });
  };

  // Filtered problems (Solved problems are moved to the 'solved' section and removed from active/pending)
  const displayedProblems = useMemo(() => {
    if (filter === 'solved') {
      return problems.filter(isProblemSolved);
    }
    const pending = problems.filter((p) => !isProblemSolved(p));
    if (filter === 'short') return pending.filter((p) => p.h <= 5);
    if (filter === 'gaps') {
      if (!topGap) return pending;
      const gapDimIds = gaps.map((g) => g.dim.id);
      return pending.filter((p) => gapDimIds.includes(p.dim) || (p.also && gapDimIds.includes(p.also)));
    }
    return pending;
  }, [problems, filter, solvedProblems, gaps, topGap]);

  // Priority-driven Hero problem: dynamically selects the highest-priority gap with an unsolved practice problem
  const { featuredProblem, featuredGap, isAllPracticeSolved } = useMemo(() => {
    // 1. Iterate through gaps in priority order (largest deficit gap first)
    for (const g of gaps) {
      const match = problems.find(
        (p) => !isProblemSolved(p) && (p.dim === g.dim.id || (p.also && p.also === g.dim.id))
      );
      if (match) {
        return { featuredProblem: match, featuredGap: g, isAllPracticeSolved: false };
      }
    }

    // 2. If all specific gap exercises are completed, find any remaining unsolved problem in the catalog
    const remaining = problems.filter((p) => !isProblemSolved(p));
    if (remaining.length > 0) {
      const remainingGap = gaps.find((g) => g.dim.id === remaining[0].dim) || null;
      return { featuredProblem: remaining[0], featuredGap: remainingGap, isAllPracticeSolved: false };
    }

    // 3. If ALL problems are completed:
    return {
      featuredProblem: null,
      featuredGap: null,
      isAllPracticeSolved: true,
    };
  }, [problems, gaps, solvedProblems]);

  const handleOpenSubmit = (prob: EmployerProblem) => {
    setSelectedProblem(prob);
    setSubmissionUrl('');
    setSubmitError('');
    setSubmissionNotes(
      '1. Users & Baseline:\nTarget Users: \nBaseline: \n\n2. Riskiest Assumption & Defense:\n\n3. Solution Architecture & Experiment:\nSetup: \nMechanism: \n\n4. Success & Guardrail Metrics:\nSuccess Metric: \nGuardrail Metric: '
    );
    setAttachedFile(null);
    setSubmitTab('writer');
    setSubmitSuccess(false);
    setIsSubmitModalOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (!selectedProblem || submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      let finalBody = submissionNotes.trim();
      let finalUrl = submissionUrl.trim();

      if (attachedFile) {
        const uploaded = await uploadFile(attachedFile);
        finalBody = `${finalBody}\n\n[Uploaded Artifact Attachment: ${attachedFile.name} (File ID: ${uploaded.id})]`;
      }

      if (!finalBody && !finalUrl) {
        throw new Error('Please enter your solution notes, attach a file, or provide a repository/demo URL.');
      }

      await submitProblem(selectedProblem.id, finalBody, finalUrl || undefined, selectedProblem.t);
      setSubmitSuccess(true);
      setIsSubmitModalOpen(false);
      setSubmissionNotes('');
      setSubmissionUrl('');
      setAttachedFile(null);
      showToast('Practice solution submitted successfully! Moved to Completed Work.');
    } catch(e) {
      setSubmitError(e instanceof Error ? e.message : 'Submission failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1680px] text-on-surface">
      <ClassroomPanel />
      {/* Solution Submission Spacious Modal & Writer */}
      <ModalPortal isOpen={Boolean(isSubmitModalOpen && selectedProblem)} onClose={() => setIsSubmitModalOpen(false)}>
        {isSubmitModalOpen && selectedProblem && (
          <div className="w-full max-w-4xl bg-surface-container rounded-[32px] border border-outline-variant/40 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-6 pr-5 sm:pr-7">
              {/* Top Modal Header */}
              <div className="flex items-start justify-between border-b border-outline-variant/30 pb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-mono text-[#7c3aed] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#7c3aed]/10 border border-[#7c3aed]/20">
                      {selectedProblem.org} · Capstone Challenge
                    </span>
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      {selectedProblem.h}h Estimated · Level {selectedProblem.d}
                    </span>
                  </div>
                  <h3 className="font-headline font-bold text-xl sm:text-2xl text-on-surface">
                    {selectedProblem.t}
                  </h3>
                </div>
                <button
                  onClick={() => setIsSubmitModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              {submitError && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                  {submitError}
                </div>
              )}

              {/* Rubric Criteria Bar */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider font-bold text-on-surface-variant">
                    Employer Passing Criteria Checklist
                  </span>
                  <span className="text-[11px] font-mono text-primary font-bold">
                    {selectedProblem.c.length} Verification Requirements
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
                  {selectedProblem.c.map((crit, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-on-surface">
                      <span className="material-symbols-outlined text-emerald-500 text-[16px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span className="leading-snug">{crit}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Writer / Link / Upload Mode Selector */}
              <div className="flex items-center gap-2 border-b border-outline-variant/20 pb-2">
                <button
                  type="button"
                  onClick={() => setSubmitTab('writer')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                    submitTab === 'writer'
                      ? 'bg-[#7c3aed] text-white shadow-xs'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">edit_note</span>
                  <span>Technical Defense Writer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubmitTab('link')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                    submitTab === 'link'
                      ? 'bg-[#7c3aed] text-white shadow-xs'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">link</span>
                  <span>Repository / Demo URL</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubmitTab('file')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                    submitTab === 'file'
                      ? 'bg-[#7c3aed] text-white shadow-xs'
                      : 'bg-surface-container-low text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">upload_file</span>
                  <span>Artifact / File Upload</span>
                </button>
              </div>

              {/* Content Panels based on Tab */}
              {submitTab === 'writer' && (
                <div className="flex flex-col gap-2">
                  <CeltmWriteEditor
                    initialContent={submissionNotes}
                    onChange={(val) => setSubmissionNotes(val)}
                    promptContext={selectedProblem.b || selectedProblem.con || selectedProblem.t}
                    title={`CELTM Write Practice — ${selectedProblem.t}`}
                    isSebMode={false}
                    placeholder="Document your architecture, implementation assumptions, trade-offs, and metrics..."
                  />
                  <span className="text-[11px] text-on-surface-variant">
                    Tip: Use the toolbar to structure your document. Run the AI Plagiarism Scan before submitting to ensure your technical defense meets academic standards.
                  </span>
                </div>
              )}

              {submitTab === 'link' && (
                <div className="flex flex-col gap-3 p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30">
                  <label className="text-xs font-bold text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[18px]">public</span>
                    <span>GitHub, LinkedIn, or Live Deployment URL</span>
                  </label>
                  <input
                    type="url"
                    value={submissionUrl}
                    onChange={(e) => setSubmissionUrl(e.target.value)}
                    placeholder="https://github.com/username, https://linkedin.com/in/username, or repository URL"
                    className="w-full h-11 px-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-mono text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50"
                  />
                  <p className="text-[11px] text-on-surface-variant">
                    Provide a public GitHub profile or repository, LinkedIn profile, Gist, or interactive deployment where instructors can review your artifacts, commits, and project proof.
                  </p>
                </div>
              )}

              {submitTab === 'file' && (
                <div className="flex flex-col gap-3 p-6 rounded-2xl bg-surface-container-low border-2 border-dashed border-outline-variant/40 items-center justify-center text-center">
                  <span className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[28px]">cloud_upload</span>
                  </span>
                  <div>
                    <h4 className="font-bold text-sm text-on-surface">Upload Verification Artifact</h4>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Upload Jupyter Notebooks (.ipynb), Python/TS code (.py, .ts), PDF documentation, or compressed archives (.zip) up to 25 MB.
                    </p>
                  </div>
                  <input
                    type="file"
                    id="practice-file-input"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setAttachedFile(e.target.files[0]);
                      }
                    }}
                  />
                  <label
                    htmlFor="practice-file-input"
                    className="px-5 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface cursor-pointer transition-all shadow-xs"
                  >
                    {attachedFile ? `Attached: ${attachedFile.name}` : 'Browse Files'}
                  </label>
                  {attachedFile && (
                    <div className="flex items-center gap-2 text-xs text-emerald-500 font-medium">
                      <span className="material-symbols-outlined text-[16px]">check_circle</span>
                      <span>{attachedFile.name} ({(attachedFile.size / 1024).toFixed(1)} KB) ready to upload</span>
                      <button
                        type="button"
                        onClick={() => setAttachedFile(null)}
                        className="text-on-surface-variant hover:text-rose-500 ml-2"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )}

              {submitSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs sm:text-sm font-semibold flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-[22px]">verified</span>
                  <span>Submission published successfully! Moved to Completed Work for faculty evaluation.</span>
                </div>
              )}

              {/* Bottom Footer Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-outline-variant/20">
                <div className="flex items-center gap-3 text-xs text-on-surface-variant font-mono">
                  <span>Status: Ready to submit</span>
                  {attachedFile && <span>• 1 File Attached</span>}
                  {submissionUrl && <span>• 1 Link Added</span>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsSubmitModalOpen(false)}
                    className="px-5 py-2.5 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmSubmit}
                    disabled={submitting || submitSuccess}
                    className="px-6 py-2.5 rounded-full bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-semibold shadow hover:scale-105 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {submitting ? 'sync' : 'publish'}
                    </span>
                    <span>{submitting ? 'Uploading & Saving...' : 'Publish Solution'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* TOP HEADER: Clean Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold uppercase tracking-wider mb-2">
            <span className="material-symbols-outlined text-[15px]">terminal</span>
            Section 10 · Practice
          </div>
          <h1 className="font-display-hero text-2xl sm:text-3xl font-bold text-on-surface tracking-tight leading-tight">
            Practice Ground
          </h1>
          <p className="font-body-md text-sm text-on-surface-variant mt-1 max-w-2xl">
            Practice your skill gaps. Your teacher reviews submitted work before it contributes to your passport.
          </p>
        </div>

        {/* Minimalist Quick Filters */}
        <div className="flex items-center gap-space-xs flex-wrap">
          <button
            onClick={() => setFilter('gaps')}
            className={`px-3.5 py-1.5 rounded-full font-label-caps text-xs font-semibold transition-all cursor-pointer ${
              filter === 'gaps'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            Aimed at gaps ({gaps.length})
          </button>
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-full font-label-caps text-xs font-semibold transition-all cursor-pointer ${
              filter === 'all'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            All (12)
          </button>
          <button
            onClick={() => setFilter('short')}
            className={`px-3.5 py-1.5 rounded-full font-label-caps text-xs font-semibold transition-all cursor-pointer ${
              filter === 'short'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            Under 6h
          </button>
          <button
            onClick={() => setFilter('solved')}
            className={`px-3.5 py-1.5 rounded-full font-label-caps text-xs font-semibold transition-all cursor-pointer ${
              filter === 'solved'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            Solved ({solvedProblems.length})
          </button>
        </div>
      </div>

      {/* QUICK PRACTICE TOOLS STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { id: 'Smart Notes', icon: 'description', label: 'Smart Notes', sub: 'Markdown scratchpad' },
          { id: 'Flashcard Drills', icon: 'style', label: 'Flashcards', sub: 'Spaced repetition' },
          { id: 'Code Sandbox', icon: 'code', label: 'Code Sandbox', sub: 'PyTorch 2.4 runtime' },
          { id: 'AI Doubt Room', icon: 'forum', label: 'AI Doubt Room', sub: 'Concept resolution' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActivePracticeTool(t.id)}
            className="p-3.5 rounded-2xl bg-surface-container-lowest dark:bg-[#121214] border border-outline-variant/30 hover:border-primary/50 text-left flex items-center gap-3 transition-all cursor-pointer shadow-xs"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold text-on-surface truncate">{t.label}</span>
              <span className="text-[10px] text-on-surface-variant truncate">{t.sub}</span>
            </div>
          </button>
        ))}
      </div>

      {/* PRACTICE TOOL MODAL */}
      <QuickPracticeToolsModal
        tool={activePracticeTool}
        isOpen={Boolean(activePracticeTool)}
        onClose={() => setActivePracticeTool(null)}
      />

      {/* ASYMMETRIC BENTO GRID HERO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg mb-space-xl items-stretch">
        {/* LEFT COLUMN: HERO FEATURED GAP PROBLEM (7 COLS) */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#7c3aed] via-[#6d28d9] to-[#4c1d95] text-white p-6 sm:p-8 relative overflow-hidden shadow-xl">
          <div className="absolute -right-12 -top-12 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />

          {isAllPracticeSolved || !featuredProblem ? (
            <div className="flex flex-col justify-between h-full gap-6">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-3.5 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider mb-4">
                  <span className="material-symbols-outlined text-[16px]">verified</span>
                  <span>All Practice Completed</span>
                </div>
                <h2 className="font-headline font-bold text-2xl sm:text-3xl text-white tracking-tight leading-snug">
                  Target Curriculum Mastery Achieved!
                </h2>
                <p className="text-sm text-purple-100 mt-3 leading-relaxed max-w-xl">
                  You have successfully completed and submitted all available practice challenges across your target capability dimensions. Your work has been recorded into your Skills Passport verification telemetry.
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 pt-4 border-t border-white/15">
                <span className="text-xs text-purple-200 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
                  <span>{solvedProblems.length} Problem Solutions Submitted</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFilter('solved')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#4c1d95] hover:bg-slate-100 font-bold text-xs shadow-md transition-all cursor-pointer"
                >
                  <span>Review Solved Work</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                {/* Top row badges */}
                <div className="flex items-center justify-between gap-space-md mb-4">
                  <div className="flex items-center gap-1.5 bg-black/25 px-3.5 py-1 rounded-full backdrop-blur-sm border border-white/10">
                    <span className="material-symbols-outlined text-[16px] text-amber-300">target</span>
                    <span className="font-label-caps text-[11px] uppercase tracking-wider font-bold">
                      {featuredGap
                        ? `Priority Top Gap: ${featuredGap.dim.n}`
                        : 'Priority Practice Challenge'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs font-bold">
                    <span className="px-2.5 py-0.5 rounded-full bg-black/30 text-white font-label-caps text-[10px] uppercase tracking-wider font-bold">
                      {featuredProblem.h}h Budget
                    </span>
                    <span>·</span>
                    <span className="text-amber-300">Level {featuredProblem.d}</span>
                  </div>
                </div>

                {/* Title & Organization */}
                <div className="mb-4">
                  <span className="font-mono text-xs uppercase tracking-wider text-purple-200 font-semibold block mb-1">
                    {featuredProblem.org}
                  </span>
                  <h2 className="font-headline-xl text-xl sm:text-2xl text-white tracking-tight leading-snug font-bold">
                    {featuredProblem.t}
                  </h2>
                  <p className="text-sm text-purple-100 mt-2 leading-relaxed">
                    {featuredProblem.b}
                  </p>
                </div>

                {/* Constraints Callout */}
                <div className="p-3.5 rounded-2xl bg-black/30 backdrop-blur-md border border-white/10 flex items-center justify-between gap-3 mb-6">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-amber-300 text-[20px]">warning</span>
                    <span className="text-xs text-white/90 font-medium">
                      <strong>Constraint:</strong> {featuredProblem.con}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom stats & Submit button */}
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/15">
                <div className="flex items-center gap-2 text-xs text-purple-200">
                  <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
                  <span>{featuredProblem.c.length} Passing Criteria Required</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenSubmit(featuredProblem)}
                  disabled={!featuredProblem.id}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white text-[#4c1d95] hover:bg-slate-100 font-headline-sm text-xs sm:text-sm font-bold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                >
                  <span>Submit Solution</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* RIGHT COLUMN: REASONING & TARGET PLATE READOUT (5 COLS) */}
        <div className="lg:col-span-5 flex flex-col justify-between">
          {/* Target Registration Sync */}
          <div className="p-6 rounded-3xl bg-surface-container-lowest border border-outline-variant/30 shadow-sm flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-3">
              <span className="font-label-caps text-[11px] uppercase tracking-wider text-on-surface-variant font-bold">
                Target Role Plate
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary dark:text-[#adc6ff] font-mono text-[11px] font-bold">
                {target.n}
              </span>
            </div>

            <div className="flex flex-col gap-2 my-2">
              <span className="text-xs text-on-surface-variant">
                Solving problems closes your measured-plate gap against the employer's bar:
              </span>
              <div className="space-y-1.5">
                {gaps.slice(0, 3).map((g) => (
                  <div key={g.dim.id} className="flex items-center justify-between p-2 rounded-xl bg-surface-container-low text-xs">
                    <span className="font-semibold text-on-surface">{g.dim.n}</span>
                    <span className="font-mono font-bold text-[#ff6b6b]">-{formatNum(g.gap)} pts gap</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 flex items-center justify-between text-xs text-on-surface-variant font-mono border-t border-outline-variant/20 mt-2">
              <span>Solved: {solvedProblems.length} of {problems.length || 16}</span>
              <span className="font-bold text-emerald-500">+{solvedProblems.length * 28} Total Evidence Pts</span>
            </div>
          </div>
        </div>
      </div>

      {/* MAJOR SECTION 2: EMPLOYER-CONTRIBUTED PROBLEMS & PRACTICE LAB */}
      <div className="flex flex-col gap-space-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
          <div>
            <h2 className="font-headline-lg text-lg sm:text-xl text-on-surface font-bold tracking-tight">
              {filter === 'solved' ? 'Completed Work & Verified Submissions' : 'Employer Problem Statements'}
            </h2>
            <span className="text-xs text-on-surface-variant">
              Showing {displayedProblems.length} {filter === 'solved' ? 'completed solutions' : 'active briefs'}
            </span>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 bg-surface-container-low p-1.5 rounded-full border border-outline-variant/30 flex-wrap shadow-xs">
            <button
              onClick={() => setFilter('gaps')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                filter === 'gaps'
                  ? 'bg-[#7c3aed] text-white shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Priority Gaps
            </button>
            <button
              onClick={() => setFilter('short')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                filter === 'short'
                  ? 'bg-[#7c3aed] text-white shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Short Sprints
            </button>
            <button
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#7c3aed] text-white shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All Available ({problems.filter(p => !solvedProblems.includes(p.id)).length})
            </button>
            <button
              onClick={() => setFilter('solved')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                filter === 'solved'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Completed ({solvedProblems.length})
            </button>
          </div>
        </div>

        {displayedProblems.length === 0 ? (
          <div className="p-8 rounded-3xl bg-surface-container-lowest border border-outline-variant/30 text-center flex flex-col items-center justify-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">task_alt</span>
            </span>
            <h3 className="font-headline font-bold text-lg text-on-surface">
              {filter === 'solved' ? 'No Completed Exercises Yet' : 'All Practice in this Category Completed!'}
            </h3>
            <p className="text-xs text-on-surface-variant max-w-md">
              {filter === 'solved'
                ? 'Submit your first practice exercise above to unlock faculty review and capability points.'
                : 'Great job! Check the Completed tab to review submitted work, or browse other categories.'}
            </p>
          </div>
        ) : (
          /* Bento Grid Matrix: 3 cols on desktop */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-md">
          {displayedProblems.map((prob) => {
            const isSolved = solvedProblems.includes(prob.id);
            const dimInfo = getDimension(prob.dim);
            return (
              <div
                key={prob.id}
                className="rounded-3xl bg-surface-container-lowest border border-outline-variant/30 p-6 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all group flex flex-col justify-between"
              >
                <div>
                  {/* Top badges */}
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-wider font-bold bg-[#7c3aed]/15 text-[#7c3aed]">
                      {dimInfo.s} · {dimInfo.n}
                    </span>
                    <span className="font-mono text-xs text-on-surface-variant font-bold">
                      {prob.h}h · Lvl {prob.d}
                    </span>
                  </div>

                  {/* Org & Title */}
                  <div className="mb-3">
                    <span className="font-mono text-[11px] text-on-surface-variant block mb-1">
                      {prob.org}
                    </span>
                    <h3 className="font-headline-md text-base sm:text-lg font-bold text-on-surface group-hover:text-[#7c3aed] transition-colors leading-snug">
                      {prob.t}
                    </h3>
                  </div>

                  {/* Brief summary */}
                  <p className="text-xs text-on-surface-variant leading-relaxed mb-4 line-clamp-3">
                    {prob.b}
                  </p>

                  {/* Criteria Preview */}
                  <div className="p-3 rounded-2xl bg-surface-container-low mb-4 flex flex-col gap-1.5 border border-outline-variant/20">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant font-bold">
                      Passing Criteria ({prob.c.length})
                    </span>
                    {prob.c.slice(0, 2).map((cText, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-[11px] text-on-surface leading-snug">
                        <span className="material-symbols-outlined text-[14px] text-emerald-500 shrink-0 mt-0.5">
                          check
                        </span>
                        <span className="line-clamp-1">{cText}</span>
                      </div>
                    ))}
                    {prob.c.length > 2 && (
                      <span className="text-[10px] font-mono text-on-surface-variant pl-5">
                        +{prob.c.length - 2} more criteria
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom action button */}
                <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {isSolved ? (
                      <span className="text-emerald-500 font-bold flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">verified</span>
                        Reviewed Work
                      </span>
                    ) : (
                      'Teacher reviewed'
                    )}
                  </span>
                  <button
                    onClick={() => handleOpenSubmit(prob)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1 ${
                      isSolved
                        ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25'
                        : 'bg-on-surface text-surface hover:bg-inverse-surface shadow-sm'
                    }`}
                  >
                    <span>{isSolved ? 'Review' : 'Submit'}</span>
                    <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        )}
      </div>
    </div>
  );
};
