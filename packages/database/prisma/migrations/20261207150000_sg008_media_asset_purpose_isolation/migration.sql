-- SG-008: immutable media purpose, typed upload intents, and source-bound financial proof claims.
-- The preflight intentionally fails closed. Cross-purpose/financial-reuse/orphan rows require
-- an operator-reviewed storage copy/quarantine manifest before this migration can proceed.

DO $preflight$
DECLARE
  v_orphans integer;
  v_cross_purpose integer;
  v_financial_reuse integer;
  v_visibility_mismatch integer;
  v_invalid_metadata integer;
BEGIN
  WITH media_refs AS (
    SELECT media_asset_id, 'CMS_CONTENT'::text AS purpose, 'gallery_items'::text AS source_table, id::text AS source_id FROM gallery_items
    UNION ALL SELECT media_asset_id, 'CMS_CONTENT', 'page_revision_media', id::text FROM page_revision_media
    UNION ALL SELECT media_asset_id, 'CMS_CONTENT', 'site_configuration_revision_media', id::text FROM site_configuration_revision_media
    UNION ALL SELECT media_asset_id, 'CATALOG_CONTENT', 'product_media', id::text FROM product_media
    UNION ALL SELECT media_asset_id, 'CATALOG_CONTENT', 'travel_product_revision_media', id::text FROM travel_product_revision_media
    UNION ALL SELECT proof_media_asset_id, 'PAYMENT_PROOF', 'payment_submissions', id::text FROM payment_submissions WHERE proof_media_asset_id IS NOT NULL
    UNION ALL SELECT proof_media_asset_id, 'REFUND_PROOF', 'refund_payouts', id::text FROM refund_payouts WHERE proof_media_asset_id IS NOT NULL
    UNION ALL SELECT attachment_media_asset_id, 'EXPENSE_ATTACHMENT', 'expenses', id::text FROM expenses WHERE attachment_media_asset_id IS NOT NULL
  ),
  classified AS (
    SELECT
      media_asset_id,
      ARRAY_AGG(DISTINCT purpose) AS purposes,
      COUNT(DISTINCT purpose) AS purpose_count,
      COUNT(DISTINCT source_table || ':' || source_id)
        FILTER (WHERE purpose IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT')) AS financial_source_count
    FROM media_refs
    GROUP BY media_asset_id
  )
  SELECT
    COUNT(*) FILTER (WHERE c.media_asset_id IS NULL),
    COUNT(*) FILTER (WHERE c.purpose_count > 1),
    COUNT(*) FILTER (
      WHERE c.purpose_count = 1
        AND c.purposes && ARRAY['PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT']::text[]
        AND c.financial_source_count > 1
    ),
    COUNT(*) FILTER (
      WHERE c.purpose_count = 1
        AND (
          (c.purposes && ARRAY['PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT']::text[] AND ma.visibility <> 'RESTRICTED')
          OR (c.purposes && ARRAY['CMS_CONTENT', 'CATALOG_CONTENT']::text[] AND ma.visibility = 'RESTRICTED')
        )
    ),
    COUNT(*) FILTER (
      WHERE ma.storage_key IS NULL OR BTRIM(ma.storage_key) = ''
         OR ma.checksum IS NULL OR BTRIM(ma.checksum) = ''
         OR ma.size_bytes <= 0
    )
  INTO v_orphans, v_cross_purpose, v_financial_reuse, v_visibility_mismatch, v_invalid_metadata
  FROM media_assets ma
  LEFT JOIN classified c ON c.media_asset_id = ma.id;

  IF v_orphans > 0 THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: % orphan/unclassified MediaAsset rows require provenance review or quarantine', v_orphans;
  END IF;
  IF v_cross_purpose > 0 THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: % cross-purpose MediaAsset rows require object split and association remap', v_cross_purpose;
  END IF;
  IF v_financial_reuse > 0 THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: % financial assets are reused across source rows and must be split per source', v_financial_reuse;
  END IF;
  IF v_visibility_mismatch > 0 THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: % assets violate the purpose/visibility matrix and require reviewed remediation', v_visibility_mismatch;
  END IF;
  IF v_invalid_metadata > 0 THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: % assets have invalid storage metadata', v_invalid_metadata;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM refund_payouts rp
    WHERE NOT EXISTS (
      SELECT 1
      FROM refund_payout_attempts rpa
      WHERE rpa.payout_id = rp.id
        AND rpa.refund_id = rp.refund_id
        AND rpa.status = 'SUCCEEDED'
    )
  ) THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: a RefundPayout has no matching SUCCEEDED RefundPayoutAttempt';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM refund_payouts rp
    JOIN refund_payout_attempts rpa
      ON rpa.payout_id = rp.id
     AND rpa.refund_id = rp.refund_id
    WHERE rpa.status = 'SUCCEEDED'
      AND (rpa.intended_amount <> rp.amount OR rpa.currency <> rp.currency)
  ) THEN
    RAISE EXCEPTION 'SG-008 preflight blocked: RefundPayout amount/currency differs from its successful attempt';
  END IF;
END;
$preflight$;

ALTER TABLE media_assets
  ADD COLUMN purpose varchar(32);

-- Financial evidence must not be detached by ON DELETE SET NULL.
ALTER TABLE expenses
  DROP CONSTRAINT expenses_attachment_media_asset_id_fkey,
  ADD CONSTRAINT expenses_attachment_media_asset_id_fkey
    FOREIGN KEY (attachment_media_asset_id)
    REFERENCES media_assets (id) ON DELETE RESTRICT ON UPDATE RESTRICT;

WITH media_refs AS (
  SELECT media_asset_id, 'CMS_CONTENT'::text AS purpose FROM gallery_items
  UNION ALL SELECT media_asset_id, 'CMS_CONTENT' FROM page_revision_media
  UNION ALL SELECT media_asset_id, 'CMS_CONTENT' FROM site_configuration_revision_media
  UNION ALL SELECT media_asset_id, 'CATALOG_CONTENT' FROM product_media
  UNION ALL SELECT media_asset_id, 'CATALOG_CONTENT' FROM travel_product_revision_media
  UNION ALL SELECT proof_media_asset_id, 'PAYMENT_PROOF' FROM payment_submissions WHERE proof_media_asset_id IS NOT NULL
  UNION ALL SELECT proof_media_asset_id, 'REFUND_PROOF' FROM refund_payouts WHERE proof_media_asset_id IS NOT NULL
  UNION ALL SELECT attachment_media_asset_id, 'EXPENSE_ATTACHMENT' FROM expenses WHERE attachment_media_asset_id IS NOT NULL
),
classified AS (
  SELECT media_asset_id, MIN(purpose) AS purpose
  FROM media_refs
  GROUP BY media_asset_id
)
UPDATE media_assets ma
SET purpose = c.purpose
FROM classified c
WHERE c.media_asset_id = ma.id;

ALTER TABLE media_assets
  ALTER COLUMN purpose SET NOT NULL,
  ADD CONSTRAINT media_assets_purpose_ck
    CHECK (purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT', 'PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT')),
  ADD CONSTRAINT media_assets_purpose_visibility_ck
    CHECK (
      (purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT') AND visibility IN ('PUBLIC', 'PRIVATE'))
      OR (purpose IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT') AND visibility = 'RESTRICTED')
    );

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_id_purpose_key UNIQUE (id, purpose);

CREATE INDEX media_assets_purpose_scan_visibility_idx
  ON media_assets (purpose, scan_status, visibility);

CREATE TABLE media_asset_upload_intents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  media_asset_id uuid NOT NULL,
  purpose varchar(32) NOT NULL,
  booking_id uuid,
  refund_payout_attempt_id uuid,
  expense_id uuid,
  status varchar(24) NOT NULL,
  expires_at timestamptz(6) NOT NULL,
  uploaded_at timestamptz(6),
  claimed_at timestamptz(6),
  created_by_user_id uuid,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT media_asset_upload_intents_pkey PRIMARY KEY (id),
  CONSTRAINT media_asset_upload_intents_media_asset_id_key UNIQUE (media_asset_id),
  CONSTRAINT media_asset_upload_intents_media_asset_id_purpose_key UNIQUE (media_asset_id, purpose),
  CONSTRAINT media_asset_upload_intents_media_asset_purpose_fkey
    FOREIGN KEY (media_asset_id, purpose)
    REFERENCES media_assets (id, purpose) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT media_asset_upload_intents_booking_id_fkey
    FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT media_asset_upload_intents_refund_payout_attempt_id_fkey
    FOREIGN KEY (refund_payout_attempt_id) REFERENCES refund_payout_attempts (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT media_asset_upload_intents_expense_id_fkey
    FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT media_asset_upload_intents_created_by_user_id_fkey
    FOREIGN KEY (created_by_user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT media_asset_upload_intents_purpose_ck
    CHECK (purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT', 'PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT')),
  CONSTRAINT media_asset_upload_intents_target_shape_ck
    CHECK (
      (purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT')
        AND booking_id IS NULL AND refund_payout_attempt_id IS NULL AND expense_id IS NULL)
      OR (purpose = 'PAYMENT_PROOF'
        AND booking_id IS NOT NULL AND refund_payout_attempt_id IS NULL AND expense_id IS NULL)
      OR (purpose = 'REFUND_PROOF'
        AND booking_id IS NULL AND refund_payout_attempt_id IS NOT NULL AND expense_id IS NULL)
      OR (purpose = 'EXPENSE_ATTACHMENT'
        AND booking_id IS NULL AND refund_payout_attempt_id IS NULL AND expense_id IS NOT NULL)
    ),
  CONSTRAINT media_asset_upload_intents_status_ck
    CHECK (
      (status = 'AUTHORIZED' AND uploaded_at IS NULL AND claimed_at IS NULL AND expires_at > created_at)
      OR (status = 'UPLOADED' AND uploaded_at IS NOT NULL AND claimed_at IS NULL)
      OR (status = 'CLAIMED' AND uploaded_at IS NOT NULL AND claimed_at IS NOT NULL
        AND purpose IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT'))
      OR (status = 'EXPIRED' AND uploaded_at IS NULL AND claimed_at IS NULL)
      OR (status = 'REVOKED' AND claimed_at IS NULL)
    )
);

CREATE INDEX media_asset_upload_intents_status_expires_idx
  ON media_asset_upload_intents (status, expires_at);
CREATE INDEX media_asset_upload_intents_purpose_status_uploaded_idx
  ON media_asset_upload_intents (purpose, status, uploaded_at);
CREATE INDEX media_asset_upload_intents_booking_id_idx
  ON media_asset_upload_intents (booking_id);
CREATE INDEX media_asset_upload_intents_refund_payout_attempt_id_idx
  ON media_asset_upload_intents (refund_payout_attempt_id);
CREATE INDEX media_asset_upload_intents_expense_id_idx
  ON media_asset_upload_intents (expense_id);
CREATE INDEX media_asset_upload_intents_created_by_user_id_idx
  ON media_asset_upload_intents (created_by_user_id);

-- Backfill only unambiguous legacy financial evidence. uploaded_at is estimated from
-- MediaAsset.created_at because the legacy schema did not persist a verified upload timestamp.
-- claimed_at uses the closest persisted source-row timestamp; these are migration estimates,
-- not assertions about the exact historical upload/claim time.
INSERT INTO media_asset_upload_intents (
  id, media_asset_id, purpose, booking_id, refund_payout_attempt_id, expense_id,
  status, expires_at, uploaded_at, claimed_at, created_by_user_id, created_at, updated_at
)
SELECT
  gen_random_uuid(), ps.proof_media_asset_id, 'PAYMENT_PROOF', po.booking_id, NULL, NULL,
  'CLAIMED', ma.created_at, ma.created_at, GREATEST(ma.created_at, ps.submitted_at),
  ma.uploaded_by_user_id, ma.created_at, ma.created_at
FROM payment_submissions ps
JOIN payment_obligations po ON po.id = ps.payment_obligation_id
JOIN media_assets ma ON ma.id = ps.proof_media_asset_id
WHERE ps.proof_media_asset_id IS NOT NULL;

INSERT INTO media_asset_upload_intents (
  id, media_asset_id, purpose, booking_id, refund_payout_attempt_id, expense_id,
  status, expires_at, uploaded_at, claimed_at, created_by_user_id, created_at, updated_at
)
SELECT
  gen_random_uuid(), rp.proof_media_asset_id, 'REFUND_PROOF', NULL, rpa.id, NULL,
  'CLAIMED', ma.created_at, ma.created_at, GREATEST(ma.created_at, rp.paid_at),
  ma.uploaded_by_user_id, ma.created_at, ma.created_at
FROM refund_payouts rp
JOIN refund_payout_attempts rpa
  ON rpa.payout_id = rp.id
 AND rpa.refund_id = rp.refund_id
 AND rpa.status = 'SUCCEEDED'
JOIN media_assets ma ON ma.id = rp.proof_media_asset_id;

INSERT INTO media_asset_upload_intents (
  id, media_asset_id, purpose, booking_id, refund_payout_attempt_id, expense_id,
  status, expires_at, uploaded_at, claimed_at, created_by_user_id, created_at, updated_at
)
SELECT
  gen_random_uuid(), e.attachment_media_asset_id, 'EXPENSE_ATTACHMENT', NULL, NULL, e.id,
  'CLAIMED', ma.created_at, ma.created_at, GREATEST(ma.created_at, e.updated_at),
  ma.uploaded_by_user_id, ma.created_at, ma.created_at
FROM expenses e
JOIN media_assets ma ON ma.id = e.attachment_media_asset_id
WHERE e.attachment_media_asset_id IS NOT NULL;

-- Preserve an auditable migration record for every legacy financial intent.
-- Timestamp fields on these intents are estimates from the nearest persisted source timestamps.
WITH backfilled_intents AS (
  SELECT mai.id AS intent_id, mai.purpose, 'PaymentSubmission'::text AS subject_type,
         ps.id AS subject_id, 'payment_submissions.submitted_at'::text AS claim_timestamp_source
  FROM payment_submissions ps
  JOIN media_asset_upload_intents mai ON mai.media_asset_id = ps.proof_media_asset_id
  WHERE ps.proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT mai.id, mai.purpose, 'RefundPayout', rp.id, 'refund_payouts.paid_at'
  FROM refund_payouts rp
  JOIN media_asset_upload_intents mai ON mai.media_asset_id = rp.proof_media_asset_id
  WHERE rp.proof_media_asset_id IS NOT NULL
  UNION ALL
  SELECT mai.id, mai.purpose, 'Expense', e.id, 'expenses.updated_at'
  FROM expenses e
  JOIN media_asset_upload_intents mai ON mai.media_asset_id = e.attachment_media_asset_id
  WHERE e.attachment_media_asset_id IS NOT NULL
)
INSERT INTO audit_events (
  actor_user_id, action, entity_type, entity_id, subject_type, subject_id,
  outcome, reason, metadata, created_at
)
SELECT
  NULL,
  'MEDIA_UPLOAD_INTENT_BACKFILLED',
  'MediaAssetUploadIntent',
  intent_id,
  subject_type,
  subject_id,
  'SUCCESS',
  'Legacy financial media intent backfilled by SG-008 migration; historical upload/claim timestamps are estimated.',
  jsonb_build_object(
    'migration', '20261207150000_sg008_media_asset_purpose_isolation',
    'purpose', purpose,
    'timestamps_estimated', true,
    'claim_timestamp_source', claim_timestamp_source
  ),
  clock_timestamp()
FROM backfilled_intents;

CREATE UNIQUE INDEX payment_submissions_proof_media_asset_id_key
  ON payment_submissions (proof_media_asset_id)
  WHERE proof_media_asset_id IS NOT NULL;
CREATE UNIQUE INDEX refund_payouts_proof_media_asset_id_key
  ON refund_payouts (proof_media_asset_id);
CREATE UNIQUE INDEX expenses_attachment_media_asset_id_key
  ON expenses (attachment_media_asset_id)
  WHERE attachment_media_asset_id IS NOT NULL;

CREATE OR REPLACE FUNCTION guard_media_asset_identity_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.purpose IS DISTINCT FROM OLD.purpose THEN
    RAISE EXCEPTION 'MediaAsset purpose is immutable';
  END IF;
  IF NEW.storage_key IS DISTINCT FROM OLD.storage_key THEN
    RAISE EXCEPTION 'MediaAsset storage_key is immutable';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER media_assets_identity_immutable
  BEFORE UPDATE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION guard_media_asset_identity_immutable();

CREATE OR REPLACE FUNCTION guard_media_asset_visibility_change()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.visibility IS DISTINCT FROM OLD.visibility AND NEW.visibility <> 'PUBLIC' THEN
    IF EXISTS (
      SELECT 1
      FROM page_revision_media prm
      JOIN pages p ON p.published_revision_id = prm.page_revision_id
      WHERE prm.media_asset_id = OLD.id
    ) OR EXISTS (
      SELECT 1
      FROM site_configuration_revision_media scrm
      JOIN site_configurations sc ON sc.published_revision_id = scrm.site_configuration_revision_id
      WHERE scrm.media_asset_id = OLD.id
    ) OR EXISTS (
      SELECT 1
      FROM travel_product_revision_media tprm
      JOIN travel_products tp ON tp.published_revision_id = tprm.travel_product_revision_id
      WHERE tprm.media_asset_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Cannot make media non-public while a published revision still references it';
    END IF;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER media_assets_visibility_change_guard
  BEFORE UPDATE OF visibility ON media_assets
  FOR EACH ROW EXECUTE FUNCTION guard_media_asset_visibility_change();

CREATE OR REPLACE FUNCTION guard_media_asset_upload_intent_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'AUTHORIZED'
       OR NEW.uploaded_at IS NOT NULL
       OR NEW.claimed_at IS NOT NULL
       OR NEW.expires_at <= NEW.created_at THEN
      RAISE EXCEPTION 'New MediaAssetUploadIntent must start AUTHORIZED with a future expiry';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'CLAIMED' THEN
      RAISE EXCEPTION 'Claimed financial upload intents are retained with their source record';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.media_asset_id IS DISTINCT FROM OLD.media_asset_id
     OR NEW.purpose IS DISTINCT FROM OLD.purpose
     OR NEW.booking_id IS DISTINCT FROM OLD.booking_id
     OR NEW.refund_payout_attempt_id IS DISTINCT FROM OLD.refund_payout_attempt_id
     OR NEW.expense_id IS DISTINCT FROM OLD.expense_id
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR (NEW.created_by_user_id IS DISTINCT FROM OLD.created_by_user_id AND NEW.created_by_user_id IS NOT NULL)
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'MediaAssetUploadIntent identity and target binding are immutable';
  END IF;

  IF NEW.status = OLD.status THEN
    IF NEW.uploaded_at IS DISTINCT FROM OLD.uploaded_at
       OR NEW.claimed_at IS DISTINCT FROM OLD.claimed_at THEN
      RAISE EXCEPTION 'Upload timestamps can change only with a valid lifecycle transition';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'AUTHORIZED' AND NEW.status = 'UPLOADED' THEN
    IF clock_timestamp() >= OLD.expires_at OR NEW.uploaded_at IS NULL OR NEW.claimed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Upload authorization is expired or upload timestamps are invalid';
    END IF;
  ELSIF OLD.status = 'AUTHORIZED' AND NEW.status = 'EXPIRED' THEN
    IF clock_timestamp() < OLD.expires_at OR NEW.uploaded_at IS NOT NULL OR NEW.claimed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Upload intent cannot expire before its authorization deadline';
    END IF;
  ELSIF OLD.status IN ('AUTHORIZED', 'UPLOADED') AND NEW.status = 'REVOKED' THEN
    IF NEW.claimed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Revoked upload intent cannot be claimed';
    END IF;
  ELSIF OLD.status = 'UPLOADED' AND NEW.status = 'CLAIMED' THEN
    IF OLD.purpose NOT IN ('PAYMENT_PROOF', 'REFUND_PROOF', 'EXPENSE_ATTACHMENT')
       OR NEW.uploaded_at IS DISTINCT FROM OLD.uploaded_at
       OR NEW.claimed_at IS NULL THEN
      RAISE EXCEPTION 'Only an uploaded financial intent may be claimed';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid MediaAssetUploadIntent transition: % -> %', OLD.status, NEW.status;
  END IF;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER media_asset_upload_intents_lifecycle_guard
  BEFORE INSERT OR UPDATE OR DELETE ON media_asset_upload_intents
  FOR EACH ROW EXECUTE FUNCTION guard_media_asset_upload_intent_lifecycle();

CREATE OR REPLACE FUNCTION guard_cms_catalog_media_purpose()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  v_purpose text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  SELECT purpose
    INTO v_purpose
  FROM media_assets
  WHERE id = NEW.media_asset_id
  FOR KEY SHARE;

  IF NOT FOUND OR v_purpose IS DISTINCT FROM TG_ARGV[0] THEN
    RAISE EXCEPTION '% media association requires purpose %, got %',
      TG_TABLE_NAME, TG_ARGV[0], COALESCE(v_purpose, '<missing>');
  END IF;

  RETURN NEW;
END;
$func$;

-- zz_ ordering keeps existing revision-owner/DRAFT locks ahead of the MediaAsset row lock.
CREATE TRIGGER zz_gallery_items_media_purpose_guard
  BEFORE INSERT OR UPDATE ON gallery_items
  FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CMS_CONTENT');
CREATE TRIGGER zz_page_revision_media_purpose_guard
  BEFORE INSERT OR UPDATE ON page_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CMS_CONTENT');
CREATE TRIGGER zz_site_configuration_revision_media_purpose_guard
  BEFORE INSERT OR UPDATE ON site_configuration_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CMS_CONTENT');
CREATE TRIGGER zz_product_media_purpose_guard
  BEFORE INSERT OR UPDATE ON product_media
  FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CATALOG_CONTENT');
CREATE TRIGGER zz_travel_product_revision_media_purpose_guard
  BEFORE INSERT OR UPDATE ON travel_product_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_cms_catalog_media_purpose('CATALOG_CONTENT');

CREATE OR REPLACE FUNCTION claim_payment_submission_proof_intent()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  v_booking_id uuid;
  v_intent_id uuid;
  v_intent_purpose text;
  v_intent_status text;
  v_intent_booking_id uuid;
  v_asset_purpose text;
  v_visibility text;
  v_scan_status text;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.payment_obligation_id IS DISTINCT FROM OLD.payment_obligation_id
     AND (OLD.proof_media_asset_id IS NOT NULL OR NEW.proof_media_asset_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Payment obligation cannot be reassigned after proof association';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.proof_media_asset_id IS NOT DISTINCT FROM OLD.proof_media_asset_id THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.proof_media_asset_id IS NOT NULL AND NEW.proof_media_asset_id IS NULL THEN
    RAISE EXCEPTION 'Payment proof cannot be detached from an existing submission';
  END IF;
  IF NEW.proof_media_asset_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT booking_id INTO v_booking_id
  FROM payment_obligations
  WHERE id = NEW.payment_obligation_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment proof target obligation does not exist';
  END IF;

  SELECT id, purpose, status, booking_id
    INTO v_intent_id, v_intent_purpose, v_intent_status, v_intent_booking_id
  FROM media_asset_upload_intents
  WHERE media_asset_id = NEW.proof_media_asset_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_intent_purpose <> 'PAYMENT_PROOF'
     OR v_intent_status <> 'UPLOADED'
     OR v_intent_booking_id IS DISTINCT FROM v_booking_id THEN
    RAISE EXCEPTION 'Payment proof requires an UPLOADED PAYMENT_PROOF intent bound to the same Booking';
  END IF;

  SELECT purpose, visibility, scan_status
    INTO v_asset_purpose, v_visibility, v_scan_status
  FROM media_assets
  WHERE id = NEW.proof_media_asset_id
  FOR SHARE;

  IF NOT FOUND OR v_asset_purpose <> 'PAYMENT_PROOF'
     OR v_visibility <> 'RESTRICTED' OR v_scan_status <> 'CLEAN' THEN
    RAISE EXCEPTION 'Payment proof asset must be PAYMENT_PROOF, RESTRICTED, and CLEAN';
  END IF;

  UPDATE media_asset_upload_intents
  SET status = 'CLAIMED', claimed_at = clock_timestamp(), updated_at = clock_timestamp()
  WHERE id = v_intent_id AND status = 'UPLOADED';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment proof upload intent has already been claimed or revoked';
  END IF;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER payment_submissions_proof_intent_claim
  BEFORE INSERT OR UPDATE ON payment_submissions
  FOR EACH ROW EXECUTE FUNCTION claim_payment_submission_proof_intent();

CREATE OR REPLACE FUNCTION claim_refund_payout_proof_intent()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  v_attempt_id uuid;
  v_attempt_refund_id uuid;
  v_attempt_status text;
  v_attempt_payout_id uuid;
  v_attempt_amount numeric(14,2);
  v_attempt_currency char(3);
  v_intent_id uuid;
  v_intent_purpose text;
  v_intent_status text;
  v_intent_attempt_id uuid;
  v_asset_purpose text;
  v_visibility text;
  v_scan_status text;
BEGIN
  SELECT refund_payout_attempt_id
    INTO v_attempt_id
  FROM media_asset_upload_intents
  WHERE media_asset_id = NEW.proof_media_asset_id;

  IF NOT FOUND OR v_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Refund payout proof requires an intent bound to a RefundPayoutAttempt';
  END IF;

  SELECT refund_id, status, payout_id, intended_amount, currency
    INTO v_attempt_refund_id, v_attempt_status, v_attempt_payout_id, v_attempt_amount, v_attempt_currency
  FROM refund_payout_attempts
  WHERE id = v_attempt_id
  FOR UPDATE;

  IF NOT FOUND OR v_attempt_refund_id IS DISTINCT FROM NEW.refund_id
     OR v_attempt_status <> 'PENDING' OR v_attempt_payout_id IS NOT NULL
     OR v_attempt_amount <> NEW.amount OR v_attempt_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Refund proof target must be the pending payout attempt for the same Refund';
  END IF;

  SELECT id, purpose, status, refund_payout_attempt_id
    INTO v_intent_id, v_intent_purpose, v_intent_status, v_intent_attempt_id
  FROM media_asset_upload_intents
  WHERE media_asset_id = NEW.proof_media_asset_id
  FOR UPDATE;

  IF NOT FOUND OR v_intent_purpose <> 'REFUND_PROOF'
     OR v_intent_status <> 'UPLOADED'
     OR v_intent_attempt_id IS DISTINCT FROM v_attempt_id THEN
    RAISE EXCEPTION 'Refund proof requires an UPLOADED REFUND_PROOF intent bound to this exact payout attempt';
  END IF;

  SELECT purpose, visibility, scan_status
    INTO v_asset_purpose, v_visibility, v_scan_status
  FROM media_assets
  WHERE id = NEW.proof_media_asset_id
  FOR SHARE;

  IF NOT FOUND OR v_asset_purpose <> 'REFUND_PROOF'
     OR v_visibility <> 'RESTRICTED' OR v_scan_status <> 'CLEAN' THEN
    RAISE EXCEPTION 'Refund proof asset must be REFUND_PROOF, RESTRICTED, and CLEAN';
  END IF;

  UPDATE media_asset_upload_intents
  SET status = 'CLAIMED', claimed_at = clock_timestamp(), updated_at = clock_timestamp()
  WHERE id = v_intent_id AND status = 'UPLOADED';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund proof upload intent has already been claimed or revoked';
  END IF;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER refund_payouts_proof_intent_claim
  BEFORE INSERT ON refund_payouts
  FOR EACH ROW EXECUTE FUNCTION claim_refund_payout_proof_intent();

CREATE OR REPLACE FUNCTION validate_refund_payout_proof_attempt_binding()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM refund_payout_attempts rpa
    JOIN media_asset_upload_intents mai
      ON mai.refund_payout_attempt_id = rpa.id
    WHERE rpa.refund_id = NEW.refund_id
      AND rpa.payout_id = NEW.id
      AND rpa.status = 'SUCCEEDED'
      AND rpa.intended_amount = NEW.amount
      AND rpa.currency = NEW.currency
      AND mai.media_asset_id = NEW.proof_media_asset_id
      AND mai.purpose = 'REFUND_PROOF'
      AND mai.status = 'CLAIMED'
  ) THEN
    RAISE EXCEPTION 'RefundPayout proof must be claimed by the exact SUCCEEDED attempt linked to this payout';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE CONSTRAINT TRIGGER refund_payouts_proof_attempt_binding
  AFTER INSERT ON refund_payouts
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_refund_payout_proof_attempt_binding();

CREATE OR REPLACE FUNCTION claim_expense_attachment_intent()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  v_intent_id uuid;
  v_intent_purpose text;
  v_intent_status text;
  v_intent_expense_id uuid;
  v_asset_purpose text;
  v_visibility text;
  v_scan_status text;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.attachment_media_asset_id IS NOT NULL THEN
    RAISE EXCEPTION 'Expense must be created before its attachment upload intent';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.attachment_media_asset_id IS NOT DISTINCT FROM OLD.attachment_media_asset_id THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.attachment_media_asset_id IS NOT NULL AND NEW.attachment_media_asset_id IS NULL THEN
    RAISE EXCEPTION 'Expense attachment cannot be detached; replace it with a new claimed asset if needed';
  END IF;
  IF NEW.attachment_media_asset_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id, purpose, status, expense_id
    INTO v_intent_id, v_intent_purpose, v_intent_status, v_intent_expense_id
  FROM media_asset_upload_intents
  WHERE media_asset_id = NEW.attachment_media_asset_id
  FOR UPDATE;

  IF NOT FOUND OR v_intent_purpose <> 'EXPENSE_ATTACHMENT'
     OR v_intent_status <> 'UPLOADED'
     OR v_intent_expense_id IS DISTINCT FROM NEW.id THEN
    RAISE EXCEPTION 'Expense attachment requires an UPLOADED EXPENSE_ATTACHMENT intent bound to this Expense';
  END IF;

  SELECT purpose, visibility, scan_status
    INTO v_asset_purpose, v_visibility, v_scan_status
  FROM media_assets
  WHERE id = NEW.attachment_media_asset_id
  FOR SHARE;

  IF NOT FOUND OR v_asset_purpose <> 'EXPENSE_ATTACHMENT'
     OR v_visibility <> 'RESTRICTED' OR v_scan_status <> 'CLEAN' THEN
    RAISE EXCEPTION 'Expense attachment must be EXPENSE_ATTACHMENT, RESTRICTED, and CLEAN';
  END IF;

  UPDATE media_asset_upload_intents
  SET status = 'CLAIMED', claimed_at = clock_timestamp(), updated_at = clock_timestamp()
  WHERE id = v_intent_id AND status = 'UPLOADED';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense attachment upload intent has already been claimed or revoked';
  END IF;

  RETURN NEW;
END;
$func$;

CREATE TRIGGER expenses_attachment_intent_claim
  BEFORE INSERT OR UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION claim_expense_attachment_intent();

CREATE OR REPLACE FUNCTION assert_claimed_media_asset_upload_intent_source()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.purpose = 'PAYMENT_PROOF' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM payment_submissions ps
      JOIN payment_obligations po ON po.id = ps.payment_obligation_id
      WHERE ps.proof_media_asset_id = NEW.media_asset_id
        AND po.booking_id = NEW.booking_id
    ) THEN
      RAISE EXCEPTION 'CLAIMED PAYMENT_PROOF intent has no matching PaymentSubmission/Booking source';
    END IF;
  ELSIF NEW.purpose = 'REFUND_PROOF' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM refund_payouts rp
      JOIN refund_payout_attempts rpa
        ON rpa.payout_id = rp.id
       AND rpa.refund_id = rp.refund_id
      WHERE rp.proof_media_asset_id = NEW.media_asset_id
        AND rpa.id = NEW.refund_payout_attempt_id
        AND rpa.status = 'SUCCEEDED'
    ) THEN
      RAISE EXCEPTION 'CLAIMED REFUND_PROOF intent has no matching successful RefundPayoutAttempt source';
    END IF;
  ELSIF NEW.purpose = 'EXPENSE_ATTACHMENT' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM expenses e
      WHERE e.id = NEW.expense_id
        AND e.attachment_media_asset_id = NEW.media_asset_id
    ) THEN
      RAISE EXCEPTION 'CLAIMED EXPENSE_ATTACHMENT intent has no matching Expense source';
    END IF;
  ELSE
    RAISE EXCEPTION 'Only financial media purposes may be CLAIMED';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE CONSTRAINT TRIGGER media_asset_upload_intents_claimed_source_guard
  AFTER UPDATE ON media_asset_upload_intents
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'CLAIMED')
  EXECUTE FUNCTION assert_claimed_media_asset_upload_intent_source();

CREATE OR REPLACE FUNCTION validate_page_revision_public_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.publication_state = 'PUBLISHED' AND OLD.publication_state = 'DRAFT' THEN
    PERFORM ma.id
    FROM media_assets ma
    JOIN page_revision_media prm ON prm.media_asset_id = ma.id
    WHERE prm.page_revision_id = NEW.id
    ORDER BY ma.id
    FOR SHARE OF ma;

    IF EXISTS (
      SELECT 1
      FROM page_revision_media prm
      JOIN media_assets ma ON ma.id = prm.media_asset_id
      WHERE prm.page_revision_id = NEW.id
        AND (ma.purpose <> 'CMS_CONTENT' OR ma.scan_status <> 'CLEAN' OR ma.visibility <> 'PUBLIC')
    ) THEN
      RAISE EXCEPTION 'published Page revision requires CMS_CONTENT, CLEAN, PUBLIC media';
    END IF;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION validate_travel_product_revision_public_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.publication_state = 'PUBLISHED' AND OLD.publication_state = 'DRAFT' THEN
    PERFORM ma.id
    FROM media_assets ma
    JOIN travel_product_revision_media tprm ON tprm.media_asset_id = ma.id
    WHERE tprm.travel_product_revision_id = NEW.id
    ORDER BY ma.id
    FOR SHARE OF ma;

    IF EXISTS (
      SELECT 1
      FROM travel_product_revision_media tprm
      JOIN media_assets ma ON ma.id = tprm.media_asset_id
      WHERE tprm.travel_product_revision_id = NEW.id
        AND (ma.purpose <> 'CATALOG_CONTENT' OR ma.scan_status <> 'CLEAN' OR ma.visibility <> 'PUBLIC')
    ) THEN
      RAISE EXCEPTION 'published TravelProduct revision requires CATALOG_CONTENT, CLEAN, PUBLIC media';
    END IF;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION validate_site_configuration_revision_public_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.publication_state = 'PUBLISHED' AND OLD.publication_state = 'DRAFT' THEN
    PERFORM ma.id
    FROM media_assets ma
    JOIN site_configuration_revision_media scrm ON scrm.media_asset_id = ma.id
    WHERE scrm.site_configuration_revision_id = NEW.id
    ORDER BY ma.id
    FOR SHARE OF ma;

    IF EXISTS (
      SELECT 1
      FROM site_configuration_revision_media scrm
      JOIN media_assets ma ON ma.id = scrm.media_asset_id
      WHERE scrm.site_configuration_revision_id = NEW.id
        AND (ma.purpose <> 'CMS_CONTENT' OR ma.scan_status <> 'CLEAN' OR ma.visibility <> 'PUBLIC')
    ) THEN
      RAISE EXCEPTION 'published SiteConfiguration revision requires CMS_CONTENT, CLEAN, PUBLIC media';
    END IF;
  END IF;
  RETURN NEW;
END;
$func$;
