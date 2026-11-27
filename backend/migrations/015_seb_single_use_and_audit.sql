-- Migration 015: Single-Use SEB Tickets and Audit Tightening

ALTER TABLE celtm.seb_launch_tickets ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_seb_tickets_used ON celtm.seb_launch_tickets(used_at);
