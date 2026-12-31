-- M3F: FinanceAdjustment is append-only; reversals are full, opposite, and idempotent.
ALTER TABLE finance_adjustments
  ADD COLUMN reversal_of_adjustment_id UUID,
  ADD COLUMN idempotency_record_id UUID;

ALTER TABLE finance_adjustments
  ADD CONSTRAINT finance_adjustments_reversal_source_fkey
    FOREIGN KEY (reversal_of_adjustment_id) REFERENCES finance_adjustments(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT finance_adjustments_idempotency_record_fkey
    FOREIGN KEY (idempotency_record_id) REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT finance_adjustments_not_self_reversal_ck
    CHECK (reversal_of_adjustment_id IS NULL OR reversal_of_adjustment_id <> id);

-- Historical rows retain NULL idempotency references; new writes are checked by the trigger.
CREATE UNIQUE INDEX finance_adjustments_one_reversal_per_adjustment_uq
  ON finance_adjustments(reversal_of_adjustment_id)
  WHERE reversal_of_adjustment_id IS NOT NULL;
CREATE UNIQUE INDEX finance_adjustments_idempotency_record_uq
  ON finance_adjustments(idempotency_record_id)
  WHERE idempotency_record_id IS NOT NULL;

DROP TRIGGER finance_adjustments_append_only ON finance_adjustments;

CREATE FUNCTION guard_finance_adjustment_append_only() RETURNS trigger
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
     outcome, reason, before_data, after_data, metadata)
  VALUES
    (NEW.created_by_user_id, 'HUMAN',
     CASE WHEN NEW.reversal_of_adjustment_id IS NULL
       THEN 'FINANCE_ADJUSTMENT_CREATED' ELSE 'FINANCE_ADJUSTMENT_REVERSED' END,
     'FINANCE_ADJUSTMENT', NEW.id,
     CASE WHEN NEW.reversal_of_adjustment_id IS NULL THEN NULL ELSE 'FINANCE_ADJUSTMENT' END,
     NEW.reversal_of_adjustment_id,
     'SUCCESS', NEW.reason, NULL,
     jsonb_build_object('amount', NEW.amount, 'currency', NEW.currency,
                        'referenceType', NEW.reference_type, 'referenceId', NEW.reference_id),
     jsonb_build_object('idempotencyRecordId', NEW.idempotency_record_id));
  RETURN NEW;
END;
$$;

CREATE TRIGGER finance_adjustments_append_only
  BEFORE INSERT OR UPDATE OR DELETE ON finance_adjustments
  FOR EACH ROW EXECUTE FUNCTION guard_finance_adjustment_append_only();
