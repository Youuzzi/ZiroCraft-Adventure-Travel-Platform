-- Finance overview is a per-user read capability; Admin access is granted by Owner through user_permission_grants.
INSERT INTO permissions (code, description)
VALUES ('finance.read', 'Membaca ringkasan metrik Finance V1 tanpa mengubah fakta sumber.')
ON CONFLICT (code) DO NOTHING;
