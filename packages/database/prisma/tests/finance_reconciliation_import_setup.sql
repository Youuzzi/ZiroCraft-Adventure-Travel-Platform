-- CI-only least-privilege importer role and canonical source fixture.
DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finance_reconciliation_importer') THEN
    CREATE ROLE finance_reconciliation_importer LOGIN;
  END IF;
END;
$role$;

ALTER ROLE finance_reconciliation_importer PASSWORD :'importer_password';
GRANT CONNECT ON DATABASE zirocraft_travel TO finance_reconciliation_importer;
GRANT USAGE ON SCHEMA public TO finance_reconciliation_importer;
-- The importer needs only the idempotency reference columns. Keep response snapshots private.
GRANT SELECT (id, scope, idempotency_key, request_hash, response_reference)
  ON TABLE idempotency_records TO finance_reconciliation_importer;
GRANT INSERT (id, scope, idempotency_key, request_hash, response_reference)
  ON TABLE idempotency_records TO finance_reconciliation_importer;

DO $importer_idempotency_privileges$
BEGIN
  IF has_table_privilege('finance_reconciliation_importer', 'idempotency_records', 'SELECT')
     OR has_table_privilege('finance_reconciliation_importer', 'idempotency_records', 'INSERT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'id', 'SELECT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'scope', 'SELECT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'idempotency_key', 'SELECT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'request_hash', 'SELECT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'response_reference', 'SELECT')
     OR has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'response_snapshot', 'SELECT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'id', 'INSERT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'scope', 'INSERT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'idempotency_key', 'INSERT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'request_hash', 'INSERT')
     OR NOT has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'response_reference', 'INSERT')
     OR has_column_privilege('finance_reconciliation_importer', 'idempotency_records', 'response_snapshot', 'INSERT') THEN
    RAISE EXCEPTION 'Finance reconciliation importer idempotency grants violate the least-privilege contract';
  END IF;
END;
$importer_idempotency_privileges$;
GRANT SELECT, INSERT ON TABLE reconciliation_records TO finance_reconciliation_importer;
GRANT INSERT ON TABLE audit_events TO finance_reconciliation_importer;

SET session_replication_role = replica;
INSERT INTO users(id, email, normalized_email, display_name, password_hash, status)
VALUES (
  '77777777-7777-4777-8777-777777777777',
  'm3c-import-ci@example.invalid',
  'm3c-import-ci@example.invalid',
  'M3C Import CI Actor',
  'fixture-password-hash',
  'ACTIVE'
);
INSERT INTO payment_obligations(
  id, booking_id, obligation_code, currency, amount_due, payment_plan, status
) VALUES (
  '88888888-8888-4888-8888-888888888888',
  '66666666-6666-4666-8666-666666666666',
  'M3C-IMPORT-CI-OBLIGATION', 'IDR', 1000.00, 'FULL', 'PAID'
);
INSERT INTO payment_transactions(
  id, transaction_reference, payment_obligation_id, booking_id, payment_stage,
  amount, currency, received_at, recorded_by_user_id
) VALUES (
  '99999999-9999-4999-8999-999999999999',
  'M3C-IMPORT-CI-001',
  '88888888-8888-4888-8888-888888888888',
  '66666666-6666-4666-8666-666666666666',
  'FULL', 1000.00, 'IDR', '2026-12-12T10:00:00.000Z',
  '77777777-7777-4777-8777-777777777777'
);
SET session_replication_role = origin;
