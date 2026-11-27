import { api } from '../../lib/api';
import React, { useState } from 'react';
import { useStaff, ClassCohort } from '../../context/StaffContext';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { useNavigation } from '../../context/NavigationContext';

export const InstitutionClassesPage: React.FC = () => {
  const { classes, staffUser, students, assignments, materials, reload } = useStaff();
  const { setInstitutionTab } = useNavigation();
  const { showToast } = useToast();

  const [selectedClass, setSelectedClass] = useState<ClassCohort | null>(null);
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [selectedStudentEmail, setSelectedStudentEmail] = useState('');
  const [addStudentError, setAddStudentError] = useState('');
  const [addStudentLoading, setAddStudentLoading] = useState(false);

  // Scoped classes
  const scopedClasses = staffUser.role === 'admin'
    ? classes
    : classes.filter((c) => staffUser.assignedClassIds.includes(c.id));

  const classStudents = selectedClass
    ? students.filter((s) => s.classId === selectedClass.id)
    : [];

  const classAssignments = selectedClass
    ? assignments.filter((a) => a.classId === selectedClass.id)
    : [];

  const classMaterials = selectedClass
    ? materials.filter((m) => m.sharedClassIds.includes(selectedClass.id))
    : [];

  return (
    <div className="flex flex-col gap-6 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* 1. TOP HERO BENTO: Classes & Cohorts Command Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-purple-700 via-purple-900 to-[#1e0d3b] text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-purple-200 text-xs font-mono font-bold tracking-wider uppercase border border-white/20">
                Cohort Administration & Velocity
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-purple-200 text-xs font-mono">{scopedClasses.length} Active Teaching Sections</span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight text-white">
              Classes & Cohorts
            </h1>
            <p className="text-sm sm:text-base text-purple-200/90 leading-relaxed">
              {staffUser.role === 'admin'
                ? 'Campus-wide cohort directory with teacher allocations, syllabus tracking, and curriculum readiness velocity.'
                : 'Authorized teaching sections and course cohort velocity. Track milestone completion and skill deficits.'}
            </p>
          </div>

          {staffUser.role === 'admin' && (
            <button
              onClick={async()=>{const name=window.prompt('Class name');if(!name)return;const code=window.prompt('Class code');if(!code)return;try{await api('/classes',{method:'POST',body:JSON.stringify({name,code})});await reload();}catch(e){window.alert((e as Error).message);}}}
              className="px-5 py-3 rounded-full bg-white text-purple-950 font-bold text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer self-start md:self-auto shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>Create Class Cohort</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Classes Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {scopedClasses.map((cls) => (
          <div
            key={cls.id}
            onClick={() => setSelectedClass(cls)}
            className="p-6 rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 shadow-xs hover:border-purple-600/50 transition-all flex flex-col justify-between gap-5 cursor-pointer group"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300 font-mono text-xs font-bold">
                  {cls.code}
                </span>
                <span className="text-[11px] font-mono text-on-surface-variant">
                  {cls.semester} {cls.year}
                </span>
              </div>

              <div>
                <h3 className="font-display font-bold text-base text-on-surface group-hover:text-purple-600 transition-colors">
                  {cls.name}
                </h3>
                <span className="text-xs text-on-surface-variant">{cls.department}</span>
              </div>

              {/* Common Skill Gaps Pills */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant/80 block">
                  Identified Cohort Skill Gaps:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {cls.commonSkillGaps.map((gap, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-0.5 rounded-lg bg-surface-container text-on-surface text-[10px] font-medium border border-outline-variant/30"
                    >
                      {gap}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-outline-variant/15">
              <div className="flex items-center justify-between text-xs">
                <span className="text-on-surface-variant font-medium">Curriculum Completion</span>
                <span className="font-mono font-bold text-emerald-500">{cls.completionPct}%</span>
              </div>

              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                <div className="h-full bg-purple-600 rounded-full" style={{ width: `${cls.completionPct}%` }} />
              </div>

              <div className="flex items-center justify-between text-xs text-on-surface-variant font-mono">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-primary">groups</span>
                  <span>{cls.studentCount} Students</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-amber-500">assignment</span>
                  <span>{cls.activeAssignmentsCount} Active Tasks</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Class Cohort Detail Modal */}
      <ModalPortal isOpen={Boolean(selectedClass)} onClose={() => setSelectedClass(null)}>
        {selectedClass && (
          <div className="w-full max-w-4xl max-h-[90vh] bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 shadow-2xl overflow-hidden flex flex-col">
            {/* Header */}
            <div className="p-6 border-b border-outline-variant/20 bg-surface-container-low/60 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    {selectedClass.code}
                  </span>
                  <span className="text-xs font-mono text-on-surface-variant">
                    {selectedClass.semester} {selectedClass.year} · {selectedClass.department}
                  </span>
                </div>
                <h2 className="font-display font-bold text-xl text-on-surface mt-1">{selectedClass.name}</h2>
              </div>
              <button
                onClick={() => setSelectedClass(null)}
                className="w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Roster & Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                  <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">
                    Student Enrollment
                  </span>
                  <span className="font-mono text-2xl font-bold text-on-surface mt-1 block">
                    {selectedClass.studentCount} Learners
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                  <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">
                    Cohort Average Fit
                  </span>
                  <span className="font-mono text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1 block">
                    {selectedClass.averageFitPct}% Match
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                  <span className="text-[10px] font-mono uppercase text-on-surface-variant font-bold block">
                    Curriculum Progress
                  </span>
                  <span className="font-mono text-2xl font-bold text-emerald-500 mt-1 block">
                    {selectedClass.completionPct}% Complete
                  </span>
                </div>
              </div>

              {/* Student Roster Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-on-surface">Enrolled Students ({classStudents.length})</h3>
                  <button
                    onClick={() => {
                      setSelectedStudentEmail('');
                      setAddStudentError('');
                      setIsAddStudentOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-white font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <span className="material-symbols-outlined text-[16px]">person_add</span>
                    <span>Add Student to Class</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {classStudents.map((stu) => (
                    <div
                      key={stu.id}
                      className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <img src={stu.avatar} alt={stu.name} className="w-8 h-8 rounded-full object-cover" />
                        <div>
                          <span className="font-bold text-on-surface block">{stu.name}</span>
                          <span className="text-[11px] text-on-surface-variant">{stu.careerGoal}</span>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-primary">{stu.overallFitPct}% Fit</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shared Learning Materials for Class */}
              <div className="space-y-3">
                <h3 className="font-bold text-sm text-on-surface">Assigned Curriculum & Materials ({classMaterials.length})</h3>
                {classMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[20px]">
                        menu_book
                      </span>
                      <div>
                        <span className="font-bold text-on-surface block">{mat.title}</span>
                        <span className="text-[11px] text-on-surface-variant">
                          {mat.format.toUpperCase()} · Target: {mat.targetSkill} · {mat.estimatedEffort}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs text-on-surface-variant font-mono">{mat.downloadsCount} downloads</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/60 flex items-center justify-between">
              <button
                onClick={() => setSelectedClass(null)}
                className="px-5 py-2 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
              >
                Close Cohort
              </button>
              <button
                onClick={() => {
                  setSelectedClass(null);
                  setInstitutionTab('assignments');
                }}
                className="px-4 py-2 rounded-full bg-purple-600 text-white text-xs font-semibold shadow-xs cursor-pointer"
              >
                Create Assignment for Class
              </button>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Add Student To Class Modal */}
      <ModalPortal isOpen={isAddStudentOpen} onClose={() => setIsAddStudentOpen(false)}>
        {isAddStudentOpen && selectedClass && (
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121215] rounded-[32px] border border-outline-variant/30 shadow-2xl p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">person_add</span>
                </span>
                <div>
                  <h3 className="font-headline font-bold text-lg text-on-surface">Add Student to Cohort</h3>
                  <span className="text-xs text-on-surface-variant">{selectedClass.name} ({selectedClass.code})</span>
                </div>
              </div>
              <button
                onClick={() => setIsAddStudentOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {addStudentError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium">
                {addStudentError}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <label className="text-xs font-bold text-on-surface">Select from Enrolled Students</label>
              <div className="max-h-48 overflow-y-auto space-y-1.5 p-1 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                {students.length === 0 ? (
                  <p className="text-xs text-on-surface-variant p-3 text-center">No enrolled students in institution yet.</p>
                ) : (
                  students
                    .map((stu) => {
                      const isAlreadyIn = classStudents.some(cs => cs.id === stu.id);
                      return (
                        <div
                          key={stu.id}
                          onClick={() => {
                            if (!isAlreadyIn) setSelectedStudentEmail(stu.email);
                          }}
                          className={`p-2.5 rounded-xl flex items-center justify-between text-xs transition-colors ${
                            selectedStudentEmail === stu.email
                              ? 'bg-purple-600/15 border border-purple-600/30 text-on-surface'
                              : isAlreadyIn
                              ? 'opacity-50 cursor-not-allowed bg-transparent'
                              : 'cursor-pointer hover:bg-surface-container text-on-surface'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <img src={stu.avatar} alt={stu.name} className="w-7 h-7 rounded-full object-cover" />
                            <div>
                              <span className="font-bold block">{stu.name}</span>
                              <span className="text-[11px] text-on-surface-variant">{stu.email}</span>
                            </div>
                          </div>
                          {isAlreadyIn ? (
                            <span className="text-[10px] font-mono text-emerald-500 font-bold uppercase">Enrolled</span>
                          ) : (
                            <span className="text-[10px] font-mono text-primary font-bold">{stu.careerGoal || 'Learner'}</span>
                          )}
                        </div>
                      );
                    })
                )}
              </div>

              <div className="flex flex-col gap-1.5 pt-2">
                <label className="text-xs font-bold text-on-surface">Or enter student email directly</label>
                <input
                  type="email"
                  value={selectedStudentEmail}
                  onChange={(e) => setSelectedStudentEmail(e.target.value)}
                  placeholder="student@institution.edu"
                  className="px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant/20">
              <button
                type="button"
                onClick={() => setIsAddStudentOpen(false)}
                className="px-4 py-2 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedStudentEmail.trim() || addStudentLoading}
                onClick={async () => {
                  if (!selectedStudentEmail.trim()) return;
                  setAddStudentLoading(true);
                  setAddStudentError('');
                  try {
                    await api(`/classes/${selectedClass.id}/members`, {
                      method: 'POST',
                      body: JSON.stringify({ email: selectedStudentEmail.trim().toLowerCase() }),
                    });
                    await reload();
                    setIsAddStudentOpen(false);
                    setSelectedStudentEmail('');
                    showToast('Student added to class cohort successfully!');
                  } catch (e) {
                    setAddStudentError((e as Error).message);
                  } finally {
                    setAddStudentLoading(false);
                  }
                }}
                className="px-5 py-2 rounded-full bg-purple-600 text-white text-xs font-semibold shadow hover:bg-purple-700 disabled:opacity-50 transition-all cursor-pointer"
              >
                {addStudentLoading ? 'Adding...' : 'Add to Class'}
              </button>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
