-- M3B2 PAY-014 / PAY-REFUND-020..022: verified exceptional external refund cash-out.
-- This is Payment-owned and separate from PAY-EXCEPTION-001 PaymentException receipts.

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_id_refund_currency_uq
  UNIQUE (id, refund_id, currency);

ALTER TABLE refund_payout_attempts
  DROP CONSTRAINT refund_payout_attempts_status_ck,
  DROP CONSTRAINT refund_payout_attempts_result_ck;

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_status_ck
    CHECK (status IN ('PENDING','UNKNOWN','SUCCEEDED','FAILED','EXTERNAL_DUPLICATE')),
  ADD CONSTRAINT refund_payout_attempts_result_ck CHECK (
    (status = 'SUCCEEDED' AND payout_id IS NOT NULL)
    OR (status = 'FAILED' AND payout_id IS NULL
        AND (failure_code IS NOT NULL OR failure_reason IS NOT NULL))
    OR (status IN ('PENDING','UNKNOWN','EXTERNAL_DUPLICATE') AND payout_id IS NULL)
  );

CREATE UNIQUE INDEX refund_payout_attempts_one_active_per_refund_uq
  ON refund_payout_attempts(refund_id)
  WHERE status IN ('PENDING','UNKNOWN');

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
  idempotency_record_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT refund_payout_exceptions_attempt_uq UNIQUE (payout_attempt_id),
  CONSTRAINT refund_payout_exceptions_transfer_identity_uq
    UNIQUE (external_provider, settlement_account_reference, external_transfer_reference),
  CONSTRAINT refund_payout_exceptions_idempotency_uq UNIQUE (idempotency_record_id),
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
  CONSTRAINT refund_payout_exceptions_idempotency_fkey
    FOREIGN KEY (idempotency_record_id) REFERENCES idempotency_records(id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT refund_payout_exceptions_amount_ck CHECK (amount > 0),
  CONSTRAINT refund_payout_exceptions_status_ck
    CHECK (status IN ('PENDING_REVIEW','VERIFIED','REJECTED')),
  CONSTRAINT refund_payout_exceptions_identity_text_ck
    CHECK (
      length(btrim(external_provider)) > 0
      AND length(btrim(settlement_account_reference)) > 0
      AND length(btrim(external_transfer_reference)) > 0
      AND length(btrim(reason)) > 0
    ),
  CONSTRAINT refund_payout_exceptions_review_shape_ck
    CHECK (
      (status = 'PENDING_REVIEW' AND verified_by_user_id IS NULL AND verified_at IS NULL)
      OR (status IN ('VERIFIED','REJECTED') AND proof_media_asset_id IS NOT NULL
          AND verified_by_user_id IS NOT NULL AND verified_at IS NOT NULL)
    )
);

CREATE INDEX refund_payout_exceptions_refund_status_idx
  ON refund_payout_exceptions(refund_id, status);

ALTER TABLE media_asset_upload_intents
  ADD COLUMN refund_payout_exception_id UUID;

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_refund_payout_exception_fkey
  FOREIGN KEY (refund_payout_exception_id) REFERENCES refund_payout_exceptions(id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE media_asset_upload_intents
  DROP CONSTRAINT media_asset_upload_intents_target_shape_ck;

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_target_shape_ck
  CHECK (
    (purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT')
      AND booking_id IS NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL
      AND refund_payout_exception_id IS NULL AND expense_id IS NULL)
    OR (purpose = 'PAYMENT_PROOF'
      AND booking_id IS NOT NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL
      AND refund_payout_exception_id IS NULL AND expense_id IS NULL)
    OR (purpose = 'REFUND_PROOF'
      AND booking_id IS NULL AND expense_id IS NULL
      AND num_nonnulls(
        refund_payout_attempt_id,
        payment_exception_return_payout_attempt_id,
        refund_payout_exception_id
      ) = 1)
    OR (purpose = 'EXPENSE_ATTACHMENT'
      AND booking_id IS NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL
      AND refund_payout_exception_id IS NULL AND expense_id IS NOT NULL)
  );

CREATE INDEX media_asset_upload_intents_refund_payout_exception_idx
  ON media_asset_upload_intents(refund_payout_exception_id);

INSERT INTO permissions (code, description)
VALUES
  ('refund.payout.exception.read', 'Read verified exceptional Refund payout queue and safe details'),
  ('refund.payout.exception.verify', 'Record and verify exceptional external Refund payout'),
  ('refund.payout.exception.proof.read', 'Read source-scoped proof for verified exceptional Refund payout')
ON CONFLICT (code) DO NOTHING;

CREATE FUNCTION guard_refund_payout_exception_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(
    NEW.id, NEW.refund_id, NEW.payout_attempt_id, NEW.external_provider,
    NEW.settlement_account_reference, NEW.external_transfer_reference,
    NEW.amount, NEW.currency, NEW.transferred_at, NEW.reason,
    NEW.recorded_by_user_id, NEW.idempotency_record_id, NEW.created_at
  ) IS DISTINCT FROM ROW(
    OLD.id, OLD.refund_id, OLD.payout_attempt_id, OLD.external_provider,
    OLD.settlement_account_reference, OLD.external_transfer_reference,
    OLD.amount, OLD.currency, OLD.transferred_at, OLD.reason,
    OLD.recorded_by_user_id, OLD.idempotency_record_id, OLD.created_at
  ) THEN
    RAISE EXCEPTION 'RefundPayoutException external transfer facts are immutable';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    IF ROW(NEW.proof_media_asset_id, NEW.verified_by_user_id, NEW.verified_at)
       IS DISTINCT FROM
       ROW(OLD.proof_media_asset_id, OLD.verified_by_user_id, OLD.verified_at) THEN
      RAISE EXCEPTION 'RefundPayoutException review fields can change only during final review';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status <> 'PENDING_REVIEW' OR NEW.status NOT IN ('VERIFIED','REJECTED') THEN
    RAISE EXCEPTION 'RefundPayoutException review is one-way from PENDING_REVIEW';
  END IF;
  IF NEW.proof_media_asset_id IS NULL OR NEW.verified_by_user_id IS NULL OR NEW.verified_at IS NULL THEN
    RAISE EXCEPTION 'RefundPayoutException final review requires proof, reviewer, and timestamp';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER refund_payout_exceptions_immutable
  BEFORE UPDATE ON refund_payout_exceptions
  FOR EACH ROW EXECUTE FUNCTION guard_refund_payout_exception_update();

CREATE TRIGGER refund_payout_exceptions_no_delete
  BEFORE DELETE ON refund_payout_exceptions
  FOR EACH ROW EXECUTE FUNCTION prevent_payment_exception_ledger_mutation();

CREATE FUNCTION guard_refund_payout_attempt_state_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(
    NEW.id, NEW.refund_id, NEW.attempt_number, NEW.intended_amount,
    NEW.currency, NEW.attempted_at, NEW.external_reference, NEW.initiated_by_user_id
  ) IS DISTINCT FROM ROW(
    OLD.id, OLD.refund_id, OLD.attempt_number, OLD.intended_amount,
    OLD.currency, OLD.attempted_at, OLD.external_reference, OLD.initiated_by_user_id
  ) THEN
    RAISE EXCEPTION 'RefundPayoutAttempt identity is immutable';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    IF ROW(NEW.failure_code, NEW.failure_reason, NEW.payout_id)
       IS DISTINCT FROM ROW(OLD.failure_code, OLD.failure_reason, OLD.payout_id) THEN
      RAISE EXCEPTION 'RefundPayoutAttempt result fields change only with state transition';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status IN ('SUCCEEDED','FAILED','EXTERNAL_DUPLICATE') THEN
    RAISE EXCEPTION 'terminal RefundPayoutAttempt cannot transition';
  END IF;
  IF OLD.status = 'PENDING' AND NEW.status NOT IN ('UNKNOWN','SUCCEEDED','FAILED') THEN
    RAISE EXCEPTION 'invalid PENDING RefundPayoutAttempt transition';
  END IF;
  IF OLD.status = 'UNKNOWN' AND NEW.status NOT IN ('SUCCEEDED','FAILED','EXTERNAL_DUPLICATE') THEN
    RAISE EXCEPTION 'invalid UNKNOWN RefundPayoutAttempt transition';
  END IF;
  IF NEW.status = 'EXTERNAL_DUPLICATE' AND (NEW.payout_id IS NOT NULL OR NEW.failure_code IS NOT NULL OR NEW.failure_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'EXTERNAL_DUPLICATE attempt cannot point to a canonical payout or failure';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER refund_payout_attempts_state_guard
  BEFORE UPDATE ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION guard_refund_payout_attempt_state_update();

CREATE TRIGGER refund_payout_attempts_no_delete
  BEFORE DELETE ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION prevent_payment_exception_ledger_mutation();

CREATE FUNCTION guard_verified_refund_payout_exception() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  attempt_row refund_payout_attempts%ROWTYPE;
BEGIN
  IF NEW.status <> 'VERIFIED' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO attempt_row
  FROM refund_payout_attempts
  WHERE id = NEW.payout_attempt_id
    AND refund_id = NEW.refund_id
    AND currency = NEW.currency;

  IF NOT FOUND OR attempt_row.status <> 'EXTERNAL_DUPLICATE' OR attempt_row.payout_id IS NOT NULL THEN
    RAISE EXCEPTION 'VERIFIED RefundPayoutException requires matching EXTERNAL_DUPLICATE attempt';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM refund_payouts payout
    WHERE payout.refund_id = NEW.refund_id AND payout.currency = NEW.currency
  ) THEN
    RAISE EXCEPTION 'VERIFIED RefundPayoutException requires an existing canonical RefundPayout';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM media_asset_upload_intents intent
    JOIN media_assets asset ON asset.id = intent.media_asset_id
    WHERE intent.refund_payout_exception_id = NEW.id
      AND intent.purpose = 'REFUND_PROOF'
      AND intent.status = 'CLAIMED'
      AND intent.media_asset_id = NEW.proof_media_asset_id
      AND asset.purpose = 'REFUND_PROOF'
      AND asset.visibility = 'RESTRICTED'
      AND asset.scan_status = 'CLEAN'
  ) THEN
    RAISE EXCEPTION 'VERIFIED RefundPayoutException requires its exact claimed clean restricted REFUND_PROOF';
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER refund_payout_exception_verified_guard
  AFTER INSERT OR UPDATE ON refund_payout_exceptions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION guard_verified_refund_payout_exception();

CREATE FUNCTION guard_external_duplicate_attempt_exception() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'EXTERNAL_DUPLICATE' AND NOT EXISTS (
    SELECT 1 FROM refund_payout_exceptions exception
    WHERE exception.payout_attempt_id = NEW.id
      AND exception.refund_id = NEW.refund_id
      AND exception.currency = NEW.currency
  ) THEN
    RAISE EXCEPTION 'EXTERNAL_DUPLICATE attempt requires a RefundPayoutException record';
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER refund_payout_attempt_exception_guard
  AFTER UPDATE ON refund_payout_attempts
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION guard_external_duplicate_attempt_exception();
