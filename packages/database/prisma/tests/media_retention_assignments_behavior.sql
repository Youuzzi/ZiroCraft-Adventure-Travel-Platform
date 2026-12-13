-- Media retention assignment and least-privilege boundary.
\set ON_ERROR_STOP on
BEGIN;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_retention_worker_test') THEN
    CREATE ROLE media_retention_worker_test NOLOGIN;
  END IF;
END;
$roles$;
GRANT media_retention_manager TO media_retention_worker_test;

DO $privileges$
BEGIN
  IF NOT has_table_privilege('media_retention_manager', 'retention_subjects', 'INSERT')
     OR NOT has_table_privilege('media_retention_manager', 'retention_assignments', 'INSERT')
     OR NOT has_table_privilege('media_cleanup_worker', 'retention_subjects', 'SELECT')
     OR NOT has_table_privilege('media_cleanup_worker', 'retention_assignments', 'SELECT')
     OR has_table_privilege('media_cleanup_worker', 'retention_assignments', 'INSERT')
     OR has_table_privilege('media_variant_processor', 'retention_assignments', 'INSERT') THEN
    RAISE EXCEPTION 'Retention assignment grants do not match the least-privilege contract';
  END IF;
END;
$privileges$;

SELECT gen_random_uuid() AS approver_id \gset
INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
VALUES (:'approver_id'::uuid, 'retention-approver-' || :'approver_id' || '@example.invalid',
        'retention-approver-' || :'approver_id' || '@example.invalid',
        'Retention approver', 'not-a-login-hash-ci-fixture', 'ACTIVE');

SELECT gen_random_uuid() AS policy_id \gset
INSERT INTO data_retention_policies (
  id, data_category, policy_version, retention_basis, retention_days, retention_action,
  effective_from, status, approved_by_user_id
) VALUES (
  :'policy_id'::uuid, 'MEDIA_ASSET', 1, 'CI approved retention fixture', 30, 'DELETE',
  clock_timestamp() - INTERVAL '1 day', 'ACTIVE', :'approver_id'::uuid
);

SELECT gen_random_uuid() AS asset_id \gset
INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES (
  :'asset_id'::uuid, 'private/quarantine/retention-test-' || :'asset_id',
  'retention-test.jpg', 'image/jpeg', 1024, repeat('a', 64),
  'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN'
);

SELECT gen_random_uuid() AS subject_id \gset
SET SESSION AUTHORIZATION media_retention_worker_test;
INSERT INTO retention_subjects (id, subject_type, subject_id)
VALUES (:'subject_id'::uuid, 'MEDIA_ASSET', :'asset_id'::uuid);
INSERT INTO retention_assignments (
  retention_subject_id, retention_policy_id, retained_until, approved_by_user_id, approval_reference
) VALUES (
  :'subject_id'::uuid, :'policy_id'::uuid, clock_timestamp() + INTERVAL '30 days',
  :'approver_id'::uuid, 'LEGAL-APPROVAL-CI-001'
);
RESET SESSION AUTHORIZATION;
SELECT set_config('sg008.retention_subject_id', :'subject_id', false);

DO $guards$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE retention_assignments SET approval_reference = 'tampered'
    WHERE retention_subject_id = current_setting('sg008.retention_subject_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Retention assignments must be append-only'; END IF;

  caught := false;
  BEGIN
    DELETE FROM retention_subjects
    WHERE id = current_setting('sg008.retention_subject_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Retention subjects must be append-only'; END IF;
END;
$guards$;


-- A cleanup reservation serializes against later hold and retention-assignment inserts.
SELECT gen_random_uuid() AS later_policy_id \\gset
SELECT set_config('sg008.later_policy_id', :'later_policy_id', false);
SELECT set_config('sg008.approver_id', :'approver_id', false);
INSERT INTO data_retention_policies (
  id, data_category, policy_version, retention_basis, retention_days, retention_action,
  effective_from, status, approved_by_user_id
) VALUES (
  :'later_policy_id'::uuid, 'MEDIA_ASSET', 2, 'CI later retention fixture', 60, 'DELETE',
  clock_timestamp() - INTERVAL '1 day', 'ACTIVE', :'approver_id'::uuid
);

SELECT gen_random_uuid() AS hold_case_id \\gset
INSERT INTO legal_hold_cases (
  id, case_reference, reason, status, opened_at, opened_by_user_id
) VALUES (
  :'hold_case_id'::uuid, 'CI-HOLD-' || :'hold_case_id',
  'CI hold insertion race fixture', 'OPEN', clock_timestamp(), :'approver_id'::uuid
);

SET SESSION AUTHORIZATION media_cleanup_worker;
UPDATE media_assets SET storage_delete_reserved_at = clock_timestamp()
WHERE id = :'asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_retention_worker_test;
DO $late_retention_assignment$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    INSERT INTO retention_assignments (
      retention_subject_id, retention_policy_id, retained_until, approved_by_user_id, approval_reference
    ) VALUES (
      current_setting('sg008.retention_subject_id')::uuid,
      current_setting('sg008.later_policy_id')::uuid,
      clock_timestamp() + INTERVAL '60 days',
      current_setting('sg008.approver_id')::uuid,
      'LEGAL-APPROVAL-CI-LATE'
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Retention assignment was appended after cleanup reservation'; END IF;
END;
$late_retention_assignment$;
RESET SESSION AUTHORIZATION;

DO $late_legal_hold$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    INSERT INTO legal_hold_subjects (legal_hold_case_id, subject_type, subject_id)
    VALUES (:'hold_case_id'::uuid, 'MEDIA_ASSET', :'asset_id'::uuid);
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Legal Hold was attached after cleanup reservation'; END IF;
END;
$late_legal_hold$;

ROLLBACK;
