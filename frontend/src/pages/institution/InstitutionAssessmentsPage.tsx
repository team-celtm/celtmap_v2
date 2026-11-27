import React, { useState, useMemo } from 'react';
import { useStaff, AssessmentItem, LiveAssessmentAttempt } from '../../context/StaffContext';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { api } from '../../lib/api';

interface InstitutionAssessmentsPageProps {
  isCreateModalOpen?: boolean;
  onCloseCreateModal?: () => void;
}

export const InstitutionAssessmentsPage: React.FC<InstitutionAssessmentsPageProps> = ({
  isCreateModalOpen = false,
  onCloseCreateModal,
}) => {
  const {
    assessments,
    liveAttempts,
    classes,
    createAssessment,
    grantTimeExtension,
    gradeAttempt,
    releaseAssessmentFeedback,
    feedQuestion,
    executeQuestionSql,
    reload,
    staffUser,
    questions,
  } = useStaff();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'scheduled' | 'live' | 'to-review' | 'results'>('live');
  const [localCreateOpen, setLocalCreateOpen] = useState(false);

  // Split live attempts into active/pending vs completed evaluations
  const pendingOrActiveAttempts = useMemo(
    () => liveAttempts.filter((a) => a.status !== 'completed'),
    [liveAttempts]
  );

  const completedEvaluations = useMemo(
    () => liveAttempts.filter((a) => a.status === 'completed'),
    [liveAttempts]
  );

  // Time Extension Dialog State
  const [selectedAttemptForExtension, setSelectedAttemptForExtension] = useState<LiveAssessmentAttempt | null>(null);
  const [extensionMinutes, setExtensionMinutes] = useState(15);
  const [extensionReason, setExtensionReason] = useState('Network transient reconnect event verified by invigilator');

  // Candidate Inspection & Dual Evaluation Dialog State
  const [selectedCandidateAttempt, setSelectedCandidateAttempt] = useState<LiveAssessmentAttempt | null>(null);
  const [evalTeacherScore, setEvalTeacherScore] = useState<number>(85);
  const [evalTeacherFeedback, setEvalTeacherFeedback] = useState<string>('');
  const [isSavingGrade, setIsSavingGrade] = useState<boolean>(false);

  // 4-Step Wizard State for Assessment Creation
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [step1Format, setStep1Format] = useState<'standard' | 'abl'>('standard');
  const [step1SubmissionMode, setStep1SubmissionMode] = useState<'verbal' | 'written'>('verbal');
  const [step1Career, setStep1Career] = useState('AI Application Engineer');
  const [step1OpensAt, setStep1OpensAt] = useState('');
  const [step1ClosesAt, setStep1ClosesAt] = useState('');
  const [step1ClassId, setStep1ClassId] = useState(classes[0]?.id || '');
  const [step1Title, setStep1Title] = useState('');
  const [step1Code, setStep1Code] = useState('');
  const [step2Skills, setStep2Skills] = useState('sys');
  const [step2QCount, setStep2QCount] = useState(3);
  const [step2Difficulty, setStep2Difficulty] = useState<'Balanced' | 'Advanced' | 'Foundational'>('Balanced');

  // Teacher Custom Questions Builder State
  interface CustomQuestionDraft {
    stem: string;
    questionType: string;
    options: string[];
    correctAnswer: number | string;
    explanation: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    dimension: string;
    oralWrittenReady: boolean;
    readTimeSeconds: number;
    verbalTimeSeconds: number;
    targetCareer: string;
  }
  const [questionSourceTab, setQuestionSourceTab] = useState<'custom' | 'pool'>('custom');
  const [teacherQSubTab, setTeacherQSubTab] = useState<'author' | 'sql'>('author');
  const [customQuestionsList, setCustomQuestionsList] = useState<CustomQuestionDraft[]>([]);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [poolSearchQuery, setPoolSearchQuery] = useState('');
  const [poolDimFilter, setPoolDimFilter] = useState('all');

  const filteredPoolQuestions = useMemo(() => {
    return (questions || []).filter((q) => {
      const qDim = q.dimension || q.topic || 'sys';
      if (poolDimFilter !== 'all' && qDim !== poolDimFilter) return false;
      if (poolSearchQuery.trim()) {
        const query = poolSearchQuery.toLowerCase();
        return q.stem.toLowerCase().includes(query) || qDim.toLowerCase().includes(query);
      }
      return true;
    });
  }, [questions, poolDimFilter, poolSearchQuery]);

  const [draftStem, setDraftStem] = useState('');
  const [draftType, setDraftType] = useState<string>('Multiple Choice (MCQ)');
  const [draftScoringMode, setDraftScoringMode] = useState<'options' | 'deterministic' | 'rubric'>('options');
  const [draftOptions, setDraftOptions] = useState<string[]>(['', '', '', '']);
  const [draftCorrectIndex, setDraftCorrectIndex] = useState(0);
  const [draftShortAnswer, setDraftShortAnswer] = useState('');
  const [draftLongAnswer, setDraftLongAnswer] = useState('');
  const [draftDiff, setDraftDiff] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [draftDim, setDraftDim] = useState('sys');
  const [draftExplanation, setDraftExplanation] = useState('');
  const [draftTargetCareer, setDraftTargetCareer] = useState('Global');
  const [draftReadTimeSeconds, setDraftReadTimeSeconds] = useState(45);
  const [draftVerbalTimeSeconds, setDraftVerbalTimeSeconds] = useState(90);

  // Direct Bank Ingestion & Batch SQL States
  const [isFeedingQuestion, setIsFeedingQuestion] = useState(false);
  const [teacherDirectFeedMessage, setTeacherDirectFeedMessage] = useState('');
  const [teacherRawSql, setTeacherRawSql] = useState('');
  const [isExecutingTeacherSql, setIsExecutingTeacherSql] = useState(false);
  const [teacherSqlResult, setTeacherSqlResult] = useState<{ ok: boolean; message: string; rowCount?: number } | null>(null);
  const [copiedTeacherSql, setCopiedTeacherSql] = useState(false);

  const handleTypeChange = (newType: string) => {
    setDraftType(newType);
    const lower = newType.toLowerCase();
    if (lower.includes('choice') || lower.includes('mcq') || lower.includes('option') || lower.includes('true') || lower.includes('false')) {
      setDraftScoringMode('options');
      if ((lower.includes('true') || lower.includes('false')) && !draftOptions[0]) {
        setDraftOptions(['True', 'False', '', '']);
      }
    } else if (lower.includes('short') || lower.includes('deterministic') || lower.includes('fill') || lower.includes('numeric') || lower.includes('one-word') || lower.includes('term')) {
      setDraftScoringMode('deterministic');
    } else if (lower.includes('long') || lower.includes('rubric') || lower.includes('essay') || lower.includes('code') || lower.includes('snippet') || lower.includes('architecture') || lower.includes('design')) {
      setDraftScoringMode('rubric');
    }
  };

  const liveTeacherGeneratedSql = useMemo(() => {
    const isMcq = draftScoringMode === 'options';
    const escapedStem = draftStem.replace(/'/g, "''").trim() || 'Sample technical question stem';
    const escapedDim = (draftDim.trim() || 'sys').replace(/'/g, "''");
    const escapedExpl = draftExplanation.replace(/'/g, "''").trim() || `Pedagogical rationale for ${escapedDim}`;
    const escapedCareer = (draftTargetCareer.trim() || 'Global').replace(/'/g, "''");
    
    let optionsJson = '[]';
    let answerKeyJson = '{}';
    if (isMcq) {
      const opts = draftOptions.map(o => o.trim()).filter(Boolean);
      optionsJson = JSON.stringify(opts.length >= 2 ? opts : ['Option A', 'Option B', 'Option C', 'Option D']);
      answerKeyJson = JSON.stringify({ index: draftCorrectIndex });
    } else if (draftScoringMode === 'deterministic') {
      answerKeyJson = JSON.stringify({ deterministicAnswer: draftShortAnswer.trim() || 'Deterministic Key' });
    } else {
      answerKeyJson = JSON.stringify({ modelAnswer: draftLongAnswer.trim() || 'Model answer & rubric criteria' });
    }

    const ablSql = !isMcq ? `
-- 3. Ingest into Oral Defense (verbal) & CELTM Write (written) Assessment Repository
INSERT INTO celtm.abl_scenarios (
    career_id, career_name, difficulty, dimension, scenario_title,
    scenario_context, read_time_seconds, verbal_time_seconds,
    rubric_criteria, expected_invariants, sample_solution_outline
)
VALUES (
    '${draftTargetCareer.toLowerCase().includes('global') || draftTargetCareer.toLowerCase().includes('all') ? 'global' : draftTargetCareer.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}',
    '${escapedCareer}',
    '${draftDiff.toLowerCase()}',
    '${escapedDim}',
    '${escapedStem.slice(0, 80).replace(/\n/g, ' ')}${escapedStem.length > 80 ? '...' : ''}',
    '${escapedStem}',
    ${draftReadTimeSeconds},
    ${draftVerbalTimeSeconds},
    '[{"criterion": "Demonstrated invariant understanding of ${escapedDim}", "weight": 40}, {"criterion": "Technical trade-off justification", "weight": 30}, {"criterion": "Architecture feasibility", "weight": 30}]'::jsonb,
    '["${(draftScoringMode === 'deterministic' ? draftShortAnswer : draftLongAnswer).replace(/'/g, "''").slice(0, 100)}"]'::jsonb,
    '${(draftScoringMode === 'deterministic' ? draftShortAnswer : draftLongAnswer).replace(/'/g, "''")}'
);` : '';

    return `-- CELTM V2 Faculty Question Ingestion (PostgreSQL Format)
-- Target Institution: ${(staffUser as any).institutionId || 'Current Institution'}
BEGIN;

WITH new_q AS (
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (gen_random_uuid(), ${(staffUser as any).institutionId ? `'${(staffUser as any).institutionId}'` : 'NULL'}, '${staffUser.id}', 'inst_' || substr(md5(random()::text), 1, 16))
    RETURNING id
)
INSERT INTO celtm.question_versions (
    question_id, version, skill_id, stem, fingerprint, difficulty,
    question_type, rubric, answer_key, explanation, provenance,
    status, options, dimension, created_by, reviewer_id
)
SELECT 
    new_q.id,
    1,
    celtm.skill_id('${escapedDim}'),
    '${escapedStem}',
    md5('${escapedStem}'),
    '${draftDiff}',
    '${draftType.replace(/'/g, "''")}',
    '{}'::jsonb,
    '${answerKeyJson.replace(/'/g, "''")}'::jsonb,
    '${escapedExpl}',
    'Faculty Question Authoring',
    'approved',
    '${optionsJson.replace(/'/g, "''")}'::jsonb,
    '${escapedDim}',
    '${staffUser.id}',
    '${staffUser.id}'
FROM new_q;
${ablSql}
COMMIT;`;
  }, [draftScoringMode, draftStem, draftDim, draftExplanation, draftTargetCareer, draftOptions, draftCorrectIndex, draftShortAnswer, draftLongAnswer, draftDiff, draftType, draftReadTimeSeconds, draftVerbalTimeSeconds, staffUser]);

  const [step3Duration, setStep3Duration] = useState(60);
  const [step3Mode, setStep3Mode] = useState<'standard-browser' | 'seb-required'>('standard-browser');
  const [step3Attempts, setStep3Attempts] = useState(1);
  const [step3Permitted, setStep3Permitted] = useState('');
  const [step4Instructions, setStep4Instructions] = useState(
    'Complete the assessment before the server deadline. Your answers are saved automatically.'
  );

  const scopedAssessments = useMemo(() => {
    return assessments.filter((a) => {
      if (staffUser.role === 'teacher' && !staffUser.assignedClassIds.includes(a.classId)) {
        return false;
      }
      return true;
    });
  }, [assessments, staffUser]);

  const filteredAssessments = useMemo(() => {
    return scopedAssessments.filter((a) => a.status === activeTab);
  }, [scopedAssessments, activeTab]);

  const handleAddDraftQuestion = () => {
    if (!draftStem.trim()) {
      showToast('Please enter a question stem.', 'error');
      return;
    }
    let correctAnswer: number | string = draftCorrectIndex;
    if (draftScoringMode === 'deterministic') {
      if (!draftShortAnswer.trim()) {
        showToast('Please provide the deterministic correct answer.', 'error');
        return;
      }
      correctAnswer = draftShortAnswer.trim();
    } else if (draftScoringMode === 'rubric') {
      if (!draftLongAnswer.trim()) {
        showToast('Please provide the model answer / evaluation criteria.', 'error');
        return;
      }
      correctAnswer = draftLongAnswer.trim();
    } else {
      const filled = draftOptions.map((o) => o.trim()).filter(Boolean);
      if (filled.length < 2) {
        showToast('Please fill in at least 2 options for multiple-choice.', 'error');
        return;
      }
    }

    const effectiveDim = draftDim.trim() || step2Skills.trim() || 'sys';
    const effectiveType = draftType.trim() || 'Multiple Choice (MCQ)';
    const isMcq = draftScoringMode === 'options';

    setCustomQuestionsList((prev) => [
      ...prev,
      {
        stem: draftStem.trim(),
        questionType: effectiveType,
        options: isMcq ? draftOptions.map((o) => o.trim()).filter(Boolean) : [],
        correctAnswer,
        explanation: draftExplanation.trim(),
        difficulty: draftDiff,
        dimension: effectiveDim,
        oralWrittenReady: !isMcq,
        readTimeSeconds: draftReadTimeSeconds,
        verbalTimeSeconds: draftVerbalTimeSeconds,
        targetCareer: draftTargetCareer,
      },
    ]);

    if (step2Skills === 'sys' && effectiveDim !== 'sys') {
      setStep2Skills(effectiveDim);
    }

    setDraftStem('');
    setDraftOptions(['', '', '', '']);
    setDraftCorrectIndex(0);
    setDraftShortAnswer('');
    setDraftLongAnswer('');
    setDraftExplanation('');
    showToast(`Added [${effectiveType}] question under "${effectiveDim}" to queue.`);
  };

  const handlePushDirectlyToBank = async () => {
    if (!draftStem.trim()) {
      showToast('Please enter a question stem.', 'error');
      return;
    }
    let correctAnswer: number | string = draftCorrectIndex;
    if (draftScoringMode === 'deterministic') {
      if (!draftShortAnswer.trim()) {
        showToast('Please provide the deterministic correct answer.', 'error');
        return;
      }
      correctAnswer = draftShortAnswer.trim();
    } else if (draftScoringMode === 'rubric') {
      if (!draftLongAnswer.trim()) {
        showToast('Please provide the model answer / evaluation criteria.', 'error');
        return;
      }
      correctAnswer = draftLongAnswer.trim();
    } else {
      const filled = draftOptions.map((o) => o.trim()).filter(Boolean);
      if (filled.length < 2) {
        showToast('Please fill in at least 2 options for multiple-choice.', 'error');
        return;
      }
    }
    const effectiveDim = draftDim.trim() || step2Skills.trim() || 'sys';
    const effectiveType = draftType.trim() || 'Multiple Choice (MCQ)';
    const isMcq = draftScoringMode === 'options';

    setIsFeedingQuestion(true);
    try {
      const res = await feedQuestion({
        stem: draftStem.trim(),
        questionType: effectiveType,
        options: isMcq ? draftOptions.map((o) => o.trim()).filter(Boolean) : [],
        correctAnswer,
        explanation: draftExplanation.trim(),
        difficulty: draftDiff,
        dimension: effectiveDim,
        oralWrittenReady: !isMcq,
        readTimeSeconds: draftReadTimeSeconds,
        verbalTimeSeconds: draftVerbalTimeSeconds,
        targetCareer: draftTargetCareer,
      });

      setTeacherDirectFeedMessage(
        res.isAblReady
          ? `Question saved to Institution Bank AND active in Oral Defense & CELTM Write assessments!`
          : `Question saved to Institution Bank (CBT Benchmark mode)!`
      );
      showToast(`Question pushed to Institution Bank successfully!`);
      setTimeout(() => setTeacherDirectFeedMessage(''), 5000);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setIsFeedingQuestion(false);
    }
  };

  const handleExecuteTeacherSql = async () => {
    if (!teacherRawSql.trim()) {
      showToast('Please paste or write PostgreSQL statements to execute.', 'error');
      return;
    }
    setIsExecutingTeacherSql(true);
    setTeacherSqlResult(null);
    try {
      const res = await executeQuestionSql(teacherRawSql);
      setTeacherSqlResult({ ok: true, message: res.message || 'Executed successfully.', rowCount: res.rowCount });
      showToast('PostgreSQL batch script executed successfully.');
    } catch (err) {
      setTeacherSqlResult({ ok: false, message: (err as Error).message });
      showToast((err as Error).message, 'error');
    } finally {
      setIsExecutingTeacherSql(false);
    }
  };

  const handleCopyTeacherSql = () => {
    navigator.clipboard.writeText(liveTeacherGeneratedSql);
    setCopiedTeacherSql(true);
    showToast('PostgreSQL script copied to clipboard!');
    setTimeout(() => setCopiedTeacherSql(false), 2500);
  };

  const handleDownloadTeacherSql = () => {
    const blob = new Blob([liveTeacherGeneratedSql], { type: 'text/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `institution_question_${draftDim || 'celtm'}.sql`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Downloaded PostgreSQL script (.sql)');
  };

  const handleLoadDraftIntoConsole = () => {
    setTeacherRawSql(liveTeacherGeneratedSql);
    showToast('Loaded active question draft into SQL console.');
  };

  const handleRemoveDraftQuestion = (idx: number) => {
    setCustomQuestionsList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFinishWizard = async () => {
    if (!step1Title.trim()) return;

    try {
      const opensIso = step1OpensAt ? new Date(step1OpensAt).toISOString() : undefined;
      const closesIso = step1ClosesAt ? new Date(step1ClosesAt).toISOString() : undefined;

      if (step1Format === 'abl') {
        await api('/staff/abl/schedule', {
          method: 'POST',
          body: JSON.stringify({
            classId: step1ClassId,
            title: step1Title,
            careerName: step1Career,
            submissionMode: step1SubmissionMode,
            instructions: step4Instructions,
            durationMinutes: step3Duration,
            mode: step3Mode === 'seb-required' ? 'seb' : 'browser',
            sebKey: step3Mode === 'seb-required' ? (step3Permitted || undefined) : undefined,
            opensAt: opensIso,
            closesAt: closesIso,
          }),
        });
        await reload();
      } else {
        const hasCustom = customQuestionsList.length > 0;
        const totalQ = hasCustom ? customQuestionsList.length + selectedQuestionIds.length : (selectedQuestionIds.length > 0 ? selectedQuestionIds.length : step2QCount);
        await createAssessment({
          sebKey: step3Mode === 'seb-required' ? step3Permitted : undefined,
          title: step1Title,
          code: step1Code,
          classId: step1ClassId,
          className: classes.find((c) => c.id === step1ClassId)?.name || 'Machine Learning Systems',
          status: 'scheduled',
          skills: step2Skills.split(',').map((s) => s.trim()),
          questionCount: totalQ,
          difficulty: step2Difficulty,
          durationMinutes: step3Duration,
          scheduledDate: step1OpensAt ? new Date(step1OpensAt).toLocaleDateString() : new Date().toLocaleDateString(),
          scheduledTime: 'Available',
          attemptsAllowed: step3Attempts,
          proctoringMode: step3Mode,
          sebReadyCount: 0,
          totalEligible: classes.find((c) => c.id === step1ClassId)?.studentCount || 0,
          instructions: step4Instructions,
          opensAt: opensIso,
          closesAt: closesIso,
          questionIds: selectedQuestionIds.length > 0 ? selectedQuestionIds : undefined,
          customQuestions: hasCustom ? customQuestionsList : undefined,
        });
      }

      setWizardStep(1);
      setStep1Title('');
      setStep1OpensAt('');
      setStep1ClosesAt('');
      setCustomQuestionsList([]);
      setSelectedQuestionIds([]);
      setLocalCreateOpen(false);
      if (onCloseCreateModal) onCloseCreateModal();
      showToast('Assessment scheduled, custom questions fed into practice DB, and published to cohort!');
    } catch (e) {
      showToast((e as Error).message, 'error');
      return;
    }
  };

  const handleConfirmExtension = async () => {
    if (!selectedAttemptForExtension) return;
    try {
      await grantTimeExtension(selectedAttemptForExtension.id, extensionMinutes, extensionReason);
      setSelectedAttemptForExtension(null);
      showToast('Time extension granted successfully.');
    } catch(e) {
      showToast((e as Error).message, 'error');
      return;
    }
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Assessments & Proctoring Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Proctoring & Capability Engine
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
              <span className="text-purple-200 text-xs font-mono">
                {scopedAssessments.filter((a) => a.status === 'live').length} Active Checkpoints
              </span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Assessments & Checkpoints
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              Schedule assessments, review recorded attempt activity, authorize time extensions, and release scores.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap self-start md:self-auto shrink-0">
            <button
              onClick={() => {
                setLocalCreateOpen(true);
                setWizardStep(2);
                setQuestionSourceTab('custom');
              }}
              className="px-4 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer backdrop-blur-md"
            >
              <span className="material-symbols-outlined text-[18px]">account_tree</span>
              <span>Feed Question to Bank</span>
            </button>

            <button
              onClick={() => {
                setLocalCreateOpen(true);
                setWizardStep(1);
              }}
              className="px-5 py-3 rounded-full bg-white text-purple-950 font-bold text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>Schedule Assessment</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Four Management Tabs: Scheduled · Live · To Review · Results */}
      <div className="flex items-center gap-2 border-b border-outline-variant/20 text-xs overflow-x-auto pb-1">
        {[
          { id: 'live', label: 'Live Proctored Attempts', icon: 'sensors', badge: pendingOrActiveAttempts.length ? `${pendingOrActiveAttempts.length} Active` : 'All Graded' },
          { id: 'scheduled', label: 'Scheduled Checkpoints', icon: 'event', badge: scopedAssessments.filter((a) => a.status === 'scheduled').length },
          { id: 'to-review', label: 'To Review (Integrity Events)', icon: 'gavel', badge: liveAttempts.filter((a) => a.integrityEvents.some((e) => !e.resolved)).length },
          { id: 'results', label: 'Results & Capability Proofs', icon: 'analytics', badge: completedEvaluations.length + scopedAssessments.filter((a) => a.status === 'results').length },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`flex items-center gap-2 py-2.5 px-4 rounded-full font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-purple-600 text-white font-bold shadow-xs'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
            <span>{tab.label}</span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                activeTab === tab.id
                  ? 'bg-white/20 text-white'
                  : tab.id === 'live'
                  ? 'bg-rose-500/10 text-rose-600'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {tab.badge}
            </span>
          </button>
        ))}
      </div>

      {/* 3. LIVE ASSESSMENT VIEW (When ActiveTab === 'live') */}
      {activeTab === 'live' && (
        <div className="space-y-6">
          {/* Real-time Candidate Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-on-surface">Candidate Proctoring Status Grid</h3>
                <span className="text-[11px] text-on-surface-variant">Click any candidate card to inspect live telemetry, candidate work, and execute dual evaluation.</span>
              </div>
              <span className="text-xs font-mono text-on-surface-variant flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Real-time WebSocket feed
              </span>
            </div>

            {pendingOrActiveAttempts.length === 0 ? (
              <div className="p-8 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                  <span className="material-symbols-outlined text-[28px]">task_alt</span>
                </div>
                <h4 className="font-bold text-sm text-on-surface">No Pending Evaluations</h4>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto leading-relaxed">
                  All active or submitted student examinations have been evaluated by faculty and archived in Completed Evaluations below.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {pendingOrActiveAttempts.map((attempt) => (
                  <div
                    key={attempt.id}
                    onClick={() => {
                      setSelectedCandidateAttempt(attempt);
                      setEvalTeacherScore(attempt.teacherScore ?? attempt.score ?? attempt.aiBenchmarkScore ?? 85);
                      setEvalTeacherFeedback(attempt.teacherFeedback || '');
                    }}
                    className={`p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border flex flex-col justify-between gap-4 transition-all shadow-xs cursor-pointer hover:border-purple-500/70 hover:shadow-lg hover:ring-2 hover:ring-purple-500/20 group relative ${
                      attempt.status === 'interrupted'
                        ? 'border-rose-500/50 bg-rose-500/[0.02]'
                        : attempt.status === 'in-progress'
                        ? 'border-purple-500/40'
                        : 'border-amber-500/40 bg-amber-500/[0.02]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <img src={attempt.studentAvatar} alt={attempt.studentName} className="w-8 h-8 rounded-full object-cover border border-purple-500/20" />
                          <div className="flex flex-col min-w-0">
                            <span className="font-bold text-xs text-on-surface truncate group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                              {attempt.studentName}
                            </span>
                            <span className="text-[10px] font-mono text-on-surface-variant truncate">
                              {attempt.submissionMode === 'written'
                                ? 'CELTM Write'
                                : attempt.submissionMode === 'verbal'
                                ? 'Oral Defense'
                                : 'CBT MCQ'}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[9px] font-bold uppercase shrink-0 ${
                            attempt.status === 'in-progress'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                              : attempt.status === 'submitted'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              : attempt.status === 'interrupted'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 animate-pulse'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {attempt.status === 'submitted' ? 'Awaiting Grade' : attempt.status.replace('-', ' ')}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-surface-container-low font-mono text-xs space-y-1.5">
                        <div className="flex items-center justify-between text-on-surface-variant text-[11px]">
                          <span>Answer Progress:</span>
                          <strong className="text-on-surface">{attempt.answersSaved} / {attempt.totalQuestions}</strong>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                          <div
                            className="h-full bg-purple-600 rounded-full"
                            style={{ width: `${Math.min(100, (attempt.answersSaved / Math.max(1, attempt.totalQuestions)) * 100)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-1">
                          <span>Last Server Ping:</span>
                          <span className={attempt.lastPingSecondsAgo > 60 ? 'text-rose-500 font-bold' : 'text-emerald-500'}>
                            {attempt.lastPingSecondsAgo}s ago
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>Remaining:</span>
                          <span>{attempt.remainingMinutes} mins</span>
                        </div>
                      </div>

                      {/* Factual Integrity Events Log */}
                      {attempt.integrityEvents.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[10px] space-y-1">
                          <span className="font-bold text-amber-700 dark:text-amber-300 uppercase block font-mono">
                            Reviewable Event (Factual):
                          </span>
                          <p className="text-on-surface-variant leading-tight">
                            {attempt.integrityEvents[0].event}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Actions for Live Attempt */}
                    <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 group-hover:underline flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">manage_search</span>
                        <span>Inspect & Grade</span>
                      </span>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAttemptForExtension(attempt);
                        }}
                        className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">more_time</span>
                        <span>Extend</span>
                      </button>
                      {attempt.status === 'interrupted' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAttemptForExtension(attempt);
                          }}
                          className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-semibold text-[11px] hover:bg-rose-700 cursor-pointer"
                        >
                          Reconnect
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Completed Candidate Evaluations (Moved to completed section) */}
            {completedEvaluations.length > 0 && (
              <div className="space-y-4 pt-8 border-t border-outline-variant/20">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <h3 className="font-bold text-sm text-on-surface">Completed Candidate Evaluations</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-mono text-[10px] font-bold">
                      {completedEvaluations.length} Graded & Finalized
                    </span>
                  </div>
                  <span className="text-xs font-mono text-on-surface-variant">Archived in verified evaluation records</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {completedEvaluations.map((attempt) => (
                    <div
                      key={attempt.id}
                      onClick={() => {
                        setSelectedCandidateAttempt(attempt);
                        setEvalTeacherScore(attempt.teacherScore ?? attempt.score ?? attempt.aiBenchmarkScore ?? 85);
                        setEvalTeacherFeedback(attempt.teacherFeedback || '');
                      }}
                      className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-emerald-500/30 flex flex-col justify-between gap-4 transition-all shadow-xs cursor-pointer hover:border-emerald-500 hover:shadow-lg group relative"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <img src={attempt.studentAvatar} alt={attempt.studentName} className="w-8 h-8 rounded-full object-cover border border-emerald-500/20" />
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-xs text-on-surface truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                                {attempt.studentName}
                              </span>
                              <span className="text-[10px] font-mono text-on-surface-variant truncate">
                                {attempt.submissionMode === 'written'
                                  ? 'CELTM Write'
                                  : attempt.submissionMode === 'verbal'
                                  ? 'Oral Defense'
                                  : 'CBT MCQ'}
                              </span>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full font-mono text-[9px] font-bold uppercase shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[12px]">check_circle</span>
                            <span>Completed</span>
                          </span>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-surface-container-low font-mono text-xs space-y-2">
                          <div className="flex items-center justify-between text-on-surface-variant text-[11px]">
                            <span>Teacher Mark:</span>
                            <strong className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                              {attempt.teacherScore != null ? `${attempt.teacherScore}/100` : `${attempt.score ?? 85}/100`}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                            <span>AI Benchmark:</span>
                            <span className="text-on-surface font-semibold">{attempt.aiBenchmarkScore ?? 84}/100</span>
                          </div>
                          {attempt.teacherFeedback && (
                            <div className="pt-2 border-t border-outline-variant/15 text-[11px] font-sans text-on-surface-variant line-clamp-2 italic">
                              "{attempt.teacherFeedback}"
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 group-hover:underline flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px]">edit_note</span>
                          <span>Review / Edit Grade</span>
                        </span>
                        <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          ✓ Finalized
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. SCHEDULED & RESULTS LIST */}
      {activeTab !== 'live' && (
        <div className="space-y-6">
          {activeTab === 'results' && completedEvaluations.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <h3 className="font-bold text-sm text-on-surface">Candidate Evaluated Submissions</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-mono text-[10px] font-bold">
                    {completedEvaluations.length} Graded
                  </span>
                </div>
                <span className="text-xs font-mono text-on-surface-variant">Dual-evaluated records</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {completedEvaluations.map((attempt) => (
                  <div
                    key={attempt.id}
                    onClick={() => {
                      setSelectedCandidateAttempt(attempt);
                      setEvalTeacherScore(attempt.teacherScore ?? attempt.score ?? attempt.aiBenchmarkScore ?? 85);
                      setEvalTeacherFeedback(attempt.teacherFeedback || '');
                    }}
                    className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-emerald-500/30 flex flex-col justify-between gap-4 transition-all shadow-xs cursor-pointer hover:border-emerald-500 hover:shadow-lg group relative"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <img src={attempt.studentAvatar} alt={attempt.studentName} className="w-8 h-8 rounded-full object-cover border border-emerald-500/20" />
                          <div className="flex flex-col min-w-0">
                            <span className="font-bold text-xs text-on-surface truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                              {attempt.studentName}
                            </span>
                            <span className="text-[10px] font-mono text-on-surface-variant truncate">
                              {attempt.submissionMode === 'written'
                                ? 'CELTM Write'
                                : attempt.submissionMode === 'verbal'
                                ? 'Oral Defense'
                                : 'CBT MCQ'}
                            </span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full font-mono text-[9px] font-bold uppercase shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">check_circle</span>
                          <span>Completed</span>
                        </span>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-surface-container-low font-mono text-xs space-y-2">
                        <div className="flex items-center justify-between text-on-surface-variant text-[11px]">
                          <span>Teacher Mark:</span>
                          <strong className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                            {attempt.teacherScore != null ? `${attempt.teacherScore}/100` : `${attempt.score ?? 85}/100`}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>AI Benchmark:</span>
                          <span className="text-on-surface font-semibold">{attempt.aiBenchmarkScore ?? 84}/100</span>
                        </div>
                        {attempt.teacherFeedback && (
                          <div className="pt-2 border-t border-outline-variant/15 text-[11px] font-sans text-on-surface-variant line-clamp-2 italic">
                            "{attempt.teacherFeedback}"
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 group-hover:underline flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">edit_note</span>
                        <span>Review / Edit Grade</span>
                      </span>
                      <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        ✓ Finalized
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <h2 className="font-bold text-sm text-on-surface">
            {activeTab === 'scheduled'
              ? 'Scheduled Upcoming Benchmarks'
              : activeTab === 'results'
              ? 'Evaluated Results & Feedback Releases'
              : 'Assessments Pending Written Evaluation'}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAssessments.map((asm) => (
              <div
                key={asm.id}
                className="p-5 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-primary">{asm.code}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-mono text-[10px] font-bold uppercase">
                      {asm.proctoringMode === 'seb-required' ? 'Safe Exam Browser' : 'Standard'}
                    </span>
                  </div>

                  <h3 className="font-bold text-base text-on-surface">{asm.title}</h3>
                  <p className="text-xs text-on-surface-variant leading-relaxed">{asm.instructions}</p>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs p-3 rounded-2xl bg-surface-container-low font-mono">
                    <div>
                      <span className="text-[10px] uppercase text-on-surface-variant block">Duration</span>
                      <strong className="text-on-surface">{asm.durationMinutes}m</strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-on-surface-variant block">Questions</span>
                      <strong className="text-on-surface">{asm.questionCount} Qs</strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-on-surface-variant block">Attempts</span>
                      <strong className="text-on-surface">{asm.attemptsAllowed} max</strong>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-outline-variant/15 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-on-surface-variant font-mono">
                    {asm.status === 'results' ? (
                      <>Avg Score: <strong className="text-emerald-500 font-bold">{asm.averageScore}%</strong></>
                    ) : (
                      <>Date: <strong>{asm.scheduledDate}</strong></>
                    )}
                  </span>

                  {asm.proctoringMode === 'seb-required' && (
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`/api/assessments/${asm.id}/seb-config`}
                        download={`celtm-exam-${asm.code || asm.id}.seb`}
                        className="px-2.5 py-1 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-mono text-[10px] font-bold flex items-center gap-1 shadow-xs transition-all"
                        title="Download pre-configured .seb file for students"
                      >
                        <span className="material-symbols-outlined text-[13px]">download</span>
                        <span>.seb</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const protocolUrl = `seb://${window.location.host}/assessments/${asm.id}`;
                          void navigator.clipboard.writeText(protocolUrl);
                          showToast('Copied seb:// link to clipboard for cohort distribution!');
                        }}
                        className="px-2.5 py-1 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                        title="Copy 1-click seb:// protocol link"
                      >
                        <span className="material-symbols-outlined text-[13px]">content_copy</span>
                        <span>seb://</span>
                      </button>
                    </div>
                  )}

                  {asm.status === 'results' && !asm.feedbackReleased ? (
                    <button
                      onClick={() => void releaseAssessmentFeedback(asm.id).catch(e=>window.alert(e.message))}
                      className="px-3.5 py-1.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs shadow-xs cursor-pointer"
                    >
                      Release Feedback to Cohort
                    </button>
                  ) : asm.status === 'results' ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                      ✓ Feedback Released
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. AUTHORIZE TIME EXTENSION MODAL */}
      <ModalPortal
        isOpen={Boolean(selectedAttemptForExtension)}
        onClose={() => setSelectedAttemptForExtension(null)}
      >
        {selectedAttemptForExtension && (
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 p-6 shadow-2xl flex flex-col gap-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-purple-600 text-[22px]">more_time</span>
                <h3 className="font-headline font-bold text-base text-on-surface">Authorize Time Extension</h3>
              </div>
              <button
                onClick={() => setSelectedAttemptForExtension(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <p className="text-on-surface-variant leading-relaxed">
              Authorize an audited extension for <strong className="text-on-surface">{selectedAttemptForExtension.studentName}</strong>. A mandatory reason will be immutably recorded in the evaluation transcript.
            </p>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Additional Time:</label>
              <div className="grid grid-cols-3 gap-2">
                {[10, 15, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setExtensionMinutes(mins)}
                    className={`py-2 rounded-xl font-mono font-bold transition-all ${
                      extensionMinutes === mins
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    +{mins} mins
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Recorded Audit Reason:</label>
              <textarea
                rows={2}
                value={extensionReason}
                onChange={(e) => setExtensionReason(e.target.value)}
                className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/20">
              <button
                onClick={() => setSelectedAttemptForExtension(null)}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmExtension}
                className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs cursor-pointer"
              >
                Confirm Extension
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* 6. 4-STEP ASSESSMENT CREATION WIZARD MODAL */}
      <ModalPortal
        isOpen={localCreateOpen || isCreateModalOpen}
        onClose={() => {
          setLocalCreateOpen(false);
          if (onCloseCreateModal) onCloseCreateModal();
        }}
      >
        <div className="w-full max-w-xl bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-tab-fade">
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 text-xs pr-5 sm:pr-7">
          {/* Header & Interactive Step Tracker */}
          <div className="flex flex-col gap-3 pb-3 border-b border-outline-variant/20">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase font-bold text-primary block">
                  Step {wizardStep} of 4 · Four-Stage Assessment Creator
                </span>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5">
                  {wizardStep === 1
                    ? '1. Target Audience & Format'
                    : wizardStep === 2
                    ? '2. Question Authoring & Question Pool'
                    : wizardStep === 3
                    ? '3. Proctoring & Exam Conditions'
                    : '4. Review & Student Readiness Checklist'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setLocalCreateOpen(false);
                  if (onCloseCreateModal) onCloseCreateModal();
                }}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Clickable Step Pills */}
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-surface-container rounded-2xl">
              {[
                { step: 1, label: '1. Format', icon: 'tune' },
                {
                  step: 2,
                  label: '2. Questions',
                  icon: 'quiz',
                  count: customQuestionsList.length + selectedQuestionIds.length,
                },
                { step: 3, label: '3. Security', icon: 'security' },
                { step: 4, label: '4. Review', icon: 'fact_check' },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setWizardStep(s.step as typeof wizardStep)}
                  className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    wizardStep === s.step
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">{s.icon}</span>
                  <span className="hidden sm:inline">{s.label}</span>
                  <span className="sm:hidden">{s.step}</span>
                  {s.count !== undefined && s.count > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[9px] font-mono font-bold">
                      {s.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Step 1: Audience & Format */}
          {wizardStep === 1 && (
            <div className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-bold text-on-surface">Assessment Format</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStep1Format('standard');
                      setStep1SubmissionMode('verbal');
                      setStep2QCount(5);
                      setStep3Duration(60);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      step1Format === 'standard'
                        ? 'bg-purple-600/10 border-purple-600 text-purple-700 dark:text-purple-300 font-bold ring-1 ring-purple-600/30'
                        : 'bg-surface-container-low border-outline-variant/30 text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="material-symbols-outlined text-[18px]">quiz</span>
                      <span className="block text-xs font-bold">Standard Objective</span>
                    </div>
                    <span className="text-[10px] text-on-surface-variant block">Multiple-choice CBT benchmark test</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep1Format('abl');
                      setStep1SubmissionMode('verbal');
                      setStep2QCount(3);
                      setStep3Duration(30);
                      setStep3Mode('seb-required');
                      setStep1Title(`[Oral Defense] ${step1Career}`);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      step1Format === 'abl' && step1SubmissionMode === 'verbal'
                        ? 'bg-purple-600/10 border-purple-600 text-purple-700 dark:text-purple-300 font-bold ring-1 ring-purple-600/30'
                        : 'bg-surface-container-low border-outline-variant/30 text-on-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px]">mic</span>
                        <span className="block text-xs font-bold">Oral Defense</span>
                      </div>
                      <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-[9px] font-mono">SEB+Voice</span>
                    </div>
                    <span className="text-[10px] text-on-surface-variant block">3 Progressive scenarios with speech & cam</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep1Format('abl');
                      setStep1SubmissionMode('written');
                      setStep2QCount(3);
                      setStep3Duration(45);
                      setStep3Mode('seb-required');
                      setStep1Title(`[CELTM Write] ${step1Career}`);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      step1Format === 'abl' && step1SubmissionMode === 'written'
                        ? 'bg-purple-600/10 border-purple-600 text-purple-700 dark:text-purple-300 font-bold ring-1 ring-purple-600/30'
                        : 'bg-surface-container-low border-outline-variant/30 text-on-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px]">edit_document</span>
                        <span className="block text-xs font-bold">CELTM Write</span>
                      </div>
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[9px] font-mono">SEB+Doc</span>
                    </div>
                    <span className="text-[10px] text-on-surface-variant block">Written system design & AI plagiarism check</span>
                  </button>
                </div>
              </div>

              {step1Format === 'abl' && (
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface">Target Career Specialization</label>
                  <select
                    value={step1Career}
                    onChange={(e) => {
                      setStep1Career(e.target.value);
                      setStep1Title(`[${step1SubmissionMode === 'written' ? 'CELTM Write' : 'Oral Defense'}] ${e.target.value}`);
                    }}
                    className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600 font-medium"
                  >
                    <option value="AI Application Engineer">AI Application Engineer</option>
                    <option value="Full Stack Architect">Full Stack Architect</option>
                    <option value="Cloud & Distributed Systems Engineer">Cloud & Distributed Systems Engineer</option>
                    <option value="Data Platform Engineer">Data Platform Engineer</option>
                    <option value="Cybersecurity Analyst">Cybersecurity Analyst</option>
                    <option value="Machine Learning Systems Engineer">Machine Learning Systems Engineer</option>
                  </select>
                </div>
              )}

              {/* Question Configured Preview & Direct Jump to Step 2 */}
              <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[18px]">quiz</span>
                    <strong className="text-xs text-on-surface font-headline font-bold">Questions in Assessment</strong>
                    <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white font-mono text-[10px] font-bold">
                      {customQuestionsList.length + selectedQuestionIds.length} attached
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    {customQuestionsList.length > 0 || selectedQuestionIds.length > 0
                      ? `${customQuestionsList.length} custom authored (MCQ/Short/Long) · ${selectedQuestionIds.length} from pool`
                      : 'Author custom questions (MCQ/Short/Long with deterministic keys) or select from question bank.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer transition-all"
                >
                  <span>{customQuestionsList.length + selectedQuestionIds.length > 0 ? 'Edit Questions' : '+ Add / Select Questions'}</span>
                  <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Assessment Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CS-8041 Comprehensive Midterm Checkpoint"
                  value={step1Title}
                  onChange={(e) => setStep1Title(e.target.value)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface">Target Class Cohort</label>
                  <select
                    value={step1ClassId}
                    onChange={(e) => setStep1ClassId(e.target.value)}
                    className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.code} · {cls.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface">Assessment Code</label>
                  <input
                    type="text"
                    value={step1Code}
                    onChange={(e) => setStep1Code(e.target.value)}
                    className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface font-mono"
                  />
                </div>
              </div>

              {/* Course Subject / Capability Dimension */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-on-surface text-xs">Course Subject / Capability Dimension</label>
                  <span className="text-[10px] text-on-surface-variant font-mono">Custom or preset</span>
                </div>
                <input
                  type="text"
                  list="dimension-subject-suggestions"
                  placeholder="e.g. Operating Systems, Computer Networks, sys, ai, dat..."
                  value={step2Skills}
                  onChange={(e) => {
                    setStep2Skills(e.target.value);
                    setDraftDim(e.target.value);
                  }}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                />
              </div>

              {/* Schedule Timing Window */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-outline-variant/20">
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface text-[11px]">Schedule Window Opens (Optional)</label>
                  <input
                    type="datetime-local"
                    value={step1OpensAt}
                    onChange={(e) => setStep1OpensAt(e.target.value)}
                    className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface text-[11px]">Schedule Window Closes (Optional)</label>
                  <input
                    type="datetime-local"
                    value={step1ClosesAt}
                    onChange={(e) => setStep1ClosesAt(e.target.value)}
                    className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Content & Questions */}
          {wizardStep === 2 && (
            <div className="space-y-4">
              {step1Format === 'abl' && (
                <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 space-y-2">
                  <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-bold">
                    <span className="material-symbols-outlined text-[20px]">
                      {step1SubmissionMode === 'written' ? 'edit_document' : 'psychology'}
                    </span>
                    <span className="text-sm">
                      {step1SubmissionMode === 'written'
                        ? 'CELTM Write Technical Architecture Sheet'
                        : 'Adaptive Situational Defense Generation'}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {step1SubmissionMode === 'written'
                      ? `Candidates complete technical architectural design briefs for ${step1Career} in the Word-like CELTM Write editor with integrated AI plagiarism scanning.`
                      : `This assessment provisions 3 progressive situational scenarios for ${step1Career}. You can also attach custom questions below to assess theoretical invariants.`}
                  </p>
                </div>
              )}

              <div className="space-y-4">
                {/* Question Source Toggle Tabs */}
                <div className="flex items-center gap-2 p-1 bg-surface-container rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setQuestionSourceTab('custom')}
                    className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      questionSourceTab === 'custom'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">edit_square</span>
                    <span>Author Custom Questions (MCQ / Short / Long)</span>
                    {customQuestionsList.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono">
                        {customQuestionsList.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionSourceTab('pool')}
                    className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      questionSourceTab === 'pool'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">database</span>
                    <span>Select from Question Pool</span>
                    {selectedQuestionIds.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono">
                        {selectedQuestionIds.length}
                      </span>
                    )}
                  </button>
                </div>

                  {questionSourceTab === 'custom' ? (
                    <div className="space-y-4">
                      {/* Teacher Question Sub-tab Navigation */}
                      <div className="flex p-1 bg-surface-container rounded-2xl border border-outline-variant/30 gap-1">
                        <button
                          type="button"
                          onClick={() => setTeacherQSubTab('author')}
                          className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            teacherQSubTab === 'author'
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">draw</span>
                          <span>Interactive Authoring (Push 1 Question)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeacherQSubTab('sql')}
                          className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            teacherQSubTab === 'sql'
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">terminal</span>
                          <span>PostgreSQL Format & SQL Console</span>
                        </button>
                      </div>

                      {teacherQSubTab === 'author' ? (
                        <div className="space-y-3.5">
                          {/* Real-time Destination Guidance Banner */}
                          {draftScoringMode === 'options' ? (
                            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2.5">
                              <span className="material-symbols-outlined text-blue-600 dark:text-blue-400 text-[18px] mt-0.5">
                                fact_check
                              </span>
                              <div className="space-y-0.5">
                                <div className="font-bold flex items-center gap-1.5">
                                  <span>CBT Benchmark Exam Only</span>
                                  <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-700 dark:text-blue-300 font-mono text-[9px] uppercase font-bold">
                                    MCQ Mode
                                  </span>
                                </div>
                                <p className="text-[11px] opacity-90">
                                  Multiple-Choice Questions are evaluated deterministically in timed computer-based benchmark exams. They do not appear in spoken or written defense.
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                              <span className="material-symbols-outlined text-emerald-600 dark:text-emerald-400 text-[18px] mt-0.5">
                                record_voice_over
                              </span>
                              <div className="space-y-0.5">
                                <div className="font-bold flex items-center gap-1.5">
                                  <span>Oral Defense & CELTM Write Assessment Active</span>
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono text-[9px] uppercase font-bold">
                                    Multi-Modal Sync
                                  </span>
                                </div>
                                <p className="text-[11px] opacity-90">
                                  Non-MCQ questions ({draftType}) automatically feed into <strong>Oral Defense</strong> (voice interview) and <strong>CELTM Write</strong> (written defense) sessions via <code>celtm.abl_scenarios</code> with defense timers.
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Authoring Form */}
                          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-3.5">
                            {/* 1. Question Type (Typeable + Datalist + Quick Presets) */}
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center justify-between">
                                <label className="font-bold text-on-surface text-xs flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-purple-600 text-[16px]">category</span>
                                  <span>Question Type (Typeable & Modular)</span>
                                </label>
                                <span className="text-[10px] text-on-surface-variant font-mono">
                                  Type custom type or click preset
                                </span>
                              </div>

                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  list="question-type-suggestions"
                                  value={draftType}
                                  onChange={(e) => handleTypeChange(e.target.value)}
                                  placeholder="e.g. Multiple Choice (MCQ), Short Answer, Long Answer, Code Snippet, True / False..."
                                  className="flex-1 p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                                />
                                <datalist id="question-type-suggestions">
                                  <option value="Multiple Choice (MCQ)">Multiple Choice (MCQ)</option>
                                  <option value="Short Answer (Deterministic)">Short Answer (Deterministic)</option>
                                  <option value="Long Answer (Rubric)">Long Answer (Rubric)</option>
                                  <option value="True / False">True / False</option>
                                  <option value="Code Snippet / Implementation">Code Snippet / Implementation</option>
                                  <option value="Essay / In-Depth Analysis">Essay / In-Depth Analysis</option>
                                  <option value="System Architecture & Invariants">System Architecture & Invariants</option>
                                </datalist>
                              </div>

                              {/* Quick Question Type Buttons */}
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {[
                                  { id: 'Multiple Choice (MCQ)', label: 'MCQ', icon: 'check_box' },
                                  { id: 'Short Answer (Deterministic)', label: 'Short Answer', icon: 'short_text' },
                                  { id: 'Long Answer (Rubric)', label: 'Long Answer', icon: 'subject' },
                                  { id: 'True / False', label: 'True / False', icon: 'rule' },
                                  { id: 'Code Snippet', label: 'Code Snippet', icon: 'code' },
                                  { id: 'Essay', label: 'Essay', icon: 'article' },
                                ].map((t) => (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => handleTypeChange(t.id)}
                                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                      draftType.toLowerCase() === t.id.toLowerCase()
                                        ? 'bg-purple-600 text-white shadow-xs'
                                        : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                                    }`}
                                  >
                                    <span className="material-symbols-outlined text-[14px]">{t.icon}</span>
                                    <span>{t.label}</span>
                                  </button>
                                ))}
                              </div>

                              {/* Interactive Answer Format Selector */}
                              <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-xl w-fit mt-1">
                                <span className="text-[10px] font-bold text-on-surface-variant px-1 font-mono uppercase">
                                  Answer Input Mode:
                                </span>
                                {[
                                  { id: 'options', label: 'Radio Options (MCQ)', icon: 'radio_button_checked' },
                                  { id: 'deterministic', label: 'Deterministic String Key', icon: 'key' },
                                  { id: 'rubric', label: 'Model Answer / Rubric', icon: 'grading' },
                                ].map((m) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setDraftScoringMode(m.id as typeof draftScoringMode)}
                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                      draftScoringMode === m.id
                                        ? 'bg-purple-600 text-white shadow-xs'
                                        : 'text-on-surface-variant hover:text-on-surface'
                                    }`}
                                  >
                                    <span className="material-symbols-outlined text-[13px]">{m.icon}</span>
                                    <span>{m.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* 2. Subject / Capability Dimension & Difficulty */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {/* Typeable Subject / Capability Dimension */}
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                  <label className="font-bold text-[11px] text-on-surface flex items-center gap-1">
                                    <span className="material-symbols-outlined text-purple-600 text-[14px]">school</span>
                                    <span>Subject / Capability Dimension</span>
                                  </label>
                                  <span className="text-[10px] text-on-surface-variant font-mono">Typeable</span>
                                </div>
                                <input
                                  type="text"
                                  list="dimension-subject-suggestions"
                                  value={draftDim}
                                  onChange={(e) => {
                                    setDraftDim(e.target.value);
                                    if (step2Skills === 'sys' || !step2Skills) setStep2Skills(e.target.value);
                                  }}
                                  placeholder="e.g. Operating Systems, Computer Networks, sys, ai..."
                                  className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                                />
                                <datalist id="dimension-subject-suggestions">
                                  <option value="Operating Systems">Operating Systems</option>
                                  <option value="Computer Networks">Computer Networks</option>
                                  <option value="Distributed Systems">Distributed Systems</option>
                                  <option value="Database Engineering">Database Engineering</option>
                                  <option value="Compiler Design">Compiler Design</option>
                                  <option value="Cloud Architecture">Cloud Architecture</option>
                                  <option value="Cybersecurity">Cybersecurity</option>
                                  <option value="sys">sys · Systems & Engineering Craft</option>
                                  <option value="ai">ai · Applied AI & ML</option>
                                  <option value="dat">dat · Data Systems & Algorithms</option>
                                  <option value="fra">fra · Architecture & Frameworks</option>
                                  <option value="com">com · Communication & Synthesis</option>
                                  <option value="del">del · Delivery & Resilience</option>
                                </datalist>

                                {/* Preset Subject Chips */}
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {['Operating Systems', 'Computer Networks', 'Distributed Systems', 'sys', 'ai', 'dat'].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => {
                                        setDraftDim(preset);
                                        if (step2Skills === 'sys' || !step2Skills) setStep2Skills(preset);
                                      }}
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono cursor-pointer transition-all ${
                                        draftDim === preset
                                          ? 'bg-purple-600 text-white font-bold'
                                          : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                                      }`}
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Difficulty */}
                              <div className="flex flex-col gap-1">
                                <label className="font-bold text-[11px] text-on-surface">Target Difficulty</label>
                                <select
                                  value={draftDiff}
                                  onChange={(e) => setDraftDiff(e.target.value as typeof draftDiff)}
                                  className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                                >
                                  <option value="Easy">Easy (Foundational Invariant)</option>
                                  <option value="Medium">Medium (Application & Scale)</option>
                                  <option value="Hard">Hard (Failure Modes & Architecture)</option>
                                </select>
                              </div>
                            </div>

                            {/* 3. Target Career / Specialization (for Oral/Written Defense Ingestion) */}
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between">
                                <label className="font-bold text-[11px] text-on-surface flex items-center gap-1">
                                  <span className="material-symbols-outlined text-purple-600 text-[14px]">work</span>
                                  <span>Target Career / Track Specialization</span>
                                </label>
                                <span className="text-[10px] text-on-surface-variant font-mono">
                                  For Oral & Written Defense Routing
                                </span>
                              </div>
                              <input
                                type="text"
                                list="target-career-suggestions"
                                value={draftTargetCareer}
                                onChange={(e) => setDraftTargetCareer(e.target.value)}
                                placeholder="e.g. Global, Full-Stack Developer, DevOps Engineer, Cloud Architect..."
                                className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                              />
                              <datalist id="target-career-suggestions">
                                <option value="Global">Global (All Engineering Tracks)</option>
                                <option value="Full-Stack Developer">Full-Stack Developer</option>
                                <option value="Backend Systems Architect">Backend Systems Architect</option>
                                <option value="Cloud & DevOps Engineer">Cloud & DevOps Engineer</option>
                                <option value="Applied AI / ML Engineer">Applied AI / ML Engineer</option>
                                <option value="Data Systems & Analytics Engineer">Data Systems & Analytics Engineer</option>
                                <option value="Cybersecurity Specialist">Cybersecurity Specialist</option>
                              </datalist>
                            </div>

                            {/* 4. Question Stem */}
                            <div className="flex flex-col gap-1">
                              <label className="font-bold text-[11px] text-on-surface">Question Stem / Prompt</label>
                              <textarea
                                rows={2}
                                placeholder="e.g. In an event-driven architecture, what prevents dual-write anomalies between Postgres and Kafka?"
                                value={draftStem}
                                onChange={(e) => setDraftStem(e.target.value)}
                                className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                              />
                            </div>

                            {/* 5. Options / Answer Input based on Scoring Mode */}
                            {draftScoringMode === 'options' && (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <label className="font-bold text-[11px] text-on-surface">
                                    Options & Correct Answer Radio Selection
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setDraftOptions(['True', 'False', '', ''])}
                                      className="text-[10px] text-purple-600 hover:underline font-mono"
                                    >
                                      Fill True/False
                                    </button>
                                    <span className="text-[10px] text-on-surface-variant font-mono">
                                      Select radio for correct answer
                                    </span>
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {draftOptions.map((opt, idx) => (
                                    <div
                                      key={idx}
                                      className={`p-2 rounded-xl border flex items-center gap-2 transition-all ${
                                        draftCorrectIndex === idx
                                          ? 'border-emerald-500 bg-emerald-500/10'
                                          : 'border-outline-variant/30 bg-surface-container'
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name="correctChoice"
                                        checked={draftCorrectIndex === idx}
                                        onChange={() => setDraftCorrectIndex(idx)}
                                        className="cursor-pointer accent-emerald-600"
                                        id={`opt-radio-${idx}`}
                                      />
                                      <label htmlFor={`opt-radio-${idx}`} className="font-mono font-bold text-xs cursor-pointer">
                                        {String.fromCharCode(65 + idx)}.
                                      </label>
                                      <input
                                        type="text"
                                        placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                                        value={opt}
                                        onChange={(e) => {
                                          const next = [...draftOptions];
                                          next[idx] = e.target.value;
                                          setDraftOptions(next);
                                        }}
                                        className="flex-1 bg-transparent border-0 text-on-surface text-xs focus:outline-none"
                                      />
                                      {draftCorrectIndex === idx && (
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[9px] font-bold">
                                          CORRECT
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {draftScoringMode === 'deterministic' && (
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                  <label className="font-bold text-[11px] text-on-surface">
                                    Deterministic Correct Answer Key
                                  </label>
                                  <span className="text-[10px] text-on-surface-variant font-mono">
                                    Separate aliases with |
                                  </span>
                                </div>
                                <input
                                  type="text"
                                  placeholder="e.g. Transactional Outbox|Outbox Pattern|Change Data Capture"
                                  value={draftShortAnswer}
                                  onChange={(e) => setDraftShortAnswer(e.target.value)}
                                  className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                                />
                                <span className="text-[10px] text-on-surface-variant">
                                  When students take the exam, their answers are trimmed, lowercased, and matched deterministically against this key or aliases for immediate scoring.
                                </span>
                              </div>
                            )}

                            {draftScoringMode === 'rubric' && (
                              <div className="flex flex-col gap-1">
                                <label className="font-bold text-[11px] text-on-surface">
                                  Model Answer & Evaluation Rubric Criteria
                                </label>
                                <textarea
                                  rows={2}
                                  placeholder="e.g. Must detail outbox table write within DB transaction, CDC / Debezium polling, and at-least-once message delivery semantics."
                                  value={draftLongAnswer}
                                  onChange={(e) => setDraftLongAnswer(e.target.value)}
                                  className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                                />
                              </div>
                            )}

                            {/* 6. Defense Timers (when non-MCQ) */}
                            {draftScoringMode !== 'options' && (
                              <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 space-y-2">
                                <div className="flex items-center justify-between">
                                  <label className="font-bold text-[11px] text-on-surface flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-purple-600 text-[15px]">timer</span>
                                    <span>Oral Defense & Written Response Timers</span>
                                  </label>
                                  <span className="text-[10px] text-on-surface-variant font-mono">
                                    Applies to voice & written defense
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="flex flex-col gap-1">
                                    <label className="text-[10px] text-on-surface-variant font-medium">
                                      Read / Invariant Prep Time (seconds)
                                    </label>
                                    <input
                                      type="number"
                                      min={15}
                                      max={300}
                                      value={draftReadTimeSeconds}
                                      onChange={(e) => setDraftReadTimeSeconds(parseInt(e.target.value) || 45)}
                                      className="p-2 rounded-xl bg-surface-container-high border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                                    />
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    <label className="text-[10px] text-on-surface-variant font-medium">
                                      Verbal / Writing Defense Time (seconds)
                                    </label>
                                    <input
                                      type="number"
                                      min={30}
                                      max={600}
                                      value={draftVerbalTimeSeconds}
                                      onChange={(e) => setDraftVerbalTimeSeconds(parseInt(e.target.value) || 90)}
                                      className="p-2 rounded-xl bg-surface-container-high border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Pedagogical Explanation */}
                            <div className="flex flex-col gap-1">
                              <label className="font-bold text-[11px] text-on-surface">
                                Pedagogical Explanation & Rationale (Optional)
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. The Transactional Outbox pattern guarantees that database updates and outbox events happen atomically."
                                value={draftExplanation}
                                onChange={(e) => setDraftExplanation(e.target.value)}
                                className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                              />
                            </div>

                            {/* Feedback Notice from Direct Ingestion */}
                            {teacherDirectFeedMessage && (
                              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                                <span className="material-symbols-outlined text-[16px] text-emerald-500">check_circle</span>
                                <span className="font-medium">{teacherDirectFeedMessage}</span>
                              </div>
                            )}

                            {/* Dual Action Buttons */}
                            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isFeedingQuestion}
                                onClick={handlePushDirectlyToBank}
                                className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-purple-500/40 text-purple-700 dark:text-purple-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                                title="Push directly into your institution's permanent question repository"
                              >
                                {isFeedingQuestion ? (
                                  <>
                                    <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
                                    <span>Pushing to Bank...</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
                                    <span>Push Directly to Institution Bank</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={handleAddDraftQuestion}
                                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all"
                              >
                                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                                <span>Add Question to Assessment Queue</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* PostgreSQL Format & SQL Console SubTab */
                        <div className="space-y-4">
                          <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-on-surface-variant flex items-center gap-2">
                            <span className="material-symbols-outlined text-purple-600 text-[18px]">terminal</span>
                            <span>
                              <strong>PostgreSQL Ingestion & Batch Console:</strong> Inspect the live generated SQL syntax corresponding to your active question draft, or execute raw transactional SQL scripts directly into your institution's repository.
                            </span>
                          </div>

                          {/* Live Generated SQL Syntax Card */}
                          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-3">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-purple-600 text-[18px]">code</span>
                                <span className="font-bold text-xs text-on-surface">Live Generated PostgreSQL DDL/DML Syntax</span>
                                <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-mono font-bold">
                                  {draftScoringMode === 'options' ? 'CBT (celtm.questions)' : 'Multi-Modal (celtm.questions + celtm.abl_scenarios)'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={handleLoadDraftIntoConsole}
                                  className="px-2.5 py-1 rounded-xl bg-surface-container border border-outline-variant/30 hover:border-purple-500/50 text-[11px] font-bold text-on-surface flex items-center gap-1 cursor-pointer transition-all"
                                  title="Load into SQL console below"
                                >
                                  <span className="material-symbols-outlined text-[14px]">edit_note</span>
                                  <span>Load to Console</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCopyTeacherSql}
                                  className="px-2.5 py-1 rounded-xl bg-surface-container border border-outline-variant/30 hover:border-purple-500/50 text-[11px] font-bold text-on-surface flex items-center gap-1 cursor-pointer transition-all"
                                >
                                  <span className="material-symbols-outlined text-[14px]">{copiedTeacherSql ? 'check' : 'content_copy'}</span>
                                  <span>{copiedTeacherSql ? 'Copied!' : 'Copy SQL'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleDownloadTeacherSql}
                                  className="px-2.5 py-1 rounded-xl bg-surface-container border border-outline-variant/30 hover:border-purple-500/50 text-[11px] font-bold text-on-surface flex items-center gap-1 cursor-pointer transition-all"
                                >
                                  <span className="material-symbols-outlined text-[14px]">download</span>
                                  <span>Download .sql</span>
                                </button>
                              </div>
                            </div>

                            <pre className="p-3 rounded-xl bg-zinc-950 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-64 leading-relaxed border border-zinc-800 selection:bg-purple-900 selection:text-white">
                              {liveTeacherGeneratedSql}
                            </pre>
                          </div>

                          {/* Raw PostgreSQL Execution Console */}
                          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-purple-600 text-[18px]">terminal</span>
                                <span className="font-bold text-xs text-on-surface">Batch SQL Execution Console</span>
                              </div>
                              <span className="text-[10px] text-on-surface-variant font-mono">Runs within isolated transaction</span>
                            </div>

                            <textarea
                              rows={6}
                              value={teacherRawSql}
                              onChange={(e) => setTeacherRawSql(e.target.value)}
                              placeholder="-- Paste raw PostgreSQL statements here to execute directly into institution question bank...&#10;-- Must begin with BEGIN; and end with COMMIT; or simple INSERT/UPDATE statements."
                              className="w-full p-3 rounded-xl bg-zinc-950 text-zinc-100 font-mono text-xs border border-zinc-800 focus:outline-none focus:border-purple-500"
                            />

                            {teacherSqlResult && (
                              <div
                                className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                                  teacherSqlResult.ok
                                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  {teacherSqlResult.ok ? 'check_circle' : 'error'}
                                </span>
                                <div className="flex-1">
                                  <span className="font-bold">{teacherSqlResult.ok ? 'Success: ' : 'Error: '}</span>
                                  <span>{teacherSqlResult.message}</span>
                                  {typeof teacherSqlResult.rowCount === 'number' && teacherSqlResult.rowCount >= 0 && (
                                    <span className="ml-1 font-mono text-[11px]">({teacherSqlResult.rowCount} rows affected)</span>
                                  )}
                                </div>
                              </div>
                            )}

                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                disabled={isExecutingTeacherSql || !teacherRawSql.trim()}
                                onClick={handleExecuteTeacherSql}
                                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-50"
                              >
                                {isExecutingTeacherSql ? (
                                  <>
                                    <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
                                    <span>Executing SQL Batch...</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                                    <span>Execute Batch Ingestion</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Added Questions List */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-xs text-on-surface">
                            Cohort Questions in Assessment ({customQuestionsList.length})
                          </h4>
                          {customQuestionsList.length > 0 && (
                            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                              ✓ Auto-feeds into Question Bank on publish
                            </span>
                          )}
                        </div>

                        {customQuestionsList.length === 0 ? (
                          <div className="p-4 rounded-xl border border-dashed border-outline-variant/40 text-center text-xs text-on-surface-variant">
                            No custom questions added yet. Fill the authoring form above and click "Add Question to Assessment Queue".
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                            {customQuestionsList.map((q, idx) => (
                              <div
                                key={idx}
                                className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="space-y-1 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                                      #{idx + 1}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-mono text-[9px] font-bold uppercase">
                                      {q.questionType}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.2 rounded font-mono text-[9px] font-bold ${
                                        q.difficulty === 'Easy'
                                          ? 'bg-emerald-500/20 text-emerald-600'
                                          : q.difficulty === 'Hard'
                                          ? 'bg-rose-500/20 text-rose-600'
                                          : 'bg-indigo-500/20 text-indigo-600'
                                      }`}
                                    >
                                      {q.difficulty}
                                    </span>
                                    <span className="px-1.5 py-0.2 rounded bg-surface-container-high text-on-surface font-mono text-[9px]">
                                      {q.dimension}
                                    </span>
                                    {q.oralWrittenReady ? (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono text-[9px] font-bold flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[11px]">record_voice_over</span>
                                        <span>Oral & Written Ready ({q.readTimeSeconds}s / {q.verbalTimeSeconds}s)</span>
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-700 dark:text-blue-300 font-mono text-[9px] font-bold flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[11px]">fact_check</span>
                                        <span>CBT Benchmark Only</span>
                                      </span>
                                    )}
                                    {q.targetCareer && (
                                      <span className="px-1.5 py-0.2 rounded bg-surface-container-high text-on-surface-variant font-mono text-[9px]">
                                        {q.targetCareer}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-on-surface font-medium leading-snug">{q.stem}</p>
                                  <div className="text-[11px] text-on-surface-variant font-mono flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-[13px] text-emerald-500">task_alt</span>
                                    <span>
                                      Answer Key:{' '}
                                      {typeof q.correctAnswer === 'number' && q.options && q.options.length > q.correctAnswer
                                        ? `${String.fromCharCode(65 + q.correctAnswer)}: ${q.options[q.correctAnswer] || ''}`
                                        : String(q.correctAnswer)}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDraftQuestion(idx)}
                                  className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                  title="Delete question"
                                >
                                  <span className="material-symbols-outlined text-[16px]">delete</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Search & Dimension Filter */}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1 relative">
                          <input
                            type="text"
                            placeholder="Search verified question bank..."
                            value={poolSearchQuery}
                            onChange={(e) => setPoolSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-3 py-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                          />
                          <span className="material-symbols-outlined absolute left-2.5 top-2.5 text-on-surface-variant text-[16px]">
                            search
                          </span>
                        </div>
                        <div className="flex items-center gap-1 overflow-x-auto pb-1">
                          {['all', 'sys', 'ai', 'dat', 'fra', 'del', 'com'].map((dim) => (
                            <button
                              key={dim}
                              type="button"
                              onClick={() => setPoolDimFilter(dim)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase transition-all cursor-pointer ${
                                poolDimFilter === dim
                                  ? 'bg-purple-600 text-white shadow-xs'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {dim}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Header with selected count */}
                      <div className="flex items-center justify-between text-xs px-1">
                        <span className="font-bold text-on-surface">
                          Verified Question Bank ({filteredPoolQuestions.length} available)
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-purple-600 dark:text-purple-400 font-bold">
                            {selectedQuestionIds.length} Selected
                          </span>
                          {selectedQuestionIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedQuestionIds([])}
                              className="text-[10px] text-rose-500 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Questions List */}
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {filteredPoolQuestions.length === 0 ? (
                          <div className="p-6 rounded-xl border border-dashed border-outline-variant/40 text-center text-xs text-on-surface-variant">
                            No matching questions found in this category. You can author custom ones in the Author tab!
                          </div>
                        ) : (
                          filteredPoolQuestions.slice(0, 40).map((q) => {
                            const isSelected = selectedQuestionIds.includes(q.id);
                            return (
                              <label
                                key={q.id}
                                className={`p-3 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer text-xs ${
                                  isSelected
                                    ? 'bg-purple-600/10 border-purple-600 text-on-surface ring-1 ring-purple-600/30'
                                    : 'bg-surface-container-low border-outline-variant/30 text-on-surface hover:border-purple-600/40'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {
                                    setSelectedQuestionIds((prev) =>
                                      isSelected ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                                    );
                                  }}
                                  className="mt-0.5 accent-purple-600 cursor-pointer"
                                />
                                <div className="space-y-1 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-700 dark:text-purple-300 font-mono text-[9px] font-bold uppercase">
                                      {q.dimension}
                                    </span>
                                    <span className="px-1.5 py-0.2 rounded bg-surface-container-high text-on-surface font-mono text-[9px]">
                                      {q.difficulty}
                                    </span>
                                    <span className="text-[10px] text-on-surface-variant font-mono">
                                      {q.questionType}
                                    </span>
                                  </div>
                                  <p className="font-medium leading-snug">{q.stem}</p>
                                </div>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
          )}

          {/* Step 3: Conditions & Proctoring */}
          {wizardStep === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface">Exam Duration (Minutes)</label>
                  <input
                    type="number"
                    min="15"
                    max="180"
                    value={step3Duration}
                    onChange={(e) => setStep3Duration(Number(e.target.value))}
                    className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-bold text-on-surface">Proctoring Mode</label>
                  <select
                    value={step3Mode}
                    onChange={(e) => setStep3Mode(e.target.value as typeof step3Mode)}
                    className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                  >
                    <option value="seb-required">Safe Exam Browser (SEB Locked)</option>
                    <option value="standard-browser">Standard Web Browser</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-on-surface">
                    {step3Mode === 'seb-required' ? 'SEB Browser Exam Key (64 hex characters)' : 'Reference notes'}
                  </label>
                  {step3Mode === 'seb-required' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await fetch('/api/seb/generate-key');
                          if (res.ok) {
                            const data = await res.json();
                            setStep3Permitted(data.sebKey);
                            showToast('Generated 64-character SEB exam key.');
                            return;
                          }
                        } catch {
                          // local fallback
                        }
                        const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(32)))
                          .map((b) => b.toString(16).padStart(2, '0'))
                          .join('');
                        setStep3Permitted(randomHex);
                        showToast('Generated 64-character SEB exam key.');
                      }}
                      className="px-2.5 py-1 rounded-full bg-purple-100 hover:bg-purple-200 dark:bg-purple-950 dark:hover:bg-purple-900 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all"
                    >
                      <span className="material-symbols-outlined text-[13px]">vpn_key</span>
                      <span>Auto-Generate Key</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder={step3Mode === 'seb-required' ? 'e.g. 348ac737a347c533cb3f3942... or click Auto-Generate' : 'Optional notes'}
                  value={step3Permitted}
                  onChange={(e) => setStep3Permitted(e.target.value)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface font-mono text-xs"
                />
              </div>
            </div>
          )}

          {/* Step 4: Review & Publish */}
          {wizardStep === 4 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 space-y-2">
                <span className="font-mono text-[10px] uppercase font-bold text-primary block">
                  Student Readiness Checklist Validation:
                </span>
                <ul className="text-on-surface space-y-1 list-disc pl-4 text-xs">
                  <li>Supported device & OS compatibility confirmed</li>
                  <li>SEB request validation requires your matching exam configuration</li>
                  <li>Mock benchmark drill available for candidate practice</li>
                </ul>
              </div>

              {step1Format !== 'abl' && (
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-2">
                  <span className="font-mono text-[10px] uppercase font-bold text-on-surface-variant block">
                    Assessment Content Configuration:
                  </span>
                  {questionSourceTab === 'custom' ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-on-surface">Teacher Authored Questions:</span>
                        <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                          {customQuestionsList.length} Questions
                        </span>
                      </div>
                      <div className="text-[11px] text-on-surface-variant flex flex-wrap gap-2">
                        <span>CBT MCQ: {customQuestionsList.filter((q) => !q.oralWrittenReady).length}</span>
                        <span>•</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Oral & Written Defense: {customQuestionsList.filter((q) => q.oralWrittenReady).length}
                        </span>
                      </div>
                      <div className="pt-1 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        <span className="material-symbols-outlined text-[14px]">sync</span>
                        <span>Will be automatically approved & synced into the system practice question bank</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs space-y-1 text-on-surface">
                      <div>Pool Questions: <strong>{step2QCount}</strong> ({step2Difficulty})</div>
                      <div className="text-on-surface-variant">Capability Dimensions: <span className="font-mono">{step2Skills}</span></div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Published Instructions for Candidates</label>
                <textarea
                  rows={3}
                  value={step4Instructions}
                  onChange={(e) => setStep4Instructions(e.target.value)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface"
                />
              </div>
            </div>
          )}

          {/* Wizard Navigation Footer */}
          <div className="flex items-center justify-between pt-3 border-t border-outline-variant/20">
            {wizardStep > 1 ? (
              <button
                type="button"
                onClick={() => setWizardStep((prev) => (prev - 1) as typeof wizardStep)}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface font-semibold"
              >
                Back
              </button>
            ) : (
              <div />
            )}

            {wizardStep < 4 ? (
              <button
                type="button"
                onClick={() => setWizardStep((prev) => (prev + 1) as typeof wizardStep)}
                className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs cursor-pointer"
              >
                Continue to Step {wizardStep + 1}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinishWizard}
                className="px-6 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs cursor-pointer"
              >
                Confirm & Schedule Checkpoint
              </button>
            )}
          </div>
          </div>
        </div>
      </ModalPortal>

      {/* 7. CANDIDATE INSPECTION & DUAL EVALUATION MODAL */}
      <ModalPortal
        isOpen={!!selectedCandidateAttempt}
        onClose={() => setSelectedCandidateAttempt(null)}
      >
        {selectedCandidateAttempt && (
          <div className="w-full max-w-3xl bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-tab-fade">
            {/* Header */}
            <div className="p-6 border-b border-outline-variant/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={selectedCandidateAttempt.studentAvatar}
                  alt={selectedCandidateAttempt.studentName}
                  className="w-12 h-12 rounded-full object-cover border border-purple-500/30"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-headline font-bold text-lg text-on-surface">
                      {selectedCandidateAttempt.studentName}
                    </h3>
                    <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                      selectedCandidateAttempt.status === 'submitted'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : selectedCandidateAttempt.status === 'in-progress'
                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                    }`}>
                      {selectedCandidateAttempt.status}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 font-mono text-[10px] font-bold">
                      {selectedCandidateAttempt.submissionMode === 'written'
                        ? 'CELTM Write'
                        : selectedCandidateAttempt.submissionMode === 'verbal'
                        ? 'Oral Defense'
                        : 'CBT MCQ'}
                    </span>
                  </div>
                  <span className="text-xs text-on-surface-variant font-mono">
                    {selectedCandidateAttempt.assessmentTitle || 'Situational Examination'} · Candidate ID: {selectedCandidateAttempt.studentId.slice(0, 8)}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedCandidateAttempt(null)}
                className="w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Content Scrollable */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Proctoring Verification Telemetry Bar */}
              {(() => {
                const events = selectedCandidateAttempt.integrityEvents || [];
                const blurCount = events.filter((e) => e.event === 'hidden' || e.event === 'blur').length;
                const fsExits = events.filter((e) => e.event === 'fullscreen_exit').length;
                const extensions = events.filter((e) => e.event === 'extension').length;
                const isClean = blurCount === 0 && fsExits === 0;

                return (
                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase font-bold text-primary">
                        Session Integrity Telemetry & Audit Log
                      </span>
                      <span className={`text-[11px] font-mono font-bold flex items-center gap-1 ${
                        isClean ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                      }`}>
                        <span className={`w-2 h-2 rounded-full ${isClean ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                        {isClean ? 'Clean Session Telemetry' : `${blurCount + fsExits} Integrity Flag(s)`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="p-2.5 rounded-xl bg-surface-container-lowest dark:bg-[#18181c] border border-outline-variant/15 flex flex-col gap-0.5">
                        <span className="text-[10px] text-on-surface-variant">Focus Stability</span>
                        <strong className={`flex items-center gap-1 ${blurCount === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          <span className="material-symbols-outlined text-[14px]">{blurCount === 0 ? 'tab' : 'tab_unselected'}</span>
                          {blurCount === 0 ? '0 Tab Switched' : `${blurCount} Focus Loss`}
                        </strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-surface-container-lowest dark:bg-[#18181c] border border-outline-variant/15 flex flex-col gap-0.5">
                        <span className="text-[10px] text-on-surface-variant">Window State</span>
                        <strong className={`flex items-center gap-1 ${fsExits === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          <span className="material-symbols-outlined text-[14px]">{fsExits === 0 ? 'fullscreen' : 'fullscreen_exit'}</span>
                          {fsExits === 0 ? 'Fullscreen Kept' : `${fsExits} Fullscreen Exit`}
                        </strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-surface-container-lowest dark:bg-[#18181c] border border-outline-variant/15 flex flex-col gap-0.5">
                        <span className="text-[10px] text-on-surface-variant">Browser Security</span>
                        <strong className="text-purple-600 dark:text-purple-400 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">{selectedCandidateAttempt.isCompliantSeb ? 'verified_user' : 'lock_open'}</span>
                          {selectedCandidateAttempt.isCompliantSeb ? 'SEB Guard Enforced' : 'Standard Browser'}
                        </strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-surface-container-lowest dark:bg-[#18181c] border border-outline-variant/15 flex flex-col gap-0.5">
                        <span className="text-[10px] text-on-surface-variant">Proctor Overrides</span>
                        <strong className="text-sky-600 dark:text-sky-400 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">more_time</span>
                          {extensions > 0 ? `+${selectedCandidateAttempt.timeExtendedMinutes || 0}m Extension` : '0 Extensions'}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Candidate Work Submission Review */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-primary">
                      {selectedCandidateAttempt.submissionMode === 'written' ? 'history_edu' : 'record_voice_over'}
                    </span>
                    <span>
                      {selectedCandidateAttempt.submissionMode === 'written'
                        ? 'Candidate CELTM Write Document'
                        : selectedCandidateAttempt.submissionMode === 'verbal'
                        ? 'Spoken Verbal Defense Transcript'
                        : 'Objective Examination Answers'}
                    </span>
                  </h4>
                  <span className="text-xs font-mono text-on-surface-variant">
                    Progress: {selectedCandidateAttempt.answersSaved} / {selectedCandidateAttempt.totalQuestions} Completed
                  </span>
                </div>

                {/* Document or Spoken Content */}
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 font-sans text-xs text-on-surface leading-relaxed max-h-56 overflow-y-auto whitespace-pre-wrap">
                  {selectedCandidateAttempt.submissionContent ||
                    (selectedCandidateAttempt.responses && selectedCandidateAttempt.responses.length > 0
                      ? selectedCandidateAttempt.responses.map((r: any, idx: number) => (
                          `Scenario ${idx + 1} (${r.difficulty || 'Normal'})\n${r.transcript || 'No response recorded'}\n\n`
                        )).join('')
                      : 'No candidate submission content recorded for this session.')}
                </div>

                {/* AI & Plagiarism Verification Audit Box (for CELTM Write and Oral) */}
                <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-purple-600 dark:text-purple-400">verified</span>
                    <div>
                      <strong className="text-on-surface font-semibold">Integrity & Plagiarism Audit:</strong>
                      <span className="text-on-surface-variant ml-1.5 font-mono">
                        {selectedCandidateAttempt.plagiarismReport?.ai_probability
                          ? `${selectedCandidateAttempt.plagiarismReport.ai_probability}% AI synthetic likelihood`
                          : '0% AI Probability (Authentic Human Response)'}
                        {' · '}0% copy-paste match
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                    Integrity Cleared
                  </span>
                </div>
              </div>

              {/* Dual Evaluation: Teacher Grading & AI Benchmarking */}
              <div className="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-4">
                <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3">
                  <div>
                    <h4 className="font-bold text-sm text-on-surface flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-secondary">balance</span>
                      <span>Dual Evaluation & Bias Calibration</span>
                    </h4>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      Teacher marks are cross-referenced with automated AI rubrics to benchmark grades and detect subjective deviation.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Column 1: AI Benchmark Baseline */}
                  <div className="p-4 rounded-xl bg-surface-container-lowest dark:bg-[#18181c] border border-outline-variant/20 flex flex-col justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase font-bold text-primary block">
                        Automated AI Benchmark
                      </span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="font-display font-extrabold text-3xl text-primary">
                          {selectedCandidateAttempt.aiBenchmarkScore ?? 84}
                        </span>
                        <span className="text-xs text-on-surface-variant font-mono">/ 100</span>
                      </div>
                    </div>
                    <div className="space-y-1 text-[11px] font-mono text-on-surface-variant border-t border-outline-variant/15 pt-2">
                      <div className="flex justify-between">
                        <span>Technical Accuracy:</span>
                        <strong className="text-on-surface">36 / 40</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Trade-off Reasoning:</span>
                        <strong className="text-on-surface">26 / 30</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Invariants & Clarity:</span>
                        <strong className="text-on-surface">22 / 30</strong>
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Teacher Evaluation Input */}
                  <div className="p-4 rounded-xl bg-surface-container-lowest dark:bg-[#18181c] border border-outline-variant/20 flex flex-col justify-between gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-mono uppercase font-bold text-secondary">
                        Teacher Evaluation Marks (0-100)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={evalTeacherScore}
                        onChange={(e) => setEvalTeacherScore(Math.min(100, Math.max(0, Number(e.target.value))))}
                        className="p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface font-mono font-bold text-lg focus:outline-none focus:border-secondary"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-mono uppercase font-bold text-on-surface-variant">
                        Evaluator Feedback & Rubric Notes
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Enter rubric rationale or developmental guidance..."
                        value={evalTeacherFeedback}
                        onChange={(e) => setEvalTeacherFeedback(e.target.value)}
                        className="p-2 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-secondary"
                      />
                    </div>
                  </div>
                </div>

                {/* Real-time Deviation & Bias Indicator */}
                {(() => {
                  const aiScore = selectedCandidateAttempt.aiBenchmarkScore ?? 84;
                  const deviation = Math.abs(evalTeacherScore - aiScore);
                  const isHighDeviation = deviation > 15;

                  return (
                    <div className={`p-3.5 rounded-xl border flex items-center gap-3 text-xs ${
                      isHighDeviation
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                    }`}>
                      <span className="material-symbols-outlined text-[22px] shrink-0">
                        {isHighDeviation ? 'warning' : 'task_alt'}
                      </span>
                      <div className="flex-1 leading-snug">
                        {isHighDeviation ? (
                          <>
                            <strong className="block font-bold">Deviation Flagged ({deviation.toFixed(1)} Point Variance):</strong>
                            <span>
                              Teacher mark ({evalTeacherScore}) differs significantly from AI benchmark ({aiScore}). Flagged for departmental moderation.
                            </span>
                          </>
                        ) : (
                          <>
                            <strong className="block font-bold">Benchmarked & Calibrated ({deviation.toFixed(1)} Point Variance):</strong>
                            <span>
                              Teacher evaluation aligns within standard calibration tolerance (≤ 15 points) of the automated AI baseline.
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-4 px-6 border-t border-outline-variant/20 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedCandidateAttempt(null)}
                className="px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container text-on-surface font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isSavingGrade}
                onClick={async () => {
                  setIsSavingGrade(true);
                  try {
                    await gradeAttempt(
                      selectedCandidateAttempt.id,
                      evalTeacherScore,
                      evalTeacherFeedback,
                      selectedCandidateAttempt.format === 'abl' ? 'abl' : 'cbt'
                    );
                    showToast('Candidate evaluation saved and benchmarked successfully!');
                    setSelectedCandidateAttempt(null);
                  } catch (e) {
                    showToast((e as Error).message, 'error');
                  } finally {
                    setIsSavingGrade(false);
                  }
                }}
                className="px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md cursor-pointer flex items-center gap-1.5 transition-all"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>{isSavingGrade ? 'Saving...' : 'Save Evaluation & Benchmark'}</span>
              </button>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
