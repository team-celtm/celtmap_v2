import React, { useState, useEffect, useRef } from 'react';
import { api, setSebAuthToken } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useLearner } from '../../context/LearnerContext';
import { SebLaunchModal } from './SebLaunchModal';
import { ProctorCamTile } from './ProctorCamTile';
import { CeltmWriteEditor } from './CeltmWriteEditor';
import { Mic, FileText, ShieldCheck, CheckCircle2, AlertTriangle, ArrowRight, RefreshCw, Award, Power, Check } from 'lucide-react';

interface AblScenario {
  id: string;
  career_id?: string;
  career_name?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  dimension?: string;
  scenario_title: string;
  scenario_context: string;
  read_time_seconds?: number;
  verbal_time_seconds?: number;
  rubric_criteria?: string[];
  expected_invariants?: string[];
  sample_solution_outline?: string;
  invariant_count?: number;
}

interface EvaluationResult {
  scenario_id: string;
  difficulty: string;
  title: string;
  transcript: string;
  submission_mode?: 'verbal' | 'written';
  scores: {
    technical: number;
    tradeoff: number;
    communication: number;
    total: number;
  };
  feedback: string;
  matched_invariants: string[];
  submitted_at: string;
  ai_probability?: number;
  plagiarism_report?: any;
  readiness_impact?: number;
}

interface AblSessionResponse {
  attempt: {
    id: string;
    student_id: string;
    career_id: string;
    career_name: string;
    current_index: number;
    status: 'in_progress' | 'completed';
    responses: EvaluationResult[];
    total_score: number | null;
    readiness_impact?: number;
    created_at?: string;
  };
  scenarios: AblScenario[];
  currentIndex: number;
  careerName: string;
  history: Array<{
    id: string;
    career_name: string;
    total_score: number;
    feedback_summary: string;
    completed_at: string;
    readiness_impact?: number;
  }>;
  isPreloaded?: boolean;
  isOnDemand?: boolean;
}

interface ApplicationBasedLearningTabProps {
  isSebMode?: boolean;
  assessmentId?: string;
}

export const ApplicationBasedLearningTab: React.FC<ApplicationBasedLearningTabProps> = ({
  isSebMode = false,
  assessmentId,
}) => {
  const { showToast } = useToast();
  const learner = useLearner();

  // Use preloaded data from LearnerContext when available for 0ms loading time
  const [sessionData, setSessionData] = useState<AblSessionResponse | null>(() => {
    return (learner?.preloadedAbl as AblSessionResponse) || null;
  });
  const [loading, setLoading] = useState(() => !learner?.preloadedAbl);
  const [error, setError] = useState('');
  const [isSebModalOpen, setIsSebModalOpen] = useState(false);

  // Phase inside scenario: 'read' | 'verbal' | 'review' | 'done'
  const [phase, setPhase] = useState<'read' | 'verbal' | 'review' | 'done'>('read');
  const [timeRemaining, setTimeRemaining] = useState(60);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingNew, setIsGeneratingNew] = useState(false);

  // Verbal & Written Answer State
  const [defenseMode, setDefenseMode] = useState<'verbal' | 'written'>('verbal');
  const [writtenContent, setWrittenContent] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micError, setMicError] = useState<string>('');
  const [currentEvaluation, setCurrentEvaluation] = useState<EvaluationResult | null>(null);

  // Speech Recognition & Media Recorder Refs
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  // Live Camera Proctoring Refs & State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [isCamMinimized, setIsCamMinimized] = useState<boolean>(false);

  const startCamera = async () => {
    try {
      if (cameraStreamRef.current) {
        if (videoRef.current && videoRef.current.srcObject !== cameraStreamRef.current) {
          videoRef.current.srcObject = cameraStreamRef.current;
        }
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 400 }, height: { ideal: 300 }, facingMode: 'user' },
      });
      cameraStreamRef.current = stream;
      setHasCameraPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (e: any) {
      setHasCameraPermission(false);
      setCameraError(e?.message || 'Camera permission required for proctored defense.');
    }
  };

  const stopCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    setHasCameraPermission(null);
  };

  useEffect(() => {
    if (isSebMode && (phase === 'read' || phase === 'verbal')) {
      void startCamera();
    } else {
      stopCamera();
    }
  }, [isSebMode, phase]);

  useEffect(() => {
    if (videoRef.current && cameraStreamRef.current && videoRef.current.srcObject !== cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
    }
  });

  // 1. Load active ABL Session
  const loadSession = async () => {
    setLoading(true);
    setError('');
    try {
      const q = assessmentId ? `?assessmentId=${encodeURIComponent(assessmentId)}` : '';
      let res: AblSessionResponse;
      try {
        res = await api<AblSessionResponse>(`/abl/session${q}`);
      } catch (err) {
        // If in SEB or ticket available, attempt immediate ticket exchange recovery
        const searchTicket = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('seb_ticket') : null;
        const storedTicket = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('celtm_seb_ticket') : null;
        const ticket = searchTicket || storedTicket;
        if (ticket) {
          const exchangeRes = await fetch('/api/seb/exchange-ticket', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticket }),
          }).catch(() => null);
          if (exchangeRes && exchangeRes.ok) {
            const data = await exchangeRes.json().catch(() => null);
            if (data?.accessToken) {
              setSebAuthToken(data.accessToken);
            }
            res = await api<AblSessionResponse>(`/abl/session${q}`);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
      setSessionData(res);
      if (learner?.setPreloadedAbl) {
        learner.setPreloadedAbl(res);
      }

      if (res.attempt.status === 'completed' || res.currentIndex >= res.scenarios.length) {
        setPhase('done');
        if (isSebMode) {
          window.location.href = `${window.location.origin}/?seb_quit=true`;
          return;
        }
      } else {
        const scenario = res.scenarios[res.currentIndex] || res.scenarios[0];
        setPhase('read');
        setTimeRemaining(scenario?.read_time_seconds || 60);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load oral defense scenarios.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sessionData) {
      loadSession();
    } else {
      if (sessionData.attempt.status === 'completed' || sessionData.currentIndex >= sessionData.scenarios.length) {
        setPhase('done');
        if (isSebMode) {
          window.location.href = `${window.location.origin}/?seb_quit=true`;
          return;
        }
      } else {
        const scenario = sessionData.scenarios[sessionData.currentIndex] || sessionData.scenarios[0];
        setPhase('read');
        setTimeRemaining(scenario?.read_time_seconds || 60);
      }
    }
    return () => {
      stopRecording();
      stopCamera();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Current active scenario based on attempt current_index
  const currentScenario: AblScenario | null = sessionData
    ? sessionData.scenarios[sessionData.currentIndex] || null
    : null;

  // 2. Automated Countdown Timer for Phase 1 & 2
  useEffect(() => {
    // CRITICAL SECURITY ENFORCEMENT: Countdown timers and recording MUST NEVER run in standard browser!
    if (!isSebMode) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    if (phase !== 'read' && phase !== 'verbal') {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          const isWritten = (currentScenario as any)?.submission_mode === 'written';
          if (phase === 'read') {
            if (isWritten) {
              handleStartWriting();
              return (currentScenario as any)?.write_time_seconds || 300;
            } else {
              handleStartVerbal();
              return currentScenario?.verbal_time_seconds || 90;
            }
          } else if (phase === 'verbal') {
            if (isWritten) {
              handleFinishVerbal(writtenContent, 'written');
            } else {
              handleFinishVerbal();
            }
            return 0;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, currentScenario?.id, isSebMode, writtenContent]);

  // 3A. Start Written Response Phase (No Audio, Generous Timer)
  const handleStartWriting = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setPhase('verbal');
    const writeSeconds = (currentScenario as any)?.write_time_seconds || 300;
    setTimeRemaining(writeSeconds);
  };

  // 3B. Start Verbal Recording Phase (Microphone Active)
  const handleStartVerbal = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setPhase('verbal');
    const verbalSeconds = currentScenario?.verbal_time_seconds || 90;
    setTimeRemaining(verbalSeconds);
    startRecording();
  };

  // 4. In-Browser Speech Recognition & Audio Capture
  const startRecording = async () => {
    setIsRecording(true);
    setLiveTranscript('');
    audioChunksRef.current = [];

    // A. Native Web Speech Recognition for instant zero-latency transcript
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';

        rec.onresult = (event: any) => {
          let accumulated = '';
          for (let i = 0; i < event.results.length; i++) {
            accumulated += event.results[i][0].transcript + ' ';
          }
          setLiveTranscript(accumulated.trim());
        };

        rec.onerror = () => {
          // Keep recording active even if recognition reports warning
        };

        rec.start();
        recognitionRef.current = rec;
      } catch {
        // Fallback silently to MediaRecorder
      }
    }

    // B. MediaRecorder for high-fidelity audio stream
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mr.start(250);
    } catch (err: any) {
      setIsRecording(false);
      setMicError(err?.message || 'Microphone access denied or hardware not detected. Please verify browser permissions or switch to Written mode.');
      showToast('Microphone access blocked. You can submit in Written Mode.', 'error');
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      } catch {}
      mediaRecorderRef.current = null;
    }
  };

  // 5. Submit verbal or written answer for AI evaluation
  const handleFinishVerbal = async (overrideText?: string, modeOverride?: 'verbal' | 'written') => {
    if (timerRef.current) clearInterval(timerRef.current);
    stopRecording();
    if (!sessionData || !currentScenario) return;

    setIsSubmitting(true);
    try {
      const mode = modeOverride || ((currentScenario as any)?.submission_mode === 'written' ? 'written' : defenseMode);
      const textToSubmit = overrideText !== undefined ? overrideText : (mode === 'written' ? writtenContent : liveTranscript);

      const formData = new FormData();
      formData.append('attempt_id', sessionData.attempt.id);
      formData.append('scenario_id', currentScenario.id);
      formData.append('transcript', textToSubmit.trim());
      formData.append('submission_mode', mode);

      if (mode === 'verbal' && audioChunksRef.current.length > 0) {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        formData.append('audio', audioBlob, 'candidate-verbal-defense.webm');
      }

      const res = await api<{
        ok: boolean;
        evaluation: EvaluationResult;
        isCompleted: boolean;
        nextIndex: number;
        overallScore: number;
        readinessImpact?: number;
      }>('/abl/evaluate', {
        method: 'POST',
        body: formData,
      });

      if (res.isCompleted) {
        // Trigger live refresh of learner capability readiness readings
        void learner?.reload?.();
        if (isSebMode) {
          // In SEB mode, all 3 questions are completed! Conclude exam and exit SEB!
          setPhase('done');
          showToast('Examination completed! Concluding Safe Exam Browser session...', 'success');
          setTimeout(() => {
            window.location.href = `${window.location.origin}/?seb_quit=true`;
          }, 1200);
          return;
        }
      }

      setCurrentEvaluation(res.evaluation);
      setPhase('review');
      showToast(`Scenario evaluated! Score: ${res.evaluation.scores.total}/100`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Evaluation failed.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // 6. Proceed to Next Scenario or Complete Exam & Exit SEB
  const handleProceedNext = async () => {
    const isCompletedAttempt = sessionData && (
      sessionData.currentIndex + 1 >= sessionData.scenarios.length ||
      sessionData.attempt?.status === 'completed'
    );

    if (isCompletedAttempt) {
      setPhase('done');
      if (isSebMode) {
        window.location.href = `${window.location.origin}/?seb_quit=true`;
      }
      return;
    }

    setCurrentEvaluation(null);
    setLiveTranscript('');
    await loadSession();
  };

  // 7. Reset session for clean attempt
  const handleResetSession = async () => {
    try {
      await api('/abl/session/reset', { method: 'POST' });
      await loadSession();
      showToast('Oral defense reset. Starting fresh attempt!');
    } catch {
      showToast('Unable to reset session.', 'error');
    }
  };

  // 8. Generate New Situational Drill At Will (even if completed one today)
  const handleGenerateOnDemand = async () => {
    setIsGeneratingNew(true);
    try {
      const res = await api<AblSessionResponse>('/abl/generate-new', {
        method: 'POST',
      });
      setSessionData(res);
      if (learner?.setPreloadedAbl) {
        learner.setPreloadedAbl(res);
      }
      setCurrentEvaluation(null);
      setLiveTranscript('');
      const scenario = res.scenarios[0];
      setPhase('read');
      setTimeRemaining(scenario?.read_time_seconds || 60);
      showToast('Generated fresh situational assessment on demand!');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to generate assessment', 'error');
    } finally {
      setIsGeneratingNew(false);
    }
  };

  if (loading) {
    return (
      <div className="p-16 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-center space-y-4">
        <span className="w-8 h-8 rounded-full border-3 border-purple-600 border-t-transparent animate-spin inline-block" />
        <p className="text-xs sm:text-sm font-mono text-on-surface-variant font-bold">
          Checking database for cached career scenarios & loading oral defense node...
        </p>
      </div>
    );
  }

  if (error || !sessionData) {
    return (
      <div className="p-10 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-rose-500/30 text-center space-y-4">
        <span className="material-symbols-outlined text-4xl text-rose-500">error</span>
        <p className="text-sm text-rose-600 font-semibold">{error || 'Could not load scenarios'}</p>
        <button
          onClick={() => {
            setError('');
            setLoading(true);
            void loadSession();
          }}
          className="px-5 py-2.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition-all"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn text-on-surface">
      {/* SEB LAUNCH MODAL */}
      <SebLaunchModal
        isOpen={isSebModalOpen}
        onClose={() => setIsSebModalOpen(false)}
        assessmentTitle="Application-Based Learning Oral Defense"
        isAbl={true}
      />

      {/* TOP BANNER & CONTROLS */}
      {isSebMode ? (
        <div className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs text-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-mono font-bold uppercase tracking-wider border border-blue-200">
                Application-Based Learning (ABL)
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold border border-slate-200">
                Target Role: {sessionData.careerName}
              </span>
            </div>
            <h2 className="text-xl font-headline font-bold text-slate-900 mt-1">
              Oral Architectural Defense Examination
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              3 timed, progressive production scenarios (Easy, Medium, Hard). Read the scenario, verbalize your architectural invariants, and submit under continuous proctoring.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-mono text-xs font-bold border border-emerald-200 flex items-center gap-1.5 shadow-2xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Safe Exam Browser Monitored</span>
            </span>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-3xl bg-gradient-to-r from-purple-900/40 via-indigo-900/30 to-surface-container-low border border-purple-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-full bg-purple-600 text-white text-[11px] font-mono font-bold uppercase tracking-wider shadow-xs">
                Application-Based Learning (ABL)
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold border border-purple-500/25">
                Target: {sessionData.careerName}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-[10px] font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Preloaded & Cached
              </span>
              {sessionData.attempt.created_at && (
                <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-mono text-[10px] text-on-surface-variant font-medium border border-outline-variant/20">
                  Assigned: {new Date(sessionData.attempt.created_at).toLocaleDateString()} {new Date(sessionData.attempt.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
            <h2 className="font-headline font-extrabold text-xl sm:text-2xl text-on-surface dark:text-white">
              Oral Engineering Defense
            </h2>
            <p className="text-xs text-on-surface-variant max-w-2xl leading-relaxed">
              3 timed, progressive production scenarios (Easy, Medium, Hard). Read the scenario, verbalize your architectural invariants, and receive automated speech-to-text rubric evaluation that directly elevates your career readiness.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              disabled={isGeneratingNew}
              onClick={handleGenerateOnDemand}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-50"
              title="Generate a brand new assessment at will, even if you already completed one today"
            >
              <span className={`material-symbols-outlined text-[16px] ${isGeneratingNew ? 'animate-spin' : ''}`}>
                {isGeneratingNew ? 'sync' : 'auto_mode'}
              </span>
              <span>{isGeneratingNew ? 'Generating...' : 'Generate Drill at Will'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSebModalOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-surface-container hover:bg-surface-container-high border border-purple-500/30 text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-[18px]">screen_lock_rotation</span>
              <span>Launch in SEB</span>
            </button>

            <button
              type="button"
              onClick={handleResetSession}
              className="px-3.5 py-2.5 rounded-2xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/30 text-xs font-semibold text-on-surface flex items-center gap-1.5 transition-all cursor-pointer"
              title="Restart current drill from Level 1"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}

      {/* 3-STEP DIFFICULTY PROGRESS BAR */}
      <div className="grid grid-cols-3 gap-3">
        {sessionData.scenarios.map((s, idx) => {
          const isDone = idx < sessionData.currentIndex;
          const isCurrent = idx === sessionData.currentIndex;
          const label = idx === 0 ? 'Level 1: Easy' : idx === 1 ? 'Level 2: Medium' : 'Level 3: Hard';

          if (isSebMode) {
            return (
              <div
                key={s.id}
                className={`p-3.5 rounded-xl border transition-all flex items-center justify-between shadow-2xs ${
                  isDone
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                    : isCurrent
                    ? 'bg-blue-50 border-blue-500 text-blue-950 font-bold ring-2 ring-blue-500/20'
                    : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-400 border border-slate-200'
                    }`}
                  >
                    {isDone ? '✓' : idx + 1}
                  </span>
                  <div className="truncate">
                    <span className="block text-xs truncate">{label}</span>
                    <span className="text-[10px] uppercase font-mono block truncate opacity-75">
                      {(s.dimension || 'sys').toUpperCase()} Invariant
                    </span>
                  </div>
                </div>
                {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
              </div>
            );
          }

          return (
            <div
              key={s.id}
              className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between ${
                isDone
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-surface-container-low/70 border-outline-variant/30 text-on-surface-variant'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {isDone ? '✓' : '🔒'}
                </span>
                <div className="truncate">
                  <span className="block font-bold text-xs truncate">{label}</span>
                  <span className="text-[10px] uppercase font-mono block truncate opacity-80">
                    {(s.dimension || 'sys').toUpperCase()} Invariant
                  </span>
                </div>
              </div>
              {isDone ? (
                <span className="material-symbols-outlined text-[18px]">verified</span>
              ) : (
                <span className="material-symbols-outlined text-[16px] text-on-surface-variant opacity-60">lock</span>
              )}
            </div>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* STANDARD BROWSER LOCKED VIEW: SEB REQUIRED PROCTORING GATEWAY            */}
      {/* ========================================================================= */}
      {!isSebMode && phase !== 'done' && (
        <div className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border-2 border-purple-500/30 shadow-xl overflow-hidden p-8 sm:p-10 flex flex-col items-center text-center space-y-6">
          <div className="w-16 h-16 rounded-3xl bg-purple-600/15 text-purple-600 dark:text-purple-300 border border-purple-500/30 flex items-center justify-center shadow-inner">
            <span className="material-symbols-outlined text-[36px]">screen_lock_rotation</span>
          </div>

          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-mono text-xs font-bold uppercase tracking-wider">
              <span className="material-symbols-outlined text-[16px]">lock</span>
              <span>Proctored Lockdown Required</span>
            </div>
            <h3 className="font-headline font-bold text-2xl sm:text-3xl text-on-surface dark:text-white">
              Safe Exam Browser (SEB) Required
            </h3>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              To guarantee assessment integrity and enable audio transcription for oral architectural defense, this examination runs strictly within the <strong>Safe Exam Browser (SEB)</strong> environment. Questions and preparation timers are locked until accessed via SEB.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="w-full max-w-md space-y-3">
            <button
              type="button"
              onClick={() => setIsSebModalOpen(true)}
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">rocket_launch</span>
              <span>Launch in Safe Exam Browser (1-Click)</span>
            </button>

            <div className="flex items-center justify-center gap-3 pt-1">
              <a
                href="https://safeexambrowser.org/download_en.html"
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/30 text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1.5 transition-all"
              >
                <span>Download Safe Exam Browser (Windows/macOS)</span>
                <span className="material-symbols-outlined text-[14px]">open_in_new</span>
              </a>
            </div>
          </div>

          {/* Security Features List */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl pt-2">
            <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col items-center gap-1.5 text-center">
              <span className="material-symbols-outlined text-purple-500 text-[22px]">mic</span>
              <span className="font-bold text-xs text-on-surface">Hardware Mic Lock</span>
              <span className="text-[10px] text-on-surface-variant leading-tight">Direct speech-to-text invariant grading</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col items-center gap-1.5 text-center">
              <span className="material-symbols-outlined text-purple-500 text-[22px]">block</span>
              <span className="font-bold text-xs text-on-surface">No Window Switching</span>
              <span className="text-[10px] text-on-surface-variant leading-tight">Prevents background search and AI paste</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col items-center gap-1.5 text-center">
              <span className="material-symbols-outlined text-purple-500 text-[22px]">verified</span>
              <span className="font-bold text-xs text-on-surface">Passport Elevation</span>
              <span className="text-[10px] text-on-surface-variant leading-tight">Direct boost to career readiness score</span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 1 & 2: LIVE SCENARIO READ & VERBAL/WRITTEN DEFENSE (SEB EXCLUSIVE)  */}
      {/* ========================================================================= */}
      {isSebMode && (phase === 'read' || phase === 'verbal') && currentScenario && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col text-slate-900">
          {/* Header Bar with Live Timers */}
          <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 text-slate-800">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono uppercase tracking-wider font-extrabold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  Scenario {sessionData.currentIndex + 1} of 3 · {currentScenario.difficulty.toUpperCase()}
                </span>
                {(currentScenario as any)?.submission_mode === 'written' ? (
                  <span className="text-[10px] font-mono uppercase tracking-wider font-extrabold px-2.5 py-0.5 rounded-md bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">edit_note</span>
                    <span>Format: Written Exam (1 of 3)</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-mono uppercase tracking-wider font-extrabold px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px] text-rose-600 animate-pulse">mic</span>
                    <span>Format: Audio Defense Exam (2 of 3)</span>
                  </span>
                )}
              </div>
              <h3 className="font-headline font-bold text-lg sm:text-xl text-slate-900 mt-1.5">
                {currentScenario.scenario_title}
              </h3>
            </div>

            {/* Countdown Clock Badge & Instant Submit Exam Button */}
            <div className="flex items-center gap-3 self-end sm:self-auto flex-wrap">
              {(currentScenario as any)?.submission_mode === 'written' && (
                <button
                  type="button"
                  disabled={isSubmitting || !writtenContent.trim()}
                  onClick={() => handleFinishVerbal(writtenContent, 'written')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-mono font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  title={writtenContent.trim() ? "Click to submit your written response immediately" : "Write your response in the editor below to enable submission"}
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isSubmitting ? 'Submitting...' : 'Submit Exam'}</span>
                </button>
              )}

              <div
                className={`px-4 py-2 rounded-xl flex items-center gap-2 font-mono font-bold text-xs sm:text-sm border shadow-2xs ${
                  phase === 'read'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : (currentScenario as any)?.submission_mode === 'written'
                    ? 'bg-blue-50 border-blue-400 text-blue-900'
                    : 'bg-rose-50 border-rose-400 text-rose-900 animate-pulse'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {(currentScenario as any)?.submission_mode === 'written'
                    ? phase === 'read'
                      ? 'timer'
                      : 'edit_document'
                    : phase === 'read'
                    ? 'timer'
                    : 'mic'}
                </span>
                <span>
                  {(currentScenario as any)?.submission_mode === 'written'
                    ? phase === 'read'
                      ? 'Read & Prep: '
                      : 'Writing Time: '
                    : phase === 'read'
                    ? 'Read & Prep: '
                    : 'Speaking Time: '}
                  {Math.floor(timeRemaining / 60)}:
                  {String(timeRemaining % 60).padStart(2, '0')}
                </span>
              </div>
            </div>
          </div>

          {/* Active Exam Workspace (Context & Technical Response) */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* Problem Statement & Constraints (Full Width, uncluttered by camera) */}
            <div className="w-full p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase font-bold text-slate-600 tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-amber-600">crisis_alert</span>
                  Production Situation & Problem Statement:
                </span>
                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-mono text-[10px] font-bold border border-blue-200">
                  Tier: {currentScenario.difficulty.toUpperCase()}
                </span>
              </div>
              <p className="font-medium text-sm sm:text-base leading-relaxed text-slate-900">
                {currentScenario.scenario_context}
              </p>
              <div className="pt-2 border-t border-slate-200 flex items-center gap-4 text-[11px] text-slate-600 font-mono">
                <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                  <span className="material-symbols-outlined text-[14px]">lock</span>
                  Strict Exam Mode (Hints Withheld)
                </span>
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-blue-600">schedule</span>
                  {phase === 'read' ? 'Preparation Phase' : 'Response Phase'}
                </span>
              </div>
            </div>

            {/* FLOATING CORNER WEBCAM PROCTOR TILE (Corner PiP, strictly not in middle body beside question) */}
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
                  <ProctorCamTile compact={true} />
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

            {/* SEPARATED SUBMISSION MODE: STRICTLY VOICE OR CELTM WRITE (NO TOGGLE) */}
            {(currentScenario as any)?.submission_mode === 'written' ? (
              /* CELTM WRITE (DOCUMENT-BASED TECHNICAL SPECIFICATION) */
              <div className="space-y-4 pt-2">
                {/* PHASE 1: WRITTEN PREPARATION CALLOUT */}
                {phase === 'read' && (
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-0.5 text-center sm:text-left">
                      <strong className="block font-bold text-sm text-blue-950">
                        Preparation Window: Technical Brief Formulation
                      </strong>
                      <span className="text-xs text-slate-600">
                        Review target invariants. When preparation countdown completes, writing time begins. You can start writing immediately below:
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartWriting}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-mono font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit_note</span>
                      <span>Begin Writing Now →</span>
                    </button>
                  </div>
                )}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-blue-700">
                      CELTM Write Technical Sheet
                    </span>
                    <h4 className="font-headline font-bold text-sm text-slate-900">
                      Draft your technical architecture response
                    </h4>
                  </div>
                  <span className="text-xs text-slate-500 font-mono">
                    Target: Address all {currentScenario.invariant_count ?? currentScenario.expected_invariants?.length ?? 3} expected invariants
                  </span>
                </div>

                <CeltmWriteEditor
                  value={writtenContent}
                  onChange={setWrittenContent}
                  referenceModelAnswer=""
                  placeholder={`# Architectural Response: ${currentScenario.scenario_title}\n\n## 1. Problem Framing & Invariants\nDescribe critical invariants and diagnostics...\n\n## 2. Remediation Strategy & Implementation\nDetail system design, safeguards, and integrity guarantees...\n\n## 3. Trade-off Analysis\nAnalyze timeline vs quality, latency vs throughput, and blast-radius containment...`}
                  minWordCount={35}
                  isSebMode={isSebMode}
                />

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-slate-500 font-mono">
                    {writtenContent.trim() ? (
                      <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Ready to submit · {writtenContent.trim().split(/\s+/).filter(Boolean).length} words</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">Type your response above to enable submission</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting || !writtenContent.trim()}
                    onClick={() => handleFinishVerbal(writtenContent, 'written')}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-mono text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>{isSubmitting ? 'Evaluating & Verifying...' : (isSebMode ? 'Submit Exam' : 'Submit Written Response')}</span>
                  </button>
                </div>
              </div>
            ) : (
              /* ORAL DEFENSE (VOICE PREPARATION & LIVE RECORDING) */
              <div className="space-y-4 pt-2">
                {/* PHASE 1: PREPARATION CALLOUT */}
                {phase === 'read' && (
                  <div className="p-5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-1 text-center sm:text-left">
                      <strong className="block font-bold text-sm text-blue-950 flex items-center gap-2">
                        <span className="material-symbols-outlined text-rose-600 text-[18px]">mic</span>
                        <span>Audio Defense: Formulate your verbal architectural strategy</span>
                      </strong>
                      <span className="text-xs text-slate-600">
                        When the reading countdown completes, your microphone activates automatically to capture your spoken defense. Or start speaking now:
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartVerbal}
                      className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-mono font-bold text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Mic className="w-4 h-4 animate-pulse" />
                      <span>I am Ready to Speak Now →</span>
                    </button>
                  </div>
                )}

                {/* PHASE 2: VERBAL ANSWERING & LIVE TRANSCRIPT */}
                {phase === 'verbal' && (
                  <div className="p-6 rounded-xl bg-rose-50/40 border border-rose-300 space-y-4">
                    {micError ? (
                      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                        <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-xs">
                          <span className="material-symbols-outlined text-[18px]">mic_off</span>
                          <span>Microphone Hardware Unavailable or Blocked</span>
                        </div>
                        <p className="text-xs text-on-surface-variant leading-relaxed">
                          {micError}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          You can still type your reasoning into the defense text box below, or switch this question to CELTM Write mode.
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="w-3 h-3 rounded-full bg-rose-600 animate-ping" />
                          <span className="font-mono text-xs font-bold text-rose-800 uppercase tracking-wider">
                            Microphone Recording Live
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5, 6].map((bar) => (
                            <span
                              key={bar}
                              className="w-1 bg-rose-600 rounded-full animate-pulse"
                              style={{
                                height: `${Math.sin(bar) * 12 + 16}px`,
                                animationDelay: `${bar * 150}ms`,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Live Transcript Viewport */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-600 font-mono">
                        <span>Live Spoken Transcript:</span>
                        <span>{liveTranscript.split(' ').filter(Boolean).length} words spoken</span>
                      </div>
                      <textarea
                        rows={4}
                        value={liveTranscript}
                        onChange={(e) => setLiveTranscript(e.target.value)}
                        placeholder="Speak your architectural reasoning aloud into your microphone. Your verbal defense will transcribe here in real time..."
                        className="w-full p-4 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm font-sans leading-relaxed text-slate-900 focus:outline-none focus:border-blue-600 shadow-2xs placeholder:text-slate-400"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleFinishVerbal()}
                        className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-mono font-bold text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>{isSubmitting ? 'Transcribing & Verifying...' : (isSebMode ? 'Submit Exam' : 'Finish Defense & Submit')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 3: EVALUATION RESULT / INLINE INTERMEDIATE CONFIRMATION             */}
      {/* ========================================================================= */}
      {phase === 'review' && currentEvaluation && (
        isSebMode ? (
          /* Institutional Intermediate Checkpoint in SEB (No Scorecard inside SEB) */
          <div className="rounded-xl bg-white border border-slate-200 p-8 space-y-6 shadow-sm text-center max-w-xl mx-auto">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase font-bold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Scenario {sessionData.currentIndex + 1} of 3 Recorded
              </span>
              <h3 className="font-headline font-bold text-xl text-slate-900 pt-1">
                Response Securely Sealed
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                Your response for <strong>{currentEvaluation.title}</strong> has been cryptographically recorded on the examination server.
              </p>
            </div>

            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleProceedNext}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-mono font-bold text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all cursor-pointer"
              >
                <span>
                  {sessionData.currentIndex + 1 >= sessionData.scenarios.length
                    ? 'Complete Examination & Exit SEB →'
                    : `Proceed to Next Scenario (Level ${sessionData.currentIndex + 2}) →`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          /* Standard Browser Scorecard View */
          <div className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border-2 border-emerald-500/40 p-6 sm:p-8 space-y-6 shadow-xl animate-scaleUp">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant/20 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  Evaluation Complete · {currentEvaluation.difficulty.toUpperCase()} Tier
                </span>
                <h3 className="font-headline font-bold text-xl text-on-surface dark:text-white mt-1">
                  {currentEvaluation.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <div className="text-right">
                  <span className="text-[10px] font-mono text-on-surface-variant uppercase block">
                    Scenario Score
                  </span>
                  <span className="font-headline font-extrabold text-2xl text-emerald-600 dark:text-emerald-400">
                    {currentEvaluation.scores.total}
                    <span className="text-xs text-on-surface-variant">/100</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant block">
                  Technical Invariants
                </span>
                <strong className="text-lg font-bold text-purple-700 dark:text-purple-300">
                  {currentEvaluation.scores.technical} / 40
                </strong>
              </div>

              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant block">
                  Trade-off Analysis
                </span>
                <strong className="text-lg font-bold text-indigo-700 dark:text-indigo-300">
                  {currentEvaluation.scores.tradeoff} / 30
                </strong>
              </div>

              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant block">
                  Communication Clarity
                </span>
                <strong className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                  {currentEvaluation.scores.communication} / 30
                </strong>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/25 space-y-3">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-emerald-500">psychology</span>
                Architectural Feedback & Coaching:
              </span>
              <p className="text-sm leading-relaxed text-on-surface font-medium">
                {currentEvaluation.feedback}
              </p>

              {currentEvaluation.matched_invariants.length > 0 && (
                <div className="pt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-mono font-bold text-on-surface-variant mr-1">
                    Demonstrated Concepts:
                  </span>
                  {currentEvaluation.matched_invariants.map((m, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold"
                    >
                      ✓ {m}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleProceedNext}
                className="px-6 py-3 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
              >
                <span>
                  {sessionData.currentIndex + 1 >= sessionData.scenarios.length
                    ? 'View Comprehensive Defense Scorecard →'
                    : `Proceed to Next Scenario (Level ${sessionData.currentIndex + 2}) →`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )
      )}

      {/* ========================================================================= */}
      {/* PHASE 4: FINAL COMPLETION - SAFE TO EXIT SCREEN                           */}
      {/* ========================================================================= */}
      {phase === 'done' && (
        isSebMode ? (
          /* Institutional Safe-to-Exit View in SEB (No Scorecard shown) */
          <div className="max-w-xl mx-auto w-full my-auto p-8 sm:p-10 rounded-2xl bg-white border border-slate-200 text-center flex flex-col items-center justify-center gap-6 shadow-xl">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shadow-xs">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <span className="font-mono text-xs text-emerald-700 uppercase font-bold tracking-wider px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200">
                Examination Concluded · Safe to Exit
              </span>
              <h3 className="text-2xl font-headline font-bold text-slate-900 pt-2">
                Session Successfully Completed
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                All 3 oral defense scenarios have been securely submitted, transcribed, and recorded on the academic institutional server.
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

            <div className="pt-2 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  window.location.href = `${window.location.origin}/?seb_quit=true`;
                }}
                className="px-8 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-mono text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-2"
              >
                <Power className="w-4 h-4" />
                <span>Exit Safe Exam Browser</span>
              </button>
            </div>
          </div>
        ) : (
          /* Normal Browser Scorecard View (when reviewing completed attempt) */
          <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-br from-purple-950/40 via-surface-container-lowest to-surface-container-low border-2 border-purple-500/50 shadow-2xl space-y-8">
            <div className="text-center space-y-3 max-w-2xl mx-auto">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>All 3 Scenarios Evaluated</span>
              </div>
              <h1 className="font-headline font-black text-3xl sm:text-4xl text-on-surface dark:text-white tracking-tight">
                DEFENSE SCORECARD
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                Your oral defense for <strong>{sessionData.careerName}</strong> has concluded. Your verbal responses have been transcribed and objectively graded across all 3 progressive tiers.
              </p>
            </div>

            {/* Aggregate Score Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto text-center">
              <div className="p-5 rounded-2xl bg-surface-container border border-outline-variant/30 flex flex-col justify-center items-center shadow-inner">
                <span className="text-[11px] font-mono uppercase font-bold text-on-surface-variant block mb-1">
                  Final Defense Score
                </span>
                <strong className="text-3xl sm:text-4xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                  {sessionData.attempt.total_score !== null ? `${sessionData.attempt.total_score}%` : 'Pending'}
                </strong>
              </div>

              <div className="p-5 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex flex-col justify-center items-center">
                <span className="text-[11px] font-mono uppercase font-bold text-purple-700 dark:text-purple-300 block mb-1">
                  Career Fit Boost
                </span>
                <strong className="text-3xl sm:text-4xl font-extrabold text-purple-600 dark:text-purple-300 font-mono">
                  +{sessionData.attempt.readiness_impact || Math.round(Number(sessionData.attempt.total_score || 0) * 0.15)}%
                </strong>
              </div>

              <div className="p-5 rounded-2xl bg-surface-container border border-outline-variant/30 flex flex-col justify-center items-center">
                <span className="text-[11px] font-mono uppercase font-bold text-on-surface-variant block mb-1">
                  Scenarios Completed
                </span>
                <strong className="text-3xl sm:text-4xl font-extrabold text-on-surface dark:text-white font-mono">
                  3 / 3
                </strong>
              </div>
            </div>

            {/* Breakdown of each of the 3 questions */}
            <div className="space-y-4 max-w-4xl mx-auto text-left">
              <h4 className="font-headline font-bold text-base text-on-surface dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-purple-500">assignment</span>
                <span>Individual Scenario Scoring & Rubric Breakdown</span>
              </h4>

              <div className="space-y-3">
                {(sessionData.attempt.responses || []).map((resp, idx) => (
                  <div
                    key={idx}
                    className="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/15 pb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 font-mono text-xs font-bold uppercase">
                          Question {idx + 1} ({resp.difficulty})
                        </span>
                        <strong className="font-bold text-sm text-on-surface dark:text-white">
                          {resp.title}
                        </strong>
                      </div>
                      <div className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                        Score: {resp.scores.total} / 100
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                      <div className="p-2 rounded-xl bg-surface-container">
                        <span className="text-[10px] text-on-surface-variant block">Technical Invariants</span>
                        <strong>{resp.scores.technical} / 40</strong>
                      </div>
                      <div className="p-2 rounded-xl bg-surface-container">
                        <span className="text-[10px] text-on-surface-variant block">Trade-off Analysis</span>
                        <strong>{resp.scores.tradeoff} / 30</strong>
                      </div>
                      <div className="p-2 rounded-xl bg-surface-container">
                        <span className="text-[10px] text-on-surface-variant block">Communication</span>
                        <strong>{resp.scores.communication} / 30</strong>
                      </div>
                    </div>

                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      <strong className="text-on-surface">Feedback:</strong> {resp.feedback}
                    </p>

                    {resp.matched_invariants && resp.matched_invariants.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-mono text-on-surface-variant">Invariants Hit:</span>
                        {resp.matched_invariants.map((inv, i) => (
                          <span key={i} className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                            ✓ {inv}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="p-3 rounded-xl bg-surface-container text-xs italic text-on-surface-variant border border-outline-variant/15">
                      &quot;{resp.transcript}&quot;
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action buttons */}
            <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                disabled={isGeneratingNew}
                onClick={handleGenerateOnDemand}
                className="px-6 py-3.5 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-purple-600/30 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-[18px] ${isGeneratingNew ? 'animate-spin' : ''}`}>
                  {isGeneratingNew ? 'sync' : 'auto_mode'}
                </span>
                <span>{isGeneratingNew ? 'Generating...' : 'Start Another Drill at Will'}</span>
              </button>
            </div>
          </div>
        )
      )}

      {/* ========================================================================= */}
      {/* DEFENSE HISTORY & READINESS AUDIT TRAIL (HIDDEN IN SEB EXAM MODE)          */}
      {/* ========================================================================= */}
      {!isSebMode && sessionData.history && sessionData.history.length > 0 && (
        <div className="rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-purple-600 dark:text-purple-400">history_edu</span>
              <h4 className="font-headline font-bold text-base text-on-surface dark:text-white">
                Completed Defense Transcripts & Readiness Records ({sessionData.history.length})
              </h4>
            </div>
            <span className="text-[11px] font-mono text-on-surface-variant uppercase">
              Audited in Skills Passport
            </span>
          </div>

          <div className="divide-y divide-outline-variant/15">
            {sessionData.history.map((hist) => (
              <div key={hist.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-on-surface dark:text-white">
                      {hist.career_name} Oral Defense
                    </span>
                    <span className="px-2 py-0.2 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      Score: {hist.total_score}%
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant line-clamp-1">
                    {hist.feedback_summary || 'Oral architectural invariants successfully validated and defended.'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {hist.readiness_impact && (
                    <span className="px-2.5 py-1 rounded-xl bg-purple-500/10 text-purple-700 dark:text-purple-300 font-mono text-xs font-bold border border-purple-500/20">
                      +{hist.readiness_impact}% Fit Boost
                    </span>
                  )}
                  <span className="text-xs font-mono text-on-surface-variant">
                    {new Date(hist.completed_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
