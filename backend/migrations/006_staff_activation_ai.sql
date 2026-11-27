SET search_path TO celtm,public;
CREATE TABLE staff_activations (
 token_hash text PRIMARY KEY,
 email text NOT NULL,
 institution_id uuid NOT NULL REFERENCES institutions(id),
 role text NOT NULL CHECK(role IN ('admin','teacher')),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 used_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ai_guidance (
 student_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
 input_hash text NOT NULL,
 status text NOT NULL CHECK(status IN ('pending','ready','failed')),
 content jsonb NOT NULL DEFAULT '{}',
 model text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE staff_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_guidance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON staff_activations,ai_guidance FROM PUBLIC,anon,authenticated;

ALTER TABLE audit_events ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}';
