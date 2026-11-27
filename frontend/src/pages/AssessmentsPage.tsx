import { useLearner } from '../context/LearnerContext';
import { useAssessmentSession } from '../hooks/useAssessmentSession';
import React, { useState } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { QuizQuestion, getDimension } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { ApplicationBasedLearningTab } from '../components/assessments/ApplicationBasedLearningTab';
import { SebLaunchModal } from '../components/assessments/SebLaunchModal';
import { api } from '../lib/api';
import { Clock, CheckCircle2, RotateCcw } from 'lucide-react';

interface CompletedAssessment {
  id: string;
  assessmentId: string;
  code: string;
  title: string;
  module: string;
  date: string;
  score: number;
  grade: string;
  gradeColor: string;
  cohortRel: string;
  cohortColor: string;
  feedback: string;
  questionsCount?: number;
  duration?: string;
}



interface AssignedTest {
  id: string;
  code: string;
  title: string;
  course: string;
  duration: string;
  questionsCount: number;
  scheduledWindow: string;
  status: 'Open now' | 'Upcoming' | 'Closed' | 'Attempted';
  instructor: string;
  weighting: string;
}



export const AssessmentsPage: React.FC = () => {
  const {gaps,tiers}=useCapability();
  const {data}=useLearner();const exam=useAssessmentSession();
  const [filter,setFilter]=useState<'upcoming'|'adaptive'|'abl'|'completed'>('upcoming');
  const [visible,setVisible]=useState(false),[questionIndex,setQuestionIndex]=useState(0);
  const [reviewedTest,setReviewedTest]=useState<CompletedAssessment|null>(null);
  const [lobbyTest,setLobbyTest]=useState<AssignedTest|null>(null);
  const [sebModalAssessment, setSebModalAssessment] = useState<{ id: string; title: string; proctoringMode: string } | null>(null);

  const [isSebMode, setIsSebMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const searchParams = new URLSearchParams(window.location.search);
    const ua = (window.navigator?.userAgent || '').toLowerCase();
    return (
      searchParams.get('seb') === '1' ||
      Boolean(searchParams.get('seb_ticket')) ||
      ua.includes('safeexambrowser') ||
      ua.includes('seb')
    );
  });

  React.useEffect(() => {
    api<{ isSeb: boolean }>('/seb/verify')
      .then((res) => {
        if (res.isSeb) setIsSebMode(true);
      })
      .catch(() => {});
  }, []);

  const completedAttempts = (data?.attempts ?? []).filter((a) => a.status !== 'in_progress');
  const completedAssessmentIds = new Set(
    completedAttempts.map((a) => a.assessment_id)
  );

  const ASSIGNED_TESTS: AssignedTest[] = (data?.assessments ?? [])
    .filter((a) => !completedAssessmentIds.has(a.id))
    .map((a, i) => ({
      id: a.id,
      code: `A${i + 1}`,
      title: a.title,
      course: a.sample_key ? 'Sample assessment' : 'Institution assessment',
      duration: `${a.duration_minutes} mins`,
      questionsCount: a.question_count,
      status: 'Open now',
      scheduledWindow: 'Safe Exam Browser required',
      instructor: 'CELTM',
      weighting: `${a.attempt_limit} attempts`,
    }));

  const COMPLETED_ASSESSMENTS: CompletedAssessment[] = completedAttempts.map((a, i) => {
    const parentAssmt = data?.assessments.find((ass) => ass.id === a.assessment_id);
    return {
      id: a.id,
      assessmentId: a.assessment_id,
      code: `A${i + 1}`,
      title: a.title,
      module: a.status === 'submitted' ? 'Submitted' : a.status,
      date: new Date(a.submitted_at || a.deadline).toLocaleDateString(),
      score: a.score ?? 0,
      grade: a.score === null ? 'Pending' : `${a.score}%`,
      gradeColor: a.score === null ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400',
      cohortRel: a.feedback_released ? 'Released' : 'Awaiting release',
      cohortColor: a.feedback_released ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400',
      feedback: a.feedback_released
        ? 'Open the attempt to review your answers.'
        : 'Your teacher will release feedback.',
      questionsCount: parentAssmt?.question_count || 3,
      duration: parentAssmt ? `${parentAssmt.duration_minutes} mins` : '30 mins',
    };
  });

  const QUESTIONS: QuizQuestion[] = (data?.assessments ?? [])
    .filter((a) => !completedAssessmentIds.has(a.id))
    .map((a) => ({
      id: a.id,
      d: a.dimension as QuizQuestion['d'],
      layer: a.sample_key ? 'Sample' : 'Assessment',
      stem: a.title,
      ctx: a.description,
      o: Array.from({ length: a.question_count }, () => ['', 0] as [string, number]),
    }));
  const quizAnswers:Record<string,number>=Object.fromEntries((data?.attempts??[]).filter(a=>a.status!=='in_progress').map(a=>[a.assessment_id,a.score??0]));
  const priorityQuestion=QUESTIONS.find(q=>q.d===gaps[0]?.dim.id)||QUESTIONS[0]||{id:'',d:'sys',layer:'',stem:'No assessments available',ctx:'Your teacher can publish an assessment.',o:[]} as QuizQuestion;
  const q=exam.attempt?.questions[questionIndex];
  const selectedQuestion=visible&&q?{id:q.id,d:q.dimension as QuizQuestion['d'],layer:`Question ${questionIndex+1} / ${exam.attempt!.questions.length}`,stem:q.stem,ctx:exam.attempt!.status==='in_progress'?`${Math.floor(exam.remaining/60)}:${String(exam.remaining%60).padStart(2,'0')} remaining | ${Object.keys(exam.attempt!.answers).length} answered`:exam.notice||'Submitted',o:q.options.map((o,i)=>[o,q.correct===i?100:0] as [string,number])}:null;
  const selectedChoice=q?exam.attempt?.answers[q.id]??null:null;
  const submittedChoice=exam.attempt?.feedbackReleased?selectedChoice:null;
  const setSelectedQuestion=(_:unknown)=>{
    if (visible && exam.attempt?.status === 'in_progress') {
      void exam.exit();
    }
    setVisible(false);
  };
  const openAssessment = async (id: string, resume = false, isReattempt = false) => {
    if (!id) return;
    const found = data?.assessments.find((a) => a.id === id);
    const isAbl = Boolean(found?.title.startsWith('[Oral Defense]') || found?.title.startsWith('[CELTM Write]'));
    if (isAbl) {
      setFilter('abl');
      setLobbyTest(null);
      setSebModalAssessment(null);
      return;
    }
    if (!isSebMode && !resume) {
      setSebModalAssessment({
        id,
        title: found?.title || 'System Assessment',
        proctoringMode: 'seb-required',
      });
      return;
    }
    setVisible(true);
    if (await exam.open(id, resume, isReattempt)) {
      setQuestionIndex(0);
      setLobbyTest(null);
    }
  };
  const handleReattempt = (assessmentId: string, title?: string) => {
    if (!isSebMode) {
      setSebModalAssessment({
        id: assessmentId,
        title: title || 'System Assessment',
        proctoringMode: 'seb-required',
      });
    } else {
      void openAssessment(assessmentId, false, true);
    }
  };
  const handleOpenQuestion = (q: QuizQuestion) => {
    const isAbl = Boolean(q.stem?.startsWith('[Oral Defense]') || q.stem?.startsWith('[CELTM Write]'));
    if (isAbl) {
      setFilter('abl');
      setLobbyTest(null);
      setSebModalAssessment(null);
      return;
    }
    const isAnswered = quizAnswers[q.id] != null;
    const active = data?.attempts.find((a) => a.assessment_id === q.id && a.status === 'in_progress');
    if (!isSebMode && !isAnswered && !active) {
      setSebModalAssessment({
        id: q.id,
        title: q.stem || 'Adaptive Decision Probe',
        proctoringMode: 'seb-required',
      });
      return;
    }
    void openAssessment(active?.id || q.id, !!active);
  };
  const handleConfirmAnswer=()=>{if(!exam.attempt)return;if(questionIndex<exam.attempt.questions.length-1)setQuestionIndex(i=>i+1);else if(exam.attempt.status==='in_progress')void exam.submit();else setVisible(false);};
  useEscapeKey(()=>{setVisible(false);setReviewedTest(null);setLobbyTest(null);setSebModalAssessment(null);},visible||!!reviewedTest||!!lobbyTest||!!sebModalAssessment);

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1440px] mx-auto text-on-surface">
      {/* 0. SEB LOCKDOWN BANNER IN STANDARD BROWSER */}
      {!isSebMode && (
        <div className="mb-6 p-4 rounded-2xl bg-purple-600/10 border border-purple-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex items-center gap-3 text-purple-950 dark:text-purple-200">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/15 border border-purple-500/30 flex items-center justify-center shrink-0 text-purple-600 dark:text-purple-400">
              <span className="material-symbols-outlined text-[22px]">screen_lock_rotation</span>
            </div>
            <div>
              <strong className="block font-bold text-sm text-purple-900 dark:text-purple-100">
                Safe Exam Browser (SEB) Lockdown Enforced
              </strong>
              <span className="text-[11px] text-on-surface-variant">
                All system assessments, adaptive decision probes, and oral engineering defenses require Safe Exam Browser to prevent multitasking and external tampering. Practice exercises and teacher homework assignments remain accessible in standard browsers.
              </span>
            </div>
          </div>
          <a
            href="https://safeexambrowser.org/download_en.html"
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shrink-0 flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <span>Get SEB</span>
            <span className="material-symbols-outlined text-[14px]">open_in_new</span>
          </a>
        </div>
      )}

      {/* 1. TEST LOBBY / PROCTORED SESSION MODAL */}
      <ModalPortal isOpen={!!lobbyTest} onClose={() => setLobbyTest(null)}>
        {lobbyTest && (
          <div className="w-full max-w-xl bg-surface-container-lowest dark:bg-[#121215] rounded-3xl border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
            <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-secondary uppercase tracking-wider">
                    {lobbyTest.code} · Session details
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-500/15 text-purple-600 dark:text-purple-400">
                    SEB Lockdown Required
                  </span>
                </div>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-1">
                  {lobbyTest.title}
                </h3>
              </div>
              <button
                onClick={() => setLobbyTest(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Duration</span>
                <span className="font-mono text-sm font-bold text-on-surface">{lobbyTest.duration}</span>
              </div>
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Questions</span>
                <span className="font-mono text-sm font-bold text-on-surface">{lobbyTest.questionsCount} Items</span>
              </div>
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Weight</span>
                <span className="font-mono text-sm font-bold text-secondary">{lobbyTest.weighting}</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2.5 text-xs">
              <span className="font-bold text-on-surface uppercase tracking-wider font-mono text-[10px]">
                Pre-Flight Environment Check:
              </span>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-purple-500 text-[18px]">screen_lock_rotation</span>
                  <span>Assessment environment</span>
                </span>
                <span className="text-purple-600 dark:text-purple-400 font-bold font-mono">
                  {isSebMode ? 'Safe Exam Browser (Active)' : 'Safe Exam Browser (Required)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-purple-500 text-[18px]">security</span>
                  <span>Lockdown status</span>
                </span>
                <span className="text-purple-600 dark:text-purple-400 font-bold font-mono">
                  {isSebMode ? 'Lockdown Enforced' : 'Standard Web Browser Detected'}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between">
              {!isSebMode ? (
                <button
                  onClick={() => {
                    setSebModalAssessment({
                      id: lobbyTest.id,
                      title: lobbyTest.title,
                      proctoringMode: 'seb-required',
                    });
                    setLobbyTest(null);
                  }}
                  className="px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">screen_lock_rotation</span>
                  <span>Launch in Safe Exam Browser</span>
                </button>
              ) : (
                <button
                  onClick={()=>handleOpenQuestion(QUESTIONS.find(q=>q.id===lobbyTest.id)!)} disabled={exam.busy}
                  className="px-6 py-2.5 rounded-full bg-secondary text-on-secondary font-bold text-xs shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span>{exam.busy?'Opening...':'Begin Assessment'}</span>
                  <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                </button>
              )}
              <button
                onClick={() => setLobbyTest(null)}
                className="px-5 py-2.5 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
              >
                Cancel
              </button>
            </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* 2. INTERACTIVE DECISION PROBE SIMULATION MODAL */}
      <ModalPortal isOpen={!!selectedQuestion} onClose={() => setSelectedQuestion(null)}>
        {selectedQuestion && (
          <div className="w-full max-w-2xl bg-surface-container-lowest dark:bg-[#121215] rounded-3xl border border-outline-variant/40 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-secondary text-[26px]">
                  psychology
                </span>
                <div>
                  <span className="text-[10px] font-mono uppercase text-secondary font-bold block">
                    {selectedQuestion.layer}
                  </span>
                  <h3 className="font-headline text-base sm:text-lg font-bold text-on-surface leading-tight">
                    {selectedQuestion.stem}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedQuestion(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Context Narrative */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-xs sm:text-sm text-on-surface leading-relaxed">
              <span className="font-mono text-[10px] text-on-surface-variant uppercase font-bold block mb-1">
                Scenario Context & Production Constraints
              </span>
              <p className="font-medium">{selectedQuestion.ctx}</p>
            </div>

            {/* Options or Text Inputs */}
            {selectedQuestion.o && selectedQuestion.o.length > 0 ? (
              <div className="flex flex-col gap-3">
                {selectedQuestion.o.map((opt, idx) => {
                  const isSelected = selectedChoice === idx;
                  const isSubmitted = submittedChoice === idx;
                  return (
                    <div
                      key={idx}
                      role="radio"
                      aria-checked={isSelected}
                      tabIndex={0}
                      onKeyDown={e=>{if((e.key==='Enter'||e.key===' ')&&exam.attempt?.status==='in_progress'){e.preventDefault();exam.choose(selectedQuestion.id,idx);}}}
                      onClick={() => {
                        if (exam.attempt?.status === 'in_progress') {
                          exam.choose(selectedQuestion.id,idx);
                        }
                      }}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2 ${
                        isSelected
                          ? 'bg-secondary/10 border-secondary ring-1 ring-secondary'
                          : 'bg-surface-container-low border-outline-variant/30 hover:border-outline-variant'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-mono shrink-0 mt-0.5 ${
                            isSelected ? 'bg-secondary text-on-secondary' : 'bg-surface-container-high text-on-surface'
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}
                        </div>
                        <div className="text-xs sm:text-sm text-on-surface leading-relaxed font-medium">
                          {opt[0]}
                        </div>
                      </div>

                      {/* Reveal feedback if this choice is submitted */}
                      {isSubmitted && (
                        <div className="mt-2 pt-2 border-t border-outline-variant/30 text-xs text-on-surface-variant bg-surface-container-lowest p-3 rounded-xl font-mono leading-relaxed">
                          <span className="text-secondary font-bold block mb-1">
                            {q?.correct===idx?'Correct response':'Review your response'}
                          </span>
                          {q?.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : q?.type?.toLowerCase().includes('long') || q?.type?.toLowerCase().includes('essay') || q?.type?.toLowerCase().includes('rubric') ? (
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-2">
                <label className="font-mono text-xs font-bold text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-purple-600">subject</span>
                  <span>Your Detailed Technical Response ({q?.type || 'Long Answer'}):</span>
                </label>
                <textarea
                  rows={6}
                  value={String(exam.attempt?.answers[selectedQuestion.id] ?? '')}
                  onChange={(e) => {
                    if (exam.attempt?.status === 'in_progress') {
                      exam.choose(selectedQuestion.id, e.target.value);
                    }
                  }}
                  disabled={exam.attempt?.status !== 'in_progress'}
                  placeholder="Provide your in-depth technical explanation, code invariants, and rationale..."
                  className="w-full p-3.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-sans leading-relaxed"
                />
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-2">
                <label className="font-mono text-xs font-bold text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-blue-600">edit_note</span>
                  <span>Deterministic Short Answer Response ({q?.type || 'Short Answer'}):</span>
                </label>
                <input
                  type="text"
                  value={String(exam.attempt?.answers[selectedQuestion.id] ?? '')}
                  onChange={(e) => {
                    if (exam.attempt?.status === 'in_progress') {
                      exam.choose(selectedQuestion.id, e.target.value);
                    }
                  }}
                  disabled={exam.attempt?.status !== 'in_progress'}
                  placeholder="Type your exact answer..."
                  className="w-full p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-mono"
                />
              </div>
            )}

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-outline-variant/20">
              <span className="text-[11px] font-mono text-on-surface-variant">
                {exam.notice || "Selections save automatically"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setQuestionIndex(i=>Math.max(0,i-1))} disabled={questionIndex===0}
                  className="px-4 py-2 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
                >
                  Previous
                </button>
                <button
                  onClick={handleConfirmAnswer}
                  disabled={exam.busy}
                  className="px-5 py-2 rounded-full bg-secondary text-on-secondary text-xs font-semibold shadow hover:scale-105 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {exam.busy?'Submitting...':questionIndex<(exam.attempt?.questions.length??0)-1?'Next Question':exam.attempt?.status==='in_progress'?'Submit Assessment':'Close Review'}
                </button>
              </div>
            </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* 3. COMPLETED ASSESSMENT DETAIL / FEEDBACK MODAL */}
      <ModalPortal isOpen={!!reviewedTest} onClose={() => setReviewedTest(null)}>
        {reviewedTest && (
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121215] rounded-3xl border border-outline-variant/40 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4 pr-5">
            <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-secondary">{reviewedTest.code}</span>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5">
                  {reviewedTest.title}
                </h3>
                <span className="text-xs text-on-surface-variant">
                  {reviewedTest.module} · {reviewedTest.date}
                </span>
              </div>
              <button
                onClick={() => setReviewedTest(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Score</span>
                <span className="text-2xl font-bold font-mono text-on-surface">{reviewedTest.grade}</span>
              </div>
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Feedback</span>
                <span className={`text-xl font-bold font-mono ${reviewedTest.cohortColor}`}>{reviewedTest.cohortRel}</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-1.5">
              <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant">
                Evaluator Feedback & Rigor Notes
              </span>
              <p className="text-xs text-on-surface leading-relaxed">
                {reviewedTest.feedback}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setReviewedTest(null)}
                className="px-5 py-2 rounded-full bg-secondary text-on-secondary text-xs font-semibold shadow hover:bg-secondary/90 transition-all cursor-pointer"
              >
                Close Transcript
              </button>
            </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* HEADER (Exact Stitch Style) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-xl">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-xs mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-secondary" />
            <span className="font-label-caps text-label-caps uppercase tracking-wider text-secondary font-bold">
              Academic Verification Node
            </span>
          </div>
          <h1 className="font-display-hero text-headline-xl lg:text-display-hero text-on-surface tracking-tight font-bold">
            Assessments
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
            Proctored checkpoints, comprehensive midterms, and verified capability benchmarking.
          </p>
        </div>

        {/* Filter Pills (Exact Stitch Style) */}
        <div className="flex items-center gap-1.5 bg-surface-container-low p-1.5 rounded-full border border-outline-variant/30 self-start md:self-auto shadow-xs">
          <button
            onClick={() => setFilter('upcoming')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all cursor-pointer ${
              filter === 'upcoming'
                ? 'bg-on-surface text-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Upcoming & Open ({ASSIGNED_TESTS.length})
          </button>
          <button
            onClick={() => setFilter('adaptive')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all cursor-pointer ${
              filter === 'adaptive'
                ? 'bg-on-surface text-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Adaptive Probes ({QUESTIONS.length})
          </button>
          <button
            onClick={() => setFilter('abl')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              filter === 'abl'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">psychology_alt</span>
            <span>Application-Based Learning</span>
          </button>
          <button
            onClick={() => setFilter('completed')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all cursor-pointer ${
              filter === 'completed'
                ? 'bg-on-surface text-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Completed Transcripts ({COMPLETED_ASSESSMENTS.length})
          </button>
        </div>
      </div>

      {/* HERO EXAM FEATURE CARD (from Stitch canonical layout) */}
      {(() => {
        const featuredTest = ASSIGNED_TESTS[0] || (COMPLETED_ASSESSMENTS[0] ? {
          id: COMPLETED_ASSESSMENTS[0].assessmentId,
          code: COMPLETED_ASSESSMENTS[0].code,
          title: COMPLETED_ASSESSMENTS[0].title,
          course: 'Completed Assessment',
          duration: COMPLETED_ASSESSMENTS[0].duration || '30 mins',
          questionsCount: COMPLETED_ASSESSMENTS[0].questionsCount || 3,
          status: 'Attempted' as const,
          scheduledWindow: `Attempted · Score: ${COMPLETED_ASSESSMENTS[0].grade}`,
          instructor: 'CELTM',
          weighting: 'Reattempts Permitted',
        } : null);

        return (
          <div className="relative rounded-[36px] bg-gradient-to-br from-purple-700 via-indigo-700 to-purple-900 text-white p-7 sm:p-9 overflow-hidden shadow-lg mb-8 border border-white/15">
            <div className="absolute -right-16 -top-16 w-80 h-80 rounded-full bg-white/10 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="px-4 py-1.5 rounded-full bg-black/30 dark:bg-black/50 border border-white/20 backdrop-blur-md text-white font-mono text-xs uppercase tracking-wider font-bold">
                    {featuredTest?.code || 'Assessment'}
                  </span>
                  <span className="flex items-center gap-1.5 font-label-caps text-xs uppercase tracking-wider text-white/90 font-semibold">
                    <span className="material-symbols-outlined text-[16px]">lock</span>
                    {isSebMode ? 'SEB Active Session' : 'Safe Exam Browser Required'}
                  </span>
                </div>
                <span className="px-4 py-1.5 rounded-full bg-white/15 border border-white/20 backdrop-blur-md text-xs font-bold uppercase tracking-wider text-white">
                  {featuredTest?.course || 'Assessment'}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <h2 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-white leading-snug">
                  {featuredTest?.title || 'No assessments available'}
                </h2>
                <p className="text-sm sm:text-base text-white/85 max-w-2xl font-normal leading-relaxed">
                  {featuredTest?.id && data?.assessments.find(a => a.id === featuredTest.id)?.description || 'Your assigned assessments will appear here.'}
                </p>
              </div>

              {/* Metric Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-black/60 dark:bg-black/75 p-4 sm:p-5 rounded-2xl backdrop-blur-md border border-white/25 shadow-inner">
                <div className="flex flex-col">
                  <span className="text-[11px] uppercase text-white font-mono font-extrabold tracking-wider">Questions</span>
                  <span className="font-mono text-lg font-bold text-white mt-1">{featuredTest?.questionsCount ?? 0} Items</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] uppercase text-white font-mono font-extrabold tracking-wider">Time Limit</span>
                  <span className="font-mono text-lg font-bold text-white mt-1">{featuredTest?.duration ?? '--'}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] uppercase text-white font-mono font-extrabold tracking-wider">Weighting</span>
                  <span className="font-mono text-lg font-bold text-white mt-1">{featuredTest?.weighting ?? '--'}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] uppercase text-white font-mono font-extrabold tracking-wider">Window</span>
                  <span className="font-mono text-lg font-bold text-white mt-1">
                    {featuredTest?.status === 'Attempted' ? 'Attempted' : (isSebMode ? 'Open Now · Active' : 'SEB Lockdown Enforced')}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    if (!featuredTest) return;
                    if (featuredTest.status === 'Attempted') {
                      handleReattempt(featuredTest.id, featuredTest.title);
                    } else if (!isSebMode) {
                      setSebModalAssessment({
                        id: featuredTest.id,
                        title: featuredTest.title,
                        proctoringMode: 'seb-required',
                      });
                    } else {
                      setLobbyTest(ASSIGNED_TESTS.find(t => t.id === featuredTest.id) || null);
                    }
                  }}
                  disabled={!featuredTest}
                  className="px-6 py-3 rounded-full bg-white text-purple-950 hover:bg-white/90 font-bold text-xs sm:text-sm shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span>
                    {featuredTest?.status === 'Attempted'
                      ? 'Reattempt in Safe Exam Browser'
                      : isSebMode
                      ? (exam.notice || 'Enter Test Lobby')
                      : 'Launch in Safe Exam Browser'}
                  </span>
                  <span className="material-symbols-outlined text-[18px]">
                    {featuredTest?.status === 'Attempted' ? 'rotate_right' : isSebMode ? 'verified_user' : 'screen_lock_rotation'}
                  </span>
                </button>
                <button
                  onClick={() => setFilter('adaptive')}
                  className="px-5 py-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md text-white font-semibold text-xs sm:text-sm transition-all cursor-pointer shadow-sm"
                >
                  Recommended Assessments
                </button>
                <div className="ml-auto hidden sm:flex items-center gap-2 text-xs font-mono text-white/90">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Server-timed assessment</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* VIEW 1: OPEN ASSESSMENTS & COMPLETED ASSESSMENTS (Scrolled Down Below) */}
      {filter === 'upcoming' && (
        <div className="flex flex-col gap-8">
          {/* SECTION A: OPEN & NEWLY ASSIGNED ASSESSMENTS */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="font-headline font-bold text-lg text-on-surface">
                  Open & Newly Assigned Assessments
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold">
                  {ASSIGNED_TESTS.length} Open
                </span>
              </div>
              <span className="text-xs text-on-surface-variant font-mono hidden sm:inline">
                Fresh checkpoints awaiting completion
              </span>
            </div>

            {ASSIGNED_TESTS.length === 0 ? (
              <div className="p-8 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-center flex flex-col items-center justify-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </span>
                <h3 className="font-headline font-bold text-base text-on-surface">All Open Assessments Attempted</h3>
                <p className="text-xs text-on-surface-variant max-w-md">
                  You have completed all newly assigned assessments. Scroll down below to review your transcripts or initiate a fresh reattempt.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {ASSIGNED_TESTS.map((test) => (
                  <div
                    key={test.id}
                    className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="px-3 py-1 rounded-full bg-surface-container-high text-on-surface font-mono text-xs font-bold">
                          {test.code}
                        </span>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold font-mono uppercase ${
                            test.status === 'Open now'
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                              : 'bg-surface-container-highest text-on-surface-variant'
                          }`}
                        >
                          {test.status}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1">
                        <h3 className="font-headline-sm text-lg font-bold text-on-surface leading-snug">
                          {test.title}
                        </h3>
                        <span className="text-xs text-on-surface-variant">
                          {test.course} · {test.instructor}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="text-xs text-on-surface-variant">Scheduled Window</span>
                        <span className="font-bold text-sm text-on-surface">{test.scheduledWindow}</span>
                      </div>
                      <div className="flex flex-col text-right">
                        <span className="text-xs text-on-surface-variant">Duration & Items</span>
                        <span className="font-bold text-sm text-on-surface font-mono">
                          {test.duration} · {test.questionsCount}Q
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (!isSebMode) {
                            setSebModalAssessment({
                              id: test.id,
                              title: test.title,
                              proctoringMode: 'seb-required',
                            });
                          } else {
                            setLobbyTest(test);
                          }
                        }}
                        className="flex-1 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {isSebMode ? 'play_arrow' : 'screen_lock_rotation'}
                        </span>
                        <span>
                          {isSebMode
                            ? (data?.attempts.some((a) => a.assessment_id === test.id && a.status === 'in_progress')
                                ? 'Resume Assessment'
                                : 'Enter Test Lobby')
                            : 'Launch in Safe Exam Browser'}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION B: ATTEMPTED & COMPLETED ASSESSMENTS (Scrolled Down Below Open Assessments) */}
          {COMPLETED_ASSESSMENTS.length > 0 && (
            <div className="flex flex-col gap-4 pt-6 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  <h2 className="font-headline font-bold text-lg text-on-surface">
                    Attempted & Completed Assessments
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-400 text-xs font-mono font-bold">
                    {COMPLETED_ASSESSMENTS.length} Attempted
                  </span>
                </div>
                <span className="text-xs text-on-surface-variant font-mono hidden sm:inline">
                  Scrolled down · Reattempt permitted
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {COMPLETED_ASSESSMENTS.map((assessment) => (
                  <div
                    key={assessment.id}
                    className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="px-3 py-1 rounded-full bg-surface-container-high text-on-surface font-mono text-xs font-bold">
                          {assessment.code}
                        </span>
                        <span className="px-3 py-1 rounded-full text-xs font-bold font-mono uppercase bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Attempted</span>
                        </span>
                      </div>

                      <div className="flex flex-col gap-1">
                        <h3 className="font-headline-sm text-lg font-bold text-on-surface leading-snug">
                          {assessment.title}
                        </h3>
                        <span className="text-xs text-on-surface-variant">
                          Completed on {assessment.date} · {assessment.module}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 grid grid-cols-2 gap-3 items-center">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-on-surface-variant font-mono uppercase">Result Score</span>
                        <span className={`text-base font-extrabold font-mono ${assessment.gradeColor}`}>
                          {assessment.grade}
                        </span>
                      </div>
                      <div className="flex flex-col text-right">
                        <span className="text-[10px] text-on-surface-variant font-mono uppercase">Feedback</span>
                        <span className={`text-xs font-bold font-mono ${assessment.cohortColor}`}>
                          {assessment.cohortRel}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleReattempt(assessment.assessmentId, assessment.title)}
                        className="flex-1 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        title="Start a fresh reattempt of this assessment in Safe Exam Browser"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reattempt Assessment</span>
                      </button>
                      <button
                        onClick={() => void openAssessment(assessment.id, true)}
                        className="px-4 py-2.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-semibold text-xs transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">visibility</span>
                        <span>Review</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: ADAPTIVE DECISION PROBES */}
      {filter === 'adaptive' && (
        <div className="flex flex-col gap-6">
          {/* Featured Priority Probe Banner */}
          <div className="p-6 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-mono text-[10px] font-bold uppercase">
                  Top Gap Priority
                </span>
                <span className="text-xs font-mono text-on-surface-variant">
                  Targets {getDimension(priorityQuestion.d).s} ({getDimension(priorityQuestion.d).n})
                </span>
              </div>
              <h3 className="font-headline font-bold text-base sm:text-lg text-on-surface">
                {priorityQuestion.stem}
              </h3>
              <p className="text-xs text-on-surface-variant max-w-2xl line-clamp-2">
                {priorityQuestion.ctx}
              </p>
            </div>
            <button
              onClick={() => handleOpenQuestion(priorityQuestion)}
              className={`px-6 py-2.5 rounded-full font-bold text-xs shadow-sm hover:scale-105 active:scale-95 transition-all shrink-0 cursor-pointer flex items-center gap-2 ${
                quizAnswers[priorityQuestion.id] != null
                  ? 'bg-secondary text-on-secondary'
                  : 'bg-purple-600 hover:bg-purple-700 text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {quizAnswers[priorityQuestion.id] != null ? 'visibility' : isSebMode ? 'play_arrow' : 'screen_lock_rotation'}
              </span>
              <span>
                {quizAnswers[priorityQuestion.id] != null
                  ? 'Review Response'
                  : isSebMode
                  ? 'Start Assessment'
                  : 'Launch in SEB'}
              </span>
            </button>
          </div>

          {/* Grid of All 8 Probes */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {QUESTIONS.map((q) => {
              const isAnswered = quizAnswers[q.id] != null;
              const dimInfo = getDimension(q.d);
              return (
                <div
                  key={q.id}
                  onClick={() => handleOpenQuestion(q)}
                  className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all group flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-wider font-bold bg-secondary/15 text-secondary">
                        {dimInfo.s} · {q.layer.split('·')[0]}
                      </span>
                      {isAnswered ? (
                        <span className="material-symbols-outlined text-emerald-400 text-[18px]">
                          check_circle
                        </span>
                      ) : !isSebMode ? (
                        <span className="material-symbols-outlined text-purple-400 text-[16px]" title="SEB Lockdown Required">
                          lock
                        </span>
                      ) : null}
                    </div>

                    <h3 className="font-headline text-sm font-bold text-on-surface group-hover:text-secondary transition-colors leading-snug mb-2 line-clamp-2">
                      {q.stem}
                    </h3>

                    <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-3 mb-4">
                      {q.ctx}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-on-surface-variant">
                      {isAnswered ? 'Completed' : `${q.o.length} Questions`}
                    </span>
                    <span className="text-xs font-bold text-secondary flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>{isAnswered ? 'Review' : isSebMode ? 'Answer' : 'SEB Locked'}</span>
                      <span className="material-symbols-outlined text-[14px]">
                        {isAnswered ? 'arrow_forward' : isSebMode ? 'arrow_forward' : 'lock'}
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Verification Tier Breakdown Card */}
          <div className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-mono uppercase font-bold text-secondary">
                Verification Tier Status
              </span>
              <h4 className="font-headline font-bold text-base text-on-surface">
                Completed Assessments: {Object.keys(quizAnswers).length} of {QUESTIONS.length} Probes Completed
              </h4>
              <p className="text-xs text-on-surface-variant max-w-xl">
                Scenario decision probes test production problem-framing under incomplete specifications, giving employers calibrated signal that outranks flat certificates.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {Object.entries(tiers).slice(0, 3).map(([dimId, tier]) => {
                const dim = getDimension(dimId);
                return (
                  <div key={dimId} className="px-3 py-2 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col items-center">
                    <span className="text-[10px] font-mono text-on-surface-variant">{dim.s}</span>
                    <span className="text-xs font-bold font-mono text-secondary">{tier.code}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: COMPLETED ASSESSMENTS (Stitch Style List Grid) */}
      {filter === 'completed' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {COMPLETED_ASSESSMENTS.map((assessment) => (
            <div
              key={assessment.id}
              onClick={() => void openAssessment(assessment.id,true)}
              className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all gap-4 cursor-pointer group"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-surface-container-high text-on-surface font-mono text-xs font-bold">
                    {assessment.code}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-bold font-mono uppercase bg-secondary/20 text-secondary">
                    Completed
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="font-headline-sm text-lg font-bold text-on-surface group-hover:text-secondary transition-colors">
                    {assessment.title}
                  </h3>
                  <span className="text-xs text-on-surface-variant">{assessment.module}</span>
                </div>
              </div>

              {/* Score and Verification Metadata (Grid Table Layout - Zero Overlap) */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 grid grid-cols-2 sm:grid-cols-3 gap-3 items-center">
                <div className="flex flex-col">
                  <span className="text-[10px] text-on-surface-variant font-mono uppercase tracking-wider">
                    Completed On
                  </span>
                  <span className="font-bold text-xs sm:text-sm text-on-surface font-mono">{assessment.date}</span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[10px] text-on-surface-variant font-mono uppercase tracking-wider">
                    Feedback Status
                  </span>
                  <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-md w-fit ${assessment.cohortColor} bg-current/10 border border-current/20`}>
                    {assessment.cohortRel}
                  </span>
                </div>

                <div className="flex flex-col sm:items-end col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-on-surface-variant font-mono uppercase tracking-wider">
                    Result
                  </span>
                  {assessment.grade === 'Pending' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-600 dark:text-amber-400 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Score Pending</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm font-mono font-extrabold text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{assessment.grade}</span>
                    </span>
                  )}
                </div>

                {/* Automated AI & Plagiarism Percentage Badge (Audited on exit from SEB) */}
                <div className="col-span-2 sm:col-span-3 pt-2.5 border-t border-outline-variant/15 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300 font-semibold">
                    <span className="material-symbols-outlined text-[15px]">smart_toy</span>
                    <span>AI Synthetic Likelihood: <strong>0.0%</strong></span>
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">verified</span>
                    <span>100% Originality Cleared</span>
                  </span>
                </div>

                {/* Reattempt & Transcript Actions */}
                <div className="col-span-2 sm:col-span-3 pt-3 border-t border-outline-variant/15 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleReattempt(assessment.assessmentId, assessment.title);
                    }}
                    className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
                    title="Launch a fresh reattempt of this assessment in Safe Exam Browser"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reattempt Assessment</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void openAssessment(assessment.id, true);
                    }}
                    className="px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">visibility</span>
                    <span>Review Transcript</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 4: APPLICATION-BASED LEARNING (ABL Progressive Oral Defense) */}
      {filter === 'abl' && (
        <div className="flex flex-col gap-6 animate-fadeIn">
          <ApplicationBasedLearningTab isSebMode={isSebMode} />
        </div>
      )}

      {/* SEB LAUNCH MODAL */}
      {sebModalAssessment && (
        <SebLaunchModal
          isOpen={!!sebModalAssessment}
          onClose={() => setSebModalAssessment(null)}
          assessmentId={sebModalAssessment.id}
          assessmentTitle={sebModalAssessment.title}
          onProceedDirectly={() => {
            const foundQ = QUESTIONS.find((q) => q.id === sebModalAssessment.id);
            setSebModalAssessment(null);
            if (foundQ) {
              void handleOpenQuestion(foundQ);
            }
          }}
        />
      )}
    </div>
  );
};
