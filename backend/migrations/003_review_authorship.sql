SET LOCAL search_path TO celtm, public;
ALTER TABLE question_versions ADD COLUMN created_by uuid REFERENCES profiles(id);
UPDATE question_versions v SET created_by=q.author_id FROM questions q WHERE q.id=v.question_id;
CREATE INDEX practice_owner_latest ON practice_submissions(student_id,exercise_id,created_at DESC);
CREATE INDEX institution_profiles ON profiles(institution_id,role);
CREATE INDEX class_membership_user ON class_memberships(user_id,class_id);
