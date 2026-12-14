-- M2E: capture a privacy-safe, immutable crew roster snapshot when Departure History is finalized.
-- Lock order matches roster writes: Departure first, then CrewProfile/Roster rows.
CREATE FUNCTION snapshot_departure_crew_roster() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_crew_roster JSONB;
BEGIN
  PERFORM 1
  FROM departures
  WHERE id = NEW.departure_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Departure History requires an existing Departure';
  END IF;

  WITH locked_roster AS MATERIALIZED (
    SELECT
      roster.crew_profile_id,
      profile.full_name,
      roster.role_label
    FROM departure_crew_roster_entries roster
    INNER JOIN crew_profiles profile ON profile.id = roster.crew_profile_id
    WHERE roster.departure_id = NEW.departure_id
    ORDER BY lower(btrim(roster.role_label)), profile.full_name, roster.crew_profile_id
    FOR SHARE OF roster, profile
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'crewProfileId', crew_profile_id,
        'crewName', full_name,
        'roleLabel', role_label
      )
      ORDER BY lower(btrim(role_label)), full_name, crew_profile_id
    ),
    '[]'::jsonb
  )
  INTO v_crew_roster
  FROM locked_roster;

  NEW.snapshot_data :=
    COALESCE(NEW.snapshot_data, '{}'::jsonb)
    || jsonb_build_object('crewRoster', v_crew_roster);

  RETURN NEW;
END;
$$;

CREATE TRIGGER departure_history_records_crew_roster_snapshot
  BEFORE INSERT ON departure_history_records
  FOR EACH ROW EXECUTE FUNCTION snapshot_departure_crew_roster();
