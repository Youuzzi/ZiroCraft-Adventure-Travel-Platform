-- M3E: Expense void is a one-way audited lifecycle transition.
ALTER TABLE expenses
  ADD COLUMN void_reason TEXT,
  ADD COLUMN voided_at TIMESTAMPTZ(6),
  ADD COLUMN voided_by_user_id UUID,
  ADD COLUMN void_provenance_status VARCHAR(24) NOT NULL DEFAULT 'NOT_VOIDED';

-- Historical VOIDED rows have no trustworthy provenance: quarantine rather than infer an actor.
UPDATE expenses
SET void_provenance_status = 'QUARANTINED'
WHERE status = 'VOIDED'
  AND (void_reason IS NULL OR voided_at IS NULL OR voided_by_user_id IS NULL);

ALTER TABLE expenses
  ADD CONSTRAINT expenses_void_actor_fkey
    FOREIGN KEY (voided_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT expenses_void_provenance_status_ck
    CHECK (void_provenance_status IN ('NOT_VOIDED','COMPLETE','QUARANTINED')),
  ADD CONSTRAINT expenses_void_fields_shape_ck
    CHECK (
      (void_provenance_status = 'NOT_VOIDED' AND status <> 'VOIDED'
        AND void_reason IS NULL AND voided_at IS NULL AND voided_by_user_id IS NULL)
      OR (void_provenance_status = 'COMPLETE' AND status = 'VOIDED'
        AND length(btrim(void_reason)) > 0 AND voided_at IS NOT NULL AND voided_by_user_id IS NOT NULL)
      OR (void_provenance_status = 'QUARANTINED' AND status = 'VOIDED')
    );

CREATE INDEX expenses_voided_by_user_idx ON expenses(voided_by_user_id) WHERE voided_by_user_id IS NOT NULL;

CREATE FUNCTION guard_expense_void_lifecycle() RETURNS trigger
LANGUAGE plpgsql AS $$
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

    INSERT INTO audit_events
      (actor_user_id, actor_type, action, entity_type, entity_id, outcome, reason,
       before_data, after_data, metadata)
    VALUES
      (NEW.voided_by_user_id, 'HUMAN', 'EXPENSE_VOIDED', 'EXPENSE', NEW.id, 'SUCCESS',
       NEW.void_reason,
       jsonb_build_object('status', OLD.status),
       jsonb_build_object('status', NEW.status, 'voidedAt', NEW.voided_at),
       jsonb_build_object('provenanceStatus', NEW.void_provenance_status));
  ELSIF ROW(NEW.void_reason, NEW.voided_at, NEW.voided_by_user_id, NEW.void_provenance_status)
        IS DISTINCT FROM
        ROW(OLD.void_reason, OLD.voided_at, OLD.voided_by_user_id, OLD.void_provenance_status) THEN
    RAISE EXCEPTION 'Expense void provenance can change only during the void transition';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER expenses_void_lifecycle_guard
  BEFORE INSERT OR UPDATE OR DELETE ON expenses
  FOR EACH ROW EXECUTE FUNCTION guard_expense_void_lifecycle();
