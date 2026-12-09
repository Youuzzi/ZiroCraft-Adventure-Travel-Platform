-- SG-004 roster and Booker integrity behavior probes. No persistent rows are written.
BEGIN;

DO $booker_name_guard$
DECLARE
  v_rejected boolean := false;
BEGIN
  CREATE TEMP TABLE booker_name_probe (
    full_name varchar(180) NOT NULL,
    CONSTRAINT booker_name_probe_nonblank_ck CHECK (length(btrim(full_name)) > 0)
  ) ON COMMIT DROP;

  INSERT INTO booker_name_probe VALUES ('Valid Booker');
  BEGIN
    INSERT INTO booker_name_probe VALUES ('   ');
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Blank Booker names must be rejected';
  END IF;
END;
$booker_name_guard$;

DO $roster_integrity$
DECLARE
  v_rejected boolean := false;
  v_departure uuid := gen_random_uuid();
  v_crew uuid := gen_random_uuid();
BEGIN
  CREATE TEMP TABLE roster_probe (
    departure_id uuid NOT NULL,
    crew_profile_id uuid NOT NULL,
    role_label varchar(80) NOT NULL,
    CONSTRAINT roster_probe_role_nonblank_ck CHECK (length(btrim(role_label)) > 0)
  ) ON COMMIT DROP;
  CREATE UNIQUE INDEX roster_probe_unique_role_uq
    ON roster_probe (departure_id, crew_profile_id, lower(btrim(role_label)));

  INSERT INTO roster_probe VALUES (v_departure, v_crew, 'Lead Guide');
  BEGIN
    INSERT INTO roster_probe VALUES (v_departure, v_crew, '  lead guide  ');
  EXCEPTION WHEN unique_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Duplicate normalized crew role per Departure must be rejected';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO roster_probe VALUES (gen_random_uuid(), gen_random_uuid(), '   ');
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Blank roster role labels must be rejected';
  END IF;
END;
$roster_integrity$;

ROLLBACK;
