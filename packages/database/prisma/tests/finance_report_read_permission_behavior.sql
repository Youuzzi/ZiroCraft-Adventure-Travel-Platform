DO $$
DECLARE
  report_permission_id UUID;
BEGIN
  SELECT id INTO report_permission_id FROM permissions WHERE code = 'finance.report.read';
  IF report_permission_id IS NULL THEN
    RAISE EXCEPTION 'finance.report.read permission is missing';
  END IF;
  IF EXISTS (SELECT 1 FROM role_permissions WHERE permission_id = report_permission_id) THEN
    RAISE EXCEPTION 'finance.report.read must be per-user only; role-wide grants are prohibited';
  END IF;
END;
$$;
