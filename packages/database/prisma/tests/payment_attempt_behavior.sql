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
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'payment_attempts'
      AND indexname = 'payment_attempts_aggregate_stage_sequence_uq'
      AND indexdef ILIKE '%UNIQUE%'
      AND indexdef ILIKE '%payment_obligation_id, payment_stage, attempt_number%'
      AND indexdef ILIKE '%booking_participant_id IS NULL%'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'payment_attempts'
      AND indexname = 'payment_attempts_participant_stage_sequence_uq'
      AND indexdef ILIKE '%UNIQUE%'
      AND indexdef ILIKE '%payment_obligation_id, payment_stage, booking_participant_id, attempt_number%'
      AND indexdef ILIKE '%booking_participant_id IS NOT NULL%'
  ) THEN
    RAISE EXCEPTION 'PaymentAttempt aggregate and participant stage sequences must each be unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_attempts'::regclass AND conname = 'payment_attempt_status_ck'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'payment_attempts'::regclass AND conname = 'payment_attempt_provider_display_data_ck'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'payment_attempts'
      AND indexname = 'payment_attempts_provider_transaction_reference_uq'
  ) THEN
    RAISE EXCEPTION 'PaymentAttempt lifecycle/status/display allowlist or provider transaction uniqueness is missing';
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
