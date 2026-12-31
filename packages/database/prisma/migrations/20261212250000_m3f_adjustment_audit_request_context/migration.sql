-- M3F completion audit: persist HTTP request provenance with each immutable adjustment event.
CREATE OR REPLACE FUNCTION guard_finance_adjustment_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  source_row finance_adjustments%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'FinanceAdjustment ledger is append-only';
  END IF;

  IF NEW.amount = 0 OR NEW.reason IS NULL OR length(btrim(NEW.reason)) < 8
     OR NEW.created_by_user_id IS NULL OR NEW.idempotency_record_id IS NULL THEN
    RAISE EXCEPTION 'New FinanceAdjustment requires non-zero amount, reason, actor, and idempotency record';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM idempotency_records
    WHERE id = NEW.idempotency_record_id
      AND scope = 'finance.adjustment.create:' || NEW.created_by_user_id::text
      AND response_reference = NEW.id
  ) THEN
    RAISE EXCEPTION 'FinanceAdjustment requires an actor- and result-bound idempotency record';
  END IF;

  CASE NEW.reference_type
    WHEN 'BOOKING' THEN
      PERFORM 1 FROM bookings WHERE id = NEW.reference_id;
    WHEN 'PAYMENT_TRANSACTION' THEN
      PERFORM 1 FROM payment_transactions WHERE id = NEW.reference_id;
    WHEN 'REFUND' THEN
      PERFORM 1 FROM refunds WHERE id = NEW.reference_id;
    WHEN 'REFUND_PAYOUT' THEN
      PERFORM 1 FROM refund_payouts WHERE id = NEW.reference_id;
    WHEN 'EXPENSE' THEN
      PERFORM 1 FROM expenses WHERE id = NEW.reference_id;
    WHEN 'PAYMENT_EXCEPTION' THEN
      PERFORM 1 FROM payment_exceptions WHERE id = NEW.reference_id;
    WHEN 'RECONCILIATION_RECORD' THEN
      PERFORM 1 FROM reconciliation_records WHERE id = NEW.reference_id;
    ELSE
      RAISE EXCEPTION 'Unsupported FinanceAdjustment reference_type';
  END CASE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FinanceAdjustment reference does not exist in the current installation';
  END IF;

  IF NEW.reversal_of_adjustment_id IS NOT NULL THEN
    SELECT * INTO source_row
    FROM finance_adjustments
    WHERE id = NEW.reversal_of_adjustment_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'FinanceAdjustment reversal source does not exist';
    END IF;
    IF source_row.reversal_of_adjustment_id IS NOT NULL THEN
      RAISE EXCEPTION 'A reversal cannot itself be reversed';
    END IF;
    IF NEW.reference_type <> source_row.reference_type
       OR NEW.reference_id <> source_row.reference_id
       OR NEW.currency <> source_row.currency
       OR NEW.amount <> -source_row.amount THEN
      RAISE EXCEPTION 'FinanceAdjustment reversal must fully negate the source with matching reference and currency';
    END IF;
  END IF;

  INSERT INTO audit_events
    (actor_user_id, actor_type, action, entity_type, entity_id, subject_type, subject_id,
     outcome, request_id, reason, before_data, after_data, metadata, source_ip, user_agent)
  VALUES
    (NEW.created_by_user_id, 'HUMAN',
     CASE WHEN NEW.reversal_of_adjustment_id IS NULL
       THEN 'FINANCE_ADJUSTMENT_CREATED' ELSE 'FINANCE_ADJUSTMENT_REVERSED' END,
     'FINANCE_ADJUSTMENT', NEW.id,
     CASE WHEN NEW.reversal_of_adjustment_id IS NULL THEN NULL ELSE 'FINANCE_ADJUSTMENT' END,
     NEW.reversal_of_adjustment_id,
     'SUCCESS',
     NULLIF(current_setting('app.request_id', true), ''),
     NEW.reason, NULL,
     jsonb_build_object('amount', NEW.amount, 'currency', NEW.currency,
                        'referenceType', NEW.reference_type, 'referenceId', NEW.reference_id),
     jsonb_build_object('idempotencyRecordId', NEW.idempotency_record_id),
     NULLIF(current_setting('app.source_ip', true), '')::inet,
     NULLIF(current_setting('app.user_agent', true), ''));
  RETURN NEW;
END;
$$;
