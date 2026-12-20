BEGIN;
DO $payment_attempt_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_attempts'::regclass
      AND conname = 'payment_attempts_provider_order_reference_key'
  ) THEN
    RAISE EXCEPTION 'PaymentAttempt provider order reference must be unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_attempts'::regclass
      AND conname = 'payment_attempt_stage_sequence_uq'
  ) THEN
    RAISE EXCEPTION 'PaymentAttempt sequence must be unique per obligation and stage';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_transactions'::regclass
      AND conname = 'payment_transactions_attempt_scope_fk'
  ) THEN
    RAISE EXCEPTION 'Recognized PaymentTransaction must be scope-bound to its PaymentAttempt';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_transactions'::regclass
      AND conname = 'payment_transactions_attempt_uq'
  ) THEN
    RAISE EXCEPTION 'One PaymentAttempt cannot create multiple recognized PaymentTransactions';
  END IF;
END;
$payment_attempt_constraints$;
ROLLBACK;
