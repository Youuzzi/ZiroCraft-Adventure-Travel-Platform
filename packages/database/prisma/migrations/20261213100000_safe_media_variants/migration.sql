-- Safe CMS/Catalog derivatives are immutable, version-pinned and never public objects.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_variant_processor') THEN
    CREATE ROLE media_variant_processor NOLOGIN;
  END IF;
END;
$roles$;

CREATE TABLE media_asset_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_asset_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  profile VARCHAR(32) NOT NULL,
  source_object_version VARCHAR(500) NOT NULL,
  source_checksum VARCHAR(128) NOT NULL,
  storage_key VARCHAR(500) NOT NULL UNIQUE,
  storage_object_version VARCHAR(500) NOT NULL,
  mime_type VARCHAR(160) NOT NULL,
  size_bytes BIGINT NOT NULL,
  checksum VARCHAR(128) NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT media_asset_variants_profile_ck CHECK (profile IN ('PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY')),
  CONSTRAINT media_asset_variants_source_version_ck CHECK (length(btrim(source_object_version)) BETWEEN 1 AND 500),
  CONSTRAINT media_asset_variants_storage_version_ck CHECK (length(btrim(storage_object_version)) BETWEEN 1 AND 500),
  CONSTRAINT media_asset_variants_private_key_ck CHECK (storage_key LIKE 'private/derived/%'),
  CONSTRAINT media_asset_variants_mime_ck CHECK (mime_type IN ('image/jpeg', 'image/png')),
  CONSTRAINT media_asset_variants_size_ck CHECK (size_bytes BETWEEN 1 AND 10485760),
  CONSTRAINT media_asset_variants_checksum_ck CHECK (checksum ~ '^[a-f0-9]{64}$' AND source_checksum ~ '^[a-f0-9]{64}$'),
  CONSTRAINT media_asset_variants_dimensions_ck CHECK (width BETWEEN 1 AND 12000 AND height BETWEEN 1 AND 12000 AND width::BIGINT * height::BIGINT <= 40000000),
  CONSTRAINT media_asset_variants_asset_profile_uq UNIQUE (media_asset_id, profile)
);

CREATE INDEX media_asset_variants_source_idx
  ON media_asset_variants(media_asset_id, source_object_version);

GRANT SELECT ON media_asset_variants TO media_delivery_manager, media_public_delivery, media_cache_invalidation, media_cleanup_worker;
GRANT SELECT, INSERT ON media_asset_variants TO media_variant_processor;
GRANT SELECT ON media_assets TO media_variant_processor;
-- Minimal UPDATE privilege is required by PostgreSQL row-locking clauses; no mutable asset columns are granted.
GRANT UPDATE (id) ON media_assets TO media_variant_processor;
GRANT INSERT ON audit_events TO media_variant_processor;
GRANT SELECT ON outbox_messages TO media_variant_processor;
GRANT INSERT ON outbox_messages TO media_variant_processor;
GRANT UPDATE (status, available_at, lease_owner, lease_until, attempt_count, last_error, processed_at, dead_lettered_at)
  ON outbox_messages TO media_variant_processor;

CREATE OR REPLACE FUNCTION guard_media_asset_variant_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  asset media_assets%ROWTYPE;
  processor_actor BOOLEAN := current_user = 'media_variant_processor'
    OR pg_has_role(current_user, 'media_variant_processor', 'member');
BEGIN
  IF NOT processor_actor THEN
    RAISE EXCEPTION 'MediaAssetVariant insert requires the dedicated processor identity';
  END IF;
  SELECT * INTO asset FROM media_assets WHERE id = NEW.media_asset_id FOR KEY SHARE;
  IF NOT FOUND OR asset.purpose NOT IN ('CMS_CONTENT', 'CATALOG_CONTENT')
     OR asset.scan_status <> 'CLEAN'
     OR asset.storage_object_version IS DISTINCT FROM NEW.source_object_version
     OR asset.checksum IS DISTINCT FROM NEW.source_checksum
     OR asset.storage_delete_reserved_at IS NOT NULL
     OR asset.storage_delete_started_at IS NOT NULL
     OR asset.storage_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'MediaAssetVariant source must be a CLEAN, pinned, non-deleting CMS/Catalog asset';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER media_asset_variants_insert_guard
  BEFORE INSERT ON media_asset_variants
  FOR EACH ROW EXECUTE FUNCTION guard_media_asset_variant_insert();

CREATE OR REPLACE FUNCTION guard_media_asset_variant_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  RAISE EXCEPTION 'MediaAssetVariant records are immutable';
END;
$func$;

CREATE TRIGGER media_asset_variants_immutable
  BEFORE UPDATE OR DELETE ON media_asset_variants
  FOR EACH ROW EXECUTE FUNCTION guard_media_asset_variant_immutable();
