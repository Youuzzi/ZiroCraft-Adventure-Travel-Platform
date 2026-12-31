-- M2B: secure, single-use invitation and self-service password-reset persistence.
-- The delivery worker needs explicit terminal cancellation for superseded one-time messages.
ALTER TABLE outbox_messages DROP CONSTRAINT outbox_messages_status_ck;
ALTER TABLE outbox_messages ADD CONSTRAINT outbox_messages_status_ck
  CHECK (status IN ('PENDING', 'PROCESSING', 'RETRY_WAIT', 'PROCESSED', 'DEAD_LETTER', 'CANCELLED'));
ALTER TABLE notification_delivery_attempts DROP CONSTRAINT notification_delivery_attempts_status_ck;
ALTER TABLE notification_delivery_attempts ADD CONSTRAINT notification_delivery_attempts_status_ck
  CHECK (status IN ('STARTED', 'SUCCEEDED', 'FAILED', 'CANCELLED'));
CREATE TABLE user_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email_normalized varchar(320) NOT NULL,
  token_hash varchar(128) NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  revoked_at timestamptz,
  created_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_invitations_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT user_invitations_creator_fk FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT user_invitations_token_hash_unique UNIQUE (token_hash),
  CONSTRAINT user_invitations_expiry_check CHECK (expires_at > created_at),
  CONSTRAINT user_invitations_terminal_state_check CHECK (NOT (consumed_at IS NOT NULL AND revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX user_invitations_one_outstanding_per_user
  ON user_invitations(user_id)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;
CREATE INDEX user_invitations_user_created_idx ON user_invitations(user_id, created_at);
CREATE INDEX user_invitations_expiry_idx ON user_invitations(expires_at);

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email_normalized varchar(320) NOT NULL,
  token_hash varchar(128) NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT password_reset_tokens_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT password_reset_tokens_token_hash_unique UNIQUE (token_hash),
  CONSTRAINT password_reset_tokens_expiry_check CHECK (expires_at > created_at),
  CONSTRAINT password_reset_tokens_terminal_state_check CHECK (NOT (consumed_at IS NOT NULL AND revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX password_reset_tokens_one_outstanding_per_user
  ON password_reset_tokens(user_id)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;
CREATE INDEX password_reset_tokens_user_created_idx ON password_reset_tokens(user_id, created_at);
CREATE INDEX password_reset_tokens_expiry_idx ON password_reset_tokens(expires_at);

CREATE OR REPLACE FUNCTION guard_identity_one_time_token() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  account users%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id OR NEW.user_id <> OLD.user_id OR NEW.email_normalized <> OLD.email_normalized
       OR NEW.token_hash <> OLD.token_hash OR NEW.expires_at <> OLD.expires_at
       OR NEW.created_at <> OLD.created_at THEN
      RAISE EXCEPTION 'Identity one-time token identity fields are immutable';
    END IF;
    IF OLD.consumed_at IS NOT NULL AND NEW.consumed_at IS DISTINCT FROM OLD.consumed_at THEN
      RAISE EXCEPTION 'Consumed identity token is immutable';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
      RAISE EXCEPTION 'Revoked identity token is immutable';
    END IF;
    IF NEW.consumed_at IS NOT NULL AND NEW.revoked_at IS NOT NULL THEN
      RAISE EXCEPTION 'Identity token cannot be consumed and revoked';
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO account FROM users WHERE id = NEW.user_id FOR UPDATE;
  IF NOT FOUND OR account.normalized_email <> NEW.email_normalized THEN
    RAISE EXCEPTION 'Identity token user/email binding is invalid';
  END IF;
  IF TG_TABLE_NAME = 'user_invitations' AND account.status <> 'INVITED' THEN
    RAISE EXCEPTION 'Invitation can only be issued for INVITED users';
  END IF;
  IF TG_TABLE_NAME = 'password_reset_tokens'
     AND (account.status <> 'ACTIVE' OR account.email_verified_at IS NULL) THEN
    RAISE EXCEPTION 'Password reset can only be issued for ACTIVE verified users';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER user_invitations_guard
  BEFORE INSERT OR UPDATE ON user_invitations
  FOR EACH ROW EXECUTE FUNCTION guard_identity_one_time_token();
CREATE TRIGGER password_reset_tokens_guard
  BEFORE INSERT OR UPDATE ON password_reset_tokens
  FOR EACH ROW EXECUTE FUNCTION guard_identity_one_time_token();
