-- Media Runtime scanner/publication serialization probe using independent PostgreSQL sessions.
\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS dblink;

SELECT gen_random_uuid() AS publish_then_reject_asset_id,
       gen_random_uuid() AS reject_then_publish_asset_id
\gset

CREATE TEMP TABLE media_runtime_race_fixture (
  publish_then_reject_asset_id UUID,
  reject_then_publish_asset_id UUID
);
INSERT INTO media_runtime_race_fixture VALUES (
  :'publish_then_reject_asset_id'::uuid,
  :'reject_then_publish_asset_id'::uuid
);

INSERT INTO media_assets (
  id, storage_key, original_filename, mime_type, size_bytes, checksum,
  purpose, visibility, scan_status
) VALUES
  (:'publish_then_reject_asset_id'::uuid,
   'private/quarantine/media-race-publish-first-' || :'publish_then_reject_asset_id',
   'publish-first.png', 'image/png', 128, repeat('a', 64),
   'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN'),
  (:'reject_then_publish_asset_id'::uuid,
   'private/quarantine/media-race-scan-first-' || :'reject_then_publish_asset_id',
   'scan-first.png', 'image/png', 128, repeat('b', 64),
   'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN');

SET SESSION AUTHORIZATION media_runtime_app_test;
UPDATE media_assets SET storage_object_version = 'media-race-source-v1'
WHERE id IN (:'publish_then_reject_asset_id'::uuid, :'reject_then_publish_asset_id'::uuid);
RESET SESSION AUTHORIZATION;

SET SESSION AUTHORIZATION media_scanner;
UPDATE media_assets
SET scan_status = 'CLEAN', scanned_at = clock_timestamp(),
    scan_engine = 'ci-race-engine', scan_engine_version = '1.0.0', scan_result_code = 'NO_THREATS'
WHERE id IN (:'publish_then_reject_asset_id'::uuid, :'reject_then_publish_asset_id'::uuid);
RESET SESSION AUTHORIZATION;

DO $media_runtime_concurrency$
DECLARE
  fixture RECORD;
  statement_sql TEXT;
  returned_id UUID;
  affected_rows BIGINT;
  final_status TEXT;
  final_visibility TEXT;
  final_latch TIMESTAMPTZ;
BEGIN
  SELECT * INTO STRICT fixture FROM media_runtime_race_fixture;

  PERFORM dblink_connect(
    'media_runtime_delivery',
    format('dbname=%s user=%s', current_database(), session_user)
  );
  PERFORM dblink_connect(
    'media_runtime_scanner',
    format('dbname=%s user=%s', current_database(), session_user)
  );
  PERFORM dblink_exec('media_runtime_delivery', 'SET ROLE media_delivery_manager');
  PERFORM dblink_exec('media_runtime_scanner', 'SET ROLE media_scanner');

  -- Race A: publication obtains the asset lock first; scanner must wait, then
  -- reject the now-public asset and atomically set the delivery block latch.
  PERFORM dblink_exec('media_runtime_delivery', 'BEGIN');
  PERFORM dblink_exec('media_runtime_scanner', 'BEGIN');
  statement_sql := format(
    'UPDATE media_assets SET visibility = %L WHERE id = %L::uuid AND scan_status = %L RETURNING id',
    'PUBLIC', fixture.publish_then_reject_asset_id, 'CLEAN'
  );
  IF dblink_send_query('media_runtime_delivery', statement_sql) <> 1 THEN
    RAISE EXCEPTION 'Media delivery publication update could not be dispatched';
  END IF;
  SELECT id INTO returned_id
  FROM dblink_get_result('media_runtime_delivery') AS result(id UUID);
  IF returned_id IS DISTINCT FROM fixture.publish_then_reject_asset_id THEN
    RAISE EXCEPTION 'Media delivery publication did not update the CLEAN asset';
  END IF;
  PERFORM result.id FROM dblink_get_result('media_runtime_delivery') AS result(id UUID);

  statement_sql := format(
    'UPDATE media_assets SET scan_status = %L, scanned_at = clock_timestamp(), '
    'scan_engine = %L, scan_engine_version = %L, scan_result_code = %L '
    'WHERE id = %L::uuid AND scan_status = %L RETURNING id',
    'REJECTED', 'ci-race-engine', '1.0.1', 'MALWARE_DETECTED',
    fixture.publish_then_reject_asset_id, 'CLEAN'
  );
  IF dblink_send_query('media_runtime_scanner', statement_sql) <> 1 THEN
    RAISE EXCEPTION 'Media scanner rejection update could not be dispatched';
  END IF;
  PERFORM pg_sleep(0.2);
  IF dblink_is_busy('media_runtime_scanner') <> 1 THEN
    RAISE EXCEPTION 'Scanner did not wait for the concurrent publication row lock';
  END IF;

  PERFORM dblink_exec('media_runtime_delivery', 'COMMIT');
  SELECT id INTO returned_id
  FROM dblink_get_result('media_runtime_scanner') AS result(id UUID);
  IF returned_id IS DISTINCT FROM fixture.publish_then_reject_asset_id THEN
    RAISE EXCEPTION 'Scanner did not apply rejection after publication committed';
  END IF;
  PERFORM result.id FROM dblink_get_result('media_runtime_scanner') AS result(id UUID);
  PERFORM dblink_exec('media_runtime_scanner', 'COMMIT');

  SELECT scan_status, visibility, public_delivery_blocked_at
  INTO final_status, final_visibility, final_latch
  FROM media_assets WHERE id = fixture.publish_then_reject_asset_id;
  IF final_status <> 'REJECTED' OR final_visibility <> 'PUBLIC' OR final_latch IS NULL THEN
    RAISE EXCEPTION 'Publication-first race did not finish blocked: status %, visibility %, latch %',
      final_status, final_visibility, final_latch;
  END IF;

  -- Race B: scanner obtains the asset lock first; a waiting publication update
  -- must re-evaluate CLEAN after the scanner commits and therefore affect zero rows.
  PERFORM dblink_exec('media_runtime_delivery', 'BEGIN');
  PERFORM dblink_exec('media_runtime_scanner', 'BEGIN');
  statement_sql := format(
    'UPDATE media_assets SET scan_status = %L, scanned_at = clock_timestamp(), '
    'scan_engine = %L, scan_engine_version = %L, scan_result_code = %L '
    'WHERE id = %L::uuid AND scan_status = %L RETURNING id',
    'REJECTED', 'ci-race-engine', '1.0.1', 'MALWARE_DETECTED',
    fixture.reject_then_publish_asset_id, 'CLEAN'
  );
  IF dblink_send_query('media_runtime_scanner', statement_sql) <> 1 THEN
    RAISE EXCEPTION 'Second media scanner update could not be dispatched';
  END IF;
  SELECT id INTO returned_id
  FROM dblink_get_result('media_runtime_scanner') AS result(id UUID);
  IF returned_id IS DISTINCT FROM fixture.reject_then_publish_asset_id THEN
    RAISE EXCEPTION 'Scanner-first race did not acquire the asset row';
  END IF;
  PERFORM result.id FROM dblink_get_result('media_runtime_scanner') AS result(id UUID);

  statement_sql := format(
    'UPDATE media_assets SET visibility = %L '
    'WHERE id = %L::uuid AND scan_status = %L RETURNING id',
    'PUBLIC', fixture.reject_then_publish_asset_id, 'CLEAN'
  );
  IF dblink_send_query('media_runtime_delivery', statement_sql) <> 1 THEN
    RAISE EXCEPTION 'Second media delivery update could not be dispatched';
  END IF;
  PERFORM pg_sleep(0.2);
  IF dblink_is_busy('media_runtime_delivery') <> 1 THEN
    RAISE EXCEPTION 'Publication did not wait for the concurrent scanner row lock';
  END IF;

  PERFORM dblink_exec('media_runtime_scanner', 'COMMIT');
  SELECT count(*) INTO affected_rows
  FROM dblink_get_result('media_runtime_delivery') AS result(id UUID);
  PERFORM result.id FROM dblink_get_result('media_runtime_delivery') AS result(id UUID);
  PERFORM dblink_exec('media_runtime_delivery', 'COMMIT');
  IF affected_rows <> 0 THEN
    RAISE EXCEPTION 'Publication succeeded after scanner rejection; affected rows %', affected_rows;
  END IF;

  SELECT scan_status, visibility
  INTO final_status, final_visibility
  FROM media_assets WHERE id = fixture.reject_then_publish_asset_id;
  IF final_status <> 'REJECTED' OR final_visibility <> 'PRIVATE' THEN
    RAISE EXCEPTION 'Scanner-first race unexpectedly exposed media: status %, visibility %',
      final_status, final_visibility;
  END IF;

  PERFORM dblink_disconnect('media_runtime_delivery');
  PERFORM dblink_disconnect('media_runtime_scanner');
END;
$media_runtime_concurrency$;

DELETE FROM media_assets
WHERE id IN (:'publish_then_reject_asset_id'::uuid, :'reject_then_publish_asset_id'::uuid);
DROP TABLE media_runtime_race_fixture;
