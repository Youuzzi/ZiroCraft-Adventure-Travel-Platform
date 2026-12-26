-- Finance report read is a distinct per-user capability; never grant it to the ADMIN role globally.
INSERT INTO permissions (code, description)
VALUES ('finance.report.read', 'Membaca proyeksi laporan Finance dengan metrik, currency, dan basis tanggal yang diizinkan.')
ON CONFLICT (code) DO NOTHING;
