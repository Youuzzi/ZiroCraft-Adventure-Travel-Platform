-- SG-008 runtime lifecycle metadata. Provider credentials and adapters remain deployment-owned.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_scanner') THEN
    CREATE ROLE media_scanner NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_delivery_manager') THEN
    CREATE ROLE media_delivery_manager NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_public_delivery') THEN
    CREATE ROLE media_public_delivery NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_cache_invalidation') THEN
    CREATE ROLE media_cache_invalidation NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_cleanup_worker') THEN
    CREATE ROLE media_cleanup_worker NOLOGIN;
  END IF;
END;
$roles$;

ALTER TABLE media_assets
  ADD COLUMN updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  ADD COLUMN storage_object_version VARCHAR(500),
  ADD COLUMN scanned_at TIMESTAMPTZ(6),
  ADD COLUMN scan_engine VARCHAR(120),
  ADD COLUMN scan_engine_version VARCHAR(120),
  ADD COLUMN scan_result_code VARCHAR(80),
  ADD COLUMN public_delivery_blocked_at TIMESTAMPTZ(6),
  ADD COLUMN storage_delete_reserved_at TIMESTAMPTZ(6),
  ADD COLUMN storage_delete_started_at TIMESTAMPTZ(6),
  ADD COLUMN storage_deleted_at TIMESTAMPTZ(6);

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_storage_object_version_ck
    CHECK (storage_object_version IS NULL OR length(btrim(storage_object_version)) BETWEEN 1 AND 500),
  ADD CONSTRAINT media_assets_scan_provenance_ck
    CHECK (
      (scanned_at IS NULL AND scan_engine IS NULL AND scan_engine_version IS NULL AND scan_result_code IS NULL)
      OR
      (scanned_at IS NOT NULL AND storage_object_version IS NOT NULL
        AND length(btrim(scan_engine)) > 0 AND length(btrim(scan_engine_version)) > 0
        AND length(btrim(scan_result_code)) > 0)
    ),
  ADD CONSTRAINT media_assets_public_delivery_latch_ck
    CHECK (public_delivery_blocked_at IS NULL OR purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT')),
  ADD CONSTRAINT media_assets_storage_delete_order_ck
    CHECK (
      (storage_delete_started_at IS NULL OR storage_delete_reserved_at IS NOT NULL)
      AND (storage_deleted_at IS NULL OR storage_delete_started_at IS NOT NULL)
    );

CREATE INDEX media_assets_scan_retry_idx
  ON media_assets(scan_status, created_at)
  WHERE storage_object_version IS NOT NULL;
CREATE INDEX media_assets_storage_cleanup_idx
  ON media_assets(storage_delete_reserved_at, storage_delete_started_at)
  WHERE storage_delete_reserved_at IS NOT NULL;

GRANT SELECT ON media_assets TO media_scanner, media_delivery_manager, media_cleanup_worker;
GRANT SELECT ON outbox_messages TO media_scanner;
GRANT INSERT ON outbox_messages TO media_scanner;
GRANT UPDATE (status, available_at, lease_owner, lease_until, attempt_count, last_error, processed_at, dead_lettered_at)
  ON outbox_messages TO media_scanner;
GRANT INSERT ON audit_events TO media_scanner;
GRANT UPDATE (scan_status, scanned_at, scan_engine, scan_engine_version, scan_result_code, public_delivery_blocked_at)
  ON media_assets TO media_scanner;
GRANT UPDATE (visibility, public_delivery_blocked_at)
  ON media_assets TO media_delivery_manager;
GRANT SELECT ON page_revision_media, page_revisions, pages,
  site_configuration_revision_media, site_configuration_revisions, site_configurations,
  travel_product_revision_media, travel_product_revisions, travel_products,
  gallery_items, product_media TO media_delivery_manager;
GRANT SELECT ON media_assets, page_revision_media, page_revisions, pages,
  site_configuration_revision_media, site_configuration_revisions, site_configurations,
  travel_product_revision_media, travel_product_revisions, travel_products
  TO media_public_delivery;
GRANT SELECT ON page_revision_media, page_revisions,
  site_configuration_revision_media, site_configuration_revisions,
  travel_product_revision_media, travel_product_revisions, travel_products TO media_cache_invalidation;
GRANT SELECT ON outbox_messages TO media_cache_invalidation;
GRANT UPDATE (status, available_at, lease_owner, lease_until, attempt_count, last_error, processed_at, dead_lettered_at)
  ON outbox_messages TO media_cache_invalidation;
GRANT INSERT ON audit_events TO media_cache_invalidation;
GRANT SELECT, INSERT ON idempotency_records TO media_delivery_manager;
GRANT INSERT ON outbox_messages, audit_events TO media_delivery_manager;
GRANT UPDATE (storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at)
  ON media_assets TO media_cleanup_worker;


CREATE OR REPLACE FUNCTION guard_media_asset_identity_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.purpose IS DISTINCT FROM OLD.purpose
     OR NEW.storage_key IS DISTINCT FROM OLD.storage_key
     OR NEW.original_filename IS DISTINCT FROM OLD.original_filename
     OR NEW.mime_type IS DISTINCT FROM OLD.mime_type
     OR NEW.size_bytes IS DISTINCT FROM OLD.size_bytes
     OR NEW.checksum IS DISTINCT FROM OLD.checksum THEN
    RAISE EXCEPTION 'MediaAsset identity and authorized content metadata are immutable';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION guard_media_asset_runtime_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  scanner_actor BOOLEAN := current_user = 'media_scanner'
    OR pg_has_role(current_user, 'media_scanner', 'member');
  delivery_actor BOOLEAN := current_user = 'media_delivery_manager'
    OR pg_has_role(current_user, 'media_delivery_manager', 'member');
  cleanup_actor BOOLEAN := current_user = 'media_cleanup_worker'
    OR pg_has_role(current_user, 'media_cleanup_worker', 'member');
BEGIN
  IF NEW.storage_object_version IS DISTINCT FROM OLD.storage_object_version
     OR NEW.scan_status IS DISTINCT FROM OLD.scan_status
     OR NEW.scanned_at IS DISTINCT FROM OLD.scanned_at
     OR NEW.scan_engine IS DISTINCT FROM OLD.scan_engine
     OR NEW.scan_engine_version IS DISTINCT FROM OLD.scan_engine_version
     OR NEW.scan_result_code IS DISTINCT FROM OLD.scan_result_code
     OR NEW.visibility IS DISTINCT FROM OLD.visibility
     OR NEW.public_delivery_blocked_at IS DISTINCT FROM OLD.public_delivery_blocked_at
     OR NEW.storage_delete_reserved_at IS DISTINCT FROM OLD.storage_delete_reserved_at
     OR NEW.storage_delete_started_at IS DISTINCT FROM OLD.storage_delete_started_at
     OR NEW.storage_deleted_at IS DISTINCT FROM OLD.storage_deleted_at THEN
    NEW.updated_at := clock_timestamp();
  END IF;

  IF OLD.storage_object_version IS NOT NULL
     AND NEW.storage_object_version IS DISTINCT FROM OLD.storage_object_version THEN
    RAISE EXCEPTION 'MediaAsset storage object version is immutable once pinned';
  END IF;

  IF NEW.scan_status IS DISTINCT FROM OLD.scan_status
     OR NEW.scanned_at IS DISTINCT FROM OLD.scanned_at
     OR NEW.scan_engine IS DISTINCT FROM OLD.scan_engine
     OR NEW.scan_engine_version IS DISTINCT FROM OLD.scan_engine_version
     OR NEW.scan_result_code IS DISTINCT FROM OLD.scan_result_code THEN
    IF NOT scanner_actor THEN
      RAISE EXCEPTION 'MediaAsset scan state requires the dedicated scanner identity';
    END IF;
    IF NOT (
      (OLD.scan_status = 'PENDING_SCAN' AND NEW.scan_status IN ('CLEAN', 'REJECTED', 'QUARANTINED'))
      OR (OLD.scan_status = 'CLEAN' AND NEW.scan_status IN ('REJECTED', 'QUARANTINED'))
    ) THEN
      RAISE EXCEPTION 'MediaAsset scanner result transition is not allowed';
    END IF;
    IF NEW.scan_status = 'CLEAN'
       AND (NEW.storage_object_version IS NULL OR NEW.scanned_at IS NULL
         OR NEW.scan_engine IS NULL OR NEW.scan_engine_version IS NULL OR NEW.scan_result_code IS NULL) THEN
      RAISE EXCEPTION 'CLEAN media requires a pinned object version and complete scanner provenance';
    END IF;
    IF NEW.scan_status IN ('REJECTED', 'QUARANTINED')
       AND NEW.visibility = 'PUBLIC' THEN
      NEW.public_delivery_blocked_at := COALESCE(OLD.public_delivery_blocked_at, clock_timestamp());
    END IF;
  END IF;

  IF NEW.visibility IS DISTINCT FROM OLD.visibility THEN
    IF NOT delivery_actor THEN
      RAISE EXCEPTION 'MediaAsset visibility requires the dedicated delivery manager identity';
    END IF;
    IF NEW.visibility = 'PUBLIC' AND (
      NEW.purpose NOT IN ('CMS_CONTENT', 'CATALOG_CONTENT')
      OR NEW.scan_status <> 'CLEAN' OR NEW.storage_object_version IS NULL
      OR NEW.storage_delete_reserved_at IS NOT NULL
      OR NEW.storage_delete_started_at IS NOT NULL OR NEW.storage_deleted_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Only CLEAN, pinned, non-deleting CMS/Catalog media may become PUBLIC';
    END IF;
  END IF;

  IF NEW.public_delivery_blocked_at IS DISTINCT FROM OLD.public_delivery_blocked_at
     AND NOT scanner_actor AND NOT delivery_actor THEN
    RAISE EXCEPTION 'MediaAsset public delivery latch requires an authorized lifecycle identity';
  END IF;
  IF OLD.public_delivery_blocked_at IS NOT NULL AND NEW.public_delivery_blocked_at IS NULL
     AND NOT delivery_actor THEN
    RAISE EXCEPTION 'Only the delivery manager may reopen a blocked MediaAsset';
  END IF;

  IF NEW.storage_delete_reserved_at IS DISTINCT FROM OLD.storage_delete_reserved_at
     OR NEW.storage_delete_started_at IS DISTINCT FROM OLD.storage_delete_started_at
     OR NEW.storage_deleted_at IS DISTINCT FROM OLD.storage_deleted_at THEN
    IF NOT cleanup_actor THEN
      RAISE EXCEPTION 'MediaAsset storage deletion lifecycle requires the dedicated cleanup identity';
    END IF;
    IF OLD.storage_delete_reserved_at IS NOT NULL
       AND NEW.storage_delete_reserved_at IS DISTINCT FROM OLD.storage_delete_reserved_at THEN
      RAISE EXCEPTION 'MediaAsset storage deletion reservation is immutable';
    END IF;
    IF OLD.storage_delete_started_at IS NOT NULL
       AND NEW.storage_delete_started_at IS DISTINCT FROM OLD.storage_delete_started_at THEN
      RAISE EXCEPTION 'MediaAsset storage deletion start is immutable';
    END IF;
    IF OLD.storage_deleted_at IS NOT NULL
       AND NEW.storage_deleted_at IS DISTINCT FROM OLD.storage_deleted_at THEN
      RAISE EXCEPTION 'MediaAsset storage deletion tombstone is immutable';
    END IF;
  END IF;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER media_assets_runtime_lifecycle_guard
  BEFORE UPDATE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION guard_media_asset_runtime_lifecycle();
