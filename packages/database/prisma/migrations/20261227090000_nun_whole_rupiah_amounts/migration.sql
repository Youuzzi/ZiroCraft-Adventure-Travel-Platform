-- NUN ADVENTURE V1 stores every monetary amount as whole IDR.
-- Fail closed if any historical monetary column contains fractional Rupiah; never round legacy records implicitly.
DO $$
DECLARE
  v record;
  v_has_fraction boolean;
BEGIN
  FOR v IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'numeric'
      AND numeric_precision = 14
      AND numeric_scale = 2
    ORDER BY table_name, ordinal_position
  LOOP
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM public.%I WHERE %I <> trunc(%I))',
      v.table_name, v.column_name, v.column_name
    ) INTO v_has_fraction;

    IF v_has_fraction THEN
      RAISE EXCEPTION
        'NUN_WHOLE_RUPIAH_PREFLIGHT_FAILED: %.% contains fractional Rupiah; reconcile historical data explicitly before migration',
        v.table_name, v.column_name;
    END IF;
  END LOOP;
END $$;

DO $$
DECLARE
  v record;
  v_constraint text;
BEGIN
  FOR v IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type = 'numeric'
      AND numeric_precision = 14
      AND numeric_scale = 2
    ORDER BY table_name, ordinal_position
  LOOP
    v_constraint := 'whole_idr_' || substr(md5(v.table_name || '.' || v.column_name), 1, 16);
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%I = trunc(%I)) NOT VALID',
      v.table_name, v_constraint, v.column_name, v.column_name
    );
    EXECUTE format(
      'ALTER TABLE public.%I VALIDATE CONSTRAINT %I',
      v.table_name, v_constraint
    );
  END LOOP;
END $$;
