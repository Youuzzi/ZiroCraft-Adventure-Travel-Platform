-- Participant reschedule is a dedicated Owner-delegated capability.
DO $required_roles$
BEGIN
  IF EXISTS (SELECT 1 FROM roles WHERE code IN ('OWNER', 'ADMIN') AND is_system = false) THEN
    RAISE EXCEPTION 'OWNER and ADMIN role codes are reserved for ZiroCraft system roles';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Booking reschedule permission is registered';
  END IF;
END;
$required_roles$;

INSERT INTO permissions (code, description)
VALUES (
  'booking.reschedule.manage',
  'Mencatat, menyetujui pengecualian WhatsApp, dan mengeksekusi reschedule peserta dalam satu Booking dengan validasi eligibility, pembayaran, dan kapasitas.'
)
ON CONFLICT (code) DO NOTHING;

-- No role-wide grant: Owner delegates this capability per Admin account.
DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'booking.reschedule.manage');
