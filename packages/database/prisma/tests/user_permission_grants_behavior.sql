BEGIN;
DO $per_user_permission_grants$
DECLARE
  owner_id UUID := gen_random_uuid();
  admin_a_id UUID := gen_random_uuid();
  admin_b_id UUID := gen_random_uuid();
  owner_role_id UUID;
  admin_role_id UUID;
  read_permission_id UUID;
  update_permission_id UUID;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code = 'OWNER' AND is_system = true;
  SELECT id INTO admin_role_id FROM roles WHERE code = 'ADMIN' AND is_system = true;
  SELECT id INTO read_permission_id FROM permissions WHERE code = 'catalog.product.read';
  SELECT id INTO update_permission_id FROM permissions WHERE code = 'catalog.product.update';
  IF owner_role_id IS NULL OR admin_role_id IS NULL OR read_permission_id IS NULL OR update_permission_id IS NULL THEN
    RAISE EXCEPTION 'Required roles or permissions are missing';
  END IF;
  INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
  VALUES
    (owner_id,'owner-permission-test@example.test','owner-permission-test@example.test','Owner test','!','ACTIVE'),
    (admin_a_id,'admin-a-permission-test@example.test','admin-a-permission-test@example.test','Admin A','!','ACTIVE'),
    (admin_b_id,'admin-b-permission-test@example.test','admin-b-permission-test@example.test','Admin B','!','ACTIVE');
  INSERT INTO user_roles (user_id,role_id) VALUES
    (owner_id,owner_role_id),(admin_a_id,admin_role_id),(admin_b_id,admin_role_id);
  IF EXISTS (SELECT 1 FROM role_permissions WHERE role_id = admin_role_id) THEN
    RAISE EXCEPTION 'ADMIN must not receive role-wide permissions';
  END IF;
  INSERT INTO user_permission_grants (user_id,permission_id,granted_by_user_id,reason)
  VALUES (admin_a_id,read_permission_id,owner_id,'Akses baca katalog untuk Admin A'),
         (admin_b_id,update_permission_id,owner_id,'Akses ubah katalog untuk Admin B');
  IF NOT EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_a_id AND permission_id = read_permission_id AND revoked_at IS NULL)
     OR EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_a_id AND permission_id = update_permission_id AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'Admin A received incorrect permission set';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_b_id AND permission_id = update_permission_id AND revoked_at IS NULL)
     OR EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_b_id AND permission_id = read_permission_id AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'Admin B received incorrect permission set';
  END IF;
  UPDATE user_permission_grants SET revoked_at = NOW(), revoked_by_user_id = owner_id
  WHERE user_id = admin_a_id AND permission_id = read_permission_id AND revoked_at IS NULL;
  IF EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_a_id AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'Revoked permission must no longer be active';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_a_id AND revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Revocation history must be retained';
  END IF;

  -- Losing the ADMIN role must remove effective permissions, and a later re-grant
  -- must not silently reactivate old per-user grants.
  DELETE FROM user_roles WHERE user_id = admin_b_id AND role_id = admin_role_id;
  IF EXISTS (
    SELECT 1 FROM user_permission_grants grant_row
    WHERE grant_row.user_id = admin_b_id AND grant_row.revoked_at IS NULL
      AND EXISTS (
        SELECT 1 FROM user_roles assignment
        INNER JOIN roles role ON role.id = assignment.role_id
        WHERE assignment.user_id = grant_row.user_id
          AND role.code = 'ADMIN' AND role.is_system = true
      )
  ) THEN
    RAISE EXCEPTION 'Admin permissions must not remain effective after ADMIN role removal';
  END IF;
  UPDATE user_permission_grants
  SET revoked_at = NOW(), revoked_by_user_id = owner_id
  WHERE user_id = admin_b_id AND revoked_at IS NULL;
  INSERT INTO user_roles (user_id, role_id) VALUES (admin_b_id, admin_role_id);
  IF EXISTS (SELECT 1 FROM user_permission_grants WHERE user_id = admin_b_id AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'Re-granting ADMIN must not reactivate previously revoked permissions';
  END IF;
END;
$per_user_permission_grants$;
ROLLBACK;
