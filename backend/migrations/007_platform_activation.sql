SET search_path TO celtm,public;
CREATE TABLE platform_activations (
 token_hash text PRIMARY KEY,
 email text NOT NULL REFERENCES platform_admins(email),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 used_at timestamptz
);
ALTER TABLE platform_activations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON platform_activations FROM PUBLIC,anon,authenticated;
