-- Provision staff invitation according to the D8 baseline role contract.
-- OWNER may invite staff; ADMIN does not receive staff lifecycle authority by default.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before identity invitation is provisioned';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES ('identity.user.invite', 'Mengundang, mengirim ulang, dan mencabut undangan staf sesuai batas delegasi.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT owner_role.id, permission.id
FROM roles owner_role
INNER JOIN permissions permission ON permission.code = 'identity.user.invite'
WHERE owner_role.code = 'OWNER' AND owner_role.is_system = true
ON CONFLICT (role_id, permission_id) DO NOTHING;
