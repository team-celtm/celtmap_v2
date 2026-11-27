export type TabType = 
  // Primary 10 Fixed Navigation Sections
  | 'evidence-intake'
  | 'career-fit'
  | 'assessment'
  | 'capability-reading'
  | 'roadmap'
  | 'skills-passport'
  | 'opportunities'
  | 'freshness'
  | 'weekly-briefing'
  | 'practice'
  // Home & Settings
  | 'dashboard'
  | 'settings'
  // Legacy aliases for backward compatibility
  | 'assessments'
  | 'profile'
  | 'my-learning'
  | 'courses'
  | 'schedule'
  | 'resources';

export interface Course {
  id: string;
  code: string;
  title: string;
  category: string;
  instructor: string;
  instructorAvatar?: string;
  rating: number;
  enrolledCount: number;
  progress: number;
  totalHours: string;
  remainingTime: string;
  nextLesson: string;
  status: 'in-progress' | 'completed' | 'available';
  description: string;
  modulesCount: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  tags: string[];
  image: string;
  syllabus: {
    unit: string;
    title: string;
    lessons: {
      id: string;
      title: string;
      duration: string;
      completed: boolean;
      current?: boolean;
    }[];
  }[];
}

export interface PracticeChallenge {
  id: string;
  title: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  duration: string;
  xp: number;
  solved: boolean;
  codeSnippet: string;
  description: string;
  testCasesCount: number;
}

export interface Assessment {
  id: string;
  code: string;
  title: string;
  courseTitle: string;
  date: string;
  duration: string;
  totalQuestions: number;
  totalMarks: number;
  status: 'upcoming' | 'in-progress' | 'completed';
  score?: number;
  grade?: string;
  isProctored: boolean;
}

export interface ScheduleEvent {
  id: string;
  time: string;
  title: string;
  type: string;
  color: 'primary' | 'secondary' | 'tertiary' | 'accent';
  location: string;
  instructor: string;
  date: string;
}

export interface ResourceItem {
  id: string;
  title: string;
  type: 'Paper' | 'Notebook' | 'Slides' | 'Cheatsheet';
  size: string;
  course: string;
  author: string;
  downloads: number;
  bookmarked: boolean;
}

