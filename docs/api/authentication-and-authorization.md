# Kontrak Autentikasi dan Otorisasi Admin API

> Appendix D5 ini menetapkan kontrak endpoint autentikasi dan otorisasi Admin API. Kebijakan Identity/Security, route-wide enforcement, key custody, threat model, dan acceptance dimiliki D8/D10. Kontrak endpoint tidak menjadi bukti kesiapan deployment atau production.

## 1. Model autentikasi

- Akun Admin berasal dari tabel `users`; login hanya diizinkan untuk status `ACTIVE`.
- Email dinormalisasi dengan trim + lowercase dan dicocokkan ke `users.normalized_email`.
- Password disimpan menggunakan scrypt dengan salt acak per hash, cost N=32768, r=8, p=1, dan derived key 64 byte.
- Login membuat session server-side. Token acak 32 byte hanya dikirim sebagai cookie; database menyimpan SHA-256 hash pada `sessions.token_hash`.
- Cookie development: `zc_admin_session`. Cookie production: `__Host-zc_admin_session` dengan `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, tanpa atribut Domain.
- Session lifetime dikonfigurasi melalui `SESSION_TTL_SECONDS` (default development 28800 detik; batas teknis 900–604800 detik).
- Logout mencabut session pada database dan menghapus cookie. Session expired/revoked atau akun non-ACTIVE ditolak pada setiap request terlindungi.

## 2. Endpoint autentikasi

| Method | Path | Auth | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Public | Validasi email/password, buat session full atau `MFA_PENDING`, set HttpOnly cookie, dan mengembalikan `csrfToken` terikat pada cookie; token session tidak dimuat dalam JSON |
| POST | `/api/v1/auth/logout` | Cookie opsional | Revoke session bila valid dan clear cookie; idempotent |
| GET | `/api/v1/auth/me` | Session | Mengembalikan profil user minimal dan permission codes efektif |

Login request:

```json
{
  "email": "admin@example.com",
  "password": "replace-with-secret"
}
```

Login response (session token hanya berada di Set-Cookie; `csrfToken` adalah token synchronizer opaque untuk unsafe request berikutnya):

```json
{
  "user": {
    "id": "uuid",
    "email": "admin@example.com",
    "displayName": "Admin"
  },
  "expiresAt": "2026-12-05T16:00:00.000Z",
  "csrfToken": "opaque-session-bound-token"
}
```

## 3. MFA API

| Method | Path | Auth context | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/enroll` | Full session + rate limit | Start TOTP enrollment; secret shown once |
| POST | `/api/v1/auth/mfa/enroll/verify` | Full session + rate limit | Verify enrollment; issue recovery codes once |
| POST | `/api/v1/auth/mfa/verify` | MFA_PENDING challenge + rate limit | Consume matched TOTP counter and promote current session |
| POST | `/api/v1/auth/mfa/recovery` | MFA_PENDING challenge + rate limit | Consume one recovery code and promote current session |
| POST | `/api/v1/auth/mfa/step-up` | Full session + rate limit | Consume matched counter and refresh current-session MFA freshness |
| POST | `/api/v1/auth/mfa/recovery/rotate` | Full current-user session + fresh TOTP step-up 300s + rate limit | Atomically revoke unused old codes and return new codes once |

`MFA_PENDING` sessions hanya diterima oleh dua challenge endpoints; ordinary Admin routes menolaknya. Endpoint self-service `POST /auth/password/change` mengikuti kontrak IAM-020 dan harus menggunakan session, step-up, CSRF, audit, serta password policy yang ditetapkan D8.

## 4. Authorization

- `SessionAuthGuard` memverifikasi cookie terhadap session hash, expiry, revocation, dan status user.
- `RequirePermissions(...)` mendeklarasikan permission code pada controller/handler.
- `PermissionsGuard` mewajibkan seluruh permission yang diminta tersedia pada effective permission set user.
- Effective permissions dihitung dari `user_roles → role_permissions → permissions`; nama role tidak di-hardcode pada domain service.
- Permission guard harus dipasang bersama session guard pada setiap endpoint admin yang dilindungi.
- Role grant/revoke hanya mengubah current assignment `user_roles`; role catalog dan `role_permissions` deployment-managed. Grant wajib melewati delegation ceiling, self-target denial, fresh step-up, reason, idempotency, dan AuditEvent.
- Revoke harus menghilangkan effective permission pada request berikutnya; permission dihitung dari assignment database pada request terautentikasi, bukan dari cache role yang dapat stale. Katalog role dan mapping permission tetap deployment-managed. Kontrak baca katalog/assignment serta grant/revoke role `ADMIN` memakai `identity.role.manage`, fresh TOTP step-up 300 detik, delegation ceiling, self-target denial, Idempotency-Key, dan AuditEvent sesuai IAM-014.
- Tidak ada akses berdasarkan penyembunyian tombol/frontend; semua keputusan dilakukan backend.

## 5. Request security dan audit

- API menggunakan prefix `/api/v1`, Helmet, global DTO validation (`whitelist`, `forbidNonWhitelisted`, `transform`), dan request ID yang diterbitkan server pada header `X-Request-Id`.
- `CORS_ORIGINS` adalah allowlist origin eksplisit dan wajib terisi pada production; deployment wajib memberikan origin web konkret dan menolak entry `null`, wildcard, atau malformed. Setiap browser unsafe request wajib exact allowlisted Origin; Referer hanya fallback jika Origin tidak ada. Cookie-authenticated/capability mutation juga wajib `X-CSRF-Token` yang terikat pada cookie capability/session. Bootstrap request tanpa cookie authority sebelumnya (login, pembuatan checkout context Open Trip, dan pembuatan PrivateTripRequest) memakai exact Origin/Referer + rate limit/anti-abuse; response sukses menerbitkan cookie dan token untuk mutasi berikutnya. Safe GET/HEAD/OPTIONS tidak boleh mengubah state. Machine-to-machine provider callback diklasifikasikan terpisah dan memakai provider authentication; middleware Origin/CSRF browser harus dipisahkan dari provider callback sebelum callback diaktifkan.
- Login success/denial dan logout menulis `AuditEvent` dalam transaksi yang sama dengan perubahan session jika relevan.
- Audit writer membuang metadata dengan key sensitif dan membatasi panjang payload. Audit failure menggagalkan operasi sensitif (fail closed).
- Session token, password, recovery code, MFA secret, dan bukti identitas tidak dikembalikan ke response atau ditulis ke audit metadata.

### 5.1 Kontrak synchronizer CSRF token

- Header kanonis adalah `X-CSRF-Token`; token dikirim hanya pada unsafe browser mutation yang memakai session/capability cookie. Token harus cocok dengan cookie authority pada request yang sama, diverifikasi constant-time, tidak boleh diterima dari URL/body/query, dan tidak pernah dicatat ke log/audit/analytics. Response yang menerbitkan token menggunakan `Cache-Control: no-store` dan `Vary: Cookie, Origin`.
- Admin: `POST /auth/login` adalah origin-only bootstrap karena belum ada session cookie. Response no-store mengembalikan `csrfToken` yang terikat pada session cookie baru, termasuk `MFA_PENDING`. `POST /auth/mfa/verify` dan `/auth/mfa/recovery` wajib mengirim token challenge tersebut; setelah autentikasi berhasil, session cookie dirotasi/dipromosikan dan response menerbitkan token baru untuk full session. `GET /auth/me` mengembalikan token aktif agar tab yang reload dapat melanjutkan; token konsisten untuk cookie session yang sama sehingga tab paralel tidak saling membatalkan. Logout/session revoke/session rotation menginvalidasi token lama.
- Public Open Trip: `POST /public/checkout/contexts` tanpa cookie checkout yang ada adalah origin-only bootstrap; response menetapkan cookie context dan mengembalikan `csrfToken` yang terikat pada cookie tersebut. `POST /public/bookings` memakai cookie context + token tersebut.
- Public Private Trip: `POST /public/private-trip-requests` adalah origin-only bootstrap; response menetapkan `PublicPrivateTripRequestAccessGrant` dan mengembalikan token terikat pada grant. `GET /public/private-trip-requests/current` mengembalikan token yang sama secara no-store untuk pemulihan setelah reload. Pembuatan checkout context/accept/decline untuk Offer memakai token terikat pada Request grant; acceptance juga memerlukan checkout context cookie yang terikat pada Offer. Setelah konversi, Request grant dicabut dan `PublicBookingAccessGrant` V1 bersifat read-only.
- Invitation acceptance dan password reset request/confirm tidak menggunakan session cookie. Exact Origin/Referer dan rate limit berlaku pada route tersebut; invitation acceptance dan password reset confirmation memakai one-time token yang terikat pada user/operation, sedangkan reset request memberi response generik. Jangan meminta synchronizer token dari session yang belum ada.
- Token adalah nilai opaque yang dihasilkan server menggunakan HMAC-SHA-256 dengan key khusus CSRF per instalasi atas nama cookie + raw cookie secret; token tidak disimpan plaintext. Secret CSRF terpisah dari encryption/provider secrets. Perbandingan constant-time. Token hanya berada di memory frontend. Rotasi/revocation cookie authority otomatis menginvalidasi token lama.

### 5.2 Kepemilikan CSRF dan route coverage

Kontrak synchronizer-token berlaku pada seluruh cookie-authenticated mutation; endpoint bootstrap tanpa cookie authority memakai exact Origin/Referer dan rate limit sesuai §5.1. Matriks route, positive/negative test ID, serta acceptance coverage dimiliki D8 `SecurityRules.md` dan D10 `TestingStrategy.md`; status penerapan guard dan hasil verifikasi per route hanya dicatat pada T.

## 6. Batas kepemilikan

Kebijakan session, MFA, Origin/CSRF, key custody, PII, audit, dan privileged recovery dimiliki D8. Test ID, positive/negative route acceptance, dan release gate berada pada D10. Status pekerjaan, source/test evidence, exact SHA, dan tanggal verifikasi berada pada tracker T. Appendix ini mempertahankan endpoint IAM, auth context, dan permission contract untuk integrasi API.
