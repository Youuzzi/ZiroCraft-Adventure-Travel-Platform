-- Category permissions are independently granted per Admin account by Owner.
-- OWNER receives access through the existing system-authority guard; ADMIN receives no role-wide grant.
INSERT INTO permissions (code, description)
VALUES
  ('finance.expense_category.read', 'Membaca kategori pengeluaran Finance.'),
  ('finance.expense_category.manage', 'Membuat, mengubah nama, dan mengaktifkan atau menonaktifkan kategori pengeluaran Finance.')
ON CONFLICT (code) DO NOTHING;
