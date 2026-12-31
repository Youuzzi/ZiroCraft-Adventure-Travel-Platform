DO $admin_finance_delegation$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM user_permission_grants grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    INNER JOIN user_roles assignment ON assignment.user_id = grant_row.user_id
    INNER JOIN roles role ON role.id = assignment.role_id
    WHERE grant_row.revoked_at IS NULL
      AND role.code = 'ADMIN'
      AND role.is_system = true
      AND permission.code LIKE 'finance.%'
      AND permission.code NOT IN (
        'finance.read', 'finance.report.read',
        'finance.report.export', 'finance.report.download'
      )
  ) THEN
    RAISE EXCEPTION 'ADMIN must not retain Finance source-record or write permissions';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM user_permission_grants grant_row
    INNER JOIN permissions permission ON permission.id = grant_row.permission_id
    INNER JOIN user_roles assignment ON assignment.user_id = grant_row.user_id
    INNER JOIN roles role ON role.id = assignment.role_id
    WHERE grant_row.revoked_at IS NULL
      AND role.code = 'ADMIN'
      AND role.is_system = true
      AND permission.code = 'notification.integration.manage'
  ) THEN
    RAISE EXCEPTION 'ADMIN must not retain the Owner-only WhatsApp integration permission';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM role_permissions role_permission
    INNER JOIN roles role ON role.id = role_permission.role_id
    INNER JOIN permissions permission ON permission.id = role_permission.permission_id
    WHERE role.code = 'ADMIN'
      AND role.is_system = true
      AND permission.code = 'notification.integration.manage'
  ) THEN
    RAISE EXCEPTION 'ADMIN role must not receive the Owner-only WhatsApp integration permission';
  END IF;
END;
$admin_finance_delegation$;
