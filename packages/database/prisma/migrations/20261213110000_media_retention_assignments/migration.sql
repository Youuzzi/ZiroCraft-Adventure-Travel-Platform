-- Explicit, approved retention assignment is required before media cleanup can reserve deletion.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_retention_manager') THEN
    CREATE ROLE media_retention_manager NOLOGIN;
  END IF;
END;
$roles$;

CREATE TABLE retention_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type VARCHAR(40) NOT NULL,
  subject_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT retention_subjects_type_ck CHECK (subject_type IN ('MEDIA_ASSET')),
  CONSTRAINT retention_subjects_subject_uq UNIQUE (subject_type, subject_id)
);

CREATE TABLE retention_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  retention_subject_id UUID NOT NULL REFERENCES retention_subjects(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  retention_policy_id UUID NOT NULL REFERENCES data_retention_policies(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  assigned_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  retained_until TIMESTAMPTZ(6) NOT NULL,
  approved_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  approval_reference VARCHAR(240) NOT NULL,
  CONSTRAINT retention_assignments_subject_policy_uq UNIQUE (retention_subject_id, retention_policy_id),
  CONSTRAINT retention_assignments_approval_reference_ck CHECK (length(btrim(approval_reference)) BETWEEN 1 AND 240),
  CONSTRAINT retention_assignments_until_ck CHECK (retained_until > assigned_at)
);

CREATE INDEX retention_assignments_retained_until_idx ON retention_assignments(retained_until);

GRANT SELECT ON data_retention_policies TO media_retention_manager, media_cleanup_worker;
GRANT SELECT, INSERT ON retention_subjects, retention_assignments TO media_retention_manager;
GRANT SELECT ON retention_subjects, retention_assignments TO media_cleanup_worker;

CREATE OR REPLACE FUNCTION guard_media_retention_assignment()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  policy data_retention_policies%ROWTYPE;
  subject_type_value retention_subjects.subject_type%TYPE;
  manager_actor BOOLEAN := current_user = 'media_retention_manager'
    OR pg_has_role(current_user, 'media_retention_manager', 'member');
BEGIN
  IF NOT manager_actor THEN
    RAISE EXCEPTION 'Retention assignment requires the dedicated retention manager identity';
  END IF;
  SELECT subject_type INTO subject_type_value
  FROM retention_subjects
  WHERE id = NEW.retention_subject_id;
  IF NOT FOUND OR subject_type_value IS DISTINCT FROM 'MEDIA_ASSET' THEN
    RAISE EXCEPTION 'Retention assignment requires an existing MEDIA_ASSET subject';
  END IF;
  SELECT * INTO policy
  FROM data_retention_policies
  WHERE id = NEW.retention_policy_id;
  IF NOT FOUND OR policy.status <> 'ACTIVE'
     OR policy.approved_by_user_id IS NULL
     OR policy.data_category <> 'MEDIA_ASSET'
     OR policy.retention_action <> 'DELETE'
     OR policy.effective_from > NEW.assigned_at
     OR (policy.effective_until IS NOT NULL AND policy.effective_until <= NEW.assigned_at) THEN
    RAISE EXCEPTION 'Retention assignment requires an effective, approved MEDIA_ASSET DELETE policy';
  END IF;
  IF NEW.retained_until <= NEW.assigned_at THEN
    RAISE EXCEPTION 'Retention assignment must retain the subject beyond its assignment time';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION guard_media_retention_subject_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NOT (current_user = 'media_retention_manager'
      OR pg_has_role(current_user, 'media_retention_manager', 'member')) THEN
    RAISE EXCEPTION 'Retention subject creation requires the dedicated retention manager identity';
  END IF;
  IF NEW.subject_type IS DISTINCT FROM 'MEDIA_ASSET' THEN
    RAISE EXCEPTION 'Only media asset retention subjects are supported by this lifecycle';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER retention_subjects_insert_guard
  BEFORE INSERT ON retention_subjects
  FOR EACH ROW EXECUTE FUNCTION guard_media_retention_subject_insert();

CREATE OR REPLACE FUNCTION guard_media_retention_assignment_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  RAISE EXCEPTION 'Retention subjects and assignments are append-only';
END;
$func$;

CREATE TRIGGER retention_assignments_insert_guard
  BEFORE INSERT ON retention_assignments
  FOR EACH ROW EXECUTE FUNCTION guard_media_retention_assignment();

CREATE TRIGGER retention_subjects_immutable
  BEFORE UPDATE OR DELETE ON retention_subjects
  FOR EACH ROW EXECUTE FUNCTION guard_media_retention_assignment_immutable();

CREATE TRIGGER retention_assignments_immutable
  BEFORE UPDATE OR DELETE ON retention_assignments
  FOR EACH ROW EXECUTE FUNCTION guard_media_retention_assignment_immutable();
