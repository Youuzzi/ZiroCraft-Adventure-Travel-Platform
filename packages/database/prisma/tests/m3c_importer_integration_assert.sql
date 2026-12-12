DO $assert$
DECLARE
  v_record UUID;
  v_records BIGINT;
  v_idempotency BIGINT;
  v_audits BIGINT;
BEGIN
  SELECT count(*) INTO v_records
  FROM reconciliation_records
  WHERE source_type = 'PAYMENT_TRANSACTION'
    AND payment_transaction_id = '99999999-9999-4999-8999-999999999999'
    AND creation_channel = 'SYSTEM_IMPORT'
    AND import_batch_reference = 'bank-statement-ci-2026-12-12'
    AND import_row_reference = 'bank-line-ci-0001'
    AND created_by_workload_id = 'ci-finance-reconciliation-importer'
    AND reconciled_amount = 50.00
    AND reconciled_by_user_id IS NULL
    AND reference_note IS NULL
    AND import_payload_hash ~ '^[a-f0-9]{64}
    RAISE EXCEPTION 'Expected exactly one persisted SYSTEM_IMPORT record, found %', v_records;
  END IF;

  SELECT count(*) INTO v_idempotency
  FROM idempotency_records
  WHERE scope = 'finance.reconciliation.import'
    AND response_reference = v_record;
  IF v_idempotency <> 1 THEN
    RAISE EXCEPTION 'Expected one importer idempotency record, found %', v_idempotency;
  END IF;

  SELECT count(*) INTO v_audits
  FROM audit_events
  WHERE entity_type = 'RECONCILIATION_RECORD'
    AND entity_id = v_record
    AND actor_type = 'SYSTEM_WORKER'
    AND actor_reference = 'ci-finance-reconciliation-importer'
    AND action IN ('FINANCE_RECONCILIATION_IMPORTED', 'FINANCE_RECONCILIATION_IMPORT_REPLAYED')
    AND outcome = 'SUCCESS';
  IF v_audits <> 2 THEN
    RAISE EXCEPTION 'Expected import and replay AuditEvents, found %', v_audits;
  END IF;
END;
$assert$;
;

  SELECT id INTO v_record
  FROM reconciliation_records
  WHERE source_type = 'PAYMENT_TRANSACTION'
    AND payment_transaction_id = '99999999-9999-4999-8999-999999999999'
    AND creation_channel = 'SYSTEM_IMPORT'
    AND import_batch_reference = 'bank-statement-ci-2026-12-12'
    AND import_row_reference = 'bank-line-ci-0001'
  LIMIT 1;

  IF v_records <> 1 OR v_record IS NULL THEN
    RAISE EXCEPTION 'Expected exactly one persisted SYSTEM_IMPORT record, found %', v_records;
  END IF;

  SELECT count(*) INTO v_idempotency
  FROM idempotency_records
  WHERE scope = 'finance.reconciliation.import'
    AND response_reference = v_record;
  IF v_idempotency <> 1 THEN
    RAISE EXCEPTION 'Expected one importer idempotency record, found %', v_idempotency;
  END IF;

  SELECT count(*) INTO v_audits
  FROM audit_events
  WHERE entity_type = 'RECONCILIATION_RECORD'
    AND entity_id = v_record
    AND actor_type = 'SYSTEM_WORKER'
    AND actor_reference = 'ci-finance-reconciliation-importer'
    AND action IN ('FINANCE_RECONCILIATION_IMPORTED', 'FINANCE_RECONCILIATION_IMPORT_REPLAYED')
    AND outcome = 'SUCCESS';
  IF v_audits <> 2 THEN
    RAISE EXCEPTION 'Expected import and replay AuditEvents, found %', v_audits;
  END IF;
END;
$assert$;
