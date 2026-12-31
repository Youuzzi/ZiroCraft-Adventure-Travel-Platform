-- Optional response snapshots support exact replay for mutable CMS responses.
-- Existing consumers continue to use response_reference unchanged; old rows remain NULL.
ALTER TABLE idempotency_records
  ADD COLUMN response_snapshot JSONB;

-- These restricted logins use only the reference columns. Narrow table-level
-- grants so they do not gain read/write access to the new CMS response data.
DO $column_grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'media_delivery_manager') THEN
    EXECUTE 'REVOKE SELECT, INSERT ON TABLE idempotency_records FROM media_delivery_manager';
    EXECUTE 'GRANT SELECT (id, scope, idempotency_key, request_hash, response_reference, expires_at) ON TABLE idempotency_records TO media_delivery_manager';
    EXECUTE 'GRANT INSERT (scope, idempotency_key, request_hash, response_reference, expires_at) ON TABLE idempotency_records TO media_delivery_manager';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finance_reconciliation_importer') THEN
    EXECUTE 'REVOKE SELECT, INSERT ON TABLE idempotency_records FROM finance_reconciliation_importer';
    EXECUTE 'GRANT SELECT (id, scope, idempotency_key, request_hash, response_reference) ON TABLE idempotency_records TO finance_reconciliation_importer';
    EXECUTE 'GRANT INSERT (id, scope, idempotency_key, request_hash, response_reference) ON TABLE idempotency_records TO finance_reconciliation_importer';
  END IF;
END;
$column_grants$;
