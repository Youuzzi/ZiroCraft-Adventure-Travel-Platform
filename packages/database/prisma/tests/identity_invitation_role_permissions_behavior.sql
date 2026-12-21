BEGIN;
DO $identity_invitation_permissions$
DECLARE
  owner_role_id UUID;
  admin_role_id UUID;
  invite_permission_id UUID;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code = 'OWNER' AND is_system = true;
  SELECT id INTO admin_role_id FROM roles WHERE code = 'ADMIN' AND is_system = true;
  SELECT id INTO invite_permission_id FROM permissions WHERE code = 'identity.user.invite';

  IF owner_role_id IS NULL OR admin_role_id IS NULL OR invite_permission_id IS NULL THEN
    RAISE EXCEPTION 'Identity invitation permission or system role is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_id = owner_role_id AND permission_id = invite_permission_id
  ) THEN
    RAISE EXCEPTION 'OWNER must receive identity.user.invite';
  END IF;

  IF EXISTS (
    SELECT 1 FROM role_permissions
    WHERE role_id = admin_role_id AND permission_id = invite_permission_id
  ) THEN
    RAISE EXCEPTION 'ADMIN must not receive identity.user.invite by default';
  END IF;
END;
$identity_invitation_permissions$;
ROLLBACK;
