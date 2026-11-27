import React, { useState } from 'react';
import { useStaff } from '../../context/StaffContext';
import { useNavigation } from '../../context/NavigationContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { ModalPortal } from '../../components/ui/ModalPortal';

interface InstitutionOverviewPageProps {
  onOpenCreateAssignment?: () => void;
  onOpenCreateAssessment?: () => void;
  onOpenUploadMaterial?: () => void;
  onOpenPublishBriefing?: () => void;
}

export const InstitutionOverviewPage: React.FC<InstitutionOverviewPageProps> = ({
  onOpenCreateAssignment,
  onOpenCreateAssessment,
  onOpenUploadMaterial,
  onOpenPublishBriefing,
}) => {
  const {
    staffUser,
    classes,
    students,
    assignments,
    submissions,
    assessments,
    liveAttempts,
    portal,
    reload,
  } = useStaff();
  const { setInstitutionTab } = useNavigation();
  const { showToast } = useToast();

  const handleCreateAssignment = onOpenCreateAssignment || (() => setInstitutionTab('assignments'));
  const handleCreateAssessment = onOpenCreateAssessment || (() => setInstitutionTab('assessments'));
  const handleUploadMaterial = onOpenUploadMaterial || (() => setInstitutionTab('learning-materials'));

  // Weekly Briefing state
  const [isBriefingModalOpen, setIsBriefingModalOpen] = useState(false);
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
      setIsBriefingModalOpen(false);
      showToast('Class Weekly Briefing published successfully!');
      await reload();
    } catch (err) {
      setBriefingError((err as Error).message);
    } finally {
      setBriefingBusy(false);
    }
  };

  const handleDeleteBriefing = async (pid: string) => {
    if (!confirm('Are you sure you want to remove this weekly briefing?')) return;
    try {
      await api(`/staff/publications/${pid}`, { method: 'DELETE' });
      showToast('Weekly briefing removed.');
      await reload();
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  // Filter scoped data based on role
  const scopedClasses = staffUser.role === 'admin'
    ? classes
    : classes.filter((c) => staffUser.assignedClassIds.includes(c.id));

  const pendingSubmissions = submissions.filter((s) => s.gradingStatus === 'pending');
  const interruptedAttempts = liveAttempts.filter((a) => a.status === 'interrupted');
  const liveAssessments = assessments.filter((a) => a.status === 'live');
  const studentsNeedingSupport = students.filter((s) => s.status === 'needs-attention' || s.status === 'needs-support');

  // Compute key summary figures
  const totalStudents = students.length;
  const avgCompletion = Math.round(
    scopedClasses.reduce((sum, c) => sum + c.completionPct, 0) / (scopedClasses.length || 1)
  );

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Action-Oriented Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                {staffUser.role === 'admin' ? 'Campus Administration' : 'Faculty Command Hub'}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-purple-200 text-xs font-mono">Current Academic Term</span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Welcome back, {staffUser.name}
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              {staffUser.role === 'admin'
                ? `Overviewing ${classes.length} classes and ${students.length} enrolled students.`
                : `Active lead instructor for ${scopedClasses.map((c) => c.code).join(' & ')}. You have ${pendingSubmissions.length} submissions awaiting review.`}
            </p>
          </div>

          {/* Primary Quick Actions */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              onClick={handleCreateAssignment}
              className="px-4 py-2.5 rounded-full bg-white text-purple-950 font-bold text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>Create Assignment</span>
            </button>
            <button
              onClick={handleCreateAssessment}
              className="px-4 py-2.5 rounded-full bg-purple-500/30 hover:bg-purple-500/40 text-white border border-purple-300/30 font-semibold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">schedule</span>
              <span>Schedule Assessment</span>
            </button>
            <button
              onClick={handleUploadMaterial}
              className="px-4 py-2.5 rounded-full bg-purple-500/30 hover:bg-purple-500/40 text-white border border-purple-300/30 font-semibold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Upload Material</span>
            </button>
            <button
              onClick={() => setIsBriefingModalOpen(true)}
              className="px-4 py-2.5 rounded-full bg-purple-500/30 hover:bg-purple-500/40 text-white border border-purple-300/30 font-semibold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">campaign</span>
              <span>Publish Weekly Briefing</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. SUMMARY METRICS ROW (4 Useful Cards - Avoids wall of numbers) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Pending Reviews */}
        <div
          onClick={() => setInstitutionTab('assignments')}
          className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex items-center justify-between cursor-pointer hover:border-purple-500/50 transition-all"
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-mono text-on-surface-variant uppercase font-bold">Pending Reviews</span>
            <span className="text-2xl font-bold font-mono text-amber-500">{pendingSubmissions.length} Items</span>
            <span className="text-[11px] text-on-surface-variant">Awaiting rubric evaluation</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">rate_review</span>
          </div>
        </div>

        {/* Card 2: Live / Upcoming Exams */}
        <div
          onClick={() => setInstitutionTab('assessments')}
          className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex items-center justify-between cursor-pointer hover:border-purple-500/50 transition-all"
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-mono text-on-surface-variant uppercase font-bold">Live Checkpoints</span>
            <span className="text-2xl font-bold font-mono text-purple-600 dark:text-purple-400">
              {liveAssessments.length} Active
            </span>
            <span className="text-[11px] text-on-surface-variant">1 scheduled this Friday</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">quiz</span>
          </div>
        </div>

        {/* Card 3: Students Needing Support */}
        <div
          onClick={() => setInstitutionTab('students')}
          className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex items-center justify-between cursor-pointer hover:border-purple-500/50 transition-all"
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-mono text-on-surface-variant uppercase font-bold">Needs Support</span>
            <span className="text-2xl font-bold font-mono text-rose-500">{studentsNeedingSupport.length} Students</span>
            <span className="text-[11px] text-on-surface-variant">Skill gap or missed lab</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">flag</span>
          </div>
        </div>

        {/* Card 4: Cohort Average Completion */}
        <div
          onClick={() => setInstitutionTab('classes')}
          className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs flex items-center justify-between cursor-pointer hover:border-purple-500/50 transition-all"
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-mono text-on-surface-variant uppercase font-bold">Avg Cohort Progress</span>
            <span className="text-2xl font-bold font-mono text-emerald-500">{avgCompletion}% Complete</span>
            <span className="text-[11px] text-on-surface-variant">{totalStudents} active learners</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">trending_up</span>
          </div>
        </div>
      </div>

      {/* 3. MAIN WORKSPACE GRID: Needs Attention & Classes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Needs Your Attention & Pending Submissions Queue */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Section: Needs Your Attention */}
          <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <h2 className="font-headline font-bold text-base text-on-surface">Needs Your Attention</h2>
              </div>
              <span className="text-xs font-mono font-bold text-on-surface-variant">
                {pendingSubmissions.length + interruptedAttempts.length} actionable items
              </span>
            </div>

            {/* Submissions Waiting Review List */}
            <div className="space-y-3">
              {interruptedAttempts.map((attempt) => (
                <div
                  key={attempt.id}
                  className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <img src={attempt.studentAvatar} alt={attempt.studentName} className="w-8 h-8 rounded-full object-cover" />
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-on-surface">{attempt.studentName}</span>
                        <span className="px-2 py-0.5 rounded bg-rose-500 text-white font-mono text-[10px] font-bold uppercase">
                          Interrupted Attempt
                        </span>
                      </div>
                      <span className="text-on-surface-variant text-[11px]">
                        Live exam disconnect · {attempt.integrityEvents[0]?.event || 'Connection lost'}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setInstitutionTab('assessments')}
                    className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
                  >
                    Resolve in Live Exam
                  </button>
                </div>
              ))}

              {pendingSubmissions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between gap-3 text-xs hover:border-outline-variant transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <img src={sub.studentAvatar} alt={sub.studentName} className="w-9 h-9 rounded-full object-cover ring-1 ring-purple-600/30" />
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-on-surface text-sm">{sub.studentName}</span>
                        <span className="text-[10px] font-mono text-on-surface-variant">{sub.className}</span>
                      </div>
                      <span className="text-on-surface-variant font-medium text-xs">
                        {sub.assignmentTitle} · Submitted {sub.submittedAt}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setInstitutionTab('assignments')}
                    className="px-4 py-1.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer shrink-0"
                  >
                    Grade Rubric
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Students Needing Support */}
          <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <h2 className="font-headline font-bold text-base text-on-surface">Students Needing Support</h2>
              </div>
              <button
                onClick={() => setInstitutionTab('students')}
                className="text-xs font-semibold text-primary hover:underline"
              >
                View all in Directory
              </button>
            </div>

            <div className="space-y-3">
              {studentsNeedingSupport.map((stu) => (
                <div
                  key={stu.id}
                  className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <img src={stu.avatar} alt={stu.name} className="w-9 h-9 rounded-full object-cover" />
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-on-surface text-sm">{stu.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-mono font-bold uppercase">
                          {stu.status === 'needs-attention' ? 'Needs Attention' : 'Skill Deficit'}
                        </span>
                      </div>
                      <span className="text-on-surface-variant text-xs mt-0.5">
                        {stu.supportReason || stu.priorityGaps[0]}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setInstitutionTab('learning-materials')}
                    className="px-3.5 py-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    Recommend Material
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Class Progress & Upcoming Schedule */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Class Progress Comparison */}
          <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                <h2 className="font-headline font-bold text-base text-on-surface">Class Cohort Progress</h2>
              </div>
              <button
                onClick={() => setInstitutionTab('classes')}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Manage Classes
              </button>
            </div>

            <div className="space-y-4">
              {scopedClasses.map((cls) => (
                <div key={cls.id} className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-xs font-bold text-primary block">{cls.code}</span>
                      <h4 className="font-bold text-sm text-on-surface">{cls.name}</h4>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {cls.completionPct}% Completed
                    </span>
                  </div>

                  {/* Horizontal Progress Bar */}
                  <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-purple-600 rounded-full transition-all duration-500"
                      style={{ width: `${cls.completionPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant font-mono">
                    <span>{cls.studentCount} Students Enrolled</span>
                    <span>Avg Fit: {cls.averageFitPct}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Assessments & Deadlines */}
          <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <h2 className="font-headline font-bold text-base text-on-surface">Upcoming Deadlines & Tests</h2>
              </div>
              <span className="text-xs font-mono text-on-surface-variant">Next 7 Days</span>
            </div>

            <div className="space-y-3 text-xs">
              {assignments.slice(0, 2).map((asg) => (
                <div key={asg.id} className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">assignment</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-on-surface truncate">{asg.title}</span>
                    <span className="text-[11px] text-on-surface-variant">Due {asg.dueDate} · {asg.className}</span>
                  </div>
                </div>
              ))}

              {assessments.slice(0, 1).map((asm) => (
                <div key={asm.id} className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">lock_clock</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-on-surface truncate">{asm.title}</span>
                    <span className="text-[11px] text-purple-700 dark:text-purple-300">
                      {asm.scheduledDate} · Safe Exam Browser Required
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section: Published Faculty Weekly Briefings */}
          <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                <h2 className="font-headline font-bold text-base text-on-surface">Faculty Weekly Briefings</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsBriefingModalOpen(true)}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]">add</span>
                <span>New Briefing</span>
              </button>
            </div>

            <div className="space-y-3">
              {briefingsList.slice(0, 3).map((b: any) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2 hover:border-purple-500/30 transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold uppercase">
                        {b.dimension || 'SYS'}
                      </span>
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        {b.class_name || 'Institution-wide'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteBriefing(b.id)}
                      className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors"
                      title="Delete briefing"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>

                  <div>
                    <strong className="block text-xs font-bold text-on-surface truncate">
                      {b.title}
                    </strong>
                    <p className="text-[11px] text-on-surface-variant line-clamp-2 mt-0.5">
                      {b.body}
                    </p>
                  </div>
                </div>
              ))}

              {!briefingsList.length && (
                <div className="p-6 rounded-2xl bg-surface-container-low text-center space-y-2">
                  <span className="material-symbols-outlined text-2xl text-on-surface-variant/40">campaign</span>
                  <p className="text-xs text-on-surface-variant">
                    No faculty weekly briefings published yet. Share industry updates and study takeaways with your students.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsBriefingModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[15px]">add</span>
                    <span>Publish Briefing</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* PUBLISH WEEKLY BRIEFING MODAL */}
      <ModalPortal isOpen={isBriefingModalOpen} onClose={() => setIsBriefingModalOpen(false)}>
        <div className="w-full max-w-xl rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 sm:p-8 shadow-2xl flex flex-col gap-5 text-on-surface animate-scaleUp">
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-md">
                <span className="material-symbols-outlined text-[20px]">campaign</span>
              </div>
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface">Publish Weekly Briefing</h3>
                <p className="text-xs text-on-surface-variant">
                  Author an industry insight or class bulletin for your learners
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsBriefingModalOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {briefingError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
              {briefingError}
            </div>
          )}

          <form onSubmit={handleCreateBriefing} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-on-surface block">
                Target Cohort / Scope
              </label>
              <select
                value={briefingClassId}
                onChange={(e) => setBriefingClassId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors"
              >
                <option value="">Entire Institution (All Cohorts)</option>
                {scopedClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-on-surface block">
                Briefing Title / Headline *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={180}
                value={briefingTitle}
                onChange={(e) => setBriefingTitle(e.target.value)}
                placeholder="e.g. KV Cache Optimization & FlashAttention-3 in Production"
                className="w-full h-10 px-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-on-surface block">
                Target Capability Dimension
              </label>
              <select
                value={briefingDimension}
                onChange={(e) => setBriefingDimension(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors"
              >
                <option value="sys">Systems & Engineering Craft (SYS)</option>
                <option value="aif">AI & Foundation Model Literacy (AIF)</option>
                <option value="dat">Data Systems & Production Pipelines (DAT)</option>
                <option value="fra">Problem Framing & Product Architecture (FRA)</option>
                <option value="com">Communication, Artifacts & Synthesis (COM)</option>
                <option value="del">Operational Delivery & Verification (DEL)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-on-surface block">
                Briefing Body, Insights & Student Guidance *
              </label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={briefingBody}
                onChange={(e) => setBriefingBody(e.target.value)}
                placeholder="Detail the technical shift, why it matters for student portfolios, and what practice exercises they should tackle this week..."
                className="w-full p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors resize-none font-sans"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-on-surface block">
                External Link or Resource URL (Optional)
              </label>
              <input
                type="url"
                value={briefingUrl}
                onChange={(e) => setBriefingUrl(e.target.value)}
                placeholder="https://arxiv.org/abs/... or https://youtube.com/watch?v=..."
                className="w-full h-10 px-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-mono"
              />
            </div>

            <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsBriefingModalOpen(false)}
                className="px-4 py-2 rounded-full bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={briefingBusy}
                className="px-5 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {briefingBusy ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">send</span>
                    <span>Publish Briefing</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>
    </div>
  );
};
