-- Run once as the database migration/owner identity on the target installation.
-- Set a strong password interactively after creation using psql's \password command.
CREATE ROLE nun_finance_export_worker LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT USAGE ON SCHEMA public TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION claim_finance_report_export_job(varchar,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION renew_finance_report_export_job_lease(uuid,varchar,uuid,integer) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION complete_finance_report_export_job(uuid,varchar,uuid,timestamptz,bigint,varchar,varchar) TO nun_finance_export_worker;
GRANT EXECUTE ON FUNCTION fail_finance_report_export_job(uuid,varchar,uuid,varchar,integer) TO nun_finance_export_worker;
