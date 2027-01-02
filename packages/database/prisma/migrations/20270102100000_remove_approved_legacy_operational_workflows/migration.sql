-- Owner-approved V1 removal of execution/checklist/history/actual crew-note workflows.
-- Keep this migration forward-only; historical migrations remain immutable.
DO $legacy_preflight$
DECLARE
  v_table TEXT;
  v_count BIGINT;
  v_constraints TEXT;
  v_indexes TEXT;
  v_triggers TEXT;
  v_enum_types TEXT;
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
  v_missing TEXT[];
  v_external_fk TEXT;
  v_external_views TEXT;
BEGIN
  SELECT array_agg(expected.table_name ORDER BY expected.table_name)
    INTO v_missing
  FROM unnest(v_tables) AS expected(table_name)
  WHERE to_regclass(format('public.%I', expected.table_name)) IS NULL;

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy workflow removal preflight failed; expected tables are missing: %', v_missing;
  END IF;

  SELECT string_agg(
    format('%I.%I (%I)', source.relname, constraint_row.conname, target.relname),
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
    AND NOT source.relname = ANY(v_tables);

  IF v_external_fk IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy workflow removal blocked by foreign keys from retained tables: %', v_external_fk;
  END IF;

  SELECT string_agg(DISTINCT format('%I.%I', dependent_ns.nspname, dependent.relname), ', ' ORDER BY format('%I.%I', dependent_ns.nspname, dependent.relname))
    INTO v_external_views
  FROM pg_depend dependency
  JOIN pg_rewrite rewrite_rule ON dependency.classid = 'pg_rewrite'::regclass AND dependency.objid = rewrite_rule.oid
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
    RAISE EXCEPTION 'Legacy workflow removal blocked by views depending on removed tables: %', v_external_views;
  END IF;

  FOREACH v_table IN ARRAY v_tables LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', v_table) INTO v_count;
    RAISE NOTICE 'Owner-approved legacy removal preflight row_count % = %', v_table, v_count;

    SELECT string_agg(conname, ', ' ORDER BY conname)
      INTO v_constraints
    FROM pg_constraint
    WHERE conrelid = to_regclass(format('public.%I', v_table));
    SELECT string_agg(indexname, ', ' ORDER BY indexname)
      INTO v_indexes
    FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = v_table;
    SELECT string_agg(trigger_row.tgname || ' → ' || procedure.proname, ', ' ORDER BY trigger_row.tgname)
      INTO v_triggers
    FROM pg_trigger trigger_row
    JOIN pg_proc procedure ON procedure.oid = trigger_row.tgfoid
    WHERE trigger_row.tgrelid = to_regclass(format('public.%I', v_table))
      AND NOT trigger_row.tgisinternal;
    SELECT string_agg(DISTINCT enum_type.typname, ', ' ORDER BY enum_type.typname)
      INTO v_enum_types
    FROM pg_attribute column_row
    JOIN pg_type column_type ON column_type.oid = column_row.atttypid
    JOIN pg_type enum_type ON enum_type.oid = CASE
      WHEN column_type.typcategory = 'A' THEN column_type.typelem
      ELSE column_type.oid
    END
    WHERE column_row.attrelid = to_regclass(format('public.%I', v_table))
      AND column_row.attnum > 0
      AND NOT column_row.attisdropped
      AND enum_type.typtype = 'e';
    RAISE NOTICE 'Legacy dependencies % constraints=%, indexes=%, triggers=%, enum_types=%',
      v_table, COALESCE(v_constraints, '(none)'), COALESCE(v_indexes, '(none)'),
      COALESCE(v_triggers, '(none)'), COALESCE(v_enum_types, '(none)');
  END LOOP;
END;
$legacy_preflight$;

-- Explicitly remove the only retained-table trigger dependency discovered in the
-- dependency inventory. CrewProfile and DepartureCrewRosterEntry are preserved.
DROP TRIGGER IF EXISTS departure_history_records_crew_roster_snapshot ON departure_history_records;
DROP FUNCTION IF EXISTS snapshot_departure_crew_roster();

-- Child tables first. No CASCADE is used: any unlisted dependency fails the migration.
DROP TABLE departure_history_participants;
DROP TABLE departure_history_records;
DROP TABLE checklist_records;
DROP TABLE crew_assignments;
DROP TABLE operational_notes;
DROP TABLE trip_executions;
DROP TABLE checklist_items;
DROP TABLE operational_checklists;
