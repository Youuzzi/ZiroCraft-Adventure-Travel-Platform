BEGIN;
CREATE TEMP TABLE booking_participants_phone_storage_test
  (LIKE booking_participants INCLUDING DEFAULTS INCLUDING CONSTRAINTS);

DO $participant_phone_storage_behavior$
DECLARE
  rejected BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO booking_participants_phone_storage_test (
      participant_reference, booking_id, full_name, phone, status
    ) VALUES ('PAX-PLAINTEXT-TEST', gen_random_uuid(), 'Test Peserta', '+6281234567890', 'ACTIVE');
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'Participant plaintext phone storage was accepted';
  END IF;

  INSERT INTO booking_participants_phone_storage_test (
    participant_reference, booking_id, full_name, phone, phone_ciphertext,
    phone_lookup_hash, phone_masked, status
  ) VALUES (
    'PAX-ENCRYPTED-TEST', gen_random_uuid(), 'Test Peserta', NULL,
    'v1.fixture.ciphertext', repeat('b', 64), '+62********90', 'ACTIVE'
  );

  IF NOT EXISTS (
    SELECT 1 FROM booking_participants_phone_storage_test
    WHERE participant_reference = 'PAX-ENCRYPTED-TEST'
      AND phone IS NULL AND phone_ciphertext = 'v1.fixture.ciphertext'
      AND phone_lookup_hash = repeat('b', 64)
  ) THEN
    RAISE EXCEPTION 'Participant encrypted phone storage was not retained';
  END IF;
END;
$participant_phone_storage_behavior$;
ROLLBACK;
