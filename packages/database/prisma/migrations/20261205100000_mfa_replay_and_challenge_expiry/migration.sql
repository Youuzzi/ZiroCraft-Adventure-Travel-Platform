-- Persist TOTP replay state and bound password-verified MFA challenges.
-- Existing sessions remain valid; only new MFA_PENDING sessions receive a challenge expiry.
ALTER TABLE "mfa_credentials"
  ADD COLUMN "last_accepted_counter" BIGINT;

ALTER TABLE "sessions"
  ADD COLUMN "challenge_expires_at" TIMESTAMPTZ(6);

