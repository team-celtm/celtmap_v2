import { api, uploadFile } from '../lib/api';
import { useLearner } from '../context/LearnerContext';
import { useToast } from '../context/ToastContext';
import React, { useState, useRef } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { Dimension, DIMS, getDimension, Artifact } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';

export const EvidenceIntakePage: React.FC = () => {
  const { artifacts, removeArtifact, target } = useCapability();
  const { showToast } = useToast();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [evidenceType, setEvidenceType] = useState<'github' | 'linkedin' | 'cert' | 'paper'>('github');
  const [urlInput, setUrlInput] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedDim, setSelectedDim] = useState<Dimension['id']>('sys');
  const [estimatedPts, setEstimatedPts] = useState(25);

  const { reload } = useLearner();
  const [goal,setGoal] = useState(target.id ? target.n : '');
  const [goalNote,setGoalNote] = useState('');
  const savedGoal = useRef(target.id ? target.n : '');
  const fileInput = useRef<HTMLInputElement>(null);
  const [goalBusy,setGoalBusy] = useState(false);
  const saveGoal = async () => {
    if(!goal.trim()) throw new Error('Tell us what you would like to become.');
    if(goal.trim()===savedGoal.current)return;
    setGoalBusy(true);
    try {const result=await api<{goal:string;note:string;corrected:boolean}>('/career-goal',{method:'POST',body:JSON.stringify({text:goal.trim()})});setGoal(result.goal);savedGoal.current=result.goal;setGoalNote((result.corrected ? `Understood as ?${result.goal}?. ` : '')+result.note);}
    finally {setGoalBusy(false);}
  };
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);

  // Resume upload state machine (idle -> uploading -> parsing -> success -> error)
  const [resumeState, setResumeState] = useState<'idle' | 'uploading' | 'parsing' | 'success' | 'error'>('idle');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  useEscapeKey(() => setIsAddModalOpen(false), isAddModalOpen);

  const handleSimulateResumeUpload = async (file: File) => {
    if (saving) return;
    setUploadedFileName(file.name);setError('');
    if (!goal.trim()) { setError('Tell us your career goal below before uploading.');setResumeState('error');return; }
    if(!/\.(pdf|docx|txt)$/i.test(file.name)||file.size>10*1024*1024){setError('Choose a PDF, DOCX or TXT file up to 10 MB.');setResumeState('error');return;}
    setSaving(true);setResumeState('uploading');
    try {
      await saveGoal();
      const uploaded = await uploadFile(file);
      setResumeState('parsing');
      await api('/evidence',{method:'POST',body:JSON.stringify({kind:'resume',title:file.name,fileId:uploaded.id})});
      setResumeState('success');void reload().catch(()=>setGoalNote('Evidence saved. Refresh the dashboard to load the latest data.'));
    } catch(e) {setError(e instanceof Error?e.message:'Unable to save evidence');setResumeState('error');}
    finally {setSaving(false);}
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSimulateResumeUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSimulateResumeUpload(e.target.files[0]);
      e.target.value='';
    }
  };

  const handleCreateEvidence = async (e: React.FormEvent) => {
    e.preventDefault(); if (saving) return;
    setError(''); setSaving(true);
    try {
      await saveGoal();
      let urlToSend: string | undefined = undefined;
      let bodyToSend = description.trim();

      if (evidenceType === 'github' || evidenceType === 'linkedin') {
        let link = (urlInput.trim() || description.trim());
        if (link && !/^https?:\/\//i.test(link)) {
          link = 'https://' + link;
        }
        urlToSend = link || undefined;
      } else {
        const link = /^https?:\/\//i.test(description.trim()) ? description.trim() : undefined;
        if (link) {
          urlToSend = link;
          bodyToSend = '';
        }
      }

      await api('/evidence', {
        method: 'POST',
        body: JSON.stringify({
          kind: evidenceType === 'github' ? 'github' : evidenceType === 'linkedin' ? 'linkedin' : evidenceType === 'cert' ? 'certificate' : 'project',
          title: title.trim(),
          body: bodyToSend,
          url: urlToSend,
        }),
      });
      setTitle('');
      setDescription('');
      setUrlInput('');
      setIsAddModalOpen(false);
      showToast('Supporting evidence submitted successfully!');
      void reload().catch(() => {});
    } catch(e) {
      setError(e instanceof Error ? e.message : 'Unable to save evidence');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* ADD EVIDENCE MODAL */}
      <ModalPortal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)}>
        {isAddModalOpen && (
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121215] rounded-[32px] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">upload_file</span>
                </span>
                <h3 className="font-headline font-bold text-lg text-on-surface">Add Supporting Evidence</h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateEvidence} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-on-surface">Evidence Category</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'github', label: 'GitHub Profile / Repo' },
                    { id: 'linkedin', label: 'LinkedIn Profile' },
                    { id: 'cert', label: 'Certificate' },
                    { id: 'paper', label: 'Project / Report' },
                  ].map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => {
                        setEvidenceType(t.id as any);
                        if (!title) {
                          if (t.id === 'github') setTitle('GitHub Activity & Repositories');
                          if (t.id === 'linkedin') setTitle('LinkedIn Profile & Credentials');
                        }
                      }}
                      className={`p-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-center ${
                        evidenceType === t.id
                          ? 'bg-primary text-white border-primary shadow-xs'
                          : 'bg-surface-container-low border-outline-variant/30 text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-on-surface">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. GitHub Profile / Repos or Distributed KV-Store in Go"
                  className="px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {(evidenceType === 'github' || evidenceType === 'linkedin') && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-on-surface">
                    {evidenceType === 'github' ? 'GitHub URL (Profile or Repo)' : 'LinkedIn Profile URL'}
                  </label>
                  <input
                    type="text"
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder={
                      evidenceType === 'github'
                        ? 'github.com/username or github.com/username/project'
                        : 'linkedin.com/in/username'
                    }
                    className="px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <span className="text-[11px] text-on-surface-variant">
                    {evidenceType === 'github'
                      ? 'You can add your general profile link (e.g. github.com/yourhandle) or any public project repository link for automatic metadata scanning.'
                      : 'Add your LinkedIn public profile link (e.g. linkedin.com/in/yourhandle) for career credential scanning.'}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-on-surface">
                  {evidenceType === 'github' || evidenceType === 'linkedin'
                    ? 'Additional Notes / Highlights (Optional)'
                    : 'Description / Evidence URL'}
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    evidenceType === 'github' || evidenceType === 'linkedin'
                      ? 'Highlight key repositories, technical stacks, or achievements...'
                      : 'URL to live demo, repository, or summary of verified work'
                  }
                  className="px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-on-surface">Targeted Dimension</label>
                  <select
                    value={selectedDim}
                    onChange={(e) => setSelectedDim(e.target.value as any)}
                    className="px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {DIMS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.s} · {d.n}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-on-surface">Scoring</label>
                  <input
                    type="text" readOnly value="Calculated by CELTM"
                    className="px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={saving}
                  className="px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md transition-all cursor-pointer"
                >
                  {saving && <span aria-hidden="true" className="inline-block mr-2 w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"/>}{saving ? (goalBusy ? 'Understanding goal...' : 'Saving...') : 'Submit for Intake'}
                </button>
              </div>
            </form>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* HEADER: Bento-styled with Orange & Blue */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 pt-2">
        <div className="flex flex-col gap-2 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[11px] font-bold tracking-wider uppercase">
              Section 01 · Signal Intake
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
            <span className="text-on-surface-variant font-mono text-xs">
              Direct Proof Submission
            </span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl text-on-surface tracking-tight leading-tight">
            Evidence Intake
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
            Ingest resumes, certificates, and code repositories into verified CELTM capability signals. Everything starts with measurable evidence.
          </p>
        </div>

        {/* Action Button */}
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0 self-start md:self-auto"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>Add Evidence</span>
        </button>
      </div>

      {/* BENTO GRID: Resume Parser + Quick Ingestion Chips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8 items-stretch">
        {/* Left 8 Cols: Interactive Drag & Drop Resume Parser Bento */}
        <div
          role="button" tabIndex={saving ? -1 : 0} aria-label="Upload resume" aria-busy={saving} aria-disabled={saving}
          onClick={()=>{if(!saving)fileInput.current?.click();}}
          onKeyDown={e=>{if(e.target===e.currentTarget && (e.key==='Enter'||e.key===' ')){e.preventDefault();if(!saving)fileInput.current?.click();}}}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="lg:col-span-8 rounded-[32px] bg-gradient-to-br from-blue-900/20 via-surface-container-low to-surface-container-lowest dark:from-[#0f172a] dark:to-[#121217] border-2 border-dashed border-blue-500/40 p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-xs relative overflow-hidden cursor-pointer focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <span className="material-symbols-outlined text-[26px]">upload_file</span>
              </span>
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface">
                  Drag & Drop Resume or Career Portfolio
                </h3>
                <span className="text-xs text-on-surface-variant font-mono">
                  Accepts PDF, DOCX, TXT, JSON · Automatic two-plate signal parsing
                </span>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 font-mono text-[10px] font-bold uppercase tracking-wider shrink-0">
              ⚡ Instant Evaluation
            </span>
          </div>

          <input ref={fileInput} type="file" accept=".pdf,.docx,.txt" onChange={handleFileInput} onClick={e=>e.stopPropagation()} className="hidden" disabled={saving}/>
          {/* Upload Machine State Display */}
          <div className="py-6 flex flex-col items-center justify-center text-center" role="status" aria-live="polite">
            {(resumeState === 'idle' || resumeState === 'error') && (
              <div className="flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-[32px]">cloud_upload</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-sm font-semibold text-on-surface">
                    Drop your resume here, or{' '}
                    <span className="text-blue-600 dark:text-blue-400 underline">browse local files</span>
                  </span>
                  <span className="text-xs text-on-surface-variant mt-1">
                    Click anywhere in this box or drop a file to add your resume.
                  </span>
                </div>
              </div>
            )}

            {resumeState === 'uploading' && (
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
                <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                  {goalBusy ? 'Understanding your career goal...' : `Uploading ${uploadedFileName}...`}
                </span>
              </div>
            )}

            {resumeState === 'parsing' && (
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full border-4 border-orange-500 border-t-transparent animate-spin" />
                <span className="text-xs font-mono font-bold text-orange-600 dark:text-orange-400">
                  Extracting your evidence...
                </span>
              </div>
            )}

            {resumeState === 'success' && (
              <div className="flex flex-col items-center gap-2">
                <span className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[28px]">check_circle</span>
                </span>
                <span className="text-sm font-bold text-on-surface">
                  {uploadedFileName} Successfully Extracted
                </span>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  Evidence saved. Your dashboard is updating.
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 pt-4 border-t border-outline-variant/15 text-xs text-on-surface-variant">
            <div className="flex-1 min-w-0 space-y-2 cursor-default" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
              <label className="block font-semibold">What would you like to become?
                <input aria-label="Career goal" type="text" maxLength={240} value={goal} disabled={saving} onChange={e=>{setGoal(e.target.value);setGoalNote('');}} placeholder="e.g. I want to become a robotics engineer" className="mt-2 w-full px-4 py-3 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-on-surface focus:ring-2 focus:ring-blue-500"/>
              </label>
              <p className="text-xs">Use your own words. We'll help correct spelling while keeping your intended goal.</p>
              {goalNote && <p role="status">{goalNote}</p>}{error && <p role="alert" className="text-red-600">{error}</p>}
            </div>
            <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
              PDF, DOCX or TXT • Up to 10 MB
            </span>
          </div>
        </div>

        {/* Right 4 Cols: Quick Intake Methods */}
        <div className="lg:col-span-4 rounded-[32px] bg-surface-container-low border border-outline-variant/30 p-6 sm:p-7 flex flex-col justify-between shadow-xs">
          <div>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block mb-1">
              Alternative Signal Inputs
            </span>
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Direct Proof Channels
            </h3>
            <p className="text-xs text-on-surface-variant mt-1">
              Add independent proof for faster capability promotion.
            </p>

            <div className="flex flex-col gap-2.5 mt-5">
              <div
                onClick={() => setIsAddModalOpen(true)}
                className="p-3.5 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20 hover:border-blue-500/40 transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono font-bold">
                    GH
                  </span>
                  <div>
                    <span className="text-xs font-bold text-on-surface block group-hover:text-blue-600 transition-colors">
                      GitHub Codebase
                    </span>
                    <span className="text-[10px] text-on-surface-variant">Commits & PR proof</span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </div>

              <div
                onClick={() => setIsAddModalOpen(true)}
                className="p-3.5 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20 hover:border-orange-500/40 transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center font-mono font-bold">
                    UN
                  </span>
                  <div>
                    <span className="text-xs font-bold text-on-surface block group-hover:text-orange-600 transition-colors">
                      University Transcript
                    </span>
                    <span className="text-[10px] text-on-surface-variant">Grades & checkpoints</span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </div>

              <div
                onClick={() => setIsAddModalOpen(true)}
                className="p-3.5 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20 hover:border-purple-500/40 transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-mono font-bold">
                    PR
                  </span>
                  <div>
                    <span className="text-xs font-bold text-on-surface block group-hover:text-purple-600 transition-colors">
                      Project Demo URL
                    </span>
                    <span className="text-[10px] text-on-surface-variant">Live deployment proof</span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-outline-variant/20 text-center">
            <span className="text-[11px] text-on-surface-variant font-mono">
              Uploads remain private to your account and authorized institution staff
            </span>
          </div>
        </div>
      </div>

      {/* VERIFIED EVIDENCE DOSSIER BENTO */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-headline font-bold text-xl text-on-surface tracking-tight">
              Ingested Evidence Artifacts
            </h3>
            <span className="text-xs text-on-surface-variant">
              Live signals currently contributing to your capability plate readings.
            </span>
          </div>
          <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
            {artifacts.length} Active Records
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {artifacts.map((a, i) => (
            <div
              key={a.id || i}
              className="p-5 sm:p-6 rounded-[28px] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[10px] font-bold uppercase">
                      {a.ico}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>{a.score ?? 90}% ATS Match · Evaluated</span>
                    </span>
                  </div>
                  <button
                    onClick={() => void removeArtifact(a.id || '').catch(e=>setError(e.message))}
                    className="w-7 h-7 rounded-full bg-surface-container hover:bg-red-500/10 hover:text-red-500 text-on-surface-variant flex items-center justify-center transition-colors cursor-pointer"
                    title="Remove artifact"
                  >
                    <span className="material-symbols-outlined text-[15px]">delete</span>
                  </button>
                </div>

                <h4 className="font-headline font-bold text-base text-on-surface leading-snug">
                  {a.t}
                </h4>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {a.m}
                </p>

                {/* ATS 4-Pillar Breakdown Preview */}
                {a.ats_breakdown && (
                  <div className="grid grid-cols-4 gap-1.5 p-2 rounded-xl bg-surface-container-low dark:bg-white/5 border border-outline-variant/15 text-[10px] font-mono">
                    <div className="text-center">
                      <span className="text-on-surface-variant block text-[9px]">Tech</span>
                      <strong className="text-purple-600 dark:text-purple-400">{a.ats_breakdown.technical}/40</strong>
                    </div>
                    <div className="text-center">
                      <span className="text-on-surface-variant block text-[9px]">Format</span>
                      <strong className="text-blue-600 dark:text-blue-400">{a.ats_breakdown.structure}/25</strong>
                    </div>
                    <div className="text-center">
                      <span className="text-on-surface-variant block text-[9px]">Impact</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">{a.ats_breakdown.impact}/20</strong>
                    </div>
                    <div className="text-center">
                      <span className="text-on-surface-variant block text-[9px]">Fit</span>
                      <strong className="text-amber-600 dark:text-amber-400">{a.ats_breakdown.alignment}/15</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* Contributing Signal Tags */}
              <div className="pt-3 border-t border-outline-variant/15 flex flex-wrap items-center gap-2">
                {a.sig &&
                  a.sig.map((s, idx) => {
                    const dim = getDimension(s.dim);
                    return (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-md bg-blue-500/10 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-bold flex items-center gap-1.5"
                      >
                        <span>{dim.s}</span>
                        <span className="text-orange-600 dark:text-orange-400">Signal match</span>
                      </span>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
