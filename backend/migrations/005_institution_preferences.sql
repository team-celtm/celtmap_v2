ALTER TABLE celtm.institutions ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE celtm.institutions ADD CONSTRAINT institution_details_size CHECK (octet_length(details::text) <= 32768);
