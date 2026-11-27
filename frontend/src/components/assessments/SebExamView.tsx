import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLearner } from '../../context/LearnerContext';
import { useAssessmentSession } from '../../hooks/useAssessmentSession';
import { ApplicationBasedLearningTab } from './ApplicationBasedLearningTab';
import { ProctorCamTile, ProctorStatus } from './ProctorCamTile';
import { api } from '../../lib/api';
import {
  Timer,
  Power,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Check,
  LogOut,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';

const PER_QUESTION_SECONDS = 60; // 60 seconds strict timer per question

export const SebExamView: React.FC = () => {
  const { user } = useAuth();
  const learner = useLearner();
  const exam = useAssessmentSession();

  const searchParams = new URLSearchParams(window.location.search);
  const assessmentIdParam = searchParams.get('assessmentId');
  const activeAssessmentId = assessmentIdParam || learner.data?.assessments[0]?.id || null;

  // Check if target assessment is ABL / Oral Defense / CELTM Write
  const isAblParam = searchParams.get('tab') === 'abl';
  const currentAssmt = (learner.data?.assessments || []).find((a) => a.id === activeAssessmentId);
  const isAblAssmt =
    isAblParam ||
    currentAssmt?.dimension === 'sys' ||
    currentAssmt?.title.includes('[CELTM Write]') ||
    currentAssmt?.title.includes('[Oral Defense]') ||
    currentAssmt?.title.includes('[ABL') ||
    currentAssmt?.description?.includes('Mode: written') ||
    currentAssmt?.description?.includes('Mode: verbal');

  // Single active exam mode: strictly either 'abl' or 'mcq'
  // At a time user can give only 1 assessment and cannot jump to another one.
  const isMcqMode = Boolean(activeAssessmentId) && !isAblAssmt;

  const [questionIndex, setQuestionIndex] = useState(0);
  const [questionTimeLeft, setQuestionTimeLeft] = useState<number>(PER_QUESTION_SECONDS);
  const [clockString, setClockString] = useState('');
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [proctorStatus, setProctorStatus] = useState<ProctorStatus>('VERIFIED');
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [isCamMinimized, setIsCamMinimized] = useState<boolean>(false);

  // Keep ref for auto-advancing
  const questionIndexRef = useRef(questionIndex);
  questionIndexRef.current = questionIndex;

  // Real-time wall clock in header
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setClockString(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // When in MCQ mode, open the specific assigned assessment immediately
  useEffect(() => {
    if (isMcqMode && activeAssessmentId) {
      const activeAttempt = learner.data?.attempts.find(
        (a) => a.assessment_id === activeAssessmentId && a.status === 'in_progress'
      );
      void exam.open(activeAttempt?.id || activeAssessmentId, Boolean(activeAttempt));
      setQuestionIndex(0);
      setQuestionTimeLeft(PER_QUESTION_SECONDS);
    }
  }, [isMcqMode, activeAssessmentId]);

  // Per-Question countdown timer
  useEffect(() => {
    if (!isMcqMode || !exam.attempt || exam.attempt.status !== 'in_progress') return;

    // Reset timer on question change
    setQuestionTimeLeft(PER_QUESTION_SECONDS);

    const interval = setInterval(() => {
      setQuestionTimeLeft((prev) => {
        if (prev <= 1) {
          // Timer expired for this question: auto-advance
          const currIdx = questionIndexRef.current;
          const totalQuestions = exam.attempt?.questions.length || 0;

          if (currIdx < totalQuestions - 1) {
            setQuestionIndex(currIdx + 1);
            return PER_QUESTION_SECONDS;
          } else {
            // Last question: submit exam
            clearInterval(interval);
            void exam.submit();
            return 0;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [questionIndex, isMcqMode, exam.attempt?.status]);

  const handleExitSeb = async () => {
    try {
      if (isMcqMode && exam.attempt && exam.attempt.status === 'in_progress') {
        await exam.exit();
      } else {
        await api('/abl/session/exit', { method: 'POST' }).catch(() => {});
        await api('/attempts/exit-active', { method: 'POST' }).catch(() => {});
      }
    } catch (err) {
      console.warn('Exit finalize error:', err);
    }
    window.location.href = `${window.location.origin}/?seb_quit=true`;
  };

  const handleNextQuestion = () => {
    const totalQuestions = exam.attempt?.questions.length || 0;
    if (questionIndex < totalQuestions - 1) {
      setQuestionIndex((i) => i + 1);
    } else {
      setShowSubmitConfirm(true);
    }
  };

  const handleClearResponse = () => {
    if (!activeQuestion || !exam.attempt) return;
    exam.choose(activeQuestion.id, -1);
  };

  const toggleMarkForReview = () => {
    if (!activeQuestion) return;
    setMarkedForReview((prev) => ({
      ...prev,
      [activeQuestion.id]: !prev[activeQuestion.id],
    }));
  };

  const activeQuestion = exam.attempt?.questions[questionIndex];
  const currentResponse = activeQuestion ? exam.attempt?.answers[activeQuestion.id] ?? null : null;
  const selectedChoice = typeof currentResponse === 'number' ? currentResponse : null;
  const isQuestionAnswered =
    currentResponse !== null &&
    (typeof currentResponse === 'number'
      ? currentResponse >= 0
      : String(currentResponse).trim().length > 0);

  // Format question timer
  const qMins = Math.floor(questionTimeLeft / 60);
  const qSecs = String(questionTimeLeft % 60).padStart(2, '0');
  const isTimeCritical = questionTimeLeft <= 15;

  return (
    <div className="min-h-screen bg-[#f1f5f9] text-slate-800 flex flex-col font-sans select-none antialiased">
      {/* ========================================================================= */}
      {/* 1. PROFESSIONAL INSTITUTIONAL CBT EXAM HEADER                             */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-50 bg-[#1e293b] text-white border-b border-slate-700 px-4 sm:px-6 py-2.5 flex items-center justify-between shadow-md">
        {/* Left: Institution Branding & Candidate Meta */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-blue-600 flex items-center justify-center text-white font-bold font-mono text-sm shadow-xs">
            CBT
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold tracking-wider uppercase text-white">
                CELTM Academic Examination Portal
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] font-mono font-semibold uppercase text-emerald-300 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30">
                Safe Exam Browser Active
              </span>
            </div>
            <span className="text-[11px] text-slate-300 font-mono">
              Candidate: <strong className="text-white">{user?.name || 'Verified Student'}</strong>
              {user?.id ? ` (ID: ${user.id.slice(0, 8)})` : ''} · Paper:{' '}
              <span className="text-blue-300 font-semibold">
                {isMcqMode ? exam.attempt?.title || 'Institution Assessment' : 'Technical Architectural Defense'}
              </span>
            </span>
          </div>
        </div>

        {/* Center: Per-Question Timer (in MCQ mode) */}
        {isMcqMode && exam.attempt?.status === 'in_progress' && (
          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-2.5 px-4 py-1.5 rounded-lg border font-mono transition-colors shadow-sm ${
                isTimeCritical
                  ? 'bg-rose-950/80 border-rose-500 text-rose-200 animate-pulse'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
            >
              <Timer className={`w-4 h-4 ${isTimeCritical ? 'text-rose-400' : 'text-blue-400'}`} />
              <div className="flex flex-col text-left">
                <span className="text-[9px] uppercase tracking-wider text-slate-400">
                  Question Time Remaining
                </span>
                <span className="text-base font-extrabold tracking-wider leading-tight">
                  {qMins}:{qSecs}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Right: Wall Clock, Submit Exam & Exit SEB Button */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex flex-col items-end font-mono text-xs text-right">
            <span className="text-slate-400 text-[10px] uppercase">Exam Wall Clock</span>
            <span className="text-slate-200 font-semibold">{clockString}</span>
          </div>

          {isMcqMode && exam.attempt?.status === 'in_progress' && (
            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              title="Submit final examination"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Submit Exam</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
          >
            <Power className="w-3.5 h-3.5" />
            <span>Exit Exam</span>
          </button>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. CONFIRM EXIT DIALOG                                                    */}
      {/* ========================================================================= */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-300 p-6 shadow-2xl flex flex-col gap-4 text-slate-900">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-7 h-7" />
              <h3 className="font-headline font-bold text-lg">Exit Proctored Exam?</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-sans">
              Exiting will close Safe Exam Browser. All responses submitted up to this point have been securely recorded. You will not be able to re-enter this session once exited.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer border border-slate-300"
              >
                Return to Exam
              </button>
              <button
                type="button"
                onClick={handleExitSeb}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow cursor-pointer"
              >
                Confirm Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. CONFIRM FINAL SUBMIT DIALOG                                            */}
      {/* ========================================================================= */}
      {showSubmitConfirm && exam.attempt && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-blue-500/40 p-6 shadow-2xl flex flex-col gap-4 text-slate-900">
            <div className="flex items-center gap-3 text-blue-600">
              <CheckCircle2 className="w-7 h-7" />
              <h3 className="font-headline font-bold text-lg">Submit Final Assessment</h3>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-around text-center text-xs font-mono">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Total</span>
                <span className="text-base font-extrabold text-slate-800">{exam.attempt.questions.length}</span>
              </div>
              <div className="border-r border-slate-200" />
              <div>
                <span className="text-emerald-600 block text-[10px] uppercase font-bold">Answered</span>
                <span className="text-base font-extrabold text-emerald-600">
                  {Object.values(exam.attempt.answers).filter((v) =>
                    typeof v === 'number' ? v >= 0 : typeof v === 'string' && v.trim().length > 0
                  ).length}
                </span>
              </div>
              <div className="border-r border-slate-200" />
              <div>
                <span className="text-amber-600 block text-[10px] uppercase font-bold">Unanswered</span>
                <span className="text-base font-extrabold text-amber-600">
                  {exam.attempt.questions.length -
                    Object.values(exam.attempt.answers).filter((v) =>
                      typeof v === 'number' ? v >= 0 : typeof v === 'string' && v.trim().length > 0
                    ).length}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to finish and submit your exam? You cannot modify answers after submission.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer border border-slate-300"
              >
                Back to Questions
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubmitConfirm(false);
                  void exam.submit();
                }}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow cursor-pointer"
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MAIN EXAM RUNTIME WORKSPACE                                            */}
      {/* ========================================================================= */}
      <main className="flex-1 w-full max-w-[1520px] mx-auto p-4 sm:p-6 flex flex-col">
        {/* OPTION A: Oral Defense or CELTM Write (ABL) */}
        {!isMcqMode && (
          <ApplicationBasedLearningTab isSebMode={true} assessmentId={activeAssessmentId || undefined} />
        )}

        {/* OPTION B: Professional CBT MCQ Examination Engine (Institutional CBT Theme) */}
        {isMcqMode && (
          <div className="flex-1 flex flex-col">
            {/* Loading state */}
            {exam.busy && !exam.attempt ? (
              <div className="flex-1 p-16 text-center flex flex-col items-center justify-center gap-3">
                <span className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                <span className="font-mono text-xs text-slate-600">
                  Loading secure proctored examination paper...
                </span>
              </div>
            ) : exam.attempt?.status === 'submitted' ? (
              /* EXAM OVER VIEW (Strictly Safe to Exit with no scorecard inside SEB) */
              <div className="max-w-xl mx-auto w-full my-auto p-8 sm:p-10 rounded-2xl bg-white border border-slate-200 text-center flex flex-col items-center justify-center gap-6 shadow-xl">
                <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shadow-xs">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <span className="font-mono text-xs text-emerald-700 uppercase font-bold tracking-wider px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200">
                    Session Concluded · Safe to Exit
                  </span>
                  <h3 className="text-2xl font-headline font-bold text-slate-900 pt-2">
                    Examination Completed
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                    Your assessment answers have been cryptographically sealed and recorded on the academic institutional server.
                  </p>
                </div>

                <div className="w-full max-w-sm p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-600 space-y-2 text-left">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Proctored Lockdown Session Closed</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-normal">
                    It is now safe to exit Safe Exam Browser. Your scores, scorecard, and detailed rubric feedback can be reviewed from your candidate dashboard in standard browser.
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      if (activeAssessmentId) {
                        await exam.open(activeAssessmentId, false, true);
                        setQuestionIndex(0);
                        setQuestionTimeLeft(PER_QUESTION_SECONDS);
                      }
                    }}
                    className="px-6 py-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-mono text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reattempt Examination</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExitSeb}
                    className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-mono text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-2"
                  >
                    <Power className="w-4 h-4" />
                    <span>Exit Safe Exam Browser</span>
                  </button>
                </div>
              </div>
            ) : activeQuestion ? (
              /* TWO-COLUMN PROFESSIONAL INSTITUTIONAL CBT WORKSPACE (Inspired by Image 9) */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 items-start">
                {/* ------------------------------------------------------------- */}
                {/* LEFT MAIN PANEL (8 COLS / ~70%): Question & Answer Workspace  */}
                {/* ------------------------------------------------------------- */}
                <div className="lg:col-span-8 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-h-[580px]">
                  {/* Question Bar Header */}
                  <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="px-3 py-1 rounded bg-blue-600 text-white font-mono text-xs font-bold shadow-xs">
                        Question {questionIndex + 1}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        of {exam.attempt?.questions.length}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className="px-2.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] uppercase font-bold">
                        {activeQuestion.dimension}
                      </span>
                      <span className="text-slate-600 text-[11px] font-semibold">
                        Marks: +1.00 / 0.00
                      </span>
                    </div>
                  </div>

                  {/* Question Stem */}
                  <div className="p-6 sm:p-8 flex-1 flex flex-col gap-6">
                    <div className="text-slate-900 font-sans text-base sm:text-lg font-semibold leading-relaxed border-b border-slate-100 pb-5">
                      {activeQuestion.stem}
                    </div>

                    {/* Question Interactive Input: Short Answer / Long Answer / Multiple Choice */}
                    {activeQuestion.type === 'short-answer' ? (
                      <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                        <label className="text-xs font-mono font-bold text-slate-700 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[16px] text-blue-600">edit_note</span>
                          <span>Deterministic Short Answer Response:</span>
                        </label>
                        <input
                          type="text"
                          value={String(currentResponse ?? '')}
                          onChange={(e) => {
                            if (exam.attempt?.status === 'in_progress') {
                              exam.choose(activeQuestion.id, e.target.value);
                            }
                          }}
                          placeholder="Type your exact deterministic answer (e.g. constant, O(log n), 42)..."
                          className="w-full p-4 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-blue-600 focus:border-blue-600 bg-white shadow-xs"
                        />
                        <p className="text-[11px] text-slate-500 font-sans">
                          Deterministic questions are evaluated directly against the teacher's configured answer key upon completion.
                        </p>
                      </div>
                    ) : activeQuestion.type === 'long-answer' ? (
                      <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                        <label className="text-xs font-mono font-bold text-slate-700 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[16px] text-purple-600">subject</span>
                          <span>Technical Formulation (Long Answer):</span>
                        </label>
                        <textarea
                          rows={6}
                          value={String(currentResponse ?? '')}
                          onChange={(e) => {
                            if (exam.attempt?.status === 'in_progress') {
                              exam.choose(activeQuestion.id, e.target.value);
                            }
                          }}
                          placeholder="Provide your complete technical explanation, system invariants, and reasoning..."
                          className="w-full p-4 rounded-xl border border-slate-300 text-sm font-sans text-slate-900 focus:outline-purple-600 focus:border-purple-600 bg-white leading-relaxed shadow-xs"
                        />
                      </div>
                    ) : (
                      /* Radio Options List */
                      <div className="flex flex-col gap-3">
                        {activeQuestion.options.map((opt, idx) => {
                          const isSelected = selectedChoice === idx;
                          const optionLetter = String.fromCharCode(65 + idx);

                          return (
                            <div
                              key={idx}
                              onClick={() => {
                                if (exam.attempt?.status === 'in_progress') {
                                  exam.choose(activeQuestion.id, idx);
                                }
                              }}
                              className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center gap-4 ${
                                isSelected
                                  ? 'bg-blue-50/90 border-blue-600 ring-2 ring-blue-500/20 text-blue-950 font-medium shadow-xs'
                                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 text-slate-800'
                              }`}
                            >
                              {/* Option Radio Letter */}
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold font-mono shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-slate-100 border border-slate-300 text-slate-600'
                                }`}
                              >
                                {optionLetter}
                              </div>

                              {/* Option Text */}
                              <span className="text-xs sm:text-sm font-sans leading-relaxed flex-1">
                                {opt}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Bottom Action Bar */}
                  <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleClearResponse}
                        disabled={!isQuestionAnswered}
                        className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-xs font-mono text-slate-700 transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                        <span>Clear Response</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleMarkForReview}
                        className={`px-3.5 py-2 rounded-lg border text-xs font-mono transition-colors cursor-pointer flex items-center gap-1.5 ${
                          markedForReview[activeQuestion.id]
                            ? 'bg-amber-100 border-amber-400 text-amber-900 font-bold'
                            : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>{markedForReview[activeQuestion.id] ? 'Marked for Review' : 'Mark for Review'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                        disabled={questionIndex === 0}
                        className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-xs font-medium text-slate-700 transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Previous</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <span>
                          {questionIndex < (exam.attempt?.questions.length ?? 0) - 1
                            ? 'Save & Next'
                            : 'Save & Review'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowSubmitConfirm(true)}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                        title="Submit exam whenever you are done"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Submit Exam</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ------------------------------------------------------------- */}
                {/* RIGHT SIDE PANEL (4 COLS / ~30%): Question Palette            */}
                {/* ------------------------------------------------------------- */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                  {/* Standard Institutional Question Palette Grid (Inspired by Image 9) */}
                  <div className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col gap-4 shadow-sm">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-800">
                        Question Palette
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 font-semibold">
                        Total: {exam.attempt?.questions.length || 0}
                      </span>
                    </div>

                    {/* Legend (TCS iON / CBT Standard) */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded bg-emerald-600 text-white font-bold flex items-center justify-center text-[8px]">
                          ✓
                        </span>
                        <span>Answered</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded bg-rose-600 text-white font-bold flex items-center justify-center text-[8px]">
                          •
                        </span>
                        <span>Not Answered</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded bg-amber-500 text-white font-bold flex items-center justify-center text-[8px]">
                          ?
                        </span>
                        <span>For Review</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded bg-slate-200 border border-slate-300 text-slate-600 flex items-center justify-center text-[8px]">
                          -
                        </span>
                        <span>Not Visited</span>
                      </div>
                    </div>

                    {/* Question Matrix Numbers */}
                    <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-100">
                      {exam.attempt?.questions.map((q, idx) => {
                        const ansVal = exam.attempt?.answers[q.id];
                        const isAns =
                          ansVal !== undefined &&
                          (typeof ansVal === 'number'
                            ? ansVal >= 0
                            : typeof ansVal === 'string' && ansVal.trim().length > 0);
                        const isCurr = idx === questionIndex;
                        const isRev = markedForReview[q.id];

                        let statusClasses = 'bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200';
                        if (isRev) {
                          statusClasses = 'bg-amber-500 text-white font-bold hover:bg-amber-600';
                        } else if (isAns) {
                          statusClasses = 'bg-emerald-600 text-white font-bold hover:bg-emerald-500';
                        } else if (isCurr) {
                          statusClasses = 'bg-rose-600 text-white font-bold ring-2 ring-rose-400';
                        }

                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setQuestionIndex(idx)}
                            className={`h-9 rounded-md font-mono text-xs font-bold flex items-center justify-center transition-all cursor-pointer shadow-2xs ${statusClasses} ${
                              isCurr ? 'ring-2 ring-blue-600 ring-offset-1' : ''
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    {/* Final Submission Button */}
                    <div className="pt-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setShowSubmitConfirm(true)}
                        className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4" />
                        <span>Submit Final Examination</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Fallback to situational engineering workspace: eliminates white screen if assessment has 0 MCQ bank questions */
              <ApplicationBasedLearningTab isSebMode={true} assessmentId={activeAssessmentId || undefined} />
            )}
          </div>
        )}
      </main>

      {/* FLOATING CORNER WEBCAM PROCTOR TILE (Corner PiP, strictly not in middle body beside question) */}
      {isMcqMode && exam.attempt?.status === 'in_progress' && (
        <div className="fixed bottom-4 right-4 z-50 transition-all">
          {isCamMinimized ? (
            <button
              type="button"
              onClick={() => setIsCamMinimized(false)}
              className="px-3 py-2 rounded-full bg-slate-900/90 text-white border border-slate-700 shadow-xl flex items-center gap-2 font-mono text-[11px] cursor-pointer hover:bg-slate-800 transition-all backdrop-blur-md"
              title="Expand Proctor Camera"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="material-symbols-outlined text-[14px]">videocam</span>
              <span className="font-bold">PROCTOR ACTIVE</span>
            </button>
          ) : (
            <div className="w-56 sm:w-64 bg-slate-900/95 text-white border-2 border-slate-700 rounded-2xl shadow-2xl p-2.5 backdrop-blur-md flex flex-col gap-2">
              <div className="flex items-center justify-between pb-1 border-b border-slate-800">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>PROCTOR CAM</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCamMinimized(true)}
                  className="w-5 h-5 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                  title="Minimize to Corner Pill"
                >
                  <span className="material-symbols-outlined text-[14px]">minimize</span>
                </button>
              </div>
              <ProctorCamTile
                compact={true}
                onStatusChange={(status) => setProctorStatus(status)}
              />
              <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 px-0.5">
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[11px] text-blue-400">mic</span>
                  <span>Audio Monitored</span>
                </span>
                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                  <span className="material-symbols-outlined text-[11px]">lock</span>
                  <span>SEB Lock</span>
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
