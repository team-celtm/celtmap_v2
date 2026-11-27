import {api} from "../../lib/api";
import React, { useState, useMemo } from 'react';
import { useStaff, QuestionBankItem } from '../../context/StaffContext';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from '../../components/ui/ModalPortal';

export const InstitutionQuestionBankPage: React.FC = () => {
  const { questions, addQuestion, updateQuestionStatus, staffUser } = useStaff();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'approved' | 'needs-review' | 'draft' | 'retired'>('approved');
  const [skillFilter, setSkillFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [inspectingQuestion, setInspectingQuestion] = useState<QuestionBankItem | null>(null);

  // New question form state
  const [stem, setStem] = useState('');
  const [contextNarrative, setContextNarrative] = useState('');
  const [skill, setSkill] = useState('sys');
  const [topic, setTopic] = useState('sys');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Hard');
  const [type, setType] = useState<'multiple-choice' | 'code-probe' | 'design'>('multiple-choice');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [explanation, setExplanation] = useState('');
  const [generating,setGenerating]=useState(false);
  const generateDraft=async()=>{setGenerating(true);try{const draft=await api<{stem:string;options:string[];explanation:string;provenance:string}>('/ai/question-draft',{method:'POST',body:JSON.stringify({dimension:skill,topic:contextNarrative||topic,difficulty})});setStem(draft.stem);setOptA(draft.options[0]);setOptB(draft.options[1]);setOptC(draft.options[2]);setOptD(draft.options[3]);setExplanation(draft.explanation);setContextNarrative(draft.provenance);}catch(e){window.alert((e as Error).message);}finally{setGenerating(false);}};

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (q.status !== activeTab) return false;
      if (skillFilter !== 'all' && q.skill !== skillFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          q.stem.toLowerCase().includes(query) ||
          q.skill.toLowerCase().includes(query) ||
          q.topic.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [questions, activeTab, skillFilter, searchQuery]);

  const uniqueSkills = useMemo(() => {
    const set = new Set(questions.map((q) => q.skill));
    return ['all', ...Array.from(set)];
  }, [questions]);

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stem.trim()) return;

    try { await addQuestion({
      stem,
      context: contextNarrative,
      skill,
      topic,
      difficulty,
      type,
      status: 'draft',
      author: staffUser.name,
      approver: staffUser.role === 'admin' ? staffUser.name : undefined,
      version: 1,
      options: [
        { text: optA, calibrationScore: 100, feedback: 'Verified invariant.' },
        { text: optB, calibrationScore: 40, feedback: 'Partial.' },
        { text: optC, calibrationScore: 20, feedback: 'Degrades.' },
        { text: optD, calibrationScore: 0, feedback: 'Violates requirements.' },
      ],
      explanation: explanation,
    });

    setIsEditorOpen(false);
    setStem('');
    setContextNarrative('');
    setExplanation('');
    showToast('Question authored and saved to question bank!');
    } catch(e) {
      showToast((e as Error).message, 'error');
      return;
    }
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Question Bank Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Item Provenance & Exposure Engine
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-300 animate-pulse" />
              <span className="text-purple-200 text-xs font-mono">{questions.length} Calibrated Items</span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Question Bank
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              Author and calibrate decision probes with near-duplicate detection and strict authoring-vs-approver separation for psychometric validity.
            </p>
          </div>

          <button
            onClick={() => setIsEditorOpen(true)}
            className="px-5 py-3 rounded-full bg-white text-purple-950 font-bold text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer self-start md:self-auto shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Author New Question</span>
          </button>
        </div>
      </div>

      {/* 2. State Filter Tabs: Approved · Needs Review · Draft · Retired */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-outline-variant/20 text-xs">
        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'approved', label: 'Approved (Active in Tests)', icon: 'check_circle', count: questions.filter((q) => q.status === 'approved').length },
            { id: 'needs-review', label: 'Needs Review', icon: 'rate_review', count: questions.filter((q) => q.status === 'needs-review').length },
            { id: 'draft', label: 'Drafts', icon: 'edit_note', count: questions.filter((q) => q.status === 'draft').length },
            { id: 'retired', label: 'Retired', icon: 'archive', count: questions.filter((q) => q.status === 'retired').length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-full font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-purple-600 text-white font-bold shadow-xs'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                  activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Skill Filter & Search */}
        <div className="flex items-center gap-2">
          <select
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            className="py-1.5 px-3 rounded-full bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none"
          >
            {uniqueSkills.map((sk) => (
              <option key={sk} value={sk}>
                {sk === 'all' ? 'All Skills' : sk}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Search stems & topics..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="py-1.5 px-3 rounded-full bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none"
          />
        </div>
      </div>

      {/* 3. Question Items List */}
      <div className="space-y-4">
        {filteredQuestions.length === 0 ? (
          <div className="p-12 text-center text-on-surface-variant rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20">
            No questions found in this category. Author new probes to build your bank.
          </div>
        ) : (
          filteredQuestions.map((q) => (
            <div
              key={q.id}
              onClick={() => setInspectingQuestion(q)}
              className="p-6 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex flex-col justify-between gap-4 hover:border-purple-600/40 transition-all cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="font-bold text-primary">{q.id}</span>
                    <span>•</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-bold uppercase text-[10px]">
                      {q.skill}
                    </span>
                    <span>•</span>
                    <span className="text-on-surface-variant">{q.topic}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        q.difficulty === 'Hard'
                          ? 'bg-rose-500/10 text-rose-500'
                          : q.difficulty === 'Medium'
                          ? 'bg-amber-500/10 text-amber-500'
                          : 'bg-emerald-500/10 text-emerald-500'
                      }`}
                    >
                      {q.difficulty}
                    </span>
                    <span className="text-[11px] font-mono text-on-surface-variant">v{q.version}</span>
                  </div>
                </div>

                <h3 className="font-display font-bold text-base text-on-surface group-hover:text-purple-600 transition-colors leading-snug">
                  {q.stem}
                </h3>
                <p className="text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                  <strong>Scenario Context:</strong> {q.context}
                </p>

                {/* Calibration Options Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  {q.options.slice(0, 2).map((opt, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between"
                    >
                      <span className="truncate pr-2">{opt.text}</span>
                      <span className="font-mono text-purple-600 dark:text-purple-400 font-bold shrink-0">
                        {opt.calibrationScore} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer: Provenance, Usage Count & Duplicate Warning */}
              <div className="pt-3 border-t border-outline-variant/15 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-on-surface-variant">
                <div>
                  Authored by: <strong className="text-on-surface">{q.author}</strong>
                  {q.approver && <> · Approved by: <strong className="text-on-surface">{q.approver}</strong></>}
                </div>

                <div className="flex items-center gap-3">
                  <span>Used in {q.usageCount} exams</span>
                  {q.duplicateScore > 10 && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 font-bold">
                      ⚠ {q.duplicateScore}% Near-Duplicate Similarity
                    </span>
                  )}
                  {activeTab === 'needs-review' && staffUser.role === 'admin' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void updateQuestionStatus(q.id, 'approved').catch(e=>window.alert(e.message));
                      }}
                      className="px-3 py-1 rounded-full bg-purple-600 text-white font-bold hover:bg-purple-700 cursor-pointer"
                    >
                      Approve for Tests
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 4. QUESTION INSPECTION / PROVENANCE MODAL */}
      <ModalPortal isOpen={Boolean(inspectingQuestion)} onClose={() => setInspectingQuestion(null)}>
        {inspectingQuestion && (
          <div className="w-full max-w-2xl bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col text-xs max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-4 pr-5 sm:pr-7">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <div>
                <span className="font-mono text-xs font-bold text-primary">{inspectingQuestion.id} · Provenance Audit</span>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5">
                  Question Detail & Answer Calibrations
                </h3>
              </div>
              <button
                onClick={() => setInspectingQuestion(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 font-bold text-sm text-on-surface">
                {inspectingQuestion.stem}
              </div>

              <div className="p-3.5 rounded-2xl bg-surface-container-low text-on-surface-variant leading-relaxed">
                <strong>Context:</strong> {inspectingQuestion.context}
              </div>

              <div className="space-y-2">
                <span className="font-mono uppercase font-bold text-primary block">
                  Employer Calibration Weights:
                </span>
                {inspectingQuestion.options.map((opt, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{String.fromCharCode(65 + i)}. {opt.text}</span>
                      <span className="font-mono text-purple-600 dark:text-purple-400">{opt.calibrationScore} pts</span>
                    </div>
                    <span className="text-[11px] text-on-surface-variant font-mono">{opt.feedback}</span>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 text-on-surface leading-relaxed">
                <strong>Evaluation Invariant & Explanation:</strong> {inspectingQuestion.explanation}
              </div>
            </div>

            <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between">
              <button
                onClick={() => setInspectingQuestion(null)}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface font-semibold"
              >
                Close Audit
              </button>

              {inspectingQuestion.status === 'needs-review' && staffUser.role === 'admin' && (
                <button
                  onClick={() => {
                    void updateQuestionStatus(inspectingQuestion.id, 'approved').catch(e=>window.alert(e.message));
                    setInspectingQuestion(null);
                  }}
                  className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold"
                >
                  Approve & Sign to Bank
                </button>
              )}
            </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* 5. AUTHOR NEW QUESTION MODAL */}
      <ModalPortal isOpen={isEditorOpen} onClose={() => setIsEditorOpen(false)}>
        <div className="w-full max-w-xl bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col text-xs max-h-[92vh] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-4 pr-5 sm:pr-7">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
            <div>
              <span className="font-mono text-xs font-bold text-primary">Item Authoring Interface</span>
              <h3 className="font-headline font-bold text-lg text-on-surface">Author New Decision Probe</h3>
            </div>
            <button
              onClick={() => setIsEditorOpen(false)}
              className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <form onSubmit={handleCreateQuestion} className="space-y-4">
            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Question Stem / Prompt</label>
              <textarea
                required
                rows={2}
                placeholder="Detail the technical dilemma or decision point..."
                value={stem}
                onChange={(e) => setStem(e.target.value)}
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Scenario Context & Constraints</label>
              <textarea
                rows={2}
                placeholder="Hardware specifications, latency bounds, SLA requirements..."
                value={contextNarrative}
                onChange={(e) => setContextNarrative(e.target.value)}
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Capability Dimension (ai, sys, dat, fra, com, del)</label>
                <input
                  type="text"
                  value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                  className="p-2.5 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                  className="p-2.5 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                >
                  <option value="Easy">Easy (Foundational)</option>
                  <option value="Medium">Medium (Application)</option>
                  <option value="Hard">Hard (Production Architecture)</option>
                </select>
              </div>
            </div>

            {/* Options */}
            <div className="space-y-2">
              <label className="font-bold text-on-surface">Options (Option A is calibrated 100% optimal):</label>
              <input
                type="text"
                required
                placeholder="Option A (100 pts optimal engineering choice)"
                value={optA}
                onChange={(e) => setOptA(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
              />
              <input
                type="text"
                required
                placeholder="Option B (40 pts partial/suboptimal)"
                value={optB}
                onChange={(e) => setOptB(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
              />
              <input
                type="text"
                required
                placeholder="Option C (20 pts fragile heuristic)"
                value={optC}
                onChange={(e) => setOptC(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
              />
              <input
                type="text"
                required
                placeholder="Option D (0 pts flawed assumption)"
                value={optD}
                onChange={(e) => setOptD(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Evaluation Explanation & Ground Truth</label>
              <textarea
                rows={2}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-outline-variant/20">
              <button type="button" disabled={generating} onClick={()=>void generateDraft()} className="px-4 py-2 rounded-full bg-primary/10 text-primary font-semibold">{generating?"Drafting...":"Draft with AI"}</button>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs cursor-pointer"
              >
                Save Draft for Review
              </button>
            </div>
          </form>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
};
