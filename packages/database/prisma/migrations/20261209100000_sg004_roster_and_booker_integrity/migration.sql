-- SG-004 minimal Departure crew roster persistence and Booker name integrity.
-- The roster is an administrative plan, distinct from execution-bound crew_assignments.
-- Active CrewProfile validation is performed in the application transaction while locking the profile.

DO $booker_name_preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM bookers
    WHERE full_name IS NULL OR length(btrim(full_name)) = 0
  ) THEN
    RAISE EXCEPTION 'Booker integrity migration blocked: blank full_name rows require explicit remediation';
  END IF;
END;
$booker_name_preflight$;

ALTER TABLE bookers
  ADD CONSTRAINT bookers_full_name_nonblank_ck
  CHECK (length(btrim(full_name)) > 0) NOT VALID;

ALTER TABLE bookers
  VALIDATE CONSTRAINT bookers_full_name_nonblank_ck;

CREATE TABLE departure_crew_roster_entries (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  departure_id uuid NOT NULL,
  crew_profile_id uuid NOT NULL,
  role_label varchar(80) NOT NULL,
  notes text,
  created_by_user_id uuid NOT NULL,
  updated_by_user_id uuid NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT departure_crew_roster_entries_pkey PRIMARY KEY (id),
  CONSTRAINT departure_crew_roster_entries_departure_id_fkey
    FOREIGN KEY (departure_id) REFERENCES departures(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_crew_profile_id_fkey
    FOREIGN KEY (crew_profile_id) REFERENCES crew_profiles(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_created_by_user_id_fkey
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_updated_by_user_id_fkey
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_role_label_nonblank_ck
    CHECK (length(btrim(role_label)) > 0)
);

CREATE UNIQUE INDEX departure_crew_roster_entries_departure_crew_role_uq
  ON departure_crew_roster_entries (departure_id, crew_profile_id, lower(btrim(role_label)));

CREATE INDEX departure_crew_roster_entries_crew_profile_id_idx
  ON departure_crew_roster_entries (crew_profile_id);
