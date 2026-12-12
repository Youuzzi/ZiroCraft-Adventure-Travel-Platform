-- M3C: typed, immutable reconciliation against canonical cash sources.
-- Legacy reconciliation rows cannot be assigned fabricated statement-line identities.
DO $m3c_preflight$
DECLARE legacy_rows BIGINT;
BEGIN
  SELECT count(*) INTO legacy_rows FROM reconciliation_records;
  IF legacy_rows <> 0 THEN
    RAISE EXCEPTION 'M3C preflight: % legacy reconciliation rows require an explicit statement-line/source mapping before migration', legacy_rows;
  END IF;
END;
$m3c_preflight$;

ALTER TABLE reconciliation_records
  ALTER COLUMN payment_transaction_id DROP NOT NULL,
  ADD COLUMN source_type VARCHAR(40) NOT NULL DEFAULT 'PAYMENT_TRANSACTION',
  ADD COLUMN refund_payout_id UUID,
  ADD COLUMN refund_payout_exception_id UUID,
  ADD COLUMN payment_exception_resolution_id UUID,
  ADD COLUMN statement_provider VARCHAR(80),
  ADD COLUMN settlement_account_reference VARCHAR(180),
  ADD COLUMN statement_line_reference VARCHAR(180),
  ADD COLUMN currency CHAR(3),
  ADD COLUMN creation_channel VARCHAR(24) NOT NULL DEFAULT 'ADMIN',
  ADD COLUMN import_batch_reference VARCHAR(180),
  ADD COLUMN import_row_reference VARCHAR(180),
  ADD COLUMN import_payload_hash VARCHAR(128),
  ADD COLUMN created_by_workload_id VARCHAR(180),
  ADD COLUMN idempotency_record_id UUID,
  ADD COLUMN created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now();

ALTER TABLE reconciliation_records
  ALTER COLUMN statement_provider SET NOT NULL,
  ALTER COLUMN settlement_account_reference SET NOT NULL,
  ALTER COLUMN statement_line_reference SET NOT NULL,
  ALTER COLUMN currency SET NOT NULL,
  ALTER COLUMN idempotency_record_id SET NOT NULL;

ALTER TABLE reconciliation_records
  ADD CONSTRAINT reconciliation_records_source_type_ck
    CHECK (source_type IN ('PAYMENT_TRANSACTION','REFUND_PAYOUT','REFUND_PAYOUT_EXCEPTION','PAYMENT_EXCEPTION_RETURN')),
  ADD CONSTRAINT reconciliation_records_one_typed_source_ck CHECK (
    (source_type = 'PAYMENT_TRANSACTION' AND payment_transaction_id IS NOT NULL
      AND refund_payout_id IS NULL AND refund_payout_exception_id IS NULL AND payment_exception_resolution_id IS NULL)
    OR (source_type = 'REFUND_PAYOUT' AND payment_transaction_id IS NULL
      AND refund_payout_id IS NOT NULL AND refund_payout_exception_id IS NULL AND payment_exception_resolution_id IS NULL)
    OR (source_type = 'REFUND_PAYOUT_EXCEPTION' AND payment_transaction_id IS NULL
      AND refund_payout_id IS NULL AND refund_payout_exception_id IS NOT NULL AND payment_exception_resolution_id IS NULL)
    OR (source_type = 'PAYMENT_EXCEPTION_RETURN' AND payment_transaction_id IS NULL
      AND refund_payout_id IS NULL AND refund_payout_exception_id IS NULL AND payment_exception_resolution_id IS NOT NULL)
  ),
  ADD CONSTRAINT reconciliation_records_statement_identity_ck CHECK (
    length(btrim(statement_provider)) > 0
    AND length(btrim(settlement_account_reference)) > 0
    AND length(btrim(statement_line_reference)) > 0
  ),
  ADD CONSTRAINT reconciliation_records_creation_channel_ck CHECK (
    (creation_channel = 'ADMIN' AND reconciled_by_user_id IS NOT NULL
      AND reference_note IS NOT NULL AND length(btrim(reference_note)) > 0
      AND import_batch_reference IS NULL AND import_row_reference IS NULL
      AND import_payload_hash IS NULL AND created_by_workload_id IS NULL)
    OR (creation_channel = 'SYSTEM_IMPORT' AND reconciled_by_user_id IS NULL
      AND reference_note IS NULL
      AND import_batch_reference IS NOT NULL AND length(btrim(import_batch_reference)) > 0
      AND import_row_reference IS NOT NULL AND length(btrim(import_row_reference)) > 0
      AND import_payload_hash IS NOT NULL AND import_payload_hash ~ '^[0-9a-f]{64}$'
      AND created_by_workload_id IS NOT NULL AND length(btrim(created_by_workload_id)) > 0)
  );

ALTER TABLE reconciliation_records
  ADD CONSTRAINT reconciliation_records_refund_payout_fkey
    FOREIGN KEY (refund_payout_id) REFERENCES refund_payouts(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_refund_payout_exception_fkey
    FOREIGN KEY (refund_payout_exception_id) REFERENCES refund_payout_exceptions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_payment_exception_resolution_fkey
    FOREIGN KEY (payment_exception_resolution_id) REFERENCES payment_exception_resolutions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_idempotency_fkey
    FOREIGN KEY (idempotency_record_id) REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_idempotency_uq UNIQUE (idempotency_record_id);

CREATE UNIQUE INDEX reconciliation_records_statement_line_uq
  ON reconciliation_records(statement_provider, settlement_account_reference, statement_line_reference);
CREATE INDEX reconciliation_records_source_created_idx
  ON reconciliation_records(source_type, reconciled_at DESC);

CREATE TABLE reconciliation_reversals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_record_id UUID NOT NULL,
  reversed_amount NUMERIC(14,2) NOT NULL,
  reason TEXT NOT NULL,
  evidence_reference VARCHAR(500) NOT NULL,
  reversed_by_user_id UUID NOT NULL,
  idempotency_record_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT reconciliation_reversals_one_per_record_uq UNIQUE (reconciliation_record_id),
  CONSTRAINT reconciliation_reversals_record_fkey FOREIGN KEY (reconciliation_record_id)
    REFERENCES reconciliation_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_actor_fkey FOREIGN KEY (reversed_by_user_id)
    REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_idempotency_fkey FOREIGN KEY (idempotency_record_id)
    REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_idempotency_uq UNIQUE (idempotency_record_id),
  CONSTRAINT reconciliation_reversals_amount_ck CHECK (reversed_amount > 0),
  CONSTRAINT reconciliation_reversals_reason_ck CHECK (length(btrim(reason)) >= 8),
  CONSTRAINT reconciliation_reversals_evidence_ck CHECK (length(btrim(evidence_reference)) > 0)
);
CREATE INDEX reconciliation_reversals_created_idx ON reconciliation_reversals(created_at DESC);

CREATE FUNCTION guard_reconciliation_record_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_amount NUMERIC(14,2);
  v_currency CHAR(3);
  v_status TEXT;
  v_total NUMERIC(14,2);
BEGIN
  IF NEW.source_type = 'PAYMENT_TRANSACTION' THEN
    SELECT amount, currency INTO v_amount, v_currency
      FROM payment_transactions WHERE id = NEW.payment_transaction_id FOR UPDATE;
  ELSIF NEW.source_type = 'REFUND_PAYOUT' THEN
    SELECT amount, currency INTO v_amount, v_currency
      FROM refund_payouts WHERE id = NEW.refund_payout_id FOR UPDATE;
  ELSIF NEW.source_type = 'REFUND_PAYOUT_EXCEPTION' THEN
    SELECT amount, currency, status INTO v_amount, v_currency, v_status
      FROM refund_payout_exceptions WHERE id = NEW.refund_payout_exception_id FOR UPDATE;
    IF v_status IS DISTINCT FROM 'VERIFIED' THEN
      RAISE EXCEPTION 'Only VERIFIED RefundPayoutException is a reconciliation source';
    END IF;
  ELSIF NEW.source_type = 'PAYMENT_EXCEPTION_RETURN' THEN
    SELECT r.resolved_amount, po.currency, r.resolution_code
      INTO v_amount, v_currency, v_status
      FROM payment_exception_resolutions r
      JOIN payment_exceptions pe ON pe.id = r.payment_exception_id
      JOIN payment_obligations po ON po.id = pe.payment_obligation_id
      JOIN payment_exception_return_payout_attempts a
        ON a.id = r.payout_attempt_id AND a.payment_exception_id = r.payment_exception_id
      WHERE r.id = NEW.payment_exception_resolution_id AND a.status = 'SUCCEEDED'
      FOR UPDATE OF r;
    IF v_status IS DISTINCT FROM 'RETURN_FUNDS' THEN
      RAISE EXCEPTION 'Only finalized RETURN_FUNDS resolution with successful payout is a reconciliation source';
    END IF;
  END IF;

  IF v_amount IS NULL OR v_currency IS NULL OR v_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Reconciliation source is missing or currency does not match';
  END IF;

  SELECT COALESCE(sum(reconciled_amount), 0) INTO v_total
    FROM reconciliation_records rr
    WHERE rr.source_type = NEW.source_type
      AND (
        (NEW.source_type = 'PAYMENT_TRANSACTION' AND rr.payment_transaction_id = NEW.payment_transaction_id)
        OR (NEW.source_type = 'REFUND_PAYOUT' AND rr.refund_payout_id = NEW.refund_payout_id)
        OR (NEW.source_type = 'REFUND_PAYOUT_EXCEPTION' AND rr.refund_payout_exception_id = NEW.refund_payout_exception_id)
        OR (NEW.source_type = 'PAYMENT_EXCEPTION_RETURN' AND rr.payment_exception_resolution_id = NEW.payment_exception_resolution_id)
      )
      AND NOT EXISTS (SELECT 1 FROM reconciliation_reversals rev WHERE rev.reconciliation_record_id = rr.id);

  IF v_total + NEW.reconciled_amount > v_amount THEN
    RAISE EXCEPTION 'Reconciliation exceeds net canonical source amount';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER reconciliation_records_source_guard
  BEFORE INSERT ON reconciliation_records
  FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_record_insert();

-- The baseline reconciliation_records_append_only trigger already enforces immutability.

CREATE FUNCTION guard_reconciliation_reversal_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_record reconciliation_records%ROWTYPE;
  v_amount NUMERIC(14,2);
BEGIN
  SELECT * INTO v_record FROM reconciliation_records WHERE id = NEW.reconciliation_record_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ReconciliationRecord not found'; END IF;

  -- Lock canonical source first, then original match, preserving the documented order.
  IF v_record.source_type = 'PAYMENT_TRANSACTION' THEN
    PERFORM 1 FROM payment_transactions WHERE id = v_record.payment_transaction_id FOR UPDATE;
  ELSIF v_record.source_type = 'REFUND_PAYOUT' THEN
    PERFORM 1 FROM refund_payouts WHERE id = v_record.refund_payout_id FOR UPDATE;
  ELSIF v_record.source_type = 'REFUND_PAYOUT_EXCEPTION' THEN
    PERFORM 1 FROM refund_payout_exceptions WHERE id = v_record.refund_payout_exception_id FOR UPDATE;
  ELSE
    PERFORM 1 FROM payment_exception_resolutions WHERE id = v_record.payment_exception_resolution_id FOR UPDATE;
  END IF;

  SELECT * INTO v_record FROM reconciliation_records WHERE id = NEW.reconciliation_record_id FOR UPDATE;
  IF NEW.reversed_amount <> v_record.reconciled_amount THEN
    RAISE EXCEPTION 'Reconciliation reversal must equal the full original match amount';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER reconciliation_reversals_source_guard
  BEFORE INSERT ON reconciliation_reversals
  FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_reversal_insert();

CREATE FUNCTION prevent_reconciliation_reversal_mutation()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  RAISE EXCEPTION 'ReconciliationReversal is append-only';
END;
$func$;
CREATE TRIGGER reconciliation_reversals_no_update
  BEFORE UPDATE OR DELETE ON reconciliation_reversals
  FOR EACH ROW EXECUTE FUNCTION prevent_reconciliation_reversal_mutation();

      AND created_by_workload_id IS NOT NULL AND length(btrim(created_by_workload_id)) > 0)
  );

ALTER TABLE reconciliation_records
  ADD CONSTRAINT reconciliation_records_refund_payout_fkey
    FOREIGN KEY (refund_payout_id) REFERENCES refund_payouts(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_refund_payout_exception_fkey
    FOREIGN KEY (refund_payout_exception_id) REFERENCES refund_payout_exceptions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_payment_exception_resolution_fkey
    FOREIGN KEY (payment_exception_resolution_id) REFERENCES payment_exception_resolutions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_idempotency_fkey
    FOREIGN KEY (idempotency_record_id) REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_idempotency_uq UNIQUE (idempotency_record_id);

CREATE UNIQUE INDEX reconciliation_records_statement_line_uq
  ON reconciliation_records(statement_provider, settlement_account_reference, statement_line_reference);
CREATE INDEX reconciliation_records_source_created_idx
  ON reconciliation_records(source_type, reconciled_at DESC);

CREATE TABLE reconciliation_reversals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_record_id UUID NOT NULL,
  reversed_amount NUMERIC(14,2) NOT NULL,
  reason TEXT NOT NULL,
  evidence_reference VARCHAR(500) NOT NULL,
  reversed_by_user_id UUID NOT NULL,
  idempotency_record_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT reconciliation_reversals_one_per_record_uq UNIQUE (reconciliation_record_id),
  CONSTRAINT reconciliation_reversals_record_fkey FOREIGN KEY (reconciliation_record_id)
    REFERENCES reconciliation_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_actor_fkey FOREIGN KEY (reversed_by_user_id)
    REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_idempotency_fkey FOREIGN KEY (idempotency_record_id)
    REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_idempotency_uq UNIQUE (idempotency_record_id),
  CONSTRAINT reconciliation_reversals_amount_ck CHECK (reversed_amount > 0),
  CONSTRAINT reconciliation_reversals_reason_ck CHECK (length(btrim(reason)) >= 8),
  CONSTRAINT reconciliation_reversals_evidence_ck CHECK (length(btrim(evidence_reference)) > 0)
);
CREATE INDEX reconciliation_reversals_created_idx ON reconciliation_reversals(created_at DESC);

CREATE FUNCTION guard_reconciliation_record_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_amount NUMERIC(14,2);
  v_currency CHAR(3);
  v_status TEXT;
  v_total NUMERIC(14,2);
BEGIN
  IF NEW.source_type = 'PAYMENT_TRANSACTION' THEN
    SELECT amount, currency INTO v_amount, v_currency
      FROM payment_transactions WHERE id = NEW.payment_transaction_id FOR UPDATE;
  ELSIF NEW.source_type = 'REFUND_PAYOUT' THEN
    SELECT amount, currency INTO v_amount, v_currency
      FROM refund_payouts WHERE id = NEW.refund_payout_id FOR UPDATE;
  ELSIF NEW.source_type = 'REFUND_PAYOUT_EXCEPTION' THEN
    SELECT amount, currency, status INTO v_amount, v_currency, v_status
      FROM refund_payout_exceptions WHERE id = NEW.refund_payout_exception_id FOR UPDATE;
    IF v_status IS DISTINCT FROM 'VERIFIED' THEN
      RAISE EXCEPTION 'Only VERIFIED RefundPayoutException is a reconciliation source';
    END IF;
  ELSIF NEW.source_type = 'PAYMENT_EXCEPTION_RETURN' THEN
    SELECT r.resolved_amount, po.currency, r.resolution_code
      INTO v_amount, v_currency, v_status
      FROM payment_exception_resolutions r
      JOIN payment_exceptions pe ON pe.id = r.payment_exception_id
      JOIN payment_obligations po ON po.id = pe.payment_obligation_id
      JOIN payment_exception_return_payout_attempts a
        ON a.id = r.payout_attempt_id AND a.payment_exception_id = r.payment_exception_id
      WHERE r.id = NEW.payment_exception_resolution_id AND a.status = 'SUCCEEDED'
      FOR UPDATE OF r;
    IF v_status IS DISTINCT FROM 'RETURN_FUNDS' THEN
      RAISE EXCEPTION 'Only finalized RETURN_FUNDS resolution with successful payout is a reconciliation source';
    END IF;
  END IF;

  IF v_amount IS NULL OR v_currency IS NULL OR v_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Reconciliation source is missing or currency does not match';
  END IF;

  SELECT COALESCE(sum(reconciled_amount), 0) INTO v_total
    FROM reconciliation_records rr
    WHERE rr.source_type = NEW.source_type
      AND (
        (NEW.source_type = 'PAYMENT_TRANSACTION' AND rr.payment_transaction_id = NEW.payment_transaction_id)
        OR (NEW.source_type = 'REFUND_PAYOUT' AND rr.refund_payout_id = NEW.refund_payout_id)
        OR (NEW.source_type = 'REFUND_PAYOUT_EXCEPTION' AND rr.refund_payout_exception_id = NEW.refund_payout_exception_id)
        OR (NEW.source_type = 'PAYMENT_EXCEPTION_RETURN' AND rr.payment_exception_resolution_id = NEW.payment_exception_resolution_id)
      )
      AND NOT EXISTS (SELECT 1 FROM reconciliation_reversals rev WHERE rev.reconciliation_record_id = rr.id);

  IF v_total + NEW.reconciled_amount > v_amount THEN
    RAISE EXCEPTION 'Reconciliation exceeds net canonical source amount';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER reconciliation_records_source_guard
  BEFORE INSERT ON reconciliation_records
  FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_record_insert();

-- The baseline reconciliation_records_append_only trigger already enforces immutability.

CREATE FUNCTION guard_reconciliation_reversal_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_record reconciliation_records%ROWTYPE;
  v_amount NUMERIC(14,2);
BEGIN
  SELECT * INTO v_record FROM reconciliation_records WHERE id = NEW.reconciliation_record_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ReconciliationRecord not found'; END IF;

  -- Lock canonical source first, then original match, preserving the documented order.
  IF v_record.source_type = 'PAYMENT_TRANSACTION' THEN
    PERFORM 1 FROM payment_transactions WHERE id = v_record.payment_transaction_id FOR UPDATE;
  ELSIF v_record.source_type = 'REFUND_PAYOUT' THEN
    PERFORM 1 FROM refund_payouts WHERE id = v_record.refund_payout_id FOR UPDATE;
  ELSIF v_record.source_type = 'REFUND_PAYOUT_EXCEPTION' THEN
    PERFORM 1 FROM refund_payout_exceptions WHERE id = v_record.refund_payout_exception_id FOR UPDATE;
  ELSE
    PERFORM 1 FROM payment_exception_resolutions WHERE id = v_record.payment_exception_resolution_id FOR UPDATE;
  END IF;

  SELECT * INTO v_record FROM reconciliation_records WHERE id = NEW.reconciliation_record_id FOR UPDATE;
  IF NEW.reversed_amount <> v_record.reconciled_amount THEN
    RAISE EXCEPTION 'Reconciliation reversal must equal the full original match amount';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER reconciliation_reversals_source_guard
  BEFORE INSERT ON reconciliation_reversals
  FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_reversal_insert();

CREATE FUNCTION prevent_reconciliation_reversal_mutation()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  RAISE EXCEPTION 'ReconciliationReversal is append-only';
END;
$func$;
CREATE TRIGGER reconciliation_reversals_no_update
  BEFORE UPDATE OR DELETE ON reconciliation_reversals
  FOR EACH ROW EXECUTE FUNCTION prevent_reconciliation_reversal_mutation();

      AND created_by_workload_id IS NOT NULL AND length(btrim(created_by_workload_id)) > 0)
  );

ALTER TABLE reconciliation_records
  ADD CONSTRAINT reconciliation_records_refund_payout_fkey
    FOREIGN KEY (refund_payout_id) REFERENCES refund_payouts(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_refund_payout_exception_fkey
    FOREIGN KEY (refund_payout_exception_id) REFERENCES refund_payout_exceptions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_payment_exception_resolution_fkey
    FOREIGN KEY (payment_exception_resolution_id) REFERENCES payment_exception_resolutions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_idempotency_fkey
    FOREIGN KEY (idempotency_record_id) REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reconciliation_records_idempotency_uq UNIQUE (idempotency_record_id);

CREATE UNIQUE INDEX reconciliation_records_statement_line_uq
  ON reconciliation_records(statement_provider, settlement_account_reference, statement_line_reference);
CREATE INDEX reconciliation_records_source_created_idx
  ON reconciliation_records(source_type, reconciled_at DESC);

CREATE TABLE reconciliation_reversals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_record_id UUID NOT NULL,
  reversed_amount NUMERIC(14,2) NOT NULL,
  reason TEXT NOT NULL,
  evidence_reference VARCHAR(500) NOT NULL,
  reversed_by_user_id UUID NOT NULL,
  idempotency_record_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT reconciliation_reversals_one_per_record_uq UNIQUE (reconciliation_record_id),
  CONSTRAINT reconciliation_reversals_record_fkey FOREIGN KEY (reconciliation_record_id)
    REFERENCES reconciliation_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_actor_fkey FOREIGN KEY (reversed_by_user_id)
    REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_idempotency_fkey FOREIGN KEY (idempotency_record_id)
    REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT reconciliation_reversals_idempotency_uq UNIQUE (idempotency_record_id),
  CONSTRAINT reconciliation_reversals_amount_ck CHECK (reversed_amount > 0),
  CONSTRAINT reconciliation_reversals_reason_ck CHECK (length(btrim(reason)) >= 8),
  CONSTRAINT reconciliation_reversals_evidence_ck CHECK (length(btrim(evidence_reference)) > 0)
);
CREATE INDEX reconciliation_reversals_created_idx ON reconciliation_reversals(created_at DESC);

CREATE FUNCTION guard_reconciliation_record_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_amount NUMERIC(14,2);
  v_currency CHAR(3);
  v_status TEXT;
  v_total NUMERIC(14,2);
BEGIN
  IF NEW.source_type = 'PAYMENT_TRANSACTION' THEN
    SELECT amount, currency INTO v_amount, v_currency
      FROM payment_transactions WHERE id = NEW.payment_transaction_id FOR UPDATE;
  ELSIF NEW.source_type = 'REFUND_PAYOUT' THEN
    SELECT amount, currency INTO v_amount, v_currency
      FROM refund_payouts WHERE id = NEW.refund_payout_id FOR UPDATE;
  ELSIF NEW.source_type = 'REFUND_PAYOUT_EXCEPTION' THEN
    SELECT amount, currency, status INTO v_amount, v_currency, v_status
      FROM refund_payout_exceptions WHERE id = NEW.refund_payout_exception_id FOR UPDATE;
    IF v_status IS DISTINCT FROM 'VERIFIED' THEN
      RAISE EXCEPTION 'Only VERIFIED RefundPayoutException is a reconciliation source';
    END IF;
  ELSIF NEW.source_type = 'PAYMENT_EXCEPTION_RETURN' THEN
    SELECT r.resolved_amount, po.currency, r.resolution_code
      INTO v_amount, v_currency, v_status
      FROM payment_exception_resolutions r
      JOIN payment_exceptions pe ON pe.id = r.payment_exception_id
      JOIN payment_obligations po ON po.id = pe.payment_obligation_id
      JOIN payment_exception_return_payout_attempts a
        ON a.id = r.payout_attempt_id AND a.payment_exception_id = r.payment_exception_id
      WHERE r.id = NEW.payment_exception_resolution_id AND a.status = 'SUCCEEDED'
      FOR UPDATE OF r;
    IF v_status IS DISTINCT FROM 'RETURN_FUNDS' THEN
      RAISE EXCEPTION 'Only finalized RETURN_FUNDS resolution with successful payout is a reconciliation source';
    END IF;
  END IF;

  IF v_amount IS NULL OR v_currency IS NULL OR v_currency <> NEW.currency THEN
    RAISE EXCEPTION 'Reconciliation source is missing or currency does not match';
  END IF;

  SELECT COALESCE(sum(reconciled_amount), 0) INTO v_total
    FROM reconciliation_records rr
    WHERE rr.source_type = NEW.source_type
      AND (
        (NEW.source_type = 'PAYMENT_TRANSACTION' AND rr.payment_transaction_id = NEW.payment_transaction_id)
        OR (NEW.source_type = 'REFUND_PAYOUT' AND rr.refund_payout_id = NEW.refund_payout_id)
        OR (NEW.source_type = 'REFUND_PAYOUT_EXCEPTION' AND rr.refund_payout_exception_id = NEW.refund_payout_exception_id)
        OR (NEW.source_type = 'PAYMENT_EXCEPTION_RETURN' AND rr.payment_exception_resolution_id = NEW.payment_exception_resolution_id)
      )
      AND NOT EXISTS (SELECT 1 FROM reconciliation_reversals rev WHERE rev.reconciliation_record_id = rr.id);

  IF v_total + NEW.reconciled_amount > v_amount THEN
    RAISE EXCEPTION 'Reconciliation exceeds net canonical source amount';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER reconciliation_records_source_guard
  BEFORE INSERT ON reconciliation_records
  FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_record_insert();

-- The baseline reconciliation_records_append_only trigger already enforces immutability.

CREATE FUNCTION guard_reconciliation_reversal_insert()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  v_record reconciliation_records%ROWTYPE;
  v_amount NUMERIC(14,2);
BEGIN
  SELECT * INTO v_record FROM reconciliation_records WHERE id = NEW.reconciliation_record_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ReconciliationRecord not found'; END IF;

  -- Lock canonical source first, then original match, preserving the documented order.
  IF v_record.source_type = 'PAYMENT_TRANSACTION' THEN
    PERFORM 1 FROM payment_transactions WHERE id = v_record.payment_transaction_id FOR UPDATE;
  ELSIF v_record.source_type = 'REFUND_PAYOUT' THEN
    PERFORM 1 FROM refund_payouts WHERE id = v_record.refund_payout_id FOR UPDATE;
  ELSIF v_record.source_type = 'REFUND_PAYOUT_EXCEPTION' THEN
    PERFORM 1 FROM refund_payout_exceptions WHERE id = v_record.refund_payout_exception_id FOR UPDATE;
  ELSE
    PERFORM 1 FROM payment_exception_resolutions WHERE id = v_record.payment_exception_resolution_id FOR UPDATE;
  END IF;

  SELECT * INTO v_record FROM reconciliation_records WHERE id = NEW.reconciliation_record_id FOR UPDATE;
  IF NEW.reversed_amount <> v_record.reconciled_amount THEN
    RAISE EXCEPTION 'Reconciliation reversal must equal the full original match amount';
  END IF;
  RETURN NEW;
END;
$func$;
CREATE TRIGGER reconciliation_reversals_source_guard
  BEFORE INSERT ON reconciliation_reversals
  FOR EACH ROW EXECUTE FUNCTION guard_reconciliation_reversal_insert();

CREATE FUNCTION prevent_reconciliation_reversal_mutation()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
  RAISE EXCEPTION 'ReconciliationReversal is append-only';
END;
$func$;
CREATE TRIGGER reconciliation_reversals_no_update
  BEFORE UPDATE OR DELETE ON reconciliation_reversals
  FOR EACH ROW EXECUTE FUNCTION prevent_reconciliation_reversal_mutation();
