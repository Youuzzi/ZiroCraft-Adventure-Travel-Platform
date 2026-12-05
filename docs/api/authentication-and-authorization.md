# Kontrak Autentikasi dan Otorisasi Admin API

> Status: implementasi fondasi awal. Endpoint di bawah tersedia sebagai baseline internal; jangan membuka Admin Dashboard ke pengguna produksi sebelum gerbang keamanan pada bagian akhir ditutup.

## 1. Model autentikasi

- Akun Admin berasal dari tabel `users`; login hanya diizinkan untuk status `ACTIVE`.
- Email dinormalisasi dengan trim + lowercase dan dicocokkan ke `users.normalized_email`.
- Password disimpan menggunakan scrypt dengan salt acak per hash, cost N=32768, r=8, p=1, dan derived key 64 byte.
- Login membuat session server-side. Token acak 32 byte hanya dikirim sebagai cookie; database menyimpan SHA-256 hash pada `sessions.token_hash`.
- Cookie development: `zc_admin_session`. Cookie production: `__Host-zc_admin_session` dengan `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, tanpa atribut Domain.
- Session lifetime dikonfigurasi melalui `SESSION_TTL_SECONDS` (default development 28800 detik; batas teknis 900–604800 detik).
- Logout mencabut session pada database dan menghapus cookie. Session expired/revoked atau akun non-ACTIVE ditolak pada setiap request terlindungi.

## 2. Endpoint yang tersedia

| Method | Path | Auth | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Public | Validasi email/password, buat session, set HttpOnly cookie; respons tidak memuat token |
| POST | `/api/v1/auth/logout` | Cookie opsional | Revoke session bila valid dan clear cookie; idempotent |
| GET | `/api/v1/auth/me` | Session | Mengembalikan profil user minimal dan permission codes efektif |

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
  "expiresAt": "2026-12-05T16:00:00.000Z"
}
```

## 3. MFA API (replacement branch; not yet on main)

| Method | Path | Auth context | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/enroll` | Full session + rate limit | Start TOTP enrollment; secret shown once |
| POST | `/api/v1/auth/mfa/enroll/verify` | Full session + rate limit | Verify enrollment; issue recovery codes once |
| POST | `/api/v1/auth/mfa/verify` | MFA_PENDING challenge + rate limit | Consume matched TOTP counter and promote current session |
| POST | `/api/v1/auth/mfa/recovery` | MFA_PENDING challenge + rate limit | Consume one recovery code and promote current session |
| POST | `/api/v1/auth/mfa/step-up` | Full session + rate limit | Consume matched counter and refresh current-session MFA freshness |
| POST | `/api/v1/auth/mfa/recovery/rotate` | Full current-user session + fresh TOTP step-up 300s + rate limit | Atomically revoke unused old codes and return new codes once |

MFA endpoints listed here are present only in the replacement implementation branch until its PR is merged. `MFA_PENDING` sessions are accepted only by the two challenge endpoints; ordinary Admin routes reject them.

## 4. Authorization

- `SessionAuthGuard` memverifikasi cookie terhadap session hash, expiry, revocation, dan status user.
- `RequirePermissions(...)` mendeklarasikan permission code pada controller/handler.
- `PermissionsGuard` mewajibkan seluruh permission yang diminta tersedia pada effective permission set user.
- Effective permissions dihitung dari `user_roles → role_permissions → permissions`; nama role tidak di-hardcode pada domain service.
- Permission guard harus dipasang bersama session guard pada setiap endpoint admin yang dilindungi.
- Tidak ada akses berdasarkan penyembunyian tombol/frontend; semua keputusan dilakukan backend.

## 5. Request security dan audit

- API menggunakan prefix `/api/v1`, Helmet, global DTO validation (`whitelist`, `forbidNonWhitelisted`, `transform`), dan request ID yang diterbitkan server pada header `X-Request-Id`.
- `CORS_ORIGINS` adalah allowlist origin eksplisit; wajib terisi pada production. Unsafe methods require exact allowlisted Origin or an allowlisted Referer fallback; missing/malformed/untrusted origin is rejected. Safe GET/HEAD/OPTIONS requests are not blocked by the mutation-origin policy.
- Login success/denial dan logout menulis `AuditEvent` dalam transaksi yang sama dengan perubahan session jika relevan.
- Audit writer membuang metadata dengan key sensitif dan membatasi panjang payload. Audit failure menggagalkan operasi sensitif (fail closed).
- Session token, password, recovery code, MFA secret, dan bukti identitas tidak dikembalikan ke response atau ditulis ke audit metadata.

## 6. Gerbang keamanan sebelum production

- Implementasikan TOTP enrollment/challenge dan MFA step-up; session password-only tidak boleh memperoleh akses setelah MFA aktif.
- Implementasikan recovery code single-use dan audit untuk enrollment/revocation/recovery.
- Tambahkan rate limiting login dan endpoint publik; limiter in-process saja tidak cukup untuk deployment multi-instance.
- Implementasikan initial Owner provisioning/invitation tanpa akun default atau password hardcoded.
- Tambahkan password reset/credential rotation, session revoke-all saat perubahan credential/status/MFA, dan brute-force monitoring.
- Terapkan CSRF protection yang sesuai untuk cookie-authenticated mutation endpoints serta verifikasi Origin/Referer secara konsisten.
- Uji permission negative cases, audit redaction/leak tests, runtime DB role, dan session lifecycle terhadap PostgreSQL.
- Enkripsi PII dan Restricted Evidence melalui key manager/KMS; jangan memakai key material dari repository.

## 7. Batas keputusan bisnis

Role mapping Owner/Admin/Content Editor/Finance, siapa yang memperoleh permission sensitif, dan prosedur pemulihan akun adalah konfigurasi/operasional NUN. Permission codes, session enforcement, audit integrity, dan MFA mechanisms merupakan tanggung jawab engineering ZiroCraft.


## 8. Spesifikasi implementasi security

Persyaratan implementasi detail untuk session, MFA TOTP/replay, recovery code, step-up, Origin/CSRF, durable rate limiting, encryption key rotation dan PostgreSQL security tests berada pada [Spesifikasi Implementasi Identity dan Security V1](../implementation/identity-security-implementation-specification.md). PR #17 belum merged; endpoint MFA yang tercantum sebagai rancangan tidak dianggap tersedia pada main sampai blocker security/CI ditutup.


## 9. Security implementation status

Replacement branch `fix/identity-mfa-security-foundation` adds matched-counter replay prevention, MFA_PENDING challenge expiry, recovery-code rotation, durable PostgreSQL rate limiting, strict Origin/Referer enforcement, and versioned AES-GCM key envelopes. These changes are not available on `main` until merged. PostgreSQL lifecycle/concurrency integration tests and operational key-rotation/restore exercises remain mandatory merge and production gates.
