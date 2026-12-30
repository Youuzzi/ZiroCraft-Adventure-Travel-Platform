-- Payment read permissions are granted per user through identity_permission_grants.
-- Do not add role_permissions rows: Admin users must receive an explicit grant.
INSERT INTO permissions (code, description)
VALUES
  ('payment.obligation.read', 'Membaca ringkasan PaymentObligation dan saldo yang dapat ditagih.'),
  ('payment.transaction.read', 'Membaca PaymentTransaction yang diakui dan alokasi peserta terkait.'),
  ('payment.allocation.read', 'Membaca atribusi pembayaran per peserta dalam scope Booking.')
ON CONFLICT (code) DO NOTHING;
