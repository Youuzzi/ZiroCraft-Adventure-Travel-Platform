-- Booking read access is a dedicated per-user capability.
-- OWNER bypasses permission checks; ADMIN receives booking.read only through
-- an explicit user_permission_grants row managed by the Owner.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Booking permissions are registered';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES ('booking.read', 'Membaca Booking yang telah dikonfirmasi melalui pembayaran terverifikasi, termasuk ringkasan Booker dan pembayaran.')
ON CONFLICT (code) DO NOTHING;

-- Do not create role-wide access. The permission catalog entry is granted
-- individually through user_permission_grants; OWNER authorization is a bypass.
DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'booking.read');
