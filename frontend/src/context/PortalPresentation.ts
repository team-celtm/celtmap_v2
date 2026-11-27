import { useLearner } from './LearnerContext';
import { useAuth } from './AuthContext';
import { useStaff } from './StaffContext';
import type { Course, ScheduleEvent } from '../types';

export function usePortalPresentation() {
  const {data}=useLearner();
  const {user}=useAuth();
  const {assignments}=useStaff();
  const USER_PROFILE={name:user?.name??'Student',handle:user?.email?.split('@')[0]??'',email:user?.email??'',id:user?.id??'',avatar:user?.avatar||'/avatars/avatar-1.png',role:user?.role??'student',institution:data?.institution??'',bio:'',degree:'',year:'',location:'',phone:''};
  const COURSES_DATA:Course[]=(data?.practice??[]).map((p,i)=>{
    const isReviewed = (data?.practiceSubmissions??[]).some(s => s.exercise_id === p.id && s.status === 'reviewed');
    const isRoadmapDone = data?.roadmapProgress.some(r => r.exercise_id === p.id && r.status === 'done');
    const done = Boolean(isReviewed || isRoadmapDone);
    const isSubmitted = (data?.practiceSubmissions??[]).some(s => s.exercise_id === p.id);
    const progressPct = done ? 100 : (isSubmitted ? 60 : 0);
    return {id:p.id,code:`P${i+1}`,title:p.title,category:p.dimension,instructor:p.sample_key?'CELTM sample':'Institution',rating:0,enrolledCount:0,progress:progressPct,totalHours:`${p.estimated_minutes} min`,remainingTime:done?'Completed':`${p.estimated_minutes} min`,nextLesson:p.title,status:done?'completed':(isSubmitted?'in-progress':'available'),description:p.description,modulesCount:p.rubric.length,difficulty:'Beginner',tags:[p.dimension],image:'',syllabus:[{unit:'Practice',title:p.title,lessons:p.rubric.map((r,j)=>({id:`${p.id}-${j}`,title:r,duration:'',completed:done}))}]};
  });
  const realAssignmentEvents: ScheduleEvent[] = assignments
    .filter((a) => a.status !== 'draft' && Boolean(a.dueDate) && !isNaN(Date.parse(a.dueDate)))
    .map((a) => {
      const dt = new Date(a.dueDate);
      return {
        id: a.id,
        time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        title: a.title,
        type: 'Assignment deadline',
        color: 'primary' as const,
        location: a.className || 'Institution workspace',
        instructor: a.className || 'Faculty Coursework',
        date: dt.toISOString(),
      };
    });

  const realAttemptEvents: ScheduleEvent[] = (data?.attempts ?? [])
    .filter((a) => a.status === 'in_progress' && Boolean(a.deadline) && !isNaN(Date.parse(a.deadline)))
    .map((a) => {
      const dt = new Date(a.deadline);
      return {
        id: a.id,
        time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        title: a.title,
        type: 'Assessment deadline',
        color: 'secondary' as const,
        location: 'Assessment Checkpoint',
        instructor: 'CELTM Engine',
        date: dt.toISOString(),
      };
    });

  const realAssessmentEvents: ScheduleEvent[] = (data?.assessments ?? [])
    .filter((a) => Boolean((a as any).closes_at) && !isNaN(Date.parse((a as any).closes_at)))
    .map((a) => {
      const dt = new Date((a as any).closes_at);
      return {
        id: `asmt-${a.id}`,
        time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        title: a.title,
        type: 'Assessment Checkpoint',
        color: 'secondary' as const,
        location: a.dimension,
        instructor: a.sample_key ? 'CELTM Benchmark' : (data?.institution || 'Institution Assessment'),
        date: dt.toISOString(),
      };
    });

  const realPracticeEvents: ScheduleEvent[] = (data?.practiceSubmissions ?? [])
    .filter((p) => Boolean(p.created_at) && !isNaN(Date.parse(p.created_at)))
    .map((p) => {
      const dt = new Date(p.created_at);
      const ex = data?.practice.find((e) => e.id === p.exercise_id);
      return {
        id: `prac-${p.id}`,
        time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        title: p.title || ex?.title || 'Practice Submission',
        type: p.status === 'reviewed' ? 'Practice Reviewed' : 'Practice Submission',
        color: 'primary' as const,
        location: ex?.dimension ? `${ex.dimension.toUpperCase()} Lab` : 'Practice Workspace',
        instructor: p.status === 'reviewed' ? 'Faculty Reviewed' : 'Awaiting Review',
        date: dt.toISOString(),
      };
    });

  const realCompletedAttemptEvents: ScheduleEvent[] = (data?.attempts ?? [])
    .filter((a) => a.status === 'completed' && Boolean(a.submitted_at) && !isNaN(Date.parse(a.submitted_at!)))
    .map((a) => {
      const dt = new Date(a.submitted_at!);
      const asmt = data?.assessments.find((x) => x.id === a.assessment_id);
      return {
        id: `att-comp-${a.id}`,
        time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        title: a.title,
        type: 'Assessment Completed',
        color: 'secondary' as const,
        location: asmt?.dimension ? asmt.dimension.toUpperCase() : 'Institutional CBT',
        instructor: a.score != null ? `Score: ${a.score}%` : 'Audited',
        date: dt.toISOString(),
      };
    });

  const SCHEDULE_EVENTS: ScheduleEvent[] = [
    ...realAssignmentEvents,
    ...realAttemptEvents,
    ...realAssessmentEvents,
    ...realPracticeEvents,
    ...realCompletedAttemptEvents,
  ].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  return {USER_PROFILE,COURSES_DATA,SCHEDULE_EVENTS};
}
export const PREDEFINED_AVATARS=[{id:'zian',name:'Zian',url:'/avatars/avatar-1.png'},{id:'maya',name:'Maya',url:'/avatars/avatar-2.png'},{id:'marcus',name:'Marcus',url:'/avatars/avatar-3.png'},{id:'priya',name:'Priya',url:'/avatars/avatar-4.png'},{id:'jordan',name:'Jordan',url:'/avatars/avatar-5.png'}];
