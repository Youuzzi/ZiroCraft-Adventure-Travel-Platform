# Kontrak Autentikasi dan Otorisasi Admin API

> Status: implementasi fondasi awal. Endpoint di bawah tersedia sebagai baseline internal; jangan membuka Admin Dashboard ke pengguna produksi sebelum gerbang keamanan pada bagian akhir ditutup.

## 1. Model autentikasi

- Akun Admin berasal dari tabel `users`; login hanya diizinkan untuk status `ACTIVE`.
- Email dinormalisasi dengan trim + lowercase dan dicocokkan ke `users.normalized_email`.
- Password disimpan menggunakan scrypt dengan salt acak per hash, cost N=32768, r=8, p=1, dan derived key 64 byte.
- Login membuat session server-side. Token acak 32 byte hanya dikirim sebagai cookie; database menyimpan SHA-256 hash pada `sessions.token_hash`.
- Jika akun memiliki MFA TOTP aktif, login password hanya membuat session `MFA_PENDING`; endpoint admin terlindungi tetap menolak session sampai TOTP atau recovery code diverifikasi.
- Cookie development: `zc_admin_session`. Cookie production: `__Host-zc_admin_session` dengan `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, tanpa atribut Domain.
- Session lifetime dikonfigurasi melalui `SESSION_TTL_SECONDS` (default development 28800 detik; batas teknis 900–604800 detik).
- Session `MFA_PENDING` memiliki `challenge_expires_at` tersendiri; `MFA_CHALLENGE_TTL_SECONDS` default 300 detik (batas teknis 60–900 detik). Kedua endpoint challenge (TOTP dan recovery) memeriksa expiry ini di database. Expiry challenge tidak memperpanjang session dan session biasa tidak memperoleh challenge expiry.
- Logout mencabut session pada database dan menghapus cookie. Session expired/revoked atau akun non-ACTIVE ditolak pada setiap request terlindungi.

## 2. Endpoint yang tersedia

| Method | Path | Auth | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Public | Validasi email/password, buat session, set HttpOnly cookie; respons tidak memuat token |
| POST | `/api/v1/auth/logout` | Cookie opsional | Revoke session bila valid dan clear cookie; idempotent |
| GET | `/api/v1/auth/me` | Session | Mengembalikan profil user minimal dan permission codes efektif |
| POST | `/api/v1/auth/mfa/enroll` | Session | Membuat TOTP enrollment pending dan mengembalikan secret/otpauth URI sekali |
| POST | `/api/v1/auth/mfa/enroll/verify` | Session | Mengaktifkan TOTP, revoke sesi lain, dan mengembalikan 10 recovery codes sekali |
| POST | `/api/v1/auth/mfa/verify` | MFA_PENDING cookie | Menyelesaikan login dengan TOTP |
| POST | `/api/v1/auth/mfa/recovery` | MFA_PENDING cookie | Menyelesaikan login dengan satu recovery code; code langsung dikonsumsi |
| POST | `/api/v1/auth/mfa/step-up` | Session | Memperbarui timestamp verifikasi TOTP untuk aksi sensitif |

Login request:

```json
{
  "email": "admin@example.com",
  "password": "replace-with-secret"
}
```

Login response (token hanya berada di Set-Cookie):

```json
{
  "user": {
    "id": "uuid",
    "email": "admin@example.com",
    "displayName": "Admin"
  },
  "expiresAt": "2026-12-05T16:00:00.000Z",
  "mfaRequired": false
}
```

## 3. Authorization

- `SessionAuthGuard` memverifikasi cookie terhadap session hash, expiry, revocation, dan status user.
- `RequirePermissions(...)` mendeklarasikan permission code pada controller/handler.
- `PermissionsGuard` mewajibkan seluruh permission yang diminta tersedia pada effective permission set user.
- Effective permissions dihitung dari `user_roles → role_permissions → permissions`; nama role tidak di-hardcode pada domain service.
- Permission guard harus dipasang bersama session guard pada setiap endpoint admin yang dilindungi.
- Tidak ada akses berdasarkan penyembunyian tombol/frontend; semua keputusan dilakukan backend.

## 4. Request security dan audit

- API menggunakan prefix `/api/v1`, Helmet, global DTO validation (`whitelist`, `forbidNonWhitelisted`, `transform`), dan request ID yang diterbitkan server pada header `X-Request-Id`.
- `CORS_ORIGINS` adalah allowlist origin eksplisit; wajib terisi pada production. Origin yang tidak dikenal ditolak.
- Login success/denial dan logout menulis `AuditEvent` dalam transaksi yang sama dengan perubahan session jika relevan.
- Audit writer membuang metadata dengan key sensitif dan membatasi panjang payload. Audit failure menggagalkan operasi sensitif (fail closed).
- Session token, password, recovery code, MFA secret, dan bukti identitas tidak dikembalikan ke response atau ditulis ke audit metadata.

## 5. Gerbang keamanan sebelum production

- Tambahkan integration tests untuk enrollment, TOTP challenge expiry, TOTP replay prevention, recovery code single-use, session revocation, dan step-up freshness.
- Implementasikan MFA revoke/replace dan account recovery yang aman; saat ini belum ada endpoint untuk menonaktifkan atau mengganti credential aktif.
- Tambahkan rate limiting login/MFA challenge dan endpoint publik; limiter in-process saja tidak cukup untuk deployment multi-instance.
- Implementasikan initial Owner provisioning/invitation tanpa akun default atau password hardcoded.
- Tambahkan password reset/credential rotation, session revoke-all saat perubahan credential/status/MFA, dan brute-force monitoring.
- Terapkan CSRF protection yang sesuai untuk cookie-authenticated mutation endpoints serta verifikasi Origin/Referer secara konsisten.
- Uji permission negative cases, audit redaction/leak tests, runtime DB role, dan session lifecycle terhadap PostgreSQL.
- Integrasikan key rotation/KMS untuk MFA, lalu enkripsi PII dan Restricted Evidence melalui key manager/KMS; jangan memakai key material dari repository.

## 6. Batas keputusan bisnis

Role mapping Owner/Admin/Content Editor/Finance, siapa yang memperoleh permission sensitif, dan prosedur pemulihan akun adalah konfigurasi/operasional NUN. Permission codes, session enforcement, audit integrity, dan MFA mechanisms merupakan tanggung jawab engineering ZiroCraft.
