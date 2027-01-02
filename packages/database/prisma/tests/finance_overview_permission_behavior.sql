DO $$
DECLARE
  v_permission_id UUID;
BEGIN
  SELECT id INTO v_permission_id FROM permissions WHERE code = 'finance.read';
  IF v_permission_id IS NULL THEN
    RAISE EXCEPTION 'finance.read permission is missing';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM role_permissions rp
    WHERE rp.permission_id = v_permission_id
  ) THEN
    RAISE EXCEPTION 'finance.read must be per-user only; role-wide grants are prohibited';
  END IF;
END;
$$;
