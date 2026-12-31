-- M2E: minimal Departure crew roster persistence.
-- Crew availability and confirmation remain offline; no TripExecution handoff exists.

CREATE TABLE departure_crew_roster_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departure_id UUID NOT NULL,
  crew_profile_id UUID NOT NULL,
  role_label VARCHAR(80) NOT NULL,
  notes TEXT,
  created_by_user_id UUID NOT NULL,
  updated_by_user_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  version INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT departure_crew_roster_entries_departure_fkey
    FOREIGN KEY (departure_id) REFERENCES departures(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_crew_profile_fkey
    FOREIGN KEY (crew_profile_id) REFERENCES crew_profiles(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_created_by_fkey
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_updated_by_fkey
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT departure_crew_roster_entries_role_label_ck
    CHECK (length(btrim(role_label)) > 0),
  CONSTRAINT departure_crew_roster_entries_version_ck
    CHECK (version > 0)
);

INSERT INTO permissions (code, description)
VALUES
  ('operations.crew.roster.read', 'Read the administrative crew roster for an authorized Departure'),
  ('operations.crew.roster.manage', 'Create, update, and remove crew roster entries for an authorized Departure')
ON CONFLICT (code) DO NOTHING;

-- SQL expression uniqueness is intentionally not represented as Prisma @@unique.
CREATE UNIQUE INDEX departure_crew_roster_entries_normalized_role_uq
  ON departure_crew_roster_entries (
    departure_id,
    crew_profile_id,
    lower(btrim(role_label))
  );

CREATE INDEX departure_crew_roster_entries_crew_profile_idx
  ON departure_crew_roster_entries (crew_profile_id);
