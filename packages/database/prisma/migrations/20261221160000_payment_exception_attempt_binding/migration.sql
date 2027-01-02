-- Bind trusted PaymentException receipts to the matching provider attempt when known.
-- Existing unmatched and legacy instruction-linked receipts remain nullable.
ALTER TABLE payment_exceptions
  ADD COLUMN payment_attempt_id UUID;

ALTER TABLE payment_exceptions
  ADD CONSTRAINT payment_exceptions_attempt_requires_obligation_ck
  CHECK (payment_attempt_id IS NULL OR payment_obligation_id IS NOT NULL);

ALTER TABLE payment_exceptions
  ADD CONSTRAINT payment_exceptions_attempt_scope_fk
  FOREIGN KEY (payment_attempt_id, payment_obligation_id, currency)
  REFERENCES payment_attempts(id, payment_obligation_id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX payment_exceptions_payment_attempt_id_idx
  ON payment_exceptions(payment_attempt_id)
  WHERE payment_attempt_id IS NOT NULL;

-- The attempt binding is part of the immutable trusted receipt identity.
CREATE OR REPLACE FUNCTION guard_payment_exception_receipt_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(
    NEW.id, NEW.booking_id, NEW.payment_obligation_id, NEW.payment_instruction_id,
    NEW.payment_attempt_id, NEW.provider_code, NEW.provider_reference, NEW.provider_event_reference,
    NEW.payment_stage, NEW.expected_amount, NEW.received_amount, NEW.currency,
    NEW.provider_occurred_at, NEW.received_at, NEW.exception_code,
    NEW.source_payload_hash, NEW.created_at
  ) IS DISTINCT FROM ROW(
    OLD.id, OLD.booking_id, OLD.payment_obligation_id, OLD.payment_instruction_id,
    OLD.payment_attempt_id, OLD.provider_code, OLD.provider_reference, OLD.provider_event_reference,
    OLD.payment_stage, OLD.expected_amount, OLD.received_amount, OLD.currency,
    OLD.provider_occurred_at, OLD.received_at, OLD.exception_code,
    OLD.source_payload_hash, OLD.created_at
  ) THEN
    RAISE EXCEPTION 'PaymentException receipt facts are immutable';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'OPEN' AND NEW.status IN ('UNDER_REVIEW','RESOLVED','RETURNED','CLOSED'))
      OR (OLD.status = 'UNDER_REVIEW' AND NEW.status IN ('RESOLVED','RETURNED','CLOSED'))
    ) THEN
      RAISE EXCEPTION 'invalid PaymentException status transition: % -> %', OLD.status, NEW.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
