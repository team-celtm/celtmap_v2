import React, { useState, useMemo } from 'react';
import { useStaff, AssignmentItem, StudentSubmission } from '../../context/StaffContext';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from '../../components/ui/ModalPortal';

interface InstitutionAssignmentsPageProps {
  isCreateModalOpen?: boolean;
  onCloseCreateModal?: () => void;
}

export const InstitutionAssignmentsPage: React.FC<InstitutionAssignmentsPageProps> = ({
  isCreateModalOpen = false,
  onCloseCreateModal,
}) => {
  const { assignments, submissions, classes, gradeSubmission, createAssignment, staffUser, skills, questions } = useStaff();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'to-review' | 'published' | 'drafts' | 'completed'>('to-review');
  const [selectedSubmission, setSelectedSubmission] = useState<StudentSubmission | null>(null);
  const [selectedAssignmentDetails, setSelectedAssignmentDetails] = useState<AssignmentItem | null>(null);
  const [localCreateOpen, setLocalCreateOpen] = useState(false);

  // New assignment form state
  const [newTitle, setNewTitle] = useState('');
  const [newClassId, setNewClassId] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newModelAnswer, setNewModelAnswer] = useState('');
  const [newIsAssessment, setNewIsAssessment] = useState(true);
  const [newRequiresSeb, setNewRequiresSeb] = useState(true);
  const [newDueDate, setNewDueDate] = useState('');
  const [newLatePolicy, setNewLatePolicy] = useState('accept');
  const [newSkills, setNewSkills] = useState('');
  const [newFormat, setNewFormat] = useState<'link' | 'file' | 'text'>('text');

  // Teacher Custom Questions Builder State for Assignment
  interface CustomQuestionDraft {
    stem: string;
    questionType: 'multiple-choice' | 'short-answer' | 'long-answer';
    options: string[];
    correctAnswer: number | string;
    explanation: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    dimension: string;
  }
  const [assignQuestionTab, setAssignQuestionTab] = useState<'custom' | 'pool'>('custom');
  const [assignCustomQuestions, setAssignCustomQuestions] = useState<CustomQuestionDraft[]>([]);
  const [assignSelectedPoolIds, setAssignSelectedPoolIds] = useState<string[]>([]);
  const [assignPoolSearch, setAssignPoolSearch] = useState('');
  const [assignPoolDim, setAssignPoolDim] = useState('all');
  const [draftStem, setDraftStem] = useState('');
  const [draftType, setDraftType] = useState<'multiple-choice' | 'short-answer' | 'long-answer'>('multiple-choice');
  const [draftOptions, setDraftOptions] = useState<string[]>(['', '', '', '']);
  const [draftCorrectIndex, setDraftCorrectIndex] = useState(0);
  const [draftShortAnswer, setDraftShortAnswer] = useState('');
  const [draftLongAnswer, setDraftLongAnswer] = useState('');
  const [draftDiff, setDraftDiff] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [draftDim, setDraftDim] = useState('sys');
  const [draftExplanation, setDraftExplanation] = useState('');

  const filteredAssignPoolQuestions = useMemo(() => {
    return (questions || []).filter((q) => {
      const qDim = q.dimension || q.topic || 'sys';
      if (assignPoolDim !== 'all' && qDim !== assignPoolDim) return false;
      if (assignPoolSearch.trim()) {
        const query = assignPoolSearch.toLowerCase();
        return q.stem.toLowerCase().includes(query) || qDim.toLowerCase().includes(query);
      }
      return true;
    });
  }, [questions, assignPoolDim, assignPoolSearch]);

  const handleAddAssignQuestion = () => {
    if (!draftStem.trim()) {
      showToast('Question prompt / stem is required.', 'error');
      return;
    }
    let ans: number | string = draftCorrectIndex;
    if (draftType === 'short-answer') {
      if (!draftShortAnswer.trim()) {
        showToast('Deterministic answer is required for short answer scoring.', 'error');
        return;
      }
      ans = draftShortAnswer.trim();
    } else if (draftType === 'long-answer') {
      ans = draftLongAnswer.trim() || 'Evaluated against model rubric criteria.';
    } else {
      if (draftOptions.filter((o) => o.trim()).length < 2) {
        showToast('Provide at least 2 non-empty options for MCQ.', 'error');
        return;
      }
    }

    setAssignCustomQuestions((prev) => [
      ...prev,
      {
        stem: draftStem.trim(),
        questionType: draftType,
        options: draftType === 'multiple-choice' ? draftOptions.filter((o) => o.trim()) : [],
        correctAnswer: ans,
        explanation: draftExplanation.trim(),
        difficulty: draftDiff,
        dimension: draftDim,
      },
    ]);

    setDraftStem('');
    setDraftShortAnswer('');
    setDraftLongAnswer('');
    setDraftOptions(['', '', '', '']);
    setDraftCorrectIndex(0);
    setDraftExplanation('');
    showToast('Question added to assignment & queued for platform practice DB!');
  };

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [rubric, setRubric] = useState<AssignmentItem['rubric']>([{criterion:'Demonstrated understanding',maxPts:100,description:''}]);
  // Rubric grading state for side-by-side review
  const [criterionScores, setCriterionScores] = useState<Record<string, number>>({});
  const [gradingFeedback, setGradingFeedback] = useState('');

  // Scoped assignments
  const scopedAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (staffUser.role === 'teacher' && !staffUser.assignedClassIds.includes(a.classId)) {
        return false;
      }
      return true;
    });
  }, [assignments, staffUser]);

  const filteredAssignments = useMemo(() => {
    if (activeTab === 'to-review') {
      return scopedAssignments.filter((a) => a.submissionsCount > a.gradedCount);
    }
    if (activeTab === 'published') {
      return scopedAssignments.filter((a) => a.status === 'published');
    }
    if (activeTab === 'drafts') {
      return scopedAssignments.filter((a) => a.status === 'draft');
    }
    return scopedAssignments.filter((a) => a.status === 'completed');
  }, [scopedAssignments, activeTab]);

  // Open rubric review for a student submission
  const handleOpenReview = (submission: StudentSubmission) => {
    setSelectedSubmission(submission);
    const parentAssignment = assignments.find((a) => a.id === submission.assignmentId);
    if (parentAssignment) {
      // Pre-fill criterion scores if already set or initialize
      const initialScores: Record<string, number> = {};
      parentAssignment.rubric.forEach((r) => {
        initialScores[r.criterion] = submission.criterionScores[r.criterion] ?? 0;
      });
      setCriterionScores(initialScores);
      setGradingFeedback(submission.feedback || '');
    }
  };

  const handlePublishEvaluation = async (returnForRevision = false) => {
    if (!selectedSubmission) return;
    const total = Object.values(criterionScores).reduce((sum, val) => sum + val, 0);
    setBusy(true); setFormError('');
    try {
      await gradeSubmission(selectedSubmission.id, criterionScores, total, gradingFeedback, returnForRevision);
      setSelectedSubmission(null);
      showToast(returnForRevision ? 'Assignment returned to student for revision.' : 'Evaluation published and verified points awarded!');
    }
    catch(e) { setFormError(e instanceof Error ? e.message : 'Unable to save'); } finally {setBusy(false);}
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setBusy(true); setFormError('');
    try { await createAssignment({
      title: newTitle,
      classId: newClassId || classes[0]?.id || '',
      className: classes.find((c) => c.id === newClassId)?.name || '',
      instructions: newInstructions,
      modelAnswer: newModelAnswer,
      isAssessment: newIsAssessment || assignCustomQuestions.length > 0 || assignSelectedPoolIds.length > 0,
      requiresSeb: newRequiresSeb,
      dueDate: newDueDate ? new Date(newDueDate).toISOString() : undefined as unknown as string,
      latePolicy: newLatePolicy,
      relevantSkills: newSkills.split(',').map((s) => s.trim()).filter(Boolean),
      submissionFormat: newFormat,
      maxScore: rubric.reduce((sum,r)=>sum+r.maxPts,0),
      status: 'published',
      totalStudents: classes.find((c) => c.id === newClassId)?.studentCount || 0,
      resubmissionAllowed: true,
      rubric,
      customQuestions: assignCustomQuestions.length > 0 ? assignCustomQuestions : undefined,
      questionIds: assignSelectedPoolIds.length > 0 ? assignSelectedPoolIds : undefined,
    } as any);

    setNewTitle('');
    setNewInstructions('');
    setNewModelAnswer('');
    setAssignCustomQuestions([]);
    setAssignSelectedPoolIds([]);
    setLocalCreateOpen(false);
    if (onCloseCreateModal) onCloseCreateModal();
    showToast('Assignment published and questions saved into the question bank for practice!');
    setNewInstructions('');
    if (onCloseCreateModal) onCloseCreateModal();
    setLocalCreateOpen(false);
    showToast('Assignment created and published to class cohort successfully!');
    } catch(e) {setFormError(e instanceof Error ? e.message : 'Unable to save');} finally {setBusy(false);}
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Course Assignments Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Coursework & Rubric Hub
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-purple-200 text-xs font-mono">
                {submissions.filter((s) => s.isLatest !== false && s.gradingStatus === 'pending').length} Submissions Awaiting Evaluation
              </span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Course Assignments
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              Create, collect, evaluate with rubrics, and return revision notes. Submitted work is separate from verified capability signals.
            </p>
          </div>

          <button
            onClick={() => setLocalCreateOpen(true)}
            className="px-5 py-3 rounded-full bg-white text-purple-950 font-bold text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer self-start md:self-auto shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Create Assignment</span>
          </button>
        </div>
      </div>

      {/* 2. Four Tabs: To Review · Published · Drafts · Completed */}
      <div className="flex items-center gap-2 border-b border-outline-variant/20 text-xs overflow-x-auto pb-1">
        {[
          { id: 'to-review', label: 'To Review', icon: 'rate_review', count: submissions.filter((s) => s.isLatest !== false && s.gradingStatus === 'pending').length },
          { id: 'published', label: 'Published (Active)', icon: 'send', count: scopedAssignments.filter((a) => a.status === 'published').length },
          { id: 'drafts', label: 'Drafts', icon: 'edit_note', count: scopedAssignments.filter((a) => a.status === 'draft').length },
          { id: 'completed', label: 'Completed (All Graded)', icon: 'check_circle', count: scopedAssignments.filter((a) => a.status === 'completed').length },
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
                activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* 3. Pending Submissions Review Queue (when on "to-review" tab) */}
      {activeTab === 'to-review' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-on-surface">Submissions Awaiting Criterion Evaluation</h2>
            <span className="text-xs font-mono text-on-surface-variant font-bold">
              {submissions.filter((s) => s.isLatest !== false && s.gradingStatus === 'pending').length} unreviewed submissions
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {submissions
              .filter((s) => s.isLatest !== false && s.gradingStatus === 'pending')
              .map((sub) => (
                <div
                  key={sub.id}
                  className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex flex-col justify-between gap-4 hover:border-purple-600/50 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono text-primary font-bold">{sub.className}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono text-[10px] font-bold uppercase">
                        Pending Evaluation
                      </span>
                    </div>

                    <h3 className="font-bold text-sm text-on-surface">{sub.assignmentTitle}</h3>

                    <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-surface-container-low text-xs">
                      <img src={sub.studentAvatar} alt={sub.studentName} className="w-8 h-8 rounded-full object-cover" />
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-on-surface truncate">{sub.studentName}</span>
                        <span className="text-[11px] text-on-surface-variant font-mono">
                          Submitted: {sub.submittedAt} (v{sub.version})
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-on-surface-variant truncate font-mono bg-surface-container-low/50 p-2 rounded-xl">
                      Artifact: {sub.submissionContent}
                    </div>
                  </div>

                  <button
                    onClick={() => handleOpenReview(sub)}
                    className="w-full py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">rate_review</span>
                    <span>Launch Side-by-Side Review</span>
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 4. Assignments List */}
      <div className="space-y-4">
        <h2 className="font-bold text-sm text-on-surface">Assignment Catalog</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAssignments.map((asg) => (
            <div
              key={asg.id}
              onClick={() => setSelectedAssignmentDetails(asg)}
              className="p-5 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex flex-col justify-between gap-4 cursor-pointer hover:border-purple-600/40 transition-all"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-primary font-bold">{asg.className}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                      asg.status === 'completed'
                        ? 'bg-emerald-100 text-emerald-700'
                        : asg.status === 'published'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {asg.status}
                  </span>
                </div>

                <h3 className="font-display font-bold text-base text-on-surface">{asg.title}</h3>
                <p className="text-xs text-on-surface-variant line-clamp-2 leading-relaxed">{asg.instructions}</p>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {asg.relevantSkills.map((s, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-surface-container text-on-surface text-[10px] font-mono border border-outline-variant/20"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between text-xs font-mono text-on-surface-variant">
                <span>Due: {asg.dueDate}</span>
                <span>
                  Evaluated: <strong className="text-on-surface">{asg.gradedCount}/{asg.submissionsCount}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. SIDE-BY-SIDE REVIEW SCREEN MODAL: Student Submission Beside Rubric & Feedback */}
      <ModalPortal isOpen={Boolean(selectedSubmission)} onClose={() => setSelectedSubmission(null)}>
        {selectedSubmission && (
          <div className="w-full max-w-5xl max-h-[92vh] bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl overflow-hidden flex flex-col animate-tab-fade">
            {/* Header */}
            <div className="p-5 border-b border-outline-variant/20 bg-surface-container-low/60 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={selectedSubmission.studentAvatar}
                  alt={selectedSubmission.studentName}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-purple-600/30"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-on-surface">{selectedSubmission.studentName}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                      Version {selectedSubmission.version}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 uppercase font-bold">
                      {selectedSubmission.submissionStatus}
                    </span>
                  </div>
                  <span className="text-xs text-on-surface-variant">
                    {selectedSubmission.assignmentTitle} · Submitted {selectedSubmission.submittedAt}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedSubmission(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Split Screen Grid: Left = Submission Artifact, Right = Interactive Rubric & Grading */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant/20">
              {/* LEFT SIDE (6 Cols): Student Submission & Artifact Viewer */}
              <div className="lg:col-span-6 p-6 space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase font-bold text-primary">Student Submitted Artifact</span>
                  <a
                    href={selectedSubmission.submissionUrl || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                  >
                    <span>Open in new tab</span>
                    <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                  </a>
                </div>

                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-3 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-mono text-on-surface-variant uppercase font-bold">
                      Student Response (CELTM Write Sheet):
                    </span>
                    <div
                      className="p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-on-surface max-h-56 overflow-y-auto leading-relaxed"
                      dangerouslySetInnerHTML={{
                        __html: selectedSubmission.submissionContent || '<span class="text-on-surface-variant italic">No content submitted.</span>',
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-on-surface-variant font-mono text-[11px] pt-1 border-t border-outline-variant/15">
                    <span>Submitted: {selectedSubmission.submittedAt}</span>
                    <span>Version: {selectedSubmission.version}</span>
                  </div>
                </div>

                {/* AI Plagiarism & Synthetic Content Audit Card */}
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-on-surface">
                      <span className="material-symbols-outlined text-[16px] text-purple-500">security</span>
                      <span>AI PLAGIARISM & CADENCE AUDIT</span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                        (selectedSubmission.aiProbability || 0) > 65
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                          : (selectedSubmission.aiProbability || 0) > 30
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      ● {selectedSubmission.aiProbability ?? 0}% AI Probability
                    </span>
                  </div>
                  {selectedSubmission.plagiarismReport?.summary && (
                    <p className="text-[11px] text-on-surface-variant leading-relaxed">
                      {selectedSubmission.plagiarismReport.summary}
                    </p>
                  )}
                </div>

                {/* Dual-Evaluation AI Co-Grader & Concordance Baseline */}
                {selectedSubmission.aiScore !== undefined && selectedSubmission.aiScore !== null && (
                  <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-purple-700 dark:text-purple-300">
                        <span className="material-symbols-outlined text-[16px]">smart_toy</span>
                        <span>AI CO-EVALUATION BENCHMARK</span>
                      </div>
                      <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-300">
                        {selectedSubmission.aiScore} pts awarded
                      </span>
                    </div>

                    <p className="text-[11px] text-on-surface leading-relaxed italic bg-surface-container-lowest/50 p-2.5 rounded-xl border border-purple-500/20">
                      &quot;{selectedSubmission.aiFeedback}&quot;
                    </p>

                    {/* Concordance Live Drift / Bias Indicator */}
                    {(() => {
                      const teacherTotal = Object.values(criterionScores).reduce((a, b) => a + b, 0);
                      const maxScore = assignments.find((a) => a.id === selectedSubmission.assignmentId)?.maxScore || 100;
                      const dev = Math.abs(teacherTotal - (selectedSubmission.aiScore || 0));
                      const isConcordant = dev <= maxScore * 0.1;

                      return (
                        <div
                          className={`p-2.5 rounded-xl border text-[11px] flex items-center justify-between font-mono ${
                            isConcordant
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <span className="font-bold">
                            {isConcordant
                              ? '✓ Dual-Blind Validated & Benchmarked'
                              : `⚠️ Bias / Variance Flagged (${Math.round(dev)} pts divergence)`}
                          </span>
                          <span className="text-[10px]">
                            {isConcordant
                              ? 'High Agreement'
                              : teacherTotal > (selectedSubmission.aiScore || 0)
                              ? 'Leniency Bias Risk'
                              : 'Harshness Bias Risk'}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                )}

              </div>

              {/* RIGHT SIDE (6 Cols): Interactive Rubric & Feedback Form */}
              <div className="lg:col-span-6 p-6 space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase font-bold text-primary">Criterion-Level Rubric</span>
                  <span className="text-xs font-mono font-bold text-on-surface">
                    Total:{' '}
                    <strong className="text-purple-600 dark:text-purple-400 text-sm">
                      {Object.values(criterionScores).reduce((a, b) => a + b, 0)}
                    </strong>{' '}
                    / {assignments.find(a=>a.id===selectedSubmission.assignmentId)?.maxScore} pts
                  </span>
                </div>

                {/* Rubric Criteria with input sliders/controls */}
                <div className="space-y-4">
                  {(assignments.find(a=>a.id===selectedSubmission.assignmentId)?.rubric || []).map((crit) => {
                    const currentScore = criterionScores[crit.criterion] ?? 0;

                    return (
                      <div key={crit.criterion} className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-on-surface">{crit.criterion}</span>
                          <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">
                            {currentScore} / {crit.maxPts} pts
                          </span>
                        </div>
                        <p className="text-[11px] text-on-surface-variant">{crit.description}</p>
                        <input
                          type="range"
                          min="0"
                          max={crit.maxPts}
                          value={currentScore}
                          onChange={(e) =>
                            setCriterionScores((prev) => ({
                              ...prev,
                              [crit.criterion]: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-purple-600 cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Qualitative Feedback Textarea */}
                <div className="flex flex-col gap-1.5 text-xs">
                  <label className="font-bold text-on-surface">Evaluator Feedback & Return Guidance:</label>
                  <textarea
                    rows={3}
                    value={gradingFeedback}
                    onChange={(e) => setGradingFeedback(e.target.value)}
                    placeholder="Enter actionable feedback for the learner..."
                    className="w-full p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>
            </div>

            {formError && <p role="alert" className="px-6 text-red-500">{formError}</p>}
            {/* Modal Footer Actions */}
            <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/60 flex items-center justify-between gap-3">
              <button
                onClick={() => setSelectedSubmission(null)}
                className="px-4 py-2 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() => handlePublishEvaluation(true)}
                  className="px-4 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Return Work for Revision
                </button>
                <button
                  disabled={busy}
                  onClick={() => handlePublishEvaluation(false)}
                  className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  Publish Evaluation & Verify Points
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* 6. CREATE ASSIGNMENT MODAL */}
      <ModalPortal
        isOpen={localCreateOpen || isCreateModalOpen}
        onClose={() => {
          setLocalCreateOpen(false);
          if (onCloseCreateModal) onCloseCreateModal();
        }}
      >
        <div className="w-full max-w-lg max-h-[90vh] overflow-hidden bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl flex flex-col">
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[22px]">
                assignment
              </span>
              <h3 className="font-headline font-bold text-lg text-on-surface">Create Course Assignment</h3>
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

          <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
            {formError && <p role="alert" className="text-red-500">{formError}</p>}
            <label className="block">Deadline (local time; optional)<input type="datetime-local" value={newDueDate} onChange={e=>setNewDueDate(e.target.value)} className="w-full p-3 rounded-xl bg-surface-container" /></label>
            <label className="block">Late submissions<select value={newLatePolicy} onChange={e=>setNewLatePolicy(e.target.value)} className="w-full p-3 rounded-xl bg-surface-container"><option value="accept">Accept and mark late</option><option value="reject">Reject after deadline</option></select></label>
            <fieldset className="space-y-2"><legend className="font-bold">Grading rubric</legend>
            {rubric.map((r,i)=><div key={i} className="p-3 rounded-xl bg-surface-container space-y-2">
              <input aria-label="Criterion name" required value={r.criterion} onChange={e=>setRubric(rubric.map((v,j)=>j===i?{...v,criterion:e.target.value}:v))} className="w-full p-2 bg-surface-container-lowest rounded" />
              <input aria-label="Maximum points" type="number" min="1" max="1000" required value={r.maxPts} onChange={e=>setRubric(rubric.map((v,j)=>j===i?{...v,maxPts:Number(e.target.value)}:v))} className="w-full p-2 bg-surface-container-lowest rounded" />
              <select aria-label="Assessed skill" value={r.skillId || ''} onChange={e=>setRubric(rubric.map((v,j)=>j===i?{...v,skillId:e.target.value || undefined}:v))} className="w-full p-2 bg-surface-container-lowest rounded"><option value="">No skill observation</option>{skills.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select>
              {rubric.length>1 && <button type="button" onClick={()=>setRubric(rubric.filter((_,j)=>j!==i))}>Remove criterion</button>}
            </div>)}
            <button type="button" onClick={()=>setRubric([...rubric,{criterion:'',maxPts:20,description:''}])}>+ Add criterion</button>
            <p>Tag learning materials first to make their skills available here.</p></fieldset>
            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Assignment Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Lab 05: FlashAttention GPU Kernel Benchmark"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-bold text-on-surface">Target Class Cohort</label>
                <select
                  value={newClassId || classes[0]?.id || ''}
                  onChange={(e) => setNewClassId(e.target.value)}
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
                <label className="font-bold text-on-surface">Submission Format</label>
                <select
                  value={newFormat}
                  onChange={(e) => setNewFormat(e.target.value as typeof newFormat)}
                  className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
                >
                  <option value="link">Repository / URL Link</option>
                  <option value="file">File / PDF Upload</option>
                  <option value="text">Written Code Text</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Target Skill Tags (comma-separated)</label>
              <input
                type="text"
                value={newSkills}
                onChange={(e) => setNewSkills(e.target.value)}
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-on-surface">Concise Instructions & Objectives</label>
              <textarea
                rows={3}
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                placeholder="Detail expectations, test requirements, and evaluation constraints..."
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface focus:outline-none focus:border-purple-600"
              />
            </div>

            {/* Teacher Reference Model Answer (Fed for Automated Dual Evaluation) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="font-bold text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-purple-500">model_training</span>
                  <span>Teacher Model Answer & Reference Outline (Fed to AI)</span>
                </label>
                <span className="text-[10px] font-mono text-purple-600 dark:text-purple-400 font-bold">
                  Dual-Blind AI Grader
                </span>
              </div>
              <textarea
                rows={3}
                value={newModelAnswer}
                onChange={(e) => setNewModelAnswer(e.target.value)}
                placeholder="Paste the ideal solution, expected architectural invariants, and key technical mechanisms. The AI co-evaluator will grade student submissions against this reference."
                className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
              />
            </div>

            {/* SEB Lockdown & Dual Evaluation Checkbox */}
            <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-start gap-2.5">
              <input
                type="checkbox"
                id="isAssessmentTask"
                checked={newIsAssessment}
                onChange={(e) => {
                  setNewIsAssessment(e.target.checked);
                  setNewRequiresSeb(e.target.checked);
                }}
                className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
              />
              <label htmlFor="isAssessmentTask" className="text-xs text-on-surface cursor-pointer select-none">
                <strong className="block text-purple-700 dark:text-purple-300 font-bold">
                  Lock to Safe Exam Browser (SEB Proctored Assessment)
                </strong>
                <span className="text-[11px] text-on-surface-variant block leading-snug">
                  Enforces full academic screen lockdown and automated dual-blind evaluation (Human Teacher + AI Co-Grader with bias discrepancy flagging).
                </span>
              </label>
            </div>

            {/* 5. ATTACH KNOWLEDGE CHECK & PRACTICE QUESTIONS (MCQ, SHORT, LONG) */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-outline-variant/20">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-purple-600 text-[18px]">quiz</span>
                  <span className="font-bold text-on-surface text-xs">Attach Questions to Assignment</span>
                  <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white font-mono text-[9px] font-bold">
                    {assignCustomQuestions.length + assignSelectedPoolIds.length} attached
                  </span>
                </div>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  ✓ Auto-feeds into Practice DB
                </span>
              </div>

              {/* Toggle Tabs */}
              <div className="flex items-center gap-2 p-1 bg-surface-container rounded-xl">
                <button
                  type="button"
                  onClick={() => setAssignQuestionTab('custom')}
                  className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    assignQuestionTab === 'custom'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">edit_square</span>
                  <span>Author Custom (MCQ / Short / Long)</span>
                  {assignCustomQuestions.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[9px] font-mono font-bold">
                      {assignCustomQuestions.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAssignQuestionTab('pool')}
                  className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    assignQuestionTab === 'pool'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">database</span>
                  <span>Select from Question Pool</span>
                  {assignSelectedPoolIds.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[9px] font-mono font-bold">
                      {assignSelectedPoolIds.length}
                    </span>
                  )}
                </button>
              </div>

              {assignQuestionTab === 'custom' ? (
                <div className="space-y-3 pt-1">
                  {/* Type Selector */}
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[11px] text-on-surface">Question Type</label>
                    <div className="flex gap-1">
                      {[
                        { id: 'multiple-choice', label: 'MCQ', icon: 'check_box' },
                        { id: 'short-answer', label: 'Short Answer (Deterministic)', icon: 'short_text' },
                        { id: 'long-answer', label: 'Long Answer', icon: 'subject' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setDraftType(t.id as typeof draftType)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                            draftType === t.id
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[13px]">{t.icon}</span>
                          <span>{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Dimension & Difficulty */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="font-bold text-[10px] text-on-surface">Capability Dimension</label>
                      <select
                        value={draftDim}
                        onChange={(e) => setDraftDim(e.target.value)}
                        className="p-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-mono"
                      >
                        <option value="sys">sys · Systems Craft</option>
                        <option value="ai">ai · AI & Machine Learning</option>
                        <option value="dat">dat · Data Systems</option>
                        <option value="fra">fra · Architecture</option>
                        <option value="del">del · Delivery & SRE</option>
                        <option value="com">com · Communication</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-bold text-[10px] text-on-surface">Difficulty</label>
                      <select
                        value={draftDiff}
                        onChange={(e) => setDraftDiff(e.target.value as typeof draftDiff)}
                        className="p-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      >
                        <option value="Easy">Easy (Foundational)</option>
                        <option value="Medium">Medium (Application)</option>
                        <option value="Hard">Hard (Architectural)</option>
                      </select>
                    </div>
                  </div>

                  {/* Stem */}
                  <div className="flex flex-col gap-1">
                    <label className="font-bold text-[10px] text-on-surface">Question Stem / Prompt</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Which Raft consensus state invariant prevents split-brain writes during network partitions?"
                      value={draftStem}
                      onChange={(e) => setDraftStem(e.target.value)}
                      className="p-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                    />
                  </div>

                  {/* Type specific answer inputs */}
                  {draftType === 'multiple-choice' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-[10px] text-on-surface">Options (Select radio for correct answer)</label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {draftOptions.map((opt, idx) => (
                          <div
                            key={idx}
                            className={`p-1.5 rounded-lg border flex items-center gap-1.5 text-xs transition-all ${
                              draftCorrectIndex === idx
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-outline-variant/30 bg-surface-container'
                            }`}
                          >
                            <input
                              type="radio"
                              name="assignCorrectChoice"
                              checked={draftCorrectIndex === idx}
                              onChange={() => setDraftCorrectIndex(idx)}
                              className="accent-emerald-600 cursor-pointer"
                              id={`assign-opt-${idx}`}
                            />
                            <label htmlFor={`assign-opt-${idx}`} className="font-mono font-bold text-[11px] cursor-pointer">
                              {String.fromCharCode(65 + idx)}.
                            </label>
                            <input
                              type="text"
                              placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                              value={opt}
                              onChange={(e) => {
                                const next = [...draftOptions];
                                next[idx] = e.target.value;
                                setDraftOptions(next);
                              }}
                              className="flex-1 bg-transparent border-0 text-on-surface text-xs focus:outline-none"
                            />
                            {draftCorrectIndex === idx && (
                              <span className="px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-600 font-mono text-[8px] font-bold">
                                CORRECT
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {draftType === 'short-answer' && (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-[10px] text-on-surface">
                          Deterministic Correct Answer Key (Auto-Graded)
                        </label>
                        <span className="text-[9px] text-on-surface-variant font-mono">Separate aliases with |</span>
                      </div>
                      <input
                        type="text"
                        placeholder="e.g. Quorum Majority|(N/2)+1|Majority Voting"
                        value={draftShortAnswer}
                        onChange={(e) => setDraftShortAnswer(e.target.value)}
                        className="p-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>
                  )}

                  {draftType === 'long-answer' && (
                    <div className="flex flex-col gap-1">
                      <label className="font-bold text-[10px] text-on-surface">
                        Model Answer & Evaluation Outline
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Detail expected architectural invariants and failure modes..."
                        value={draftLongAnswer}
                        onChange={(e) => setDraftLongAnswer(e.target.value)}
                        className="p-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleAddAssignQuestion}
                      className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-all"
                    >
                      <span className="material-symbols-outlined text-[15px]">add_circle</span>
                      <span>Add Question to Assignment</span>
                    </button>
                  </div>

                  {/* List of custom questions added */}
                  {assignCustomQuestions.length > 0 && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 pt-1">
                      {assignCustomQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded-xl bg-surface-container border border-outline-variant/30 flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-purple-600">#{idx + 1}</span>
                              <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-700 dark:text-purple-300 font-mono text-[9px] font-bold uppercase">
                                {q.questionType}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-surface-container-high text-on-surface font-mono text-[9px]">
                                {q.dimension} · {q.difficulty}
                              </span>
                            </div>
                            <p className="font-medium leading-tight">{q.stem}</p>
                            <span className="text-[10px] text-on-surface-variant font-mono block">
                              Key: {q.questionType === 'multiple-choice' && typeof q.correctAnswer === 'number' ? `${String.fromCharCode(65 + q.correctAnswer)}: ${q.options[q.correctAnswer] || ''}` : String(q.correctAnswer)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAssignCustomQuestions((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Question Pool Selector */
                <div className="space-y-2 pt-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Search question pool..."
                      value={assignPoolSearch}
                      onChange={(e) => setAssignPoolSearch(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                    />
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {['all', 'sys', 'ai', 'dat', 'fra', 'del'].map((dim) => (
                        <button
                          key={dim}
                          type="button"
                          onClick={() => setAssignPoolDim(dim)}
                          className={`px-2 py-1 rounded-lg text-[9px] font-mono font-bold uppercase transition-all cursor-pointer ${
                            assignPoolDim === dim
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {dim}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs px-0.5">
                    <span className="font-bold text-on-surface text-[11px]">
                      Verified Platform Pool ({filteredAssignPoolQuestions.length} available)
                    </span>
                    <span className="font-mono text-[10px] text-purple-600 font-bold">
                      {assignSelectedPoolIds.length} Selected
                    </span>
                  </div>

                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {filteredAssignPoolQuestions.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-outline-variant/40 text-center text-xs text-on-surface-variant">
                        No pool questions found. Author custom ones in the Author tab!
                      </div>
                    ) : (
                      filteredAssignPoolQuestions.slice(0, 30).map((q) => {
                        const isSelected = assignSelectedPoolIds.includes(q.id);
                        return (
                          <label
                            key={q.id}
                            className={`p-2 rounded-xl border flex items-start gap-2 transition-all cursor-pointer text-xs ${
                              isSelected
                                ? 'bg-purple-600/10 border-purple-600 text-on-surface ring-1 ring-purple-600/30'
                                : 'bg-surface-container-low border-outline-variant/30 text-on-surface hover:border-purple-600/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                setAssignSelectedPoolIds((prev) =>
                                  isSelected ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                                );
                              }}
                              className="mt-0.5 accent-purple-600 cursor-pointer"
                            />
                            <div className="space-y-0.5 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-700 dark:text-purple-300 font-mono text-[9px] font-bold uppercase">
                                  {q.dimension}
                                </span>
                                <span className="px-1.5 py-0.2 rounded bg-surface-container-high text-on-surface font-mono text-[9px]">
                                  {q.difficulty}
                                </span>
                              </div>
                              <p className="font-medium leading-tight">{q.stem}</p>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant/20">
              <button
                type="button"
                onClick={() => {
                  setLocalCreateOpen(false);
                  if (onCloseCreateModal) onCloseCreateModal();
                }}
                className="px-4 py-2 rounded-full bg-surface-container-high text-on-surface font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                type="submit" disabled={busy || !classes.length}
                className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs"
              >
                Publish Assignment
              </button>
            </div>
          </form>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
};

