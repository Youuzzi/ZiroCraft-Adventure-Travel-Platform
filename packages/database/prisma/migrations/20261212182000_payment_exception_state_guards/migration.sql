-- M3B runtime integrity guards: immutable trusted receipt facts and payout-attempt lifecycle.
-- Cross-row disposition ceiling is rechecked under the PaymentException row lock at commit.

CREATE FUNCTION guard_payment_exception_receipt_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(
    NEW.id, NEW.booking_id, NEW.payment_obligation_id, NEW.payment_instruction_id,
    NEW.provider_code, NEW.provider_reference, NEW.provider_event_reference,
    NEW.payment_stage, NEW.expected_amount, NEW.received_amount, NEW.currency,
    NEW.provider_occurred_at, NEW.received_at, NEW.exception_code,
    NEW.source_payload_hash, NEW.created_at
  ) IS DISTINCT FROM ROW(
    OLD.id, OLD.booking_id, OLD.payment_obligation_id, OLD.payment_instruction_id,
    OLD.provider_code, OLD.provider_reference, OLD.provider_event_reference,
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

CREATE TRIGGER payment_exceptions_immutable_facts
  BEFORE UPDATE ON payment_exceptions
  FOR EACH ROW EXECUTE FUNCTION guard_payment_exception_receipt_update();

CREATE FUNCTION guard_payment_exception_return_attempt_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(
    NEW.id, NEW.payment_exception_id, NEW.attempt_number, NEW.intended_amount,
    NEW.currency, NEW.attempted_at, NEW.initiated_by_user_id
  ) IS DISTINCT FROM ROW(
    OLD.id, OLD.payment_exception_id, OLD.attempt_number, OLD.intended_amount,
    OLD.currency, OLD.attempted_at, OLD.initiated_by_user_id
  ) THEN
    RAISE EXCEPTION 'PaymentException return payout attempt identity is immutable';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    IF ROW(NEW.external_reference, NEW.failure_code, NEW.failure_reason, NEW.successful_resolution_id)
       IS DISTINCT FROM
       ROW(OLD.external_reference, OLD.failure_code, OLD.failure_reason, OLD.successful_resolution_id) THEN
      RAISE EXCEPTION 'payout attempt result fields can change only with a state transition';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status IN ('FAILED','SUCCEEDED') THEN
    RAISE EXCEPTION 'terminal payout attempt cannot transition';
  END IF;
  IF OLD.status = 'PENDING' AND NEW.status NOT IN ('UNKNOWN','FAILED','SUCCEEDED') THEN
    RAISE EXCEPTION 'invalid PENDING payout attempt transition';
  END IF;
  IF OLD.status = 'UNKNOWN' AND NEW.status NOT IN ('FAILED','SUCCEEDED') THEN
    RAISE EXCEPTION 'invalid UNKNOWN payout attempt transition';
  END IF;
  IF NEW.status = 'FAILED' AND (
    NEW.failure_code IS NULL OR length(btrim(NEW.failure_code)) = 0
    OR NEW.failure_reason IS NULL OR length(btrim(NEW.failure_reason)) = 0
  ) THEN
    RAISE EXCEPTION 'FAILED payout attempt requires failure code and reason';
  END IF;
  IF NEW.status = 'SUCCEEDED' AND (
    NEW.external_reference IS NULL OR length(btrim(NEW.external_reference)) = 0
    OR NEW.successful_resolution_id IS NULL
  ) THEN
    RAISE EXCEPTION 'SUCCEEDED payout attempt requires external reference and RETURN_FUNDS resolution';
  END IF;
  IF NEW.status IN ('UNKNOWN','FAILED') AND NEW.successful_resolution_id IS NOT NULL THEN
    RAISE EXCEPTION 'non-success payout attempt cannot reference a successful resolution';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER payment_exception_return_payout_attempts_state_guard
  BEFORE UPDATE ON payment_exception_return_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION guard_payment_exception_return_attempt_update();

CREATE TRIGGER payment_exceptions_no_delete
  BEFORE DELETE ON payment_exceptions
  FOR EACH ROW EXECUTE FUNCTION prevent_payment_exception_ledger_mutation();

CREATE TRIGGER payment_exception_return_payout_attempts_no_delete
  BEFORE DELETE ON payment_exception_return_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION prevent_payment_exception_ledger_mutation();

CREATE FUNCTION guard_payment_exception_disposition_ceiling() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_exception_id UUID;
  received NUMERIC(14,2);
  disposed NUMERIC(14,2);
BEGIN
  target_exception_id := NEW.payment_exception_id;
  SELECT received_amount INTO received
  FROM payment_exceptions
  WHERE id = target_exception_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PaymentException source is missing';
  END IF;

  SELECT
    COALESCE((SELECT SUM(applied_amount) FROM payment_exception_applications
              WHERE payment_exception_id = target_exception_id), 0)
    +
    COALESCE((SELECT SUM(resolved_amount) FROM payment_exception_resolutions
              WHERE payment_exception_id = target_exception_id
                AND resolution_code = 'RETURN_FUNDS'), 0)
  INTO disposed;

  IF disposed > received THEN
    RAISE EXCEPTION 'PaymentException disposition exceeds received amount';
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER payment_exception_applications_amount_ceiling_guard
  AFTER INSERT ON payment_exception_applications
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION guard_payment_exception_disposition_ceiling();

CREATE CONSTRAINT TRIGGER payment_exception_resolutions_amount_ceiling_guard
  AFTER INSERT ON payment_exception_resolutions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION guard_payment_exception_disposition_ceiling();
