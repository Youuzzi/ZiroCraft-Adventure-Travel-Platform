-- M2E completion: CrewProfile Admin lifecycle and serialized deactivation.
-- A CrewProfile is an operational contact record, never a User/login identity.

ALTER TABLE crew_profiles
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
  ADD CONSTRAINT crew_profiles_version_ck CHECK (version > 0);

INSERT INTO permissions (code, description)
VALUES
  ('crew.read', 'Read CrewProfile public operational directory fields'),
  ('crew.manage', 'Create, update, and deactivate CrewProfile records'),
  ('crew.pii.read', 'Read private CrewProfile contact data in an authorized Departure scope')
ON CONFLICT (code) DO NOTHING;
