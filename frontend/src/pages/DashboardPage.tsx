import { useLearner } from '../context/LearnerContext';
import React, { useState } from 'react';
import { useNavigation } from '../context/NavigationContext';
import { useCapability } from '../context/CapabilityContext';
import { useStaff, AssignmentItem } from '../context/StaffContext';
import { usePortalPresentation, PREDEFINED_AVATARS } from '../context/PortalPresentation';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { SchedulePage } from './SchedulePage';
import { ModalPortal } from '../components/ui/ModalPortal';
import { StudentAssignmentModal } from '../components/ui/StudentAssignmentModal';
import { QuickPracticeToolsModal } from '../components/tools/QuickPracticeToolsModal';
import { formatNum } from '../lib/format';

export const DashboardPage: React.FC = () => {
  const { USER_PROFILE, COURSES_DATA, SCHEDULE_EVENTS } = usePortalPresentation();
  const { setActiveTab, setSelectedCourseId, userAvatar } = useNavigation();
  const { fitPct, target } = useCapability();
  const { assignments, submissions, recommendations } = useStaff();
  const [activeToolModal, setActiveToolModal] = useState<string | null>(null);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [selectedAssignmentForSubmission, setSelectedAssignmentForSubmission] = useState<AssignmentItem | null>(null);

  useEscapeKey(() => {
    if (activeToolModal) setActiveToolModal(null);
    if (isCalendarModalOpen) setIsCalendarModalOpen(false);
    if (selectedAssignmentForSubmission) setSelectedAssignmentForSubmission(null);
  }, Boolean(activeToolModal || isCalendarModalOpen || selectedAssignmentForSubmission));

  const {data} = useLearner();
  const activeCourse = COURSES_DATA.find(c=>c.progress<100) || COURSES_DATA[0] || {code:'',category:'Practice',title:'Add evidence to begin your learning',description:'Your next exercise will appear here.',rating:0,progress:0,instructor:'CELTM',remainingTime:''};
  const completed = new Set((data?.attempts??[]).filter(a=>a.status!=='in_progress').map(a=>a.assessment_id)).size;
  const practiceDone = new Set((data?.practiceSubmissions??[]).filter(a=>a.status==='reviewed').map(a=>a.exercise_id)).size;
  const roadmapDone = new Set([
    ...(data?.roadmapProgress??[]).filter(p=>p.status==='done').map(p=>p.exercise_id),
    ...(data?.practiceSubmissions??[]).filter(a=>a.status==='reviewed').map(a=>a.exercise_id),
  ]).size;
  const total = (data?.practice.length??0)*2 + (data?.assessments.length??0);
  const openAssessments = (data?.assessments ?? []).filter(
    (a) => !(data?.attempts ?? []).some((att) => att.assessment_id === a.id && att.status !== 'in_progress')
  );
  const progress = total ? Math.round((roadmapDone+practiceDone+completed)/total*100):0;
  const activity = [...(data?.evidence??[]).map(e=>e.created_at),...(data?.attempts??[]).map(a=>a.submitted_at).filter((v):v is string=>!!v),...(data?.practiceSubmissions??[]).map(p=>p.created_at)];
  const dayKey=(date:Date)=>date.toLocaleDateString('en-CA');
  const activityDays=new Set(activity.map(d=>dayKey(new Date(d))));
  const today=new Date(); const monday=new Date(today);monday.setDate(today.getDate()-(today.getDay()+6)%7);monday.setHours(0,0,0,0);
  const week=Array.from({length:7},(_,i)=>{const date=new Date(monday);date.setDate(date.getDate()+i);return {date,day:date.toLocaleDateString(undefined,{weekday:'short'}),h:activity.filter(d=>dayKey(new Date(d))===dayKey(date)).length,max:Math.max(1,activity.length)};});
  let streak=0;const cursor=new Date(today);if(!activityDays.has(dayKey(cursor)))cursor.setDate(cursor.getDate()-1);while(activityDays.has(dayKey(cursor))){streak++;cursor.setDate(cursor.getDate()-1);}
  const miniDays=week.slice(0,6).map(w=>({d:w.day,num:String(w.date.getDate()),active:dayKey(w.date)===dayKey(today),hasEvent:SCHEDULE_EVENTS.some(e=>dayKey(new Date(e.date))===dayKey(w.date))}));


  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1680px] text-on-surface">
      {/* 1. BIG CALENDAR POP-UP MODAL */}
      <ModalPortal isOpen={isCalendarModalOpen} onClose={() => setIsCalendarModalOpen(false)}>
        <div className="w-full max-w-6xl max-h-[92vh] overflow-hidden bg-surface-container-lowest dark:bg-[#101014] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl relative flex flex-col">
          <div className="flex-1 overflow-y-auto p-5 sm:p-8 pr-4 sm:pr-7">
            <SchedulePage onClose={() => setIsCalendarModalOpen(false)} />
          </div>
        </div>
      </ModalPortal>

      {/* STUDENT ASSIGNMENT SUBMISSION MODAL */}
      <StudentAssignmentModal
        assignment={selectedAssignmentForSubmission}
        isOpen={Boolean(selectedAssignmentForSubmission)}
        onClose={() => setSelectedAssignmentForSubmission(null)}
      />

      {/* 2. QUICK PRACTICE TOOLS MODAL */}
      <QuickPracticeToolsModal
        tool={activeToolModal}
        isOpen={Boolean(activeToolModal)}
        onClose={() => setActiveToolModal(null)}
      />

      {/* DASHBOARD 2-COLUMN LAYOUT */}
      <div className="w-full max-w-[1680px] flex flex-col xl:flex-row gap-6 lg:gap-8">
        {/* LEFT / PRIMARY COLUMN (~70%) */}
        <div className="flex-1 flex flex-col gap-6 lg:gap-8 min-w-0">
          {/* ZONE 1: HERO LEARNING SECTION (As requested: Original rich design with clay avatar) */}
          <section className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary/15 via-tertiary/10 to-secondary/15 dark:from-[#211a38] dark:via-[#161226] dark:to-[#0e0c18] p-6 sm:p-8 lg:p-10 shadow-xl dark:shadow-[8px_8px_32px_#000000,-2px_-2px_12px_rgba(255,255,255,0.03),inset_1px_1px_2px_rgba(255,255,255,0.08)] backdrop-blur-2xl border border-outline-variant/20 dark:border-white/10">
            {/* Ambient decorative blooms */}
            <div className="absolute -top-24 -left-20 w-80 h-80 rounded-full bg-primary-container/20 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 right-1/4 w-72 h-72 rounded-full bg-secondary/15 blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-6 sm:gap-8">
              {/* Text and Actions */}
              <div className="flex flex-col gap-3 max-w-xl text-center lg:text-left items-center lg:items-start">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface-container-high/60 dark:bg-white/5 backdrop-blur-md w-fit border border-outline-variant/30 dark:border-white/10">
                  <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                  <span className="text-[11px] font-bold text-secondary tracking-wide uppercase">
                    Active Curriculum
                  </span>
                </div>

                <div className="flex flex-col gap-1 mt-1">
                  <div className="flex items-center justify-center lg:justify-start gap-2">
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl text-on-surface tracking-tight font-bold font-headline">
                      Welcome, {USER_PROFILE.name.split(' ')[0]}
                    </h1>
                    <span className="text-3xl animate-bounce">👋</span>
                  </div>
                  <h2 className="text-base sm:text-lg text-primary dark:text-[#adc6ff] font-medium tracking-normal">
                    Your next step towards your career goal.
                  </h2>
                </div>

                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  {data?.aiGuidance?.status === "ready" ? `AI guidance: ${data.aiGuidance.content.summary}` : <>Continue your learning towards your <strong className="text-primary font-semibold">{target.n}</strong> target ({fitPct}% pilot fit).{data?.aiGuidance?.status === "pending" ? " Personalizing your next steps..." : data?.aiGuidance?.status === "failed" ? " AI guidance is temporarily unavailable." : ""}</>}
                </p>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 mt-2 pt-1">
                  <button
                    onClick={() => setActiveTab('practice')}
                    className="group flex items-center gap-2 px-6 py-3 rounded-full bg-[#8b5cf6] hover:bg-[#7c3aed] text-white font-bold text-xs sm:text-sm shadow-[0_0_24px_rgba(139,92,246,0.45)] hover:shadow-[0_0_32px_rgba(139,92,246,0.7)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    type="button"
                  >
                    <span>Continue Learning</span>
                    <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                      arrow_forward
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('roadmap')}
                    className="flex items-center gap-2 px-5 py-3 rounded-full bg-surface-container/70 text-on-surface text-xs sm:text-sm font-semibold hover:bg-surface-container-high border border-outline-variant/30 transition-all cursor-pointer"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                      alt_route
                    </span>
                    <span>View Roadmap</span>
                  </button>
                </div>
              </div>

              {/* Hero Illustration Scene: Living Animated 3D Avatar */}
              <div className="relative w-full lg:w-80 h-72 flex items-center justify-center shrink-0">
                {/* Ambient Soft Glow Behind Avatar */}
                <div className="absolute w-56 h-56 sm:w-60 sm:h-60 rounded-full bg-purple-500/25 dark:bg-purple-600/30 blur-2xl pointer-events-none" />

                {/* Central Animated Avatar Bubble with Breathing & Halo Pulse */}
                <div className="relative w-52 h-52 sm:w-56 sm:h-56 rounded-full p-1.5 avatar-animated avatar-aura-glow bg-gradient-to-tr from-purple-500 via-indigo-500 to-pink-500 shadow-2xl transition-all">
                  {/* Subtle Rotating Accent Ring */}
                  <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-purple-500/40 via-transparent to-indigo-500/40 avatar-spin-ring pointer-events-none" />
                  
                  <div className="relative w-full h-full rounded-full overflow-hidden bg-surface-container-lowest border border-white/20 dark:border-white/10 group cursor-pointer">
                    <img
                      alt="Student avatar"
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                      src={userAvatar}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ZONE 2: LEARNING OVERVIEW BENTO (4 METRIC TILES) */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {/* Courses in progress */}
            <div
              onClick={() => setActiveTab('roadmap')}
              className="flex flex-col justify-between p-5 rounded-3xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 transition-all group shadow-xs hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-on-surface-variant tracking-wider uppercase font-bold font-mono">
                  Curriculum
                </span>
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[18px]">auto_stories</span>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-headline text-on-surface tracking-tight">
                    {COURSES_DATA.length}
                  </span>
                  <span className="text-xs text-on-surface-variant font-medium">available</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container-highest mt-1 overflow-hidden">
                  <div className="h-full bg-primary rounded-full " style={{width:`${progress}%`}} />
                </div>
              </div>
            </div>

            {/* Practice sessions */}
            <div
              onClick={() => setActiveTab('practice')}
              className="flex flex-col justify-between p-5 rounded-3xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 transition-all group shadow-xs hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-on-surface-variant tracking-wider uppercase font-bold font-mono">
                  Practice
                </span>
                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center text-secondary group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[18px]">terminal</span>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-headline text-on-surface tracking-tight">
                    {data?.practice.length ?? 0}
                  </span>
                  <span className="text-xs text-on-surface-variant font-medium">problems</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container-highest mt-1 overflow-hidden">
                  <div className="h-full bg-secondary rounded-full " style={{width:`${(data?.practice.length?practiceDone/data.practice.length:0)*100}%`}} />
                </div>
              </div>
            </div>

            {/* Assessments verified */}
            <div
              onClick={() => setActiveTab('assessment')}
              className="flex flex-col justify-between p-5 rounded-3xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 transition-all group shadow-xs hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-on-surface-variant tracking-wider uppercase font-bold font-mono">
                  Assessments
                </span>
                <div className="w-8 h-8 rounded-full bg-tertiary/10 flex items-center justify-center text-tertiary group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[18px]">quiz</span>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-headline text-on-surface tracking-tight">
                    {completed}
                  </span>
                  <span className="text-xs text-on-surface-variant font-medium">completed</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container-highest mt-1 overflow-hidden">
                  <div className="h-full bg-tertiary rounded-full " style={{width:`${(data?.assessments.length?completed/data.assessments.length:0)*100}%`}} />
                </div>
              </div>
            </div>

            {/* Certificates / Passport */}
            <div
              onClick={() => setActiveTab('skills-passport')}
              className="flex flex-col justify-between p-5 rounded-3xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 transition-all group shadow-xs hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-on-surface-variant tracking-wider uppercase font-bold font-mono">
                  Passport
                </span>
                <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[18px]">badge</span>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-headline text-on-surface tracking-tight">
                    {data?.evidence.length ?? 0}
                  </span>
                  <span className="text-xs text-on-surface-variant font-medium">evidence items</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container-highest mt-1 overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full w-full" />
                </div>
              </div>
            </div>
          </section>

          {/* ZONE 3: MAIN CONTENT BENTO ("CONTINUE LEARNING") */}
          <section className="rounded-[2.5rem] bg-surface-container-low p-6 sm:p-7 flex flex-col gap-5 shadow-sm border border-outline-variant/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface">
                  Continue Learning
                </h3>
                <span className="text-xs text-on-surface-variant">
                  Pick up right where you left off in your primary track
                </span>
              </div>
              <button
                onClick={() => setActiveTab('practice')}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 self-start sm:self-auto cursor-pointer"
              >
                <span>View Practice</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Course Card Visual & Details (7 cols) */}
              <div
                onClick={() => setActiveTab('practice')}
                className="lg:col-span-7 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] p-5 sm:p-6 border border-outline-variant/30 flex flex-col justify-between gap-4 group hover:border-primary/40 transition-all cursor-pointer shadow-xs"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-mono font-bold uppercase tracking-wider">
                      {activeCourse.code} · {activeCourse.category}
                    </span>
                    <div className="flex items-center gap-1 text-xs text-amber-500 font-semibold font-mono">
                      <span className="material-symbols-outlined text-[16px] text-amber-500">star</span>
                      <span>{activeCourse.rating}</span>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-headline font-bold text-base sm:text-lg text-on-surface group-hover:text-primary transition-colors leading-snug">
                      {activeCourse.title}
                    </h4>
                    <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                      {activeCourse.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant/15">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-on-surface-variant">Overall Progress</span>
                    <span className="font-mono font-bold text-primary">{activeCourse.progress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-500"
                      style={{ width: `${activeCourse.progress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant mt-0.5">
                    <span>{activeCourse.instructor}</span>
                    <span>{activeCourse.remainingTime}</span>
                  </div>
                </div>
              </div>

              {/* Lesson Progression Checklist (5 cols) */}
              <div className="lg:col-span-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] p-5 border border-outline-variant/30 flex flex-col justify-between gap-3 shadow-xs">
                <div>
                  <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant block mb-2">
                    Your learning steps
                  </span>
                  <div className="flex flex-col gap-2">
                    <div className="p-2.5 rounded-2xl bg-surface-container-low flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-emerald-500 text-[18px]">check_circle</span>
                        <span className="text-on-surface-variant line-through">1. Add your evidence</span>
                      </div>
                      <span className="text-[10px] font-mono text-on-surface-variant">Saved evidence</span>
                    </div>

                    <div className="p-2.5 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-between text-xs font-semibold text-primary">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                        <span>2. Complete an assessment</span>
                      </div>
                      <span className="text-[10px] font-mono">Server timed</span>
                    </div>

                    <div className="p-2.5 rounded-2xl bg-surface-container-low flex items-center justify-between text-xs text-on-surface-variant opacity-75">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px]">radio_button_unchecked</span>
                        <span>3. Practice your gaps</span>
                      </div>
                      <span className="text-[10px] font-mono">Teacher reviewed</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('practice')}
                  className="w-full py-2.5 rounded-full bg-primary-container text-on-primary-container hover:bg-primary hover:text-white text-xs font-bold transition-all text-center cursor-pointer"
                >
                  Continue Practice
                </button>
              </div>
            </div>
          </section>

          {/* ZONE 3.4: ACTIVE INSTITUTION ASSESSMENTS & EXAMINATIONS */}
          <section className="rounded-[2.5rem] bg-surface-container-low p-6 sm:p-7 flex flex-col gap-5 shadow-sm border border-outline-variant/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-mono text-xs uppercase font-bold text-emerald-600 dark:text-emerald-400 tracking-wider">
                    Institutional Checkpoints & Examinations
                  </span>
                </div>
                <h3 className="font-headline font-bold text-xl text-on-surface">
                  Assigned Assessments
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Published by faculty • Proctored checkpoint examinations and verbal defenses.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('assessment')}
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 self-start sm:self-auto cursor-pointer"
              >
                <span>View All ({openAssessments.length})</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            </div>

            {openAssessments.length === 0 ? (
              <div className="p-6 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-center flex flex-col items-center justify-center gap-2">
                <span className="material-symbols-outlined text-emerald-500 text-[28px]">verified</span>
                <span className="font-headline font-bold text-sm text-on-surface">No Pending Assessments</span>
                <p className="text-xs text-on-surface-variant max-w-sm">
                  You are up to date on all institutional checkpoints. When a teacher schedules a new assessment, it will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {openAssessments.slice(0, 4).map((asmt) => {
                  const isAbl = asmt.title.startsWith('[Oral Defense]') || asmt.title.startsWith('[CELTM Write]');
                  const activeAttempt = (data?.attempts ?? []).find(att => att.assessment_id === asmt.id && att.status === 'in_progress');
                  return (
                    <div
                      key={asmt.id}
                      className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 hover:border-emerald-500/40 transition-all flex flex-col justify-between gap-4 shadow-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            {isAbl ? 'Oral / Written Defense' : 'Objective CBT'}
                          </span>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant">
                            {asmt.mode === 'seb' ? 'SEB Lockdown' : 'Standard Web'}
                          </span>
                        </div>
                        <h4 className="font-headline font-bold text-base text-on-surface line-clamp-1">
                          {asmt.title}
                        </h4>
                        <p className="text-xs text-on-surface-variant mt-1 line-clamp-2 leading-relaxed">
                          {asmt.description || 'Institutional examination checkpoint.'}
                        </p>
                        <div className="flex items-center gap-3 mt-3 text-xs font-mono text-on-surface-variant">
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">schedule</span>
                            {asmt.duration_minutes} mins
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">quiz</span>
                            {asmt.question_count} Questions
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between">
                        <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          {activeAttempt ? '● In Progress' : '● Open for Testing'}
                        </span>
                        <button
                          onClick={() => setActiveTab('assessment')}
                          className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]">
                            {activeAttempt ? 'play_arrow' : 'login'}
                          </span>
                          <span>{activeAttempt ? 'Resume Checkpoint' : 'Launch Assessment'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* ZONE 3.5: ACTIVE ASSIGNMENTS & FACULTY RECOMMENDATIONS FLOW */}
          <section className="rounded-[2.5rem] bg-surface-container-low p-6 sm:p-7 flex flex-col gap-5 shadow-sm border border-outline-variant/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600 animate-pulse" />
                  <span className="font-mono text-xs uppercase font-bold text-primary tracking-wider">
                    Course Milestones & Rubric Grading
                  </span>
                </div>
                <h3 className="font-headline font-bold text-xl text-on-surface">
                  Active Assignments & Lab Solutions
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Published by faculty • Submit work directly for criterion rubric evaluations and verified skills signals.
                </p>
              </div>
              <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-surface-container text-on-surface-variant self-start sm:self-auto">
                {assignments.filter(a => a.status !== 'draft').length} Course Milestones
              </span>
            </div>

            {/* Approved Faculty Recommendation Alert Banner (if present) */}
            {recommendations.some(r => r.studentId === USER_PROFILE.id && r.status === 'approved') && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-500/15 via-indigo-500/15 to-purple-500/10 border border-purple-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <span className="material-symbols-outlined text-[20px]">auto_stories</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-purple-900 dark:text-purple-200">
                        Targeted Material Approved by Dr. Evelyn Reed
                      </span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-purple-600 text-white font-mono font-bold uppercase">
                        Remediation
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {recommendations.find(r => r.studentId === USER_PROFILE.id && r.status === 'approved')?.materialTitle}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('practice')}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md transition-all shrink-0 cursor-pointer"
                >
                  Start Practice Module
                </button>
              </div>
            )}

            {/* Assignment Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignments.filter(a => a.status !== 'draft').map((asg) => {
                const sub = submissions.find(s => s.assignmentId === asg.id && s.studentId === USER_PROFILE.id);
                const isGraded = sub?.gradingStatus === 'graded';
                const isRevision = sub?.gradingStatus === 'returned-for-revision';
                const isSubmitted = sub && sub.gradingStatus === 'pending';

                return (
                  <div
                    key={asg.id}
                    className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-xs hover:border-purple-500/40 transition-all flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                          {asg.className}
                        </span>
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                          isGraded
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : isRevision
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                            : isSubmitted
                            ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                            : 'bg-surface-container text-on-surface-variant border-outline-variant/30'
                        }`}>
                          {isGraded ? `Score: ${sub.totalScore}/${asg.maxScore}` : isRevision ? 'Needs Revision' : isSubmitted ? 'Under Review' : `Due ${asg.dueDate}`}
                        </span>
                      </div>

                      <h4 className="font-headline font-bold text-sm text-on-surface dark:text-white line-clamp-1">
                        {asg.title}
                      </h4>
                      <p className="text-xs text-on-surface-variant mt-1 line-clamp-2 leading-relaxed">
                        {asg.instructions}
                      </p>

                      {/* Skills Tags */}
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {asg.relevantSkills.slice(0, 2).map((sk, idx) => (
                          <span key={idx} className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 font-semibold font-mono">
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-on-surface-variant font-mono">
                        {isGraded ? '✓ Evaluation published' : isSubmitted ? '1 version submitted' : `${asg.maxScore} Rubric Pts`}
                      </span>
                      <button
                        onClick={() => setSelectedAssignmentForSubmission(asg)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          isGraded || isSubmitted
                            ? 'bg-surface-container hover:bg-surface-container-high text-on-surface'
                            : 'bg-purple-600 hover:bg-purple-700 text-white shadow-md'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {isGraded ? 'visibility' : isSubmitted ? 'edit_document' : 'send'}
                        </span>
                        <span>{isGraded ? 'Review Feedback' : isSubmitted ? 'View Submission' : 'Submit Work'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ZONE 4: LOWER DASHBOARD BENTO (Learning Activity & Subject Mastery) */}
          <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Learning Activity (7 cols) */}
            <div className="md:col-span-7 rounded-[2rem] bg-surface-container-low p-6 border border-outline-variant/20 flex flex-col justify-between gap-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-headline font-bold text-base text-on-surface">Learning Activity</h4>
                  <span className="text-xs text-on-surface-variant">Evidence and submissions this week</span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-bold font-headline text-on-surface">{week.reduce((n,d)=>n+d.h,0)} actions</span>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 font-mono">This week</span>
                </div>
              </div>

              {/* 7-day visual bar chart */}
              <div className="flex items-end justify-between gap-2 h-28 pt-4 border-b border-outline-variant/15 pb-2">
                {week.map((col) => {
                  const pct = Math.round((col.h / col.max) * 100);
                  const isPeak = col.h === 5.0;
                  return (
                    <div key={col.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                      <span className="text-[10px] font-mono text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity">
                        {col.h}
                      </span>
                      <div className="w-full max-w-[28px] bg-surface-container-high rounded-t-lg h-full flex items-end overflow-hidden">
                        <div
                          className={`w-full rounded-t-lg transition-all duration-500 ${
                            isPeak
                              ? 'bg-gradient-to-t from-primary to-purple-400'
                              : 'bg-primary/50 group-hover:bg-primary'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-on-surface-variant font-medium">
                        {col.day}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>Recorded portal activity</span>
                <span className="font-semibold text-primary">● Saved to your account</span>
              </div>
            </div>

            {/* Subject Mastery (5 cols) */}
            <div className="md:col-span-5 rounded-[2rem] bg-surface-container-low p-6 border border-outline-variant/20 flex flex-col justify-between gap-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-headline font-bold text-base text-on-surface">Subject Mastery</h4>
                  <span className="text-xs text-on-surface-variant">Core engineering disciplines</span>
                </div>
                <span className="text-xs font-mono text-primary font-bold">Pilot reading</span>
              </div>

              <div className="flex flex-col gap-3">
                {(data?.dimensions??[]).map(d=>({name:d.name,score:d.score??d.provisional,color:'bg-primary',assessed:d.score!==null})).map((sub) => (
                  <div key={sub.name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-on-surface font-medium">{sub.name}</span>
                      <span className="font-mono font-bold text-on-surface-variant">{formatNum(sub.score)}% {sub.assessed ? "" : "provisional"}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                      <div
                        className={`h-full rounded-full ${sub.color}`}
                        style={{ width: `${sub.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT / SECONDARY COLUMN (~30% / xl:w-96) */}
        <div className="w-full xl:w-96 flex flex-col gap-6 shrink-0">
          {/* CARD 1: LEARNING PROGRESS (DONUT CHART) */}
          <div className="rounded-[2.5rem] bg-surface-container-low p-6 flex flex-col gap-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between">
              <span className="font-headline font-semibold text-base text-on-surface">
                Learning Progress
              </span>
              <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant">
                This term
              </span>
            </div>

            <div className="flex items-center justify-center my-2">
              {/* Donut Graphic */}
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    fill="none"
                    r="50"
                    stroke="currentColor"
                    className="text-surface-container-high"
                    strokeWidth="11"
                  />
                  {/* Segment 1: Courses (Violet) */}
                  <circle
                    cx="60"
                    cy="60"
                    fill="none"
                    r="50"
                    stroke="#7c3aed"
                    strokeDasharray="314"
                    strokeDashoffset={314*(1-progress/100)}
                    strokeLinecap="round"
                    strokeWidth="11"
                  />
                  {/* Segment 2: Practice (Cyan) */}
                  <circle
                    cx="60"
                    cy="60"
                    fill="none"
                    r="50"
                    stroke="#4cd7f6"
                    strokeDasharray="314"
                    strokeDashoffset={314*(1-(total?practiceDone/total:0))}
                    strokeLinecap="round"
                    strokeWidth="11"
                  />
                  {/* Segment 3: Assessments (Rose) */}
                  <circle
                    cx="60"
                    cy="60"
                    fill="none"
                    r="50"
                    stroke="#ffb2b9"
                    strokeDasharray="314"
                    strokeDashoffset={314*(1-(total?completed/total:0))}
                    strokeLinecap="round"
                    strokeWidth="11"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="font-headline font-bold text-2xl text-on-surface tracking-tight">
                    {progress}%
                  </span>
                  <span className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider font-mono">
                    Overall
                  </span>
                </div>
              </div>
            </div>

            {/* Metric Breakdown List */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between p-2 rounded-xl bg-surface-container/60 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                  <span className="text-on-surface">Curriculum Units</span>
                </div>
                <span className="font-mono font-bold text-on-surface">{roadmapDone} / {COURSES_DATA.length}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-surface-container/60 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-secondary" />
                  <span className="text-on-surface">Practice Sets</span>
                </div>
                <span className="font-mono font-bold text-on-surface">{practiceDone} / {data?.practice.length??0}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-surface-container/60 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="text-on-surface">Assessments</span>
                </div>
                <span className="font-mono font-bold text-on-surface">{completed} / {data?.assessments.length??0}</span>
              </div>
            </div>
          </div>

          {/* CARD 2: STUDY STREAK TRACKER */}
          <div className="rounded-[2.5rem] bg-surface-container-low p-6 flex flex-col gap-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[26px] text-amber-500">
                  local_fire_department
                </span>
                <div className="flex flex-col">
                  <span className="font-headline font-bold text-base text-on-surface">
                    {streak} days
                  </span>
                  <span className="text-[11px] text-on-surface-variant leading-none">
                    Unbroken Study Streak
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono text-[10px] font-bold">
                Your activity
              </span>
            </div>

            {/* Weekly Activity Circles */}
            <div className="flex items-center justify-between pt-1">
              {week.slice(0,6).map((w, idx) => (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <div className="w-8 h-8 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold">
                    <span className="material-symbols-outlined text-[16px]">{w.h ? "check" : "remove"}</span>
                  </div>
                  <span className="text-[11px] font-mono text-on-surface font-semibold">
                    {w.day.slice(0,1)}
                  </span>
                </div>
              ))}
              {/* Sun (Today / Open) */}
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-primary animate-pulse border border-primary/30">
                  <span className="material-symbols-outlined text-[16px]">schedule</span>
                </div>
                <span className="text-[11px] font-mono text-primary font-bold">S</span>
              </div>
            </div>
          </div>

          {/* CARD 3: SMALL CALENDAR WIDGET (Pops up into the Big Calendar as requested!) */}
          <div
            onClick={() => setIsCalendarModalOpen(true)}
            className="rounded-[2.5rem] bg-surface-container-low hover:bg-surface-container/90 transition-all p-6 flex flex-col gap-4 shadow-sm border border-outline-variant/20 cursor-pointer group hover:border-primary/40 relative overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-purple-500/10 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[20px]">calendar_month</span>
                </span>
                <div>
                  <h4 className="font-headline font-bold text-sm text-on-surface">Your Calendar</h4>
                  <span className="text-[11px] text-on-surface-variant font-mono">{monday.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span>
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsCalendarModalOpen(true);
                }}
                className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-primary hover:text-white flex items-center justify-center text-on-surface-variant transition-colors"
                title="Expand full calendar timetable"
              >
                <span className="material-symbols-outlined text-[18px]">open_in_full</span>
              </button>
            </div>

            {/* Mini 6-Day Timetable Strip */}
            <div className="grid grid-cols-6 gap-1 bg-surface-container-lowest dark:bg-[#121215] p-2 rounded-2xl border border-outline-variant/20 text-center">
              {miniDays.map((item) => (
                <div
                  key={item.d}
                  className={`py-1.5 px-1 rounded-xl flex flex-col items-center gap-0.5 transition-colors ${
                    item.active
                      ? 'bg-primary text-white font-bold shadow-xs'
                      : 'text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  <span className="text-[9px] font-mono uppercase">{item.d}</span>
                  <span className="text-xs font-bold">{item.num}</span>
                  {item.hasEvent && !item.active && (
                    <span className="w-1 h-1 rounded-full bg-primary" />
                  )}
                </div>
              ))}
            </div>

            {/* Upcoming Sessions Preview */}
            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant font-bold">
                Upcoming Deadlines:
              </span>
              {SCHEDULE_EVENTS.filter(e=>Date.parse(e.date)>=Date.now()).slice(0, 3).map((event) => {
                const colorBorder =
                  event.color === 'primary'
                    ? 'bg-primary'
                    : event.color === 'secondary'
                    ? 'bg-secondary'
                    : 'bg-tertiary';
                return (
                  <div
                    key={event.id}
                    className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-surface-container/60 hover:bg-surface-container transition-colors"
                  >
                    <span className="text-[11px] font-mono text-on-surface-variant pt-0.5 shrink-0">
                      {event.time}
                    </span>
                    <div className={`w-1 h-8 rounded-full ${colorBorder} shrink-0 mt-0.5`} />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold text-on-surface truncate">
                        {event.title}
                      </span>
                      <span className="text-[10px] text-primary truncate">
                        {event.type} • {event.location}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Click to Expand Action Banner */}
            <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between text-xs text-primary font-semibold group-hover:translate-x-0.5 transition-transform">
              <span>Click to view full calendar & timetable</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </div>
          </div>

          {/* CARD 4: QUICK TOOLS (2x2 GRID) */}
          <div className="rounded-[2.5rem] bg-surface-container-low p-6 flex flex-col gap-4 shadow-sm border border-outline-variant/20">
            <div className="flex items-center justify-between">
              <span className="font-headline font-semibold text-base text-on-surface">
                Quick Tools
              </span>
              <span className="text-xs text-on-surface-variant font-mono">4 tools</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {/* Smart Notes */}
              <button
                onClick={() => setActiveToolModal('Smart Notes')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-surface-container hover:bg-primary-container/20 group transition-all gap-1.5 border border-outline-variant/30 cursor-pointer text-center"
                type="button"
              >
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[19px]">description</span>
                </div>
                <div>
                  <span className="text-xs font-bold text-on-surface block">Smart Notes</span>
                  <span className="text-[10px] text-on-surface-variant block font-normal">Markdown scratchpad</span>
                </div>
              </button>

              {/* Flashcards */}
              <button
                onClick={() => setActiveToolModal('Flashcards')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-surface-container hover:bg-tertiary/20 group transition-all gap-1.5 border border-outline-variant/30 cursor-pointer text-center"
                type="button"
              >
                <div className="w-9 h-9 rounded-full bg-tertiary/10 flex items-center justify-center text-tertiary group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[19px]">style</span>
                </div>
                <div>
                  <span className="text-xs font-bold text-on-surface block">Flashcards</span>
                  <span className="text-[10px] text-on-surface-variant block font-normal">Spaced repetition</span>
                </div>
              </button>

              {/* Code Sandbox */}
              <button
                onClick={() => setActiveToolModal('Code Sandbox')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-surface-container hover:bg-purple-500/20 group transition-all gap-1.5 border border-outline-variant/30 cursor-pointer text-center"
                type="button"
              >
                <div className="w-9 h-9 rounded-full bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[19px]">code</span>
                </div>
                <div>
                  <span className="text-xs font-bold text-on-surface block">Code Sandbox</span>
                  <span className="text-[10px] text-on-surface-variant block font-normal">PyTorch 2.4 runtime</span>
                </div>
              </button>

              {/* AI Doubt Room */}
              <button
                onClick={() => setActiveToolModal('AI Doubt Room')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-surface-container hover:bg-secondary-container/20 group transition-all gap-1.5 border border-outline-variant/30 cursor-pointer text-center"
                type="button"
              >
                <div className="w-9 h-9 rounded-full bg-secondary-container/10 flex items-center justify-center text-secondary group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[19px]">chat</span>
                </div>
                <div>
                  <span className="text-xs font-bold text-on-surface block">AI Doubt Room</span>
                  <span className="text-[10px] text-on-surface-variant block font-normal">Concept resolution</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
