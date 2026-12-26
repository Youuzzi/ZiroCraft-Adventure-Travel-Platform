-- Run as the database migration/owner identity on the target installation.
-- Set a strong password interactively after creation using psql's \password command.
DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_worker') THEN
    CREATE ROLE nun_finance_export_worker LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  ELSE
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nun_finance_export_worker'
      AND (NOT rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit)) THEN
      RAISE EXCEPTION 'Existing nun_finance_export_worker role has unsafe attributes';
    END IF;
  END IF;
END; $role$;
GRANT USAGE ON SCHEMA public TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION claim_finance_report_export_job(varchar,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION renew_finance_report_export_job_lease(uuid,varchar,uuid,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer) TO nun_finance_export_worker;
