SET search_path TO celtm, public;

CREATE TABLE IF NOT EXISTS doubt_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title text NOT NULL,
    target_role text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doubt_sessions_student ON doubt_sessions(student_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS doubt_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES doubt_sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content text NOT NULL,
    file_name text,
    file_size text,
    created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doubt_messages_session ON doubt_messages(session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS flashcard_progress (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    card_id text NOT NULL,
    status text NOT NULL DEFAULT 'learning',
    reviews_count integer DEFAULT 0,
    last_reviewed_at timestamptz DEFAULT now(),
    card_data jsonb,
    created_at timestamptz DEFAULT now(),
    UNIQUE(student_id, card_id)
);

CREATE INDEX IF NOT EXISTS idx_flashcard_progress_student ON flashcard_progress(student_id, status);

ALTER TABLE doubt_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE doubt_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE flashcard_progress ENABLE ROW LEVEL SECURITY;

