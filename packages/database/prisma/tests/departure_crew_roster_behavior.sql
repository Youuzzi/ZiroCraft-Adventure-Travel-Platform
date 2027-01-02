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

ROLLBACK;
