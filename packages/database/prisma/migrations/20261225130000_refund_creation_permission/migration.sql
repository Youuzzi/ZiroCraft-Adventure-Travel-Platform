DO $refund_permissions$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'OWNER' AND is_system = true)
     OR NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMIN' AND is_system = true) THEN
    RAISE EXCEPTION 'System OWNER and ADMIN roles must exist before Refund permissions are registered';
  END IF;
END;
$refund_permissions$;

INSERT INTO permissions (code, description)
VALUES ('payment.refund.create', 'Membuat permintaan Refund peserta berdasarkan policy snapshot dan alokasi pembayaran bersih.')
ON CONFLICT (code) DO NOTHING;

-- No role-wide grant: Owner delegates this capability to individual Admin accounts.
DELETE FROM role_permissions
WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'payment.refund.create');
