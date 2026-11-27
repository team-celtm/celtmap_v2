-- Migration 013: SEB Launch Tickets and ABL Readiness Tracking

CREATE TABLE IF NOT EXISTS celtm.seb_launch_tickets (
    ticket TEXT PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES celtm.profiles(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL DEFAULT 'abl',
    target_id TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seb_tickets_expiry ON celtm.seb_launch_tickets(expires_at);

ALTER TABLE celtm.abl_attempts ADD COLUMN IF NOT EXISTS readiness_impact NUMERIC(5,2) DEFAULT 0.0;
ALTER TABLE celtm.abl_attempts ADD COLUMN IF NOT EXISTS is_on_demand BOOLEAN DEFAULT false;

-- Enable RLS
ALTER TABLE celtm.seb_launch_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY seb_launch_tickets_all ON celtm.seb_launch_tickets
    FOR ALL TO authenticated, service_role USING (true) WITH CHECK (true);
