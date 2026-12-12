-- M3B PAY-EXCEPTION-001: trusted receipts that cannot yet be recognized as PaymentTransaction.
-- No receipt row is created from an unauthenticated browser claim or invalid provider signature.

ALTER TABLE payment_transactions
  ADD CONSTRAINT payment_transactions_id_currency_key UNIQUE (id, currency);

CREATE TABLE payment_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID,
  payment_obligation_id UUID,
  payment_instruction_id UUID,
  provider_code VARCHAR(40) NOT NULL,
  provider_reference VARCHAR(180),
  provider_event_reference VARCHAR(180) NOT NULL,
  payment_stage VARCHAR(16) NOT NULL,
  expected_amount NUMERIC(14,2) NOT NULL,
  received_amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  provider_occurred_at TIMESTAMPTZ(6) NOT NULL,
  received_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  exception_code VARCHAR(48) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
  source_payload_hash VARCHAR(128) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT payment_exceptions_id_currency_key UNIQUE (id, currency),
  CONSTRAINT payment_exceptions_booking_fkey
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exceptions_obligation_fkey
    FOREIGN KEY (payment_obligation_id) REFERENCES payment_obligations(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exceptions_instruction_fkey
    FOREIGN KEY (payment_instruction_id) REFERENCES payment_instructions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exceptions_received_amount_ck CHECK (received_amount > 0),
  CONSTRAINT payment_exceptions_status_ck
    CHECK (status IN ('OPEN','UNDER_REVIEW','RESOLVED','RETURNED','CLOSED')),
  CONSTRAINT payment_exceptions_provider_reference_ck
    CHECK (provider_reference IS NULL OR length(btrim(provider_reference)) > 0),
  CONSTRAINT payment_exceptions_event_reference_ck CHECK (length(btrim(provider_event_reference)) > 0)
);

CREATE UNIQUE INDEX payment_exceptions_provider_event_uq
  ON payment_exceptions(provider_code, provider_event_reference);
CREATE UNIQUE INDEX payment_exceptions_provider_reference_uq
  ON payment_exceptions(provider_code, provider_reference)
  WHERE provider_reference IS NOT NULL;
CREATE INDEX payment_exceptions_status_received_idx
  ON payment_exceptions(status, received_at DESC);

CREATE TABLE payment_exception_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_exception_id UUID NOT NULL,
  payment_transaction_id UUID NOT NULL,
  applied_amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  created_by_user_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT payment_exception_applications_source_uq
    UNIQUE (payment_exception_id, payment_transaction_id),
  CONSTRAINT payment_exception_applications_exception_currency_fkey
    FOREIGN KEY (payment_exception_id, currency)
    REFERENCES payment_exceptions(id, currency) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_applications_transaction_currency_fkey
    FOREIGN KEY (payment_transaction_id, currency)
    REFERENCES payment_transactions(id, currency) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_applications_actor_fkey
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_applications_amount_ck CHECK (applied_amount > 0)
);
CREATE INDEX payment_exception_applications_transaction_idx
  ON payment_exception_applications(payment_transaction_id);

CREATE TABLE payment_exception_return_payout_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_exception_id UUID NOT NULL,
  attempt_number INTEGER NOT NULL,
  intended_amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  external_reference VARCHAR(180),
  failure_code VARCHAR(80),
  failure_reason TEXT,
  successful_resolution_id UUID,
  attempted_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  initiated_by_user_id UUID NOT NULL,
  CONSTRAINT payment_exception_return_payout_attempts_exception_attempt_uq
    UNIQUE (payment_exception_id, attempt_number),
  CONSTRAINT payment_exception_return_payout_attempts_id_exception_uq
    UNIQUE (id, payment_exception_id),
  CONSTRAINT pay_exc_return_attempts_id_exc_currency_uq
    UNIQUE (id, payment_exception_id, currency),
  CONSTRAINT payment_exception_return_payout_attempts_success_resolution_uq
    UNIQUE (successful_resolution_id),
  CONSTRAINT pay_exc_return_attempts_exception_currency_fkey
    FOREIGN KEY (payment_exception_id, currency)
    REFERENCES payment_exceptions(id, currency) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_return_payout_attempts_actor_fkey
    FOREIGN KEY (initiated_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_return_payout_attempts_number_ck CHECK (attempt_number > 0),
  CONSTRAINT payment_exception_return_payout_attempts_amount_ck CHECK (intended_amount > 0),
  CONSTRAINT payment_exception_return_payout_attempts_status_ck
    CHECK (status IN ('PENDING','UNKNOWN','SUCCEEDED','FAILED')),
  CONSTRAINT payment_exception_return_payout_attempts_success_shape_ck
    CHECK (
      (status = 'SUCCEEDED' AND successful_resolution_id IS NOT NULL
        AND external_reference IS NOT NULL AND length(btrim(external_reference)) > 0)
      OR (status <> 'SUCCEEDED' AND successful_resolution_id IS NULL)
    )
);

CREATE TABLE payment_exception_resolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_exception_id UUID NOT NULL,
  payout_attempt_id UUID,
  resolution_code VARCHAR(32) NOT NULL,
  resolved_amount NUMERIC(14,2) NOT NULL,
  payout_reference VARCHAR(180),
  proof_media_asset_id UUID,
  reason TEXT NOT NULL,
  resolved_by_user_id UUID NOT NULL,
  resolved_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  idempotency_record_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT payment_exception_resolutions_id_exception_uq UNIQUE (id, payment_exception_id),
  CONSTRAINT payment_exception_resolutions_payout_attempt_uq UNIQUE (payout_attempt_id),
  CONSTRAINT payment_exception_resolutions_exception_fkey
    FOREIGN KEY (payment_exception_id) REFERENCES payment_exceptions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_resolutions_attempt_fkey
    FOREIGN KEY (payout_attempt_id, payment_exception_id)
    REFERENCES payment_exception_return_payout_attempts(id, payment_exception_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT payment_exception_resolutions_proof_fkey
    FOREIGN KEY (proof_media_asset_id) REFERENCES media_assets(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_resolutions_actor_fkey
    FOREIGN KEY (resolved_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_resolutions_idempotency_fkey
    FOREIGN KEY (idempotency_record_id) REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT payment_exception_resolutions_code_ck
    CHECK (resolution_code IN ('RETURN_FUNDS','CLOSE_DUPLICATE','CLOSE_INVALID')),
  CONSTRAINT payment_exception_resolutions_shape_ck
    CHECK (
      (resolution_code = 'RETURN_FUNDS' AND resolved_amount > 0
        AND payout_attempt_id IS NOT NULL
        AND payout_reference IS NOT NULL AND length(btrim(payout_reference)) > 0
        AND proof_media_asset_id IS NOT NULL
        AND length(btrim(reason)) > 0)
      OR (resolution_code IN ('CLOSE_DUPLICATE','CLOSE_INVALID') AND resolved_amount = 0
        AND payout_attempt_id IS NULL AND payout_reference IS NULL
        AND proof_media_asset_id IS NULL AND length(btrim(reason)) > 0)
    )
);

ALTER TABLE payment_exception_resolutions
  ADD CONSTRAINT payment_exception_resolutions_idempotency_key
  UNIQUE (idempotency_record_id);

ALTER TABLE payment_exception_return_payout_attempts
  ADD CONSTRAINT pay_exc_return_attempts_success_resolution_fkey
  FOREIGN KEY (successful_resolution_id, payment_exception_id)
  REFERENCES payment_exception_resolutions(id, payment_exception_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE payment_exception_resolutions
  ADD CONSTRAINT payment_exception_resolutions_attempt_identity_uq
  UNIQUE (payout_attempt_id, payment_exception_id);

ALTER TABLE media_asset_upload_intents
  ADD COLUMN payment_exception_return_payout_attempt_id UUID;

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_payment_exc_return_attempt_fkey
  FOREIGN KEY (payment_exception_return_payout_attempt_id)
  REFERENCES payment_exception_return_payout_attempts(id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE media_asset_upload_intents
  DROP CONSTRAINT media_asset_upload_intents_target_shape_ck;

ALTER TABLE media_asset_upload_intents
  ADD CONSTRAINT media_asset_upload_intents_target_shape_ck
  CHECK (
    (purpose IN ('CMS_CONTENT', 'CATALOG_CONTENT')
      AND booking_id IS NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL AND expense_id IS NULL)
    OR (purpose = 'PAYMENT_PROOF'
      AND booking_id IS NOT NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL AND expense_id IS NULL)
    OR (purpose = 'REFUND_PROOF'
      AND booking_id IS NULL AND expense_id IS NULL
      AND ((refund_payout_attempt_id IS NOT NULL AND payment_exception_return_payout_attempt_id IS NULL)
        OR (refund_payout_attempt_id IS NULL AND payment_exception_return_payout_attempt_id IS NOT NULL)))
    OR (purpose = 'EXPENSE_ATTACHMENT'
      AND booking_id IS NULL AND refund_payout_attempt_id IS NULL
      AND payment_exception_return_payout_attempt_id IS NULL AND expense_id IS NOT NULL)
  );

CREATE INDEX media_asset_upload_intents_payment_exception_return_attempt_idx
  ON media_asset_upload_intents(payment_exception_return_payout_attempt_id);

INSERT INTO permissions (code, description)
VALUES
  ('payment.exception.read', 'Read PaymentException receipt queue and safe details'),
  ('payment.exception.resolve', 'Apply, close, or return PaymentException receipts'),
  ('payment.exception.proof.read', 'Read source-scoped PaymentException RETURN_FUNDS proof')
ON CONFLICT (code) DO NOTHING;

-- Append-only application and resolution ledgers.
CREATE FUNCTION prevent_payment_exception_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'payment exception application/resolution rows are append-only';
END;
$$;

CREATE TRIGGER payment_exception_applications_immutable
  BEFORE UPDATE OR DELETE ON payment_exception_applications
  FOR EACH ROW EXECUTE FUNCTION prevent_payment_exception_ledger_mutation();

CREATE TRIGGER payment_exception_resolutions_immutable
  BEFORE UPDATE OR DELETE ON payment_exception_resolutions
  FOR EACH ROW EXECUTE FUNCTION prevent_payment_exception_ledger_mutation();

-- Every finalized RETURN_FUNDS resolution must point to the successful attempt and
-- a claimed REFUND_PROOF upload intent bound to that exact attempt.
CREATE FUNCTION guard_payment_exception_return_resolution() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  attempt_row payment_exception_return_payout_attempts%ROWTYPE;
BEGIN
  IF NEW.resolution_code <> 'RETURN_FUNDS' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO attempt_row
  FROM payment_exception_return_payout_attempts
  WHERE id = NEW.payout_attempt_id
    AND payment_exception_id = NEW.payment_exception_id;

  IF NOT FOUND OR attempt_row.status <> 'SUCCEEDED'
     OR attempt_row.successful_resolution_id <> NEW.id
     OR attempt_row.intended_amount <> NEW.resolved_amount
     OR attempt_row.external_reference <> NEW.payout_reference THEN
    RAISE EXCEPTION 'RETURN_FUNDS resolution does not match a successful payout attempt';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM media_asset_upload_intents intent
    WHERE intent.payment_exception_return_payout_attempt_id = NEW.payout_attempt_id
      AND intent.purpose = 'REFUND_PROOF'
      AND intent.status = 'CLAIMED'
      AND intent.media_asset_id = NEW.proof_media_asset_id
  ) THEN
    RAISE EXCEPTION 'RETURN_FUNDS resolution requires a claimed REFUND_PROOF for the same attempt';
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER payment_exception_return_resolution_guard
  AFTER INSERT ON payment_exception_resolutions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION guard_payment_exception_return_resolution();
