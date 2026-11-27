SET LOCAL search_path TO celtm, public;
ALTER TABLE institutions ADD COLUMN signup_enabled boolean NOT NULL DEFAULT true;
CREATE TABLE platform_admins(email text PRIMARY KEY);
CREATE TABLE careers(id text PRIMARY KEY, name text NOT NULL, description text NOT NULL, requirements jsonb NOT NULL);
ALTER TABLE profiles ADD COLUMN career_id text REFERENCES careers(id);
ALTER TABLE profiles ADD COLUMN onboarding_completed_at timestamptz;
CREATE TABLE evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES profiles(id),
 kind text NOT NULL CHECK(kind IN ('resume','github','linkedin','project','certificate')),
 title text NOT NULL, url text, file_id uuid REFERENCES files(id), body text NOT NULL DEFAULT '',
 fingerprint text NOT NULL, signals jsonb NOT NULL DEFAULT '{}',
 status text NOT NULL DEFAULT 'self-reported' CHECK(status IN ('self-reported','reviewed','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(student_id,fingerprint)
);
CREATE INDEX evidence_owner ON evidence(student_id,created_at DESC);
ALTER TABLE questions ALTER COLUMN institution_id DROP NOT NULL;
ALTER TABLE questions ALTER COLUMN author_id DROP NOT NULL;
ALTER TABLE questions ADD COLUMN sample_key text UNIQUE;
ALTER TABLE question_versions ADD COLUMN options jsonb NOT NULL DEFAULT '[]';
ALTER TABLE question_versions ADD COLUMN dimension text NOT NULL DEFAULT 'sys';
CREATE TABLE assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sample_key text UNIQUE,
 institution_id uuid REFERENCES institutions(id), class_id uuid REFERENCES classes(id),
 author_id uuid REFERENCES profiles(id), title text NOT NULL, description text NOT NULL DEFAULT '',
 dimension text NOT NULL, duration_minutes integer NOT NULL CHECK(duration_minutes BETWEEN 1 AND 180),
 attempt_limit integer NOT NULL DEFAULT 3 CHECK(attempt_limit BETWEEN 1 AND 20),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','retired')),
 mode text NOT NULL DEFAULT 'browser' CHECK(mode IN ('browser','seb')),
 seb_key text, feedback_released boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(mode<>'seb' OR length(seb_key)=64)
);
CREATE TABLE assessment_questions (
 assessment_id uuid REFERENCES assessments(id) ON DELETE CASCADE,
 question_version_id uuid REFERENCES question_versions(id), PRIMARY KEY(assessment_id,question_version_id)
);
CREATE TABLE attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL REFERENCES assessments(id),
 student_id uuid NOT NULL REFERENCES profiles(id), status text NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress','submitted','expired')),
 snapshot jsonb NOT NULL, answers jsonb NOT NULL DEFAULT '{}', score numeric,
 started_at timestamptz NOT NULL DEFAULT now(), deadline timestamptz NOT NULL, submitted_at timestamptz,
 events jsonb NOT NULL DEFAULT '[]'
);
CREATE UNIQUE INDEX one_active_attempt ON attempts(student_id,assessment_id) WHERE status='in_progress';
CREATE INDEX learner_attempts ON attempts(student_id,started_at DESC);
CREATE TABLE practice_exercises (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sample_key text UNIQUE,
 institution_id uuid REFERENCES institutions(id), author_id uuid REFERENCES profiles(id),
 title text NOT NULL, description text NOT NULL, dimension text NOT NULL,
 estimated_minutes integer NOT NULL DEFAULT 30, rubric jsonb NOT NULL,
 status text NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published','retired'))
);
CREATE TABLE practice_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exercise_id uuid NOT NULL REFERENCES practice_exercises(id),
 student_id uuid NOT NULL REFERENCES profiles(id), body text NOT NULL, url text,
 request_id uuid NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','revision_requested')),
 score numeric CHECK(score BETWEEN 0 AND 100), feedback text NOT NULL DEFAULT '',
 reviewer_id uuid REFERENCES profiles(id), created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz,
 UNIQUE(student_id,request_id)
);
CREATE TABLE publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id),
 author_id uuid NOT NULL REFERENCES profiles(id), kind text NOT NULL CHECK(kind IN ('opportunity','briefing')),
 title text NOT NULL, body text NOT NULL, url text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE saved_publications(student_id uuid REFERENCES profiles(id),publication_id uuid REFERENCES publications(id) ON DELETE CASCADE,PRIMARY KEY(student_id,publication_id));
CREATE TABLE roadmap_progress(student_id uuid REFERENCES profiles(id),exercise_id uuid REFERENCES practice_exercises(id),status text NOT NULL CHECK(status IN ('planned','in_progress','done')),PRIMARY KEY(student_id,exercise_id));
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='celtm' LOOP
  EXECUTE format('ALTER TABLE celtm.%I ENABLE ROW LEVEL SECURITY',t.tablename);
  EXECUTE format('REVOKE ALL ON celtm.%I FROM PUBLIC, anon, authenticated',t.tablename);
 END LOOP;
END $$;
