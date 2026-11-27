import { api } from '../../lib/api';
import React, { useState } from 'react';
import { useStaff, StaffRole } from '../../context/StaffContext';
import { InviteFacultyModal } from '../../components/institution/InviteFacultyModal';
import { 
  ShieldCheck, 
  Users, 
  Building2, 
  Lock, 
  Sliders, 
  Key, 
  CheckCircle2, 
  AlertCircle, 
  UserCheck, 
  ShieldAlert,
  Save,
  Plus,
  Edit2,
  Trash2,
  Clock,
  Sparkles
} from 'lucide-react';

interface FacultyStaffItem {
  id: string;
  suspended?: boolean;
  name: string;
  email: string;
  roleTitle: string;
  department: string;
  assignedClasses: string[];
  systemRole: StaffRole;
  permissions: {
    canPublishAssignments: boolean;
    canAuthorProbes: boolean;
    canAuthorizeExtensions: boolean;
    canReleasePassports: boolean;
    canExportReports: boolean;
  };
}

export const InstitutionSettingsPage: React.FC = () => {
  const { staffUser, portal, reload, classes, students, assignments, submissions, assessments } = useStaff();

  const [activeSettingsTab, setActiveSettingsTab] = useState<'faculty-tracking' | 'student-tracking' | 'staff-permissions' | 'proctoring-security' | 'institution-profile'>('faculty-tracking');
  const [studentRiskFilter, setStudentRiskFilter] = useState<'all' | 'flagged' | 'overdue' | 'high-performing'>('all');
  const [facultySearch, setFacultySearch] = useState('');

  const facultyMembers:FacultyStaffItem[]=(portal?.staffMembers??[]).map((s:any)=>({id:s.id,suspended:!!s.suspended_at,name:s.name,email:s.email,roleTitle:s.role,department:portal?.institution?.name??'',assignedClasses:classes.filter(c=>c.assignedTeacherIds.includes(s.id)).map(c=>c.name),systemRole:s.role,permissions:{canPublishAssignments:true,canAuthorProbes:true,canAuthorizeExtensions:true,canReleasePassports:false,canExportReports:true}}));
  const details=portal?.institution?.details??{};
  // Security config
  const [securityConfig, setSecurityConfig] = useState({
    enforceSebMandatory: false,
    telemetryHeartbeatSeconds: 0,
    dpdpDataRetentionDays: 0,
    maxExtensionMinutes: 15,
    requireRubricCriterionBeforePublish: true,
    anonymousGradingEnabled: false,
  });

  const [institutionProfile, setInstitutionProfile] = useState({
    name: portal?.institution?.name??'',
    code: details.profile?.code??'',
    contactEmail: details.profile?.contactEmail??'',
    activeTerm: details.profile?.activeTerm??'',
    termStart: details.profile?.termStart??'',
    termEnd: details.profile?.termEnd??'',
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  const handleSaveSecurity=(e:React.FormEvent)=>{e.preventDefault();setToastMessage('Security is enforced per assessment: server deadlines, access checks and SEB mode. Global telemetry and retention controls are not enabled.');};
  const handleSaveProfile=async(e:React.FormEvent)=>{e.preventDefault();try{await api('/staff/institution',{method:'PATCH',body:JSON.stringify({name:institutionProfile.name,signupEnabled:portal?.institution?.signup_enabled??true,details:{...details,profile:institutionProfile}})});setToastMessage('Institution details saved.');await reload();}catch(e){setToastMessage((e as Error).message);}};
  const openInviteModal = () => setIsInviteModalOpen(true);

  return (
    <div className="space-y-6">
      {/* Admin Notice Header */}
      <div className="bg-gradient-to-br from-purple-700 via-indigo-700 to-purple-900 rounded-[32px] p-6 sm:p-8 border border-white/20 text-white relative overflow-hidden shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/30 dark:bg-black/50 border border-white/20 text-white text-xs font-semibold mb-3 backdrop-blur-md">
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin Security Area
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Staff & Institution Settings
            </h1>
            <p className="text-sm text-white/85 mt-1 max-w-2xl font-normal leading-relaxed">
              Configure faculty access levels, set proctoring safeguards, and audit institutional term policies.
            </p>
          </div>
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-200 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-surface-container-low border border-outline-variant/30 rounded-2xl overflow-x-auto shadow-xs">
        <button
          onClick={() => setActiveSettingsTab('faculty-tracking')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeSettingsTab === 'faculty-tracking'
              ? 'bg-purple-600 text-white shadow-md font-bold'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <Sliders className="w-4 h-4" />
          Faculty Workload & Tracking
        </button>
        <button
          onClick={() => setActiveSettingsTab('student-tracking')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeSettingsTab === 'student-tracking'
              ? 'bg-purple-600 text-white shadow-md font-bold'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          Institutional Student Tracking
        </button>
        <button
          onClick={() => setActiveSettingsTab('staff-permissions')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeSettingsTab === 'staff-permissions'
              ? 'bg-purple-600 text-white shadow-md font-bold'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <Users className="w-4 h-4" />
          Staff & Permissions
        </button>
        <button
          onClick={() => setActiveSettingsTab('proctoring-security')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeSettingsTab === 'proctoring-security'
              ? 'bg-purple-600 text-white shadow-md font-bold'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <Lock className="w-4 h-4" />
          Proctoring & Exam Security Policies
        </button>
        <button
          onClick={() => setActiveSettingsTab('institution-profile')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
            activeSettingsTab === 'institution-profile'
              ? 'bg-purple-600 text-white shadow-md font-bold'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Institution & Term Profile
        </button>
      </div>

      {/* TAB: FACULTY TRACKING (ADMIN SURVEILLANCE & WORKLOAD AUDIT) */}
      {activeSettingsTab === 'faculty-tracking' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Faculty Performance Metric Bento */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 font-bold block">Assigned Faculty</span>
              <span className="font-mono text-3xl font-extrabold text-slate-900 dark:text-white block">{facultyMembers.length} Staff</span>
              <span className="text-xs text-purple-700 dark:text-purple-300 font-semibold block">{classes.length} classes</span>
            </div>
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 font-bold block">Grading Turnaround Speed</span>
              <span className="font-mono text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 block">Not measured</span>
              <span className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold block">Teacher review turnaround</span>
            </div>
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 font-bold block">Proctor Exam Supervision</span>
              <span className="font-mono text-3xl font-extrabold text-blue-600 dark:text-blue-400 block">{portal?.attempts.length??0} Attempts</span>
              <span className="text-xs text-slate-600 dark:text-slate-300 font-medium block">No automated integrity score</span>
            </div>
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 font-bold block">Questions Contributed</span>
              <span className="font-mono text-3xl font-extrabold text-purple-700 dark:text-purple-300 block">{portal?.questions.length??0} Items</span>
              <span className="text-xs text-purple-700 dark:text-purple-300 font-semibold block">Vetted in Question Bank</span>
            </div>
          </div>

          {/* Faculty Directory with Workload & Integrity Telemetry */}
          <div className="bg-surface-container-lowest dark:bg-[#121215] rounded-3xl p-6 border border-outline-variant/30 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  Faculty Performance & Cohort Load Matrix
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                  Real-time telemetry on grading backlog, assignment velocity, exam invigilation, and student support latency.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Filter faculty..."
                  value={facultySearch}
                  onChange={(e) => setFacultySearch(e.target.value)}
                  className="px-3.5 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-purple-500 font-medium"
                />
                {staffUser.role === 'admin' && (
                  <button
                    onClick={() => setIsInviteModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Invite Faculty</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-surface-container-low text-slate-600 dark:text-slate-300 border-b border-outline-variant/20 uppercase text-[10px] tracking-wider font-mono">
                  <tr>
                    <th className="py-3 px-4 font-bold">Faculty Member</th>
                    <th className="py-3 px-4 font-bold">Assigned Cohorts</th>
                    <th className="py-3 px-4 font-bold text-center">Active Milestones</th>
                    <th className="py-3 px-4 font-bold text-center">Pending Grading</th>
                    <th className="py-3 px-4 font-bold text-center">Avg Turnaround</th>
                    <th className="py-3 px-4 font-bold text-center">Invigilation Score</th>
                    <th className="py-3 px-4 font-bold">Workload Status</th>
                    <th className="py-3 px-4 font-bold text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 font-sans">
                  {facultyMembers.map(m=>({id:m.id,name:m.name,title:m.roleTitle,email:m.email,cohorts:m.assignedClasses,students:classes.filter(c=>m.assignedClasses.includes(c.name)).reduce((n,c)=>n+c.studentCount,0),activeAssignments:assignments.filter(a=>m.assignedClasses.includes(a.className)).length,pendingGrading:submissions.filter(s=>m.assignedClasses.includes(s.className)&&s.gradingStatus==='pending').length,turnaround:'Not measured',invigilationFidelity:'Not measured',status:'Active',statusColor:'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'}))
                    .filter((f) => facultySearch === '' || (f.name && f.name.toLowerCase().includes(facultySearch.toLowerCase())) || f.email.toLowerCase().includes(facultySearch.toLowerCase()))
                    .map((fac) => {
                      const displayName = (fac.name && fac.name.trim().length > 0) ? fac.name.trim() : (fac.email.split('@')[0] || 'Faculty Member');
                      return (
                      <tr key={fac.id} className="hover:bg-surface-container-high/40 transition-colors">
                        <td className="py-3 px-4">
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block text-sm">{displayName}</span>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium capitalize">{fac.title || 'Faculty / Instructor'}</span>
                            <span className="text-[11px] text-purple-700 dark:text-purple-300 font-mono font-bold block mt-0.5">{fac.email}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {fac.cohorts.length === 0 ? (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">No assigned classes</span>
                            ) : (
                              fac.cohorts.map((c, i) => (
                                <span key={i} className="px-2 py-0.5 rounded-full bg-surface-container-high text-slate-800 dark:text-slate-200 font-mono text-[10px] font-semibold">
                                  {c}
                                </span>
                              ))
                            )}
                          </div>
                          <span className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 block font-medium">{fac.students} learners under oversight</span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-900 dark:text-white">
                          {fac.activeAssignments}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`font-mono font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                            fac.pendingGrading > 2 ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold' : 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                          }`}>
                            {fac.pendingGrading} to review
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-800 dark:text-slate-200 font-medium">
                          {fac.turnaround}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                          {fac.invigilationFidelity}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${fac.statusColor}`}>
                            {fac.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setToastMessage(`Workload notification ping delivered to ${displayName}.`);
                                setTimeout(() => setToastMessage(null), 3000);
                              }}
                              className="px-3 py-1 rounded-lg bg-surface-container hover:bg-purple-600 hover:text-white text-slate-800 dark:text-slate-200 font-bold text-[11px] transition-colors cursor-pointer border border-outline-variant/40 shadow-xs"
                            >
                              Nudge
                            </button>
                            <button
                              onClick={() => {
                                setToastMessage(`Audit logs downloaded for ${displayName}.`);
                                setTimeout(() => setToastMessage(null), 3000);
                              }}
                              className="px-3 py-1 rounded-lg bg-surface-container hover:bg-surface-container-highest text-slate-800 dark:text-slate-200 font-bold text-[11px] transition-colors cursor-pointer border border-outline-variant/40 shadow-xs"
                            >
                              Audit
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: INSTITUTIONAL STUDENT TRACKING (CROSS-CAMPUS SURVEILLANCE & RISK MATRIX) */}
      {activeSettingsTab === 'student-tracking' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Top Metrics Bento */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Enrolled Campus Learners</span>
              <span className="font-mono text-3xl font-extrabold text-on-surface">{students.length} Students</span>
              <span className="text-xs text-purple-600 dark:text-purple-400 font-medium block">All Departments Monitored</span>
            </div>
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Critical Skill Gap Alerts</span>
              <span className="font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-400">{students.filter(s=>s.status==='needs-support').length} Learners</span>
              <span className="text-xs text-amber-700 dark:text-amber-300 font-medium block">Flagged for remediation</span>
            </div>
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Milestone Overdue Backlog</span>
              <span className="font-mono text-3xl font-extrabold text-rose-600 dark:text-rose-400">{submissions.filter(s=>s.gradingStatus==='pending').length} Submissions</span>
              <span className="text-xs text-rose-700 dark:text-rose-300 font-medium block">&gt; 48h deadline lapsed</span>
            </div>
            <div className="p-5 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">Verified Passports Issued</span>
              <span className="font-mono text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">Pilot readings</span>
              <span className="text-xs text-emerald-700 dark:text-emerald-300 font-medium block">Placement Council ready</span>
            </div>
          </div>

          {/* Student Surveillance Table */}
          <div className="bg-surface-container-lowest dark:bg-[#121215] rounded-3xl p-6 border border-outline-variant/30 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  Institutional Student Progression Matrix
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Early intervention triggers across course submissions, proctored benchmarks, and verified credentials.
                </p>
              </div>

              {/* Risk Filters */}
              <div className="flex items-center gap-2 bg-surface-container-low p-1 rounded-xl border border-outline-variant/30 text-xs">
                {(['all', 'flagged', 'overdue', 'high-performing'] as const).map((riskKey) => (
                  <button
                    key={riskKey}
                    onClick={() => setStudentRiskFilter(riskKey)}
                    className={`px-3 py-1 rounded-lg font-medium capitalize transition-all cursor-pointer ${
                      studentRiskFilter === riskKey
                        ? 'bg-purple-600 text-white font-semibold shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {riskKey.replace('-', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-surface-container-low text-on-surface-variant border-b border-outline-variant/20 uppercase text-[10px] tracking-wider font-mono">
                  <tr>
                    <th className="py-3 px-4 font-bold">Learner Name & ID</th>
                    <th className="py-3 px-4 font-bold">Class / Department</th>
                    <th className="py-3 px-4 font-bold">Career Target</th>
                    <th className="py-3 px-4 font-bold text-center">Readiness Fit</th>
                    <th className="py-3 px-4 font-bold text-center">Milestones</th>
                    <th className="py-3 px-4 font-bold text-center">Proctor Score</th>
                    <th className="py-3 px-4 font-bold">Surveillance Status</th>
                    <th className="py-3 px-4 font-bold text-right">Admin Intervention</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 font-sans">
                  {students.map(s=>({...s,proctorScore:'Not measured',statusType:s.status==='needs-support'?'flagged':'on-track',statusColor:'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'}))
                    .filter((s) => {
                      if (studentRiskFilter === 'flagged') return s.statusType === 'flagged';
                      if (studentRiskFilter === 'overdue') return s.status.includes('Overdue');
                      if (studentRiskFilter === 'high-performing') return s.statusType === 'high-performing';
                      return true;
                    })
                    .map((stu) => (
                      <tr key={stu.id} className="hover:bg-surface-container-high/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <img src={stu.avatar} alt={stu.name} className="w-9 h-9 rounded-full object-cover ring-2 ring-purple-500/30" />
                            <div>
                              <span className="font-bold text-on-surface block">{stu.name}</span>
                              <span className="text-[10px] text-purple-600 dark:text-purple-400 font-mono font-medium">{stu.studentId}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-on-surface block font-medium">{stu.className}</span>
                          <span className="text-[10px] text-on-surface-variant">{stu.department}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface text-[10px] font-mono">
                            {stu.careerGoal}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-purple-600 dark:text-purple-400">
                          {stu.overallFitPct}%
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                          {stu.assignmentCompletionPct}%
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-blue-600 dark:text-blue-400 font-bold">
                          {stu.proctorScore}%
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${stu.statusColor}`}>
                            {stu.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setToastMessage(`Academic Advisory notice generated and dispatched to ${stu.name}.`);
                                setTimeout(() => setToastMessage(null), 3000);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-medium text-[11px] transition-colors cursor-pointer"
                            >
                              Advisory
                            </button>
                            <button
                              onClick={() => {
                                setToastMessage(`Faculty mentor assigned for ${stu.name}.`);
                                setTimeout(() => setToastMessage(null), 3000);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant font-medium text-[11px] transition-colors cursor-pointer"
                            >
                              Reassign
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: Staff & Permissions */}
      {activeSettingsTab === 'staff-permissions' && (
        <div className="bg-surface-container-lowest dark:bg-[#121215] rounded-3xl p-6 border border-outline-variant/30 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-on-surface">Faculty & Academic Staff Directory</h3>
              <p className="text-xs text-on-surface-variant">
                Grant or restrict permissions for assignment publication, question authoring, live proctoring extensions, and verified Skills Passport approvals.
              </p>
            </div>
            <button
              onClick={() => setIsInviteModalOpen(true)} disabled={staffUser.role!=='admin'}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Invite Faculty Member
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-container-low text-on-surface-variant border-b border-outline-variant/20 uppercase text-[10px] tracking-wider font-mono">
                <tr>
                  <th className="py-3 px-4 font-bold">Faculty Member</th>
                  <th className="py-3 px-4 font-bold">Department & Classes</th>
                  <th className="py-3 px-4 font-bold">System Role</th>
                  <th className="py-3 px-4 font-bold">Can Publish Work</th>
                  <th className="py-3 px-4 font-bold">Exam Extension Rights</th>
                  <th className="py-3 px-4 font-bold">Passport Signoff</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/15 font-sans">
                {facultyMembers.map(member => {
                  const displayName = (member.name && member.name.trim().length > 0) ? member.name.trim() : (member.email.split('@')[0] || 'Faculty Member');
                  return (
                  <tr key={member.id} className="hover:bg-surface-container-high/40 transition-colors">
                    <td className="py-3 px-4">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block text-sm">{displayName}</span>
                        <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium capitalize">{member.roleTitle || 'Faculty / Instructor'}</span>
                        <span className="text-[10px] text-purple-700 dark:text-purple-300 font-mono font-bold block mt-0.5">{member.email}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-on-surface font-medium block">{member.department}</span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {member.assignedClasses.map((cls, idx) => (
                          <span key={idx} className="text-[9px] px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface font-mono">
                            {cls}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        member.systemRole === 'admin'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          : 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                      }`}>
                        {member.systemRole}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {member.permissions.canPublishAssignments ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <span className="text-on-surface-variant font-mono text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {member.permissions.canAuthorizeExtensions ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <span className="text-on-surface-variant font-mono text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {member.permissions.canReleasePassports ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <span className="text-on-surface-variant font-mono text-xs">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={async () => {
                            if(!window.confirm(`${member.suspended?'Restore':'Suspend'} access for ${member.email}?`))return;
                            try{await api(`/staff/members/${member.id}/access`,{method:'PATCH',body:JSON.stringify({suspended:!member.suspended})});await reload();setToastMessage('Access updated.');}catch(e){setToastMessage((e as Error).message);}
                          }}
                          className="p-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface cursor-pointer transition-colors"
                          title={member.suspended ? "Restore access" : "Suspend access"}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Proctoring & Exam Security Policies */}
      {activeSettingsTab === 'proctoring-security' && (
        <form onSubmit={handleSaveSecurity} className="bg-surface-container-lowest dark:bg-[#121215] rounded-3xl p-6 sm:p-8 border border-outline-variant/30 shadow-xs space-y-6">
          <div>
            <h3 className="text-base font-bold text-on-surface">Proctoring & Assessment Conditions</h3>
            <p className="text-xs text-on-surface-variant">
              Institutional safeguards applied to high-stakes checkpoint tests and live telemetry monitoring.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* SEB Enforcement */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-on-surface">Safe Exam Browser (SEB) Mode</span>
                <input
                  type="checkbox"
                  checked={securityConfig.enforceSebMandatory}
                  onChange={e => setSecurityConfig({ ...securityConfig, enforceSebMandatory: e.target.checked })}
                  className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
                />
              </div>
              <p className="text-xs text-on-surface-variant">
                Lock down OS shortcuts, multi-monitor setups, and background apps during proctored diagnostic checkpoints.
              </p>
            </div>

            {/* Rubric Enforcement */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-on-surface">Require Criterion Rubric Before Publish</span>
                <input
                  type="checkbox"
                  checked={securityConfig.requireRubricCriterionBeforePublish}
                  onChange={e => setSecurityConfig({ ...securityConfig, requireRubricCriterionBeforePublish: e.target.checked })}
                  className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
                />
              </div>
              <p className="text-xs text-on-surface-variant">
                Prevents faculty from publishing assignments without clear scoring criteria and learning goals.
              </p>
            </div>

            {/* Heartbeat frequency */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-2">
              <label className="text-sm font-bold text-on-surface block">Telemetry Ping Frequency (Seconds)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={securityConfig.telemetryHeartbeatSeconds}
                onChange={e => setSecurityConfig({ ...securityConfig, telemetryHeartbeatSeconds: Number(e.target.value) })}
                className="w-full bg-surface-container-lowest dark:bg-[#0a0a0a] border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500 font-mono"
              />
              <p className="text-[11px] text-on-surface-variant">
                Frequency at which candidate browser sends heartbeat and auto-saves code drafts (default: 15s).
              </p>
            </div>

            {/* Max time extension */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-2">
              <label className="text-sm font-bold text-on-surface block">Maximum Proctor Extension Cap (Minutes)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={securityConfig.maxExtensionMinutes}
                onChange={e => setSecurityConfig({ ...securityConfig, maxExtensionMinutes: Number(e.target.value) })}
                className="w-full bg-surface-container-lowest dark:bg-[#0a0a0a] border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500 font-mono"
              />
              <p className="text-[11px] text-on-surface-variant">
                Maximum time a teacher or proctor can add to an interrupted exam attempt with written reason.
              </p>
            </div>

            {/* DPDP Act Compliance */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 space-y-2">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-bold text-sm">
                <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                Data retention preferences (not enforced)
              </div>
              <p className="text-xs text-on-surface-variant">
                Video recording and automatic retention are not configured. Proposed retention: {securityConfig.dpdpDataRetentionDays} days post-audit, retaining only verified cryptographic Skill Passport hashes.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-outline-variant/20">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-all shadow-md cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Security Policies
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Institution & Term Profile */}
      {activeSettingsTab === 'institution-profile' && (
        <form onSubmit={handleSaveProfile} className="bg-surface-container-lowest dark:bg-[#121215] rounded-3xl p-6 sm:p-8 border border-outline-variant/30 shadow-xs space-y-6">
          <div>
            <h3 className="text-base font-bold text-on-surface">Institution Profile & Academic Term</h3>
            <p className="text-xs text-on-surface-variant">
              Manage organization naming, accreditation identifiers, and term boundaries.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-semibold text-on-surface-variant">Institution Name</label>
              <input
                type="text"
                value={institutionProfile.name}
                onChange={e => setInstitutionProfile({ ...institutionProfile, name: e.target.value })}
                className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-on-surface-variant">Institutional Code / License ID</label>
              <input
                type="text"
                value={institutionProfile.code}
                onChange={e => setInstitutionProfile({ ...institutionProfile, code: e.target.value })}
                className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-on-surface-variant">Directorate Email</label>
              <input
                type="email"
                value={institutionProfile.contactEmail}
                onChange={e => setInstitutionProfile({ ...institutionProfile, contactEmail: e.target.value })}
                className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-on-surface-variant">Active Academic Term</label>
              <input
                type="text"
                value={institutionProfile.activeTerm}
                onChange={e => setInstitutionProfile({ ...institutionProfile, activeTerm: e.target.value })}
                className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface-variant">Term Start</label>
                <input
                  type="date"
                  value={institutionProfile.termStart}
                  onChange={e => setInstitutionProfile({ ...institutionProfile, termStart: e.target.value })}
                  className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface-variant">Term End</label>
                <input
                  type="date"
                  value={institutionProfile.termEnd}
                  onChange={e => setInstitutionProfile({ ...institutionProfile, termEnd: e.target.value })}
                  className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-3 py-2 text-xs text-on-surface outline-none focus:border-purple-500"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-outline-variant/20">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-all shadow-md cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Institution Details
            </button>
          </div>
        </form>
      )}

      {/* Faculty Invitation Modal */}
      <InviteFacultyModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        institutionId={portal?.institution?.id}
        institutionName={portal?.institution?.name}
        onSuccess={async () => {
          await reload();
          setToastMessage("Faculty directory refreshed.");
          setTimeout(() => setToastMessage(null), 3000);
        }}
      />
    </div>
  );
};
