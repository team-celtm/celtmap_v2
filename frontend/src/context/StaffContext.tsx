import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {api} from '../lib/api';
import {useAuth} from './AuthContext';
import {roundTo} from '../lib/format';

export type StaffRole = 'teacher' | 'admin';

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  title: string;
  department: string;
  avatar: string;
  assignedClassIds: string[];
}

export interface ClassCohort {
  id: string;
  code: string;
  name: string;
  department: string;
  semester: string;
  year: number;
  assignedTeacherIds: string[];
  studentCount: number;
  averageFitPct: number;
  activeAssignmentsCount: number;
  upcomingAssessmentsCount: number;
  commonSkillGaps: string[];
  completionPct: number;
}

export interface StudentProfileData {
  id: string;
  studentId: string;
  name: string;
  email: string;
  classId: string;
  className: string;
  department: string;
  careerGoal: string;
  avatar: string;
  assignmentCompletionPct: number;
  assessmentCompletionPct: number;
  overallFitPct: number;
  latestActivity: string;
  latestActivityTime: string;
  status: 'on-track' | 'needs-attention' | 'needs-support' | 'exemplary';
  supportReason?: string;
  demonstratedSkills: { name: string; score: number; target: number }[];
  priorityGaps: string[];
  nextRecommendedAction: string;
  passportData: {
    passportNumber: string;
    issueDate: string;
    verifiedTier: string;
    dpdpCompliant: boolean;
    hash: string;
    proctoredHours: number;
  };
}

export interface AssignmentItem {
  id: string;
  title: string;
  classId: string;
  className: string;
  instructions: string;
  dueDate: string;
  latePolicy: string;
  relevantSkills: string[];
  submissionFormat: 'file' | 'link' | 'text' | 'notebook';
  maxScore: number;
  status: 'draft' | 'published' | 'to-review' | 'completed';
  submissionsCount: number;
  gradedCount: number;
  totalStudents: number;
  resubmissionAllowed: boolean;
  modelAnswer?: string;
  isAssessment?: boolean;
  requiresSeb?: boolean;
  fileIds?: string[];
  rubric: { criterion: string; maxPts: number; description: string; skillId?: string }[];
  attachments?: { name: string; size: string; type: string }[];
}

export interface StudentSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  studentId: string;
  studentName: string;
  studentAvatar: string;
  classId: string;
  className: string;
  submittedAt: string;
  version: number;
  submissionType: 'file' | 'link' | 'text' | 'notebook';
  submissionContent: string;
  submissionUrl?: string;
  fileName?: string;
  fileSize?: string;
  submissionStatus: 'submitted' | 'late' | 'resubmitted';
  gradingStatus: 'pending' | 'graded' | 'returned-for-revision';
  criterionScores: Record<string, number>;
  totalScore?: number;
  feedback?: string;
  evaluatorName?: string;
  evaluatedAt?: string;
  isLatest?: boolean;
  aiScore?: number;
  aiFeedback?: string;
  aiProbability?: number;
  scoreDeviation?: number;
  concordanceStatus?: 'pending' | 'validated' | 'flagged_discrepancy';
  biasFlagDirection?: 'none' | 'teacher_lenient' | 'teacher_harsh' | 'ai_divergent';
  plagiarismReport?: any;
}

export interface AssessmentItem {
  opensAt?: string;closesAt?:string;difficulty?:string;
  id: string;
  title: string;
  code: string;
  classId: string;
  className: string;
  status: 'scheduled' | 'live' | 'to-review' | 'results';
  skills: string[];
  questionCount: number;
  durationMinutes: number;
  scheduledDate: string;
  scheduledTime: string;
  attemptsAllowed: number;
  proctoringMode: 'standard-browser' | 'seb-required';
  sebReadyCount?: number;
  totalEligible: number;
  completedAttempts: number;
  averageScore?: number;
  feedbackReleased: boolean;
  instructions: string;
}

export interface LiveAssessmentAttempt {
  id: string;
  assessmentId: string;
  assessmentTitle?: string;
  format?: 'cbt' | 'abl';
  submissionMode?: 'verbal' | 'written' | 'cbt';
  studentId: string;
  studentName: string;
  studentAvatar: string;
  status: 'not-started' | 'in-progress' | 'submitted' | 'interrupted' | 'completed';
  lastPingSecondsAgo: number;
  answersSaved: number;
  totalQuestions: number;
  remainingMinutes: number;
  integrityEvents: { timestamp: string; event: string; severity: 'info' | 'warning' | 'alert'; resolved: boolean }[];
  timeExtendedMinutes: number;
  extensionReason?: string;
  score?: number | null;
  aiBenchmarkScore?: number;
  submissionContent?: string;
  transcript?: string;
  responses?: any[];
  plagiarismReport?: any;
  teacherScore?: number | null;
  teacherFeedback?: string;
  isCompliantSeb?: boolean;
}

export interface LearningMaterialItem {
  id: string;
  title: string;
  format: 'pdf' | 'notebook' | 'link' | 'slides' | 'video';
  targetSkill: string;
  topic: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedEffort: string;
  sharedClassIds: string[];
  url?: string;
  fileSize?: string;
  fileId?: string;
  addedDate: string;
  authorName: string;
  downloadsCount: number;
}

export interface TeacherRecommendation {
  id: string;
  studentId: string;
  studentName: string;
  studentAvatar: string;
  classId: string;
  className: string;
  identifiedGap: string;
  reason: string;
  materialId: string;
  materialTitle: string;
  materialFormat: string;
  targetSkill: string;
  status: 'pending' | 'approved' | 'dismissed';
  submissionId?: string;
  submissionVersion?: number;
}

export interface QuestionBankItem {
  id: string;
  stem: string;
  context: string;
  skill: string;
  topic: string;
  dimension?: string;
  questionType?: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  type: 'multiple-choice' | 'code-probe' | 'design';
  status: 'draft' | 'needs-review' | 'approved' | 'retired';
  author: string;
  approver?: string;
  version: number;
  usageCount: number;
  duplicateScore: number; // 0-100%
  reportedIssuesCount: number;
  options: { text: string; calibrationScore: number; feedback: string }[];
  explanation: string;
  createdDate: string;
}

export interface CustomQuestionInput {
  stem: string;
  questionType: string;
  options?: string[];
  correctAnswer: number | string;
  explanation?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard' | 'Balanced';
  dimension?: string;
  oralWrittenReady?: boolean;
  readTimeSeconds?: number;
  verbalTimeSeconds?: number;
  targetCareer?: string;
}

interface StaffContextType {
  portal: any;
  loadStudentProfile: (id:string)=>Promise<StudentProfileData>;
  createAssessment: (body:Omit<AssessmentItem,'id'|'completedAttempts'|'feedbackReleased'> & {sebKey?:string; customQuestions?: CustomQuestionInput[]; questionIds?: string[]})=>Promise<void>;
  grantTimeExtension:(id:string,minutes:number,reason:string)=>Promise<void>;
  releaseAssessmentFeedback:(id:string)=>Promise<void>;
  addQuestion:(body:Omit<QuestionBankItem,'id'|'usageCount'|'duplicateScore'|'reportedIssuesCount'|'createdDate'>)=>Promise<void>;
  feedQuestion: (question: CustomQuestionInput) => Promise<{ ok: boolean; questionId: string; isAblReady: boolean }>;
  executeQuestionSql: (sqlText: string) => Promise<{ ok: boolean; message: string; rowCount?: number }>;
  updateQuestionStatus:(id:string,status:QuestionBankItem['status'])=>Promise<void>;

  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  skills: {id:string;name:string}[];
  institutionName: string;
  staffUser: StaffMember;
  classes: ClassCohort[];
  students: StudentProfileData[];
  assignments: AssignmentItem[];
  submissions: StudentSubmission[];
  assessments: AssessmentItem[];
  liveAttempts: LiveAssessmentAttempt[];
  materials: LearningMaterialItem[];
  recommendations: TeacherRecommendation[];
  questions: QuestionBankItem[];
  
  // Interactive Actions
  gradeSubmission: (
    submissionId: string,
    criterionScores: Record<string, number>,
    totalScore: number,
    feedback: string,
    returnForRevision?: boolean
  ) => Promise<void>;
  submitStudentAssignment: (
    assignmentId: string,
    submissionType: 'file' | 'link' | 'text' | 'notebook',
    submissionContent: string,
    submissionUrl?: string,
    fileName?: string,
    fileId?: string,
    requestId?: string
  ) => Promise<void>;
  createAssignment: (newAssignment: Omit<AssignmentItem, 'id' | 'submissionsCount' | 'gradedCount'> & { customQuestions?: CustomQuestionInput[]; questionIds?: string[] }) => Promise<void>;
  addLearningMaterial: (newMaterial: Omit<LearningMaterialItem, 'id' | 'downloadsCount' | 'addedDate'>) => Promise<void>;
  approveRecommendation: (recId: string) => void;
  dismissRecommendation: (recId: string) => void;
  replaceRecommendation: (recId: string, newMaterialId: string) => void;
  gradeAttempt: (
    attemptId: string,
    score: number,
    feedback: string,
    attemptType?: 'cbt' | 'abl'
  ) => Promise<void>;
}


const StaffContext = createContext<StaffContextType | undefined>(undefined);
const empty = {classes:[],students:[],assignments:[],submissions:[],assessments:[],liveAttempts:[],materials:[],recommendations:[],questions:[],skills:[],institutionName:''};
type Workspace = Pick<StaffContextType,'classes'|'students'|'assignments'|'submissions'|'assessments'|'liveAttempts'|'materials'|'recommendations'|'questions'|'skills'|'institutionName'>;
export const StaffProvider: React.FC<{children:React.ReactNode}> = ({children}) => {
  const {user}=useAuth();
  const currentUserId=useRef(user?.id);currentUserId.current=user?.id;
  const [data,setData]=useState<Workspace>(empty);
  const [portal,setPortal]=useState<any>(null);
  const pending=useRef<Promise<void>|null>(null);const pendingUser=useRef<string | undefined>(undefined);
  const [error,setError]=useState('');const [loading,setLoading]=useState(false);
  const reload=useCallback(async()=>{
    if(!user){setData(empty);setPortal(null);return;}
    if(pending.current&&pendingUser.current===user.id)return pending.current;
    pendingUser.current=user.id;
    const request=(async()=>{
      setLoading(true);
      try {
        const [result,extra]=await Promise.all([api<Workspace>('/workspace'),user.role==='student'?Promise.resolve(null):api<any>('/staff/portal')]);
        if(currentUserId.current!==user.id)return;
        if(extra){
          const names=extra.dimensions as Record<string,string>;
          result.questions=extra.questions.map((q:any)=>({id:q.id,stem:q.stem,context:q.provenance,skill:names[q.dimension]||q.dimension,topic:q.dimension,difficulty:q.difficulty,type:'multiple-choice',status:q.status==='reviewed'?'needs-review':q.status,author:q.sample_key?'CELTM sample':q.created_by,approver:q.reviewer_id,version:q.version,usageCount:0,duplicateScore:0,reportedIssuesCount:0,options:q.options.map((text:string,i:number)=>({text,calibrationScore:q.answer_key.index===i?100:0,feedback:q.explanation})),explanation:q.explanation,createdDate:q.created_at}));
          result.assessments=extra.assessments.map((a:any)=>{
            const attempts=extra.attempts.filter((t:any)=>t.assessment_id===a.id);const completed=attempts.filter((t:any)=>t.status!=='in_progress');
            return {id:a.id,title:a.title,code:a.sample_key?'Sample':a.id.slice(0,8),classId:a.class_id||'',className:result.classes.find(c=>c.id===a.class_id)?.name||'Shared curriculum',status:attempts.some((t:any)=>t.status==='in_progress')?'live':completed.length?(a.feedback_released?'results':'to-review'):'scheduled',skills:[names[a.dimension]||a.dimension],questionCount:a.question_count,durationMinutes:a.duration_minutes,scheduledDate:'Available',scheduledTime:'Server timed',attemptsAllowed:a.attempt_limit,proctoringMode:a.mode==='seb'?'seb-required':'standard-browser',totalEligible:result.classes.find(c=>c.id===a.class_id)?.studentCount||0,completedAttempts:completed.length,averageScore:completed.length?completed.reduce((n:number,t:any)=>n+Number(t.score),0)/completed.length:undefined,feedbackReleased:a.feedback_released,instructions:a.description};
          });
          const cbtLive: LiveAssessmentAttempt[] = extra.attempts.map((t: any) => {
            const teacherGradeEvent = (t.events || []).slice().reverse().find((e: any) => e.kind === 'teacher_grade');
            const isCompleted = t.status === 'completed' || Boolean(teacherGradeEvent);
            return {
              id: t.id,
              assessmentId: t.assessment_id,
              assessmentTitle: t.title || 'Adaptive Decision Probe',
              format: 'cbt',
              submissionMode: 'cbt',
              studentId: t.student_id,
              studentName: t.student_name,
              studentAvatar: '/avatars/avatar-1.png',
              status: isCompleted ? 'completed' : (t.status === 'in_progress' ? 'in-progress' : 'submitted'),
              lastPingSecondsAgo: 0,
              answersSaved: t.answers_saved,
              totalQuestions: t.question_count,
              remainingMinutes: Math.max(0, Math.ceil((Date.parse(t.deadline) - Date.now()) / 60000)),
              integrityEvents: (t.events || []).map((e: any) => ({ timestamp: e.at, event: e.kind, severity: 'info', resolved: false })),
              timeExtendedMinutes: (t.events || []).filter((e: any) => e.kind === 'extension').reduce((n: number, e: any) => n + (e.minutes || 0), 0),
              score: t.score != null ? Number(t.score) : null,
              aiBenchmarkScore: t.score != null ? Number(t.score) : 82,
              teacherScore: teacherGradeEvent?.score != null ? Number(teacherGradeEvent.score) : (t.score != null ? Number(t.score) : null),
              teacherFeedback: teacherGradeEvent?.feedback || '',
              isCompliantSeb: t.mode === 'seb',
            };
          });

          const ablLive: LiveAssessmentAttempt[] = (extra.ablAttempts || []).map((t: any) => {
            const isWritten = (t.responses || []).some((r: any) => r.submission_mode === 'written');
            const isCompleted = Boolean(t.teacher_evaluated) || (t.teacher_score != null) || (Boolean(t.feedback_summary) && t.status === 'completed');
            const finalTeacherScore = t.teacher_score != null ? Number(t.teacher_score) : (t.total_score != null ? Number(t.total_score) : null);
            return {
              id: t.id,
              assessmentId: 'abl',
              assessmentTitle: `${t.career_name} (${isWritten ? 'CELTM Write' : 'Oral Defense'})`,
              format: 'abl',
              submissionMode: isWritten ? 'written' : 'verbal',
              studentId: t.student_id,
              studentName: t.student_name,
              studentAvatar: '/avatars/avatar-1.png',
              status: isCompleted ? 'completed' : (t.status === 'in_progress' ? 'in-progress' : 'submitted'),
              lastPingSecondsAgo: 0,
              answersSaved: (t.responses || []).length,
              totalQuestions: t.question_count || 3,
              remainingMinutes: 0,
              integrityEvents: [],
              timeExtendedMinutes: 0,
              score: t.total_score != null ? Number(t.total_score) : null,
              aiBenchmarkScore: t.total_score != null ? Number(t.total_score) : 84,
              submissionContent: (t.responses || []).map((r: any) => `[Scenario: ${r.title || r.scenario_id}]\n${r.transcript || ''}`).join('\n\n'),
              responses: t.responses || [],
              plagiarismReport: t.responses?.[0]?.plagiarism_report,
              teacherScore: finalTeacherScore,
              teacherFeedback: t.teacher_feedback || t.feedback_summary || '',
              isCompliantSeb: true,
            };
          });

          result.liveAttempts = [...ablLive, ...cbtLive];
          const known=new Set(result.students.map(s=>s.id));
          for(const student of extra.students){if(known.has(student.id))continue;result.students.push({id:student.id,studentId:student.id.slice(0,8),name:student.name,email:student.email,classId:'',className:'Institution workspace',department:result.institutionName,careerGoal:student.career_goal,avatar:'/avatars/avatar-1.png',assignmentCompletionPct:0,assessmentCompletionPct:0,overallFitPct:0,latestActivity:student.onboarding_completed_at?'Evidence added':'Onboarding pending',latestActivityTime:student.onboarding_completed_at||'',status:'on-track',demonstratedSkills:[],priorityGaps:[],nextRecommendedAction:'Open profile to load capability readings.',passportData:{passportNumber:student.id,issueDate:student.onboarding_completed_at||'',verifiedTier:'Pilot record',dpdpCompliant:false,hash:'Not issued',proctoredHours:0}});}
        }
        if(extra){
          for(const student of result.students){const reading=extra.students.find((s:any)=>s.id===student.id);if(reading){student.overallFitPct=reading.fit??0;student.demonstratedSkills=reading.dimensions.map((d:any)=>({name:d.name,score:roundTo(d.score??d.provisional,3),target:roundTo(d.target,3)}));student.priorityGaps=reading.dimensions.filter((d:any)=>roundTo(d.gap,3)>0).map((d:any)=>d.name);}}
          for(const cohort of result.classes){const members=result.students.filter(s=>s.classId===cohort.id);cohort.averageFitPct=members.length?Math.round(members.reduce((n,s)=>n+s.overallFitPct,0)/members.length):0;}
        }
        // Present practice reviews in the existing assignment review layout.
        if (extra) {
          const latest = new Set<string>();
          for (const submission of extra.practiceSubmissions) {
            const key = `${submission.student_id}:${submission.exercise_id}`;
            if (latest.has(key)) continue;
            latest.add(key);
            const student = result.students.find(s => s.id === submission.student_id);
            const assignmentId = `practice:${submission.id}`;
            const classId = student?.classId || '';
            const graded = submission.status === 'reviewed';
            result.assignments.push({id:assignmentId,title:submission.title,classId,className:student?.className || 'Practice',instructions:submission.rubric.join('\n'),dueDate:'',latePolicy:'accept',relevantSkills:[],submissionFormat:'text',maxScore:100,status:graded?'completed':'published',submissionsCount:1,gradedCount:graded?1:0,totalStudents:1,resubmissionAllowed:true,rubric:[{criterion:'Demonstrated understanding',maxPts:100,description:submission.rubric.join(' ')}]});
            result.submissions.push({id:submission.id,assignmentId,assignmentTitle:submission.title,studentId:submission.student_id,studentName:submission.student_name,studentAvatar:student?.avatar || '/avatars/avatar-1.png',classId,className:student?.className || 'Practice',submittedAt:submission.created_at,version:1,submissionType:'text',submissionContent:submission.body,submissionUrl:submission.url,submissionStatus:'submitted',gradingStatus:graded?'graded':submission.status==='revision_requested'?'returned-for-revision':'pending',criterionScores:{'Demonstrated understanding':submission.score || 0},totalScore:submission.score,feedback:submission.feedback,isLatest:true});
          }
        }
        setData(result);setPortal(extra);setError('');
      }catch(e){if(currentUserId.current===user.id)setError(e instanceof Error?e.message:'Unable to load workspace');throw e;}
      finally{if(currentUserId.current===user.id)setLoading(false);if(pendingUser.current===user.id)pending.current=null;}
    })();pending.current=request;return request;
  },[user?.id,user?.role]);
  useEffect(()=>{setData(empty);void reload().catch(()=>{});},[reload]);
  const mutate=async <T = any>(path:string,body:unknown): Promise<T> =>{try {const result = await api<T>(path,{method:'POST',body:JSON.stringify(body)});await reload().catch(()=>{setError('Saved successfully. Refresh to load the updated dashboard.');});return result;}catch(e){setError(e instanceof Error?e.message:'Request failed');throw e;}};
  const decide=(id:string,status:'approved'|'dismissed',materialId?:string)=>{void mutate(`/recommendations/${id}/decision`,{status,materialId}).catch(()=>{});};
  const staffUser:StaffMember={id:user?.id||'',name:user?.name||'',email:user?.email||'',role:user?.role==='admin'?'admin':'teacher',title:user?.role||'',department:data.institutionName,avatar:user?.avatar||'/avatars/avatar-1.png',assignedClassIds:data.classes.map(c=>c.id)};
  return <StaffContext.Provider value={{...data,portal,staffUser,loading,error,reload,
    loadStudentProfile:async(id)=>{const d=await api<any>(`/staff/students/${id}`);const base=data.students.find(s=>s.id===id)!;return {...base,overallFitPct:d.fit??0,careerGoal:d.profile.career_goal,demonstratedSkills:d.dimensions.map((r:any)=>({name:r.name,score:roundTo(r.score??r.provisional,3),target:roundTo(r.target,3)})),priorityGaps:d.dimensions.filter((r:any)=>roundTo(r.gap,3)>0).sort((a:any,b:any)=>b.gap-a.gap).map((r:any)=>r.name),passportData:{...base.passportData,passportNumber:d.profile.id,verifiedTier:'Pilot record',hash:'Not issued'}};},
    createAssessment: async (body) => {
      const dimension =
        Object.entries(portal?.dimensions ?? {}).find(
          ([id, name]) => body.skills.includes(id) || body.skills.includes(name as string)
        )?.[0] || body.skills[0] || 'sys';
      const customList = body.customQuestions || [];
      const questions = (portal?.questions || []).filter(
        (q: any) => q.status === 'approved' && q.dimension === dimension
      );
      if (customList.length === 0 && questions.length < body.questionCount) {
        throw new Error(`Only ${questions.length} approved questions available for this dimension.`);
      }
      const poolQuestionIds =
        body.questionIds && body.questionIds.length > 0
          ? body.questionIds
          : customList.length === 0 ? questions.slice(0, body.questionCount).map((q: any) => q.id) : [];

      await mutate('/staff/assessments', {
        title: body.title,
        description: body.instructions,
        classId: body.classId,
        dimension,
        questionIds: poolQuestionIds,
        customQuestions: customList,
        questionsPerAttempt: (customList.length + (body.questionIds?.length || 0)) > 0 ? (customList.length + (body.questionIds?.length || 0)) : body.questionCount,
        opensAt: body.opensAt,
        closesAt: body.closesAt,
        difficulty: body.difficulty || 'Balanced',
        durationMinutes: body.durationMinutes,
        attemptLimit: body.attemptsAllowed,
        mode: body.proctoringMode === 'seb-required' ? 'seb' : 'browser',
        sebKey: body.sebKey || undefined,
      });
    },
    grantTimeExtension:(id,minutes,reason)=>mutate(`/staff/attempts/${id}/extend`,{minutes,reason}),
    gradeAttempt:(id,score,feedback,attemptType='cbt')=>mutate(`/staff/attempts/${id}/grade`,{score,feedback,attemptType}),
    releaseAssessmentFeedback:(id)=>mutate(`/staff/assessments/${id}/release`,{}),
    addQuestion:(q)=>{const dimension=Object.entries(portal?.dimensions??{}).find(([id,name])=>id===q.skill||name===q.skill)?.[0]||q.topic;return mutate('/staff/questions',{stem:q.stem,dimension,options:q.options.map(o=>o.text),correct:q.options.findIndex(o=>o.calibrationScore===100),explanation:q.explanation,provenance:q.context,difficulty:q.difficulty});},
    feedQuestion: async (question: CustomQuestionInput) => {
      const res = await mutate<{ ok: boolean; questionId: string; isAblReady: boolean }>('/staff/questions/feed', question);
      return res;
    },
    executeQuestionSql: async (sqlText: string) => {
      const res = await mutate<{ ok: boolean; message: string; rowCount?: number }>('/staff/questions/sql', { sqlText });
      return res;
    },
    updateQuestionStatus:(id,status)=>mutate(`/staff/questions/${id}/status`,{status:status==='needs-review'?'reviewed':status}),
    gradeSubmission:(id,scores,total,feedback,returnForRevision)=>{
      const isPractice = Boolean(portal?.practiceSubmissions?.some((s:any)=>s.id===id) || data.submissions?.some(s=>s.id===id && String(s.assignmentId).startsWith('practice:')));
      return isPractice ? mutate(`/staff/practice/${id}/review`,{score:total,feedback,returnForRevision}) : mutate(`/submissions/${id}/evaluate`,{criterionScores:scores,feedback,returnForRevision});
    },
    submitStudentAssignment:(id,submissionType,submissionContent,submissionUrl,_fileName,fileId,requestId)=>mutate(`/assignments/${id}/submissions`,{submissionType,submissionContent,submissionUrl,fileId,requestId:requestId||crypto.randomUUID()}),
    createAssignment:(body)=>mutate('/assignments',body),
    addLearningMaterial:(body)=>mutate('/materials',body),
    approveRecommendation:(id)=>decide(id,'approved'),dismissRecommendation:(id)=>decide(id,'dismissed'),replaceRecommendation:(id,mid)=>decide(id,'approved',mid),
  }}>{children}</StaffContext.Provider>;
};
export const useStaff=()=>{const value=useContext(StaffContext);if(!value)throw new Error('StaffProvider missing');return value;};
