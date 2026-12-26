-- Canonical participant Refund payout lifecycle.
-- The attempt is operational intent; only one exact, evidenced RefundPayout is cash outflow.

INSERT INTO permissions(code, description)
VALUES
  ('payment.refund.read', 'Read masked participant Refund records and payout attempt history'),
  ('payment.refund.payout', 'Create, reconcile, and complete canonical Refund payout attempts'),
  ('payment.refund.payout.proof.read', 'Read source-scoped canonical Refund payout proof')
ON CONFLICT (code) DO NOTHING;

-- No role-wide grants: Owner delegates each capability to individual Admin accounts.
DELETE FROM role_permissions
WHERE permission_id IN (
  SELECT id FROM permissions
  WHERE code IN ('payment.refund.read', 'payment.refund.payout', 'payment.refund.payout.proof.read')
);

CREATE OR REPLACE FUNCTION guard_canonical_refund_payout_insert()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  v_refund_status text;
  v_approved_amount numeric(14,2);
  v_refund_currency char(3);
  v_attempt_id uuid;
BEGIN
  SELECT status, approved_amount, currency
    INTO v_refund_status, v_approved_amount, v_refund_currency
  FROM refunds
  WHERE id = NEW.refund_id
  FOR UPDATE;

  IF v_refund_status IS DISTINCT FROM 'PROCESSING'
     OR v_approved_amount IS NULL
     OR NEW.amount IS DISTINCT FROM v_approved_amount
     OR NEW.currency IS DISTINCT FROM v_refund_currency
     OR NEW.payout_sequence <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Canonical RefundPayout requires PROCESSING Refund and exact approved amount/currency';
  END IF;

  SELECT id INTO v_attempt_id
  FROM refund_payout_attempts
  WHERE refund_id = NEW.refund_id
    AND status IN ('PENDING', 'UNKNOWN')
    AND payout_id IS NULL
    AND intended_amount = NEW.amount
    AND currency = NEW.currency
  FOR UPDATE;

  IF v_attempt_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Canonical RefundPayout requires one active exact-amount payout attempt';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM media_asset_upload_intents intent
    JOIN media_assets asset ON asset.id = intent.media_asset_id
    WHERE intent.refund_payout_attempt_id = v_attempt_id
      AND intent.media_asset_id = NEW.proof_media_asset_id
      AND intent.purpose = 'REFUND_PROOF'
      AND intent.status IN ('UPLOADED', 'CLAIMED')
      AND (intent.status <> 'CLAIMED' OR intent.claimed_at IS NOT NULL)
      AND asset.purpose = 'REFUND_PROOF'
      AND asset.visibility = 'RESTRICTED'
      AND asset.scan_status = 'CLEAN'
      AND asset.storage_object_version IS NOT NULL
      AND asset.storage_delete_reserved_at IS NULL
      AND asset.storage_delete_started_at IS NULL
      AND asset.storage_deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Canonical RefundPayout requires an uploaded clean restricted proof bound to its active attempt';
  END IF;

  IF EXISTS (SELECT 1 FROM refund_payouts WHERE refund_id = NEW.refund_id) THEN
    RAISE EXCEPTION USING ERRCODE = '23505',
      MESSAGE = 'Refund already has a canonical successful payout';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER canonical_refund_payout_insert_guard
BEFORE INSERT ON refund_payouts
FOR EACH ROW EXECUTE FUNCTION guard_canonical_refund_payout_insert();

-- The legacy proof-claim trigger runs BEFORE RefundPayout insertion and owns
-- the UPLOADED -> CLAIMED transition. Permit a verified UNKNOWN attempt to
-- complete only after the application supplies external verification.
CREATE OR REPLACE FUNCTION claim_refund_payout_proof_intent()
RETURNS trigger LANGUAGE plpgsql AS $func$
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
  SELECT refund_payout_attempt_id INTO v_attempt_id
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
     OR v_attempt_status NOT IN ('PENDING', 'UNKNOWN') OR v_attempt_payout_id IS NOT NULL
     OR v_attempt_amount <> NEW.amount OR v_attempt_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Refund proof target must be the active exact-amount payout attempt for the same Refund';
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


CREATE OR REPLACE FUNCTION guard_refund_payout_status_lifecycle()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  v_active_attempts integer;
  v_payout_count integer;
  v_payout_amount numeric(14,2);
  v_attempt_count integer;
  v_failed_attempts integer;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'APPROVED' AND NEW.status = 'PROCESSING' THEN
    SELECT count(*)::integer INTO v_active_attempts
    FROM refund_payout_attempts
    WHERE refund_id = NEW.id AND status IN ('PENDING', 'UNKNOWN')
      AND payout_id IS NULL AND intended_amount = NEW.approved_amount AND currency = NEW.currency;
    IF v_active_attempts <> 1 THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Refund may enter PROCESSING only with one active exact-amount payout attempt';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'PROCESSING' AND NEW.status = 'APPROVED' THEN
    SELECT count(*) FILTER (WHERE status IN ('PENDING', 'UNKNOWN'))::integer,
           count(*) FILTER (WHERE status = 'FAILED')::integer
      INTO v_active_attempts, v_failed_attempts
    FROM refund_payout_attempts
    WHERE refund_id = NEW.id;
    SELECT count(*)::integer INTO v_payout_count
    FROM refund_payouts WHERE refund_id = NEW.id;
    IF v_active_attempts <> 0 OR v_payout_count <> 0 OR v_failed_attempts = 0 THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Refund may return to APPROVED only after all payout attempts are terminal and no payout exists';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'PROCESSING' AND NEW.status = 'PAID' THEN
    SELECT count(*)::integer, max(amount)
      INTO v_payout_count, v_payout_amount
    FROM refund_payouts
    WHERE refund_id = NEW.id AND currency = NEW.currency;
    SELECT count(*)::integer INTO v_attempt_count
    FROM refund_payout_attempts attempt
    JOIN refund_payouts payout ON payout.id = attempt.payout_id AND payout.refund_id = attempt.refund_id
    WHERE attempt.refund_id = NEW.id AND attempt.status = 'SUCCEEDED'
      AND attempt.intended_amount = NEW.approved_amount
      AND payout.amount = NEW.approved_amount AND payout.currency = NEW.currency;
    IF v_payout_count <> 1 OR v_payout_amount IS DISTINCT FROM NEW.approved_amount
       OR v_attempt_count <> 1 THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Refund may become PAID only with one successful exact-approved-amount payout';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'PAID' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'PAID Refund is terminal';
  END IF;

  IF OLD.status IN ('APPROVED', 'PROCESSING') THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Invalid canonical Refund payout lifecycle transition';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER refund_payout_status_lifecycle_guard
BEFORE UPDATE OF status ON refunds
FOR EACH ROW EXECUTE FUNCTION guard_refund_payout_status_lifecycle();
