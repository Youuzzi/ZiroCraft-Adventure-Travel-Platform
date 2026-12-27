-- Admin Finance V1 is limited to overview and report/export reads.
-- Preserve grant history while revoking previously delegated Finance source/write access.
UPDATE user_permission_grants grant_row
SET revoked_at = COALESCE(grant_row.revoked_at, NOW()),
    revoked_by_user_id = NULL
FROM permissions permission
WHERE permission.id = grant_row.permission_id
  AND grant_row.revoked_at IS NULL
  AND permission.code LIKE 'finance.%'
  AND permission.code NOT IN ('finance.read', 'finance.report.read')
  AND EXISTS (
    SELECT 1
    FROM user_roles assignment
    INNER JOIN roles role ON role.id = assignment.role_id
    WHERE assignment.user_id = grant_row.user_id
      AND role.code = 'ADMIN'
      AND role.is_system = true
  );
