-- Session step-up freshness and TOTP replay prevention.
ALTER TABLE sessions
  ADD COLUMN mfa_verified_at timestamptz;

ALTER TABLE mfa_credentials
  ADD COLUMN last_used_step bigint,
  ADD CONSTRAINT mfa_credentials_last_used_step_ck
    CHECK (last_used_step IS NULL OR last_used_step >= 0);
