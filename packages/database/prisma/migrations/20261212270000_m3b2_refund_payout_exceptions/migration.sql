-- M3B2 PAY-014 / PAY-REFUND-020..022: verified additional external refund transfers.
-- A RefundPayout remains the single canonical payout; this table records a separate
-- exceptional cash-out only after an external transfer is independently verified.

DO $m3b2_preflight$
DECLARE
  invalid_attempt_statuses BIGINT;
  duplicate_active_attempts BIGINT;
BEGIN
  SELECT count(*) INTO invalid_attempt_statuses
  FROM refund_payout_attempts
  WHERE status NOT IN ('PENDING','UNKNOWN','SUCCEEDED','FAILED');
  IF invalid_attempt_statuses <> 0 THEN
    RAISE EXCEPTION 'M3B2 preflight: % payout attempts have unsupported statuses', invalid_attempt_statuses;
  END IF;

  SELECT count(*) INTO duplicate_active_attempts
  FROM (
    SELECT refund_id FROM refund_payout_attempts
    WHERE status IN ('PENDING','UNKNOWN')
    GROUP BY refund_id HAVING count(*) > 1
  ) active;
  IF duplicate_active_attempts <> 0 THEN
    RAISE EXCEPTION 'M3B2 preflight: % Refunds have multiple active payout attempts; reconcile before migration', duplicate_active_attempts;
  END IF;
END;
$m3b2_preflight$;

ALTER TABLE refund_payout_attempts
  DROP CONSTRAINT refund_payout_attempts_status_ck;

-- Extend the existing M1D attempt status allowlist with the verified duplicate outcome.
ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_status_ck
  CHECK (status IN ('PENDING','UNKNOWN','SUCCEEDED','FAILED','EXTERNAL_DUPLICATE'));

-- The legacy result-shape check predates UNKNOWN and EXTERNAL_DUPLICATE.
-- Extend it so the new lifecycle states are valid without weakening terminal shapes.
ALTER TABLE refund_payout_attempts
  DROP CONSTRAINT refund_payout_attempts_result_ck;

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_result_ck CHECK (
    (status = 'SUCCEEDED' AND payout_id IS NOT NULL)
    OR (status = 'FAILED' AND (failure_code IS NOT NULL OR failure_reason IS NOT NULL))
    OR (status IN ('PENDING','UNKNOWN') AND payout_id IS NULL
        AND failure_code IS NULL AND failure_reason IS NULL)
    OR (status = 'EXTERNAL_DUPLICATE' AND payout_id IS NULL
        AND failure_code IS NULL AND failure_reason IS NULL)
  );

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_id_refund_currency_uq UNIQUE (id, refund_id, currency);

CREATE UNIQUE INDEX refund_payout_attempts_one_active_per_refund_uq
  ON refund_payout_attempts(refund_id) WHERE status IN ('PENDING','UNKNOWN');

CREATE TABLE refund_payout_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_id UUID NOT NULL,
  payout_attempt_id UUID NOT NULL,
  external_provider VARCHAR(80) NOT NULL,
  settlement_account_reference VARCHAR(180) NOT NULL,
  external_transfer_reference VARCHAR(180) NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  transferred_at TIMESTAMPTZ(6) NOT NULL,
  proof_media_asset_id UUID,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING_REVIEW',
  reason TEXT NOT NULL,
  recorded_by_user_id UUID NOT NULL,
  verified_by_user_id UUID,
  verified_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT refund_payout_exceptions_id_refund_currency_uq UNIQUE (id, refund_id, currency),
  CONSTRAINT refund_payout_exceptions_payout_attempt_uq UNIQUE (payout_attempt_id),
  CONSTRAINT refund_payout_exceptions_external_transfer_uq
    UNIQUE (external_provider, settlement_account_reference, external_transfer_reference),
  CONSTRAINT refund_payout_exceptions_refund_currency_fkey
    FOREIGN KEY (refund_id, currency) REFERENCES refunds(id, currency)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT refund_payout_exceptions_attempt_identity_fkey
    FOREIGN KEY (payout_attempt_id, refund_id, currency)
    REFERENCES refund_payout_attempts(id, refund_id, currency)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT refund_payout_exceptions_proof_fkey
    FOREIGN KEY (proof_media_asset_id) REFERENCES media_assets(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT refund_payout_exceptions_recorded_by_fkey
    FOREIGN KEY (recorded_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT refund_payout_exceptions_verified_by_fkey
    FOREIGN KEY (verified_by_user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT refund_payout_exceptions_amount_ck CHECK (amount > 0),
  CONSTRAINT refund_payout_exceptions_status_ck CHECK (status IN ('PENDING_REVIEW','VERIFIED','REJECTED')),
  CONSTRAINT refund_payout_exceptions_text_ck CHECK (
    length(btrim(external_provider)) > 0
    AND length(btrim(settlement_account_reference)) > 0
    AND length(btrim(external_transfer_reference)) > 0
    AND length(btrim(reason)) >= 8
  ),
  CONSTRAINT refund_payout_exceptions_terminal_shape_ck CHECK (
    (status = 'PENDING_REVIEW' AND proof_media_asset_id IS NULL
      AND verified_by_user_id IS NULL AND verified_at IS NULL)
    OR (status IN ('VERIFIED','REJECTED') AND proof_media_asset_id IS NOT NULL
      AND verified_by_user_id IS NOT NULL AND verified_at IS NOT NULL)
  )
);

CREATE INDEX refund_payout_exceptions_refund_created_idx
  ON refund_payout_exceptions(refund_id, created_at DESC);
CREATE INDEX refund_payout_exceptions_status_created_idx
  ON refund_payout_exceptions(status, created_at DESC);

ALTER TABLE media_asset_upload_intents
  ADD COLUMN refund_payout_exception_id UUID;

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_refund_payout_exception_fkey
  FOREIGN KEY (refund_payout_exception_id) REFERENCES refund_payout_exceptions(id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE media_asset_upload_intents
  DROP CONSTRAINT media_asset_upload_intents_target_shape_ck;

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_target_shape_ck CHECK (
    (purpose IN ('CMS_CONTENT','CATALOG_CONTENT')
      AND booking_id IS NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL
      AND refund_payout_exception_id IS NULL AND expense_id IS NULL)
    OR (purpose = 'PAYMENT_PROOF'
      AND booking_id IS NOT NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL
      AND refund_payout_exception_id IS NULL AND expense_id IS NULL)
    OR (purpose = 'REFUND_PROOF'
      AND booking_id IS NULL AND expense_id IS NULL
      AND num_nonnulls(refund_payout_attempt_id, payment_exception_return_payout_attempt_id, refund_payout_exception_id) = 1)
    OR (purpose = 'EXPENSE_ATTACHMENT'
      AND booking_id IS NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL
      AND refund_payout_exception_id IS NULL AND expense_id IS NOT NULL)
  );

CREATE INDEX media_asset_upload_intents_refund_payout_exception_idx
  ON media_asset_upload_intents(refund_payout_exception_id);

-- Extend the immutable target binding guard to include the new typed source.
CREATE OR REPLACE FUNCTION guard_media_asset_upload_intent_lifecycle()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'AUTHORIZED' OR NEW.uploaded_at IS NOT NULL
       OR NEW.claimed_at IS NOT NULL OR NEW.expires_at <= NEW.created_at THEN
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
     OR NEW.payment_exception_return_payout_attempt_id IS DISTINCT FROM OLD.payment_exception_return_payout_attempt_id
     OR NEW.refund_payout_exception_id IS DISTINCT FROM OLD.refund_payout_exception_id
     OR NEW.expense_id IS DISTINCT FROM OLD.expense_id
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR (NEW.created_by_user_id IS DISTINCT FROM OLD.created_by_user_id AND NEW.created_by_user_id IS NOT NULL)
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'MediaAssetUploadIntent identity and target binding are immutable';
  END IF;

  IF NEW.status = OLD.status THEN
    IF NEW.uploaded_at IS DISTINCT FROM OLD.uploaded_at OR NEW.claimed_at IS DISTINCT FROM OLD.claimed_at THEN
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
  ELSIF OLD.status IN ('AUTHORIZED','UPLOADED') AND NEW.status = 'REVOKED' THEN
    IF NEW.claimed_at IS NOT NULL THEN RAISE EXCEPTION 'Revoked upload intent cannot be claimed'; END IF;
  ELSIF OLD.status = 'UPLOADED' AND NEW.status = 'CLAIMED' THEN
    IF OLD.purpose NOT IN ('PAYMENT_PROOF','REFUND_PROOF','EXPENSE_ATTACHMENT')
       OR NEW.uploaded_at IS DISTINCT FROM OLD.uploaded_at OR NEW.claimed_at IS NULL THEN
      RAISE EXCEPTION 'Only an uploaded financial intent may be claimed';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid MediaAssetUploadIntent transition: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$func$;

-- Preserve the M3B RETURN_FUNDS target and add M3B2's exception proof target.
CREATE OR REPLACE FUNCTION assert_claimed_media_asset_upload_intent_source()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  IF NEW.purpose = 'PAYMENT_PROOF' THEN
    IF NOT EXISTS (
      SELECT 1 FROM payment_submissions ps
      JOIN payment_obligations po ON po.id = ps.payment_obligation_id
      WHERE ps.proof_media_asset_id = NEW.media_asset_id AND po.booking_id = NEW.booking_id
    ) THEN RAISE EXCEPTION 'CLAIMED PAYMENT_PROOF intent has no matching PaymentSubmission/Booking source'; END IF;
  ELSIF NEW.purpose = 'REFUND_PROOF' THEN
    IF NEW.refund_payout_attempt_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM refund_payouts rp
        JOIN refund_payout_attempts rpa ON rpa.payout_id = rp.id AND rpa.refund_id = rp.refund_id
        WHERE rp.proof_media_asset_id = NEW.media_asset_id
          AND rpa.id = NEW.refund_payout_attempt_id AND rpa.status = 'SUCCEEDED'
      ) THEN RAISE EXCEPTION 'CLAIMED REFUND_PROOF intent has no matching successful RefundPayout source'; END IF;
    ELSIF NEW.payment_exception_return_payout_attempt_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM payment_exception_resolutions r
        WHERE r.proof_media_asset_id = NEW.media_asset_id
          AND r.payout_attempt_id = NEW.payment_exception_return_payout_attempt_id
          AND r.resolution_code = 'RETURN_FUNDS'
      ) THEN RAISE EXCEPTION 'CLAIMED REFUND_PROOF intent has no matching PaymentException RETURN_FUNDS source'; END IF;
    ELSIF NEW.refund_payout_exception_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM refund_payout_exceptions e
        WHERE e.id = NEW.refund_payout_exception_id
          AND e.proof_media_asset_id = NEW.media_asset_id
          AND e.status IN ('VERIFIED','REJECTED')
      ) THEN RAISE EXCEPTION 'CLAIMED REFUND_PROOF intent has no matching RefundPayoutException source'; END IF;
    ELSE
      RAISE EXCEPTION 'CLAIMED REFUND_PROOF intent requires exactly one typed source';
    END IF;
  ELSIF NEW.purpose = 'EXPENSE_ATTACHMENT' THEN
    IF NOT EXISTS (SELECT 1 FROM expenses e WHERE e.id = NEW.expense_id AND e.attachment_media_asset_id = NEW.media_asset_id) THEN
      RAISE EXCEPTION 'CLAIMED EXPENSE_ATTACHMENT intent has no matching Expense source';
    END IF;
  ELSE
    RAISE EXCEPTION 'Only financial media purposes may be CLAIMED';
  END IF;
  RETURN NEW;
END;
$func$;

-- Only an UNKNOWN attempt on an already-PAID Refund with its canonical payout can
-- be declared a duplicate external transfer.
CREATE FUNCTION guard_refund_payout_exception()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_refund_status text;
  v_canonical_payout uuid;
  v_canonical_paid_at timestamptz;
  v_attempt_status text;
  v_attempt_payout uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'PENDING_REVIEW' OR NEW.proof_media_asset_id IS NOT NULL
       OR NEW.verified_by_user_id IS NOT NULL OR NEW.verified_at IS NOT NULL THEN
      RAISE EXCEPTION 'RefundPayoutException must start PENDING_REVIEW without proof or verifier';
    END IF;
    SELECT status INTO v_refund_status FROM refunds WHERE id = NEW.refund_id FOR UPDATE;
    SELECT id, paid_at INTO v_canonical_payout, v_canonical_paid_at FROM refund_payouts WHERE refund_id = NEW.refund_id;
    SELECT status, payout_id INTO v_attempt_status, v_attempt_payout
      FROM refund_payout_attempts WHERE id = NEW.payout_attempt_id AND refund_id = NEW.refund_id FOR UPDATE;
    IF v_refund_status IS DISTINCT FROM 'PAID' OR v_canonical_payout IS NULL
       OR v_attempt_status IS DISTINCT FROM 'UNKNOWN' OR v_attempt_payout IS NOT NULL
       OR NEW.transferred_at <= v_canonical_paid_at THEN
      RAISE EXCEPTION 'Exception requires PAID Refund, canonical RefundPayout, later transfer time, and UNKNOWN duplicate attempt';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'RefundPayoutException is append-only';
  END IF;

  IF ROW(NEW.id, NEW.refund_id, NEW.payout_attempt_id, NEW.external_provider,
         NEW.settlement_account_reference, NEW.external_transfer_reference,
         NEW.amount, NEW.currency, NEW.transferred_at, NEW.reason,
         NEW.recorded_by_user_id, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.refund_id, OLD.payout_attempt_id, OLD.external_provider,
         OLD.settlement_account_reference, OLD.external_transfer_reference,
         OLD.amount, OLD.currency, OLD.transferred_at, OLD.reason,
         OLD.recorded_by_user_id, OLD.created_at) THEN
    RAISE EXCEPTION 'RefundPayoutException financial identity is immutable';
  END IF;

  IF OLD.status <> 'PENDING_REVIEW' OR NEW.status NOT IN ('VERIFIED','REJECTED')
     OR NEW.proof_media_asset_id IS NULL OR NEW.verified_by_user_id IS NULL OR NEW.verified_at IS NULL THEN
    RAISE EXCEPTION 'RefundPayoutException permits one terminal decision with proof, verifier, and timestamp';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM media_asset_upload_intents i
    JOIN media_assets m ON m.id = i.media_asset_id
    WHERE i.refund_payout_exception_id = NEW.id
      AND i.media_asset_id = NEW.proof_media_asset_id
      AND i.purpose = 'REFUND_PROOF' AND i.status = 'CLAIMED'
      AND m.purpose = 'REFUND_PROOF' AND m.visibility = 'RESTRICTED' AND m.scan_status = 'CLEAN'
  ) THEN RAISE EXCEPTION 'Decision requires a claimed clean restricted REFUND_PROOF for this exception'; END IF;

  SELECT status INTO v_refund_status FROM refunds WHERE id = NEW.refund_id FOR UPDATE;
  SELECT status, payout_id INTO v_attempt_status, v_attempt_payout
    FROM refund_payout_attempts WHERE id = NEW.payout_attempt_id AND refund_id = NEW.refund_id FOR UPDATE;
  SELECT id, paid_at INTO v_canonical_payout, v_canonical_paid_at FROM refund_payouts WHERE refund_id = NEW.refund_id;

  IF v_refund_status IS DISTINCT FROM 'PAID' OR v_canonical_payout IS NULL
     OR v_attempt_status IS DISTINCT FROM 'UNKNOWN' OR v_attempt_payout IS NOT NULL
     OR NEW.transferred_at <= v_canonical_paid_at THEN
    RAISE EXCEPTION 'Refund or duplicate attempt changed before exception decision';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER refund_payout_exceptions_guard
  BEFORE INSERT OR UPDATE OR DELETE ON refund_payout_exceptions
  FOR EACH ROW EXECUTE FUNCTION guard_refund_payout_exception();

CREATE FUNCTION prevent_refund_payout_exception_delete()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN RAISE EXCEPTION 'RefundPayoutException is append-only'; END;
$func$;
CREATE TRIGGER refund_payout_exceptions_no_delete
  BEFORE DELETE ON refund_payout_exceptions
  FOR EACH ROW EXECUTE FUNCTION prevent_refund_payout_exception_delete();

-- Replace M1's PENDING-only finalizer; M3B2's state guard below owns the expanded lifecycle.
-- Keeping both triggers would reject UNKNOWN -> EXTERNAL_DUPLICATE before the new guard runs.
DROP TRIGGER IF EXISTS refund_payout_attempt_finalize_once ON refund_payout_attempts;

CREATE FUNCTION guard_refund_payout_attempt_state()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE v_exception_status text; v_exception_reference text;
BEGIN
  IF ROW(NEW.id, NEW.refund_id, NEW.attempt_number, NEW.intended_amount, NEW.currency,
         NEW.attempted_at, NEW.initiated_by_user_id)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.refund_id, OLD.attempt_number, OLD.intended_amount, OLD.currency,
         OLD.attempted_at, OLD.initiated_by_user_id) THEN
    RAISE EXCEPTION 'RefundPayoutAttempt identity is immutable';
  END IF;
  IF NEW.status = OLD.status THEN
    IF ROW(NEW.external_reference, NEW.failure_code, NEW.failure_reason, NEW.payout_id)
       IS DISTINCT FROM ROW(OLD.external_reference, OLD.failure_code, OLD.failure_reason, OLD.payout_id) THEN
      RAISE EXCEPTION 'Payout attempt result fields change only with a state transition';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status IN ('SUCCEEDED','FAILED','EXTERNAL_DUPLICATE') THEN
    RAISE EXCEPTION 'Terminal RefundPayoutAttempt cannot transition';
  END IF;
  IF OLD.status = 'PENDING' AND NEW.status NOT IN ('UNKNOWN','FAILED','SUCCEEDED') THEN
    RAISE EXCEPTION 'Invalid PENDING RefundPayoutAttempt transition';
  END IF;
  IF OLD.status = 'UNKNOWN' AND NEW.status NOT IN ('FAILED','SUCCEEDED','EXTERNAL_DUPLICATE') THEN
    RAISE EXCEPTION 'Invalid UNKNOWN RefundPayoutAttempt transition';
  END IF;
  IF NEW.status = 'EXTERNAL_DUPLICATE' THEN
    SELECT status, external_transfer_reference INTO v_exception_status, v_exception_reference
    FROM refund_payout_exceptions WHERE payout_attempt_id = NEW.id;
    IF v_exception_status IS DISTINCT FROM 'VERIFIED' OR NEW.payout_id IS NOT NULL
       OR NEW.external_reference IS DISTINCT FROM v_exception_reference
       OR NEW.failure_code IS NOT NULL OR NEW.failure_reason IS NOT NULL THEN
      RAISE EXCEPTION 'EXTERNAL_DUPLICATE requires a VERIFIED RefundPayoutException and no canonical payout';
    END IF;
  ELSIF NEW.status = 'FAILED' THEN
    IF NEW.failure_code IS NULL OR length(btrim(NEW.failure_code)) = 0
       OR NEW.failure_reason IS NULL OR length(btrim(NEW.failure_reason)) = 0
       OR NEW.payout_id IS NOT NULL THEN
      RAISE EXCEPTION 'FAILED RefundPayoutAttempt requires failure details and no payout';
    END IF;
  ELSIF NEW.status = 'SUCCEEDED' THEN
    IF NEW.payout_id IS NULL THEN RAISE EXCEPTION 'SUCCEEDED RefundPayoutAttempt requires a canonical payout'; END IF;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER refund_payout_attempt_state_guard
  BEFORE UPDATE ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION guard_refund_payout_attempt_state();

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_external_duplicate_shape_ck
  CHECK (status <> 'EXTERNAL_DUPLICATE'
    OR (payout_id IS NULL AND length(btrim(external_reference)) > 0));

CREATE FUNCTION prevent_non_pending_refund_payout_attempt_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  IF NEW.status <> 'PENDING' THEN
    RAISE EXCEPTION 'RefundPayoutAttempt must start in PENDING';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER refund_payout_attempt_initial_state_guard
  BEFORE INSERT ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION prevent_non_pending_refund_payout_attempt_insert();

CREATE FUNCTION prevent_refund_payout_attempt_delete()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  RAISE EXCEPTION 'RefundPayoutAttempt is append-only';
END;
$func$;
CREATE TRIGGER refund_payout_attempts_no_delete
  BEFORE DELETE ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION prevent_refund_payout_attempt_delete();

INSERT INTO permissions(code, description)
VALUES
  ('payment.refund.payout.exception.manage', 'Create and verify exceptional external refund transfers'),
  ('payment.refund.payout.exception.read', 'Read exceptional external refund transfer records'),
  ('payment.refund.payout.exception.proof.read', 'Read source-scoped exceptional refund transfer proof')
ON CONFLICT (code) DO NOTHING;
