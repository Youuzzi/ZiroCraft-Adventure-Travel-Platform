-- SG-008 lifecycle metadata, pinned-version immutability and worker identity boundaries.
\set ON_ERROR_STOP on

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_runtime_app_test') THEN
    CREATE ROLE media_runtime_app_test NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_runtime_visibility_probe') THEN
    CREATE ROLE media_runtime_visibility_probe NOLOGIN;
  END IF;
END;
$roles$;

GRANT SELECT ON media_assets TO media_runtime_app_test, media_scanner, media_delivery_manager, media_cleanup_worker;
GRANT UPDATE (storage_object_version) ON media_assets TO media_runtime_app_test;
GRANT SELECT ON media_assets TO media_runtime_visibility_probe;
GRANT UPDATE (visibility) ON media_assets TO media_runtime_visibility_probe;
GRANT UPDATE (scan_status, scanned_at, scan_engine, scan_engine_version, scan_result_code, public_delivery_blocked_at)
  ON media_assets TO media_scanner;
GRANT UPDATE (visibility, public_delivery_blocked_at) ON media_assets TO media_delivery_manager;
GRANT UPDATE (storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at)
  ON media_assets TO media_cleanup_worker;

DO $delivery_privileges$
BEGIN
  IF NOT has_column_privilege('media_delivery_manager', 'media_assets', 'visibility', 'UPDATE')
     OR has_column_privilege('media_runtime_app_test', 'media_assets', 'visibility', 'UPDATE')
     -- Idempotency access is intentionally column-scoped: the delivery identity
     -- must not receive table-wide privileges or access to response snapshots.
     OR has_table_privilege('media_delivery_manager', 'idempotency_records', 'SELECT')
     OR has_table_privilege('media_delivery_manager', 'idempotency_records', 'INSERT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'id', 'SELECT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'scope', 'SELECT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'idempotency_key', 'SELECT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'request_hash', 'SELECT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'response_reference', 'SELECT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'expires_at', 'SELECT')
     OR has_column_privilege('media_delivery_manager', 'idempotency_records', 'response_snapshot', 'SELECT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'scope', 'INSERT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'idempotency_key', 'INSERT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'request_hash', 'INSERT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'response_reference', 'INSERT')
     OR NOT has_column_privilege('media_delivery_manager', 'idempotency_records', 'expires_at', 'INSERT')
     OR has_column_privilege('media_delivery_manager', 'idempotency_records', 'response_snapshot', 'INSERT')
     OR NOT has_table_privilege('media_delivery_manager', 'outbox_messages', 'INSERT')
     OR NOT has_table_privilege('media_delivery_manager', 'audit_events', 'INSERT')
     OR NOT has_table_privilege('media_delivery_manager', 'page_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_delivery_manager', 'travel_product_revision_media', 'SELECT') THEN
    RAISE EXCEPTION 'Media delivery manager grants do not match the least-privilege contract';
  END IF;
END;
$delivery_privileges$;

DO $public_read_privileges$
BEGIN
  IF NOT has_table_privilege('media_public_delivery', 'media_assets', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'media_asset_variants', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'page_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'travel_product_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'pages', 'SELECT')
     OR NOT has_table_privilege('media_public_delivery', 'travel_products', 'SELECT')
     OR has_table_privilege('media_public_delivery', 'media_assets', 'UPDATE')
     OR has_table_privilege('media_public_delivery', 'outbox_messages', 'INSERT')
     OR has_table_privilege('media_public_delivery', 'audit_events', 'INSERT') THEN
    RAISE EXCEPTION 'Public media read identity must remain read-only and domain-scoped';
  END IF;
END;
$public_read_privileges$;

DO $cache_worker_privileges$
BEGIN
  IF NOT has_table_privilege('media_cache_invalidation', 'outbox_messages', 'SELECT')
     OR NOT has_column_privilege('media_cache_invalidation', 'outbox_messages', 'lease_owner', 'UPDATE')
     OR NOT has_table_privilege('media_cache_invalidation', 'media_asset_variants', 'SELECT')
     OR NOT has_table_privilege('media_cache_invalidation', 'page_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_cache_invalidation', 'site_configuration_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_cache_invalidation', 'travel_product_revision_media', 'SELECT')
     OR NOT has_table_privilege('media_cache_invalidation', 'audit_events', 'INSERT')
     OR has_table_privilege('media_cache_invalidation', 'media_assets', 'UPDATE')
     OR has_table_privilege('media_cache_invalidation', 'outbox_messages', 'INSERT') THEN
    RAISE EXCEPTION 'Media cache invalidation role must remain narrowly scoped';
  END IF;
END;
$cache_worker_privileges$;

DO $scanner_privileges$
BEGIN
  IF NOT has_table_privilege('media_scanner', 'outbox_messages', 'SELECT')
     OR NOT has_table_privilege('media_scanner', 'outbox_messages', 'INSERT')
     OR NOT has_table_privilege('media_scanner', 'audit_events', 'INSERT')
     OR NOT has_column_privilege('media_scanner', 'outbox_messages', 'lease_owner', 'UPDATE')
     OR NOT has_column_privilege('media_scanner', 'media_assets', 'scan_status', 'UPDATE') THEN
    RAISE EXCEPTION 'Dedicated media scanner role is missing a required least-privilege grant';
  END IF;
END;
$scanner_privileges$;

SELECT gen_random_uuid() AS asset_id \gset
INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES (
  :'asset_id'::uuid, 'private/quarantine/sg008-runtime-test-' || :'asset_id',
  'runtime-test.png', 'image/png', 128, repeat('a',64),
  'CMS_CONTENT', 'PUBLIC', 'PENDING_SCAN'
);

SELECT set_config('sg008.test_asset_id', :'asset_id', false);

DO $metadata_immutable$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_assets SET checksum = repeat('b',64)
    WHERE id = current_setting('sg008.test_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'MediaAsset authorized checksum metadata was mutable'; END IF;
END;
$metadata_immutable$;

-- The ordinary application identity may pin a server-verified version once.
SET SESSION AUTHORIZATION media_runtime_app_test;
UPDATE media_assets SET storage_object_version = 'provider-generation-0001' WHERE id = :'asset_id'::uuid;
DO $app_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_assets SET storage_object_version = 'provider-generation-0002'
    WHERE id = current_setting('sg008.test_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Pinned MediaAsset object version was mutable'; END IF;

  caught := false;
  BEGIN
    UPDATE media_assets SET scan_status = 'CLEAN' WHERE id = current_setting('sg008.test_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Ordinary application identity changed scanner state'; END IF;
END;
$app_guard$;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_scanner;
UPDATE media_assets
SET scan_status = 'CLEAN', scanned_at = clock_timestamp(),
    scan_engine = 'ci-test-engine', scan_engine_version = '1.0.0', scan_result_code = 'NO_THREATS'
WHERE id = :'asset_id'::uuid;
UPDATE media_assets
SET scan_status = 'REJECTED', scanned_at = clock_timestamp(),
    scan_engine = 'ci-test-engine', scan_engine_version = '1.0.1', scan_result_code = 'MALWARE_DETECTED'
WHERE id = :'asset_id'::uuid;
DO $scanner_latch$
DECLARE blocked_at TIMESTAMPTZ; caught BOOLEAN := false;
BEGIN
  SELECT public_delivery_blocked_at INTO blocked_at
  FROM media_assets WHERE id = current_setting('sg008.test_asset_id')::uuid;
  IF blocked_at IS NULL THEN RAISE EXCEPTION 'Rejected public media did not latch public delivery'; END IF;

  BEGIN
    UPDATE media_assets SET scan_status = 'CLEAN', scan_result_code = 'NO_THREATS'
    WHERE id = current_setting('sg008.test_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Terminal scanner result was mutable'; END IF;

  caught := false;
  BEGIN
    UPDATE media_assets SET public_delivery_blocked_at = NULL
    WHERE id = current_setting('sg008.test_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Scanner identity reopened public delivery'; END IF;
END;
$scanner_latch$;
RESET SESSION AUTHORIZATION;

-- QUARANTINED results must close public delivery just like REJECTED results.
SELECT gen_random_uuid() AS quarantined_asset_id \gset
INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES (
  :'quarantined_asset_id'::uuid,
  'private/quarantine/sg008-quarantined-test-' || :'quarantined_asset_id',
  'quarantined-test.png', 'image/png', 128, repeat('d',64),
  'CMS_CONTENT', 'PUBLIC', 'PENDING_SCAN'
);
SELECT set_config('sg008.quarantined_asset_id', :'quarantined_asset_id', false);
SET SESSION AUTHORIZATION media_runtime_app_test;
UPDATE media_assets SET storage_object_version = 'provider-generation-quarantined-0001'
WHERE id = :'quarantined_asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_scanner;
UPDATE media_assets
SET scan_status = 'CLEAN', scanned_at = clock_timestamp(),
    scan_engine = 'ci-test-engine', scan_engine_version = '1.0.0', scan_result_code = 'NO_THREATS'
WHERE id = :'quarantined_asset_id'::uuid;
UPDATE media_assets
SET scan_status = 'QUARANTINED', scanned_at = clock_timestamp(),
    scan_engine = 'ci-test-engine', scan_engine_version = '1.0.1', scan_result_code = 'MANUAL_REVIEW_REQUIRED'
WHERE id = :'quarantined_asset_id'::uuid;
DO $quarantine_latch$
DECLARE blocked_at TIMESTAMPTZ; caught BOOLEAN := false;
BEGIN
  SELECT public_delivery_blocked_at INTO blocked_at
  FROM media_assets WHERE id = current_setting('sg008.quarantined_asset_id')::uuid;
  IF blocked_at IS NULL THEN RAISE EXCEPTION 'Quarantined public media did not latch public delivery'; END IF;

  BEGIN
    UPDATE media_assets SET scan_status = 'CLEAN', scan_result_code = 'NO_THREATS'
    WHERE id = current_setting('sg008.quarantined_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Quarantined scanner result was mutable'; END IF;
END;
$quarantine_latch$;
RESET SESSION AUTHORIZATION;

-- A separate asset proves the CLEAN transition requires complete provenance and is terminal.
SELECT gen_random_uuid() AS clean_asset_id \gset
INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES (
  :'clean_asset_id'::uuid, 'private/quarantine/sg008-clean-test-' || :'clean_asset_id',
  'clean-test.png', 'image/png', 128, repeat('c',64),
  'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN'
);
SELECT set_config('sg008.clean_asset_id', :'clean_asset_id', false);
SET SESSION AUTHORIZATION media_runtime_app_test;
UPDATE media_assets SET storage_object_version = 'provider-generation-clean-0001'
WHERE id = :'clean_asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_scanner;
UPDATE media_assets
SET scan_status = 'CLEAN', scanned_at = clock_timestamp(),
    scan_engine = 'ci-test-engine', scan_engine_version = '1.0.0', scan_result_code = 'NO_THREATS'
WHERE id = :'clean_asset_id'::uuid;
DO $clean_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_assets SET scan_result_code = 'ALTERED_AFTER_SCAN'
    WHERE id = current_setting('sg008.clean_asset_id', true)::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'CLEAN scanner provenance was mutable'; END IF;
END;
$clean_guard$;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_delivery_manager;
UPDATE media_assets SET public_delivery_blocked_at = NULL WHERE id = :'asset_id'::uuid;
RESET SESSION AUTHORIZATION;

-- Even a role with the column privilege cannot bypass the database identity guard.
SET SESSION AUTHORIZATION media_runtime_visibility_probe;
DO $visibility_trigger_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_assets SET visibility = 'PUBLIC'
    WHERE id = current_setting('sg008.clean_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Visibility trigger accepted a non-delivery identity'; END IF;
END;
$visibility_trigger_guard$;
RESET SESSION AUTHORIZATION;

-- Only the delivery-manager database identity can promote a CLEAN, pinned asset.
SET SESSION AUTHORIZATION media_runtime_app_test;
DO $visibility_app_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_assets SET visibility = 'PUBLIC'
    WHERE id = current_setting('sg008.clean_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Ordinary application identity promoted media visibility'; END IF;
END;
$visibility_app_guard$;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_delivery_manager;
UPDATE media_assets SET visibility = 'PUBLIC' WHERE id = :'clean_asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_cleanup_worker;
UPDATE media_assets SET storage_delete_reserved_at = clock_timestamp() WHERE id = :'asset_id'::uuid;
UPDATE media_assets SET storage_delete_started_at = clock_timestamp() WHERE id = :'asset_id'::uuid;
UPDATE media_assets SET storage_deleted_at = clock_timestamp() WHERE id = :'asset_id'::uuid;
DO $cleanup_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_assets SET storage_delete_started_at = NULL
    WHERE id = current_setting('sg008.test_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN
    caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Storage deletion start marker was mutable'; END IF;
END;
$cleanup_guard$;
RESET SESSION AUTHORIZATION;

DELETE FROM media_assets WHERE id IN (:'asset_id'::uuid, :'clean_asset_id'::uuid, :'quarantined_asset_id'::uuid);


-- The dedicated cleanup identity receives only the tables needed for hold,
-- retention, association, exact-version and durable outbox checks.
DO $cleanup_worker_privileges$
BEGIN
  IF NOT has_table_privilege('media_cleanup_worker', 'media_asset_upload_intents', 'SELECT')
     OR NOT has_column_privilege('media_cleanup_worker', 'media_asset_upload_intents', 'status', 'UPDATE')
     OR NOT has_column_privilege('media_cleanup_worker', 'media_asset_upload_intents', 'delete_reserved_at', 'UPDATE')
     OR NOT has_table_privilege('media_cleanup_worker', 'retention_subjects', 'SELECT')
     OR NOT has_table_privilege('media_cleanup_worker', 'retention_assignments', 'SELECT')
     OR NOT has_table_privilege('media_cleanup_worker', 'legal_hold_subjects', 'SELECT')
     OR NOT has_table_privilege('media_cleanup_worker', 'legal_hold_cases', 'SELECT')
     OR NOT has_column_privilege('media_cleanup_worker', 'legal_hold_cases', 'id', 'UPDATE')
     OR has_column_privilege('media_cleanup_worker', 'legal_hold_cases', 'status', 'UPDATE')
     OR NOT has_column_privilege('media_cleanup_worker', 'legal_hold_subjects', 'id', 'UPDATE')
     OR NOT has_table_privilege('media_cleanup_worker', 'outbox_messages', 'SELECT')
     OR NOT has_column_privilege('media_cleanup_worker', 'outbox_messages', 'lease_owner', 'UPDATE')
     OR NOT has_table_privilege('media_cleanup_worker', 'audit_events', 'INSERT')
     OR NOT has_column_privilege('media_cleanup_worker', 'outbox_messages', 'deduplication_key', 'INSERT')
     OR has_column_privilege('media_cleanup_worker', 'outbox_messages', 'created_at', 'INSERT')
     OR has_table_privilege('media_cleanup_worker', 'restricted_evidence_records', 'SELECT') THEN
    RAISE EXCEPTION 'Media cleanup worker grants do not match the least-privilege contract';
  END IF;
END;
$cleanup_worker_privileges$;

SELECT gen_random_uuid() AS cleanup_asset_id \gset
SELECT gen_random_uuid() AS cleanup_intent_id \gset
SELECT set_config('sg008.cleanup_intent_id', :'cleanup_intent_id', false);
INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status, storage_object_version
) VALUES (
  :'cleanup_asset_id'::uuid, 'private/quarantine/cleanup-test-' || :'cleanup_asset_id',
  'cleanup-test.png', 'image/png', 128, repeat('d',64),
  'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN', 'cleanup-provider-version-0001'
);
INSERT INTO media_asset_upload_intents (
  id, media_asset_id, purpose, status, expires_at
) VALUES (
  :'cleanup_intent_id'::uuid, :'cleanup_asset_id'::uuid, 'CMS_CONTENT', 'AUTHORIZED',
  clock_timestamp() + INTERVAL '1 hour'
);
UPDATE media_asset_upload_intents SET status = 'REVOKED'
WHERE id = :'cleanup_intent_id'::uuid;

SET SESSION AUTHORIZATION media_runtime_app_test;
DO $cleanup_app_guard$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_asset_upload_intents
    SET status = 'DELETING', delete_reserved_at = clock_timestamp()
    WHERE id = current_setting('sg008.cleanup_intent_id', true)::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Ordinary application identity changed media cleanup lifecycle'; END IF;
END;
$cleanup_app_guard$;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_cleanup_worker;
UPDATE media_asset_upload_intents
SET status = 'DELETING', delete_reserved_at = clock_timestamp(), updated_at = clock_timestamp()
WHERE id = :'cleanup_intent_id'::uuid;
UPDATE media_asset_upload_intents
SET status = 'DELETED', deleted_at = clock_timestamp(), updated_at = clock_timestamp()
WHERE id = :'cleanup_intent_id'::uuid;
DO $cleanup_intent_tombstone$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_asset_upload_intents SET deleted_at = NULL
    WHERE id = current_setting('sg008.cleanup_intent_id', true)::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Media upload intent deletion tombstone was mutable'; END IF;
END;
$cleanup_intent_tombstone$;
RESET SESSION AUTHORIZATION;
