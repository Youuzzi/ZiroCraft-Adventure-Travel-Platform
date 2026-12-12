-- SG-008 safe image derivative constraints and dedicated processor boundary.
\set ON_ERROR_STOP on

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_variant_worker_test') THEN
    CREATE ROLE media_variant_worker_test NOLOGIN;
  END IF;
END;
$roles$;
GRANT media_variant_processor TO media_variant_worker_test;

DO $privileges$
BEGIN
  IF NOT has_table_privilege('media_variant_processor', 'media_assets', 'SELECT')
     OR NOT has_column_privilege('media_variant_processor', 'media_assets', 'id', 'UPDATE')
     OR has_column_privilege('media_variant_processor', 'media_assets', 'scan_status', 'UPDATE')
     OR has_column_privilege('media_variant_processor', 'media_assets', 'storage_object_version', 'UPDATE')
     OR NOT has_table_privilege('media_variant_processor', 'media_asset_variants', 'INSERT')
     OR NOT has_table_privilege('media_variant_processor', 'audit_events', 'INSERT')
     OR NOT has_table_privilege('media_variant_processor', 'outbox_messages', 'SELECT')
     OR NOT has_column_privilege('media_variant_processor', 'outbox_messages', 'lease_owner', 'UPDATE') THEN
    RAISE EXCEPTION 'Media variant processor privileges do not match the least-privilege contract';
  END IF;
END;
$privileges$;

SELECT gen_random_uuid() AS asset_id \gset
INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES (
  :'asset_id'::uuid, 'private/quarantine/sg008-variant-test-' || :'asset_id',
  'variant-test.jpg', 'image/jpeg', 2048, repeat('a', 64),
  'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN'
);

SET SESSION AUTHORIZATION media_runtime_app_test;
UPDATE media_assets SET storage_object_version = 'source-generation-variant-0001'
WHERE id = :'asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_scanner;
UPDATE media_assets
SET scan_status = 'CLEAN', scanned_at = clock_timestamp(),
    scan_engine = 'ci-variant-test', scan_engine_version = '1.0.0', scan_result_code = 'NO_THREATS'
WHERE id = :'asset_id'::uuid;
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_variant_worker_test;
INSERT INTO media_asset_variants (
  media_asset_id, profile, source_object_version, source_checksum,
  storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
) VALUES
  (:'asset_id'::uuid, 'PUBLIC_THUMBNAIL', 'source-generation-variant-0001', repeat('a', 64),
   'private/derived/' || :'asset_id' || '/thumbnail', 'thumb-generation-0001',
   'image/jpeg', 12000, repeat('b', 64), 480, 320),
  (:'asset_id'::uuid, 'PUBLIC_DISPLAY', 'source-generation-variant-0001', repeat('a', 64),
   'private/derived/' || :'asset_id' || '/display', 'display-generation-0001',
   'image/jpeg', 90000, repeat('c', 64), 1600, 1067);

DO $two_variants$
BEGIN
  IF (SELECT count(*) FROM media_asset_variants
      WHERE media_asset_id = current_setting('sg008.variant_asset_id', true)::uuid) <> 2 THEN
    -- The psql variable is copied below after role switch; this branch is not used.
    NULL;
  END IF;
END;
$two_variants$;
RESET SESSION AUTHORIZATION;

SELECT set_config('sg008.variant_asset_id', :'asset_id', false);

DO $variant_guards$
DECLARE
  caught BOOLEAN := false;
BEGIN
  IF (SELECT count(*) FROM media_asset_variants
      WHERE media_asset_id = current_setting('sg008.variant_asset_id')::uuid) <> 2 THEN
    RAISE EXCEPTION 'Both required safe image profiles must be persisted';
  END IF;

  BEGIN
    INSERT INTO media_asset_variants (
      media_asset_id, profile, source_object_version, source_checksum,
      storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
    ) VALUES (
      current_setting('sg008.variant_asset_id')::uuid, 'PUBLIC_THUMBNAIL',
      'wrong-source-version', repeat('a', 64),
      'private/derived/wrong-version', 'wrong-version', 'image/jpeg', 1000,
      repeat('d', 64), 100, 100
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Variant insert must reject a source version mismatch'; END IF;

  caught := false;
  BEGIN
    INSERT INTO media_asset_variants (
      media_asset_id, profile, source_object_version, source_checksum,
      storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
    ) VALUES (
      current_setting('sg008.variant_asset_id')::uuid, 'PUBLIC_THUMBNAIL',
      'source-generation-variant-0001', repeat('f', 64),
      'private/derived/wrong-checksum', 'wrong-checksum', 'image/jpeg', 1000,
      repeat('e', 64), 100, 100
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Variant insert must reject a source checksum mismatch'; END IF;

  caught := false;
  BEGIN
    INSERT INTO media_asset_variants (
      media_asset_id, profile, source_object_version, source_checksum,
      storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
    ) VALUES (
      current_setting('sg008.variant_asset_id')::uuid, 'PUBLIC_THUMBNAIL',
      'source-generation-variant-0001', repeat('a', 64),
      'public/not-private', 'public-version', 'image/jpeg', 1000,
      repeat('e', 64), 100, 100
    );
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Variant storage key must remain private'; END IF;
END;
$variant_guards$;

DO $immutability$
DECLARE caught BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE media_asset_variants SET checksum = repeat('f', 64)
    WHERE media_asset_id = current_setting('sg008.variant_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Safe variant metadata must be immutable'; END IF;

  caught := false;
  BEGIN
    DELETE FROM media_asset_variants
    WHERE media_asset_id = current_setting('sg008.variant_asset_id')::uuid;
  EXCEPTION WHEN OTHERS THEN caught := true;
  END;
  IF NOT caught THEN RAISE EXCEPTION 'Safe variant rows must not be deleted outside cleanup lifecycle'; END IF;
END;
$immutability$;

DELETE FROM media_asset_variants WHERE media_asset_id = :'asset_id'::uuid;
DELETE FROM media_assets WHERE id = :'asset_id'::uuid;
