-- Finance report export jobs are private operational artifacts, not MediaAsset/evidence records.
CREATE TABLE finance_report_export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_key varchar(80) NOT NULL,
  requested_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  tenant_scope_snapshot jsonb NOT NULL,
  resource_scope_snapshot jsonb NOT NULL,
  normalized_filters jsonb NOT NULL,
  currency_scope jsonb NOT NULL DEFAULT '[]'::jsonb,
  date_basis_snapshot jsonb NOT NULL,
  metric_definition_version varchar(80) NOT NULL,
  output_format varchar(16) NOT NULL DEFAULT 'CSV',
  status varchar(24) NOT NULL DEFAULT 'QUEUED',
  lease_owner varchar(120),
  lease_token uuid,
  lease_until timestamptz,
  attempt_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  data_as_of timestamptz,
  row_count bigint,
  storage_key varchar(500),
  checksum varchar(128),
  failure_code varchar(80),
  idempotency_record_id uuid NOT NULL UNIQUE REFERENCES idempotency_records(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  CONSTRAINT finance_report_export_jobs_report_key_ck CHECK (report_key IN (
    'booking-value','recognized-inflow','outstanding-obligation','refund-outflow',
    'exceptional-refund-cash-out','payment-exception-return-cash-out','recorded-expenses',
    'finance-adjustments','payment-exception-queue','reconciliation-status'
  )),
  CONSTRAINT finance_report_export_jobs_format_ck CHECK (output_format = 'CSV'),
  CONSTRAINT finance_report_export_jobs_status_ck CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','EXPIRED')),
  CONSTRAINT finance_report_export_jobs_attempt_ck CHECK (attempt_count BETWEEN 0 AND 3),
  CONSTRAINT finance_report_export_jobs_row_count_ck CHECK (row_count IS NULL OR row_count BETWEEN 0 AND 5000),
  CONSTRAINT finance_report_export_jobs_storage_key_ck CHECK (
    storage_key IS NULL OR (storage_key LIKE 'private/finance-report-exports/%' AND length(storage_key) <= 500)
  ),
  CONSTRAINT finance_report_export_jobs_checksum_ck CHECK (checksum IS NULL OR checksum ~ '^[a-f0-9]{64}$'),
  CONSTRAINT finance_report_export_jobs_lifecycle_ck CHECK (
    (status = 'QUEUED' AND lease_owner IS NULL AND lease_token IS NULL AND lease_until IS NULL
      AND started_at IS NULL AND data_as_of IS NULL AND row_count IS NULL AND storage_key IS NULL
      AND checksum IS NULL AND failure_code IS NULL AND completed_at IS NULL AND expires_at IS NULL)
    OR
    (status = 'RUNNING' AND lease_owner IS NOT NULL AND lease_token IS NOT NULL AND lease_until IS NOT NULL
      AND started_at IS NOT NULL AND attempt_count BETWEEN 1 AND 3 AND data_as_of IS NULL
      AND row_count IS NULL AND storage_key IS NULL AND checksum IS NULL AND failure_code IS NULL
      AND completed_at IS NULL AND expires_at IS NULL)
    OR
    (status = 'SUCCEEDED' AND lease_owner IS NULL AND lease_token IS NULL AND lease_until IS NULL
      AND started_at IS NOT NULL AND data_as_of IS NOT NULL AND row_count IS NOT NULL
      AND storage_key IS NOT NULL AND checksum IS NOT NULL AND failure_code IS NULL
      AND completed_at IS NOT NULL AND expires_at IS NOT NULL
      AND expires_at = completed_at + interval '24 hours')
    OR
    (status = 'FAILED' AND lease_owner IS NULL AND lease_token IS NULL AND lease_until IS NULL
      AND started_at IS NOT NULL AND failure_code IS NOT NULL AND completed_at IS NOT NULL
      AND data_as_of IS NULL AND row_count IS NULL AND storage_key IS NULL AND checksum IS NULL AND expires_at IS NULL)
    OR
    (status = 'EXPIRED' AND lease_owner IS NULL AND lease_token IS NULL AND lease_until IS NULL
      AND expires_at IS NOT NULL AND storage_key IS NULL AND checksum IS NULL)
  )
);
CREATE UNIQUE INDEX finance_report_export_jobs_storage_key_uq
  ON finance_report_export_jobs(storage_key) WHERE storage_key IS NOT NULL;
CREATE INDEX finance_report_export_jobs_claim_idx
  ON finance_report_export_jobs(status, next_attempt_at, created_at);
CREATE INDEX finance_report_export_jobs_requester_idx
  ON finance_report_export_jobs(requested_by_user_id, created_at DESC);
CREATE INDEX finance_report_export_jobs_expiry_idx
  ON finance_report_export_jobs(status, expires_at);

CREATE FUNCTION guard_finance_report_export_job_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.report_key IS DISTINCT FROM OLD.report_key
     OR NEW.requested_by_user_id IS DISTINCT FROM OLD.requested_by_user_id
     OR NEW.tenant_scope_snapshot IS DISTINCT FROM OLD.tenant_scope_snapshot
     OR NEW.resource_scope_snapshot IS DISTINCT FROM OLD.resource_scope_snapshot
     OR NEW.normalized_filters IS DISTINCT FROM OLD.normalized_filters
     OR NEW.currency_scope IS DISTINCT FROM OLD.currency_scope
     OR NEW.date_basis_snapshot IS DISTINCT FROM OLD.date_basis_snapshot
     OR NEW.metric_definition_version IS DISTINCT FROM OLD.metric_definition_version
     OR NEW.output_format IS DISTINCT FROM OLD.output_format
     OR NEW.idempotency_record_id IS DISTINCT FROM OLD.idempotency_record_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Finance report export request snapshots are immutable';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    (OLD.status = 'QUEUED' AND NEW.status = 'RUNNING')
    OR (OLD.status = 'RUNNING' AND NEW.status IN ('QUEUED','SUCCEEDED','FAILED','EXPIRED'))
    OR (OLD.status = 'SUCCEEDED' AND NEW.status = 'EXPIRED')
  ) THEN
    RAISE EXCEPTION 'Invalid Finance report export job transition: % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER finance_report_export_jobs_update_guard
BEFORE UPDATE ON finance_report_export_jobs
FOR EACH ROW EXECUTE FUNCTION guard_finance_report_export_job_update();
