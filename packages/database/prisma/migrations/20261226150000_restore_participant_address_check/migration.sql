-- Restore the V1/V2 registered-address CHECK branches after participant phone encryption.
-- The previous forward migration replaced this CHECK while adding phone ciphertext and
-- accidentally dropped the version-specific address invariant. Keep V1 mandatory and V2
-- optional at the row level; V2's per-Trip requirement remains enforced by the immutable
-- Booking snapshot in enforce_v1_booking_checkout_completeness().

ALTER TABLE booking_participants
  DROP CONSTRAINT booking_participants_v1_required_fields_ck,
  ADD CONSTRAINT booking_participants_v1_required_fields_ck CHECK (
    intake_schema_version = 0 OR (
      intake_schema_version IN (1, 2)
      AND checkout_participant_slot_id IS NOT NULL
      AND identity_reference_ciphertext IS NOT NULL
      AND octet_length(identity_reference_ciphertext) > 0
      AND phone IS NULL
      AND phone_ciphertext IS NOT NULL
      AND length(phone_ciphertext) > 0
      AND phone_lookup_hash IS NOT NULL
      AND phone_lookup_hash ~ '^[0-9a-f]{64}$'
      AND phone_masked IS NOT NULL
      AND length(phone_masked) > 0
      AND date_of_birth IS NOT NULL
      AND gender_code IS NOT NULL
      AND gender_code IN ('MALE', 'FEMALE')
      AND (
        (
          intake_schema_version = 1
          AND registered_address_ciphertext IS NOT NULL
          AND octet_length(registered_address_ciphertext) > 0
        )
        OR
        (
          intake_schema_version = 2
          AND (
            registered_address_ciphertext IS NULL
            OR octet_length(registered_address_ciphertext) > 0
          )
        )
      )
      AND emergency_contact_name IS NOT NULL
      AND length(trim(emergency_contact_name)) > 0
      AND emergency_contact_relationship IS NOT NULL
      AND length(trim(emergency_contact_relationship)) > 0
      AND emergency_contact_phone IS NOT NULL
      AND length(trim(emergency_contact_phone)) > 0
    )
  );
