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

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_exceptions'::regclass
      AND conname = 'payment_exceptions_attempt_scope_fk'
  ) THEN
    RAISE EXCEPTION 'PaymentException must be bound to a matching PaymentAttempt when known';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_exceptions'::regclass
      AND conname = 'payment_exceptions_attempt_requires_obligation_ck'
  ) THEN
    RAISE EXCEPTION 'PaymentException attempt binding must require its PaymentObligation';
  END IF;
  IF position('payment_attempt_id' IN pg_get_functiondef('guard_payment_exception_receipt_update()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'PaymentException attempt binding must be immutable';
  END IF;
END;
$payment_attempt_constraints$;
ROLLBACK;
