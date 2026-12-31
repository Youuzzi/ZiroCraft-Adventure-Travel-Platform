-- M3E completion audit: bind the void fact to its idempotency record and request context.
-- The business row and this AuditEvent are committed or rolled back together.
CREATE OR REPLACE FUNCTION guard_expense_void_lifecycle() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_idempotency_record_id UUID;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'RECORDED' OR NEW.void_provenance_status <> 'NOT_VOIDED'
       OR NEW.void_reason IS NOT NULL OR NEW.voided_at IS NOT NULL OR NEW.voided_by_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'New Expense must start RECORDED without void provenance';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Expense records cannot be deleted';
  END IF;

  IF ROW(NEW.id, NEW.expense_category_id, NEW.amount, NEW.currency, NEW.occurred_at,
         NEW.description, NEW.attachment_media_asset_id, NEW.created_by_user_id, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.expense_category_id, OLD.amount, OLD.currency, OLD.occurred_at,
         OLD.description, OLD.attachment_media_asset_id, OLD.created_by_user_id, OLD.created_at) THEN
    RAISE EXCEPTION 'Expense recorded facts are immutable';
  END IF;

  IF OLD.status = 'VOIDED' THEN
    RAISE EXCEPTION 'VOIDED Expense is terminal and immutable';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'RECORDED' OR NEW.status <> 'VOIDED'
       OR NEW.void_provenance_status <> 'COMPLETE'
       OR NEW.void_reason IS NULL OR length(btrim(NEW.void_reason)) < 8
       OR NEW.voided_at IS NULL OR NEW.voided_by_user_id IS NULL THEN
      RAISE EXCEPTION 'Expense may transition only RECORDED -> VOIDED with complete provenance';
    END IF;

    SELECT id INTO v_idempotency_record_id
    FROM idempotency_records
    WHERE scope = 'finance.expense.void:' || NEW.voided_by_user_id::text
      AND response_reference = NEW.id
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_idempotency_record_id IS NULL THEN
      RAISE EXCEPTION 'Expense void requires a persisted idempotency record';
    END IF;

    INSERT INTO audit_events
      (actor_user_id, actor_type, action, entity_type, entity_id, outcome,
       request_id, reason, before_data, after_data, metadata, source_ip, user_agent)
    VALUES
      (NEW.voided_by_user_id, 'HUMAN', 'EXPENSE_VOIDED', 'EXPENSE', NEW.id, 'SUCCESS',
       NULLIF(current_setting('app.request_id', true), ''),
       NEW.void_reason,
       jsonb_build_object('status', OLD.status),
       jsonb_build_object('status', NEW.status, 'voidedAt', NEW.voided_at,
                          'amount', NEW.amount, 'currency', NEW.currency),
       jsonb_build_object('provenanceStatus', NEW.void_provenance_status,
                          'idempotencyRecordId', v_idempotency_record_id),
       NULLIF(current_setting('app.source_ip', true), '')::inet,
       NULLIF(current_setting('app.user_agent', true), ''));
  ELSIF ROW(NEW.void_reason, NEW.voided_at, NEW.voided_by_user_id, NEW.void_provenance_status)
        IS DISTINCT FROM
        ROW(OLD.void_reason, OLD.voided_at, OLD.voided_by_user_id, OLD.void_provenance_status) THEN
    RAISE EXCEPTION 'Expense void provenance can change only during the void transition';
  END IF;

  RETURN NEW;
END;
$$;
