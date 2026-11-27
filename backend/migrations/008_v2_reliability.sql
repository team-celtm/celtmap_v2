SET search_path TO celtm,public;
ALTER TABLE profiles ADD COLUMN suspended_at timestamptz;
ALTER TABLE assessments ADD COLUMN opens_at timestamptz;
ALTER TABLE assessments ADD COLUMN closes_at timestamptz;
ALTER TABLE assessments ADD COLUMN questions_per_attempt integer CHECK(questions_per_attempt BETWEEN 1 AND 50);
ALTER TABLE assessments ADD COLUMN difficulty text NOT NULL DEFAULT 'Balanced' CHECK(difficulty IN ('Balanced','Advanced','Foundational'));
ALTER TABLE assessments ADD CONSTRAINT assessment_window CHECK(closes_at IS NULL OR opens_at IS NULL OR closes_at>opens_at);
ALTER TABLE publications ADD COLUMN requirements jsonb NOT NULL DEFAULT '{}';
ALTER TABLE ai_guidance ADD COLUMN payload jsonb;
ALTER TABLE ai_guidance ADD COLUMN locked_at timestamptz;
ALTER TABLE ai_guidance ADD COLUMN retry_at timestamptz;
ALTER TABLE ai_guidance ADD COLUMN retries integer NOT NULL DEFAULT 0;
ALTER TABLE ai_guidance ADD COLUMN failure_code text;
CREATE TABLE ai_usage (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid REFERENCES institutions(id),
 user_id uuid REFERENCES profiles(id) ON DELETE SET NULL, purpose text NOT NULL,
 status text NOT NULL DEFAULT 'pending', input_tokens integer NOT NULL DEFAULT 0,
 output_tokens integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_daily ON ai_usage(institution_id,created_at);
CREATE TABLE passport_shares (
 token_hash text PRIMARY KEY, student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE question_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), question_version_id uuid NOT NULL REFERENCES question_versions(id),
 student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(question_version_id,student_id)
);
ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE passport_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE question_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ai_usage,passport_shares,question_reports FROM PUBLIC,anon,authenticated;
