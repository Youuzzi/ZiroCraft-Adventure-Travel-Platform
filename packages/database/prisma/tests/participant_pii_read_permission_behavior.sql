BEGIN;
DO $participant_pii_read_permission$
DECLARE
  permission_id UUID;
  admin_role_id UUID;
  owner_id UUID := gen_random_uuid();
  admin_id UUID := gen_random_uuid();
BEGIN
  SELECT id INTO permission_id FROM permissions WHERE code = 'participant.pii.read';
  SELECT id INTO admin_role_id FROM roles WHERE code = 'ADMIN' AND is_system = true;
  IF permission_id IS NULL OR admin_role_id IS NULL THEN
    RAISE EXCEPTION 'Participant PII read permission or ADMIN role is missing';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions WHERE permission_id = permission_id) THEN
    RAISE EXCEPTION 'Participant PII read must never be granted role-wide';
  END IF;

  INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
  VALUES
    (owner_id,'owner-participant-pii-test@example.test','owner-participant-pii-test@example.test','Owner PII test','!','ACTIVE'),
    (admin_id,'admin-participant-pii-test@example.test','admin-participant-pii-test@example.test','Admin PII test','!','ACTIVE');
  INSERT INTO user_roles (user_id,role_id) VALUES
    (owner_id,(SELECT id FROM roles WHERE code = 'OWNER' AND is_system = true)),
    (admin_id,admin_role_id);

  IF EXISTS (
    SELECT 1 FROM user_permission_grants
    WHERE user_id = admin_id AND permission_id = permission_id AND revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'ADMIN must not receive participant PII permission implicitly';
  END IF;

  INSERT INTO user_permission_grants (user_id,permission_id,granted_by_user_id,reason)
  VALUES (admin_id,permission_id,owner_id,'Akses pengingat pelunasan H-7 sampai H-3');

  IF NOT EXISTS (
    SELECT 1 FROM user_permission_grants
    WHERE user_id = admin_id AND permission_id = permission_id AND revoked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Explicit per-user participant PII grant was not persisted';
  END IF;
END;
$participant_pii_read_permission$;
ROLLBACK;
