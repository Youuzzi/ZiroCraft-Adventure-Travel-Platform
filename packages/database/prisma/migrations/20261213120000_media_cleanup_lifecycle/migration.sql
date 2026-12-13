-- Durable upload-intent cleanup lifecycle and least-privilege worker access.
-- Cleanup is limited to explicitly revoked/expired, unclaimed orphan assets with approved retention.
ALTER TABLE media_asset_upload_intents
  ADD COLUMN delete_reserved_at TIMESTAMPTZ(6),
  ADD COLUMN deleted_at TIMESTAMPTZ(6);

ALTER TABLE media_asset_upload_intents
  DROP CONSTRAINT media_asset_upload_intents_status_ck,
  ADD CONSTRAINT media_asset_upload_intents_status_ck CHECK (
    (status = 'AUTHORIZED' AND uploaded_at IS NULL AND claimed_at IS NULL
      AND delete_reserved_at IS NULL AND deleted_at IS NULL AND expires_at > created_at)
    OR (status = 'UPLOADED' AND uploaded_at IS NOT NULL AND claimed_at IS NULL
      AND delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR (status = 'CLAIMED' AND uploaded_at IS NOT NULL AND claimed_at IS NOT NULL
      AND delete_reserved_at IS NULL AND deleted_at IS NULL
      AND purpose IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT'))
    OR (status = 'EXPIRED' AND uploaded_at IS NULL AND claimed_at IS NULL
      AND delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR (status = 'REVOKED' AND claimed_at IS NULL
      AND delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR (status = 'DELETING' AND claimed_at IS NULL
      AND delete_reserved_at IS NOT NULL AND deleted_at IS NULL)
    OR (status = 'DELETED' AND claimed_at IS NULL
      AND delete_reserved_at IS NOT NULL AND deleted_at IS NOT NULL)
  );

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_delete_order_ck CHECK (
    (delete_reserved_at IS NULL AND deleted_at IS NULL)
    OR (delete_reserved_at IS NOT NULL AND (deleted_at IS NULL OR deleted_at >= delete_reserved_at))
  );

CREATE INDEX media_asset_upload_intents_cleanup_idx
  ON media_asset_upload_intents(status, delete_reserved_at, uploaded_at)
  WHERE status IN ('EXPIRED', 'REVOKED', 'DELETING');

GRANT SELECT ON media_asset_upload_intents, media_asset_variants,
  retention_subjects, retention_assignments, data_retention_policies,
  legal_hold_subjects, legal_hold_cases,
  gallery_items, product_media, page_revision_media, page_revisions, pages,
  site_configuration_revision_media, site_configuration_revisions, site_configurations,
  travel_product_revision_media, travel_product_revisions, travel_products,
  payment_submissions, refund_payouts, expenses,
  payment_exception_resolutions, refund_payout_exceptions
  TO media_cleanup_worker;
GRANT UPDATE (id) ON retention_subjects, retention_assignments,
  legal_hold_subjects, legal_hold_cases TO media_cleanup_worker;
GRANT SELECT ON outbox_messages TO media_cleanup_worker;
GRANT INSERT (deduplication_key, event_type, event_version, aggregate_type, aggregate_id, payload, status)
  ON outbox_messages TO media_cleanup_worker;
GRANT UPDATE (status, available_at, lease_owner, lease_until, attempt_count, last_error, processed_at, dead_lettered_at)
  ON outbox_messages TO media_cleanup_worker;
GRANT UPDATE (status, delete_reserved_at, deleted_at, updated_at)
  ON media_asset_upload_intents TO media_cleanup_worker;
GRANT INSERT ON audit_events TO media_cleanup_worker;

CREATE OR REPLACE FUNCTION guard_media_upload_intent_cleanup()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE cleanup_actor BOOLEAN := current_user = 'media_cleanup_worker'
  OR pg_has_role(current_user, 'media_cleanup_worker', 'member');
BEGIN
  IF NEW.delete_reserved_at IS DISTINCT FROM OLD.delete_reserved_at
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.status IN ('DELETING', 'DELETED') AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT cleanup_actor THEN
      RAISE EXCEPTION 'Media upload intent cleanup requires the dedicated cleanup identity';
    END IF;
  END IF;
  IF OLD.delete_reserved_at IS NOT NULL
     AND NEW.delete_reserved_at IS DISTINCT FROM OLD.delete_reserved_at THEN
    RAISE EXCEPTION 'Media upload intent deletion reservation is immutable';
  END IF;
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'Media upload intent deletion tombstone is immutable';
  END IF;
  IF OLD.status IN ('DELETING', 'DELETED') AND NEW.status NOT IN ('DELETING', 'DELETED') THEN
    RAISE EXCEPTION 'Media upload intent cleanup state cannot be reversed';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER media_asset_upload_intents_cleanup_guard
  BEFORE UPDATE ON media_asset_upload_intents
  FOR EACH ROW EXECUTE FUNCTION guard_media_upload_intent_cleanup();


CREATE OR REPLACE FUNCTION prevent_legal_hold_subject_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  RAISE EXCEPTION 'Legal Hold subject mappings are append-only';
END;
$func$;

CREATE TRIGGER legal_hold_subjects_immutable
  BEFORE UPDATE OR DELETE ON legal_hold_subjects
  FOR EACH ROW EXECUTE FUNCTION prevent_legal_hold_subject_mutation();

-- Serialize new holds and retention assignments with an in-flight asset cleanup reservation.
CREATE OR REPLACE FUNCTION guard_media_hold_during_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $func$
DECLARE reserved_at TIMESTAMPTZ(6);
BEGIN
  IF NEW.subject_type = 'MEDIA_ASSET' THEN
    SELECT storage_delete_reserved_at INTO reserved_at
    FROM media_assets WHERE id = NEW.subject_id FOR UPDATE;
    IF FOUND AND reserved_at IS NOT NULL THEN
      RAISE EXCEPTION 'A Legal Hold cannot be attached after media cleanup reservation';
    END IF;
  ELSIF NEW.subject_type = 'MEDIA_ASSET_UPLOAD_INTENT' THEN
    SELECT delete_reserved_at INTO reserved_at
    FROM media_asset_upload_intents WHERE id = NEW.subject_id FOR UPDATE;
    IF FOUND AND reserved_at IS NOT NULL THEN
      RAISE EXCEPTION 'A Legal Hold cannot be attached after upload intent cleanup reservation';
    END IF;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER legal_hold_subjects_media_cleanup_guard
  BEFORE INSERT ON legal_hold_subjects
  FOR EACH ROW EXECUTE FUNCTION guard_media_hold_during_cleanup();

CREATE OR REPLACE FUNCTION guard_media_retention_assignment_during_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $func$
DECLARE subject_type_value VARCHAR(40); subject_id_value UUID; reserved_at TIMESTAMPTZ(6);
BEGIN
  SELECT subject_type, subject_id INTO subject_type_value, subject_id_value
  FROM retention_subjects WHERE id = NEW.retention_subject_id FOR UPDATE;
  IF subject_type_value = 'MEDIA_ASSET' THEN
    SELECT storage_delete_reserved_at INTO reserved_at
    FROM media_assets WHERE id = subject_id_value FOR UPDATE;
    IF FOUND AND reserved_at IS NOT NULL THEN
      RAISE EXCEPTION 'A retention assignment cannot be appended after media cleanup reservation';
    END IF;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER retention_assignments_media_cleanup_guard
  BEFORE INSERT ON retention_assignments
  FOR EACH ROW EXECUTE FUNCTION guard_media_retention_assignment_during_cleanup();
