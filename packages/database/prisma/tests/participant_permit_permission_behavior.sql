DO $$
DECLARE
  v_read_permission_id UUID;
  v_manage_permission_id UUID;
BEGIN
  SELECT id INTO v_read_permission_id
  FROM permissions WHERE code = 'participant.permit.read';
  SELECT id INTO v_manage_permission_id
  FROM permissions WHERE code = 'participant.permit.manage';

  IF v_read_permission_id IS NULL OR v_manage_permission_id IS NULL THEN
    RAISE EXCEPTION 'Participant permit permissions are missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM role_permissions
    WHERE permission_id IN (v_read_permission_id, v_manage_permission_id)
  ) THEN
    RAISE EXCEPTION 'Participant permit permissions must never be granted role-wide';
  END IF;
END;
$$;
