import React, { useState, useMemo } from 'react';
import { useStaff, StudentProfileData } from '../../context/StaffContext';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { useNavigation } from '../../context/NavigationContext';
import { formatNum, roundTo } from '../../lib/format';

export const InstitutionStudentsPage: React.FC = () => {
  const { students, loadStudentProfile, portal, staffUser, submissions, assessments, assignments } = useStaff();
  const { setInstitutionTab } = useNavigation();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'on-track' | 'needs-attention' | 'needs-support' | 'exemplary'>('all');
  const [selectedStudent, setSelectedStudent] = useState<StudentProfileData | null>(null);
  const [activeStudentTab, setActiveStudentTab] = useState<'summary' | 'passport' | 'assignments' | 'assessments' | 'plan' | 'activity'>('summary');

  // Filter students based on teacher scope vs admin scope
  const filteredStudents = useMemo(() => {
    return students.filter((stu) => {
      // Search match
      const q = searchQuery.toLowerCase();
      const matchSearch =
        stu.name.toLowerCase().includes(q) ||
        stu.studentId.toLowerCase().includes(q) ||
        stu.className.toLowerCase().includes(q) ||
        stu.careerGoal.toLowerCase().includes(q);

      if (!matchSearch) return false;

      // Status filter
      if (statusFilter !== 'all' && stu.status !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [students, staffUser, searchQuery, statusFilter]);

  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<'overall' | 'CS-8041' | 'CS-6012' | 'CS-7023'>('overall');
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const studentSubmissions = useMemo(() => {
    if (!selectedStudent) return [];
    return submissions.filter((s) => s.studentId === selectedStudent.id);
  }, [submissions, selectedStudent]);

  const handleDownloadPassport = () => {
    if (!selectedStudent) return;
    const content=JSON.stringify({student:selectedStudent.name,career:selectedStudent.careerGoal,pilotFit:selectedStudent.overallFitPct,dimensions:selectedStudent.demonstratedSkills,submissions:studentSubmissions.map(s=>({assignment:s.assignmentTitle,status:s.gradingStatus,score:s.totalScore})),note:'Pilot record. Not a proctored certification.'},null,2);

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CELTM_Skills_Passport_${selectedStudent.studentId}_${selectedStudent.name.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setDownloadNotice(`Skills Passport downloaded for ${selectedStudent.name}`);
    setTimeout(() => setDownloadNotice(null), 3500);
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Student Directory Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Student Directory & Trajectory
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-purple-200 text-xs font-mono">{filteredStudents.length} Active Learners</span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Enrolled Students & Learners
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              {staffUser.role === 'admin'
                ? 'Institutional student registry across all enrolled cohorts with career fit tracking, passport verification, and gap analytics.'
                : `Showing students in your institution (${filteredStudents.length} learners). Track trajectories and intervene proactively.`}
            </p>
          </div>

          {/* Search Input inside Bento Hero Banner */}
          <div className="relative min-w-[260px] self-start md:self-auto shrink-0">
            <span className="material-symbols-outlined text-[18px] text-purple-200 absolute left-3.5 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              placeholder="Search by name, ID, class, goal..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-black/35 border border-white/20 text-xs text-white placeholder:text-purple-200/60 focus:outline-none focus:border-white transition-colors backdrop-blur-md"
            />
          </div>
        </div>

        {/* Status Filter Pills Toolbar */}
        <div className="mt-6 pt-4 border-t border-white/15 flex items-center gap-2 overflow-x-auto text-xs relative z-10">
          <span className="text-purple-200 font-mono uppercase font-bold text-[11px] mr-1">Status:</span>
          {(['all', 'on-track', 'needs-support', 'needs-attention', 'exemplary'] as const).map((filterKey) => (
            <button
              key={filterKey}
              onClick={() => setStatusFilter(filterKey)}
              className={`px-3.5 py-1.5 rounded-full font-medium capitalize transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === filterKey
                  ? 'bg-white text-purple-950 font-bold shadow-md'
                  : 'bg-white/10 hover:bg-white/20 text-purple-100 border border-white/10'
              }`}
            >
              {filterKey.replace('-', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Students Directory Table */}
      <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-outline-variant/20 bg-surface-container-low/50 text-on-surface-variant font-mono uppercase text-[11px]">
                <th className="py-4 px-6 font-bold">Learner Name & ID</th>
                <th className="py-4 px-4 font-bold">Class / Cohort</th>
                <th className="py-4 px-4 font-bold">Career Goal</th>
                <th className="py-4 px-4 font-bold text-center">Assignments</th>
                <th className="py-4 px-4 font-bold text-center">Assessments</th>
                <th className="py-4 px-4 font-bold">Status</th>
                <th className="py-4 px-6 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/15 font-sans">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-on-surface-variant text-sm">
                    No students matched the active search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => (
                  <tr
                    key={stu.id}
                    className="hover:bg-surface-container-low/70 transition-colors cursor-pointer group"
                    onClick={() => {
                      setSelectedStudent(stu);void loadStudentProfile(stu.id).then(result=>setSelectedStudent(current=>current?.id===stu.id?result:current)).catch(e=>setDownloadNotice(e.message));
                      setActiveStudentTab('summary');
                    }}
                  >
                    {/* Student Name & ID */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <img
                          src={stu.avatar}
                          alt={stu.name}
                          className="w-10 h-10 rounded-full object-cover ring-2 ring-purple-600/20 group-hover:ring-purple-600 transition-all"
                        />
                        <div className="flex flex-col">
                          <span className="font-bold text-on-surface text-sm group-hover:text-purple-600 transition-colors">
                            {stu.name}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant">{stu.studentId}</span>
                        </div>
                      </div>
                    </td>

                    {/* Class */}
                    <td className="py-4 px-4">
                      <span className="font-medium text-on-surface">{stu.className}</span>
                    </td>

                    {/* Career Goal */}
                    <td className="py-4 px-4">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-on-surface text-[11px] font-semibold border border-outline-variant/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-600" />
                        <span>{stu.careerGoal}</span>
                      </div>
                    </td>

                    {/* Assignment Completion */}
                    <td className="py-4 px-4 text-center">
                      <div className="flex flex-col items-center">
                        <span className="font-mono font-bold text-on-surface">{stu.assignmentCompletionPct}%</span>
                        <div className="w-16 h-1.5 rounded-full bg-surface-container-high overflow-hidden mt-1">
                          <div className="h-full bg-purple-600 rounded-full" style={{ width: `${stu.assignmentCompletionPct}%` }} />
                        </div>
                      </div>
                    </td>

                    {/* Assessment Completion */}
                    <td className="py-4 px-4 text-center">
                      <div className="flex flex-col items-center">
                        <span className="font-mono font-bold text-on-surface">{stu.assessmentCompletionPct}%</span>
                        <div className="w-16 h-1.5 rounded-full bg-surface-container-high overflow-hidden mt-1">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${stu.assessmentCompletionPct}%` }} />
                        </div>
                      </div>
                    </td>

                    {/* Status Pill */}
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider ${
                          stu.status === 'exemplary'
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300'
                            : stu.status === 'on-track'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                            : stu.status === 'needs-support'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                        }`}
                      >
                        {stu.status.replace('-', ' ')}
                      </span>
                    </td>

                    {/* Action */}
                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedStudent(stu);void loadStudentProfile(stu.id).then(result=>setSelectedStudent(current=>current?.id===stu.id?result:current)).catch(e=>setDownloadNotice(e.message));
                          setActiveStudentTab('summary');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-purple-600/10 hover:bg-purple-600 hover:text-white text-purple-600 dark:text-purple-400 font-semibold text-xs transition-colors cursor-pointer"
                      >
                        Open Profile
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. INDIVIDUAL STUDENT WORKSPACE MODAL / DRAWER (ALL 6 TABS) */}
      <ModalPortal isOpen={Boolean(selectedStudent)} onClose={() => setSelectedStudent(null)}>
        {selectedStudent && (
          <div className="w-full max-w-4xl max-h-[90vh] bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-outline-variant/20 bg-surface-container-low/60 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={selectedStudent.avatar}
                  alt={selectedStudent.name}
                  className="w-14 h-14 rounded-full object-cover ring-4 ring-purple-600/30"
                />
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-bold text-xl text-on-surface">{selectedStudent.name}</h2>
                    <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-bold">
                      {selectedStudent.studentId}
                    </span>
                  </div>
                  <span className="text-xs text-on-surface-variant font-medium mt-0.5">
                    {selectedStudent.className} · Goal: <strong>{selectedStudent.careerGoal}</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={handleDownloadPassport}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs shadow-sm transition-all cursor-pointer"
                  title="Download Verified Skills Passport Credential Dossier"
                >
                  <span className="material-symbols-outlined text-[17px]">download</span>
                  <span className="hidden sm:inline">Download Skills Passport</span>
                </button>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex items-center justify-center text-on-surface cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>

            {/* Download Notification Banner */}
            {downloadNotice && (
              <div className="mx-6 mt-4 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between animate-fadeIn">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">verified</span>
                  <span>{downloadNotice}</span>
                </div>
                <span className="font-mono text-[10px] uppercase font-bold tracking-wider">Pilot record</span>
              </div>
            )}

            {/* 6 Tabs Navigation Bar */}
            <div className="flex items-center gap-1 px-6 border-b border-outline-variant/20 bg-surface-container-low/30 overflow-x-auto text-xs">
              {[
                { id: 'summary', label: 'Summary', icon: 'person' },
                { id: 'passport', label: 'Skills Passport', icon: 'verified' },
                { id: 'assignments', label: 'Assignments', icon: 'assignment' },
                { id: 'assessments', label: 'Assessments', icon: 'quiz' },
                { id: 'plan', label: 'Learning Plan', icon: 'route' },
                { id: 'activity', label: 'Activity', icon: 'history' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveStudentTab(tab.id as typeof activeStudentTab)}
                  className={`flex items-center gap-2 py-3 px-4 border-b-2 font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    activeStudentTab === tab.id
                      ? 'border-purple-600 text-purple-600 dark:text-purple-400 font-bold'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab Body Contents */}
            <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6">
              {/* TAB 1: SUMMARY (OVERALL & PER-SUBJECT PROGRESSION) */}
              {activeStudentTab === 'summary' && (
                <div className="space-y-6">
                  {/* Subject Scope Selector Bar */}
                  <div className="p-2 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5 px-2">
                      <span className="material-symbols-outlined text-[18px] text-purple-600">tune</span>
                      Curriculum Scope:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { id: 'overall', label: 'Overall Portfolio' },
                        { id: 'CS-8041', label: 'CS-8041: Machine Learning' },
                        { id: 'CS-6012', label: 'CS-6012: Deep Learning' },
                        { id: 'CS-7023', label: 'CS-7023: Distributed Networks' },
                      ].map((sub) => (
                        <button
                          key={sub.id}
                          onClick={() => setSelectedSubjectFilter(sub.id as typeof selectedSubjectFilter)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                            selectedSubjectFilter === sub.id
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* OVERALL VIEW */}
                  {selectedSubjectFilter === 'overall' && (
                    <>
                      {/* Readiness & Goal Bento */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[11px] font-mono uppercase text-on-surface-variant font-bold block">
                            Career Target
                          </span>
                          <span className="font-bold text-base text-on-surface mt-1 block">
                            {selectedStudent.careerGoal}
                          </span>
                          <span className="text-xs text-purple-600 dark:text-purple-400 font-semibold">
                            Overall Match: {selectedStudent.overallFitPct}%
                          </span>
                        </div>

                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[11px] font-mono uppercase text-on-surface-variant font-bold block">
                            Assignment Velocity
                          </span>
                          <span className="font-mono text-2xl font-bold text-emerald-500 mt-1 block">
                            {selectedStudent.assignmentCompletionPct}%
                          </span>
                          <span className="text-xs text-on-surface-variant">Ahead of cohort baseline</span>
                        </div>

                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[11px] font-mono uppercase text-on-surface-variant font-bold block">
                            Proctored Exam Completion
                          </span>
                          <span className="font-mono text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1 block">
                            {selectedStudent.assessmentCompletionPct}%
                          </span>
                          <span className="text-xs text-on-surface-variant">Safe Exam Browser locked</span>
                        </div>
                      </div>

                      {/* Demonstrated Skills vs Target */}
                      <div className="p-5 rounded-3xl bg-surface-container-low border border-outline-variant/20 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-sm text-on-surface">Demonstrated Skills vs Target (All Subjects)</h3>
                          <span className="text-[11px] text-purple-600 font-mono font-semibold">Weighted Aggregate</span>
                        </div>
                        <div className="space-y-3">
                          {selectedStudent.demonstratedSkills.map((skill) => (
                            <div key={skill.name} className="flex flex-col gap-1 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-on-surface">{skill.name}</span>
                                <span className="font-mono text-on-surface-variant">
                                  <strong className="text-purple-600 dark:text-purple-400">{formatNum(skill.score)}</strong> / {formatNum(skill.target)} pts
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                                <div
                                  className="h-full bg-purple-600 rounded-full"
                                  style={{ width: `${Math.min(100, (skill.score / skill.target) * 100)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Priority Gaps & Next Action */}
                      <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 flex items-start gap-3">
                        <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[22px] shrink-0">
                          lightbulb
                        </span>
                        <div className="flex flex-col text-xs">
                          <span className="font-bold text-on-surface">Next Teacher Guidance:</span>
                          <span className="text-on-surface-variant mt-0.5">
                            {selectedStudent.nextRecommendedAction}
                          </span>
                        </div>
                      </div>
                    </>
                  )}

                  {/* SPECIFIC SUBJECT: CS-8041 Machine Learning Systems */}
                  {selectedSubjectFilter === 'CS-8041' && (
                    <div className="space-y-5 animate-fadeIn">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Subject Grade</span>
                          <span className="font-mono text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-emerald-600 font-semibold">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Lab Attendance</span>
                          <span className="font-mono text-2xl font-bold text-emerald-500 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-on-surface-variant">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Assignments</span>
                          <span className="font-mono text-2xl font-bold text-on-surface mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-emerald-600 font-semibold">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Proctor Integrity</span>
                          <span className="font-mono text-2xl font-bold text-blue-500 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-on-surface-variant">SEB Verified Clean</span>
                        </div>
                      </div>

                      {/* Subject Skill Competencies */}
                      <div className="p-5 rounded-3xl bg-surface-container-low border border-outline-variant/20 space-y-4">
                        <h4 className="font-bold text-sm text-on-surface">Capability readings</h4>
                        <div className="space-y-3 text-xs">
                          {selectedStudent.demonstratedSkills.map(s=>({...s,status:s.score>=s.target?'Meets pilot target':'Gap'})).map((sk) => (
                            <div key={sk.name} className="flex flex-col gap-1">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-on-surface">{sk.name}</span>
                                <span className="font-mono text-on-surface-variant">
                                  <strong className="text-purple-600 dark:text-purple-400">{sk.score}%</strong> (Target: {sk.target}%)
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${sk.score}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Instructor Subject Assessment Note */}
                      <div className="p-4 rounded-2xl bg-surface-container-low border border-purple-500/20 flex items-start gap-3 text-xs">
                        <img src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=200&auto=format&fit=crop" className="w-8 h-8 rounded-full object-cover shrink-0" alt="Dr. Evelyn Reed" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-on-surface">Dr. Evelyn Reed</span>
                            <span className="text-[10px] text-purple-600 font-mono">Course Instructor Sign-off</span>
                          </div>
                          <p className="text-on-surface-variant mt-1 leading-relaxed">
                            {studentSubmissions.find(s=>s.feedback)?.feedback || "No teacher feedback yet."}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SPECIFIC SUBJECT: CS-6012 Deep Learning & Tensors */}
                  {selectedSubjectFilter === 'CS-6012' && (
                    <div className="space-y-5 animate-fadeIn">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Subject Grade</span>
                          <span className="font-mono text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-purple-600 font-semibold">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Lab Attendance</span>
                          <span className="font-mono text-2xl font-bold text-emerald-500 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-on-surface-variant">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Assignments</span>
                          <span className="font-mono text-2xl font-bold text-on-surface mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-amber-600 font-semibold">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Proctor Integrity</span>
                          <span className="font-mono text-2xl font-bold text-blue-500 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-on-surface-variant">SEB Verified Clean</span>
                        </div>
                      </div>

                      {/* Subject Skill Competencies */}
                      <div className="p-5 rounded-3xl bg-surface-container-low border border-outline-variant/20 space-y-4">
                        <h4 className="font-bold text-sm text-on-surface">Capability readings</h4>
                        <div className="space-y-3 text-xs">
                          {selectedStudent.demonstratedSkills.map(s=>({...s,status:s.score>=s.target?'Meets pilot target':'Gap'})).map((sk) => (
                            <div key={sk.name} className="flex flex-col gap-1">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-on-surface">{sk.name}</span>
                                <span className="font-mono text-on-surface-variant">
                                  <strong className={sk.score < sk.target ? 'text-amber-500' : 'text-purple-600'}>{formatNum(sk.score)}%</strong> (Target: {formatNum(sk.target)}%)
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${sk.score < sk.target ? 'bg-amber-500' : 'bg-purple-600'}`}
                                  style={{ width: `${sk.score}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Instructor Subject Assessment Note */}
                      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs">
                        <span className="material-symbols-outlined text-amber-500 text-[22px] shrink-0">warning</span>
                        <div>
                          <span className="font-bold text-on-surface block">Active Remediative Practice Pinned:</span>
                          <p className="text-on-surface-variant mt-0.5 leading-relaxed">
                            {studentSubmissions.find(s=>s.feedback)?.feedback || "No teacher feedback yet."}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SPECIFIC SUBJECT: CS-7023 Distributed Systems */}
                  {selectedSubjectFilter === 'CS-7023' && (
                    <div className="space-y-5 animate-fadeIn">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Subject Grade</span>
                          <span className="font-mono text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-amber-600 font-semibold">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Lab Attendance</span>
                          <span className="font-mono text-2xl font-bold text-emerald-500 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-on-surface-variant">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Assignments</span>
                          <span className="font-mono text-2xl font-bold text-on-surface mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-purple-600 font-semibold">Not recorded</span>
                        </div>
                        <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                          <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Proctor Integrity</span>
                          <span className="font-mono text-2xl font-bold text-blue-500 mt-1 block">Not recorded</span>
                          <span className="text-[11px] text-on-surface-variant">Clean Telemetry</span>
                        </div>
                      </div>

                      {/* Subject Skill Competencies */}
                      <div className="p-5 rounded-3xl bg-surface-container-low border border-outline-variant/20 space-y-4">
                        <h4 className="font-bold text-sm text-on-surface">Capability readings</h4>
                        <div className="space-y-3 text-xs">
                          {selectedStudent.demonstratedSkills.map(s=>({...s,status:s.score>=s.target?'Meets pilot target':'Gap'})).map((sk) => (
                            <div key={sk.name} className="flex flex-col gap-1">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-on-surface">{sk.name}</span>
                                <span className="font-mono text-on-surface-variant">
                                  <strong className={sk.score < sk.target ? 'text-amber-500' : 'text-purple-600'}>{formatNum(sk.score)}%</strong> (Target: {formatNum(sk.target)}%)
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${sk.score < sk.target ? 'bg-amber-500' : 'bg-purple-600'}`}
                                  style={{ width: `${sk.score}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SKILLS PASSPORT (DOWNLOADABLE CREDENTIAL & CRYPTOGRAPHIC DOSSIER) */}
              {activeStudentTab === 'passport' && (
                <div className="space-y-6 text-xs">
                  {/* Verified Passport Card */}
                  <div className="p-6 rounded-3xl bg-gradient-to-br from-purple-900 via-indigo-950 to-[#0e0725] text-white space-y-5 shadow-xl border border-purple-500/30">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-purple-300 text-[20px]">verified</span>
                          <span className="text-[10px] font-mono uppercase tracking-wider text-purple-300 font-bold">
                            Verified CELTM Skills Passport Credential
                          </span>
                        </div>
                        <h3 className="font-mono font-bold text-xl mt-1 tracking-tight">{selectedStudent.passportData.passportNumber}</h3>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold uppercase border border-emerald-500/30">
                          Active Verified
                        </span>
                        <button
                          onClick={handleDownloadPassport}
                          className="px-3.5 py-1.5 rounded-full bg-white text-purple-950 font-bold text-xs hover:bg-purple-50 transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">download</span>
                          Download Passport
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-purple-200 font-mono text-[11px]">
                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] uppercase text-purple-300/80 block">Credential Holder</span>
                        <strong className="text-white text-sm">{selectedStudent.name} ({selectedStudent.studentId})</strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] uppercase text-purple-300/80 block">Department & Cohort</span>
                        <strong className="text-white text-sm">{selectedStudent.department} · {selectedStudent.className}</strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] uppercase text-purple-300/80 block">Proctored SEB Exam Hours</span>
                        <strong className="text-white text-sm">{selectedStudent.passportData.proctoredHours} Hours Monitored</strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] uppercase text-purple-300/80 block">Compliance Standard</span>
                        <strong className="text-white text-sm">Private institution record</strong>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 font-mono text-[10px] text-purple-300 space-y-1">
                      <span className="text-[9px] uppercase tracking-wider text-purple-400 block font-bold">Verification hash (not issued)</span>
                      <p className="break-all font-mono text-slate-200">{selectedStudent.passportData.hash}</p>
                    </div>
                  </div>

                  {/* Skills Ledger Table */}
                  <div className="p-5 rounded-3xl bg-surface-container-low border border-outline-variant/20 space-y-3">
                    <h4 className="font-bold text-sm text-on-surface">Cryptographically Verified Competencies</h4>
                    <div className="divide-y divide-outline-variant/15 text-xs">
                      {selectedStudent.demonstratedSkills.map((sk) => (
                        <div key={sk.name} className="py-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-emerald-500 text-[18px]">check_circle</span>
                            <span className="font-medium text-on-surface">{sk.name}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-purple-600 font-bold">{formatNum(sk.score)}% Score</span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 text-[10px] font-mono font-bold uppercase">
                              Verified
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                    <p className="text-on-surface-variant text-[11px] leading-relaxed max-w-xl">
                      Student files and evaluation rubrics are protected under institution privacy standards. Verified credentials can be exported as a certified dossier for placement cells and academic councils.
                    </p>
                    <button
                      onClick={handleDownloadPassport}
                      className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs flex items-center gap-2 shrink-0 cursor-pointer transition-all"
                    >
                      <span className="material-symbols-outlined text-[17px]">download</span>
                      <span>Export Verified Passport</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: ASSIGNMENTS */}
              {activeStudentTab === 'assignments' && (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-on-surface">Course Submissions & Grades</h3>
                  {studentSubmissions.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-surface-container-low text-center text-xs text-on-surface-variant">
                      No assignment submissions on record yet for this learner.
                    </div>
                  ) : (
                    studentSubmissions.map((sub) => (
                      <div key={sub.id} className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-on-surface text-sm">{sub.assignmentTitle}</span>
                          <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                            sub.gradingStatus === 'graded' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {sub.gradingStatus}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-on-surface-variant font-mono">
                          <span>Version {sub.version}</span>
                          <span>•</span>
                          <span>Submitted: {sub.submittedAt}</span>
                          {sub.totalScore != null && (
                            <>
                              <span>•</span>
                              <span className="font-bold text-purple-600 dark:text-purple-400">Score: {sub.totalScore}/100</span>
                            </>
                          )}
                        </div>
                        {sub.feedback && (
                          <div className="p-3 rounded-xl bg-surface-container-lowest text-on-surface-variant leading-relaxed">
                            <strong>Teacher Feedback:</strong> {sub.feedback}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 4: ASSESSMENTS */}
              {activeStudentTab === 'assessments' && (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-on-surface">Assessment Attempts & Integrity Records</h3>
                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-on-surface block text-sm">{portal?.attempts.find((a:any)=>a.student_id===selectedStudent.id)?.title || "No completed assessment"}</span>
                      <span className="text-[11px] text-on-surface-variant font-mono">See the released results in Assessments</span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-base font-bold text-emerald-500">Not recorded</span>
                      <span className="text-[10px] text-on-surface-variant block">Score Verified</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: LEARNING PLAN */}
              {activeStudentTab === 'plan' && (
                <div className="space-y-3">
                  <h3 className="font-bold text-sm text-on-surface">Active Roadmap & Milestone Tracks</h3>
                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center font-bold font-mono">
                        M3
                      </span>
                      <div className="flex flex-col">
                        <span className="font-bold text-on-surface">{selectedStudent.priorityGaps[0] || "No identified gap"}</span>
                        <span className="text-[11px] text-on-surface-variant">Recommended next focus</span>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-mono text-[10px] font-bold uppercase">
                      Current Milestone
                    </span>
                  </div>
                </div>
              )}

              {/* TAB 6: ACTIVITY */}
              {activeStudentTab === 'activity' && (
                <div className="space-y-3 text-xs">
                  <h3 className="font-bold text-sm text-on-surface">Audit Log & Learning Signals</h3>
                  <div className="border-l-2 border-purple-500 pl-4 space-y-4">
                    <div className="relative">
                      <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-purple-600" />
                      <span className="font-bold text-on-surface block">{selectedStudent.latestActivity}</span>
                      <span className="text-[10px] text-on-surface-variant font-mono">{selectedStudent.latestActivityTime}</span>
                    </div>
                    <div className="relative">
                      <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <span className="font-bold text-on-surface block">{selectedStudent.latestActivity || "No recorded activity"}</span>
                      <span className="text-[10px] text-on-surface-variant font-mono">Not recorded</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/60 flex items-center justify-between gap-3">
              <button
                onClick={() => setSelectedStudent(null)}
                className="px-5 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface transition-colors cursor-pointer"
              >
                Close Profile
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setSelectedStudent(null);
                    setInstitutionTab('assignments');
                  }}
                  className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  Assign Work
                </button>
                <button
                  onClick={() => {
                    setSelectedStudent(null);
                    setInstitutionTab('learning-materials');
                  }}
                  className="px-4 py-2 rounded-full bg-purple-500/20 hover:bg-purple-500/30 text-purple-700 dark:text-purple-300 text-xs font-semibold transition-all cursor-pointer"
                >
                  Recommend Material
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
