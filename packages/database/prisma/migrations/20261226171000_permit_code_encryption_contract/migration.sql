DO $permit_code_backfill_guard$
BEGIN
  IF EXISTS (SELECT 1 FROM booking_participants WHERE hiking_booking_code IS NOT NULL) THEN
    RAISE EXCEPTION 'PARTICIPANT_PERMIT_CODE_BACKFILL_REQUIRED: encrypt legacy permit codes before removing plaintext storage';
  END IF;
  IF EXISTS (SELECT 1 FROM booking_participants WHERE hiking_booking_code_ciphertext IS NOT NULL AND (length(hiking_booking_code_ciphertext) > 600 OR hiking_booking_code_ciphertext !~ '^v[12]\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$')) THEN
    RAISE EXCEPTION 'PARTICIPANT_PERMIT_CODE_CIPHERTEXT_INVALID';
  END IF;
END;
$permit_code_backfill_guard$;
ALTER TABLE booking_participants DROP COLUMN hiking_booking_code;
ALTER TABLE booking_participants ADD CONSTRAINT booking_participants_hiking_booking_code_ciphertext_ck
  CHECK (hiking_booking_code_ciphertext IS NULL OR (length(hiking_booking_code_ciphertext) <= 600 AND hiking_booking_code_ciphertext ~ '^v[12]\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$'));
