-- M2E Departure crew roster catalog and normalization behavior probes.
BEGIN;

DO $m2e_catalog$
DECLARE
  normalized_index TEXT;
  role_check TEXT;
  version_check TEXT;
BEGIN
  SELECT pg_get_indexdef(indexrelid) INTO normalized_index
  FROM pg_index
  WHERE indexrelid = 'departure_crew_roster_entries_normalized_role_uq'::regclass;
  SELECT pg_get_constraintdef(oid) INTO role_check
  FROM pg_constraint
  WHERE conname = 'departure_crew_roster_entries_role_label_ck';
  SELECT pg_get_constraintdef(oid) INTO version_check
  FROM pg_constraint
  WHERE conname = 'departure_crew_roster_entries_version_ck';

  IF NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'operations.crew.roster.read')
     OR NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'operations.crew.roster.manage') THEN
    RAISE EXCEPTION 'M2E failed: crew roster permissions are not registered';
  END IF;

  IF normalized_index NOT ILIKE '%lower%'
     OR normalized_index NOT ILIKE '%btrim%'
     OR normalized_index NOT ILIKE '%role_label%'
     OR role_check NOT ILIKE '%btrim%'
     OR version_check NOT ILIKE '%version > 0%' THEN
    RAISE EXCEPTION 'M2E failed: normalized role uniqueness or local row checks are missing';
  END IF;
END;
$m2e_catalog$;

CREATE TEMP TABLE m2e_roster_probe (
  departure_id UUID NOT NULL,
  crew_profile_id UUID NOT NULL,
  role_label VARCHAR(80) NOT NULL CHECK (length(btrim(role_label)) > 0),
  version INTEGER NOT NULL CHECK (version > 0)
);
CREATE UNIQUE INDEX m2e_roster_probe_normalized_role_uq
  ON m2e_roster_probe (departure_id, crew_profile_id, lower(btrim(role_label)));

INSERT INTO m2e_roster_probe VALUES
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Guide', 1);

DO $m2e_behavior$
DECLARE
  rejected BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO m2e_roster_probe VALUES
      ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '  GUIDE  ', 1);
  EXCEPTION WHEN unique_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'M2E failed: normalized duplicate roster role was accepted';
  END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO m2e_roster_probe VALUES
      ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '   ', 1);
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M2E failed: blank role label was accepted'; END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO m2e_roster_probe VALUES
      ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Driver', 0);
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M2E failed: non-positive optimistic version was accepted'; END IF;
END;
$m2e_behavior$;

DROP TABLE m2e_roster_probe;

-- Exercise the real roster table and Departure History snapshot trigger.
DO $m2e_history$
DECLARE
  v_user UUID := gen_random_uuid();
  v_product UUID := gen_random_uuid();
  v_departure UUID := gen_random_uuid();
  v_profile UUID := gen_random_uuid();
  v_entry UUID := gen_random_uuid();
  v_history UUID := gen_random_uuid();
  v_snapshot JSONB;
BEGIN
  INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
  VALUES (v_user, v_user::text || '@m2e-history.invalid', v_user::text || '@m2e-history.invalid',
          'M2E History Fixture', 'not-a-real-password-hash', 'ACTIVE');

  INSERT INTO travel_products (id, slug, participation_type, status)
  VALUES (v_product, 'm2e-history-' || replace(v_product::text, '-', ''), 'OPEN_TRIP', 'DRAFT');

  INSERT INTO departures (
    id, departure_reference, travel_product_id, starts_at, ends_at,
    booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated
  ) VALUES (
    v_departure, 'M2E-' || replace(v_departure::text, '-', ''), v_product,
    now() + INTERVAL '30 days', now() + INTERVAL '31 days',
    now(), now() + INTERVAL '29 days', 'DRAFT', 'PARTICIPANT', 10, 0
  );

  INSERT INTO crew_profiles (id, full_name, public_bio, phone_private, status, version)
  VALUES (v_profile, 'Crew Snapshot Name', 'Safe public bio', '+628123456789', 'ACTIVE', 1);

  INSERT INTO departure_crew_roster_entries (
    id, departure_id, crew_profile_id, role_label, notes,
    created_by_user_id, updated_by_user_id, created_at, updated_at, version
  ) VALUES (
    v_entry, v_departure, v_profile, 'Guide', 'not copied into history by default',
    v_user, v_user, now(), now(), 1
  );

  INSERT INTO departure_history_records (
    id, departure_id, revision_number, snapshot_data, captured_at, captured_by_user_id, created_at
  ) VALUES (
    v_history, v_departure, 1, '{}'::jsonb, now(), v_user, now()
  );

  SELECT snapshot_data->'crewRoster' INTO v_snapshot
  FROM departure_history_records WHERE id = v_history;

  IF jsonb_array_length(v_snapshot) <> 1
     OR v_snapshot->0->>'crewName' <> 'Crew Snapshot Name'
     OR v_snapshot->0->>'roleLabel' <> 'Guide'
     OR v_snapshot::text ILIKE '%phone%'
     OR v_snapshot::text ILIKE '%628123456789%' THEN
    RAISE EXCEPTION 'M2E Departure History did not capture a privacy-safe crew name/role snapshot';
  END IF;

  UPDATE crew_profiles SET full_name = 'Renamed Crew Profile' WHERE id = v_profile;
  DELETE FROM departure_crew_roster_entries WHERE id = v_entry;

  SELECT snapshot_data->'crewRoster' INTO v_snapshot
  FROM departure_history_records WHERE id = v_history;
  IF v_snapshot->0->>'crewName' <> 'Crew Snapshot Name'
     OR v_snapshot->0->>'roleLabel' <> 'Guide' THEN
    RAISE EXCEPTION 'M2E Departure History crew snapshot changed after roster/profile edits';
  END IF;
END;
$m2e_history$;

ROLLBACK;
