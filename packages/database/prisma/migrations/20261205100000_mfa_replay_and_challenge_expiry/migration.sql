-- Persist TOTP replay state and bound password-verified MFA challenges.
-- Existing sessions remain valid; only new MFA_PENDING sessions receive a challenge expiry.
ALTER TABLE "mfa_credentials"
  ADD COLUMN "last_accepted_counter" BIGINT;

ALTER TABLE "sessions"
  ADD COLUMN "challenge_expires_at" TIMESTAMPTZ(6);

CREATE INDEX "sessions_pending_challenge_expiry_idx"
  ON "sessions" ("challenge_expires_at")
  WHERE "revoked_at" IS NULL AND "challenge_expires_at" IS NOT NULL;
