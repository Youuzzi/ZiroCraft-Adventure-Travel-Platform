-- Permit the already-supported intake schema version 2 at the database boundary.
-- V2's optional-address semantics are enforced by the participant CHECK and the
-- immutable per-Trip requirements snapshot in the deferred Booking completeness guard.
ALTER TABLE booking_participants
  DROP CONSTRAINT booking_participants_intake_schema_version_ck,
  ADD CONSTRAINT booking_participants_intake_schema_version_ck
    CHECK (intake_schema_version IN (0, 1, 2));
