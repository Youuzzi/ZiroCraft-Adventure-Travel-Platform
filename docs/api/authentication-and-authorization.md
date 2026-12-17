# Kontrak Autentikasi dan Otorisasi Admin API

> Status: kontrak ini memisahkan fondasi Identity yang tersedia pada `main`—termasuk IAM-014 role delegation dan First Owner bootstrap yang masuk melalui PR #137—dari gerbang deployment/production yang belum dibuktikan. Keberadaan endpoint atau test pada `main` tidak otomatis membuktikan kesiapan production. Admin Dashboard tidak boleh dibuka untuk pengguna produksi sebelum seluruh gerbang yang relevan ditutup.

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

## 3. MFA API (runtime tersedia di main)

| Method | Path | Auth context | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/enroll` | Full session + rate limit | Start TOTP enrollment; secret shown once |
| POST | `/api/v1/auth/mfa/enroll/verify` | Full session + rate limit | Verify enrollment; issue recovery codes once |
| POST | `/api/v1/auth/mfa/verify` | MFA_PENDING challenge + rate limit | Consume matched TOTP counter and promote current session |
| POST | `/api/v1/auth/mfa/recovery` | MFA_PENDING challenge + rate limit | Consume one recovery code and promote current session |
| POST | `/api/v1/auth/mfa/step-up` | Full session + rate limit | Consume matched counter and refresh current-session MFA freshness |
| POST | `/api/v1/auth/mfa/recovery/rotate` | Full current-user session + fresh TOTP step-up 300s + rate limit | Atomically revoke unused old codes and return new codes once |

MFA endpoints di atas tersedia pada main sejak PR #29. `MFA_PENDING` sessions diterima hanya oleh dua challenge endpoints; ordinary Admin routes menolaknya. Endpoint self-service `POST /auth/password/change` sudah didefinisikan pada API Contract/IAM-020, tetapi belum memiliki runtime controller/service yang tersedia pada `main` atau scope PR #137; jangan menyatakannya sebagai fitur aktif.

## 4. Authorization

- `SessionAuthGuard` memverifikasi cookie terhadap session hash, expiry, revocation, dan status user.
- `RequirePermissions(...)` mendeklarasikan permission code pada controller/handler.
- `PermissionsGuard` mewajibkan seluruh permission yang diminta tersedia pada effective permission set user.
- Effective permissions dihitung dari `user_roles → role_permissions → permissions`; nama role tidak di-hardcode pada domain service.
- Permission guard harus dipasang bersama session guard pada setiap endpoint admin yang dilindungi.
- Role grant/revoke hanya mengubah current assignment `user_roles`; role catalog dan `role_permissions` deployment-managed. Grant wajib melewati delegation ceiling, self-target denial, fresh step-up, reason, idempotency, dan AuditEvent.
- Revoke harus menghilangkan effective permission pada request berikutnya; permission dihitung dari assignment database pada request terautentikasi, bukan dari cache role yang dapat stale. Katalog role dan mapping permission tetap deployment-managed. Endpoint baca katalog/assignment serta grant/revoke role `ADMIN` dengan `identity.role.manage`, fresh TOTP step-up 300 detik, delegation ceiling, self-target denial, Idempotency-Key, dan AuditEvent telah tersedia pada `main` melalui IAM-014 setelah PR #137 di-merge.
- Tidak ada akses berdasarkan penyembunyian tombol/frontend; semua keputusan dilakukan backend.

## 5. Request security dan audit

- API menggunakan prefix `/api/v1`, Helmet, global DTO validation (`whitelist`, `forbidNonWhitelisted`, `transform`), dan request ID yang diterbitkan server pada header `X-Request-Id`.
- `CORS_ORIGINS` adalah allowlist origin eksplisit dan wajib terisi pada production. `main` hanya memeriksa bahwa daftar tidak kosong; deployment wajib memberikan origin web konkret dan menolak entry `null`, wildcard, atau malformed. Setiap browser unsafe request wajib exact allowlisted Origin; Referer hanya fallback jika Origin tidak ada. Cookie-authenticated/capability mutation juga wajib `X-CSRF-Token` yang terikat pada cookie capability/session. Bootstrap request tanpa cookie authority sebelumnya (login, pembuatan checkout context Open Trip, dan pembuatan PrivateTripRequest) memakai exact Origin/Referer + rate limit/anti-abuse; response sukses menerbitkan cookie dan token untuk mutasi berikutnya. Safe GET/HEAD/OPTIONS tidak boleh mengubah state. Machine-to-machine provider callback diklasifikasikan terpisah dan memakai provider authentication; global middleware `main` harus dipersempit ke browser routes sebelum callback diaktifkan.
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

### 5.2 Matriks coverage CSRF pada `main`

Matriks berikut membedakan synchronizer-token guard dari kebijakan Origin global. Middleware Origin melindungi seluruh unsafe HTTP methods, tetapi tidak membuktikan bahwa `CsrfGuard` terpasang pada setiap route. Tidak ada global CSRF `APP_GUARD` pada `AppModule`.

| Route/controller | Mutasi yang diperiksa | `CsrfGuard` eksplisit | Origin global | Bukti test pada source | Status |
|---|---|---|---|---|---|
| Identity `AuthController` (`apps/api/src/modules/identity-access/auth/auth.controller.ts`) | `POST /api/v1/auth/login`, `POST /api/v1/auth/logout` | Login: tidak (bootstrap tanpa cookie); logout: ya | Ya | Origin middleware unit test dan token-service unit test; tidak ditemukan HTTP/controller test yang memeriksa token pada kedua route | Login mengandalkan Origin bootstrap; logout memakai synchronizer token. Coverage route belum dibuktikan lewat HTTP test. |
| Identity `IdentityLifecycleController` (`apps/api/src/modules/identity-access/auth/identity-lifecycle.controller.ts`) | `POST /api/v1/admin/users/invitations`, `.../:userId/invitations/resend`, `.../revoke` | Ya | Ya | Tersedia service integration tests untuk lifecycle, tetapi tidak ditemukan test HTTP/controller CSRF | Guard route terpasang; penerimaan/penolakan token pada route belum dibuktikan oleh test route. |
| Identity IAM-014 `IdentityLifecycleController` | `POST /api/v1/admin/users/:userId/roles/:roleCode/grant`, `.../revoke` | Ya | Ya | Service integration tests tersedia; tidak ditemukan test HTTP/controller CSRF khusus grant/revoke | Guard terpasang bersama permission dan step-up; route-level token behavior belum dibuktikan. |
| Identity `IdentityLifecycleController` (`apps/api/src/modules/identity-access/auth/identity-lifecycle.controller.ts`) | `POST /api/v1/auth/invitations/accept`, `POST /api/v1/auth/password/reset/request`, `.../confirm` | Tidak; tidak menggunakan session cookie | Ya | Service integration tests ada; tidak ditemukan test HTTP/controller Origin/CSRF untuk route ini | Origin global dan rate limit berlaku; acceptance/confirmation memakai one-time token, reset request memberi response generik. Bukan synchronizer-token session coverage. |
| Identity `MfaController` (`apps/api/src/modules/identity-access/auth/mfa.controller.ts`) | Enroll, enroll/verify, verify, recovery, step-up, recovery/rotate (semua `POST /api/v1/auth/mfa/...`) | Ya pada keenam route; challenge routes memakai guard tanpa `SessionAuthGuard` dan service memvalidasi challenge session | Ya | Token-service unit tests serta MFA service/PostgreSQL integration tests; tidak ditemukan test HTTP/controller untuk token pada tiap route | Guard terpasang; route-level CSRF behavior belum dibuktikan. |
| CMS Page Admin (`apps/api/src/modules/cms/cms-page-admin.controller.ts`) | `POST /api/v1/admin/cms/pages`, `PUT .../:pageId/draft`, `POST .../:pageId/rename-slug`, `POST .../:pageId/publish`, `POST .../:pageId/unpublish` | Ya | Ya | `cms-routes.http.integration.spec.ts` membuktikan mutasi tanpa token ditolak dan token valid diterima pada create/draft/publish; tidak semua mutasi diuji terpisah | Guard terpasang; ada bukti HTTP untuk jalur utama, tetapi bukan cakupan penuh seluruh endpoint. |
| Team Directory Admin (`apps/api/src/modules/cms/team-member-profile-admin.controller.ts`) | `POST /api/v1/admin/team-members`, `PUT .../:profileId/draft`, `POST .../:profileId/publish`, `.../unpublish`, `.../archive`, `PUT .../order` | Ya | Ya | `cms-routes.http.integration.spec.ts` dan `team-member-profile-admin.controller.spec.ts` memeriksa guard, permission, CSRF, dan step-up pada jalur terpilih | Guard terpasang; test route/controller mencakup jalur utama, bukan browser E2E. |
| CMS/Catalog Media (`cms-media.controller.ts`, `catalog-media.controller.ts`) | Upload intent, complete, rescan, make-public pada kedua controller | Ya | Ya | `cms-media-public-routes.http.integration.spec.ts` membuktikan token hilang ditolak dan token valid diterima untuk CMS Media; test HTTP khusus Catalog Media tidak ditemukan | Guard terpasang pada kedua controller; bukti HTTP Catalog Media masih perlu dilengkapi. |
| CrewProfile (`apps/api/src/modules/operations/crew-profiles/crew-profiles.controller.ts`) | `POST /api/v1/admin/crew`, `PUT /api/v1/admin/crew/:crewProfileId`, `POST .../:crewProfileId/deactivate` | Tidak | Ya | Tidak ditemukan route-level CSRF test | Session-authenticated mutasi terlindungi Origin, tetapi synchronizer-token contract belum dipenuhi/dibuktikan. Gap coverage, bukan exploit terkonfirmasi. |
| CrewRoster (`apps/api/src/modules/operations/crew-roster/crew-roster.controller.ts`) | `POST /api/v1/admin/operations/departures/:departureId/crew-roster`, `PUT .../:entryId`, `DELETE .../:entryId` | Tidak | Ya | Tidak ditemukan route-level CSRF test | Session-authenticated mutasi terlindungi Origin, tetapi synchronizer-token contract belum dipenuhi/dibuktikan. Gap coverage, bukan exploit terkonfirmasi. |
| Expense Void (`apps/api/src/modules/expense-void/expense-void.controller.ts`) | `POST /api/v1/admin/finance/expenses/:expenseId/void` | Tidak | Ya | Tidak ditemukan route-level CSRF test | Gap synchronizer-token coverage pada mutasi session-authenticated. |
| FinanceAdjustment (`apps/api/src/modules/finance-adjustment/finance-adjustment.controller.ts`) | `POST /api/v1/admin/finance/adjustments` | Tidak | Ya | Tidak ditemukan route-level CSRF test | Gap synchronizer-token coverage pada mutasi session-authenticated. |
| Finance Reconciliation (`apps/api/src/modules/finance-reconciliation/finance-reconciliation.controller.ts`) | `POST /api/v1/admin/finance/reconciliations`, `POST .../:reconciliationId/reverse` | Ya pada keduanya | Ya | Middleware-Origin tests dan token-service test; tidak ditemukan route-level CSRF test | Guard terpasang, tetapi penerapan dan penolakan token belum dibuktikan per route. |
| PaymentException (`apps/api/src/modules/payment-exceptions/payment-exceptions.controller.ts`) | Lima route `POST /api/v1/admin/payment-exceptions/...` dan `POST /api/v1/admin/payment-exception-return-payout-attempts/.../{unknown,fail,succeed}` | Tidak | Ya | Tidak ditemukan route-level CSRF test | Gap synchronizer-token coverage pada mutasi session-authenticated. |
| RefundPayoutException (`apps/api/src/modules/refund-payout-exceptions/refund-payout-exceptions.controller.ts`) | `POST /api/v1/admin/refunds/:refundId/payout-exceptions`, `.../:exceptionId/proof-upload-intents`, `.../:exceptionId/proof-upload-intents/:uploadIntentId/complete`, `.../:exceptionId/verify`, `.../:exceptionId/reject` | Ya pada kelima mutasi | Ya | Middleware-Origin tests dan token-service test; tidak ditemukan route-level CSRF test khusus controller ini | Guard terpasang pada semua mutasi termasuk complete; belum ada bukti route-level valid-token/invalid-or-missing-token. |

Test `csrf-token.service.spec.ts` membuktikan token terikat pada session, token salah/tidak ada ditolak oleh service, dan konfigurasi key divalidasi. Test itu bukan bukti guard dipasang atau ditegakkan pada HTTP route. `origin-policy.middleware.spec.ts` dan `origin-policy.spec.ts` memeriksa kebijakan Origin helper/middleware, bukan synchronizer-token coverage. Bukti ini tidak menunjukkan exploit pada route yang guard-nya tidak terpasang; yang terbukti adalah perbedaan antara kontrol Origin global dan kontrak token.

## 6. Gerbang keamanan sebelum production

- TOTP enrollment/verification, MFA_PENDING challenge, recovery-code single-use/rotation, step-up, matched-counter replay prevention, dan durable PostgreSQL rate limiting sudah tersedia pada main melalui PR #29; jangan membuat ulang endpoint/fondasi tersebut.
- Strict Origin/Referer mutation enforcement tersedia sebagai middleware global `main` untuk seluruh unsafe HTTP methods. Tidak ada global CSRF `APP_GUARD`. `CsrfGuard` terpasang pada route Identity/MFA berbasis cookie, IAM-014 role grant/revoke, Finance Reconciliation, RefundPayoutException, CMS Page, Team Directory, serta CMS/Catalog Media. HTTP integration tests CMS Page/Team Directory dan CMS Media membuktikan penolakan token hilang dan penerimaan token valid pada jalur yang diuji; Catalog Media belum memiliki test HTTP khusus. Route-level token behavior IAM-014, Finance Reconciliation, dan RefundPayoutException masih perlu dibuktikan. Invitation acceptance/password reset tidak memakai session cookie dan mengandalkan Origin, token operasi, serta rate limit. Booking/checkout belum memiliki runtime pada `main`. CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan seluruh mutasi PaymentException tidak memasang `CsrfGuard`; mutasinya melewati middleware Origin, tetapi belum memenuhi kontrak synchronizer-token. Tidak ditemukan route-level CSRF tests untuk lima kelompok tersebut. Ini merupakan control/test coverage gap, bukan bukti exploit. SameSite dan Fetch Metadata hanya defense-in-depth. Trusted proxy, workload identity, provider callback, dan installation/resource boundary memiliki acceptance tests tersendiri.
- Gerbang yang sudah ditangani pada `main` melalui PR #137: First Owner bootstrap command dengan fixed OWNER grant, operation reference/idempotency, database/session-user checks, encrypted invitation delivery, dan AuditEvent atomik; serta IAM-014 role delegation terbatas untuk role `ADMIN`. Eksekusi bootstrap pada production tetap prosedur deployment satu kali. Gerbang production yang masih perlu dibuktikan/dilengkapi mencakup password change self-service bila diaktifkan sebagai kontrak V1, staff lifecycle/session revoke-all (termasuk MFA_PENDING), break-glass last privileged operator recovery runbook/tooling, Admin-assisted MFA recovery policy gate, konfigurasi trusted-proxy `TRUST_PROXY`/rate-limit deployment dan uji spoofed forwarded headers, provider callback installation binding, konfigurasi endpoint/secret delivery email pada deployment, latihan rotasi/pemulihan key, runtime DB grants, cakupan otorisasi/audit untuk pembacaan sensitif, enkripsi PII/Restricted Evidence dan otorisasi storage, pengujian permission negatif/kebocoran, serta browser E2E. V1 memakai satu principal in-process `SYSTEM_WORKER` per instalasi dengan capability per handler; Media Runtime mempertahankan database capability roles sempit hanya untuk operasi yang ditegakkan SQL grants/triggers (scan, variant, delivery/public-read, cleanup, dan cache invalidation provider-only), bukan service account terpisah untuk setiap job. M2B invitation/reset migration/runtime/encrypted delivery dan PostgreSQL concurrency/rollback tests tersedia melalui PR #131; provider endpoint tetap konfigurasi deployment.
- Audit redaction baseline tersedia, tetapi allowlist per event, request context, leak tests, dan runtime DB grants harus dibuktikan sebelum production.
- Enkripsi PII dan Restricted Evidence harus menggunakan key manager/KMS; jangan memakai key material dari repository. Tidak ada plaintext fallback.

## 7. Batas keputusan bisnis

ZiroCraft menetapkan katalog role, role-to-permission mapping, permission code, session enforcement, audit integrity, dan mekanisme MFA. NUN menetapkan staf nyata yang menerima akses sesuai tanggung jawabnya serta menjalankan prosedur operasional pemulihan akun.


## 8. Spesifikasi implementasi keamanan

Persyaratan implementasi terperinci untuk session, MFA TOTP/replay, recovery code, step-up, Origin/CSRF, durable rate limiting, rotasi encryption key, dan pengujian keamanan PostgreSQL berada pada [Spesifikasi Implementasi Identity dan Security V1](../implementation/identity-security-implementation-specification.md). PR #17 ditutup sebagai superseded; PR #29 sudah merged ke main dan CI #181/#182 lulus.


## 9. Status implementasi keamanan

`main` (PR #29, commit `61cb3d6`) sudah mencakup pencegahan replay berdasarkan matched counter, expiry challenge MFA_PENDING, rotasi recovery code, durable rate limiting PostgreSQL, penegakan Origin/Referer yang ketat, dan key envelope AES-GCM berversi. PR #131 menambahkan invitation/password-reset lifecycle dan CSRF synchronizer untuk jalur Identity yang disebutkan di atas. PR #137 telah di-merge ke `main` dan menambahkan First Owner bootstrap serta IAM-014 role delegation. Pengujian lifecycle/konkurensi PostgreSQL yang tersedia telah lulus CI terkait; latihan operasional rotasi/pemulihan key, seluruh cakupan route cookie-authenticated, dan browser E2E penuh masih menjadi gerbang production.
