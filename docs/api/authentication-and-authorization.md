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

## 3. MFA API (runtime tersedia di main)

| Method | Path | Auth context | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/enroll` | Full session + rate limit | Start TOTP enrollment; secret shown once |
| POST | `/api/v1/auth/mfa/enroll/verify` | Full session + rate limit | Verify enrollment; issue recovery codes once |
| POST | `/api/v1/auth/mfa/verify` | MFA_PENDING challenge + rate limit | Consume matched TOTP counter and promote current session |
| POST | `/api/v1/auth/mfa/recovery` | MFA_PENDING challenge + rate limit | Consume one recovery code and promote current session |
| POST | `/api/v1/auth/mfa/step-up` | Full session + rate limit | Consume matched counter and refresh current-session MFA freshness |
| POST | `/api/v1/auth/mfa/recovery/rotate` | Full current-user session + fresh TOTP step-up 300s + rate limit | Atomically revoke unused old codes and return new codes once |

MFA endpoints di atas tersedia pada main sejak PR #29. `MFA_PENDING` sessions diterima hanya oleh dua challenge endpoints; ordinary Admin routes menolaknya.

## 4. Authorization

- `SessionAuthGuard` memverifikasi cookie terhadap session hash, expiry, revocation, dan status user.
- `RequirePermissions(...)` mendeklarasikan permission code pada controller/handler.
- `PermissionsGuard` mewajibkan seluruh permission yang diminta tersedia pada effective permission set user.
- Effective permissions dihitung dari `user_roles → role_permissions → permissions`; nama role tidak di-hardcode pada domain service.
- Permission guard harus dipasang bersama session guard pada setiap endpoint admin yang dilindungi.
- Role grant/revoke hanya mengubah current assignment `user_roles`; role catalog dan `role_permissions` deployment-managed. Grant wajib melewati delegation ceiling, self-target denial, fresh step-up, reason, idempotency, dan AuditEvent.
- Revoke harus menghilangkan effective permission pada request berikutnya; permission cache wajib memiliki invalidation/version check. Admin role API tetap target contract sampai endpoint dan test tersedia pada `main`.
- Tidak ada akses berdasarkan penyembunyian tombol/frontend; semua keputusan dilakukan backend.

## 5. Request security dan audit

- API menggunakan prefix `/api/v1`, Helmet, global DTO validation (`whitelist`, `forbidNonWhitelisted`, `transform`), dan request ID yang diterbitkan server pada header `X-Request-Id`.
- `CORS_ORIGINS` adalah allowlist origin eksplisit; wajib terisi pada production. Browser cookie/capability unsafe methods require exact allowlisted Origin or an allowlisted Referer fallback; missing/malformed/untrusted origin is rejected, bersama synchronizer CSRF token. Safe GET/HEAD/OPTIONS requests are not blocked by the browser mutation-origin policy. Machine-to-machine provider callbacks are classified separately and use provider authentication; the current global middleware must be narrowed to explicit browser routes before callback activation.
- Login success/denial dan logout menulis `AuditEvent` dalam transaksi yang sama dengan perubahan session jika relevan.
- Audit writer membuang metadata dengan key sensitif dan membatasi panjang payload. Audit failure menggagalkan operasi sensitif (fail closed).
- Session token, password, recovery code, MFA secret, dan bukti identitas tidak dikembalikan ke response atau ditulis ke audit metadata.

## 6. Gerbang keamanan sebelum production

- TOTP enrollment/verification, MFA_PENDING challenge, recovery-code single-use/rotation, step-up, matched-counter replay prevention, dan durable PostgreSQL rate limiting sudah tersedia pada main melalui PR #29; jangan membuat ulang endpoint/fondasi tersebut.
- Strict Origin/Referer mutation enforcement juga sudah tersedia. CSRF/anti-CSRF protection untuk cookie-authenticated mutation tetap harus diverifikasi dan ditutup sebelum production: synchronizer token terikat session/capability wajib bersama Origin/Referer exact allowlist; SameSite dan Fetch Metadata hanya defense-in-depth. Trusted proxy, workload identity, provider callback, dan installation/resource boundary memiliki acceptance tests tersendiri. Origin validation saja bukan seluruh CSRF defense.
- Gerbang production yang tersisa: implementasi invitation/bootstrap Owner dan password setup, self-service password reset/change + token persistence/delivery, break-glass last privileged operator recovery runbook/tooling, session revoke-all + lifecycle status transition (termasuk MFA_PENDING dan cache invalidation), Admin-assisted MFA recovery policy gate, konfigurasi trusted-proxy `TRUST_PROXY`/rate-limit deployment dan uji spoofed forwarded headers, workload identity per worker/per instalasi, provider callback installation binding, latihan rotasi/pemulihan key, runtime DB grants, cakupan otorisasi/audit untuk pembacaan sensitif, enkripsi PII/Restricted Evidence dan otorisasi storage, pengujian permission negatif/kebocoran, serta browser E2E. Kontrak password recovery/bootstrap/lifecycle target dirinci pada `identity-security-implementation-specification.md`; migration/runtime belum tersedia.
- Audit redaction baseline tersedia, tetapi allowlist per event, request context, leak tests, dan runtime DB grants harus dibuktikan sebelum production.
- Enkripsi PII dan Restricted Evidence harus menggunakan key manager/KMS; jangan memakai key material dari repository. Tidak ada plaintext fallback.

## 7. Batas keputusan bisnis

ZiroCraft menetapkan katalog role, role-to-permission mapping, permission code, session enforcement, audit integrity, dan mekanisme MFA. NUN menetapkan staf nyata yang menerima akses sesuai tanggung jawabnya serta menjalankan prosedur operasional pemulihan akun.


## 8. Spesifikasi implementasi keamanan

Persyaratan implementasi terperinci untuk session, MFA TOTP/replay, recovery code, step-up, Origin/CSRF, durable rate limiting, rotasi encryption key, dan pengujian keamanan PostgreSQL berada pada [Spesifikasi Implementasi Identity dan Security V1](../implementation/identity-security-implementation-specification.md). PR #17 ditutup sebagai superseded; PR #29 sudah merged ke main dan CI #181/#182 lulus.


## 9. Status implementasi keamanan

Main (PR #29, commit `61cb3d6`) sudah mencakup pencegahan replay berdasarkan matched counter, expiry challenge MFA_PENDING, rotasi recovery code, durable rate limiting PostgreSQL, penegakan Origin/Referer yang ketat, dan key envelope AES-GCM berversi. Pengujian lifecycle/konkurensi PostgreSQL telah lulus; latihan operasional rotasi/pemulihan key dan browser E2E penuh masih menjadi gerbang production.
