-- Expand-only phase: add application-encrypted storage while preserving legacy plaintext.
-- Backfill and consumer cutover must complete before any contract migration can reject plaintext.
ALTER TABLE bookers
  ADD COLUMN full_name_ciphertext TEXT,
  ADD COLUMN email_ciphertext TEXT,
  ADD COLUMN phone_ciphertext TEXT;

ALTER TABLE booking_participants
  ADD COLUMN full_name_ciphertext TEXT,
  ADD COLUMN date_of_birth_ciphertext TEXT,
  ADD COLUMN gender_code_ciphertext TEXT,
  ADD COLUMN emergency_contact_name_ciphertext TEXT,
  ADD COLUMN emergency_contact_phone_ciphertext TEXT,
  ADD COLUMN emergency_contact_relationship_ciphertext TEXT,
  ADD COLUMN special_notes_ciphertext TEXT;

COMMENT ON COLUMN bookers.full_name_ciphertext IS
  'AES-256-GCM application ciphertext; purpose BOOKER_NAME; nullable during expand/backfill.';
COMMENT ON COLUMN bookers.email_ciphertext IS
  'AES-256-GCM application ciphertext; purpose BOOKER_EMAIL; nullable during expand/backfill.';
COMMENT ON COLUMN bookers.phone_ciphertext IS
  'AES-256-GCM application ciphertext; purpose BOOKER_PHONE; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.full_name_ciphertext IS
  'AES-256-GCM application ciphertext; purpose PARTICIPANT_NAME; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.date_of_birth_ciphertext IS
  'AES-256-GCM application ciphertext; purpose PARTICIPANT_DATE_OF_BIRTH; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.gender_code_ciphertext IS
  'AES-256-GCM application ciphertext; purpose PARTICIPANT_GENDER; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.emergency_contact_name_ciphertext IS
  'AES-256-GCM application ciphertext; purpose EMERGENCY_CONTACT_NAME; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.emergency_contact_phone_ciphertext IS
  'AES-256-GCM application ciphertext; purpose EMERGENCY_CONTACT_PHONE; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.emergency_contact_relationship_ciphertext IS
  'AES-256-GCM application ciphertext; purpose EMERGENCY_CONTACT_RELATIONSHIP; nullable during expand/backfill.';
COMMENT ON COLUMN booking_participants.special_notes_ciphertext IS
  'AES-256-GCM application ciphertext; purpose PARTICIPANT_SPECIAL_NOTES; nullable during expand/backfill.';
