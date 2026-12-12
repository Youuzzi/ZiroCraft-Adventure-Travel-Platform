-- M2B persistence invariants: token secrecy is enforced by schema shape and single-use state.
BEGIN;
DO $m2b$
DECLARE
  v_invited uuid := gen_random_uuid();
  v_active uuid := gen_random_uuid();
  v_user uuid := gen_random_uuid();
  v_invitation uuid := gen_random_uuid();
  v_reset uuid := gen_random_uuid();
  v_rejected boolean := false;
BEGIN
  INSERT INTO users (id, email, normalized_email, display_name, password_hash, status, email_verified_at)
  VALUES
    (v_invited, v_invited::text || '@m2b.invalid', v_invited::text || '@m2b.invalid', 'M2B Invited', '!', 'INVITED', NULL),
    (v_active, v_active::text || '@m2b.invalid', v_active::text || '@m2b.invalid', 'M2B Active', '!', 'ACTIVE', NOW());

  INSERT INTO user_invitations (id, user_id, email_normalized, token_hash, expires_at)
  VALUES (v_invitation, v_invited, v_invited::text || '@m2b.invalid',
          encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), NOW() + INTERVAL '1 day');

  v_rejected := false;
  BEGIN
    INSERT INTO user_invitations (user_id, email_normalized, token_hash, expires_at)
    VALUES (v_invited, v_invited::text || '@m2b.invalid',
            encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), NOW() + INTERVAL '1 day');
  EXCEPTION WHEN unique_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M2B accepted multiple outstanding invitations for one User'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO user_invitations (user_id, email_normalized, token_hash, expires_at)
    VALUES (v_active, v_active::text || '@m2b.invalid',
            encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), NOW() + INTERVAL '1 day');
  EXCEPTION WHEN raise_exception THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M2B accepted invitation for non-INVITED User'; END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO user_invitations (user_id, email_normalized, token_hash, expires_at)
    VALUES (v_invited, 'wrong@m2b.invalid',
            encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), NOW() + INTERVAL '1 day');
  EXCEPTION WHEN raise_exception THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M2B accepted invitation with mismatched normalized email'; END IF;

  INSERT INTO password_reset_tokens (id, user_id, email_normalized, token_hash, expires_at)
  VALUES (v_reset, v_active, v_active::text || '@m2b.invalid',
          encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), NOW() + INTERVAL '15 minutes');

  v_rejected := false;
  BEGIN
    INSERT INTO password_reset_tokens (user_id, email_normalized, token_hash, expires_at)
    VALUES (v_active, v_active::text || '@m2b.invalid',
            encode(digest(gen_random_uuid()::text, 'sha256'), 'hex'), NOW() + INTERVAL '15 minutes');
  EXCEPTION WHEN unique_violation THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M2B accepted multiple outstanding password reset tokens'; END IF;

  v_rejected := false;
  BEGIN
    UPDATE password_reset_tokens SET token_hash = repeat('a', 64) WHERE id = v_reset;
  EXCEPTION WHEN raise_exception THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M2B allowed token hash mutation'; END IF;

  UPDATE password_reset_tokens SET consumed_at = NOW() WHERE id = v_reset;
  v_rejected := false;
  BEGIN
    UPDATE password_reset_tokens SET consumed_at = NULL WHERE id = v_reset;
  EXCEPTION WHEN raise_exception THEN v_rejected := true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'M2B allowed consumed token to become reusable'; END IF;
END;
$m2b$;
ROLLBACK;
