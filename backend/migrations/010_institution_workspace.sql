SET search_path TO celtm,public;
ALTER TABLE classes ADD COLUMN institution_workspace boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX one_institution_workspace ON classes(institution_id) WHERE institution_workspace;
CREATE FUNCTION celtm.attach_institution_workspace() RETURNS trigger LANGUAGE plpgsql SET search_path=celtm,public AS $$
DECLARE workspace_id uuid;
BEGIN
 IF NEW.institution_id IS NULL THEN RETURN NEW; END IF;
 INSERT INTO classes(institution_id,name,code,institution_workspace)
 VALUES(NEW.institution_id,'Institution workspace','CELTM-INSTITUTION',true)
 ON CONFLICT(institution_id) WHERE institution_workspace DO NOTHING;
 SELECT id INTO workspace_id FROM classes WHERE institution_id=NEW.institution_id AND institution_workspace;
 IF TG_OP='UPDATE' AND OLD.institution_id IS DISTINCT FROM NEW.institution_id THEN
  DELETE FROM class_memberships m USING classes c WHERE m.class_id=c.id AND c.institution_workspace AND m.user_id=NEW.id;
 END IF;
 INSERT INTO class_memberships(class_id,user_id) VALUES(workspace_id,NEW.id) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER profile_institution_workspace AFTER INSERT OR UPDATE OF institution_id ON profiles FOR EACH ROW EXECUTE FUNCTION celtm.attach_institution_workspace();
INSERT INTO classes(institution_id,name,code,institution_workspace)
SELECT DISTINCT institution_id,'Institution workspace','CELTM-INSTITUTION',true FROM profiles WHERE institution_id IS NOT NULL
ON CONFLICT(institution_id) WHERE institution_workspace DO NOTHING;
INSERT INTO class_memberships(class_id,user_id)
SELECT c.id,p.id FROM profiles p JOIN classes c ON c.institution_id=p.institution_id AND c.institution_workspace
ON CONFLICT DO NOTHING;
