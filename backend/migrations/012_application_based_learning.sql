-- Migration 012: Application-Based Learning (ABL) Scenarios & Attempts Cache
-- Enables oral verbal assessment with scenario reading and AI-driven grading,
-- with database-level caching by career path to minimize LLM token usage.

CREATE TABLE IF NOT EXISTS celtm.abl_scenarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    career_id TEXT NOT NULL,
    career_name TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
    dimension TEXT NOT NULL DEFAULT 'sys',
    scenario_title TEXT NOT NULL,
    scenario_context TEXT NOT NULL,
    read_time_seconds INT NOT NULL DEFAULT 60,
    verbal_time_seconds INT NOT NULL DEFAULT 90,
    rubric_criteria JSONB NOT NULL DEFAULT '[]'::jsonb,
    expected_invariants JSONB NOT NULL DEFAULT '[]'::jsonb,
    sample_solution_outline TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_abl_scenarios_career_diff ON celtm.abl_scenarios(career_id, difficulty);

CREATE TABLE IF NOT EXISTS celtm.abl_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES celtm.profiles(id) ON DELETE CASCADE,
    career_id TEXT NOT NULL,
    career_name TEXT NOT NULL,
    scenario_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    current_index INT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    responses JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_score NUMERIC(5,2) DEFAULT NULL,
    feedback_summary TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_abl_attempts_student ON celtm.abl_attempts(student_id, created_at DESC);

-- Enable RLS
ALTER TABLE celtm.abl_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE celtm.abl_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY abl_scenarios_all ON celtm.abl_scenarios
    FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);

CREATE POLICY abl_attempts_all ON celtm.abl_attempts
    FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);
