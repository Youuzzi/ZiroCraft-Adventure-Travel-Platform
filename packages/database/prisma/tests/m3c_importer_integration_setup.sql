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
GRANT SELECT, INSERT ON TABLE idempotency_records TO finance_reconciliation_importer;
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
INSERT INTO payment_transactions(
  id, transaction_reference, payment_obligation_id, payment_stage,
  amount, currency, received_at, recorded_by_user_id
) VALUES (
  '99999999-9999-4999-8999-999999999999',
  'M3C-IMPORT-CI-001',
  '88888888-8888-4888-8888-888888888888',
  'FULL', 1000.00, 'IDR', '2026-12-12T10:00:00.000Z',
  '77777777-7777-4777-8777-777777777777'
);
SET session_replication_role = origin;
