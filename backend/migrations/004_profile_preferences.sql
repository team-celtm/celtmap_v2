ALTER TABLE celtm.profiles ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE celtm.profiles ADD CONSTRAINT profile_details_size CHECK (octet_length(details::text) <= 32768);
