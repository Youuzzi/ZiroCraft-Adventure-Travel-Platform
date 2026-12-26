-- Admin may reconcile provider status only when explicitly granted per user.
-- OWNER retains the system bypass; no role-wide ADMIN grant is created.
INSERT INTO permissions (code, description)
VALUES (
  'payment.attempt.reconcile',
  'Menjalankan rekonsiliasi status PaymentAttempt ke Midtrans Get Status dengan reason, idempotency, dan audit.'
)
ON CONFLICT (code) DO NOTHING;

DELETE FROM role_permissions
WHERE permission_id = (SELECT id FROM permissions WHERE code = 'payment.attempt.reconcile');
