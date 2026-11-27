import React, { useState, useMemo } from 'react';
import { useStaff, AssignmentItem, StudentSubmission } from '../../context/StaffContext';
import { useAuth } from '../../context/AuthContext';
import { useCapability } from '../../context/CapabilityContext';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from './ModalPortal';
import { BriefingItem, getDimension } from '../../data/celtmEngine';
import { StudentAssignmentModal } from './StudentAssignmentModal';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  ExternalLink,
  BookOpen,
  Award,
  Sparkles,
  ArrowRight,
  Newspaper,
  Compass,
  X,
} from 'lucide-react';

export function ClassroomPanel() {
  const { assignments, submissions, materials, recommendations, loading } = useStaff();
  const { user } = useAuth();
  const { briefings, appliedBriefings, applyBriefing } = useCapability();
  const { showToast } = useToast();

  const [selected, setSelected] = useState<AssignmentItem | null>(null);
  const [selectedBriefing, setSelectedBriefing] = useState<BriefingItem | null>(null);
  const [busyBriefingId, setBusyBriefingId] = useState<string | null>(null);
  const [tab, setTab] = useState<'assignments' | 'notes' | 'recommended'>('assignments');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'pending' | 'completed'>('all');

  const handleToggleApply = async (id: string, isCurrentlyApplied: boolean) => {
    if (busyBriefingId) return;
    setBusyBriefingId(id);
    try {
      await applyBriefing(id);
      showToast(
        isCurrentlyApplied
          ? 'Removed briefing from your Roadmap.'
          : '✓ Applied to Roadmap! View your updated learning milestones on Roadmap.'
      );
    } catch {
      showToast('Could not update Roadmap. Please try again.');
    } finally {
      setBusyBriefingId(null);
    }
  };

  // Compute status for each assignment for the current user
  const assignmentsWithStatus = useMemo(() => {
    return assignments.map((a) => {
      const mySubs = submissions.filter(
        (s) =>
          (s.assignmentId === a.id || s.assignmentTitle === a.title) &&
          (!user?.id || s.studentId === user.id)
      );
      const latest = [...mySubs].sort((x, y) => (y.version || 1) - (x.version || 1))[0];
      const isGraded = latest?.gradingStatus === 'graded';
      const isRevision = latest?.gradingStatus === 'returned-for-revision';
      const isSubmitted = Boolean(latest);
      const isCompleted = isGraded || (isSubmitted && !isRevision);

      return {
        assignment: a,
        submission: latest,
        isCompleted,
        isGraded,
        isSubmitted,
        isRevision,
      };
    });
  }, [assignments, submissions, user?.id]);

  const completedCount = useMemo(
    () => assignmentsWithStatus.filter((item) => item.isCompleted).length,
    [assignmentsWithStatus]
  );
  const pendingCount = useMemo(
    () => assignmentsWithStatus.filter((item) => !item.isCompleted).length,
    [assignmentsWithStatus]
  );

  const displayedAssignments = useMemo(() => {
    if (assignmentFilter === 'completed') {
      return assignmentsWithStatus.filter((item) => item.isCompleted);
    }
    if (assignmentFilter === 'pending') {
      return assignmentsWithStatus.filter((item) => !item.isCompleted);
    }
    return assignmentsWithStatus;
  }, [assignmentsWithStatus, assignmentFilter]);

  return (
    <section className="p-6 rounded-3xl border border-outline-variant/30 bg-surface-container-lowest dark:bg-[#121215] space-y-4 font-sans text-on-surface shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-outline-variant/20">
        <div>
          <h2 className="font-headline font-bold text-lg text-on-surface dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <span>Your Classroom</span>
          </h2>
          <p className="text-xs text-on-surface-variant font-medium">
            Assignments, faculty lecture notes, and personalized curriculum materials.
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-xs text-on-surface-variant font-mono py-1">
            <div className="w-3.5 h-3.5 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
            <span>Syncing classroom...</span>
          </div>
        )}
      </div>

      {/* Main Classroom Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setTab('assignments')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
            tab === 'assignments'
              ? 'bg-purple-600 text-white font-bold shadow-md shadow-purple-600/25'
              : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Assignments</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 font-mono">
            {assignments.length}
          </span>
        </button>

        <button
          onClick={() => setTab('notes')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
            tab === 'notes'
              ? 'bg-purple-600 text-white font-bold shadow-md shadow-purple-600/25'
              : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Notes & Briefings</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 font-mono">
            {materials.length + briefings.length}
          </span>
        </button>

        <button
          onClick={() => setTab('recommended')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
            tab === 'recommended'
              ? 'bg-purple-600 text-white font-bold shadow-md shadow-purple-600/25'
              : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Recommended</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 font-mono">
            {recommendations.length}
          </span>
        </button>
      </div>

      {/* TAB 1: ASSIGNMENTS (WITH SUB-FILTERS FOR PENDING / COMPLETED) */}
      {tab === 'assignments' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 bg-surface-container-low p-1 rounded-xl border border-outline-variant/20">
              <button
                type="button"
                onClick={() => setAssignmentFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  assignmentFilter === 'all'
                    ? 'bg-purple-600 text-white font-bold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                All ({assignments.length})
              </button>
              <button
                type="button"
                onClick={() => setAssignmentFilter('pending')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  assignmentFilter === 'pending'
                    ? 'bg-purple-600 text-white font-bold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Pending ({pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setAssignmentFilter('completed')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  assignmentFilter === 'completed'
                    ? 'bg-emerald-600 text-white font-bold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Completed ({completedCount})</span>
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3.5">
            {displayedAssignments.map(
              ({
                assignment: a,
                submission,
                isCompleted,
                isGraded,
                isRevision,
              }) => (
                <button
                  key={a.id}
                  onClick={() => setSelected(a)}
                  className={`text-left p-5 rounded-2xl border transition-all cursor-pointer relative flex flex-col justify-between gap-3 group ${
                    isCompleted
                      ? 'bg-surface-container-low/80 dark:bg-[#151a1e] border-emerald-500/35 hover:border-emerald-500/70 shadow-xs'
                      : 'bg-surface-container border-outline-variant/30 hover:border-purple-500/50 hover:bg-surface-container-high/60 shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant">
                          {a.className || 'Institution workspace'}
                        </span>
                        {a.dueDate && (
                          <span className="text-[10px] font-mono text-on-surface-variant flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-500" />
                            <span>Due {new Date(a.dueDate).toLocaleDateString()}</span>
                          </span>
                        )}
                      </div>
                      <strong className="block text-base font-bold text-on-surface dark:text-white truncate group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                        {a.title}
                      </strong>
                    </div>

                    {/* Prominent Status Badge */}
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>
                          {isGraded
                            ? `Completed (${submission?.totalScore ?? 0}/${a.maxScore ?? 100} pts)`
                            : 'Completed'}
                        </span>
                      </span>
                    ) : isRevision ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 shrink-0">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Revision Requested</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-surface-container-high text-on-surface-variant border border-outline-variant/30 shrink-0">
                        <span>Pending</span>
                      </span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between text-xs text-on-surface-variant">
                    {isCompleted ? (
                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5 text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        <span>
                          {submission?.submittedAt
                            ? `Submitted on ${new Date(submission.submittedAt).toLocaleDateString()}`
                            : 'Solution Submitted'}
                        </span>
                      </span>
                    ) : (
                      <span className="text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-1 text-xs">
                        <span>Open & Submit Work</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    )}

                    {a.relevantSkills && a.relevantSkills.length > 0 && (
                      <span className="font-mono text-[10px] text-on-surface-variant/80">
                        {a.relevantSkills.slice(0, 2).join(', ')}
                      </span>
                    )}
                  </div>
                </button>
              )
            )}

            {!displayedAssignments.length && (
              <div className="col-span-full p-8 rounded-2xl bg-surface-container-low text-center space-y-1.5 text-on-surface-variant">
                <CheckCircle2 className="w-6 h-6 mx-auto text-on-surface-variant/40" />
                <p className="text-sm font-semibold">
                  {assignmentFilter === 'completed'
                    ? 'No completed assignments yet. Select a pending assignment to submit your work.'
                    : assignmentFilter === 'pending'
                    ? 'All assignments completed! You are fully up to date.'
                    : 'Assignments will appear here when your institution publishes them.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: NOTES & BRIEFINGS */}
      {tab === 'notes' && (
        <div className="space-y-6">
          {/* Section A: Faculty Weekly Briefings & Announcements */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Newspaper className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h3 className="font-headline font-bold text-sm text-on-surface">
                  Faculty Weekly Briefings & Cohort Bulletins
                </h3>
              </div>
              <span className="text-xs font-mono text-on-surface-variant">
                {briefings.length} {briefings.length === 1 ? 'Bulletin' : 'Bulletins'}
              </span>
            </div>

            <div className="grid md:grid-cols-2 gap-3.5">
              {briefings.map((b) => {
                const dim = getDimension(b.dim);
                const isApplied = appliedBriefings.includes(b.id);
                const isBusy = busyBriefingId === b.id;

                return (
                  <div
                    key={b.id}
                    className="p-5 bg-surface-container hover:bg-surface-container-high rounded-2xl border border-outline-variant/30 hover:border-purple-500/40 transition-all flex flex-col justify-between gap-3 shadow-xs"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                            {dim.s} · {dim.n}
                          </span>
                          <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant">
                            {b.class_name || 'Institution-wide'}
                          </span>
                        </div>
                        {b.created_at && (
                          <span className="text-[10px] font-mono text-on-surface-variant">
                            {new Date(b.created_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <div>
                        <strong className="block text-base font-bold text-on-surface dark:text-white leading-snug">
                          {b.title}
                        </strong>
                        {(b.author_name || b.author_email) && (
                          <span className="text-[11px] font-mono text-on-surface-variant flex items-center gap-1 mt-0.5">
                            <span>Faculty:</span>
                            <span className="font-semibold text-purple-700 dark:text-purple-300">
                              {b.author_name || b.author_email}
                            </span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-3">
                        {b.sum}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedBriefing(b)}
                        className="font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Read Full Briefing</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleApply(b.id, isApplied)}
                        disabled={isBusy}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                          isApplied
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25'
                            : 'bg-primary text-white hover:bg-primary/90 shadow-xs'
                        }`}
                      >
                        {isBusy ? (
                          <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        ) : isApplied ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>In Roadmap</span>
                          </>
                        ) : (
                          <>
                            <Compass className="w-3.5 h-3.5" />
                            <span>Apply to Roadmap</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              {!briefings.length && (
                <div className="col-span-full p-6 rounded-2xl bg-surface-container-low text-center text-xs text-on-surface-variant">
                  No faculty weekly briefings published for this term yet.
                </div>
              )}
            </div>
          </div>

          {/* Section B: Curriculum Notes & Slide Decks */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h3 className="font-headline font-bold text-sm text-on-surface">
                  Curriculum Course Materials & Slide Decks
                </h3>
              </div>
              <span className="text-xs font-mono text-on-surface-variant">
                {materials.length} {materials.length === 1 ? 'Resource' : 'Resources'}
              </span>
            </div>

            <div className="grid md:grid-cols-2 gap-3.5">
              {materials.map((m) => (
                <a
                  key={m.id}
                  href={m.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-5 bg-surface-container hover:bg-surface-container-high rounded-2xl border border-outline-variant/30 transition-all flex flex-col justify-between gap-2.5 group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300">
                        {m.targetSkill || 'Resource'}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-on-surface-variant group-hover:text-purple-500 transition-colors" />
                    </div>
                    <strong className="block text-sm font-bold text-on-surface dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                      {m.title}
                    </strong>
                  </div>
                  <p className="text-xs text-on-surface-variant flex items-center gap-2">
                    <span>{m.authorName || 'Faculty Note'}</span>
                    <span className="inline-block w-1 h-1 rounded-full bg-on-surface-variant/40" />
                    <span>{m.estimatedEffort || '15 min study'}</span>
                  </p>
                </a>
              ))}
              {!materials.length && (
                <div className="col-span-full p-6 rounded-2xl bg-surface-container-low text-center text-xs text-on-surface-variant">
                  No learning materials or faculty notes shared yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RECOMMENDED */}
      {tab === 'recommended' && (
        <div className="space-y-3">
          {recommendations.map((r) => {
            const mat = materials.find((m) => m.id === r.materialId);
            return (
              <div
                key={r.id}
                className="p-4 bg-surface-container rounded-2xl border border-outline-variant/30 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <a
                    href={mat?.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-sm text-purple-700 dark:text-purple-300 hover:underline flex items-center gap-1.5"
                  >
                    <span>{r.materialTitle}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {r.reason}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300 shrink-0">
                  Faculty Endorsed
                </span>
              </div>
            );
          })}
          {!recommendations.length && (
            <div className="p-8 rounded-2xl bg-surface-container-low text-center text-xs text-on-surface-variant">
              Teacher-approved recommendations appear after your work is graded.
            </div>
          )}
        </div>
      )}

      <StudentAssignmentModal
        assignment={selected}
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
      />

      {/* FULL BRIEFING READER MODAL */}
      <ModalPortal isOpen={Boolean(selectedBriefing)} onClose={() => setSelectedBriefing(null)}>
        {selectedBriefing && (() => {
          const dim = getDimension(selectedBriefing.dim);
          const isApplied = appliedBriefings.includes(selectedBriefing.id);
          const isBusy = busyBriefingId === selectedBriefing.id;

          return (
            <div className="w-full max-w-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 rounded-[28px] p-6 sm:p-8 shadow-2xl flex flex-col gap-5 text-on-surface max-h-[90vh] overflow-hidden animate-scaleUp">
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                    {dim.n} ({dim.s})
                  </span>
                  <span className="font-mono text-[10px] px-2.5 py-1 rounded bg-surface-container-high text-on-surface-variant font-medium">
                    {selectedBriefing.class_name ? `Class: ${selectedBriefing.class_name}` : 'Institution-wide'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBriefing(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="overflow-y-auto space-y-4 pr-1">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold font-headline text-on-surface tracking-tight leading-snug">
                    {selectedBriefing.title}
                  </h2>
                  {(selectedBriefing.author_name || selectedBriefing.author_email) && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-on-surface-variant font-mono">
                      <span>Faculty Author:</span>
                      <span className="font-semibold text-on-surface">
                        {selectedBriefing.author_name}
                      </span>
                      {selectedBriefing.author_email && (
                        <span>({selectedBriefing.author_email})</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant font-bold block mb-1">
                    Faculty Takeaways & Insights
                  </span>
                  <div className="text-xs sm:text-sm text-on-surface leading-relaxed whitespace-pre-wrap">
                    {selectedBriefing.sum}
                  </div>
                </div>

                {selectedBriefing.url && (
                  <div className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/20 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-xs font-bold text-on-surface block">
                        Assigned External Resource
                      </span>
                      <span className="text-[11px] text-on-surface-variant truncate block font-mono">
                        {selectedBriefing.url}
                      </span>
                    </div>
                    <a
                      href={selectedBriefing.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 shrink-0"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedBriefing(null)}
                  className="px-5 py-2.5 rounded-full bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface transition-colors cursor-pointer"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleApply(selectedBriefing.id, isApplied)}
                  disabled={isBusy}
                  className={`px-5 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isApplied
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25'
                      : 'bg-primary text-white hover:bg-primary/90 shadow-xs'
                  }`}
                >
                  {isBusy ? (
                    <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : isApplied ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Applied to Roadmap</span>
                    </>
                  ) : (
                    <>
                      <Compass className="w-3.5 h-3.5" />
                      <span>Apply to Roadmap</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })()}
      </ModalPortal>
    </section>
  );
}
