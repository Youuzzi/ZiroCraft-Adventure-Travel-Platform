-- Make BALANCE attempts and recognized transactions optionally participant-scoped.
-- Legacy provider attempts/transactions remain aggregate (booking_participant_id NULL).
ALTER TABLE payment_obligations
  ADD CONSTRAINT payment_obligations_id_booking_uq UNIQUE (id, booking_id);

ALTER TABLE payment_attempts
  ADD COLUMN booking_id UUID,
  ADD COLUMN booking_participant_id UUID;

UPDATE payment_attempts attempt
SET booking_id = obligation.booking_id
FROM payment_obligations obligation
WHERE obligation.id = attempt.payment_obligation_id;

ALTER TABLE payment_attempts
  ALTER COLUMN booking_id SET NOT NULL,
  ADD CONSTRAINT payment_attempts_obligation_booking_fk
    FOREIGN KEY (payment_obligation_id, booking_id)
    REFERENCES payment_obligations(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT payment_attempts_participant_booking_fk
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT payment_attempts_participant_stage_ck
    CHECK (booking_participant_id IS NULL OR payment_stage = 'BALANCE');

ALTER TABLE payment_attempts
  DROP CONSTRAINT IF EXISTS payment_attempt_stage_sequence_uq;
DROP INDEX IF EXISTS payment_attempt_stage_sequence_uq;

CREATE UNIQUE INDEX payment_attempts_aggregate_stage_sequence_uq
  ON payment_attempts(payment_obligation_id, payment_stage, attempt_number)
  WHERE booking_participant_id IS NULL;
CREATE UNIQUE INDEX payment_attempts_participant_stage_sequence_uq
  ON payment_attempts(payment_obligation_id, payment_stage, booking_participant_id, attempt_number)
  WHERE booking_participant_id IS NOT NULL;
CREATE INDEX payment_attempts_booking_participant_stage_status_idx
  ON payment_attempts(booking_id, booking_participant_id, payment_stage, status);

ALTER TABLE payment_transactions
  ADD COLUMN booking_id UUID,
  ADD COLUMN booking_participant_id UUID;

UPDATE payment_transactions transaction
SET booking_id = obligation.booking_id
FROM payment_obligations obligation
WHERE obligation.id = transaction.payment_obligation_id;

ALTER TABLE payment_transactions
  ALTER COLUMN booking_id SET NOT NULL,
  ADD CONSTRAINT payment_transactions_obligation_booking_fk
    FOREIGN KEY (payment_obligation_id, booking_id)
    REFERENCES payment_obligations(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT payment_transactions_participant_booking_fk
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT payment_transactions_participant_stage_ck
    CHECK (booking_participant_id IS NULL OR payment_stage = 'BALANCE');

ALTER TABLE payment_transactions
  DROP CONSTRAINT IF EXISTS payment_transactions_payment_obligation_id_payment_stage_key,
  DROP CONSTRAINT IF EXISTS payment_transactions_obligation_stage_uq;
DROP INDEX IF EXISTS payment_transactions_payment_obligation_id_payment_stage_key;
DROP INDEX IF EXISTS payment_transactions_obligation_stage_uq;

CREATE UNIQUE INDEX payment_transactions_aggregate_stage_uq
  ON payment_transactions(payment_obligation_id, payment_stage)
  WHERE booking_participant_id IS NULL;
CREATE UNIQUE INDEX payment_transactions_participant_stage_uq
  ON payment_transactions(payment_obligation_id, payment_stage, booking_participant_id)
  WHERE booking_participant_id IS NOT NULL;
CREATE INDEX payment_transactions_booking_participant_stage_idx
  ON payment_transactions(booking_id, booking_participant_id, payment_stage);
CREATE INDEX payment_transactions_payment_obligation_id_payment_stage_received_at_idx
  ON payment_transactions(payment_obligation_id, payment_stage, received_at);

CREATE FUNCTION set_payment_record_booking_scope() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  obligation_booking_id UUID;
BEGIN
  SELECT booking_id INTO obligation_booking_id
  FROM payment_obligations
  WHERE id = NEW.payment_obligation_id;
  IF obligation_booking_id IS NULL THEN
    RAISE EXCEPTION 'payment obligation not found for payment record';
  END IF;
  IF NEW.booking_id IS NULL THEN
    NEW.booking_id := obligation_booking_id;
  ELSIF NEW.booking_id <> obligation_booking_id THEN
    RAISE EXCEPTION 'payment record booking scope does not match its PaymentObligation';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER payment_attempts_set_booking_scope
  BEFORE INSERT ON payment_attempts
  FOR EACH ROW EXECUTE FUNCTION set_payment_record_booking_scope();
CREATE TRIGGER payment_transactions_set_booking_scope
  BEFORE INSERT ON payment_transactions
  FOR EACH ROW EXECUTE FUNCTION set_payment_record_booking_scope();

COMMENT ON COLUMN payment_attempts.booking_participant_id IS
  'NULL for aggregate FULL/DEPOSIT and legacy aggregate BALANCE attempts; set for participant-scoped BALANCE.';
COMMENT ON COLUMN payment_transactions.booking_participant_id IS
  'NULL for aggregate FULL/DEPOSIT and legacy aggregate BALANCE transactions; set for participant-scoped BALANCE.';
