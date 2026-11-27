-- 014_celtm_write_dual_eval.sql: Add model answer and SEB flag to assignments, and dual-evaluation + plagiarism fields to submissions

-- 1. Enhancements to assignments: model answer and strict SEB assessment flag
ALTER TABLE celtm.assignments
  ADD COLUMN IF NOT EXISTS model_answer text DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_assessment boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS requires_seb boolean DEFAULT true;

-- 2. Enhancements to submissions for CELTM Write, AI Co-Grading, Plagiarism, and Bias Detection
ALTER TABLE celtm.submissions
  ADD COLUMN IF NOT EXISTS ai_score numeric,
  ADD COLUMN IF NOT EXISTS ai_feedback text,
  ADD COLUMN IF NOT EXISTS ai_criterion_scores jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_probability numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS plagiarism_report jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS teacher_score numeric,
  ADD COLUMN IF NOT EXISTS teacher_feedback text,
  ADD COLUMN IF NOT EXISTS score_deviation numeric,
  ADD COLUMN IF NOT EXISTS concordance_status text DEFAULT 'pending' CHECK (concordance_status IN ('pending', 'validated', 'flagged_discrepancy')),
  ADD COLUMN IF NOT EXISTS bias_flag_direction text DEFAULT 'none' CHECK (bias_flag_direction IN ('none', 'teacher_lenient', 'teacher_harsh', 'ai_divergent'));

-- 3. Practice submissions also store AI detection & feedback
ALTER TABLE celtm.practice_submissions
  ADD COLUMN IF NOT EXISTS ai_score numeric,
  ADD COLUMN IF NOT EXISTS ai_feedback text,
  ADD COLUMN IF NOT EXISTS ai_probability numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS plagiarism_report jsonb DEFAULT '{}'::jsonb;
