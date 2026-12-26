DO $$
DECLARE
  read_permission_id UUID;
  manage_permission_id UUID;
BEGIN
  SELECT id INTO read_permission_id FROM permissions WHERE code = 'finance.expense_category.read';
  SELECT id INTO manage_permission_id FROM permissions WHERE code = 'finance.expense_category.manage';
  IF read_permission_id IS NULL OR manage_permission_id IS NULL THEN
    RAISE EXCEPTION 'Expense category permissions are missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM role_permissions
    WHERE permission_id IN (read_permission_id, manage_permission_id)
  ) THEN
    RAISE EXCEPTION 'Expense category permissions must be per-user only; role-wide grants are prohibited';
  END IF;
END;
$$;
