BEGIN;
DO $scheduling_departure_role_permissions$
DECLARE
  owner_role_id UUID;
  admin_role_id UUID;
  v_permission_id UUID;
  permission_code TEXT;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code = 'OWNER' AND is_system = true;
  SELECT id INTO admin_role_id FROM roles WHERE code = 'ADMIN' AND is_system = true;
  IF owner_role_id IS NULL OR admin_role_id IS NULL THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles are required';
  END IF;

  FOREACH permission_code IN ARRAY ARRAY[
    'scheduling.departure.read',
    'scheduling.departure.create',
    'scheduling.departure.update',
    'scheduling.departure.meeting_point.manage',
    'scheduling.departure.cancel'
  ] LOOP
    SELECT id INTO v_permission_id FROM permissions WHERE code = permission_code;
    IF v_permission_id IS NULL THEN
      RAISE EXCEPTION 'Missing Scheduling permission: %', permission_code;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM role_permissions WHERE role_id = owner_role_id AND permission_id = v_permission_id
    ) THEN
      RAISE EXCEPTION 'OWNER is missing Scheduling permission: %', permission_code;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM role_permissions WHERE role_id = admin_role_id AND permission_id = v_permission_id
    ) THEN
      RAISE EXCEPTION 'ADMIN is missing routine Scheduling permission: %', permission_code;
    END IF;
  END LOOP;
END;
$scheduling_departure_role_permissions$;
ROLLBACK;
