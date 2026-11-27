import React, { useState, useMemo } from 'react';
import { useStaff } from '../../context/StaffContext';
import { 
  FileSpreadsheet, 
  Printer, 
  Filter, 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle2, 
  Download, 
  BarChart3, 
  Users, 
  Award, 
  Target, 
  Calendar,
  ChevronRight,
  BookOpen,
  CheckCircle,
  Clock
} from 'lucide-react';

export const InstitutionReportsPage: React.FC = () => {
  const { classes, students, assignments, assessments, staffUser, portal } = useStaff();

  const [selectedCohort, setSelectedCohort] = useState<string>('all');
  const [selectedDateRange, setSelectedDateRange] = useState<string>('semester');
  const [activeReportTab, setActiveReportTab] = useState<'class-progress' | 'skill-gaps' | 'results-time' | 'individual-snapshot'>('class-progress');
  const [selectedSkillFilter, setSelectedSkillFilter] = useState<string>('all');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const scores=(portal?.attempts??[]).filter((a:any)=>a.status!=='in_progress'&&a.score!==null&&(selectedCohort==='all'||students.some(s=>s.id===a.student_id&&s.classId===selectedCohort))).map((a:any)=>Number(a.score));
  const band=(low:number,high:number)=>scores.length?Math.round(scores.filter((n:number)=>n>=low&&n<high).length/scores.length*100):0;
  // Filtered cohorts
  const accessibleClasses = useMemo(() => {
    if (staffUser.role === 'admin') return classes;
    return classes.filter(c => staffUser.assignedClassIds.includes(c.id));
  }, [classes, staffUser]);

  // Filtered students
  const filteredStudents = useMemo(() => {
    let list = students;
    if (staffUser.role === 'teacher') {
      list = list.filter(s => staffUser.assignedClassIds.includes(s.classId));
    }
    if (selectedCohort !== 'all') {
      list = list.filter(s => s.classId === selectedCohort);
    }
    return list;
  }, [students, staffUser, selectedCohort]);

  // Unique skills across students
  const allSkills = useMemo(() => {
    const set = new Set<string>();
    filteredStudents.forEach(s => {
      s.demonstratedSkills.forEach(sk => set.add(sk.name));
      s.priorityGaps.forEach(g => set.add(g));
    });
    return Array.from(set);
  }, [filteredStudents]);

  // Skill deficit calculations
  const skillGapMetrics = useMemo(() => {
    const map = new Map<string, { totalScore: number; count: number; target: number; studentsWithGap: number }>();
    
    filteredStudents.forEach(s => {
      s.demonstratedSkills.forEach(sk => {
        const cur = map.get(sk.name) || { totalScore: 0, count: 0, target: sk.target, studentsWithGap: 0 };
        cur.totalScore += sk.score;
        cur.count += 1;
        if (sk.score < sk.target) cur.studentsWithGap += 1;
        map.set(sk.name, cur);
      });
      s.priorityGaps.forEach(g => {
        if (!map.has(g)) {
          map.set(g, { totalScore: 40, count: 1, target: 80, studentsWithGap: 1 });
        }
      });
    });

    const result = Array.from(map.entries()).map(([name, data]) => {
      const avg = Math.round(data.totalScore / (data.count || 1));
      const deficit = Math.max(0, data.target - avg);
      return {
        name,
        averageScore: avg,
        targetScore: data.target,
        deficit,
        affectedStudentsCount: data.studentsWithGap,
        severity: deficit > 30 ? 'critical' : deficit > 15 ? 'moderate' : 'low'
      };
    });

    return result.sort((a, b) => b.deficit - a.deficit);
  }, [filteredStudents]);

  // Export handlers
  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    if (activeReportTab === 'individual-snapshot') {
      csvContent += "Student ID,Name,Class,Career Goal,Fit %,Assignment Completion %,Assessment Completion %,Status,Passport Hash\n";
      filteredStudents.forEach(s => {
        csvContent += `"${s.studentId}","${s.name}","${s.className}","${s.careerGoal}",${s.overallFitPct}%,${s.assignmentCompletionPct}%,${s.assessmentCompletionPct}%,"${s.status}","${s.passportData.hash}"\n`;
      });
    } else if (activeReportTab === 'skill-gaps') {
      csvContent += "Skill Name,Cohort Average %,Target %,Deficit %,Affected Students,Severity\n";
      skillGapMetrics.forEach(sk => {
        csvContent += `"${sk.name}",${sk.averageScore}%,${sk.targetScore}%,${sk.deficit}%,${sk.affectedStudentsCount},"${sk.severity}"\n`;
      });
    } else {
      csvContent += "Cohort Code,Cohort Name,Department,Student Count,Average Fit %,Completion %\n";
      accessibleClasses.forEach(c => {
        csvContent += `"${c.code}","${c.name}","${c.department}",${c.studentCount},${c.averageFitPct}%,${c.completionPct}%\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `CELTM_${activeReportTab}_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExportNotice("Report exported successfully to CSV.");
    setTimeout(() => setExportNotice(null), 3500);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1550px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Deep Vibrant Purple Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 lg:p-10 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/25 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Institutional Analytics & Evidence Reports
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-purple-200 text-xs font-mono">Live Data Active</span>
            </div>
            
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Reports & Evidence Insights
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              Audit cohort completion rates, pinpoint systemic skill gaps across classes, track proctored score trajectories, and export verified readiness dossiers.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={handleExportCSV}
              className="px-5 py-2.5 rounded-full bg-white text-purple-950 font-bold text-xs uppercase tracking-wider shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-purple-700" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={handlePrint}
              className="px-5 py-2.5 rounded-full bg-purple-500/30 hover:bg-purple-500/40 text-white border border-purple-300/30 font-semibold text-xs uppercase tracking-wider backdrop-blur-md shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* Global Filter Toolbar inside Banner */}
        <div className="mt-8 pt-5 border-t border-white/15 flex flex-wrap items-center gap-3 text-xs relative z-10">
          <div className="flex items-center gap-1.5 text-purple-200 font-bold uppercase tracking-wider font-mono mr-1">
            <Filter className="w-3.5 h-3.5 text-purple-300" />
            Filters:
          </div>

          {/* Cohort Selector */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/20 rounded-xl px-3 py-1.5 backdrop-blur-md">
            <span className="text-purple-200 font-semibold">Cohort:</span>
            <select
              value={selectedCohort}
              onChange={e => setSelectedCohort(e.target.value)}
              aria-label="Filter by cohort"
              className="bg-transparent text-white font-bold outline-none cursor-pointer"
            >
              <option value="all" className="bg-purple-950 text-white">All Assigned Cohorts ({accessibleClasses.length})</option>
              {accessibleClasses.map(c => (
                <option key={c.id} value={c.id} className="bg-purple-950 text-white">
                  {c.code} – {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range Selector */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/20 rounded-xl px-3 py-1.5 backdrop-blur-md">
            <Calendar className="w-3.5 h-3.5 text-purple-300" />
            <span className="text-purple-200 font-semibold">Term:</span>
            <select
              value={selectedDateRange}
              onChange={e => setSelectedDateRange(e.target.value)}
              aria-label="Filter by academic term"
              className="bg-transparent text-white font-bold outline-none cursor-pointer"
            >
              <option value="semester" className="bg-purple-950 text-white">Fall 2026 (Current Semester)</option>
              <option value="30days" className="bg-purple-950 text-white">Last 30 Days</option>
              <option value="academic-year" className="bg-purple-950 text-white">Academic Year 2026-27</option>
              <option value="all-time" className="bg-purple-950 text-white">All Historical Terms</option>
            </select>
          </div>

          {/* Optional Skill Filter */}
          <div className="flex items-center gap-2 bg-black/35 border border-white/20 rounded-xl px-3 py-1.5 backdrop-blur-md">
            <Target className="w-3.5 h-3.5 text-purple-300" />
            <span className="text-purple-200 font-semibold">Skill:</span>
            <select
              value={selectedSkillFilter}
              onChange={e => setSelectedSkillFilter(e.target.value)}
              aria-label="Filter by target skill"
              className="bg-transparent text-white font-bold outline-none cursor-pointer"
            >
              <option value="all" className="bg-purple-950 text-white">All Target Skills</option>
              {allSkills.map(sk => (
                <option key={sk} value={sk} className="bg-purple-950 text-white">{sk}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Export feedback toast */}
      {exportNotice && (
        <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs px-4 py-3 rounded-2xl flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-semibold">{exportNotice}</span>
        </div>
      )}

      {/* 2. 4 REPORT NAVIGATION TABS (High-Contrast Segmented Bar) */}
      <div className="p-1.5 bg-surface-container-low dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 rounded-2xl flex items-center gap-2 overflow-x-auto shadow-xs">
        <button
          onClick={() => setActiveReportTab('class-progress')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeReportTab === 'class-progress'
              ? 'bg-[#8b5cf6] text-white shadow-md'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          1. Class Progress & Participation
        </button>
        <button
          onClick={() => setActiveReportTab('skill-gaps')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeReportTab === 'skill-gaps'
              ? 'bg-[#8b5cf6] text-white shadow-md'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          2. Cohort Skill Deficits & Gaps
        </button>
        <button
          onClick={() => setActiveReportTab('results-time')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeReportTab === 'results-time'
              ? 'bg-[#8b5cf6] text-white shadow-md'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          3. Results Over Time
        </button>
        <button
          onClick={() => setActiveReportTab('individual-snapshot')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeReportTab === 'individual-snapshot'
              ? 'bg-[#8b5cf6] text-white shadow-md'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
          }`}
        >
          <Users className="w-4 h-4" />
          4. Individual Student Trajectory
        </button>
      </div>

      {/* ========================================================================= */}
      {/* REPORT 1: Class Progress & Participation */}
      {/* ========================================================================= */}
      {activeReportTab === 'class-progress' && (
        <div className="flex flex-col gap-6">
          {/* Bento summary stat cards (High Contrast) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                  Enrolled Cohort Learners
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold font-mono text-on-surface dark:text-white">
                    {accessibleClasses.reduce((acc, c) => acc + c.studentCount, 0)}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Current records
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">
                Active across {accessibleClasses.length} assigned cohorts
              </p>
            </div>

            <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                  Avg Assignment Completion
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold font-mono text-purple-600 dark:text-purple-400">
                    {Math.round(filteredStudents.reduce((acc, s) => acc + s.assignmentCompletionPct, 0) / (filteredStudents.length || 1))}%
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                    Deadline records
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">
                Across published course milestones
              </p>
            </div>

            <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                  Proctored Assessment Rate
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold font-mono text-blue-600 dark:text-blue-400">
                    {Math.round(filteredStudents.reduce((acc, s) => acc + s.assessmentCompletionPct, 0) / (filteredStudents.length || 1))}%
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                    SEB Verified
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">
                Recorded assessment attempts
              </p>
            </div>

            <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                  Average Career Fit Score
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                    {Math.round(filteredStudents.reduce((acc, s) => acc + s.overallFitPct, 0) / (filteredStudents.length || 1))}%
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Pilot readings
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">
                Pilot curriculum benchmarks
              </p>
            </div>
          </div>

          {/* Cohort Comparative Breakdown Container */}
          <div className="p-6 sm:p-8 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white">
                  Cohort Progress & Completion Comparison
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Evaluating milestones reached, assignment return rates, and active assessment attempts
                </p>
              </div>
              <span className="text-xs px-3 py-1 bg-purple-500/10 text-purple-700 dark:text-purple-300 rounded-full border border-purple-500/20 font-bold self-start sm:self-auto">
                {accessibleClasses.length} Cohorts Active
              </span>
            </div>

            <div className="space-y-4">
              {accessibleClasses.map(cohort => (
                <div 
                  key={cohort.id} 
                  className="p-5 rounded-2xl bg-surface-container-low dark:bg-white/[0.02] border border-outline-variant/20 dark:border-white/5 hover:border-purple-500/40 transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-on-surface dark:text-white">
                          {cohort.code} – {cohort.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface-container-high dark:bg-white/10 text-on-surface-variant dark:text-slate-300 font-mono font-semibold">
                          {cohort.semester} {cohort.year}
                        </span>
                      </div>
                      <span className="text-xs text-on-surface-variant mt-0.5 block">
                        {cohort.department} • <strong>{cohort.studentCount} students enrolled</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-5 text-xs">
                      <div>
                        <span className="text-on-surface-variant block text-[10px] uppercase font-bold font-mono">Avg Career Fit</span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 font-mono text-sm">{cohort.averageFitPct}%</span>
                      </div>
                      <div>
                        <span className="text-on-surface-variant block text-[10px] uppercase font-bold font-mono">Milestone Completion</span>
                        <span className="font-extrabold text-purple-600 dark:text-purple-400 font-mono text-sm">{cohort.completionPct}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Progress bar track */}
                  <div className="space-y-1.5 mt-2">
                    <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                      <span className="font-medium">Course Progress Track</span>
                      <span className="font-mono font-bold text-on-surface dark:text-slate-200">{cohort.completionPct}% reached</span>
                    </div>
                    <div className="h-2.5 w-full bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-purple-600 to-indigo-600 rounded-full transition-all duration-700 shadow-sm" 
                        style={{ width: `${cohort.completionPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REPORT 2: Cohort Skill Deficits & Gaps */}
      {/* ========================================================================= */}
      {activeReportTab === 'skill-gaps' && (
        <div className="flex flex-col gap-6">
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-start gap-3 text-on-surface">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">Curriculum Diagnostic Alert</h4>
              <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                The skill gaps below represent common deficits detected through verified assessments and code probe reviews across your cohort. Consider deploying targeted learning materials or authoring remediation checkpoints.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {skillGapMetrics.map((sk, idx) => (
              <div 
                key={idx} 
                className="p-5 sm:p-6 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm hover:border-purple-500/40 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <h4 className="font-headline font-bold text-base text-on-surface dark:text-white">{sk.name}</h4>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        {sk.affectedStudentsCount} students currently below target benchmark
                      </p>
                    </div>
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                      sk.severity === 'critical'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        : sk.severity === 'moderate'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    }`}>
                      {sk.severity} Deficit ({sk.deficit}%)
                    </span>
                  </div>

                  {/* Benchmark Comparison Meter */}
                  <div className="space-y-2 mt-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-on-surface-variant">
                        Cohort Average: <strong className="text-on-surface dark:text-white font-mono">{sk.averageScore}%</strong>
                      </span>
                      <span className="text-on-surface-variant">
                        Target Standard: <strong className="text-purple-600 dark:text-purple-400 font-mono">{sk.targetScore}%</strong>
                      </span>
                    </div>
                    <div className="relative h-3 w-full bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                      {/* Target marker */}
                      <div 
                        className="absolute top-0 bottom-0 w-1 bg-purple-600 dark:bg-purple-400 z-10" 
                        style={{ left: `${sk.targetScore}%` }} 
                        title={`Target: ${sk.targetScore}%`}
                      />
                      <div 
                        className={`h-full rounded-full transition-all duration-700 ${
                          sk.severity === 'critical' ? 'bg-gradient-to-r from-rose-500 to-amber-500' : 'bg-gradient-to-r from-amber-500 to-emerald-500'
                        }`}
                        style={{ width: `${sk.averageScore}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-outline-variant/20 dark:border-white/5 flex items-center justify-between text-xs">
                  <span className="text-on-surface-variant font-medium">Recommended Action:</span>
                  <span className="font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1 cursor-pointer hover:underline">
                    Assign Practice Lab <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REPORT 3: Results Over Time */}
      {/* ========================================================================= */}
      {activeReportTab === 'results-time' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Grade distribution */}
            <div className="p-6 sm:p-7 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm">
              <h3 className="font-headline font-bold text-base text-on-surface dark:text-white mb-1">
                Score Band Distribution
              </h3>
              <p className="text-xs text-on-surface-variant mb-6">
                Aggregated assignment rubrics and test submissions
              </p>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Exemplary / Tier 1 (90 - 100%)</span>
                    <span className="text-on-surface dark:text-slate-300 font-mono font-semibold">{band(90,101)}% of attempts</span>
                  </div>
                  <div className="h-2.5 w-full bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${band(90,101)}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-blue-600 dark:text-blue-400 font-bold">Proficient / Tier 2 (80 - 89%)</span>
                    <span className="text-on-surface dark:text-slate-300 font-mono font-semibold">{band(80,90)}% of attempts</span>
                  </div>
                  <div className="h-2.5 w-full bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${band(80,90)}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-amber-600 dark:text-amber-400 font-bold">Developing / Tier 3 (70 - 79%)</span>
                    <span className="text-on-surface dark:text-slate-300 font-mono font-semibold">{band(70,80)}% of attempts</span>
                  </div>
                  <div className="h-2.5 w-full bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${band(70,80)}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-rose-600 dark:text-rose-400 font-bold">Needs Support (&lt; 70%)</span>
                    <span className="text-on-surface dark:text-slate-300 font-mono font-semibold">{band(0,70)}% of attempts</span>
                  </div>
                  <div className="h-2.5 w-full bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-rose-500 rounded-full" style={{ width: `${band(0,70)}%` }} />
                  </div>
                </div>
              </div>

              <div className="mt-6 p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-900 dark:text-purple-200 leading-relaxed">
                <span className="font-bold">Proctoring Fidelity Note:</span> Browser events are review signals. No cheating or integrity score is inferred automatically.
              </div>
            </div>

            {/* Assessment Timeline Trends */}
            <div className="lg:col-span-2 p-6 sm:p-7 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm">
              <h3 className="font-headline font-bold text-base text-on-surface dark:text-white mb-1">
                Evaluation Trajectory Over Term
              </h3>
              <p className="text-xs text-on-surface-variant mb-6">
                Historical class performance across milestones
              </p>

              <div className="space-y-3.5">
                {assessments.filter(a=>selectedCohort==='all'||a.classId===selectedCohort).map(a=>({title:a.title,date:a.scheduledDate,avgScore:a.averageScore??null,attendees:a.completedAttempts,status:a.status==='results'?'Completed':'Upcoming'})).map((item, idx) => (
                  <div 
                    key={idx} 
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl bg-surface-container-low dark:bg-white/[0.02] border border-outline-variant/20 dark:border-white/5 hover:border-purple-500/40 gap-3 transition-all"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-on-surface dark:text-white">{item.title}</span>
                        <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                          item.status === 'Completed' || item.status === 'Graded' 
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20' 
                            : 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20'
                        }`}>
                          {item.status}
                        </span>
                      </div>
                      <span className="text-[11px] text-on-surface-variant mt-0.5 block">{item.date} • {item.attendees} submissions evaluated</span>
                    </div>

                    <div className="flex items-center gap-4">
                      {item.avgScore !== null ? (
                        <div className="text-right">
                          <span className="text-on-surface-variant block text-[10px] uppercase font-bold font-mono">Cohort Avg</span>
                          <span className="text-base font-extrabold text-on-surface dark:text-white font-mono">{item.avgScore}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-on-surface-variant italic">Pending execution</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* REPORT 4: Individual Student Trajectory */}
      {/* ========================================================================= */}
      {activeReportTab === 'individual-snapshot' && (
        <div className="p-6 sm:p-8 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="font-headline font-bold text-base text-on-surface dark:text-white">
                Student Readiness Dossier
              </h3>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Export individual readiness data cards including verified Skills Passport hashes and proctored attempts
              </p>
            </div>
            <button
              onClick={handleExportCSV}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Batch Export Dossiers (.csv)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container-high dark:bg-white/5 text-on-surface-variant dark:text-slate-400 font-mono text-[10px] tracking-wider uppercase border-b border-outline-variant/30">
                <tr>
                  <th className="py-3 px-4">Student & ID</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Career Goal</th>
                  <th className="py-3 px-4">Career Fit</th>
                  <th className="py-3 px-4">Assignments</th>
                  <th className="py-3 px-4">Assessments</th>
                  <th className="py-3 px-4">Verified Passport</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20 dark:divide-white/5">
                {filteredStudents.map(student => (
                  <tr key={student.id} className="hover:bg-surface-container-high/40 dark:hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <img 
                          src={student.avatar} 
                          alt={student.name}
                          className="w-7 h-7 rounded-full object-cover border border-purple-500/40"
                        />
                        <div>
                          <span className="font-bold text-on-surface dark:text-white block">{student.name}</span>
                          <span className="text-[10px] text-on-surface-variant font-mono">{student.studentId}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-on-surface dark:text-slate-300 font-mono text-[11px] font-semibold">{student.className}</td>
                    <td className="py-3.5 px-4 text-on-surface dark:text-slate-300">{student.careerGoal}</td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">{student.overallFitPct}%</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                          <div className="h-full bg-purple-600 dark:bg-purple-500 rounded-full" style={{ width: `${student.assignmentCompletionPct}%` }} />
                        </div>
                        <span className="text-[11px] text-on-surface dark:text-slate-300 font-mono font-semibold">{student.assignmentCompletionPct}%</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-600 dark:bg-blue-500 rounded-full" style={{ width: `${student.assessmentCompletionPct}%` }} />
                        </div>
                        <span className="text-[11px] text-on-surface dark:text-slate-300 font-mono font-semibold">{student.assessmentCompletionPct}%</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-500/10 px-2.5 py-1 rounded-md border border-purple-500/20">
                        <Award className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                        {student.passportData.verifiedTier}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={handleExportCSV}
                        className="px-3 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface dark:text-slate-200 border border-outline-variant/30 text-[11px] font-bold transition-all cursor-pointer"
                      >
                        Export
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
