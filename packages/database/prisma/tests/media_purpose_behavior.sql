-- SG-008 database behavior probes. Runs inside a transaction and leaves no rows behind.
BEGIN;

DO $sg008_tests$
DECLARE
  v_cms_asset uuid;
  v_catalog_asset uuid;
  v_expired_asset uuid;
  v_cms_intent uuid;
  v_expired_intent uuid;
  v_rejected boolean;
BEGIN
  INSERT INTO media_assets (
    storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status
  ) VALUES (
    'sg008-test/' || gen_random_uuid()::text, 'cms-test.png', 'image/png', 32,
    repeat('a', 64), 'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN'
  ) RETURNING id INTO v_cms_asset;

  INSERT INTO media_assets (
    storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status
  ) VALUES (
    'sg008-test/' || gen_random_uuid()::text, 'catalog-test.jpg', 'image/jpeg', 32,
    repeat('b', 64), 'CATALOG_CONTENT', 'PUBLIC', 'PENDING_SCAN'
  ) RETURNING id INTO v_catalog_asset;

  INSERT INTO media_asset_upload_intents (
    media_asset_id, purpose, status, expires_at
  ) VALUES (
    v_cms_asset, 'CMS_CONTENT', 'AUTHORIZED', clock_timestamp() + interval '15 minutes'
  ) RETURNING id INTO v_cms_intent;

  v_rejected := false;
  BEGIN
    INSERT INTO media_asset_upload_intents (
      media_asset_id, purpose, status, expires_at, uploaded_at
    ) VALUES (
      v_catalog_asset, 'CATALOG_CONTENT', 'UPLOADED',
      clock_timestamp() + interval '15 minutes', clock_timestamp()
    );
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'New upload intent must start in AUTHORIZED state';
  END IF;

  UPDATE media_asset_upload_intents
  SET status = 'UPLOADED', uploaded_at = clock_timestamp(), updated_at = clock_timestamp()
  WHERE id = v_cms_intent;

  v_rejected := false;
  BEGIN
    UPDATE media_asset_upload_intents
    SET status = 'CLAIMED', claimed_at = clock_timestamp(), updated_at = clock_timestamp()
    WHERE id = v_cms_intent;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'CMS_CONTENT upload intent must not transition to CLAIMED';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE media_assets SET purpose = 'CATALOG_CONTENT' WHERE id = v_cms_asset;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'MediaAsset purpose update must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE media_assets SET storage_key = 'sg008-test/rewritten-key' WHERE id = v_cms_asset;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'MediaAsset storage_key update must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO media_assets (
      storage_key, original_filename, mime_type, size_bytes, checksum,
      purpose, visibility, scan_status
    ) VALUES (
      'sg008-test/' || gen_random_uuid()::text, 'invalid.bin', 'application/octet-stream', 32,
      repeat('c', 64), 'UNCLASSIFIED', 'PRIVATE', 'PENDING_SCAN'
    );
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Unknown MediaAsset purpose must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO media_assets (
      storage_key, original_filename, mime_type, size_bytes, checksum,
      purpose, visibility, scan_status
    ) VALUES (
      'sg008-test/' || gen_random_uuid()::text, 'restricted-cms.png', 'image/png', 32,
      repeat('d', 64), 'CMS_CONTENT', 'RESTRICTED', 'PENDING_SCAN'
    );
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'CMS_CONTENT with RESTRICTED visibility must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO media_assets (
      storage_key, original_filename, mime_type, size_bytes, checksum,
      purpose, visibility, scan_status
    ) VALUES (
      'sg008-test/' || gen_random_uuid()::text, 'public-proof.png', 'image/png', 32,
      repeat('e', 64), 'PAYMENT_PROOF', 'PUBLIC', 'PENDING_SCAN'
    );
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'PAYMENT_PROOF with PUBLIC visibility must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO media_asset_upload_intents (
      media_asset_id, purpose, status, expires_at, booking_id
    ) VALUES (
      v_catalog_asset, 'CATALOG_CONTENT', 'AUTHORIZED', clock_timestamp() + interval '15 minutes', gen_random_uuid()
    );
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'CMS_CONTENT upload intent must not accept a financial target';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO media_asset_upload_intents (
      media_asset_id, purpose, status, expires_at
    ) VALUES (
      v_catalog_asset, 'CMS_CONTENT', 'AUTHORIZED', clock_timestamp() + interval '15 minutes'
    );
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Upload intent composite FK must reject a purpose different from its MediaAsset';
  END IF;

  INSERT INTO media_assets (
    storage_key, original_filename, mime_type, size_bytes, checksum,
    purpose, visibility, scan_status, created_at
  ) VALUES (
    'sg008-test/' || gen_random_uuid()::text, 'expired-test.png', 'image/png', 32,
    repeat('f', 64), 'CMS_CONTENT', 'PRIVATE', 'PENDING_SCAN', clock_timestamp() - interval '1 hour'
  ) RETURNING id INTO v_expired_asset;

  INSERT INTO media_asset_upload_intents (
    media_asset_id, purpose, status, expires_at, created_at, updated_at
  ) VALUES (
    v_expired_asset, 'CMS_CONTENT', 'AUTHORIZED',
    clock_timestamp() - interval '1 minute',
    clock_timestamp() - interval '1 hour',
    clock_timestamp() - interval '1 hour'
  ) RETURNING id INTO v_expired_intent;

  v_rejected := false;
  BEGIN
    UPDATE media_asset_upload_intents
    SET status = 'UPLOADED', uploaded_at = clock_timestamp(), updated_at = clock_timestamp()
    WHERE id = v_expired_intent;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Expired upload authorization must not become UPLOADED';
  END IF;

  UPDATE media_asset_upload_intents
  SET status = 'EXPIRED', updated_at = clock_timestamp()
  WHERE id = v_expired_intent;

  CREATE TEMP TABLE sg008_catalog_media_guard_probe (media_asset_id uuid);
  CREATE TRIGGER sg008_catalog_media_guard_probe_trigger
    BEFORE INSERT OR UPDATE ON sg008_catalog_media_guard_probe
    FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CATALOG_CONTENT');

  INSERT INTO sg008_catalog_media_guard_probe VALUES (v_catalog_asset);

  v_rejected := false;
  BEGIN
    INSERT INTO sg008_catalog_media_guard_probe VALUES (v_cms_asset);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Catalog purpose guard must reject CMS_CONTENT';
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE sg008_catalog_media_guard_probe
    SET media_asset_id = v_cms_asset;
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Catalog purpose guard must reject wrong-purpose UPDATE';
  END IF;

  CREATE TEMP TABLE sg008_cms_media_guard_probe (media_asset_id uuid);
  CREATE TRIGGER sg008_cms_media_guard_probe_trigger
    BEFORE INSERT OR UPDATE ON sg008_cms_media_guard_probe
    FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CMS_CONTENT');

  INSERT INTO sg008_cms_media_guard_probe VALUES (v_cms_asset);

  v_rejected := false;
  BEGIN
    INSERT INTO sg008_cms_media_guard_probe VALUES (v_catalog_asset);
  EXCEPTION WHEN OTHERS THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'CMS purpose guard must reject CATALOG_CONTENT';
  END IF;
END;
$sg008_tests$;

ROLLBACK;
