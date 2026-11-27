CREATE SCHEMA IF NOT EXISTS celtm;
REVOKE ALL ON SCHEMA celtm FROM PUBLIC, anon, authenticated;
SET LOCAL search_path TO celtm, public;

CREATE TABLE institutions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(length(name)>0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE profiles (
 id uuid PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL,
 institution_id uuid REFERENCES institutions(id), role text NOT NULL DEFAULT 'student'
 CHECK(role IN ('student','teacher','admin')), avatar text NOT NULL DEFAULT '/avatars/avatar-1.png',
 career_goal text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE classes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 name text NOT NULL, code text NOT NULL, department text NOT NULL DEFAULT '',
 semester text NOT NULL DEFAULT '', year integer NOT NULL DEFAULT extract(year from now()),
 UNIQUE(institution_id,code), UNIQUE(id,institution_id)
);
CREATE TABLE class_memberships (
 class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 PRIMARY KEY(class_id,user_id)
);
CREATE TABLE account_invites (
 email text PRIMARY KEY, institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('student','teacher','admin')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE skills (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 normalized_name text GENERATED ALWAYS AS (lower(trim(name))) STORED UNIQUE
);
CREATE TABLE files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES profiles(id),
 name text NOT NULL, media_type text NOT NULL, size integer NOT NULL CHECK(size>0 AND size<=10485760),
 sha256 text NOT NULL, content bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(octet_length(content)=size)
);
CREATE TABLE assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES profiles(id), title text NOT NULL, instructions text NOT NULL,
 due_at timestamptz, late_policy text NOT NULL DEFAULT 'accept' CHECK(late_policy IN ('accept','reject')),
 submission_format text NOT NULL CHECK(submission_format IN ('link','text','file','notebook')),
 max_score numeric NOT NULL CHECK(max_score>0), status text NOT NULL CHECK(status IN ('draft','published')),
 resubmission_allowed boolean NOT NULL DEFAULT true, rubric jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE assignment_skills (
 assignment_id uuid REFERENCES assignments(id) ON DELETE CASCADE,
 skill_id uuid REFERENCES skills(id), PRIMARY KEY(assignment_id,skill_id)
);
CREATE TABLE assignment_files (
 assignment_id uuid REFERENCES assignments(id) ON DELETE CASCADE,
 file_id uuid REFERENCES files(id), PRIMARY KEY(assignment_id,file_id)
);
CREATE TABLE submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES profiles(id), version integer NOT NULL CHECK(version>0),
 submission_type text NOT NULL CHECK(submission_type IN ('link','text','file','notebook')),
 content text NOT NULL DEFAULT '', url text, file_id uuid REFERENCES files(id),
 submitted_at timestamptz NOT NULL DEFAULT now(), late boolean NOT NULL DEFAULT false,
 request_id uuid NOT NULL, UNIQUE(assignment_id,student_id,version), UNIQUE(student_id,request_id)
);
CREATE INDEX submission_latest ON submissions(assignment_id,student_id,version DESC);
CREATE TABLE evaluations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), submission_id uuid NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
 reviewer_id uuid NOT NULL REFERENCES profiles(id), revision integer NOT NULL,
 scores jsonb NOT NULL, total numeric NOT NULL, feedback text NOT NULL,
 status text NOT NULL CHECK(status IN ('graded','returned-for-revision')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(submission_id,revision)
);
CREATE TABLE materials (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES profiles(id), title text NOT NULL,
 skill_id uuid REFERENCES skills(id), format text NOT NULL, topic text NOT NULL DEFAULT '',
 level text NOT NULL DEFAULT 'Beginner', effort text NOT NULL DEFAULT '',
 url text, file_id uuid REFERENCES files(id), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(url IS NOT NULL OR file_id IS NOT NULL)
);
CREATE TABLE recommendations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), submission_id uuid NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
 evaluation_id uuid NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
 skill_id uuid NOT NULL REFERENCES skills(id), material_id uuid NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
 reason text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','dismissed','superseded')),
 decided_by uuid REFERENCES profiles(id), decided_at timestamptz,
 UNIQUE(evaluation_id,skill_id,material_id)
);
CREATE TABLE skill_observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES profiles(id),
 evaluation_id uuid NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
 skill_id uuid NOT NULL REFERENCES skills(id), score numeric NOT NULL CHECK(score BETWEEN 0 AND 100),
 condition text NOT NULL DEFAULT 'teacher-reviewed open-resource assignment',
 UNIQUE(evaluation_id,skill_id)
);
CREATE TABLE audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES profiles(id),
 action text NOT NULL, entity_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);

-- Fresh, empty question bank. No legacy or generated sample questions imported.
CREATE TABLE questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), institution_id uuid NOT NULL REFERENCES institutions(id),
 author_id uuid NOT NULL REFERENCES profiles(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE question_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), question_id uuid NOT NULL REFERENCES questions(id),
 version integer NOT NULL CHECK(version>0), skill_id uuid NOT NULL REFERENCES skills(id),
 stem text NOT NULL, fingerprint text NOT NULL, difficulty text NOT NULL,
 question_type text NOT NULL, rubric jsonb NOT NULL, answer_key jsonb NOT NULL,
 explanation text NOT NULL, provenance text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','needs-review','approved','retired')),
 reviewer_id uuid REFERENCES profiles(id), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(question_id,version)
);
CREATE INDEX question_duplicates ON question_versions(fingerprint);

-- This schema is backend-only. Browser roles cannot access its tables directly.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='celtm' LOOP
  EXECUTE format('ALTER TABLE celtm.%I ENABLE ROW LEVEL SECURITY',t.tablename);
  EXECUTE format('REVOKE ALL ON celtm.%I FROM PUBLIC, anon, authenticated',t.tablename);
 END LOOP;
END $$;
