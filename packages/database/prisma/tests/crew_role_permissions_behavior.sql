BEGIN;
DO $crew_role_permissions$
DECLARE owner_role_id UUID; admin_role_id UUID; v_permission_id UUID; permission_code TEXT;
BEGIN
  SELECT id INTO owner_role_id FROM roles WHERE code='OWNER' AND is_system=true;
  SELECT id INTO admin_role_id FROM roles WHERE code='ADMIN' AND is_system=true;
  IF owner_role_id IS NULL OR admin_role_id IS NULL THEN RAISE EXCEPTION 'System roles missing'; END IF;
  FOREACH permission_code IN ARRAY ARRAY['crew.read','crew.manage','operations.crew.roster.read','operations.crew.roster.manage'] LOOP
    SELECT id INTO v_permission_id FROM permissions WHERE code=permission_code;
    IF v_permission_id IS NULL OR NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id=owner_role_id AND rp.permission_id=v_permission_id) THEN
      RAISE EXCEPTION 'OWNER is missing Crew permission: %',permission_code;
    END IF;
  END LOOP;
  SELECT id INTO v_permission_id FROM permissions WHERE code='crew.pii.read';
  IF v_permission_id IS NULL OR NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id=owner_role_id AND rp.permission_id=v_permission_id) THEN
    RAISE EXCEPTION 'OWNER must receive crew.pii.read';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions WHERE role_id=admin_role_id) THEN
    RAISE EXCEPTION 'ADMIN must receive Crew permissions only through per-user grants';
  END IF;
END;
$crew_role_permissions$;
ROLLBACK;