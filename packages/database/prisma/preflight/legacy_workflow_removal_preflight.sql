-- Read-only deployment gate for 20270102100000_remove_approved_legacy_operational_workflows.
-- Run this before prisma migrate deploy on an existing installation.
-- It never archives, updates, or deletes data. Any uncertain/non-empty state fails closed.
DO $legacy_workflow_preflight$
DECLARE
  v_applied_before BIGINT;
  v_table TEXT;
  v_count BIGINT;
  v_missing TEXT[];
  v_external_fk TEXT;
  v_external_views TEXT;
  v_tables TEXT[] := ARRAY[
    'departure_history_participants',
    'departure_history_records',
    'checklist_records',
    'crew_assignments',
    'operational_notes',
    'trip_executions',
    'checklist_items',
    'operational_checklists'
  ];
BEGIN
  IF to_regclass('public."_prisma_migrations"') IS NULL THEN
    RAISE NOTICE 'Legacy workflow preflight skipped: this is a fresh database with no Prisma migration history.';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public."_prisma_migrations"
    WHERE migration_name = '20270102100000_remove_approved_legacy_operational_workflows'
      AND finished_at IS NOT NULL
  ) THEN
    RAISE NOTICE 'Legacy workflow preflight skipped: removal migration is already applied.';
    RETURN;
  END IF;

  SELECT count(*)
    INTO v_applied_before
  FROM public."_prisma_migrations"
  WHERE finished_at IS NOT NULL
    AND migration_name < '20270102100000_remove_approved_legacy_operational_workflows';

  IF v_applied_before = 0 THEN
    RAISE NOTICE 'Legacy workflow preflight skipped: no earlier migration has been applied yet.';
    RETURN;
  END IF;

  SELECT array_agg(expected.table_name ORDER BY expected.table_name)
    INTO v_missing
  FROM unnest(v_tables) AS expected(table_name)
  WHERE to_regclass(format('public.%I', expected.table_name)) IS NULL;

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION
      'Legacy workflow removal blocked: expected legacy tables are missing: %. Investigate schema/migration drift; do not continue.',
      v_missing;
  END IF;

  SELECT string_agg(
    format('%I.%I references %I', source.relname, constraint_row.conname, target.relname),
    ', ' ORDER BY source.relname, constraint_row.conname
  )
    INTO v_external_fk
  FROM pg_constraint constraint_row
  JOIN pg_class source ON source.oid = constraint_row.conrelid
  JOIN pg_namespace source_ns ON source_ns.oid = source.relnamespace
  JOIN pg_class target ON target.oid = constraint_row.confrelid
  JOIN pg_namespace target_ns ON target_ns.oid = target.relnamespace
  WHERE constraint_row.contype = 'f'
    AND source_ns.nspname = 'public'
    AND target_ns.nspname = 'public'
    AND target.relname = ANY(v_tables)
    AND source.relname <> ALL(v_tables);

  IF v_external_fk IS NOT NULL THEN
    RAISE EXCEPTION
      'Legacy workflow removal blocked by foreign keys from retained tables: %',
      v_external_fk;
  END IF;

  SELECT string_agg(
    DISTINCT format('%I.%I', dependent_ns.nspname, dependent.relname),
    ', ' ORDER BY format('%I.%I', dependent_ns.nspname, dependent.relname)
  )
    INTO v_external_views
  FROM pg_depend dependency
  JOIN pg_rewrite rewrite_rule
    ON dependency.classid = 'pg_rewrite'::regclass
   AND dependency.objid = rewrite_rule.oid
  JOIN pg_class dependent ON dependent.oid = rewrite_rule.ev_class
  JOIN pg_namespace dependent_ns ON dependent_ns.oid = dependent.relnamespace
  JOIN pg_class referenced ON referenced.oid = dependency.refobjid
  JOIN pg_namespace referenced_ns ON referenced_ns.oid = referenced.relnamespace
  WHERE dependency.refclassid = 'pg_class'::regclass
    AND referenced_ns.nspname = 'public'
    AND referenced.relname = ANY(v_tables)
    AND dependent.relkind IN ('v', 'm')
    AND dependent.relname <> ALL(v_tables);

  IF v_external_views IS NOT NULL THEN
    RAISE EXCEPTION
      'Legacy workflow removal blocked by dependent views/materialized views: %',
      v_external_views;
  END IF;

  FOREACH v_table IN ARRAY v_tables LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', v_table) INTO v_count;

    IF v_count > 0 THEN
      RAISE EXCEPTION
        'Legacy workflow removal blocked: public.% contains % row(s). Preserve/export and obtain explicit Owner disposition before applying migrations.',
        v_table,
        v_count;
    END IF;
  END LOOP;

  RAISE NOTICE
    'Legacy workflow removal preflight passed: all expected legacy tables exist and are empty; no retained-table foreign keys or dependent views were found.';
END;
$legacy_workflow_preflight$;
