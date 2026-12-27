# Kontrak API ZiroCraft Adventure Travel Platform

> Dokumen induk kontrak API lintas domain. Dokumen ini menetapkan standar transport, format respons, kesalahan, idempotensi, dan aturan konsistensi API. Daftar endpoint, DTO, permission per operasi, kesalahan domain, callback, dan alur integrasi rinci hanya memiliki satu pemilik pada bagian kontrak endpoint per domain.

## 1. Tujuan dan batas kontrak

API V1 menjadi batas integrasi antara situs web publik, Admin Dashboard, dan backend dengan arsitektur monolit modular pada satu instalasi klien. API tidak menjadi sumber kebenaran kedua untuk keputusan bisnis atau domain model.

- [Aturan Bisnis](../business/BusinessRules.md) adalah sumber alur serta kebijakan bisnis NUN.
- [Model Domain](../domain/DomainModel.md) adalah sumber aggregate, entitas, status, kepemilikan, dan invariant domain.
- [Skema Basis Data](../database/DatabaseSchema.md) adalah sumber struktur fisik database.
- Dokumen ini adalah sumber standar transport lintas domain; bagian kontrak endpoint per domain adalah sumber route dan DTO rinci.
- [Spesifikasi Keamanan](../security/SecuritySpecification.md) adalah sumber kebijakan keamanan, privasi, otorisasi, dan penegakan izin.
- [Operasional Runtime](../runtime/RuntimeOperations.md) adalah sumber perilaku runtime/integrasi operasional; [Pengujian dan Rilis](../testing/TestingAndRelease.md) adalah sumber kriteria penerimaan dan bukti pengujian.

Base path API adalah `/api/v1`. Endpoint yang tidak ditampilkan pada bagian kontrak endpoint per domain tidak boleh ditebak atau dibuat berdasarkan nama tabel.

## 2. Konvensi umum

- Format permintaan/respons: JSON UTF-8; nama field menggunakan `camelCase`.
- Identifier internal: UUID string. Referensi bisnis seperti `bookingReference` bukan primary key dan bukan bukti otorisasi.
- Timestamp: ISO 8601 dengan offset; penyimpanan dan respons dinormalisasi ke UTC.
- Nominal uang: string integer Rupiah, bukan floating point dan tanpa digit pecahan; currency internal selalu IDR.
- Daftar: `page` mulai dari 1, `pageSize` default 20 dan maksimum 100; `sort` serta filter hanya menerima daftar izin pada setiap endpoint.
- Setiap respons memiliki `requestId`; server menerima atau menerbitkan correlation ID untuk pemantauan sistem.
- Sumber daya privat hanya dapat dibaca setelah autentikasi, izin, dan pemeriksaan kepemilikan/konteks sumber daya.
- API publik hanya mengembalikan konten yang telah diterbitkan dan katalog yang memang boleh dipublikasikan.
- Antarmuka pengguna tidak mengirim total harga, kapasitas tersedia, status pembayaran, nominal refund, atau keputusan status sebagai sumber kebenaran. Backend menghitung dan memvalidasi ulang.
- Snapshot transaksi tidak ikut berubah ketika perubahan master data setelah transaksi dibuat.

## 3. Format Respons

### 3.1 Berhasil untuk satu resource

```json
{
  "data": {
    "id": "uuid",
    "status": "DRAFT"
  },
  "meta": {
    "requestId": "req_opaque"
  }
}
```

### 3.2 Berhasil untuk koleksi

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "totalItems": 0,
    "totalPages": 0,
    "requestId": "req_opaque"
  }
}
```

Endpoint boleh menambahkan metadata domain yang diperlukan, tetapi tidak boleh mengubah makna envelope bersama atau mengembalikan data sensitif yang tidak diperlukan.

## 4. Format kesalahan dan makna status HTTP

```json
{
  "error": {
    "code": "CAPACITY_UNAVAILABLE",
    "message": "Kapasitas tidak tersedia.",
    "details": [],
    "requestId": "req_opaque"
  }
}
```

`error.code` stabil untuk mesin; `message` aman untuk ditampilkan; `details` hanya memuat detail validasi non-sensitif. Stack trace, query, token, secret, dan PII tidak pernah dikembalikan.

| HTTP | Kode umum | Makna |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Format atau field tidak valid |
| 401 | `UNAUTHENTICATED` | Session tidak ada, tidak valid, atau kedaluwarsa |
| 403 | `FORBIDDEN` | Aktor tidak memiliki permission atau konteks akses |
| 404 | `RESOURCE_NOT_FOUND` | Resource tidak ada atau tidak boleh diungkap |
| 409 | `STATE_CONFLICT`, `CAPACITY_UNAVAILABLE`, `IDEMPOTENCY_CONFLICT` | Konflik state, kapasitas, atau idempotency key |
| 413 | `PAYLOAD_TOO_LARGE` | Unggahan/permintaan terlalu besar |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Tipe berkas tidak didukung |
| 422 | `BUSINESS_RULE_VIOLATION` | Format valid tetapi melanggar invariant bisnis/domain |
| 429 | `RATE_LIMITED` | Batas permintaan tercapai |
| 500 | `INTERNAL_ERROR` | Kesalahan internal tanpa detail implementasi |

bagian kontrak endpoint per domain dapat menambahkan kode kesalahan yang spesifik, tetapi tidak boleh mengubah makna umum di atas.

## 5. Autentikasi dan Keamanan Permintaan

- Admin Dashboard menggunakan cookie sesi pihak pertama yang aman; token sesi bearer tidak disimpan di localStorage.
- Cookie sesi harus HttpOnly, Secure pada HTTPS, dan SameSite sesuai konfigurasi pemasangan.
- Mutasi cookie-authenticated wajib memakai token CSRF synchronizer yang terikat pada otoritas cookie dan kebijakan Origin/Referer yang tepat.
- Response yang menerbitkan token, memuat PII, atau menampilkan sumber daya privat menggunakan `Cache-Control: no-store`.
- Alur kapabilitas cookie publik harus memiliki validasi asal permintaan, perlindungan penyalahgunaan/pembatasan laju permintaan, pengikatan token, masa berlaku, pencabutan, dan no-store sesuai kontrak domain.
- Penerimaan undangan dan password reset adalah alur bootstrap berbasis token, bukan session-cookie flow.
- Endpoint autentikasi dan detail synchronizer token ditetapkan pada [Kontrak Autentikasi dan Otorisasi Admin API](./APIContracts.md); kontrol keamanan dan kebijakan otorisasi kanonis berada pada [Spesifikasi Keamanan](../security/SecuritySpecification.md).
- Setiap mutasi browser yang menggunakan autentikasi cookie wajib mengikuti kontrak token CSRF synchronizer pada [Spesifikasi Keamanan](../security/SecuritySpecification.md). middleware Origin adalah kontrol tambahan dan bukan pengganti token; setiap endpoint harus menyebut guard dan kriteria penerimaan yang berlaku.

## 6. Idempotensi dan Konkurensi

Header `Idempotency-Key` wajib untuk mutasi yang membuat sumber daya/niat unggah, mengubah revisi/publikasi/relasi, membuat transaksi, mengubah status sensitif, mengalokasikan kapasitas, mengakui pembayaran, membuat payout, atau menjadwalkan efek samping. Pengecualian hanya berlaku jika kontrak operasi secara eksplisit menyatakan tidak diperlukan.

- Kunci terikat pada cakupan operasi/pemanggil dan hash muatan data kanonis.
- Kunci sama + muatan data sama mengembalikan hasil operasi pertama.
- Kunci sama + muatan data berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`.
- Hasil idempotensi tetap tunduk pada otorisasi; key tidak dapat digunakan untuk membaca sumber daya milik aktor lain.
- Idempotency tidak menggantikan constraint basis data, kunci bisnis unik, pembaruan bersyarat/penguncian baris, urutan penguncian kanonis, atau transaksi PostgreSQL.
- `expectedRevisionId`, `expectedUpdatedAt`, dan `expectedVersion` tetap wajib ketika disyaratkan; idempotency tidak menggantikan kendali perubahan bersamaan.
- Percobaan ulang, pemutaran ulang, callback, dan peristiwa penyedia harus mempertahankan satu hasil domain yang konsisten dan dapat diaudit.

Operasi yang responsnya dapat berubah setelah commit menyimpan snapshot JSON respons yang sudah disusun dan disanitasi pada IdempotencyRecord dalam transaksi yang sama; pemutaran ulang mengembalikan snapshot tersebut dan tidak membaca status terbaru atau menjalankan ulang mutasi atau pencatatan audit. Operasi dengan hasil yang sepenuhnya ditentukan muatan data yang tidak dapat diubah boleh membentuk ulang hasil yang deterministik tanpa membaca state. Record lama yang belum memiliki snapshot yang dibutuhkan ditolak dengan aman dengan HTTP 409 `IDEMPOTENCY_RESULT_UNAVAILABLE`; operasi tidak dijalankan ulang. `response_reference` tetap dipertahankan untuk kompatibilitas relasi dan konsumen lama.

Detail urutan lock, batas transaksi, dan invariant konkurensi dimiliki [Model Domain](../domain/DomainModel.md). Standar idempotensi lintas endpoint ditetapkan pada §6; penerapannya pada setiap operasi dijelaskan di bagian kontrak endpoint per domain.

## 7. Struktur bagian dokumen kontrak domain

| bagian dokumen | Cakupan yang menjadi acuan utama |
|---|---|
| [Booking, Private Trip, Payment, Cancellation, dan Refund](./APIContracts.md) | Checkout context, Booker/participant payload, Booking, permintaan/penawaran Private Trip, PaymentObligation, kontrak Midtrans, payment exception, cancellation, reschedule, refund, payout, dan akses data sensitif terkait transaksi. |
| [CMS, Catalog, Pricing, dan Scheduling](./APIContracts.md) | CMS Page/SiteConfiguration, Navigation/FAQ/Gallery, Team Directory, Media API, Destination/TravelProduct, package, Meeting Point, add-on, itinerary, Departure, dan availability. |
| [Operations, Crew, Finance, Outbox, dan Audit](./APIContracts.md) | Manifest, TripExecution/checklist, CrewProfile/CrewRoster, Departure History, Finance, reconciliation, Outbox/Notification, AuditEvent, Restricted Evidence, Legal Hold, dan retention API. |
| [Authentication dan Authorization](./APIContracts.md) | Kontrak endpoint login/session, MFA, invitation/password reset, dan IAM; kebijakan keamanan, authorization matrix, serta kontrol produksi dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). |

Setiap operasi hanya boleh memiliki satu definisi kanonis pada bagian dokumen pemiliknya. Dokumen induk ini tidak menyalin kembali daftar route atau DTO dari bagian dokumen.

## 8. Standar minimum setiap operasi

Setiap operasi pada bagian kontrak endpoint per domain harus menjelaskan, sesuai relevansi:

1. metode HTTP dan path.
2. Cakupan operasi: publik/admin, sesi/kapabilitas/beban kerja, sinkron/asinkron, serta apakah termasuk NUN V1 atau ekstensi umum.
3. Konteks autentikasi/kapabilitas dan izin.
4. Header permintaan, parameter path/query, dan DTO permintaan.
5. DTO/format respons serta kebijakan cache.
6. Validasi, invariant domain, dan kode kesalahan.
7. Idempotency, kendali perubahan bersamaan, dan perilaku pemutaran ulang.
8. Efek samping transaksional, peristiwa/outbox, dan kepemilikan domain.
9. Batas paparan PII/data dan persyaratan audit.
10. Referensi kriteria penerimaan/pengujian pada [Pengujian dan Rilis](../testing/TestingAndRelease.md).

Nama route, field, enum, dan identifier izin harus dipertahankan persis. Skenario penerimaan ditulis dengan judul deskriptif; kode internal tidak digunakan sebagai struktur dokumentasi. Perubahan kontrak dilakukan pada bagian domain pemilik.

## 9. Batas klaim kontrak

Dokumen dan bagian kontrak API mendefinisikan kontrak transport yang harus dipatuhi consumer dan provider. Keberadaan route, DTO, permission identifier, atau OpenAPI schema di dokumen ini tidak dengan sendirinya menjadi bukti implementasi atau pemasangan. Status pekerjaan, exact SHA, PR, CI, bukti pengujian, dan verifikasi environment hanya dicatat pada tracker `ImplementationProgress.md`.

## 10. Referensi keputusan dan batas domain

Kebijakan bisnis NUN yang telah dikonfirmasi—termasuk pilihan payment plan, Midtrans otomatis V1, refund/reschedule, tenggat H-3, alokasi pembayaran peserta, WNI-only, larangan foto KTP, dan SOP Departure ABORTED—bersumber pada [Aturan Bisnis](../business/BusinessRules.md). Kontrak API menerjemahkan keputusan tersebut ke permintaan, respons, dan otorisasi, dan invariant transport; dokumen ini tidak menetapkan ulang angka atau membuka kembali keputusan yang telah CLOSED.

Core tidak menambahkan alur komersial otomatis untuk remedy setelah TripExecution ABORTED. Core mencatat lifecycle ABORTED dan Departure History; penanganan peserta tetap SOP/internal NUN tanpa efek samping otomatis terhadap Booking, Payment, Refund, atau CapacityAllocation.

Pembatalan peserta `CANCELLED` tidak otomatis melepas kapasitas dan memerlukan penyesuaian Admin terotorisasi. Sebaliknya, forfeiture H-3 melepas tepat satu slot per peserta secara otomatis melalui Scheduling; kapasitas kembali ke Departure semula tetapi booking window tidak dibuka kembali setelah H-3. Keputusan keberangkatan tetap milik Owner/NUN. Detail saldo yang masih dapat ditagih dan kebijakan refund mengikuti keputusan [Aturan Bisnis](../business/BusinessRules.md) serta snapshot transaksi; jangan menghitung ulang policy pada frontend.

## Kontrak Endpoint per Domain

## Autentikasi dan Akses

> Bagian ini menetapkan kontrak endpoint autentikasi dan otorisasi Admin API. Kebijakan Identity/Keamanan, penegakan pada seluruh route, pengelolaan kunci, model ancaman, dan kriteria penerimaan dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md)/[Pengujian dan Rilis](../testing/TestingAndRelease.md). Kontrak endpoint tidak menjadi bukti kesiapan pemasangan atau produksi.

### 1. Model autentikasi

- Akun Admin berasal dari tabel `users`; login hanya diizinkan untuk status `ACTIVE`.
- Email dinormalisasi dengan trim + lowercase dan dicocokkan ke `users.normalized_email`.
- Password disimpan menggunakan scrypt dengan salt acak per hash, cost N=32768, r=8, p=1, dan derived key 64 byte.
- Login membuat session server-side. Token acak 32 byte hanya dikirim sebagai cookie; database menyimpan hash pada `sessions.token_hash`.
- Cookie development: `zc_admin_session`. Cookie produksi: `__Host-zc_admin_session` dengan `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, tanpa atribut Domain.
- Session lifetime dikonfigurasi melalui `SESSION_TTL_SECONDS` (default development 28800 detik; batas teknis 900–604800 detik).
- Logout mencabut session pada database dan menghapus cookie. Session expired/revoked atau akun non-ACTIVE ditolak pada setiap request terlindungi.

### 2. Endpoint autentikasi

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

### 3. MFA API

| Method | Path | Auth context | Perilaku |
|---|---|---|---|
| POST | `/api/v1/auth/mfa/enroll` | Sesi penuh + rate limit | Start TOTP enrollment; secret shown once |
| POST | `/api/v1/auth/mfa/enroll/verify` | Sesi penuh + rate limit | Verify enrollment; issue recovery codes once |
| POST | `/api/v1/auth/mfa/verify` | MFA_PENDING challenge + rate limit | Consume matched TOTP counter and promote current session |
| POST | `/api/v1/auth/mfa/recovery` | MFA_PENDING challenge + rate limit | Consume one recovery code and promote current session |
| POST | `/api/v1/auth/mfa/step-up` | Sesi penuh + rate limit | Consume matched counter and refresh current-session MFA freshness |
| POST | `/api/v1/auth/mfa/recovery/rotate` | Full current-user session + step-up TOTP terbaru 300 detik + rate limit | Atomically revoke unused old codes and return new codes once |

`MFA_PENDING` sessions hanya diterima oleh dua challenge endpoints; ordinary Admin routes menolaknya. Endpoint self-service `POST /auth/password/change` mengikuti kontrak dan harus menggunakan session, step-up, CSRF, audit, serta password policy yang ditetapkan [Spesifikasi Keamanan](../security/SecuritySpecification.md).

#### Endpoint siklus hidup Identity

Role catalog V1 hanya memuat dua role manusia: `OWNER` dan `ADMIN`. OWNER hanya berasal dari first-owner bootstrap; ADMIN diberikan Owner kepada staf. Katalog Permission tetap deployment-managed, tetapi permission operasional ADMIN diberikan/dicabut per akun melalui user_permission_grants oleh Owner. ADMIN default-deny tanpa grant; tidak ada endpoint untuk membuat role atau mengubah role_permissions. Effective permission Admin A dan Admin B dapat berbeda.

| Metode & path | Otorisasi | Permintaan | Respons/perilaku |
|---|---|---|---|
| GET `/api/v1/admin/roles` | Sesi penuh + `identity.role.read` | — | Katalog role dan definisi kode permission efektif; tanpa filter permintaan |
| GET `/api/v1/admin/users` | Sesi penuh + `identity.permission.read` | — | Daftar akun ADMIN dan jumlah active permission grants |
| GET `/api/v1/admin/permissions` | Sesi penuh + `identity.permission.read` | — | Katalog permission yang dapat didelegasikan Owner |
| GET `/api/v1/admin/users/{userId}/permissions` | Sesi penuh + `identity.permission.read` | UUID userId | Assignment permission aktif per akun ADMIN |
| POST `/api/v1/admin/users/{userId}/permissions/{permissionCode}/grant` | `identity.permission.manage` + step-up TOTP terbaru 300 detik + CSRF | reason (8–240 chars), Idempotency-Key | Beri permission individual kepada akun ADMIN; OWNER only; audit + idempotent |
| POST `/api/v1/admin/users/{userId}/permissions/{permissionCode}/revoke` | `identity.permission.manage` + step-up TOTP terbaru 300 detik + CSRF | reason (8–240 chars), Idempotency-Key | Cabut grant individual tanpa menghapus histori; OWNER only; audit + idempotent |

| GET `/api/v1/admin/users/{userId}/roles` | Sesi penuh + `identity.role.read` | UUID `userId` | Penetapan role saat ini dan status pengguna yang aman untuk ditampilkan |
| POST `/api/v1/admin/users/{userId}/roles/{roleCode}/grant` | `identity.role.manage` + step-up TOTP terbaru 300 detik + CSRF | `reason` (8–240 chars), `Idempotency-Key` | Berikan role yang dapat didelegasikan; V1 hanya `ADMIN`; respons `userId`, `roleCode`, `granted`; audit and idempotent |
| POST `/api/v1/admin/users/{userId}/roles/{roleCode}/revoke` | `identity.role.manage` + step-up TOTP terbaru 300 detik + CSRF | `reason` (8–240 chars), `Idempotency-Key` | Cabut penetapan saat ini; respons `userId`, `roleCode`, `revoked`; audit and idempotent |
| POST `/api/v1/admin/users/invitations` | `identity.user.invite` + step-up TOTP terbaru 300 detik + CSRF | `email` (max 320), optional `displayName` (1–160), `reason` (8–240), `Idempotency-Key` | Buat pengguna INVITED dan undangan sekali pakai; penetapan role dilakukan terpisah |
| POST `/api/v1/admin/users/{userId}/invitations/resend` | `identity.user.invite` + step-up TOTP terbaru 300 detik + CSRF | `reason` (8–240), `Idempotency-Key` | Cabut undangan yang masih berlaku dan terbitkan penggantinya |
| POST `/api/v1/admin/users/{userId}/invitations/revoke` | `identity.user.invite` + step-up TOTP terbaru 300 detik + CSRF | `reason` (8–240), `Idempotency-Key` | Cabut undangan yang masih berlaku |
| POST `/api/v1/auth/invitations/accept` | Public + rate limit + exact Origin/Referer | `token` (32–512), `password` (12–128) | Gunakan undangan sekali pakai; atur kata sandi dan aktifkan User; tidak otomatis membuat sesi login |
| POST `/api/v1/auth/password/reset/request` | Public + rate limit + exact Origin/Referer | `email` (max 320) | Respons umum `{ accepted: true }`; pengguna ACTIVE dengan email terverifikasi yang memenuhi syarat menerima email pengaturan ulang sekali pakai |
| POST `/api/v1/auth/password/reset/confirm` | Public + rate limit + exact Origin/Referer | `token` (32–512), `newPassword` (12–128) | Gunakan token pengaturan ulang satu kali, ubah kata sandi, cabut sesi; tidak otomatis login |
| TARGET — `GET /api/v1/admin/users` belum ada route pada source | `identity.user.read` direncanakan | Filter/pagination DTO belum ditetapkan | Target saja; jangan mengasumsikan DTO atau menyatakan route runtime aktif |
| TARGET — `POST /api/v1/admin/users/{userId}/disable` belum ada route pada source | `identity.user.manage` direncanakan | Request DTO/Idempotency-Key belum diverifikasi pada controller | Target saja; bukan route runtime aktif |
| TARGET — `POST /api/v1/admin/users/{userId}/reactivate` belum ada route pada source | `identity.user.manage` direncanakan | Request DTO/Idempotency-Key belum diverifikasi pada controller | Target saja; bukan route runtime aktif |
| TARGET — `POST /api/v1/admin/users/{userId}/sessions/revoke-all` belum ada route pada source | `identity.session.revoke` direncanakan | Reason, Idempotency-Key, dan fresh step-up perlu dikonfirmasi saat route dibuat | Target saja; bukan route runtime aktif |


### 4. Otorisasi

- `SessionAuthGuard` memverifikasi cookie terhadap session hash, masa berlaku, pencabutan, dan status user.
- `RequirePermissions(...)` mendeklarasikan permission code pada controller/handler.
- `PermissionsGuard` mewajibkan seluruh permission yang diminta tersedia pada kumpulan permission efektif user.
- Effective permissions OWNER dihitung dari role OWNER → role_permissions; effective permissions ADMIN dihitung dari active user_permission_grants per User → permissions. Role ADMIN tidak membawa mapping permission operasional global.
- Permission guard harus dipasang bersama session guard pada setiap endpoint admin yang dilindungi.
- Role grant/revoke hanya mengubah assignment `user_roles` untuk penetapan role ADMIN. Permission grant/revoke mengelola `user_permission_grants` secara individual, hanya oleh OWNER, dengan reason, fresh step-up, CSRF, Idempotency-Key, dan AuditEvent. Revoke permission menandai grant sebagai revoked dan mempertahankan histori; katalog permission dan role_permissions tetap deployment-managed.
- Revoke harus menghilangkan effective permission pada request berikutnya; permission dihitung dari assignment database pada request terautentikasi, bukan dari cache role yang dapat stale. Katalog role dan mapping permission tetap pemasangan-managed.
- Katalog role dan assignment dibaca menggunakan `identity.role.read`. Grant/revoke role `ADMIN` menggunakan `identity.role.manage`, fresh TOTP step-up 300 detik, delegation ceiling, self-target denial, Idempotency-Key, dan AuditEvent sesuai Spesifikasi Keamanan §11.1.
- Tidak ada akses berdasarkan penyembunyian tombol/frontend; semua keputusan dilakukan backend.

### 5. Request security dan audit

- API menggunakan prefix `/api/v1`, Helmet, global DTO validation (`whitelist`, `forbidNonWhitelisted`, `transform`), dan ID permintaan yang diterbitkan server pada header `X-Request-Id`.
- `CORS_ORIGINS` adalah allowlist origin eksplisit dan wajib terisi pada produksi; pemasangan wajib memberikan origin web konkret dan menolak entry `null`, wildcard, atau malformed. Setiap browser unsafe request wajib exact allowlisted Origin; Referer hanya fallback jika Origin tidak ada. Cookie-authenticated/capability mutation juga wajib `X-CSRF-Token` yang terikat pada cookie capability/session. Bootstrap request tanpa otoritas cookie sebelumnya (login dan pembuatan checkout context untuk Open Trip/Private Trip katalog publik) memakai exact Origin/Referer + rate limit/anti-abuse; response sukses menerbitkan cookie dan token untuk mutasi berikutnya. PrivateTripRequest/Offer tidak aktif pada V1. Safe GET/HEAD/OPTIONS tidak boleh mengubah state. Machine-to-machine provider callback diklasifikasikan terpisah dan memakai provider authentication; middleware Origin/CSRF browser harus dipisahkan dari provider callback sebelum callback diaktifkan.
- Login success/denial dan logout menulis `AuditEvent` dalam transaksi yang sama dengan perubahan session jika relevan.
- Audit writer membuang metadata dengan key sensitif dan membatasi panjang payload. Audit failure menggagalkan operasi sensitif (fail closed).
- Session token, password, recovery code, MFA secret, dan bukti identitas tidak dikembalikan ke response atau ditulis ke audit metadata.

#### 5.1 Kontrak synchronizer CSRF token

- Header kanonis adalah `X-CSRF-Token`; token dikirim hanya pada unsafe browser mutation yang memakai session/capability cookie. Token harus cocok dengan otoritas cookie pada request yang sama, diverifikasi constant-time, tidak boleh diterima dari URL/body/query, dan tidak pernah dicatat ke log/audit/analytics. Response yang menerbitkan token menggunakan `Cache-Control: no-store` dan `Vary: Cookie, Origin`.
- Admin: `POST /auth/login` adalah origin-only bootstrap karena belum ada cookie sesi. Response no-store mengembalikan `csrfToken` yang terikat pada cookie sesi baru, termasuk `MFA_PENDING`. `POST /auth/mfa/verify` dan `/auth/mfa/recovery` wajib mengirim token challenge tersebut; setelah autentikasi berhasil, cookie sesi dirotasi/dipromosikan dan response menerbitkan token baru untuk full session. `GET /auth/me` mengembalikan token aktif agar tab yang reload dapat melanjutkan; token konsisten untuk cookie session yang sama sehingga tab paralel tidak saling membatalkan. Logout/session revoke/session rotation menginvalidasi token lama.
- Public Open Trip dan Private Trip katalog: `POST /public/checkout/contexts` tanpa cookie checkout yang ada merupakan bootstrap origin-only; target keduanya adalah Departure. Respons no-store menetapkan cookie context dan mengembalikan `csrfToken` yang terikat pada cookie tersebut. `POST /public/bookings` memakai cookie context + token tersebut. PrivateTripRequest/Offer tetap legacy/deferred.
- PrivateTripRequest/Offer capability endpoints dan Request-grant-bound token flow adalah legacy/deferred, tidak diaktifkan pada NUN V1. Private Trip katalog publik memakai checkout-context bootstrap dengan Departure dan PublicBookingAccessGrant pada Booking standar.
- Penerimaan undangan dan password reset request/confirm tidak menggunakan cookie sesi. Exact Origin/Referer dan rate limit berlaku pada route tersebut; invitation kriteria penerimaan dan password reset confirmation memakai one-time token yang terikat pada user/operation, sedangkan reset request memberi response generik. Jangan meminta synchronizer token dari session yang belum ada.
- Token adalah nilai opaque yang dihasilkan server menggunakan dengan key khusus CSRF per instalasi atas nama cookie + raw cookie secret; token tidak disimpan plaintext. Secret CSRF terpisah dari encryption/provider secrets. Perbandingan constant-time. Token hanya berada di memory frontend. Rotasi/pencabutan otoritas cookie otomatis menginvalidasi token lama.

#### 5.2 Kepemilikan CSRF dan route coverage

Kontrak synchronizer-token berlaku pada seluruh cookie-authenticated mutation; endpoint bootstrap tanpa otoritas cookie memakai exact Origin/Referer dan rate limit sesuai §5.1. Matriks route, positive/negative route coverage, serta kriteria penerimaan coverage dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md) `SecuritySpecification.md` dan [Pengujian dan Rilis](../testing/TestingAndRelease.md) `TestingAndRelease.md`; status penerapan guard dan hasil verifikasi per route hanya dicatat pada `ImplementationProgress.md`.

### 6. Batas kepemilikan

Kebijakan session, MFA, Origin/CSRF, pengelolaan kunci, PII, audit, dan privileged recovery dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). skenario penerimaan, positive/negative route kriteria penerimaan, dan release gate berada pada [Pengujian dan Rilis](../testing/TestingAndRelease.md). Status pekerjaan, source dan evidence pengujian, exact SHA, dan tanggal verifikasi berada pada tracker `ImplementationProgress.md`. Bagian ini memuat endpoint Identity, auth context, dan permission contract untuk integrasi API.

## Booking, Private Trip, Pembayaran, dan Refund

> Bagian ini menetapkan kontrak API Booking, Private Trip, Payment, Cancellation, dan Refund. Nominal dikirim sebagai integer string Rupiah; backend adalah sumber kebenaran harga dan kewajiban pembayaran.

### 1. Aturan umum

- Mutasi public wajib `Idempotency-Key`; key terikat scope dan hash payload. Kunci sama + muatan data sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan conflict.
- Mutasi Admin yang pada [Kontrak API V1](./APIContracts.md) ditandai `Wajib` juga harus mengirim `Idempotency-Key`. Fresh MFA step-up tidak menggantikan idempotency; key tidak boleh digunakan ulang dengan payload berbeda.
- Referensi Booking, kode Offer, UUID, atau token URL bukan bukti otorisasi. Setiap akses ke sumber daya Booking/pembayaran privat memerlukan konteks akses yang telah diverifikasi; endpoint konten publik tetap dapat dibaca tanpa sesi pelanggan.
- Snapshot Booking membekukan product/package/Meeting Point/itinerary/pricing/terms saat transaksi dibuat. Perubahan data master tidak mengubah Booking lama.
- Satu Booking V1 memuat satu TravelProduct dan satu Departure, banyak participant, serta optional trip add-ons. Tidak ada multi-trip cart.
- Participant record terpisah per orang; nama duplikat tidak menjadi identity key.
- PaymentTransaction, PaymentObligation, Refund, dan RefundPayout adalah fakta domain terpisah. PaymentSubmission/PaymentVerification tetap capability generik untuk metode manual pada instalasi lain, tetapi tidak digunakan pada NUN V1 Midtrans.
- Kebijakan pembatalan/refund peserta mengikuti keputusan Owner 9 Desember 2026 dan harus dievaluasi dari snapshot policy serta jumlah yang telah dibayar untuk peserta terkait.
- V1 tidak menyediakan formulir permintaan refund publik. Pelanggan menghubungi Admin melalui kanal resmi; Admin mencatatnya di Dashboard.

### 2. Open Trip Booking

#### 2.0 Konteks checkout anonim dan input data peserta

| Metode & path | Aktor | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| POST `/public/checkout/contexts` | Publik; dibatasi rate | Header `Idempotency-Key`; `checkoutKind`, typed target (`departureId` untuk Open Trip maupun Private Trip katalog publik), `participantCount`; tidak ada Request grant untuk Private Trip katalog publik | Context ID opaque, participant slot ID yang dibuat server, masa berlaku; response menetapkan cookie context host-only Secure/HttpOnly dan mengembalikan `csrfToken` untuk Open Trip maupun Private Trip katalog publik bootstrap | Open Trip dan Private Trip katalog publik memakai origin-only bootstrap dengan target Departure; PrivateTripOffer bukan target checkout V1. Tepat satu typed target; jumlah peserta/slot immutable; context ID bukan credential |
| Tidak ada endpoint input NIK | — | — | — | Foto/scan KTP tidak dikumpulkan pada V1; NIK dikirim sebagai field teks pada payload peserta |

Checkout context adalah state sesi anonim sementara, bukan akun pelanggan, login, undangan peserta, atau bukti identitas. Context terikat pada satu target checkout dan jumlah peserta yang tidak dapat diubah; perubahan salah satunya mewajibkan pencabutan context lama dan pembuatan context baru. Credential cookie tidak pernah dikembalikan dalam JSON atau ditempatkan pada URL. Target V1 untuk Open Trip dan Private Trip katalog adalah satu Departure; keduanya memakai origin-only bootstrap dengan exact Origin/Referer, rate limit, anti-abuse, dan Idempotency-Key, lalu response no-store mengembalikan csrfToken yang terikat pada cookie context. `POST /public/bookings` mengirim token itu melalui `X-CSRF-Token`. PrivateTripRequest/Offer grant flow adalah legacy/deferred dan tidak diaktifkan pada V1. Catatan schema: migration `20261220120000_catalog_tier_checkout_eligibility` menambahkan `PRIVATE_TRIP_BOOKING` yang terikat pada Departure; target ini sudah lolos CI schema/behavior tests. Endpoint dan Booking runtime tetap harus diimplementasikan sebelum kontrak dianggap aktif. `PRIVATE_TRIP_OFFER_ACCEPTANCE` hanya legacy/deferred dan tidak digunakan untuk pemesanan katalog V1. Semua mutasi cookie-capability memvalidasi token + Origin/Referer.

Siklus hidup checkout context hanya mengelola context dan slot peserta. Tidak ada proses unggah, pemindaian, atau penyimpanan foto KTP pada V1.

#### 2.1 Membuat Booking

| Metode & path | Aktor / permission | Permintaan | Respons |
|---|---|---|---|
| POST `/public/bookings` | Public; rate-limited; cookie checkout context valid (ACTIVE untuk pembuatan pertama atau COMPLETED hanya untuk replay idempotent identik) | Header `Idempotency-Key` + `X-CSRF-Token`; body di bawah | Booking reference, status awal, ringkasan snapshot harga/kewajiban pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie`; `meta.csrfToken` baru yang terikat pada booking cookie |

Kontrak request:

```json
{
 "travelProductId": "uuid",
 "departureId": "uuid",
 "pricePackageId": "uuid",
 "meetingPointId": "uuid",
 "booker": {
 "fullName": "Nama pemesan",
 "email": "pemesan@email.com",
 "phone": "081234567890"
 },
 "participantCount": 1,
 "participants": [
 {
 "fullName": "Nama Peserta",
 "dateOfBirth": "1998-05-12",
 "nik": "<16-digit NIK sent over TLS; encrypted by server>",
 "gender": "FEMALE",
 "phone": "081234567891",
 "registeredAddress": "Alamat peserta untuk kebutuhan operasional Trip",
 "hikingBookingCode": null,
 "checkoutParticipantSlotId": "uuid",
 "healthNotes": null,
 "emergencyContact": { "name": "Kontak Darurat", "relationship": "Orang Tua", "phone": "081234567892" }
 }
 ],
 "bookerAttestationVersion": "NUN_WNI_GROUP_DATA_V1",
 "addOns": [
 { "addOnId": "uuid", "quantity": 1 }
 ],
 "paymentPlan": "FULL"
}
```

Aturan:
- Tidak ada `participantConfirmation` pada setiap peserta. Satu `bookerAttestationVersion` pada level checkout/Booking harus bernilai `NUN_WNI_GROUP_DATA_V1`. Versi ini mengikat pernyataan eksplisit Booker bahwa seluruh peserta yang didaftarkan adalah WNI, bahwa data rombongan telah diperoleh dan dimasukkan secara benar untuk pemesanan/perizinan, serta Privacy Notice NUN versi yang ditampilkan. Server membuat timestamp dan menyimpan versi immutable; client tidak mengirim timestamp. Ini adalah deklarasi Booker, bukan verifikasi kewarganegaraan atau bukti bahwa peserta mengisi/meninjau data sendiri.
- Checkout V1 menerapkan eligibility WNI-only. Tidak ada `region`/nationality field, nationality selector, passport field, atau WNA flow pada payload V1. Kebijakan ini tidak boleh dijadikan constraint permanen pada identity model; dukungan WNA kelak memerlukan identity-document abstraction dan perubahan API/schema yang additive.
- Gender menggunakan controlled code `MALE`/`FEMALE`, ditampilkan sebagai `Laki-laki`/`Perempuan`. Panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male`/`Female`.
- `hikingBookingCode` opsional saat checkout. Nilai kosong/null atau field yang tidak dikirim diterima; NUN mengurus registrasi/perizinan sesuai ketentuan destinasi dan Admin melengkapi kode resmi setelah tersedia melalui endpoint Admin yang diaudit. Ketiadaan kode saat checkout tidak membebaskan NUN dari pemenuhan izin sebelum keberangkatan.
- `registeredAddress` selalu merupakan field tetap pada formulir Booking dan bersifat opsional atau wajib berdasarkan `participantRequirements.registeredAddressRequired` pada published Trip snapshot. Backend memvalidasi kebutuhan dari snapshot server-side, bukan dari flag client. Jika wajib, setiap peserta mengirim alamat minimal 8 karakter; jika opsional, alamat boleh tidak dikirim. Nilai yang dikirim dienkripsi; nilai yang tidak diperlukan disimpan sebagai NULL.
- `participantCount` adalah jumlah orang yang dipesan dan dipakai untuk validasi package/capacity. `participants[]` wajib memuat tepat satu object per orang. Field contoh disingkat; seluruh field wajib pada §2.3 harus disediakan. Booker boleh mengisi seluruh object peserta dalam satu sesi checkout; tidak ada pengisian atau konfirmasi individual oleh peserta.
- `pricePackageId` harus milik product yang dipilih, aktif, publik, dalam validity window, dan tersedia untuk Departure. Backend memilih tepat satu `PricePackageTier` yang rentang peserta inklusifnya cocok dengan `participantCount`; client tidak mengirim `pricePackageTierId` atau nominal harga.
- Meeting Point harus diizinkan oleh package dan terdaftar pada Departure; biaya Meeting Point per peserta ditambahkan ke harga tier paket. Add-on yang dikirim harus aktif, tersedia pada ProductAddOn, dan memiliki ProductAddOnEligibility aktif untuk kombinasi produk/paket/Departure yang dipilih; ketiadaan mapping/ketersediaan atau perubahan status sebelum commit ditolak.
- `addOns` bersifat opsional. Field tidak dikirim atau array kosong berarti tidak membeli Add-on; hanya item yang dikirim yang divalidasi, dihitung, dan disimpan. Setiap item memakai `{ addOnId, quantity }`; client tidak mengirim satuan atau harga. Satuan ditentukan dari konfigurasi server: `PER_PARTICIPANT`, `PER_BOOKING`, `PER_UNIT`, atau `PER_GUIDE`. `PER_PARTICIPANT` menerima quantity 0..participantCount dan berarti jumlah peserta yang membutuhkan layanan, tanpa pemetaan nama peserta; `PER_BOOKING` quantity harus tepat 1; `PER_UNIT` dan `PER_GUIDE` mengikuti minimum/maksimum yang dikonfigurasi Admin. Item dengan quantity 0 tidak dibuat sebagai BookingAddOn. Quantity di luar batas ditolak.
- Backend menghitung seluruh nominal dari snapshot yang telah diterbitkan dan konfigurasi harga; permintaan tidak menerima `unitAmount`, `grandTotal`, `discountTotal`, atau `capacityUnits`.
- Payment plan hanya `FULL` atau `DEPOSIT_AND_BALANCE`.
- Jika tanggal Departure dalam kalender `Asia/Jakarta` masih lebih dari H-7, kedua pilihan tersedia. Pada H-7 sampai H-3 (inklusif), hanya `FULL` yang diizinkan untuk Booking baru; backend menolak `DEPOSIT_AND_BALANCE`. Booking normal ditolak mulai H-2 pukul 00.00 WIB.
- Untuk Booking DP yang sudah CONFIRMED, sisa pembayaran dapat diterima sampai H-3 pukul 23.59 WIB. Timestamp penerimaan provider terautentikasi (`settlement_time`, fallback `transaction_time`) menentukan ketepatan waktu; callback yang datang kemudian tidak otomatis membuatnya late bila provider membuktikan settlement sebelum cutoff. Timestamp assignment `balance_due_at` merepresentasikan H-2 00.00 WIB Asia/Jakarta.
- Departure capacity V1 memakai satu slot per peserta untuk Open Trip dan Private Trip katalog. `GROUP` adalah legacy/deferred dan tidak valid untuk Departure V1 baru.
- FULL = satu tahap pembayaran atas grand total sesuai payment policy [Aturan Bisnis](../business/BusinessRules.md) §12.2.5.
- DEPOSIT_AND_BALANCE = satu pembayaran awal dan satu kali pelunasan sebesar collectibleBalance peserta ACTIVE sesuai payment policy [Aturan Bisnis](../business/BusinessRules.md) §12.2.5. Backend menghitung `depositAmount` dari trusted gross Booking total; client hanya memilih payment plan dan tidak mengirim `depositPercentage` atau `depositAmount`. Tidak ada nominal bebas atau payment plan tambahan. Peserta CANCELLED/FORFEITED dikeluarkan dari collectibleBalance; unpaid share CANCELLED tidak dialihkan ke peserta lain dan paid-share CANCELLED mengikuti kebijakan refund snapshot [Aturan Bisnis](../business/BusinessRules.md).
- Transaksi checkout awal mencakup Booking, row BookingParticipant, snapshot harga/terms/kebijakan refund, hanya row BookingAddOn yang benar-benar dipilih (bila ada), PaymentObligation, capacity allocation, PublicBookingAccessGrant, BookingStatusHistory, audit, Outbox, hasil idempotency, dan penyelesaian checkout context. Setiap BookingAddOn dan baris harga terkait membekukan Add-on ID/referensi, nama, pricing unit, quantity, unit amount, currency, dan subtotal yang benar-benar digunakan. `history` berarti BookingStatusHistory, bukan DepartureHistory. Booking dibuat `PENDING_PAYMENT` sebagai record internal checkout/pembayaran dan belum termasuk hasil `GET /admin/bookings` operasional atau hitungan peserta Departure. Ketika pembayaran awal DP 50% atau FULL 100% telah diverifikasi dan Booking menjadi `CONFIRMED`, Booking dan seluruh pesertanya masuk workspace operasional; peserta eligible masuk ke Departure manifest melalui pembacaan Booking dan CapacityAllocation. Tidak dibuat attendance row, check-in record, atau Operations attendance port. Booking yang pernah dikonfirmasi tetap dapat dibaca sebagai riwayat setelah transisi terminal berikutnya. Setiap peserta dikirim sebagai objek terpisah dalam payload checkout; jumlahnya harus sama dengan participantCount dan seluruh required fields harus lengkap sebelum commit.
- Form peserta ditampilkan per orang dalam satu sesi checkout website dan dapat seluruhnya diisi oleh Booker. Satu persetujuan Booker mencakup pengiriman data seluruh peserta. Tidak ada akun pelanggan, konfirmasi individual peserta, token intake, undangan/link peserta, delivery channel, reissue, OTP, atau unggahan foto KTP. NIK dikirim sebagai string dan dilindungi sebagai PII.

Contoh response:

```json
{
 "bookingReference": "",
 "status": "PENDING_PAYMENT",
 "participantCount": 1,
 "participantSummary": {
 "requiredCount": 1,
 "completedCount": 1
 },
 "currency": "IDR",
 "grandTotal": "1000000.00",
 "paymentObligation": {
 "paymentPlan": "DEPOSIT_AND_BALANCE",
 "amountDue": "1000000.00",
 "depositPercentage": 50,
 "depositAmount": "500000.00",
 "balanceAmount": "500000.00",
 "status": "UNPAID"
 }
}
```

Response tidak mengembalikan identity reference lengkap, storage key internal, URL bukti Payment, atau data peserta lain yang tidak dibutuhkan.

Selain response JSON, server mengirim cookie `__Secure-booking-access-{bookingReference}` melalui header `Set-Cookie`. Cookie berisi token acak 256-bit untuk `PublicBookingAccessGrant`; nilai token tidak pernah dimasukkan ke JSON. Detail scope, masa berlaku, rotasi idempotent, dan penanganan kehilangan cookie mengikuti [Model Domain](../domain/DomainModel.md).

#### 2.2 Membaca Booking

| Metode & path | Aktor / permission | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| GET `/public/bookings/{bookingReference}/summary` | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | — | Ringkasan aman Booking, snapshot itinerary/Meeting Point, ringkasan tahap pembayaran | Reference saja tidak cukup |
| GET `/admin/bookings` | `booking.read` | `q` (reference/Booker/Trip), `departureId`, `from`, `to`, `limit` (1–100), `offset` | Booking summaries yang pernah dikonfirmasi: reference/status/confirmedAt, Trip/Departure/date, Booker display name, participant count, DP/FULL, recognized paid/remaining totals | Hard filter `confirmed_at IS NOT NULL`; pending checkout tidak termasuk. Booker email/phone dan seluruh participant PII tidak dikembalikan. Initial read-only list; detail endpoint terpisah belum diimplementasikan |
| GET `/admin/bookings/{bookingId}` | `booking.read` | — | Booking detail + snapshots | Sensitive fields require separate PII permissions |

Ringkasan publik tidak boleh mengembalikan seluruh data peserta. Booker hanya melihat ringkasan Booking dan informasi pembayaran melalui cookie `PublicBookingAccessGrant` yang diterbitkan server setelah checkout berhasil; booking reference saja tidak memberi akses. Tidak ada magic link, payment link, atau OTP pelanggan. PII peserta tidak otomatis ditampilkan kepada Booker; setiap response dibatasi pada kebutuhan dan access scope. Admin melihat PII minimum sesuai permission dan scope Departure/Booking.

#### 2.3 Record peserta dan checkout

BookingParticipant adalah satu record per orang dengan stable `participant_reference`. Full NIK/identity reference bukan primary key dan tidak digunakan sebagai participant ID. Identity reference bila diperlukan dienkripsi; tidak dikembalikan pada response normal dan tidak dicatat di log/AuditEvent.

**Semua data peserta dikumpulkan langsung pada halaman checkout situs web publik.** Form checkout menampilkan satu bagian untuk setiap peserta dalam satu sesi pemesanan. Payload `POST /public/bookings` membawa `participants[]`; jumlah elemen harus sama dengan `participantCount`. Setiap elemen berisi field wajib peserta, `checkoutParticipantSlotId` opaque yang diterbitkan server. Booker mengirim satu deklarasi `bookerAttestation` pada level request/checkout. Tidak ada pemeriksaan upload file identitas atau pembuatan RestrictedEvidenceRecord. NIK divalidasi dan dienkripsi sesuai kebijakan PII.

Tidak ada alur participant intake terpisah: jangan membuat token undangan peserta, secure share link, email/WhatsApp delivery link, endpoint `/public/participant-intake/current`, reissue link oleh Admin, masa berlaku/pencabutan token, atau OTP. Checkout context dan slot peserta hanya state teknis sementara untuk mengikat satu sesi checkout ke target dan jumlah peserta; bukan akun pelanggan, bukan link peserta, dan bukan bukti verifikasi identitas. Tidak ada upload authorization untuk dokumen identitas pada V1. Satu `bookerAttestationVersion` pada checkout adalah deklarasi Booker atas kelayakan WNI dan seluruh data peserta yang diserahkan; peserta tidak melakukan konfirmasi individual. Nilai yang diterima adalah `NUN_WNI_GROUP_DATA_V1`, yang mereferensikan teks pernyataan immutable dan Privacy Notice yang ditampilkan.

> Kontrak detail field/keamanan/transaksi: [Aturan Bisnis](../business/BusinessRules.md) dan [Model Domain](../domain/DomainModel.md). Bagian ini merupakan kontrak API rancangan, bukan runtime yang telah diimplementasikan.

#### Rujukan endpoint checkout context dan slot peserta

Lifecycle checkout context dan slot peserta hanya didefinisikan pada §2.0. Tidak ada endpoint upload/complete/status KTP. `POST /public/bookings` didefinisikan pada §2.1 dan tidak membutuhkan file identitas.

Aturan implementasi:
- Data Pemesan dan Data Peserta adalah bagian berbeda pada checkout; Booker tetap dicatat sebagai pemesan.
- Setiap peserta disimpan sebagai record independen. Booker dapat mengisi seluruh form peserta dalam satu checkout; setiap peserta tidak perlu mengisi atau mengonfirmasi sendiri.
- Backend memvalidasi kelengkapan dan jumlah data peserta sebelum membuat Booking. Jangan membuat placeholder BookingParticipant dengan `full_name` kosong.
- Setiap peserta memiliki stable opaque reference. NIK tidak pernah menjadi primary key.
- NIK ditangani sebagai PII sensitif: enkripsi saat tersimpan, masking, cakupan permission yang sempit, access logging, dan redaksi audit/log. Foto KTP tidak dikumpulkan atau disimpan.
- Tidak ada batas ukuran/MIME atau scanner untuk foto KTP karena V1 tidak menerima unggahan foto/scan KTP.
- Additional mountain/permit-specific documents hanya ditambahkan bila ada persyaratan resmi yang terverifikasi.

**Kebijakan kelayakan identitas:** checkout NUN V1 hanya menerima peserta WNI. Ketentuan ini harus disampaikan dengan jelas pada checkout; payload tidak mengumpulkan field `region`, nationality, country, atau passport. Pengumpulan NIK/KTP saja tidak boleh dinyatakan sebagai bukti bahwa kewarganegaraan telah diverifikasi. Kebijakan WNI-only merupakan kebijakan instalasi NUN, bukan pembatas permanen pada database Core. Dukungan WNA di masa depan harus menambahkan model/kontrak dokumen identitas secara aditif (termasuk jenis dokumen dan negara penerbit), bukan menjadikan NIK sebagai kunci identitas universal. Timestamp dan versi Booker-level checkout attestation dibuat oleh server; client hanya mengirim pernyataan dan tidak boleh menentukan timestamp. NIK disimpan sebagai string (bukan JSON number) agar angka nol di depan tidak hilang; server memvalidasi tepat 16 digit sebelum enkripsi. Kosakata `gender` V1 dikendalikan DB CHECK: `MALE`/`FEMALE`, ditampilkan sebagai `Laki-laki`/`Perempuan`. Pemetaan izin khusus tujuan diperiksa saat onboarding tujuan. `POST /public/bookings` mewajibkan `bookerAttestationVersion: "NUN_WNI_GROUP_DATA_V1"`; server menyimpan `data_attested_by_booker=true`, `data_attested_at`, dan versi tersebut pada Booking. Pernyataan WNI adalah deklarasi Booker, bukan bukti verifikasi kewarganegaraan.

Keputusan skema:
- checkout dan identitas peserta lama yang mengusulkan `BookingParticipantIntake` token/delivery workflow dibatalkan.
- Kontrak schema checkout dan identitas peserta memuat field peserta, attestation Booker tingkat Booking, dan binding slot checkout persisten. Model tidak menyediakan tabel token participant-intake, artefak upload KTP, atau guard KTP-specific pada NUN V1; detail fisik dan migration berada pada [Skema Basis Data](../database/DatabaseSchema.md).
- Tidak ada temporary upload atau RestrictedEvidenceRecord KTP pada V1. NIK dikirim sebagai string, divalidasi 16 digit, dienkripsi, dan dilindungi sebagai PII. Lihat [Kontrak Data Identitas dan Checkout](../security/SecuritySpecification.md).

### 3. Private Trip Request dan Offer — warisan/ditunda, bukan V1

 > **Batas NUN V1:** endpoint Request/Offer pada bagian ini merupakan kontrak warisan/tertunda dan tidak diaktifkan untuk jalur Private Trip V1. Produk Private Trip yang diterbitkan di katalog dipesan langsung melalui Booking publik menggunakan paket/tier harga per peserta. Permintaan perjalanan khusus di luar katalog ditangani langsung oleh NUN di luar sistem; tidak membuat Request/Offer/Booking melalui alur ini. Seluruh tabel route, payload, grant, dan invariant di bawah dipertahankan hanya sebagai referensi historis penyimpanan/kontrak; endpoint tersebut bukan route aktif, bukan kriteria penerimaan V1, dan tidak boleh diimplementasikan untuk alur pelanggan NUN V1.


#### 3.1 Membuat Request

| Metode & path | Aktor | Permintaan | Respons | Invariant |
|---|---|---|---|---|
| POST `/public/private-trip-requests` | Public; rate-limited; exact Origin/Referer; Idempotency-Key; origin-only bootstrap tanpa cookie grant sebelumnya | `travelProductId`, `requestedStartDate`, `requestedEndDate?`, `participantCount`, `booker`, `requirements` | Request reference/status; cookie `PublicPrivateTripRequestAccessGrant` melalui `Set-Cookie`; `csrfToken` opaque dalam response no-store, terikat pada grant | Tidak membuat Booking, Departure allocation final, atau PaymentObligation; grant/token tidak dikembalikan sebagai credential URL atau field selain token CSRF yang disimpan memory-only |

Request fields:
- `booker.fullName` wajib; email/phone sesuai contact policy.
- `requirements` adalah structured JSON dengan schema version/allowlist; bukan arbitrary executable content.
- Request status awal SUBMITTED.
- Private Trip Request bukan Booking dan tidak menahan kapasitas Departure. Kapasitas GROUP dialokasikan saat Offer diterima dan Request dikonversi menjadi Booking secara atomik; V1 tidak menahan kapasitas sementara pada tahap Request.
- Server membuat request-scoped access grant acak minimum 256-bit, menyimpan hash saja, dan mengirim cookie Secure/HttpOnly/SameSite=Lax melalui response. Cookie tidak boleh masuk JSON, URL, log, atau analytics.
- Grant berlaku untuk satu Request saja, masa berlaku maksimum 180 hari, dapat dicabut, dan dicabut ketika Request ditutup atau dikonversi menjadi Booking. Setelah konversi, akses Booking menggunakan `PublicBookingAccessGrant` yang terpisah.
- Kehilangan cookie tidak dipulihkan dengan akun pelanggan, OTP, magic link, atau participant-intake link. Pelanggan menghubungi kanal resmi NUN untuk bantuan Admin yang diaudit; tidak ada transfer grant otomatis ke perangkat lain.

#### 3.2 Akses publik Request dan Offer

| Metode & path | Akses | Response | Aturan |
|---|---|---|---|
| GET `/public/private-trip-requests/current` | Cookie `PublicPrivateTripRequestAccessGrant` valid | Ringkasan Request dan status | Hanya Request yang terikat pada grant; mengembalikan `csrfToken` terikat pada grant dengan `Cache-Control: no-store`; tidak mengembalikan PII peserta atau data internal Admin |
| GET `/public/private-trip-requests/current/offers` | Cookie grant valid | Daftar Offer revision yang ditujukan kepada Request | Hanya Offer milik Request yang sama; hanya field customer-facing |
| GET `/public/private-trip-requests/current/offers/{offerReference}` | Cookie grant valid | Detail Offer SENT yang masih dapat dilihat | `offerReference` hanya locator; cookie tetap wajib; draft/internal notes tidak pernah dikembalikan |

Cookie request-scoped tidak memberi akses ke Booking atau PII peserta. Setiap mutasi memvalidasi Origin/Referer, `X-CSRF-Token` yang terikat pada Request grant, rate limit, status Request/Offer, dan idempotency. `GET /public/private-trip-requests/current` mengembalikan token yang sama secara no-store agar UI dapat pulih setelah reload; token disimpan hanya di memory. Offer revision yang sudah SENT immutable. Tidak ada endpoint publik yang dapat mencari Request berdasarkan email/nomor telepon atau melakukan enumeration. Setelah kriteria penerimaan, Request grant dicabut; `PublicBookingAccessGrant` hanya memberi read access pada V1 dan tidak memerlukan CSRF token sampai ada unsafe mutation endpoint.

#### 3.3 Pengelolaan Request dan Offer oleh Admin (legacy/deferred)

> Seluruh endpoint dan aturan pada §3.3–§3.4 adalah kontrak historis untuk persistence PrivateTripRequest/Offer. Workflow Request/Offer tidak termasuk NUN ADVENTURE V1, tidak boleh diekspos sebagai jalur customer/Admin V1, dan tidak menjadi sumber Booking, harga, Departure, atau kapasitas. Private Trip V1 menggunakan checkout standar melalui Departure + PricePackage tier sebagaimana dijelaskan pada kontrak Booking.


| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/private-trip-requests` | `booking.private_trip.read` | Filters/status/pagination | Request summaries |
| GET `/admin/private-trip-requests/{requestId}` | `booking.private_trip.read` | — | Request + Offer revisions |
| POST `/admin/private-trip-requests/{requestId}/close` | `booking.private_trip.close` + fresh MFA step-up | `targetStatus` (`CANCELLED` atau `CLOSED` sesuai lifecycle), `reason`, `expectedUpdatedAt`, `Idempotency-Key` | Request terminal; seluruh grant aktif dicabut dan seluruh Offer revision DRAFT/SENT menjadi WITHDRAWN secara atomik; kriteria penerimaan yang berlomba diserialisasi oleh parent Request lock |
| POST `/admin/private-trip-requests/{requestId}/offers` | `booking.private_trip.offer` | `Idempotency-Key`; Schedule, participantCount, Meeting Point, itinerary snapshot, lines, currency, validity | DRAFT Offer revision |
| PUT `/admin/private-trip-offers/{offerId}` | `booking.private_trip.offer` | `Idempotency-Key`; mutable DRAFT fields | Updated DRAFT revision |
| POST `/admin/private-trip-offers/{offerId}/send` | `booking.private_trip.offer` + step-up per policy | `expectedUpdatedAt`, `Idempotency-Key` | SENT immutable Offer |
| POST `/admin/private-trip-offers/{offerId}/withdraw` | `booking.private_trip.offer` | `reason`, `expectedUpdatedAt`, `Idempotency-Key` | DRAFT/SENT Offer menjadi WITHDRAWN; snapshot komersial tidak diubah |

Offer payload:
- `travelProductId` harus sama dengan product pada Request.
- `participantCount` adalah jumlah yang disepakati dalam Offer; tidak otomatis sama dengan jumlah yang diminta customer.
- `proposedStartAt` dan `proposedEndAt` wajib berpasangan dan valid saat SENT.
- `meetingPointId` dan `meetingPointSnapshot` wajib berpasangan; snapshot menyimpan nama/alamat/instruksi yang disepakati.
- `itinerarySnapshot` wajib lengkap saat SENT, termasuk untuk custom itinerary.
- `lines[]`: `lineCategory`, `description`, `quantity`, `unitAmount`, `sortOrder`; server menghitung `lineTotal`, subtotal, discount, grand total.
- Line category allowlist: TRIP_SERVICE, TRANSPORT, LODGING. TRANSPORT boleh dipakai untuk format perjalanan apa pun sesuai itinerary; LODGING hanya sebagai komponen Private Trip Camping.
- Currency, product, schedule, participant count, Meeting Point, itinerary, line items, total dan terms dibekukan ketika Offer SENT.
- Perubahan material setelah SENT membuat revision baru; SENT revision tidak diedit.

#### 3.4 Menerima/menolak Offer (legacy/deferred; bukan checkout V1)

| Metode & path | Aktor | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| POST `/public/private-trip-offers/{offerReference}/accept` | Cookie `PublicPrivateTripRequestAccessGrant` valid + `X-CSRF-Token` terikat pada grant + checkout context yang terikat pada Offer; Idempotency-Key | Acceptance, `participants[]` dengan slot refs, payment plan, satu Booker-level checkout attestation | Booking reference, Departure reference, ringkasan kewajiban pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie`; Request grant dicabut | Konversi atomik |
| POST `/public/private-trip-offers/{offerReference}/decline` | Cookie `PublicPrivateTripRequestAccessGrant` valid + `X-CSRF-Token` terikat pada grant; Idempotency-Key | Optional reason | Offer status | Offer revision terminal |

**Kontrak akses Private Trip:** pelanggan membaca Request/Offer melalui cookie `PublicPrivateTripRequestAccessGrant` yang dibuat saat Request dikirim. `offerReference` hanya locator dan tidak pernah menjadi credential. Cookie dibatasi pada satu Request, disimpan hash-only di server, dikirim melalui `Set-Cookie`, dan tidak pernah dikembalikan pada JSON/URL/log. Response create dan `GET /public/private-trip-requests/current` mengembalikan `csrfToken` no-store yang terikat pada grant; semua mutasi Offer mengirimnya di `X-CSRF-Token`. Tidak ada akun pelanggan, OTP, magic link, atau participant-intake link. Penerimaan Offer memerlukan cookie Request yang valid dan checkout context yang terikat pada Offer yang sama; setelah konversi, akses pelanggan beralih ke `PublicBookingAccessGrant` read-only.

Catatan historis (tidak diimplementasikan sebagai alur pelanggan V1): penerimaan penawaran dahulu dirancang melalui halaman checkout/penerimaan penawaran pada website NUN. Pelanggan meninjau Offer yang disepakati, mengisi Data Pemesan dan satu formulir langsung untuk setiap peserta, memilih FULL atau DP, lalu mengirim seluruh data peserta melalui satu Booker-level checkout attestation. Proses penerimaan secara atomik memvalidasi Request/Offer/penerima/kedaluwarsa, membuat atau menetapkan Departure, membuat Booking dan satu BookingParticipant untuk setiap peserta, menyimpan snapshot, alokasi kapasitas GROUP, dan PaymentObligation, kemudian mengubah Offer menjadi ACCEPTED dan Request menjadi CONVERTED. Halaman penerimaan terlebih dahulu membuat checkout context yang terikat pada `privateTripOfferId` tersebut; setiap participant slot terikat pada context itu. Request penerimaan wajib membawa cookie context HttpOnly yang sesuai beserta referensi slot setiap peserta. Jumlah peserta yang dikirim harus sama dengan `participant_count` Offer yang tidak dapat diubah; validasi NIK dan idempotency sama dengan Open Trip. Tidak ada KTP upload intent, claim Restricted Evidence KTP, atau hasil scan KTP. Pelanggan tetap berada di website NUN untuk melihat instruksi dan status pembayaran Midtrans; pelanggan tidak mengunggah foto struk, screenshot QRIS, bukti transfer, atau file pembayaran lain. Tidak ada payment link atau participant intake link terpisah. Satu Request hanya dapat memiliki satu Offer yang diterima dan satu Offer hanya dapat menghasilkan satu Booking. Unit kapasitas GROUP adalah satu unit per rombongan Private Trip; `participant_count` tetap dicatat terpisah untuk manifest.

### 4. Kewajiban pembayaran dan instruksi

#### 4.1 Kontrak kewajiban pembayaran

PaymentObligation dibuat oleh orkestrasi Booking; client tidak dapat membuat atau mengubahnya secara langsung.

| Plan | amount_due | payment stages | Required amounts |
|---|---:|---|---|
| FULL | Grand total | FULL | Nilai penuh sesuai policy [Aturan Bisnis](../business/BusinessRules.md) |
| DEPOSIT_AND_BALANCE | Grand total (gross snapshot) | DEPOSIT lalu BALANCE | Satu pembayaran DEPOSIT agregat sesuai rasio policy [Aturan Bisnis](../business/BusinessRules.md); BALANCE sebesar collectibleBalance peserta ACTIVE setelah lifecycle peserta diterapkan |

- Satu PaymentObligation untuk setiap Booking; pembayaran dinilai terhadap grand total agregat Booking, bukan per BookingParticipant.
- Untuk `DEPOSIT_AND_BALANCE`, request hanya memilih `paymentPlan=DEPOSIT_AND_BALANCE`; backend menghitung `depositAmount` sesuai rasio policy [Aturan Bisnis](../business/BusinessRules.md). Client tidak mengirim `depositPercentage` atau `depositAmount`. Untuk `FULL`, `depositPercentage` tidak dikirim.
- Provider menerima nominal aggregate untuk FULL dan DEPOSIT. BALANCE participant-scoped tersedia untuk satu peserta pada satu maupun beberapa active Departure cohort; nominalnya hanya remainingAmount peserta sasaran. Booker juga dapat memilih satu nominal aggregate collectible balance bila seluruh peserta aktif masih berada pada satu Departure cohort. Setelah Booking memiliki peserta pada lebih dari satu active Departure cohort, BALANCE wajib participantReference dan backend menolak aggregate BALANCE agar tenggat/kewajiban peserta tidak tercampur. Setelah transaksi aggregate terverifikasi, sistem mengalokasikan nominal transaksi ke peserta berdasarkan snapshot komponen harga dan jadwal pembayaran dengan satuan minor mata uang serta largest-remainder dan urutan peserta stabil; total alokasi harus sama persis dengan nominal transaksi. BALANCE participant-scoped dialokasikan 100% kepada peserta yang dituju. Scope pembayaran tidak mengidentifikasi siapa yang mengirim uang.
- PaymentTransaction memiliki keunikan per scope: satu aggregate transaction untuk `(payment_obligation_id, payment_stage)` saat `booking_participant_id IS NULL`, atau satu transaction per `(payment_obligation_id, payment_stage, booking_participant_id)` untuk participant-scoped BALANCE. FULL/DEPOSIT hanya aggregate. Hanya satu attempt BALANCE payable non-terminal yang boleh aktif per PaymentObligation pada satu waktu, lintas aggregate maupun participant-scoped scope; attempt CREATING/PENDING/UNKNOWN mengunci pembuatan attempt BALANCE berikutnya sampai statusnya jelas. Backend mengunci PaymentObligation saat membuat attempt.
- FULL bersifat eksklusif terhadap DEPOSIT/BALANCE.
- Tidak ada cicilan tahap ketiga.
- Masa berlaku transaksi Midtrans awal FULL/DEPOSIT/BALANCE mengikuti masa berlaku yang dikonfigurasi dan dikembalikan provider setelah merchant onboarding. Runtime masa berlaku dan field provider-specific dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md) `RuntimeOperations.md); API hanya mengekspos masa berlaku yang sudah diverifikasi. Jangan mengarang TTL lokal.
- Jika provider menyatakan transaksi expired, backend memeriksa status terkini melalui callback tervalidasi/Get Status. Booking menjadi EXPIRED dan CapacityAllocation dilepas tepat satu kali secara atomik/idempoten hanya setelah masa berlaku provider terkonfirmasi dan tidak ada transaksi sukses sebelum masa berlaku. Callback terlambat tidak otomatis berarti pembayaran terlambat; timestamp transaksi provider yang terautentikasi menjadi dasar rekonsiliasi.
- Deadline pelunasan dan masa berlaku transaksi provider adalah dua kontrak berbeda; deadline bisnis dimiliki [Aturan Bisnis](../business/BusinessRules.md) §12.2.9 dan masa berlaku provider dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md) `RuntimeOperations.md).
- Countdown pada browser hanya presentasi; status provider, timestamp provider, dan state backend adalah sumber kebenaran. Browser tidak dapat mengirim timestamp atau status masa berlaku sebagai bukti pembayaran.
- Status `PaymentObligation` diturunkan dari agregat `PaymentTransaction` yang diakui terhadap gross `amount_due` snapshot; client tidak dapat mengaturnya. `UNPAID` berarti belum ada dana yang diakui; `PARTIALLY_PAID` berarti agregat dana yang diakui lebih besar dari nol tetapi masih di bawah gross `amount_due`; `PAID` berarti agregat dana yang diakui telah memenuhi gross `amount_due`. Status ini bukan ukuran `collectibleBalance` setelah lifecycle peserta berubah. Status Booking merupakan lifecycle terpisah: Booking dapat berstatus `CONFIRMED` sementara PaymentObligation masih `PARTIALLY_PAID` dan saldo masih harus dilunasi.

#### 4.1.1 Gross obligation vs saldo yang masih dapat ditagih

`PaymentObligation.amount_due` tetap merupakan gross Booking snapshot. Untuk collection setelah lifecycle peserta berubah, backend menghitung aggregate `collectibleBalance = SUM(remainingAmount)` hanya bagi peserta ACTIVE. Peserta CANCELLED dan FORFEITED tidak lagi ditagih; unpaid remainingAmount peserta CANCELLED tidak dialihkan ke peserta lain, sedangkan paid-share mengikuti kebijakan refund snapshot. Status PaymentObligation tetap menunjukkan coverage pembayaran terhadap gross amount_due, bukan collectibleBalance. Nominal BALANCE aggregate harus sama dengan collectibleBalance; BALANCE participant-scoped harus sama dengan remainingAmount peserta yang dituju. Instruksi/attempt lama tidak boleh dipakai ulang bila nominal atau scope berubah.

#### 4.2 Membaca alokasi pembayaran per peserta

Ledger alokasi adalah proyeksi internal dari PaymentTransaction aggregate maupun participant-scoped BALANCE. Endpoint ini tidak membuka atau mengubah transaksi provider dan hanya tersedia bagi staf yang memiliki permission khusus.

| Metode & path | Permission | Response | Aturan |
|---|---|---|---|
| GET `/admin/bookings/{bookingId}/payment-allocations` | `payment.allocation.read` | Ringkasan per peserta: `participantReference`, `amountDue`, `paidAmount`, `remainingAmount`, `refundableCeiling`, `forfeitedAmount`, dan rincian alokasi per tahap/transaksi sumber | Scope wajib pada Booking; tidak mengembalikan NIK; total alokasi harus dapat direkonsiliasi ke PaymentTransaction dan PaymentObligation |
| POST `/admin/bookings/{bookingId}/payment-allocation-adjustments` | `payment.allocation.adjust` + fresh MFA step-up | `Idempotency-Key`; `paymentTransactionReference`, `sourceReference`, `reason`, `adjustments[]` berisi minimal dua `participantReference` berbeda dan `amountDelta` bertanda | Hanya untuk menyelesaikan exception rekonsiliasi; server membuat `adjustmentBatchId`; total delta dalam satu batch wajib nol, seluruh peserta harus berasal dari transaksi/Booking yang sama, saldo net tidak negatif dan tidak boleh turun di bawah source_amount Refund aktif yang telah dikomitmenkan; append-only, atomik, idempoten, wajib audit |

Aturan ledger:
- Satu transaksi provider aggregate terverifikasi menghasilkan set alokasi internal peserta yang jumlahnya sama persis dengan nominal transaksi sumber; transaksi BALANCE participant-scoped menghasilkan satu alokasi 100% kepada peserta target.
- Komponen harga yang melekat pada peserta dialokasikan langsung. Komponen bersama tingkat Booking dibagi proporsional berdasarkan subtotal peserta sebelum pembulatan.
- Perhitungan memakai satuan minor mata uang dan largest-remainder; tie-breaker stabil menggunakan `BookingParticipant.id`.
- Underpayment/overpayment yang belum diakui tidak menghasilkan alokasi. Dana dicatat sebagai exception/unapplied receipt sampai Admin menyelesaikan rekonsiliasi.
- Koreksi hanya melalui batch adjustment append-only yang memindahkan nominal antar peserta pada transaksi yang sama; jumlah delta satu batch wajib nol sehingga total alokasi tetap sama dengan transaksi sumber. Batch memerlukan aktor, alasan, source reference, permission, step-up, idempotency, dan audit; saldo net peserta tidak boleh negatif.
- Scope participant-scoped BALANCE menentukan kewajiban peserta yang dilunasi, bukan identitas pengirim dana. Provider tidak digunakan untuk memverifikasi siapa yang melakukan pembayaran.

#### 4.3 Menampilkan instruksi transaksi Midtrans

Halaman pembayaran berada di website NUN dan terikat pada Booking. Pelanggan tetap berada di website NUN untuk memilih metode Midtrans yang tersedia pada akun merchant, melihat instruksi/provider display data, dan memeriksa status. Tidak ada payment link terpisah, hosted checkout redirect eksternal, atau referensi rekening transfer manual pada alur pelanggan V1.

| Metode & path | Aktor | Response | Aturan |
|---|---|---|---|
| POST `/public/bookings/{bookingReference}/payment-attempts` | Cookie `PublicBookingAccessGrant` + CSRF token + allowed Origin | `Idempotency-Key`; body `paymentStage` (`FULL`, `DEPOSIT`, `BALANCE`), optional `participantReference` only for BALANCE | `paymentAttemptId`, stage, backend-calculated amount/currency, provider order reference, status, and `snapToken` | no-store; FULL/DEPOSIT aggregate only; BALANCE without participantReference collects aggregate collectibleBalance, with participantReference collects only that participant remainingAmount; Booker grant remains required and sender identity is not inferred |
| GET `/public/bookings/{bookingReference}/payment-instructions` | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | `bookingStatus`, `paymentPlan`, payment stage/amount/currency untuk FULL/DEPOSIT atau aggregate BALANCE yang masih satu cohort, recognized paid amount, obligation status, latest aggregate attempt/status/provider reference, `snapToken` only while PENDING, `providerExpiresAt`, `balanceDeadlinePassed`, `departureCohorts[]` (Departure aktif dan jumlah peserta), dan `balanceParticipants[]` untuk seluruh peserta ACTIVE yang masih memiliki sisa saldo, baik satu maupun beberapa Departure (participantReference, departureReference, departureStartsAt, remainingAmount, balanceDueAt, deadlinePassed, participant paymentAttempt) | Reference saja tidak cukup. Hanya allowlisted display data yang boleh dikembalikan; `Cache-Control: private, no-store`; `meta.csrfToken` diterbitkan ulang untuk booking access cookie agar POST dapat dilanjutkan setelah refresh; no secret, Server Key, Signature Secret Key, raw provider payload, or internal storage/reference. |
| POST `/public/payments/midtrans/notifications` | Midtrans machine-to-machine callback | Signed provider notification body | ACK result/request correlation | Exact route only; signature verified before Get Status; server reconciles provider status and atomically updates attempt/transaction/allocations/Booking; no browser Origin/CSRF bypass beyond this exact POST path |
| POST `/admin/payments/attempts/{attemptId}/reconcile` | Authenticated Admin with explicit `payment.attempt.reconcile` permission; OWNER bypass | `X-CSRF-Token` + `Idempotency-Key` + reason (8–500 chars) + allowed Origin | Latest Get Status reconciliation result | `no-store`; performs server-to-server Get Status; requires reason/idempotency/CSRF/audit; does not accept customer claims or manual payment proof; ADMIN permission is per-user only, never role-wide |
| GET `/admin/payments/attempts` | Authenticated Admin with explicit `payment.attempt.reconcile` permission; OWNER bypass | Query `q?`, `status?`, `limit?` (default 25, max 100), `offset?` | Paginated non-PII PaymentAttempt projection: Booking reference, Trip/Departure, stage, amount/currency, attempt/provider status, provider order reference, timestamps. Default list hides non-actionable Snap-only PENDING/FAILED/CANCELLED attempts without a real provider status/transaction reference (including internal MIDTRANS_STATUS_NOT_FOUND/MIDTRANS_STATUS_NOT_SELECTED sentinels) and fresh CREATING attempts; UNKNOWN and stale CREATING remain visible. Targeted Booking/order search can reveal hidden attempts for investigation. | `no-store`; read-only; no PII/provider secret; does not alter payment state |
| GET `/admin/payments/obligations/{obligationId}` | `payment.obligation.read` | PaymentObligation, recognized transactions, outstanding/saldo yang masih dapat ditagih sesuai scope | Read-only; PII tetap masked dan tidak ada provider secret. |
| GET `/admin/payments/transactions` | `payment.transaction.read` (TARGET; route belum ditemukan pada source) | Query filter Booking/obligation/stage/provider/date range; `page` default 1, `pageSize` default 20 maksimum 100; response collection standar memuat reference, amount, currency, receivedAt dan pagination meta | Read-only target; error mengikuti envelope/HTTP semantics §4; bukan route runtime aktif. |
| GET `/admin/payments/transactions/{transactionId}` | `payment.transaction.read` + Booking scope (TARGET; route belum ditemukan pada source) | UUID `transactionId`; detail PaymentTransaction: provider/order reference, stage, amount, currency, timestamp, recognition status | Read-only target; error mengikuti envelope/HTTP semantics §4; tanpa raw webhook payload/secret/PII berlebih; bukan route runtime aktif. |

Ketentuan:
- Provider display instructions adalah projection yang dibuat backend dari response Midtrans yang tervalidasi/terikat pada order. Field spesifik dapat berbeda menurut QRIS, Virtual Account, atau e-Wallet; adapter hanya memetakan field yang diperlukan UI dan tidak meneruskan raw response provider.
- `PaymentAttempt.provider_expires_at` mengikuti masa berlaku transaksi yang dikonfigurasi/dikembalikan Midtrans dan diverifikasi. Kolom legacy `payment_instructions.valid_until` tidak digunakan sebagai masa berlaku provider NUN V1; endpoint `payment-instructions` hanya menyajikan projection instruksi dari PaymentAttempt aktif; detail runtime dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md).
- Bila provider tidak mengembalikan masa berlaku, API tidak membuat TTL lokal sendiri. UI menampilkan status yang tersedia tanpa menghitung deadline palsu.
- Jika provider menyatakan transaksi expired, backend merekonsiliasi Get Status dan menerapkan lifecycle Booking/CapacityAllocation sesuai [Aturan Bisnis](../business/BusinessRules.md)/[Model Domain](../domain/DomainModel.md). Late webhook dibandingkan dengan timestamp transaksi provider yang terautentikasi.
- Admin hanya dapat meminta rekonsiliasi status PaymentAttempt melalui Get Status Midtrans server-to-server dengan reason, idempotency, CSRF, dan audit. Admin tidak dapat mengakui dana dari mutasi rekening, membuat PaymentTransaction, atau menandai lunas secara manual. Screenshot/struk WhatsApp hanya petunjuk penelusuran.
- Exact provider response mapping, payment method availability, merchant credentials, masa berlaku configuration, webhook, and settlement behavior wajib diverifikasi saat onboarding Midtrans. Jangan mengklaim metode aktif sebelum konfigurasi dan sandbox/staging tests berhasil.

#### 4.4 Pembayaran otomatis melalui Midtrans — NUN V1

NUN V1 menggunakan Midtrans sebagai jalur pembayaran pelanggan. Pelanggan tidak mengunggah foto struk, screenshot QRIS, bukti transfer, atau file pembayaran lain. Tidak ada endpoint publik `payment-proof-upload-intents`, `payment-submissions`, atau akses binary `PAYMENT_PROOF` untuk checkout NUN V1.

Backend membuat PaymentAttempt untuk PaymentObligation dan tahap pembayaran FULL, DEPOSIT, atau BALANCE. Setiap attempt memiliki referensi pesanan penyedia yang unik. `order_id`/provider reference harus terikat pada satu Booking, PaymentObligation, dan stage; nominal/currency ditentukan backend dan tidak pernah diterima sebagai nilai otoritatif dari browser.

**PaymentAttempt dan Booking Financial Snapshot — kontrak V1 yang disetujui:**

- Booking harus memiliki satu BookingPriceSnapshot immutable sebelum PaymentObligation dibuat. Snapshot memuat komponen harga yang dipilih, unit, kuantitas, harga satuan, currency, subtotal, dan grand total. PaymentObligation.amount_due sama dengan grand total snapshot; perubahan master Catalog/Pricing tidak mengubah snapshot Booking.
- PaymentAttempt adalah record terpisah untuk setiap upaya transaksi Midtrans. Setiap attempt terikat ke satu PaymentObligation dan satu stage (FULL, DEPOSIT, atau BALANCE), menyimpan nominal/currency yang dihitung backend, provider_order_reference unik, status, dan provider masa berlaku bila tersedia.
- Idempotency-Key yang sama dengan request hash sama mengembalikan attempt yang sama. Request berbeda untuk attempt yang masih PENDING/UNKNOWN tidak boleh membuat transaksi payable kedua. Retry hanya setelah status attempt sebelumnya terminal atau Get Status memastikan statusnya.
- Backend membuat transaksi Midtrans Snap dan mengembalikan Snap token yang dibutuhkan frontend melalui respons no-store yang dibatasi pada PublicBookingAccessGrant. Peramban menjalankan Snap di situs web NUN. Server Key dan Signature Secret Key tidak pernah dikirim ke browser.
- Webhook diverifikasi signature dan dicocokkan dengan merchant/environment, order reference, amount, currency, dan provider status. Event yang sama diproses idempoten; event duplikat tidak membuat PaymentTransaction/alokasi kedua. Event out-of-order/ambigu harus direkonsiliasi melalui Get Status.
- PaymentTransaction adalah fakta dana yang telah diakui, bukan attempt atau instruksi. Hanya status provider yang diizinkan dan cocok dengan amount/currency/stage yang dapat membuat PaymentTransaction. Unique sukses per scope: satu aggregate per obligation/stage atau satu participant-scoped BALANCE per obligation/stage/participant; pembayaran duplikat pada scope yang sama, terlambat, atau mismatch masuk PaymentException/reconciliation.
- Status reversal/chargeback/refund dari provider tidak boleh menghapus atau menimpa fakta transaksi historis. Status attempt dan konsekuensi ke Booking/Refund diproses melalui rekonsiliasi domain yang diaudit.
- Raw webhook payload, Server Key, Signature Secret Key, dan credential provider tidak boleh disimpan di response, log, atau snapshot bisnis. Simpan hanya normalized allowlisted fields, digest, provider references, status, dan timestamp yang diperlukan untuk audit/reconciliation.

Notifikasi provider diproses melalui adapter Midtrans terautentikasi pada exact route `POST /api/v1/public/payments/midtrans/notifications` dengan kontrak berikut:
- Endpoint notification adalah exact machine-to-machine route per instalasi, hanya HTTPS, tanpa redirect, tanpa Admin cookie/session, dan tanpa CORS credentials. Route ini tidak membutuhkan Origin/Referer; sebelum callback adapter aktif, global browser-origin middleware harus diubah menjadi route-classified policy sehingga hanya exact callback route ini dikecualikan dari browser CSRF/Origin gate. Tidak boleh ada broad `/webhooks/*` atau all-POST bypass. Handler wajib memverifikasi `signature_key` menggunakan Signature Secret Key Midtrans dan constant-time comparison. Jangan mencatat atau mengembalikan secret/signature mentah. Signature Secret Key adalah credential khusus untuk verifikasi notifikasi; jangan menganggap Server Key sebagai pengganti otomatis. Rotasi secret memakai dual-configuration window yang terkontrol: deploy secret baru, verifikasi traffic dengan secret baru, lalu revoke secret lama; secret disimpan di secret manager dan tidak pernah di database bisnis/log.
- Verifikasi signature dilakukan sebelum menerima event sebagai fakta dana. Cocokkan merchant/provider environment, `order_id` yang dibuat server, `transaction_id`, gross amount, currency, payment type, status code, transaction status, fraud status bila ada, serta timestamp/status provider terhadap PaymentAttempt yang terikat. Status sukses hanya mengikuti status/fraud combination yang diizinkan Midtrans untuk metode terkait; `pending`, `expire`, `cancel`, `deny`, `refund`, atau status lain tidak boleh dipetakan menjadi paid.
- Parser notification harus toleran terhadap field tambahan yang tidak dikenal tetapi tetap memvalidasi tipe dan keberadaan field wajib untuk keputusan bisnis. Jangan menyimpan raw body secara default; simpan hanya allowlisted normalized fields, payload digest, event/reference, signature-validation outcome, dan correlation metadata yang tidak mengandung secret/PII berlebih.
- Claim idempotency/provider event dan unique provider transaction reference/order-stage harus atomik. Identitas event Midtrans mengikat `order_id + transaction_id + transaction_status + status_code`; jangan memakai waktu penerimaan webhook sebagai dedupe key. Duplicate identik menghasilkan ACK tanpa efek samping. `transaction_id` yang sama pada order berbeda tidak boleh menjadi PaymentTransaction kedua: buat PaymentException dan pertahankan attempt terkait dalam EXCEPTION/UNKNOWN sampai diperiksa.
- Webhook handler memverifikasi event dan secara synchronous menyimpan event/idempotency serta memperbarui PaymentAttempt/PaymentTransaction/ledger dalam transaksi database yang atomik dan bounded; commit harus terjadi sebelum respons 2xx. Target respons <5 detik. Bila transaksi durable gagal, kembalikan status non-2xx agar provider dapat retry; jangan mengirim redirect. Tidak perlu dedicated worker untuk V1 kecuali bukti operasional kemudian menunjukkan kebutuhan.
- Event yang out-of-order tidak boleh menurunkan state yang sudah lebih maju (mis. SETTLEMENT/CAPTURE tidak boleh turun menjadi PENDING). Untuk status ambigu/out-of-order, ambil Get Status API dari Midtrans melalui server-side credential dan bandingkan dengan state provider terkini sebelum mutasi. Get Status response juga harus diverifikasi sebagai respons provider yang terautentikasi dan dicocokkan dengan order/transaction ID, merchant, amount, currency, serta environment. Credential/signature verification untuk Get Status memakai Server Key sesuai kontrak API Midtrans dan tetap terpisah dari Signature Secret Key khusus notification; jangan memakai satu credential sebagai pengganti yang lain.
- Rekonsiliasi Get Status dijalankan melalui operasi Admin terbatas atau command terkontrol yang permissioned, reasoned, idempotent, dan diaudit; tidak ada endpoint publik untuk memaksa paid. Pemeriksaan berkala menelusuri PaymentAttempt/transaksi yang masih pending/uncertain dan callback yang hilang, dengan rate limit/backoff sesuai batas provider. Jangan menambah worker khusus hanya untuk memenuhi desain ini. Bila Get Status mengembalikan 404: UNKNOWN tanpa Snap token disimpan sebagai FAILED sehingga attempt baru boleh dibuat; UNKNOWN dengan Snap token yang masih tersimpan dipulihkan menjadi PENDING; CREATING tanpa token hanya dapat ditutup menjadi FAILED setelah grace period 30 detik (timeout Snap create 10 detik) dan hasil 404 otoritatif. Status lain tidak diubah hanya karena 404. Hasil rekonsiliasi tidak boleh membuat duplikasi PaymentTransaction.
- Simpan `provider_transaction_time` dan `provider_settlement_time` terpisah bila disediakan. `PaymentTransaction.received_at` adalah waktu provider yang menunjukkan dana sukses/settled sesuai status yang diakui (gunakan settlement timestamp bila tersedia); jangan menyamakan waktu transaksi dimulai, waktu callback diterima, dan waktu settlement.
- PaymentTransaction hanya diakui bila status provider sukses dan nominal/currency/stage cocok dengan PaymentAttempt yang valid. Ketidaksesuaian, callback atas Booking EXPIRED/CANCELLED, atau status dana yang belum final masuk PaymentException/reconciliation; tidak mengaktifkan Booking atau kapasitas otomatis.
- Provider callback tidak boleh mengirim status Booking/PaymentObligation yang akan langsung dipercaya; backend menghitung transisi dari fakta provider tervalidasi. Browser redirect/return, screenshot pelanggan, dan callback tanpa signature valid bukan bukti pembayaran.

Rujukan implementasi provider: [Midtrans HTTP(S) Notification/Webhooks](https://docs.midtrans.com/docs/https-notification-webhooks), [Signature Secret Key / Access Keys](https://docs.midtrans.com/docs/access-keys), [GET Status API](https://docs.midtrans.com/docs/get-status-api-requests), dan [Best Practices to Handle Notification](https://docs.midtrans.com/reference/best-practices-to-handle-notification). Kontrak adapter harus mengikuti dokumentasi Midtrans terbaru saat onboarding; jangan hardcode retry schedule provider sebagai retry policy internal Core.

#### 4.5 Rekam transaksi dan audit Finance

PaymentTransaction merupakan fakta uang yang diakui dan menjadi sumber Finance CMS. Simpan referensi provider/order, stage, amount, currency, status/fakta settlement yang relevan, `received_at`, serta relasi Booking/PaymentObligation. Simpan metadata event/idempotency dan AuditEvent yang cukup untuk menelusuri callback serta hasil validasi; jangan menyimpan secret, full raw payload yang tidak diperlukan, atau PII berlebihan pada log/AuditEvent.

PaymentTransactionParticipantAllocation tetap dibuat immutable oleh backend dari price snapshot dan stage. Jumlah seluruh alokasi harus sama persis dengan nominal PaymentTransaction. Finance membaca PaymentTransaction, allocation, PaymentException, Refund/Payout, dan reconciliation; Finance tidak mengubah source facts atau memutuskan status pembayaran.

#### 4.6 Batas MediaAsset pembayaran

`PAYMENT_PROOF` dan PaymentSubmission merupakan capability generik untuk instalasi yang secara eksplisit memakai metode pembayaran manual; keduanya tidak digunakan atau diaktifkan pada NUN V1 Midtrans. Jangan membuat MediaAsset, upload intent, atau storage object untuk bukti transaksi Midtrans. `REFUND_PROOF` tetap digunakan bila NUN melakukan refund/return-funds secara manual dan membutuhkan bukti payout yang diunggah Admin.

### 5. Exception pembayaran dan rekonsiliasi dana

PaymentException mencatat event/status Midtrans yang belum dapat diakui sebagai PaymentTransaction (misalnya mismatch, duplikasi, transaksi terlambat, atau status provider ambigu). NUN V1 hanya mengakui fakta pembayaran dari Midtrans yang diverifikasi; tidak ada pembayaran langsung ke Owner atau pencatatan penerimaan dana manual. Pesan dan screenshot/struk peserta melalui WhatsApp hanya konteks penelusuran, bukan sumber receipt atau dasar menandai lunas.

| Metode & path | Permission | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| GET `/admin/payment-exceptions` | `payment.exception.read` | Filter status, provider, tanggal, Booking/obligation | Daftar exception dengan nominal, mata uang, referensi provider, kode exception, status | Tidak menampilkan PII peserta; masking referensi sesuai policy |
| GET `/admin/payment-exceptions/{exceptionId}` | `payment.exception.read` | — | Detail event/provider reference, status, nominal, kode exception, riwayat resolution dan return payout | Scope sesuai Booking/obligation; raw payload/secret/PII tidak diekspos |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents` | `payment.exception.resolve` + fresh MFA step-up | Metadata file JPEG/PNG | `mediaAssetId`, `uploadIntentId`, masa berlaku, private `uploadUrl` dan `uploadHeaders` | `Cache-Control: no-store`; server menetapkan purpose `REFUND_PROOF` + visibility `RESTRICTED` dan mengikat intent ke attempt yang sama |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents/{uploadIntentId}/complete` | `payment.exception.resolve` + fresh MFA step-up | — | Upload status dan scan status | Hanya menyelesaikan upload intent yang terikat pada attempt yang sama; status scan harus CLEAN sebelum attempt dapat diselesaikan sebagai SUCCEEDED |
| GET `/admin/payment-exception-return-payout-attempts/{attemptId}/proof` | `payment.exception.proof.read` + fresh MFA step-up | Reason akses | Binary bukti pengembalian dana | Exception scope; audit sebelum/bersama disclosure; tidak menerima asset dari exception lain |
| POST `/admin/payment-exceptions/{exceptionId}/return-payout-attempts` | `payment.exception.resolve` + fresh MFA step-up | `intendedAmount`, `currency`, `reason`, `Idempotency-Key` | PaymentExceptionReturnPayoutAttempt PENDING | Menyimpan intent transfer; bukan cash-out. |
| POST `/admin/payment-exceptions/{exceptionId}/resolutions` | `payment.exception.resolve` + fresh MFA step-up | `resolutionCode` CLOSE_DUPLICATE/CLOSE_INVALID, `reason`, `Idempotency-Key` | Resolution record | Tidak menerima RETURN_FUNDS langsung; hanya untuk disposition tanpa pengembalian uang. Append-only. |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/unknown` | `payment.exception.resolve` + fresh MFA step-up | `reason`, `externalStatusReference?`, `Idempotency-Key` | Attempt UNKNOWN | Dipakai hanya ketika hasil transfer eksternal belum dapat dipastikan; tidak membuat resolution/cash-out dan menahan retry sampai verifikasi eksternal. Transition PENDING → UNKNOWN hanya sekali/idempoten. |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/succeed` | `payment.exception.resolve` + fresh MFA step-up | `payoutReference`, `uploadIntentId`, `paidAt`, `Idempotency-Key` | Attempt SUCCEEDED + PaymentExceptionResolution RETURN_FUNDS | Hanya setelah transfer berhasil; server mengklaim intent REFUND_PROOF yang CLEAN/RESTRICTED dan terikat pada payout attempt yang sama; client tidak mengirim `proofMediaAssetId`. Completion, intent claim, resolution, AuditEvent atomik. |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/fail` | `payment.exception.resolve` + fresh MFA step-up | `failureCode`, `failureReason`, `Idempotency-Key` | Attempt FAILED | Hanya setelah kegagalan transfer terkonfirmasi; tidak membuat resolution RETURN_FUNDS atau cash-out; retry membuat attempt baru. UNKNOWN harus diverifikasi dahulu dan tidak boleh langsung diubah menjadi FAILED tanpa bukti eksternal. |

Lifecycle PaymentException untuk investigasi/verifikasi status provider, mismatch/duplikasi/late-success, disposition CLOSE_DUPLICATE/CLOSE_INVALID, RETURN_FUNDS, dan metrik kas dimiliki [Model Domain](../domain/DomainModel.md) [Transaction Rules](../domain/DomainModel.md) §§7,13–14. Bagian ini hanya menetapkan route, permission, request, dan response API; tidak ada route aplikasi receipt manual atau aksi mark-paid. Proof, Restricted access, dan audit sensitif mengikuti [Spesifikasi Keamanan](../security/SecuritySpecification.md); upload intent dan MediaAsset lifecycle mengikuti [Operasional Runtime](../runtime/RuntimeOperations.md).

### 6. Permintaan pembatalan dan reschedule oleh pelanggan

V1 tidak menyediakan formulir pembatalan/refund/reschedule publik. Pelanggan menghubungi kanal resmi NUN; Admin mencatat permintaan pembatalan atau reschedule dan menjalankan aksi yang diizinkan melalui Dashboard.

| Metode & path | Permission | Permintaan | Hasil | Aturan |
|---|---|---|---|---|
| POST `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.create` | `Idempotency-Key`; `scopeType=BOOKING` atau `PARTICIPANT`, `participantReference` wajib untuk PARTICIPANT, `requestedByType=CUSTOMER`, `requestReceivedAt` (timestamp saat NUN menerima permintaan melalui kanal resmi; wajib, tidak boleh di masa depan atau sebelum Booking dibuat), `reasonCategory?`, `reason?` | Permintaan pembatalan berstatus SUBMITTED | Admin mencatat kontak pelanggan; participantReference wajib milik Booking tersebut untuk scope PARTICIPANT; replay identik mengembalikan request pertama dan payload berbeda konflik; pengajuan tidak langsung mengubah peserta/Booking |
| GET `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.review` | Filter scope/peserta opsional | Riwayat permintaan | Satu request BOOKING aktif per Booking atau satu request PARTICIPANT aktif per peserta; scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan. Pembatalan Departure oleh NUN memakai DepartureCancellationEvent/Resolution, bukan endpoint ini |
| POST `/admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` | `booking.cancellation.review` + fresh step-up 300 detik | `Idempotency-Key`; `decision` APPROVED/REJECTED, `decisionReason` (8–240 karakter) | Keputusan akhir permintaan dan `policyEvaluationSnapshot` yang dibentuk server (bukan input client) | Scope PARTICIPANT hanya mengubah peserta sasaran menjadi CANCELLED; Booking/peserta lain tetap aktif. Jika seluruh peserta menjadi CANCELLED/FORFEITED, Booking.status tidak berubah otomatis dan tidak ada workflow penutupan Booking tersendiri; manifest mengecualikan semua peserta terminal dan collectibleBalance menjadi nol. Unpaid remainingAmount langsung dikeluarkan dari collectibleBalance dan tidak dialihkan; instruksi BALANCE stale direvoke/supersede atomik. Paid-share mengikuti kebijakan refund snapshot [Aturan Bisnis](../business/BusinessRules.md) §12.2.7–§12.2.9; API tidak memiliki policy percentage sendiri. Unpaid remainder peserta CANCELLED tidak ditagih dan slot mengikuti lifecycle/forfeiture [Aturan Bisnis](../business/BusinessRules.md). Scope BOOKING yang disetujui membatalkan Booking. Tidak otomatis melepas kapasitas atau membuat payout sebelum refund disetujui; seluruh peserta terminal juga tidak menjadi pemicu pelepasan CapacityAllocation. Implementasi REJECTED tidak mengubah Booking/peserta. Persetujuan pembatalan saat ini tetap fail-closed sampai lifecycle approval tersedia; karena itu pembuatan/approval Refund customer-cancellation juga harus fail-closed sampai request berstatus APPROVED dan peserta CANCELLED. Untuk APPROVED, perhitungan refund memakai `policy_timezone=Asia/Jakarta` dan selisih tanggal kalender Jakarta, bukan durasi 24 jam; approval tetap fail-closed sampai integrasi Refund canonical (policy version/rules, paid-share/source reservation, dan Refund request) tersedia serta tervalidasi.
| GET `/admin/bookings/{bookingId}/reschedule-eligibility` | `booking.read` + resource scope | — | Daftar peserta dengan participantReference, currentDeparture/currentDepartureStartsAt, rescheduleUsed, eligibility, requestWindow NORMAL/ADMIN_EXCEPTION/REJECTED, remainingAmount, balanceDueAt, reasons, serta `targetDepartures[]` yang telah difilter backend berdasarkan Trip/package/MeetingPoint/publish/booking window/capacity | Per peserta; tanpa NIK; NORMAL hanya H-14..H-7, ADMIN_EXCEPTION H-6..H-0, dan REJECTED di luar rentang tersebut atau setelah Departure asal dimulai; semua batas memakai tanggal kalender Asia/Jakarta; frontend tidak menetapkan eligibility atau klasifikasi |
| POST `/admin/bookings/{bookingId}/reschedules` | `booking.reschedule.manage` + fresh MFA step-up; Idempotency-Key | `participantReferences[]`, `targetDepartureId`, `requestReceivedAt` (timestamp pesan WhatsApp), `requesterVerified: true` (attestation Admin telah memverifikasi pemohon), `reason`, `specialApproval: { approved: true, approvalReason }` (wajib untuk peserta dengan requestReceivedAt pada H-6..H-0 kalender Asia/Jakarta) | `rescheduleRequestReference`, hasil klasifikasi backend per peserta, status READY/AWAITING_PAYMENT/REJECTED | Mencatat request auditable; pengecualian memerlukan approval Admin. AWAITING_PAYMENT hanya bila target H-3 atau lebih dekat dan remainingAmount peserta belum lunas/terverifikasi; tidak memindahkan peserta sebelum execute; Admin tidak mengirim enum jalur otoritatif |
| POST `/admin/bookings/{bookingId}/reschedules/{requestReference}/execute` | `booking.reschedule.manage` + fresh MFA step-up; Idempotency-Key | — | Daftar participantReference yang dipindahkan/menunggu/blocked, assignment/departure tujuan, status request EXECUTED/PARTIALLY_EXECUTED/AWAITING_PAYMENT/REJECTED | Revalidate eligibility, approval, payment ambiguity, target, capacity dan concurrency; hanya peserta sasaran yang masih eligible dipindahkan. Target lebih dari H-3 boleh menyisakan balance dengan deadline H-3 target; target H-3 atau lebih dekat wajib lunas/terverifikasi sebelum execute |

Permintaan pembatalan, permintaan reschedule, dan keputusan masing-masing merupakan fakta/operasi terpisah. Request scope BOOKING dan PARTICIPANT dikunci melalui Booking row lock; request aktif lintas-scope yang tumpang tindih ditolak. Dua peserta berbeda boleh memiliki request PARTICIPANT aktif bersamaan, sedangkan duplikasi untuk peserta yang sama ditolak. Pembatalan oleh NUN pada tingkat Departure tetap menggunakan DepartureCancellationEvent/Resolution dan bukan BookingCancellationRequest. Reschedule yang diminta pelanggan dicatat Admin melalui kanal resmi dan memindahkan peserta terpilih berdasarkan participantReference; eligibility/frequency/deadline dihitung per peserta dan peserta lain dalam Booking tetap pada Departure assignment masing-masing. Seluruh policy mengikuti [Aturan Bisnis](../business/BusinessRules.md). Reschedule operator sebagai hasil pembatalan Departure oleh NUN tetap melalui resolution operator tersendiri dan mengikuti [Aturan Bisnis](../business/BusinessRules.md) §12.2.6; pelepasan kapasitas dan Refund tetap merupakan operasi terpisah. 

### 7. Refund dan pencairan dana

Intent unggah bukti pencairan Refund dibatasi pada attempt pencairan tertentu dan membuat purpose REFUND_PROOF + visibility RESTRICTED. Upload intent terikat pada RefundPayoutAttempt tersebut dan hanya dapat di-claim satu kali; asset tidak dapat digunakan ulang untuk RefundPayout atau purpose lain. Binary read menggunakan `payment.refund.payout.proof.read` dengan step-up baru, reason, dan audit.

Refund dikelola Admin; tidak ada formulir refund publik. Refund terhubung ke peserta yang dibatalkan dan PaymentTransaction sumber. Nominal eligible dihitung dari atribusi pembayaran peserta yang diturunkan dari price snapshot dan pembayaran agregat Booking; satu Refund dapat merujuk lebih dari satu transaksi sumber bila pembayaran DP dan BALANCE telah terjadi.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/refunds` | `payment.refund.read` | `q?`, `status?`, `limit?`, `offset?` | Refund summaries dengan nominal requested/approved yang dimasking sesuai scope |
| GET `/admin/refunds/{refundId}/payout-attempts` | `payment.refund.read` | UUID Refund | Riwayat attempt, status, reference, failure reason, dan status upload/scan bukti; tidak mengembalikan binary proof |
| POST `/admin/bookings/{bookingId}/refunds` | `payment.refund.create` | `Idempotency-Key`; `participantReference`, `bookingCancellationRequestId`, `reason`; request pembatalan harus milik Booking, scope berlaku bagi peserta, status `APPROVED`, dan peserta berstatus `CANCELLED`; request SUBMITTED/UNDER_REVIEW/REJECTED ditolak. Backend memakai `requested_at` sebagai cancellation effective time, menghitung hak dari policy snapshot dan menentukan seluruh sumber Refund otomatis | REQUESTED Refund + ringkasan alokasi sumber FIFO |
| POST `/admin/refunds/{refundId}/decision` | `payment.refund.approve` + fresh MFA step-up | `decision` APPROVED/REJECTED, `decisionReason`, `Idempotency-Key`; tidak menerima `approvedAmount` | Refund decision; APPROVED hanya jika cancellation request terkait tetap APPROVED dan peserta CANCELLED; APPROVED menetapkan approved_amount sama dengan nominal eligible yang dihitung server, sedangkan REJECTED tetap dapat menolak Refund REQUESTED |
| POST `/admin/refunds/{refundId}/payout-attempts` | `payment.refund.payout` + fresh MFA step-up | `Idempotency-Key`; `intendedAmount` wajib sama persis dengan `Refund.approved_amount`, `externalReference`; untuk Refund customer-cancellation, cancellation request harus tetap APPROVED dan participant CANCELLED | PENDING payout attempt; nominal tidak boleh dipecah menjadi beberapa attempt sukses |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents` | `payment.refund.payout` + fresh MFA step-up | `Idempotency-Key`; metadata JPEG/PNG, maksimal 10 MiB | `mediaAssetId`, `uploadIntentId`, upload method/URL/headers berumur pendek, `uploadExpiresAt`; server menetapkan REFUND_PROOF + RESTRICTED dan mengikat upload intent ke payout attempt yang tepat |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents/{uploadIntentId}/complete` | `payment.refund.payout` + fresh MFA step-up | UUID Refund/attempt/upload intent; body kosong | Verifikasi object storage, checksum/size/MIME, pin version, dan status upload; scan berjalan asinkron; tidak membuat payout atau mengklaim bukti sebelum payout sukses |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/mark-unknown` | `payment.refund.payout` + fresh MFA step-up | `reason`, `providerReference?`, `Idempotency-Key` | Attempt UNKNOWN; Refund tetap PROCESSING; tidak ada payout/cash-out; retry diblokir sampai hasil transfer diverifikasi |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/complete` | `payment.refund.payout` + fresh MFA step-up | `Idempotency-Key`; `decision` SUCCEEDED/FAILED. SUCCEEDED: `amount` harus sama dengan `approved_amount` dan `intendedAmount`, `payoutReference`; untuk Refund customer-cancellation, approval dan status participant CANCELLED divalidasi ulang saat payout sukses, `proofUploadIntentId` yang telah UPLOADED+CLEAN, `paidAt`; FAILED: `failureCode` dan `failureReason`. UNKNOWN wajib menyertakan `verificationReference` eksternal untuk kedua hasil | SUCCEEDED membuat satu RefundPayout dan mengubah Refund PROCESSING→PAID; FAILED menyimpan attempt dan mengembalikan Refund ke APPROVED untuk retry; UNKNOWN tetap PROCESSING sampai diverifikasi |
| GET `/admin/refunds/{refundId}/payouts/{payoutId}/proof` | `payment.refund.payout.proof.read` + fresh MFA step-up | Purpose/reason | Akses baca REFUND_PROOF berumur pendek; wajib scope subject dan AuditEvent |
| POST `/admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.manage` + fresh MFA step-up | `payoutAttemptId`, `externalProvider`, `settlementAccountReference`, `externalTransferReference`, `amount`, `currency`, `transferredAt`, `reason`, `Idempotency-Key` | PENDING_REVIEW exception; hanya jika Refund sudah memiliki satu RefundPayout canonical dan attempt terkait masih PENDING/UNKNOWN |
| POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents` | `payment.refund.payout.exception.manage` + fresh MFA step-up | Metadata file | REFUND_PROOF + RESTRICTED intent terikat pada RefundPayoutException tepat |
| POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/verify` | `payment.refund.payout.exception.manage` + fresh MFA step-up | `proofUploadIntentId`, `verificationReference`, `reason`, `Idempotency-Key` | VERIFIED exception + attempt EXTERNAL_DUPLICATE; bukti bank/provider diperiksa; tidak membuat RefundPayout kedua atau mengubah Refund PAID |
| POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/reject` | `payment.refund.payout.exception.manage` + fresh MFA step-up 300s + CSRF | `proofUploadIntentId`, `reason` (8–240), `Idempotency-Key` | REJECTED exception; proof intent harus UPLOADED, CLEAN, RESTRICTED, terikat pada exception; attempt UNKNOWN menjadi FAILED; AuditEvent atomik |
| POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents/{uploadIntentId}/complete` | `payment.refund.payout.exception.manage` + fresh MFA step-up 300s + CSRF | UUID `refundId`, `exceptionId`, `uploadIntentId`; body kosong | Complete upload verification for the exact exception intent; returns Media Runtime completion result; no idempotency header on this route |
| GET `/admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.read` | Pagination/status | Exception records; binary proof tetap permission terpisah |
| GET `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof` | `payment.refund.payout.exception.proof.read` + fresh MFA step-up | Purpose/reason | Akses binary REFUND_PROOF berumur pendek, scoped, dan diaudit |

- Lifecycle canonical payout: Refund APPROVED→PROCESSING saat satu attempt PENDING dibuat; PENDING→UNKNOWN menahan Refund di PROCESSING dan memblokir retry; PENDING/UNKNOWN→FAILED mengembalikan Refund ke APPROVED; PENDING/UNKNOWN→SUCCEEDED hanya setelah amount tepat, reference, waktu transfer, dan bukti REFUND_PROOF CLEAN+RESTRICTED terikat ke attempt, lalu Refund menjadi PAID. Attempt terminal tidak dapat diubah. UNKNOWN hanya dapat difinalisasi setelah referensi verifikasi eksternal diberikan; untuk SUCCEEDED, bukti transfer dan payoutReference juga wajib.
- Satu Refund hanya memiliki satu RefundPayout canonical sukses sebesar approved_amount. Attempt PENDING/UNKNOWN/FAILED bukan cash-out. Retry setelah FAILED membuat attempt baru; tidak ada retry setelah UNKNOWN sebelum verifikasi. RefundPayoutException tetap hanya untuk transfer tambahan yang diverifikasi setelah canonical Refund sudah PAID dan tidak mengubah Refund/Payout canonical.

Aturan:
- Persetujuan Refund bukan bukti bahwa dana telah dikirim.
- Backend membuat `RefundPolicyCalculationSnapshot` immutable yang mengikat policy/version, Booking/peserta/Departure dari `BookingParticipantDepartureAssignment` yang intervalnya mencakup `cancellation_effective_at` (`assigned_at <= cancellation_effective_at` dan `released_at IS NULL OR released_at > cancellation_effective_at`), departure timestamp, cancellation effective timestamp, policy timezone, days-before-departure, percentage, paid-share, eligible amount, dan currency. `bookings.departure_id` tetap Departure asal checkout setelah reschedule; reschedule sesudah waktu penerimaan pembatalan tidak mengubah basis policy. `days_before_departure` dihitung sebagai selisih tanggal kalender lokal `DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone)`; H-0 berarti tanggal lokal sama, bukan selisih durasi 24 jam. `eligible_amount = ROUND(paid_share_amount * refund_percentage / 100, 0)` dengan PostgreSQL NUMERIC rounding ke Rupiah bulat (positive half-Rupiah 0,5 dibulatkan naik/half-up). `requested_amount` dihitung backend dari snapshot ini; refund percentage dan eligibility window dibaca dari policy version [Aturan Bisnis](../business/BusinessRules.md) §12.2.7; API hanya menyimpan snapshot policy yang digunakan. Admin hanya dapat approve seluruh nominal eligible atau reject; request/decision API tidak menerima nominal bebas atau `approvedAmount`. Untuk entitlement 0%, tidak dibuat Refund/payout reservation bernilai nol.
- Hanya RefundPayout yang berhasil dihitung sebagai refund outflow normal; RefundPayoutException berstatus VERIFIED dihitung pada metrik exceptional refund cash-out terpisah. RefundPayoutAttempt FAILED/UNKNOWN/PENDING tidak dihitung sebagai uang keluar.
- Status `PAID` hanya diberikan setelah tepat satu `RefundPayout` berhasil dengan nominal yang sama persis dengan `approved_amount`, `payout_reference`, dan bukti tersedia. Constraint UNIQUE (`refund_id`) menegakkan satu payout canonical per Refund; payout sukses kedua ditolak sebagai RefundPayout; transfer tambahan yang benar-benar terkonfirmasi dicatat sebagai RefundPayoutException terpisah. Bukti payout menggunakan purpose REFUND_PROOF yang ditetapkan server, bukan media CMS; pembacaan binary memerlukan `payment.refund.payout.proof.read`, step-up terbaru, alasan, dan audit.
- Refund peserta mengikuti policy snapshot [Aturan Bisnis](../business/BusinessRules.md); API tidak menetapkan persentase atau eligibility window kedua. Nilai Refund boleh parsial terhadap paid-share peserta sesuai persentase kebijakan, tetapi payout untuk Refund tersebut harus dibayar sekaligus sebesar approved_amount. Payout parsial terhadap approved_amount dan payout sukses kedua untuk Refund yang sama tidak diaktifkan; payout attempt gagal tetap dicatat terpisah.
- Batas maksimum Refund divalidasi secara atomik terhadap PaymentTransaction dan PaymentObligation sumber; total pengembalian tidak boleh melebihi dana bersih yang benar-benar diterima. `requested_amount` dan source reservation sama dengan nominal eligible hasil policy; saat APPROVED `approved_amount` harus sama persis, bukan nominal discretionary yang lebih kecil.
- Untuk endpoint peserta ini, `bookingCancellationRequestId` wajib agar backend memakai timestamp penerimaan permintaan pembatalan yang dicatat NUN (`booking_cancellation_requests.requested_at`), bukan waktu Admin memproses/menyetujui. Request harus berstatus SUBMITTED/UNDER_REVIEW, milik Booking, dan scope BOOKING atau PARTICIPANT yang mencakup peserta sasaran. Jalur pembatalan operator/resolution adalah use case terpisah.
- Admin tidak memilih `paymentTransactionReferences[]` dan tidak membagi nominal Refund ke transaksi DP/pelunasan. Backend mengambil seluruh PaymentTransaction terverifikasi yang memiliki alokasi net positif untuk BookingParticipant yang sama, lalu mengalokasikan `requested_amount` otomatis dengan FIFO berdasarkan `received_at ASC`, kemudian `payment_transaction_id ASC` sebagai tie-breaker. Setiap transaksi hanya menyumbang sisa refundable share setelah dikurangi seluruh reservasi Refund aktif (`REQUESTED`, `APPROVED`, `PROCESSING`, `PAID`); alokasi berlanjut ke transaksi berikutnya sampai nominal terpenuhi. Jika total refundable share yang tersedia tidak mencukupi, request ditolak dan tidak ada Refund/snapshot/source row yang tertinggal. Sumber dan nominal per transaksi disimpan pada `RefundPaymentTransactionSource` append-only dalam transaksi yang sama. FIFO hanya menentukan atribusi sumber dana; tidak mengubah paid-share, persentase/eligibility policy, requested amount, keputusan Admin, atau payout.
- Keputusan pembatalan operator `FULL_REFUND` mengikuti [Aturan Bisnis](../business/BusinessRules.md) §12.2.6; backend membuat satu Refund per peserta dan menghubungkannya ke seluruh transaksi sumber yang memiliki alokasi untuk peserta yang sama. Request tidak boleh menerima nominal bebas dari client.
- Operator cancellation `RESCHEDULE` transfers capacity to another Departure without additional charge and preserves original price snapshot.
- Kebijakan pembatalan peserta dan reschedule mengikuti policy version [Aturan Bisnis](../business/BusinessRules.md) §12.2.6–§12.2.7; API hanya menerapkan snapshot dan menolak input nominal/persentase bebas.

### 8. Permission dan akses data sensitif

Katalog permission, resource scope, step-up, serta role mapping dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). Route table di bagian dokumen ini hanya merujuk capability yang diperlukan oleh setiap endpoint. NUN V1 menggunakan Midtrans otomatis; permission `payment.submission.*` dan alur customer payment-proof tidak diberikan. Pembacaan identitas lengkap, payout proof, dan PaymentException evidence tetap memerlukan permission terpisah, scope resource, step-up, dan AuditEvent sesuai [Spesifikasi Keamanan](../security/SecuritySpecification.md).

### 9. Kode kesalahan domain

| Kode kesalahan | HTTP | Kondisi |
|---|---:|---|
| `BOOKING_NOT_ACCESSIBLE` | 404 | Caller has no verified access to Booking |
| `DEPARTURE_NOT_BOOKABLE` | 409 | Departure/status/booking window invalid |
| `DEPARTURE_TRANSITION_INVALID` | 409 | Departure status transition is not allowed for this actor/use case |
| `DEPARTURE_HAS_ACTIVE_ALLOCATIONS` | 409 | Schedule changes are blocked while active capacity allocations exist |
| `CAPACITY_REDUCTION_BELOW_ALLOCATION` | 409 | New capacity total is lower than active allocated units |
| `CAPACITY_RECONCILIATION_REQUIRED` | 409 | Capacity counter differs from active allocation ledger |
| `DEPARTURE_CAPACITY_UNIT_INVALID` | 422 | Capacity unit does not match the TravelProduct participation type |
| `TRAVEL_PRODUCT_NOT_PUBLISHED` | 422 | Departure cannot be published until its TravelProduct has a published revision |
| `CAPACITY_UNAVAILABLE` | 409 | Atomic allocation fails |
| `RESCHEDULE_LIMIT_REACHED` | 409 | One or more targeted participants have already used their one permitted reschedule |
| `RESCHEDULE_WINDOW_CLOSED` | 409 | Participant request timestamp falls outside the normal/special policy windows for that participant's active Departure |
| `RESCHEDULE_TARGET_INCOMPATIBLE` | 422 | Target Departure incompatible with the same Trip/format/package or not published/bookable |\n| `RESCHEDULE_PAYMENT_REQUIRED` | 409 | Special-window participant still has an unpaid remainingAmount or an ambiguous/non-terminal payment attempt |\n| `RESCHEDULE_PARTICIPANT_INELIGIBLE` | 409 | Participant is terminal, has no active assignment, or has already used the one-time reschedule entitlement |
| `PACKAGE_NOT_BOOKABLE` | 422 | Package inactive/unpublished/out of validity |
| `MEETING_POINT_NOT_ALLOWED` | 422 | Meeting Point not valid for package/Departure |
| `PRICE_CHANGED` | 409 | Client quote no longer matches authoritative server price |
| `IDEMPOTENCY_CONFLICT` | 409 | Same key with different payload |
| `PAYMENT_STAGE_INVALID` | 422 | Stage conflicts with payment plan/current recognized facts |
| `PAYMENT_STAGE_ALREADY_RECOGNIZED` | 409 | Stage already has recognized transaction |
| `PAYMENT_EVIDENCE_NOT_PRIVATE_OR_CLEAN` | 422 | Evidence cannot be accepted |
| `PAYMENT_AMOUNT_MISMATCH` | 409 | Claimed/verified amount differs from expected stage; exception review required |
| `REFUND_EXCEEDS_RECEIVED` | 409 | Refund exceeds source recognized funds/remaining ceiling |
| `REFUND_CANCELLATION_REQUEST_NOT_ELIGIBLE` | 409 | Cancellation request is not customer-originated, not pending review, or does not cover the selected participant |
| `REFUND_NOT_DECISION_PENDING` | 409 | Refund is not in REQUESTED state; approve/reject decision is already closed |
| `REFUND_DEPARTURE_ASSIGNMENT_AMBIGUOUS_OR_MISSING` | 409 | No unique participant Departure assignment covers the recorded cancellation receipt timestamp |
| `REFUND_DEPARTURE_ASSIGNMENT_CHANGED_RETRY` | 409 | Participant's Departure assignment changed between preflight and locked validation; retry with current state |
| `REFUND_ALREADY_CREATED_FOR_CANCELLATION` | 409 | A Refund already exists for this participant and cancellation request |
| `REFUND_ALREADY_RESERVED_FOR_PARTICIPANT` | 409 | Participant already has another active Refund reservation |
| `REFUND_SOURCE_BALANCE_INSUFFICIENT` | 409 | Verified participant source allocations cannot cover the full policy-eligible amount after active reservations |
| `REFUND_NOT_ELIGIBLE` | 422 | Policy percentage produces no positive Refund entitlement; no zero-value Refund is created |
| `REFUND_POLICY_SNAPSHOT_MISSING` / `REFUND_POLICY_SNAPSHOT_INVALID` | 422 | Booking has no usable accepted policy/version snapshot |
| `REFUND_NO_RECOGNIZED_PARTICIPANT_PAYMENT` | 422 | Participant has no positive net payment allocation recognized by the payment ledger |
| `REFUND_BOOKING_NOT_CONFIRMED` / `REFUND_PARTICIPANT_NOT_ACTIVE` | 422 | Booking or participant is not eligible for a participant cancellation Refund |
| `REFUND_NOT_APPROVED` | 409 | Payout attempted before approval |
| `REFUND_PROOF_REQUIRED` | 422 | Success cannot be recorded without proof/reference |

### 10. Pemilik kriteria penerimaan

skenario penerimaan, kriteria penerimaan scenario, dependency, residual risk, dan release gate dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md). Status pekerjaan, source dan evidence pengujian, exact SHA, dan verifikasi environment hanya dicatat pada tracker `ImplementationProgress.md`. Kebijakan bisnis yang sudah dikonfirmasi tetap dimiliki [Aturan Bisnis](../business/BusinessRules.md) dan tidak dibuka kembali pada bagian dokumen API.

## CMS, Katalog, Pricing, dan Scheduling

> Bagian ini menetapkan kontrak API domain CMS/Catalog/Pricing/Scheduling. Path, payload, response, permission, dan kode kesalahan menjadi acuan DTO/OpenAPI. Semua identifier UUID, timestamp ISO 8601 UTC, nominal uang integer string Rupiah, dan response envelope mengikuti [Kontrak API V1](./APIContracts.md).

### 1. Konvensi domain

- `expectedRevisionId`/`expectedUpdatedAt` tetap wajib pada update yang mensyaratkannya; idempotency tidak menggantikan kendali perubahan bersamaan.

- Pembacaan publik hanya mengambil revisi/snapshot yang telah diterbitkan. Pembacaan Admin dapat melihat draf sesuai permission.
- `expectedRevisionId` wajib untuk update/publish revision agar stale editor tidak menimpa perubahan terbaru.
- `contentSnapshot` adalah JSON terstruktur yang divalidasi terhadap `templateKey`/`schemaVersion` allowlist. Ini bukan arbitrary page layout.
- Publish memvalidasi seluruh relasi dan media secara atomik; cache publik hanya berubah setelah commit.
- Record yang sudah dirujuk Booking/revision historis tidak di-hard-delete. Gunakan inactive/archive/unpublish sesuai lifecycle.
- Media binary berada di private object storage. `storageKey` tidak pernah dikirim sebagai URL publik.
- Error code domain yang digunakan: `REVISION_CONFLICT`, `INVALID_TEMPLATE`, `INVALID_CONTENT_SCHEMA`, `MEDIA_NOT_PUBLISHABLE`, `RESOURCE_ALREADY_REFERENCED`, `PACKAGE_SLOT_LIMIT`, `PACKAGE_NOT_BOOKABLE`, `MEETING_POINT_NOT_ALLOWED`, `ITINERARY_INCOMPATIBLE`, `CURRENCY_MISMATCH`, `PRICE_CONFIGURATION_INCOMPLETE`, `DEPARTURE_NOT_BOOKABLE`, `CAPACITY_UNAVAILABLE`.

### 2. CMS pages dan SiteConfiguration

#### 2.1 Endpoint Page

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/cms/pages` | `cms.page.read` | No query filters in the current V1 route | Page summaries + current draft/published revision IDs; current runtime returns TEAM_DIRECTORY pages | Draft visibility Admin-only; pagination/filter parameters are not part of this route until separately implemented and accepted |
| POST `/admin/cms/pages` | `cms.page.create` | `Idempotency-Key`; `slug`, `templateKey`, `contentSnapshot` (schemaVersion + templateVersion + fixed content fields), `mediaAssociations[]?` | `{ pageId, revisionId, slug, status, replayed }` | Static Page only; slug unique; code-owned template allowlist; media associations validated separately; replay preserves all first-result fields and sets `replayed: true` |
| GET `/admin/cms/pages/{pageId}` | `cms.page.read` | — | Page identity, pointers, draft and published revision metadata | Content access follows permission |
| PUT `/admin/cms/pages/{pageId}/draft` | `cms.page.update` | `expectedRevisionId`, `contentSnapshot`, `mediaAssociations[]?` | New draft revision + revision number | Optimistic concurrency; template/schema version validated; immutable prior published revision |
| POST `/admin/cms/pages/{pageId}/preview` | `cms.page.preview` | `revisionId` | Preview projection + revision ID | Authenticated, no public cache |
| POST `/admin/cms/pages/{pageId}/publish` | `cms.page.publish` | `expectedRevisionId` | Published revision metadata | Step-up per security policy; audit/outbox |
| POST `/admin/cms/pages/{pageId}/unpublish` | `cms.page.publish` | `reason` (optional) | Owner status UNPUBLISHED; last published revision retained | Does not delete history |
| POST `/admin/cms/pages/{pageId}/rename-slug` | `cms.page.update` | `newSlug`, `expectedRevisionId` | New slug + SlugRedirect | Explicit operation; atomic redirect; reject collision/cycle |

Create/update request example:

```json
{
 "slug": "tentang-kami",
 "templateKey": "ABOUT",
 "contentSnapshot": {
 "schemaVersion": 1,
 "templateVersion": 1,
 "content": {
 "hero": {
 "title": "Tentang NUN ADVENTURE",
 "subtitle": "Konten yang dikelola Admin."
 },
 "story": {
 "heading": "Cerita Kami",
 "body": "Restricted rich-text content."
 }
 },
 "mediaSlots": { "heroImage": "HERO" },
 "seo": {
 "title": "Tentang Kami",
 "description": "Deskripsi halaman",
 "canonicalPath": "/tentang-kami"
 }
 },
 "mediaAssociations": [
 {
 "mediaAssetId": "uuid",
 "usageRole": "HERO",
 "sortOrder": 0,
 "altText": "Pemandangan perjalanan"
 }
 ]
}
```

Contoh ini menggambarkan schema template tetap. Template key, templateVersion, definisi section/field, dan media role yang diizinkan berasal dari CmsTemplateRegistry yang dimiliki kode; API menolak key/field yang tidak dikenal. PageRevisionMedia merupakan penyimpanan asosiasi media kanonis; contentSnapshot tidak pernah berisi storage URL atau storage_key. Admin dapat mengubah nilai dan mengurutkan ulang item yang secara eksplisit dapat diulang oleh template, tetapi tidak dapat mendefinisikan tipe komponen baru atau layout bebas. Endpoint ini hanya membuat CMS Page statis; halaman detail Open Trip/Private Trip merupakan record TravelProduct milik Catalog.

Kontrak Page runtime mendukung template tetap `HOME`, `ABOUT`, `CONTACT`, `FAQ`, `POLICY`, dan `TEAM_DIRECTORY`. Template `FAQ` menggunakan `content.title` wajib dan `content.intro` opsional; daftar pertanyaan/jawaban hanya berasal dari published SiteConfiguration `faqs[]` dan tidak boleh disalin ke PageRevision. Route Admin menggunakan prefix `/admin/cms/pages`: GET daftar/detail, POST create (wajib `Idempotency-Key`), PUT `/{pageId}/draft`, POST `/{pageId}/preview` (body `revisionId`), POST `/{pageId}/rename-slug` (body `newSlug` + `expectedRevisionId`), POST `/{pageId}/publish` (body `expectedRevisionId`), dan POST `/{pageId}/unpublish` (body `expectedPublishedRevisionId`). Public lookup slug lama mengembalikan HTTP 308 ke `/public/pages/{newSlug}`; redirect lama diratakan saat rename berikutnya agar tidak membentuk chain. Create/update/preview/publish/unpublish menggunakan payload sesuai DTO runtime. Update setelah Page dipublikasikan memakai `expectedRevisionId` yang menunjuk published revision untuk membuat draft baru; update draft berikutnya menunjuk current draft revision. Asosiasi media Page disimpan per revision melalui `PageRevisionMedia`. Update draft menerima `mediaAssociations` sebagai penggantian daftar asosiasi revision baru; bila field tidak dikirim, asosiasi revision sumber dipertahankan. `mediaSlots` hanya menerima slot tetap `heroImage`, `sectionImage`, `gallery`, dan `ogImage` yang masing-masing dipetakan ke role `HERO`, `SECTION_IMAGE`, `GALLERY_IMAGE`, dan `OG_IMAGE`. Publish mengunci asset dan mensyaratkan purpose CMS_CONTENT, scan CLEAN, visibility PUBLIC, latch delivery kosong, object version tersedia, serta varian publik thumbnail/display cocok dengan versi dan checksum sumber. Public projection menyelesaikan URL melalui MediaDeliveryService dan tidak mengembalikan storage key. Template `TEAM_DIRECTORY` tidak menggunakan Page media karena foto profil dikelola oleh TeamMemberProfile. Schema V1 yang aktif: HOME (`hero` wajib, `story` opsional, `highlights` opsional maksimal 8); ABOUT (`hero` dan `story` wajib, `highlights` opsional); CONTACT (`title` wajib, `intro` opsional; kanal resmi tetap dari SiteConfiguration); POLICY (`title` wajib, `sections` 1–30 dengan `heading` dan `body`; `intro` dan `lastUpdated` opsional). Seluruh template menolak field tak dikenal dan markup. Page media association memakai `PageRevisionMedia`; jangan menaruh asset ID, storage URL, atau storage key di `contentSnapshot`.

#### 2.2 Endpoint konfigurasi situs

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| POST `/admin/cms/site-configuration/provision` | `cms.site_configuration.manage` | Empty body; authenticated Owner session + CSRF | Provisioning result; first call creates starter FAQ/Policy Page drafts, FAQ source records, Header/Footer menus, and SiteConfiguration DRAFT revision; later calls return no-op | Explicit installation operation; one PostgreSQL transaction + installation advisory lock; no API-startup execution; if PRIMARY exists, do not inspect, repair, recreate, or overwrite any starter records; partial pre-existing source collisions without PRIMARY abort and roll back |
| GET `/admin/cms/site-configuration` | `cms.site_configuration.read` | — | Singleton owner + revision pointers | One installation-level configuration |
| PUT `/admin/cms/site-configuration/draft` | `cms.site_configuration.manage` | `expectedRevisionId`, editable `contentSnapshot` (`header`, `footer`, `headerCta`, `seo`, `contact`, `social`), `mediaAssociations[]?` (zero or one `{ mediaAssetId, usageRole: BRAND_LOGO, altText }`) | New immutable DRAFT revision | Backend captures active items from `HEADER_PRIMARY` / `FOOTER_PRIMARY` and published FAQ source records in the same transaction; clients cannot supply navigation or FAQ snapshots. The optional single `BRAND_LOGO` association is shared by Header and Footer and stored in the existing revision-media table |
| POST `/admin/cms/site-configuration/preview` | `cms.site_configuration.read` | `revisionId` | Preview snapshot | Owner-only pada baseline V1; backend tetap menegakkan permission |
| POST `/admin/cms/site-configuration/publish` | `cms.site_configuration.manage` | `expectedRevisionId` | Published revision metadata | Publishes navigation/FAQ/header/footer together; media must be CLEAN + PUBLIC + latch NULL; use `cms.media.manage` MakeMediaPublic before publish |
| POST `/admin/cms/site-configuration/unpublish` | `cms.site_configuration.manage` | `reason` | Owner status UNPUBLISHED | Last published revision retained |

SiteConfiguration adalah batas publikasi global website. NavigationMenu/NavigationItem dan FAQ source records merupakan data editing; perubahan source tidak langsung mengubah situs web publik. Draft SiteConfiguration harus dipreview, seluruh invariant snapshot divalidasi, lalu published pointer diganti secara atomik. Jika publish gagal, published snapshot sebelumnya tetap aktif.

Media SiteConfiguration menggunakan paling banyak satu asosiasi `BRAND_LOGO` per revision; asset yang sama dipakai oleh Header dan Footer. `altText` wajib dan `caption` bernilai null. Public Site response menyertakan `brandLogo: PublicMediaRef | null`; media diselesaikan melalui `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` dan hanya dikembalikan bila purpose `CMS_CONTENT`, scan `CLEAN`, visibility `PUBLIC`, delivery latch kosong, tidak sedang dihapus, serta varian publik sesuai object version/checksum. Tidak ada storage locator, MediaAsset ID, atau signed storage URL pada response publik.

Header/Footer diproyeksikan sebagai kelompok terpisah: headerNavigation dan footerNavigation, keduanya array item flat tanpa children. headerCta merupakan objek terpisah dan nullable. Setiap item navigasi mendukung label, target PAGE/URL/SYSTEM_ROUTE, urutan, dan status aktif; Owner dapat mengubah label/target/urutan, menambah, menyembunyikan/menonaktifkan, dan menghapus item. Label tidak harus sama dengan judul Page tujuan. PAGE harus merujuk slug Page yang published; URL harus absolut HTTP/HTTPS; SYSTEM_ROUTE harus key allowlisted dan tidak menerima path bebas (V1: TRIP_CATALOG). Frontend memetakan key stabil tersebut ke route aktual. CTA tetap hanya PAGE atau URL dan tidak membuat transaksi. Paket Trip menggunakan SYSTEM_ROUTE TRIP_CATALOG; kategori perjalanan ditemukan melalui filter/pencarian katalog.

Provisioning satu kali ketika SiteConfiguration PRIMARY belum ada membuat satu Header Menu, satu Footer Menu, dan seluruh starter content dalam satu transaksi. Jika konfigurasi sudah ada, retry menjadi no-op: tidak menambal menu/item yang hilang, tidak membuat ulang item yang sengaja dihapus Owner, tidak membuat duplikat, dan tidak menimpa perubahan Owner. Setelah inisialisasi, CMS adalah sumber kebenaran. Tidak ada endpoint create menu; pengelolaan dilakukan pada source menu yang telah diprovision.

Pencarian Page publik hanya menyajikan revisi yang telah diterbitkan. Draft, unpublished, atau Page yang dihapus menghasilkan HTTP 404; redirect slug lama hanya berlaku bila ada SlugRedirect eksplisit yang valid. Jika target Page navigation item menjadi tidak tersedia, public projection menyembunyikan item tersebut, CMS mempertahankan item dan menampilkan warning kepada Owner, tanpa penghapusan otomatis. Item invalid yang dapat diisolasi tidak membatalkan publish bagian lain yang valid; kegagalan schema/media/concurrency/invariant snapshot tetap membatalkan publish secara atomik.

Untuk POST Navigation replacement, FAQ create/update, Gallery create, CMS Page create, dan Team Member create, replay sukses dengan payload sama mengembalikan response snapshot operasi pertama (hanya field `replayed` yang memang menjadi bagian DTO dapat berubah). Replay tidak membuat audit/event kedua. Record lama yang memiliki key tetapi tidak memiliki snapshot yang diperlukan mengembalikan `IDEMPOTENCY_RESULT_UNAVAILABLE` tanpa membaca resource terkini atau menjalankan mutasi ulang. FAQ reorder, Team Member reorder, dan Gallery item replacement menghasilkan DTO deterministik dari request kanonis; replay tidak menambah field `replayed` jika response pertamanya tidak memakai field tersebut.

SEO global menjadi default; metadata khusus milik Page/Catalog resource harus mengungguli global bila tersedia, dengan fallback global saat metadata khusus tidak tersedia. Public Page DTO saat ini menyebut title, description, dan canonicalPath, sementara Public Site DTO memiliki title, description, canonicalPath, dan robots; dukungan SEO khusus Catalog/Destination belum dinyatakan lengkap pada kontrak public resource. **NEEDS TECHNICAL SPECIFICATION:** allowlist dan response SEO per resource serta fallback wiring lintas owner. Catatan produk ini tidak menambah field SEO, indexing rule, canonical behavior, atau Open Graph DTO.

#### 2.3 Pengeditan sumber Navigasi dan FAQ

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/cms/navigation-menus` | `cms.navigation.read` | — | Menu list and items | Source/editing records |
| PUT `/admin/cms/navigation-menus/{menuId}/items` | `cms.navigation.manage` | `items[]`: `id?` (UUID; client supplies UUID for new items and existing IDs are retained), `label`, `targetType` (`PAGE`, `URL`, or `SYSTEM_ROUTE`), `targetValue` (published Page slug, absolute HTTP/HTTPS URL, or allowlisted route key; V1 key: `TRIP_CATALOG`), `sortOrder`, `isActive` | Validated flat ordered item list in camelCase | Whole replacement is transactional; omitted items are removed, retained UUIDs are updated in place, new UUIDs are independent items; duplicate IDs/order, malformed target, unavailable PAGE on direct edit, and legacy `parentId` input are rejected. If an existing target becomes unavailable later, item is retained in CMS with Owner warning and omitted from public projection until valid again |
| GET `/admin/cms/faqs` | `cms.faq.read` | Query: `category`, `isPublished` | FAQ items | Source/editing records |
| POST `/admin/cms/faqs` | `cms.faq.manage` | `question`, `answer`, `category?`, `sortOrder`, `isPublished` | FAQ item | Included in next SiteConfiguration publication; `sortOrder` must be unique |
| PUT `/admin/cms/faqs/{faqId}` | `cms.faq.manage` | Mutable FAQ fields | Updated FAQ item | Audit changes; a supplied `sortOrder` must be unique |
| POST `/admin/cms/faqs/reorder` | `cms.faq.manage` | `Idempotency-Key`; `faqIds[]` berurutan | `{ faqIds }` | Seluruh ID wajib berasal dari scope yang diizinkan; deterministic replay memiliki response shape yang sama |

FAQ, Navigation, dan kontak publik adalah data sumber/draft yang dapat diubah; API publik tidak boleh membaca record sumber tersebut secara langsung. API hanya membaca snapshot SiteConfigurationRevision yang sudah dipublikasikan. `contact.whatsappNumber` dinormalisasi dan divalidasi dalam format E.164; `contact.email` dinormalisasi dan divalidasi sebagai alamat email; `social.instagramUrl` dan `social.tiktokUrl` hanya menerima URL HTTPS pada host resmi platform masing-masing. Nilai disimpan pada snapshot immutable dan boleh dikirim pada respons publik sebagai kanal resmi bisnis. Jangan menerima URL arbitrary, username yang dirender sebagai link tanpa validasi, atau `javascript:`/non-HTTPS scheme.

#### 2.4 Endpoint CMS publik

| Metode & path | Public response | Aturan |
|---|---|---|
| GET `/public/site` | Snapshot SiteConfiguration yang dipublikasikan: `revisionId`, `brandLogo: PublicMediaRef | null`, header/footer, navigasi, FAQ, metadata global, serta kontak/sosial publik terpilih (`contact.whatsappNumber`, `contact.email`, `social.instagramUrl`, `social.tiktokUrl`) | Owner wajib berstatus PUBLISHED dan memiliki published revision |
| GET `/public/pages/{slug}` | Published Page snapshot, template key/version, schema version, revision ID, safe SEO metadata, resolved public media delivery refs | Draft/preview never returned; only owner PUBLISHED + published pointer |

FAQ Page menggunakan CMS Page template tetap `FAQ` dengan slug `faq`. Page revision hanya menyimpan `content.title` (wajib) dan `content.intro` (opsional); FAQ question/answer tidak disalin ke Page snapshot. Frontend merender title/intro dari `GET /public/pages/faq` dan daftar FAQ dari `GET /public/site` (published SiteConfiguration `faqs[]`). Kedua endpoint hanya menyajikan published projection. Navigation FAQ menggunakan target `PAGE` dengan slug `faq`; tidak menambah SYSTEM_ROUTE. Provisioning starter membuat Page FAQ pada instalasi awal dalam transaksi yang sama dengan starter SiteConfiguration. Retry setelah PRIMARY tersedia tetap no-op dan tidak membuat ulang Page yang kemudian dihapus Owner.

Article bukan bagian dari kontrak publik/Admin CMS V1. Keberadaan tabel Prisma `Article`/category tidak berarti runtime artikel atau publikasi artikel termasuk cakupan; tabel tersebut belum digunakan dan tetap menjadi kemungkinan masa depan sampai revisioning dan ruang lingkup produk disetujui secara eksplisit.

#### 2.5 Direktori profil tim dan pemandu

Profil tim/pemandu adalah konten CMS terstruktur dengan aggregate/revision khusus; bukan Page arbitrary dan bukan CrewProfile operasional.

| Method / path | Permission | Request | Response | Invariant |
|---|---|---|---|---|
| GET `/admin/team-members` | `cms.team_member.read` | Pagination, category, status, search | Daftar profil Admin termasuk draft/published pointer | Resource scope; data privat dikecualikan |
| GET `/admin/team-members/{id}` | `cms.team_member.read` | Profile ID | Profil, revision history, dan media associations (`mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption`) | `Cache-Control: no-store`; hanya data pada instalasi yang sama; tidak mengembalikan storage locator |
| POST `/admin/team-members/{id}/preview` | `cms.team_member.preview` | `revisionId` | Authorized preview projection, content snapshot, media association metadata, dan status safe-variant | Session + owner/revision scope; `Cache-Control: no-store`; no public media URL; no anonymous/shareable preview |
| GET `/admin/team-members/{id}/preview-media/{mediaAssetId}?revisionId=...` | `cms.team_member.preview` | Profile ID, current draft revision ID, media asset ID | Binary safe `PUBLIC_DISPLAY` JPEG/PNG stream | Session-bound; hanya current DRAFT association + CLEAN asset + current safe variant; exact object version; maksimum 10 MiB; `private, no-store`, `nosniff`; storage URL tidak dikirim ke browser |
| POST `/admin/team-members` | `cms.team_member.create` | `Idempotency-Key`; Slug, categoryCode, initial draft content | `{ teamMemberProfileId, revisionId, slug, status, version, replayed }` | Slug unik; fixed schema; audit; idempotent; replay mempertahankan field hasil pertama dan mengubah hanya `replayed` menjadi true |
| PUT `/admin/team-members/{id}/draft` | `cms.team_member.update` | `expectedRevisionId`, structured content, `mediaAssociations[]` (`mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption`) | Revision draft baru | Optimistic concurrency; published snapshot tidak berubah; setiap asset harus ditemukan pada database instalasi yang sama dan ber-purpose CMS_CONTENT; tidak ada cross-installation/cross-purpose reference |
| POST `/admin/team-members/{id}/publish` | `cms.team_member.publish` | `expectedRevisionId` | Draft dipublikasikan atau published pointer INACTIVE diaktifkan kembali | Draft wajib lolos validasi snapshot/media; re-activate harus cocok dengan published pointer; audit/cache invalidation |
| POST `/admin/team-members/{id}/unpublish` | `cms.team_member.publish` | `expectedPublishedRevisionId` | Aggregate INACTIVE; published pointer retained | Public endpoint berhenti menyajikan profil; revision/audit retained; cache invalidation |
| POST `/admin/team-members/{id}/archive` | `cms.team_member.archive` | `reason`, `expectedVersion` | Aggregate ARCHIVED | Terminal pada V1; tidak menghapus histori revision/audit; cache invalidation |
| PUT `/admin/team-members/order` | `cms.team_member.reorder` | Idempotency-Key; Ordered profile IDs + expected version | `{ orderedProfileIds }` | Hanya profil pada scope instalasi; deterministic replay memiliki response shape yang sama; tidak membuat content revision |
| GET `/public/team-members` | Public | `page` (default 1), `pageSize` (default 20, max 100), optional `category` | `data: PublicTeamMemberCard[]`; standard pagination meta | Hanya profil ACTIVE/published; no PII/draft; directory heading/intro/teamSummary are not duplicated here |
| GET `/public/team-members/{slug}` | Public | Slug | Published detail + safe media refs + CTA metadata (NUN copy, official WhatsApp contact, selected profile identity) | Tidak mengembalikan storage key/private data; slug published only |

Team Directory menggunakan CMS Page template tetap `TEAM_DIRECTORY`. Frontend mengambil heading, intro, dan `teamSummary` editorial dari `GET /public/pages/{teamDirectorySlug}` (published PageRevision), lalu mengambil kartu profil dari `GET /public/team-members` secara terpisah. Field halaman adalah `content.title` (string wajib), `content.intro` (string opsional), dan `content.teamSummary` (opsional: `totalMembers` integer non-negatif, `totalTrips` integer non-negatif, `averageRating` number 0–5). `teamSummary` tidak dihitung dari transaksi dan tidak disalin/diulang pada response daftar profil. Admin mengelola konten halaman melalui CMS Page editor; tidak ada endpoint atau aggregate TeamDirectoryConfig tambahan.

`contentSnapshot` mengikuti allowlist field pada Spesifikasi Modul Profil Tim dan Pemandu: `displayName`, `roleLabel`, `biography`, `experienceLabel`, `experienceStartYear`, `tripCount`, `ratingValue`, `reviewCount`, `specialties[]`, dan `credentials[]`. Media hanya berasal dari `TeamMemberProfileRevisionMedia`; `sortOrder` direktori hanya berada pada aggregate. Nilai statistik/rating editorial, bukan agregasi Booking/Review. Publish draft mengaktifkan aggregate dan mengganti published pointer; publish atas published pointer yang sama mengaktifkan kembali aggregate INACTIVE tanpa revision baru; unpublish mengubah status aggregate ke INACTIVE tetapi mempertahankan published pointer; archive bersifat terminal pada V1. Endpoint detail publik mengembalikan `cta: { label, whatsappUrl }` yang dibentuk server dari `contact.whatsappNumber` pada published revision SiteConfiguration `PRIMARY` (bukan source/draft SiteConfiguration); nomor E.164 dikonversi ke digit internasional untuk path `wa.me` dan template NUN yang menyebut **nama anggota tim saja** dari revision terpilih (tanpa `roleLabel`). Jika tidak ada SiteConfiguration published atau kontak resmi belum dikonfigurasi, `cta` bernilai null; ketiadaan CTA tidak menghalangi pembacaan profil. Frontend hanya merender URL tersebut dan tidak menyusun ulang nomor/pesan; tautan tidak membuat Booking atau PrivateTripRequest.

#### 2.6 Proyeksi DTO respons CMS publik

Semua response mengikuti envelope standar API V1: single resource menggunakan `data` + `meta.requestId`; collection menggunakan `data` array + `meta.page`, `pageSize`, `totalItems`, `totalPages`, dan `requestId`. DTO berikut adalah allowlist publik, bukan serialisasi langsung Prisma model.

**Shared PublicMediaRef**
```ts
type PublicMediaRef = {
 url: string; // opaque delivery URL/reference from MediaDeliveryService
 usageRole: string;
 altText: string | null;
 caption: string | null;
};
```
`url` hanya URL/reference delivery publik yang sudah lolos CLEAN + PUBLIC + published-owner-association + delivery latch. Dilarang mengirim MediaAsset ID internal, storage key, object version, provider object ID, archive locator, atau signed URL bucket mentah.

**PublicSiteResponse**
```ts
type PublicSiteResponse = {
 brandLogo: PublicMediaRef | null;
 revisionId: string;
 header: object; // versioned SiteConfiguration header schema
 footer: object; // versioned SiteConfiguration footer schema
 headerNavigation: Array<{ label: string; targetType: "PAGE" | "URL" | "SYSTEM_ROUTE"; target: string }>;
 headerCta: null | { label: string; targetType: "PAGE" | "URL"; target: string };
 footerNavigation: Array<{ label: string; targetType: "PAGE" | "URL" | "SYSTEM_ROUTE"; target: string }>;
 faqs: Array<{ question: string; answer: string; category: string | null }>;
 seo: { title: string; description: string | null; canonicalPath: string | null; robots: string | null };
 contact: { whatsappNumber: string | null; email: string | null };
 social: { instagramUrl: string | null; tiktokUrl: string | null };
};
```
Header/footer tetap divalidasi oleh versioned SiteConfiguration template registry; object tersebut tidak boleh menjadi arbitrary client-defined JSON.

Proyeksi publik memisahkan `headerNavigation` dan `footerNavigation`; kedua daftar berisi item datar tanpa `children`. `headerCta` adalah satu CTA terpisah dari daftar Navigation dan bernilai `null` bila Owner belum mengonfigurasikannya. Untuk Navigation, `PAGE` berisi slug Page published, `URL` berisi URL absolut HTTP/HTTPS, dan `SYSTEM_ROUTE` berisi key allowlisted (`TRIP_CATALOG` pada V1). Frontend memetakan key route sistem ke path aktual; CMS tidak menyimpan path frontend atau menerima route bebas. URL eksternal divalidasi server dan skema lain (termasuk `javascript:`) ditolak. `headerCta` tetap hanya mendukung PAGE atau URL. CTA hanya menjadi tautan navigasi; tidak menciptakan Booking atau transaksi. Jika target Page menjadi draft/unpublished/deleted, item navigasi dihilangkan dari public projection dan warning tersedia di CMS; source item tidak dihapus otomatis. Field fisik/form SiteConfiguration mengikuti fixed schema/versioned template registry dan tidak menjadi arbitrary client-defined JSON. Public endpoint tidak membaca source/draft secara langsung.

**PublicPageResponse**
```ts
type PublicPageResponse = {
 revisionId: string;
 slug: string;
 templateKey: string;
 templateVersion: number;
 schemaVersion: number;
 content: object; // validated against the code-owned template schema
 media: PublicMediaRef[];
 seo: { title: string; description: string | null; canonicalPath: string | null };
};
```
Untuk template `TEAM_DIRECTORY`, content memakai schema yang ditetapkan pada §2.5: title wajib, intro opsional, dan teamSummary editorial opsional. Profile cards tidak disalin ke PageRevision.

**PublicTeamMemberCard / PublicTeamMemberDetail**
```ts
type PublicTeamMemberCard = {
 slug: string;
 categoryCode: string;
 displayName: string;
 roleLabel: string | null;
 experienceLabel: string | null;
 experienceStartYear: number | null;
 tripCount: number | null;
 ratingValue: number | null;
 reviewCount: number | null;
 specialties: string[];
 portrait: PublicMediaRef | null;
};

type PublicTeamMemberDetail = PublicTeamMemberCard & {
 biography: string | null;
 credentials: string[];
 gallery: PublicMediaRef[];
 cta: null | { label: string; whatsappUrl: string };
};
```
CTA dihitung server dari SiteConfigurationRevision resmi; frontend tidak menyusun nomor/pesan dan tidak menerima nomor kontak pribadi profil.

`GET /public/team-members` menerima `page` (default 1), `pageSize` (default 20, maksimum 100), dan `category` opsional; response data berisi PublicTeamMemberCard[] saja. `GET /public/team-members/{slug}` mengembalikan satu PublicTeamMemberDetail. Heading/intro/teamSummary direktori tetap berasal dari PublicPageResponse TEAM_DIRECTORY. Tidak ada raw PII, unpublished/draft field, storage identifier, atau profile private contact pada DTO publik.

Pemetaan penerimaan: menguji daftar izin field pada PublicSiteResponse/PublicPageResponse/PublicTeamMemberCard/PublicTeamMemberDetail dan memastikan field internal/penyimpanan/privat tidak bocor.

Nested header/footer fields dan seluruh Catalog/Admin DTO masih harus ditutup pada OpenAPI artifact; definisi di atas menutup public CMS projection V1 saja dan tidak menandakan API contract global telah lengkap.

### 3. Media dan galeri

#### 3.1 Endpoint Media

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/cms/media` | `cms.media.read` | Query: `scanStatus`, `visibility`, `page`, `pageSize` | Metadata list with server-assigned purpose and `updatedAt` optimistic-concurrency version | Always scoped to purpose CMS_CONTENT; no Catalog or private evidence metadata |
| POST `/admin/cms/media/upload-intents` | `cms.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksumSha256` | `mediaAssetId`, `uploadIntentId`, upload target from storage adapter, `uploadExpiresAt` | Server assigns CMS_CONTENT and visibility under CMS owner policy; purpose/visibility are not client inputs; validate allowlisted MIME/size |
| POST `/admin/cms/media/{mediaAssetId}/complete` | `cms.media.upload` | — (binary upload has completed at the short-lived target) | Media metadata with scan status | Server verifies object/size/checksum/MIME; scan remains PENDING_SCAN until authenticated scanner worker sets CLEAN/REJECTED/QUARANTINED |
| POST `/admin/cms/media/{mediaAssetId}/rescan` | `cms.media.manage` | `reason`, `Idempotency-Key` | Scan job reference and `alreadyQueued` | Requeues only an asset that remains `PENDING_SCAN` with a pinned object version; does not reset `CLEAN`, `REJECTED`, or `QUARANTINED`; avoids duplicate active scan jobs; writes AuditEvent + Outbox atomically |
| POST `/admin/cms/media/{mediaAssetId}/make-public` | `cms.media.manage` + fresh step-up | `reason`, `expectedUpdatedAt`, `Idempotency-Key` | Visibility PUBLIC; clear delivery-pencabutan latch; updatedAt | Requires CMS_CONTENT + CLEAN + at least one valid CMS owner association; AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` atomik; public delivery still requires published revision association |
| GET `/admin/cms/media/{mediaAssetId}` | `cms.media.read` | — | Safe metadata, scan state, and `updatedAt` | No storage locator; binary access separately authorized |
| GET `/public/media/{mediaAssetId}/{profile}/{objectVersion}` | Public published-media delivery; no Admin permission | UUID `mediaAssetId`; `profile` is `PUBLIC_THUMBNAIL` or `PUBLIC_DISPLAY`; exact `objectVersion` | Binary inline stream for the exact published object version; local adapter only; maximum 10 MiB; `private, no-store`, `nosniff`, no-referrer; non-public/missing/version mismatch returns not found | Binary access separately authorized |

#### 3.1.0 Kontrak pertukaran data CMS–Media

Bagian ini menetapkan bentuk HTTP dan response envelope untuk consumer frontend. Bentuk ini lebih spesifik daripada ringkasan tabel endpoint di atas. Endpoint Media menggunakan response service secara langsung, sedangkan CMS Page dan Team Directory membungkus resource dengan `{ data, meta }`. Frontend wajib mengikuti DTO dan envelope yang ditetapkan; penyatuan envelope hanya dapat dilakukan melalui perubahan kontrak yang ditinjau.

**Konvensi akses**
- Semua route Admin di bawah memerlukan session autentikasi dan permission yang disebutkan pada tabel. Mutasi memakai CSRF guard.
- Respons Admin memakai `Cache-Control: no-store`; preview media binary memakai `Cache-Control: private, no-store` dan `X-Content-Type-Options: nosniff`.
- Header `Idempotency-Key` wajib pada create upload intent, rescan, make-public, create TeamMemberProfile, reorder TeamMemberProfile, dan create CMS Page. Header dikirim sebagai `Idempotency-Key` (HTTP header case-insensitive). Batas 200 karakter dan masa simpan record 24 jam adalah aturan yang diverifikasi untuk Media Runtime; jangan mengasumsikan durasi penyimpanan yang sama pada command domain lain tanpa memeriksa implementasinya.
- Publish/unpublish TeamMemberProfile dan CMS Page serta archive TeamMemberProfile memerlukan fresh TOTP step-up dalam jendela 300 detik. Make-public juga memerlukan fresh TOTP step-up 300 detik.
- Timestamp dikirim sebagai ISO 8601; UUID memakai format UUID. Frontend harus menangani HTTP error berdasarkan status dan membaca domain `code` bila disediakan; jangan mengandalkan teks pesan untuk branching.

**CMS Media Library**

| Method & path | Request aktual | Wire response aktual |
|---|---|---|
| GET `/admin/cms/media?page=&pageSize=&scanStatus=&visibility=` | Semua query opsional; default page=1, pageSize=50; pageSize maksimum 100 | `{ page, pageSize, total, items: MediaAssetMetadata[] }` |
| GET `/admin/cms/media/{mediaAssetId}` | UUID pada path | Satu `MediaAssetMetadata` |
| POST `/admin/cms/media/upload-intents` | Header `Idempotency-Key`; JSON: `{ originalFilename, mimeType, sizeBytes, checksumSha256 }` | `{ mediaAssetId, uploadIntentId, uploadTarget: { method: 'PUT' | 'POST', url, headers, expiresAt }, uploadExpiresAt, replayed }` |
| POST `/admin/cms/media/{mediaAssetId}/complete` | UUID pada path; body kosong | `{ mediaAssetId, uploadStatus: "UPLOADED", scanStatus, replayed }` |
| POST `/admin/cms/media/{mediaAssetId}/rescan` | Header `Idempotency-Key`; JSON: `{ reason }` | `{ mediaAssetId, scanStatus: "PENDING_SCAN", replayed, alreadyQueued }` |
| POST `/admin/cms/media/{mediaAssetId}/make-public` | Header `Idempotency-Key`; JSON: `{ reason, expectedUpdatedAt }` | `{ mediaAssetId, visibility: "PUBLIC", updatedAt, replayed, alreadyPublic }` |

`MediaAssetMetadata` adalah allowlist: `{ mediaAssetId, originalFilename, mimeType, sizeBytes, purpose, visibility, scanStatus, publicDeliveryBlocked, deleted, createdAt, updatedAt }`. Nilai purpose untuk route ini selalu `CMS_CONTENT`; tidak ada storage key, object version, bucket, provider credential, atau private storage URL di response. `sizeBytes` adalah integer. List memakai `total` (bukan `totalItems`) dan `items` (bukan `data`); detail dan command tidak dibungkus `data/meta` pada kontrak Media.

Validasi upload aktual: filename 1–255 karakter dan tidak boleh berisi slash/backslash/control character; MIME hanya `image/jpeg` atau `image/png`; ukuran 1–10 MiB; checksum 64 digit hexadecimal. Server menetapkan purpose `CMS_CONTENT`, visibility awal `PRIVATE`, storage key quarantine, dan masa berlaku intent 15 menit. `uploadTarget.method`, `uploadTarget.url`, `uploadTarget.headers`, dan `uploadTarget.expiresAt` adalah capability upload singkat dari adapter. Method wajib PUT atau POST. Pada adapter filesystem lokal, target menunjuk endpoint raw-upload backend bertanda tangan; pada adapter provider, target dapat menunjuk origin storage provider. Browser mengirim raw file bytes ke URL tersebut dengan method dan headers persis yang diberikan, `credentials: 'omit'`, serta redirect error. Jangan mengirim byte file ke endpoint JSON NestJS, cookie sesi, atau CSRF token ke endpoint capability. Transfer bukan multipart/form-data. Jangan menyimpan URL/headers capability setelah masa berlaku atau menggunakannya sebagai URL gambar publik.

Alur upload dan asosiasi Team Directory:
1. Buat upload intent dengan `Idempotency-Key`; upload raw file bytes langsung ke `uploadTarget.url` memakai `uploadTarget.method` dan `uploadTarget.headers` persis dari response, tanpa session/CSRF credentials.
2. Panggil `POST .../{mediaAssetId}/complete`. Server memverifikasi objek, ukuran, MIME, checksum, dan mem-pin object version; respons tetap `PENDING_SCAN` sampai worker tepercaya menyelesaikan scan dan variant processing.
3. Tunggu sampai Media Library menunjukkan `scanStatus: "CLEAN"`. Jangan mengasumsikan complete berarti file sudah siap dipublikasikan.
4. Simpan asosiasi pada draft TeamMemberProfile melalui `PUT /admin/team-members/{profileId}/draft`. Asset harus `CMS_CONTENT` dan CLEAN; asset PRIVATE boleh terpasang pada draft.
5. Setelah asosiasi owner tersimpan dan safe variants tersedia, pemegang `cms.media.manage` dapat memanggil make-public dengan reason, `expectedUpdatedAt` terbaru dari metadata, idempotency key, dan fresh TOTP. Make-public tidak menghasilkan URL delivery.
6. Publish revision TeamMemberProfile dengan `expectedRevisionId`. Publish mensyaratkan seluruh media CLEAN + PUBLIC + tidak diblokir dan varian aman cocok dengan object version/checksum yang dipin.

Rescan hanya menerima asset yang masih `PENDING_SCAN` dan memiliki pinned object version; bukan tombol untuk mengulang scan pada CLEAN/REJECTED/QUARANTINED. Make-public memerlukan safe variant `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY` yang cocok dengan object version/checksum saat ini, serta minimal satu association owner CMS. PUBLIC tidak berarti file otomatis tampil di publik: owner revision tetap harus published/ACTIVE dan delivery gate tetap lolos.

**Team Directory Admin/Public**

Base path Admin: `/admin/team-members`; base path publik: `/public/team-members`. Response Admin/Public Team Directory menggunakan envelope `{ data, meta: { requestId } }`; collection menggunakan `{ data: [...], meta: { page, pageSize, totalItems, totalPages, requestId } }`.

| Method & path | Permission | Request aktual | Catatan |
|---|---|---|---|
| GET `/admin/team-members` | `cms.team_member.read` | Query `page,pageSize,category,status,search` | Default page=1, pageSize=50; maksimum 100 |
| GET `/admin/team-members/{profileId}` | `cms.team_member.read` | UUID path | Detail aggregate, seluruh revision dan media association |
| POST `/admin/team-members` | `cms.team_member.create` | Idempotency-Key; `{ slug, categoryCode, contentSnapshot }` | Membuat profil + revision DRAFT |
| PUT `/admin/team-members/{profileId}/draft` | `cms.team_member.update` | `{ expectedRevisionId, contentSnapshot, mediaAssociations }` | `expectedRevisionId: null` untuk membuat draft pertama jika belum ada draft; UUID untuk mengganti draft aktif. Field wajib hadir; mediaAssociations wajib berupa array (boleh kosong) |
| POST `/admin/team-members/{profileId}/preview` | `cms.team_member.preview` | `{ revisionId }` | Preview metadata; bukan public/shareable URL |
| GET `/admin/team-members/{profileId}/preview-media/{mediaAssetId}?revisionId={revisionId}` | `cms.team_member.preview` | UUID profile, asset, dan revision | Binary stream dari safe display variant; session-bound |
| POST `/admin/team-members/{profileId}/publish` | `cms.team_member.publish` | `{ expectedRevisionId }` | CSRF + fresh TOTP |
| POST `/admin/team-members/{profileId}/unpublish` | `cms.team_member.publish` | `{ expectedPublishedRevisionId }` | CSRF + fresh TOTP |
| POST `/admin/team-members/{profileId}/archive` | `cms.team_member.archive` | `{ expectedVersion, reason }` | CSRF + fresh TOTP; archive terminal |
| PUT `/admin/team-members/order` | `cms.team_member.reorder` | Idempotency-Key; `{ orderedProfileIds, expectedVersions }` | CSRF; optimistic version per profile |
| GET `/public/team-members?page=&pageSize=&category=` | Public | Query opsional | Hanya ACTIVE + published |
| GET `/public/team-members/{slug}` | Public | Slug | Published detail + safe public media refs + CTA bila kontak resmi tersedia |

`contentSnapshot` aktual menerima `displayName` (wajib), `roleLabel?`, `biography?`, `experienceLabel?`, `experienceStartYear?`, `tripCount?`, `ratingValue?`, `reviewCount?`, `specialties[]`, dan `credentials[]`. Credential memiliki `name` wajib serta `issuer?`, `year?`, dan `displayNote?`. Kategori yang diterima: `GUIDE`, `ASSISTANT`, `PORTER`, `DOCUMENTER`, `ADMIN`. Media association menerima `mediaAssetId`, `usageRole` (`PORTRAIT` atau `GALLERY_IMAGE`), `sortOrder`, `altText?`, dan `caption?`; maksimum 21 association dan maksimum satu PORTRAIT divalidasi service. Update draft membuat revision baru dan mengganti draft sebelumnya; tidak mengedit revision lama.

**CMS Page TEAM_DIRECTORY**

Base path Admin: `/admin/cms/pages`; public path: `/public/pages/{slug}`. Kontrak Page mendukung template tetap `HOME`, `ABOUT`, `CONTACT`, `POLICY`, dan `TEAM_DIRECTORY` melalui `CmsTemplateRegistry`. Template Page memiliki route/ownership terpisah dari SiteConfiguration, navigasi, FAQ, dan Gallery.

| Method & path | Permission | Request aktual | Catatan |
|---|---|---|---|
| GET `/admin/cms/pages` | `cms.page.read` | Tidak menerima query filter saat ini | `data` berisi daftar Page TEAM_DIRECTORY |
| GET `/admin/cms/pages/{pageId}` | `cms.page.read` | UUID path | `data` berisi pointer + draft/published snapshot |
| POST `/admin/cms/pages` | `cms.page.create` | Idempotency-Key; `{ slug, templateKey: "TEAM_DIRECTORY", contentSnapshot }` | CSRF; create idempotent |
| PUT `/admin/cms/pages/{pageId}/draft` | `cms.page.update` | `{ expectedRevisionId, contentSnapshot }` | CSRF; expected pointer harus current draft, atau published pointer bila membuat draft baru |
| POST `/admin/cms/pages/{pageId}/preview` | `cms.page.preview` | `{ revisionId }` | Preview draft |
| POST `/admin/cms/pages/{pageId}/rename-slug` | `cms.page.update` | `{ newSlug, expectedRevisionId }` | CSRF; membuat/perataan redirect lama secara atomik |
| POST `/admin/cms/pages/{pageId}/publish` | `cms.page.publish` | `{ expectedRevisionId }` | CSRF + fresh TOTP |
| POST `/admin/cms/pages/{pageId}/unpublish` | `cms.page.publish` | `{ expectedPublishedRevisionId }` | CSRF + fresh TOTP |
| GET `/public/pages/{slug}` | Public | Slug | Published snapshot; slug lama memberi HTTP 308 ke path slug baru |

Page create/update memakai `contentSnapshot` tervalidasi registry, bukan layout bebas. Untuk `TEAM_DIRECTORY`, field konten yang didukung adalah `title` (wajib), `intro?`, dan `teamSummary?` (nilai editorial: `totalMembers`, `totalTrips`, `averageRating`). Foto profil dan daftar anggota tetap dimiliki aggregate TeamMemberProfile; tidak dikirim sebagai Page media association.

**Batas API dan consumer**
- SiteConfiguration, navigasi, FAQ, dan Gallery memiliki ownership serta endpoint terpisah dari Page; jangan menyimpulkan route Page dapat mengelola sumber-sumber tersebut.
- Penyajian publik untuk Direktori Tim menggunakan referensi media aman yang dihasilkan backend; frontend tidak menyusun URL dari `mediaAssetId`/`storageKey`.
- Status scan/variant berubah asynchronous. Frontend perlu menampilkan state menunggu/pending/rejected dan menyediakan refresh metadata; tidak ada endpoint polling khusus untuk pekerjaan ini.
- Bentuk kontrak wire tidak menjadi bukti UI frontend, provider staging, konfigurasi pemasangan, atau kesiapan produksi.

Payload upload-intent tidak menerima field `visibility`. Server menetapkan visibility awal `PRIVATE`; client tidak dapat mengendalikan purpose maupun visibility. Pengelola media CMS yang berwenang dapat secara eksplisit mengubah asset `CMS_CONTENT` berstatus `CLEAN` menjadi publik melalui `POST /admin/cms/media/{mediaAssetId}/make-public`. Perintah ini mewajibkan `cms.media.manage`, TOTP step-up terbaru, alasan, `expectedUpdatedAt`, dan `Idempotency-Key`; server mengunci asset, memvalidasi sedikitnya satu asosiasi pemilik CMS, menetapkan visibility `PUBLIC`, menghapus `public_delivery_blocked_at`, memperbarui `updated_at`, serta menulis `AuditEvent` dan `OutboxMessage` `media.asset.public_delivery_approved.v1` secara atomik. Perintah ini tidak dapat mengubah `scan_status` atau purpose. Visibility berlaku pada tingkat asset: tindakan pengelola mencakup seluruh asosiasi valid dengan purpose yang sama dalam instalasi tersebut; kelayakan delivery publik tetap diperiksa secara terpisah untuk setiap revision/usage role yang telah dipublikasikan. Status `PUBLIC` saja tidak otomatis membuat URL delivery. Field visibility generik tidak ditambahkan ke request upload.

#### 3.1.1 Endpoint media Catalog

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/catalog/media` | `catalog.product.media.read` | Query: `scanStatus`, `visibility`, pagination | Metadata list including `updatedAt` | Always scoped to CATALOG_CONTENT; no CMS/payment/refund/finance metadata |
| POST `/admin/catalog/media/upload-intents` | `catalog.product.media.upload` | `originalFilename`, `mimeType`, `sizeBytes`, `checksumSha256` | `mediaAssetId`, `uploadIntentId`, upload target, `uploadExpiresAt` | Server assigns CATALOG_CONTENT and PRIVATE quarantine; purpose/visibility are not client inputs |
| POST `/admin/catalog/media/{mediaAssetId}/complete` | `catalog.product.media.upload` | — (binary upload has completed at the short-lived target) | Safe metadata + scan state | Server verifies object; scanner alone sets CLEAN |
| POST `/admin/catalog/media/{mediaAssetId}/rescan` | `catalog.product.media.manage` | `reason`, `Idempotency-Key` | Scan job reference and `alreadyQueued` | Requeues only `PENDING_SCAN` with pinned object version; does not reset terminal scan outcomes; avoids duplicate active scan jobs; AuditEvent + Outbox atomik |
| POST `/admin/catalog/media/{mediaAssetId}/make-public` | `catalog.product.media.manage` + fresh step-up | `reason`, `expectedUpdatedAt`, `Idempotency-Key` | Visibility PUBLIC; clear delivery-pencabutan latch; updatedAt | Requires CATALOG_CONTENT + CLEAN + at least one Catalog owner association; asset-level approval applies to all valid same-purpose associations; AuditEvent + OutboxMessage `media.asset.public_delivery_approved.v1` atomik; public delivery still requires published TravelProductRevision association |
| GET `/admin/catalog/media/{mediaAssetId}` | `catalog.product.media.read` | — | Safe metadata, scan state, and `updatedAt` | Binary access separately authorized |

Asosiasi media produk Catalog menggunakan `catalog.product.media.manage` (atau use case product-update yang sudah ada dengan pemeriksaan resource yang sama) dan hanya menerima CATALOG_CONTENT. OWNER dan ADMIN sama-sama memiliki permission ini; tidak ada approval Owner tambahan. Permission media CMS tidak boleh digunakan.

Bentuk target upload (presigned URL, multipart, atau proxy upload) disediakan oleh storage adapter yang dipilih. Provider storage belum dipilih; kontrak API tidak boleh mengunci header atau nama bucket khusus provider.

#### 3.1.2 Alur asosiasi media Profil Tim

- Admin membuat upload intent melalui `/admin/cms/media/upload-intents`; server menetapkan purpose `CMS_CONTENT`. Client tidak dapat mengirim atau mengganti purpose.
- Setelah upload selesai, `/complete` hanya memverifikasi object, ukuran, checksum, dan MIME lalu mempertahankan status `PENDING_SCAN`; hanya scanner terautentikasi yang dapat mengubahnya menjadi `CLEAN`, `REJECTED`, atau `QUARANTINED`.
- `PUT /admin/team-members/{id}/draft` menerima asosiasi revision media (`mediaAssetId`, `usageRole`, `sortOrder`, `altText`, `caption`). Lookup asset wajib dilakukan pada database instalasi aktif; asset yang tidak ditemukan, berasal dari purpose selain `CMS_CONTENT`, atau tidak memenuhi batas resource ditolak. Tidak ada endpoint attach yang menerima `storageKey` atau URL dari client.
- Asosiasi ke revision hanya menerima asset `CLEAN`; `PENDING_SCAN`, `REJECTED`, dan `QUARANTINED` ditolak sejak attach. Asset `PRIVATE` boleh tetap berada pada draft, tetapi publish memvalidasi ulang seluruh asosiasi secara atomik dan menolak jika ada asset yang tidak `PUBLIC`, memiliki `public_delivery_blocked_at` terisi, bukan `CMS_CONTENT`, atau tidak valid untuk role/revision. Status yang berubah saat publish harus ditangani dengan validasi di dalam transaksi/lock yang sesuai.
- `PORTRAIT` maksimal satu per revision; `GALLERY_IMAGE` dapat berulang dan diurutkan. `altText`/`caption` adalah teks konten yang disanitasi dan tidak boleh memuat HTML aktif.
- Melepas asosiasi pada draft tidak menghapus asset. Penghapusan object yatim mengikuti lifecycle/retention isolasi tujuan media; endpoint Team tidak boleh menghapus binary secara langsung.

##### 3.1.2.1 Cache dan invalidasi Team Directory

- Kunci cache direktori publik mencakup filter, pagination, dan `directoryVersion`/generation yang berubah pada setiap reorder serta perubahan keanggotaan ACTIVE/PUBLISHED.
- Kunci cache detail publik mencakup `TeamMemberProfile.publishedRevisionId` dan ID `SiteConfigurationRevision` published yang memasok nomor WhatsApp CTA. Cache CTA harus diinvalidasi ketika SiteConfiguration published berubah, termasuk saat nomor kontak dihapus.
- Publish/unpublish/archive/reorder menulis OutboxMessage dalam transaksi perubahan aggregate yang sama; consumer memproses setelah commit dan menginvalidasi direktori serta detail terkait secara idempoten. `cms.content.published.v1` untuk SiteConfiguration juga menginvalidasi detail Team Directory karena CTA berubah.
- Public response boleh menggunakan ETag yang terikat pada revision/generation tersebut; CDN/browser TTL ditetapkan pemasangan policy dan tidak boleh mempertahankan data setelah invalidasi. Unpublish/archive harus menghasilkan 404 setelah invalidasi, bukan konten cache lama.
- Preview Admin tidak pernah memakai public cache dan wajib mengirim `Cache-Control: no-store`.

#### 3.2 Gerbang asosiasi dan publikasi media

Endpoint `complete` memverifikasi object/size/MIME/checksum dan mem-pin object version; respons tetap `PENDING_SCAN` sampai scanner terautentikasi menyelesaikan proses. Lifecycle scan, variant generation, cleanup reservation, tombstone, dan provider I/O dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md) [Operasional Runtime](../runtime/RuntimeOperations.md).

Attach ke draft hanya menerima asset CLEAN dengan purpose dan owner association yang cocok; PRIVATE boleh tetap pada draft. Publish memvalidasi ulang secara atomik bahwa asset PUBLIC, tidak memiliki deletion latch, purpose cocok, safe variant berasal dari exact pinned object version/checksum, dan revision/owner siap dipublikasikan. Permission dan private/restricted media boundary dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). bagian dokumen ini hanya menetapkan route dan gate API; jangan menyalin lifecycle worker [Operasional Runtime](../runtime/RuntimeOperations.md).

#### 3.3 Endpoint galeri

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/cms/galleries` | `cms.gallery.read` | Pagination/status filters | Gallery albums and item summaries | Admin source records |
| POST `/admin/cms/galleries` | `cms.gallery.manage` | `slug`, `title`, `description?` | Gallery album | Application assigns initial draft state; slug unique; no arbitrary public binary URL |
| PUT `/admin/cms/galleries/{albumId}/items` | `cms.gallery.manage` | Item berurutan dengan `mediaAssetId`, `sortOrder`, `caption?` | Daftar item galeri tervalidasi | Gallery item hanya record sumber CMS; media CMS_CONTENT dapat disalin ke Page/SiteConfiguration revisions. Jika binary yang sama diperlukan oleh TravelProduct, Catalog harus membuat salinan asset `CATALOG_CONTENT` terpisah sebelum mengaitkannya ke revision produk. |

Gallery album response memakai `id`, `slug`, `title`, `description`, `status`, `createdAt`, dan `updatedAt`; response list menambahkan `items[]` berisi `mediaAssetId`, `sortOrder`, dan `caption`. Response tidak mengekspos nama kolom database.

Persistence Gallery saat ini menggunakan record sumber GalleryAlbum/GalleryItem; belum tersedia pemilik revision immutable yang berdiri sendiri. Karena itu, output galeri publik harus ditanamkan/dirujuk melalui snapshot Page, SiteConfiguration, atau TravelProduct yang telah dipublikasikan. Tidak ada endpoint publikasi galeri tersendiri maupun endpoint publik yang membaca tabel sumber `/gallery` secara langsung.

### 4. Katalog Destinasi dan TravelProduct

#### 4.1 Destinasi dan Kategori Pengalaman

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/catalog/destinations` | `catalog.destination.read` | Query: `status`, `search`, pagination | Destination list | Admin can view inactive |
| POST `/admin/catalog/destinations` | `catalog.destination.manage` | `slug`, `name`, `description?`, `region?` | Destination | Slug unique |
| PUT `/admin/catalog/destinations/{destinationId}` | `catalog.destination.manage` | Mutable destination content fields + expected update timestamp/version | Destination | Destination contains no participant-address or permit policy; referenced record is archived, not hard-deleted |
| GET `/admin/catalog/experience-categories` | `catalog.experience_category.read` | — | Category list | Participation type is separate dimension |
| POST `/admin/catalog/experience-categories` | `catalog.experience_category.manage` | `slug`, `name`, `description?` | Category | Slug unique |
| PUT `/admin/catalog/experience-categories/{categoryId}` | `catalog.experience_category.manage` | Mutable fields | Category | Archive/deactivate if referenced |

`participantRequirements.registeredAddressRequired` adalah boolean pada TravelProductRevision: default `false`; Admin mengaktifkan `true` jika alamat diperlukan untuk operasional Trip (misalnya penjemputan). Field alamat selalu tersedia pada Booking, tetapi wajib hanya ketika boolean published snapshot bernilai `true`. CMS tidak dapat mengubah struktur formulir Booking. Backend dan deferred database guard memvalidasi nilai dari published snapshot server-side.


One Day Trip adalah satu-satunya nama resmi untuk format pengalaman perjalanan satu hari. Open Trip/Private Trip merupakan model partisipasi dan tidak boleh dikodekan sebagai kategori pengalaman.

#### 4.2 Endpoint revisi TravelProduct

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products` | `catalog.product.read` | Query: `participationType`, `status`, `search`, pagination | Product summaries and revision pointers | Draft/public status explicit |
| POST `/admin/catalog/travel-products` | `catalog.product.create` | `slug`, `participationType`, `contentSnapshot` | Product + initial draft revision | No publication by creation |
| GET `/admin/catalog/travel-products/{productId}` | `catalog.product.read` | — | Product identity, relations and revision metadata | Draft access requires authenticated OWNER/ADMIN Catalog permission |
| PUT `/admin/catalog/travel-products/{productId}/draft` | `catalog.product.update` | `expectedRevisionId`, `contentSnapshot` | New draft revision | Optimistic concurrency |
| POST `/admin/catalog/travel-products/{productId}/preview` | `catalog.product.read` + `catalog.product.media.read` | `revisionId` | Preview privat dari current DRAFT revision saja | No-store; hanya current draft milik produk; media safeVariantReady ditandai; revision terbit/lama ditolak |
| POST `/admin/catalog/travel-products/{productId}/review` | `catalog.product.review` | `revisionId` + `Idempotency-Key` | Bukti Review revision | Hanya current saved draft; explicit confirmation setelah full-page Preview diperiksa; no-store; AuditEvent atomik |
| POST `/admin/catalog/travel-products/{productId}/publish` | `catalog.product.publish` | `expectedRevisionId` | Published revision | Wajib memiliki bukti Review untuk revision yang sama dan tetap current; validasi seluruh relasi/media serta snapshot immutable |
| POST `/admin/catalog/travel-products/{productId}/unpublish` | `catalog.product.publish` | `reason` | Status UNPUBLISHED | Last published revision retained |

**Kontrak Review revision:** setelah pengguna membuka Preview privat full-page dan memeriksa seluruh halaman, pengguna harus menjalankan aksi eksplisit Review. Server menerima `revisionId`, mengunci TravelProduct, memastikan revision tersebut masih sama dengan `current_draft_revision_id` dan berstatus DRAFT, lalu menambahkan baris append-only pada `travel_product_revision_reviews` berisi revision, product, reviewer, dan waktu. Aksi memakai `Idempotency-Key`, permission `catalog.product.review`, CSRF, no-store, dan AuditEvent dalam transaksi yang sama. Preview yang hanya dibuka tidak otomatis menjadi bukti Review. Perubahan draft membuat revision baru; bukti Review revision lama tetap historis dan tidak memenuhi gate revision terbaru. Publish wajib memeriksa keberadaan bukti Review pada revision current yang persis sama.

TravelProduct menyimpan identitas/routing stabil serta pointer current_draft_revision_id/published_revision_id. Snapshot revision merupakan sumber kebenaran untuk tampilan publik. Halaman detail produk dimiliki Catalog dan tidak boleh diduplikasi sebagai row CMS Page. TravelProductRevision.content_snapshot wajib memuat schemaVersion dan templateVersion. Registry `TRAVEL_PRODUCT` V1 menggunakan `schemaVersion: 1` dan `templateVersion: 1`; unknown keys, versi yang tidak didukung, markup, storage URL, dan storage key ditolak. Bentuk snapshot kanonis:

```json
{
  "schemaVersion": 1,
  "templateVersion": 1,
  "content": {
    "title": "string",
    "shortDescription": "string|null",
    "description": "string",
    "highlights": [{ "title": "string", "description": "string|null" }],
    "facilities": [{ "name": "string", "description": "string|null", "isIncluded": true }],
    "requirements": [{ "title": "string", "description": "string|null", "isMandatory": true }],
    "safetyNotices": [{ "title": "string", "content": "string", "severity": "INFO|WARNING|CRITICAL" }]
  },
  "seo": { "title": "string|null", "description": "string|null", "canonicalPath": "string|null" },
  "destinations": [{ "id": "uuid", "slug": "string", "name": "string", "region": "string|null" }],
  "experienceCategories": [{ "id": "uuid", "slug": "string", "name": "string" }],
  "packages": [{
    "id": "uuid", "code": "A|B|C", "name": "string", "description": "string|null", "terms": "string|null",
    "pricingUnit": "PER_PARTICIPANT", "currency": "IDR",
    "tiers": [{ "id": "uuid", "minParticipants": 1, "maxParticipants": "integer|null", "unitAmount": "integer-string Rupiah" }],
    "inclusions": [{ "title": "string", "description": "string|null", "sortOrder": 0 }],
    "exclusions": [{ "title": "string", "description": "string|null", "sortOrder": 0 }],
    "meetingPoints": [{ "id": "uuid", "code": "string", "name": "string", "address": "string", "additionalFeePerParticipant": "integer-string Rupiah", "currency": "IDR" }],
    "addOns": [{ "productAddOnId": "uuid", "addOnId": "uuid", "code": "string", "name": "string", "pricingUnit": "PER_PARTICIPANT|PER_BOOKING|PER_UNIT|PER_GUIDE", "unitAmount": "integer-string Rupiah", "currency": "IDR", "minQuantity": 0, "maxQuantity": "integer|null", "eligibleDepartureIds": ["uuid"] }],
    "itineraries": [{ "id": "uuid", "title": "string", "summary": "string|null", "durationDays": 1, "days": [{ "dayNumber": 1, "title": "string", "description": "string|null", "items": [{ "sortOrder": 0, "timeLabel": "string|null", "title": "string", "description": "string|null" }] }] }]
  }],
}
```

`content` merupakan field editorial yang dikirim pada create/update draft. Destinations, ExperienceCategory, fasilitas, persyaratan, safety notice, package/tier/inclusion/exclusion, Meeting Point fee, Add-on eligibility, dan itinerary dibaca dari relasi sumber terkelola di dalam transaksi publish; client tidak boleh mengirim salinan relasi/harga untuk mengganti source of truth. `mediaAssociations[]` adalah asosiasi sumber yang disimpan pada `product_media`; saat draft revision dibangun, asosiasi tersebut dipatok ke `TravelProductRevisionMedia` milik revision. Public read hanya menggunakan asosiasi revision yang dipublikasikan, bukan tabel sumber mutable. Media bukan URL bebas. Snapshot yang disimpan berisi proyeksi nilai relasi yang sudah tervalidasi, termasuk nominal harga sebagai integer string Rupiah dan currency IDR. `seo.title`/`seo.description` boleh null dan fallback ke metadata global; `canonicalPath` jika tidak diberikan dibentuk server dari slug produk. SEO khusus Catalog tidak boleh diambil dari draft saat public read.

Snapshot tidak boleh memuat data privat peserta, bukti Payment, data Finance, catatan staf, atau Restricted Evidence. Revision yang telah dipublikasikan bersifat immutable. Publish memvalidasi semua relasi dan media lalu menulis snapshot lengkap dalam transaksi yang sama dengan penggantian published pointer. Revision lama berubah menjadi SUPERSEDED; content_snapshot dan association media revision lama tidak diubah.

**Batas publikasi harga:** perubahan pada PricePackage metadata yang memengaruhi penawaran, PricePackageTier, PackageInclusion, PackageExclusion, PackageMeetingPointPrice, ProductAddOn/AddOn nominal atau unit, ProductAddOnEligibility, dan itinerary tidak mengubah public projection yang sudah terbit. Nilai tersebut baru tampil pada public catalog setelah draft TravelProductRevision baru berhasil dipublikasikan. `GET /public/travel-products` dan detail selalu membaca harga serta opsi dari published snapshot; checkout harus menggunakan nominal yang sama dari published revision yang dipilih dan menyimpan hasil akhirnya ke BookingPriceSnapshot. Mutable source tables tetap menjadi Admin editing source, bukan public price source. Operasional availability Departure/capacity/booking window tetap divalidasi secara live dan dapat membuat opsi yang ada di snapshot tidak bookable; ini tidak mengubah snapshot atau harga yang ditampilkan.

#### 4.3 Pengelolaan relasi produk

Record sumber berikut dikelola melalui endpoint Admin yang dibatasi pada produk terkait dan disalin ke snapshot TravelProductRevision berikutnya saat publish:

| Resource | Endpoint | Permission | Fields |
|---|---|---|---|
| Destinations | PUT `/admin/catalog/travel-products/{id}/destinations` | `catalog.product.update` | `destinationIds[]` |
| Experience categories | PUT `/admin/catalog/travel-products/{id}/experience-categories` | `catalog.product.update` | `experienceCategoryIds[]` |
| Facilities | PUT `/admin/catalog/travel-products/{id}/facilities` | `catalog.product.update` | `name`, `description?`, `isIncluded`, `sortOrder` |
| Requirements | PUT `/admin/catalog/travel-products/{id}/requirements` | `catalog.product.update` | `title`, `description?`, `isMandatory`, `sortOrder` |
| Safety notices | PUT `/admin/catalog/travel-products/{id}/safety-notices` | `catalog.product.update` | `title`, `content`, `severity`, `sortOrder` |
| Product media | GET/PUT `/admin/catalog/travel-products/{id}/media` | GET: `catalog.product.read` + `catalog.product.media.read`; PUT: `catalog.product.media.manage` | GET asosiasi/status asset; PUT `expectedRevisionId` + ordered `mediaAssociations[]`: `mediaAssetId`, `usageRole`, `sortOrder`, `altText?`, `caption?` |

Setiap media asset yang dirujuk harus berasal dari instalasi yang sama dan memiliki purpose CATALOG_CONTENT; asset yang sudah dihapus atau sedang dalam deletion reservation tidak dapat diasosiasikan. Asosiasi sumber boleh dibuat saat asset masih PRIVATE/PENDING_SCAN agar alur upload dan scan tidak terhambat. Penggunaan publik tetap mensyaratkan CLEAN/PUBLIC dan asosiasi ke TravelProductRevision yang dipublikasikan. Relasi divalidasi terhadap pemilik produk dan tidak dapat dipasang lintas produk tanpa permission eksplisit.

#### 4.4 Endpoint Catalog publik

| Metode & path | Respons | Aturan |
|---|---|---|
| GET `/public/destinations` | Ringkasan Destination publik untuk katalog dan section Destinasi Pilihan Beranda | Hanya Destination aktif yang memiliki minimal satu TravelProduct dengan published revision valid dan availability ON; hasil tidak memuat Destination tanpa produk publik yang tersedia |
| GET `/public/destinations/{slug}` | Detail Destination dan ringkasan TravelProduct terkait | Destination harus memenuhi syarat publik yang sama; hanya produk published + ON; tidak menyertakan relasi/draft, produk OFF, atau data operasional privat |
| GET `/public/travel-products` | Kartu produk yang dipublikasikan, participation type, label pengalaman, harga mulai yang aman jika dikonfigurasi | Hanya revision terpublikasi dan package yang dapat dipesan; `startingPrice` berupa string integer Rupiah tanpa pecahan (contoh `"250000"`) dan `currency` selalu `"IDR"` bila harga tersedia |
| GET `/public/travel-products/{slug}` | Snapshot produk terbit yang lengkap: description, facilities, requirements, safety, packages, inclusions, media, itinerary | Jalur pembacaan yang diterapkan hanya menggabungkan `TravelProduct.published_revision_id` dengan revisinya yang berstatus PUBLISHED; media diambil melalui asosiasi revisi dan gerbang penyajian publik yang sama; tidak pernah menggabungkan data penyuntingan yang masih dapat berubah |

Untuk response daftar TravelProduct dan ringkasan produk pada Destination, `startingPrice` adalah string integer IDR; `currency` bernilai `"IDR"` jika harga tersedia dan keduanya null bila tidak ada paket/harga valid. Perbandingan harga dilakukan dengan integer presisi dari published snapshot, bukan floating point. Snapshot lama dengan nominal berakhiran `.00` tetap dapat dibaca untuk kompatibilitas, tetapi pecahan nonnol atau currency selain IDR ditolak.

Aturan proyeksi Destination publik:
- Destination merupakan informasi tempat dan tidak menjadi sumber harga, paket, itinerary, Meeting Point, Add-on, jadwal, atau kapasitas.
- Public Destination hanya memenuhi syarat bila record Destination aktif dan memiliki sedikitnya satu TravelProduct terkait dengan published revision valid (publication_state=PUBLISHED) serta availability operasional ON. Destination yang tidak memenuhi syarat tidak muncul pada list dan detail publik (detail mengembalikan not-found).
- Daftar produk terkait pada Destination hanya memuat TravelProduct yang memenuhi syarat published + ON. Status ON/OFF tetap terpisah dari lifecycle revision; ON tidak menerbitkan Draft.
- Detail Destination menyajikan informasi tempat dari record Destination dan referensi/ringkasan produk terkait. Pengunjung membuka detail TravelProduct untuk membaca harga, paket A/B/C, tier, inclusions/exclusions, Meeting Point, Add-on, itinerary, persyaratan, keselamatan, serta informasi booking. Nilai komersial selalu berasal dari published TravelProductRevision.
- Media Destination hanya boleh dikirim sebagai public media reference yang telah lolos policy media dan delivery. Jangan menerima URL/storage key bebas atau menyusun URL di frontend. Bila belum ada asosiasi media Destination yang didukung backend, jangan mengarang gambar dari fixture lokal sebagai konten produksi.
- Kontrak response field-level tetap mengikuti DTO runtime setelah audit implementasi Destination; aturan di atas menetapkan visibility, ownership data, dan relasi publik, bukan izin menambah field database yang belum ada.


### 4.4.1 Destination public projection dan cover media

- GET /public/destinations dan GET /public/destinations/{slug} hanya mengembalikan Destination ACTIVE yang terdapat pada destinations array dari published TravelProductRevision valid milik produk PUBLISHED + ON. Public projection tidak membaca ProductDestination mutable sebagai sumber relasi, sehingga edit draft tidak mengubah katalog publik sebelum publish.
- Destination publik wajib memiliki satu DestinationMedia COVER. Media harus purpose CATALOG_CONTENT, visibility PUBLIC, scan CLEAN, tidak diblokir, tidak memiliki deletion latch, serta memiliki PUBLIC_THUMBNAIL dan PUBLIC_DISPLAY variant yang cocok dengan checksum/object version. Destination tanpa cover publik tidak ditampilkan. Alur Admin: unggah media katalog → tunggu scan CLEAN → asosiasikan cover ke Destination → setujui public delivery dengan MFA dan alasan → resolver publik memeriksa ulang asosiasi dan status.
- DTO Destination berisi id, slug, name, description, region, cover public reference (url, usageRole, altText, caption), dan products[]. Ringkasan produk berisi id, slug, title, shortDescription, participationType, experienceCategories, startingPrice, currency. Detail komersial tetap dibaca melalui endpoint TravelProduct.
- PUT /admin/catalog/destinations/{destinationId}/cover memakai catalog.destination.manage, CSRF, expectedUpdatedAt, mediaAssetId, altText opsional, caption opsional. Backend mengunci Destination lalu MediaAsset, memeriksa purpose/visibility/scan/variants/deletion latch, mengganti satu cover atomik, dan menulis AuditEvent.
- DELETE /admin/catalog/destinations/{destinationId}/cover?expectedUpdatedAt=... memakai permission, CSRF, optimistic concurrency, dan AuditEvent. Menghapus asosiasi tidak menghapus MediaAsset/storage object.
- Frontend memakai URL public reference dari API; tidak menyusun storage key, URL storage, atau path varian sendiri. Cover media bukan bagian snapshot TravelProduct dan tidak mengubah revision produk.

Route daftar dan detail publik hanya mengembalikan produk yang memiliki penunjuk revisi terbit yang valid dan `publication_state=PUBLISHED`. Harga daftar dan ringkasan Destination ditentukan melalui perbandingan integer Rupiah presisi dari nilai tier di dalam snapshot terbit; sistem tidak membaca baris `PricePackageTier` terkini. Media detail hanya diambil melalui `travel_product_revision_media` milik revisi terbit tersebut. Media yang tidak tersedia atau telah dicabut tidak disertakan. Gangguan basis data atau layanan penyajian media publik diteruskan sebagai kesalahan layanan.

### 5. Pricing: paket, inclusions, Meeting Point, dan add-on

#### 5.1 Endpoint paket

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products/{productId}/packages` | `pricing.package.read` | UUID `productId` pada path | Daftar PricePackage milik satu TravelProduct beserta ringkasan tier | Tidak menyediakan daftar paket lintas produk melalui endpoint global |
| POST `/admin/catalog/travel-products/{productId}/packages` | `pricing.package.manage` | `code` A/B/C, `name`, `description?`, `terms?`, `minParticipants`, `maxParticipants?`, `baseAmount`, `currency`, `isPublic?`, `validFrom`, `validUntil?`; wajib `Idempotency-Key` | PricePackage baru beserta tier awal | Produk ditentukan oleh path; server menetapkan TIERED/PER_PARTICIPANT |
| PUT `/admin/pricing/packages/{packageId}` | `pricing.package.manage` | `expectedUpdatedAt`, `name`, `description?`, `terms?`, `isPublic`, `isActive`, `validFrom`, `validUntil?` | Metadata PricePackage yang diperbarui | Tidak ada route deactivate terpisah; status diubah melalui endpoint ini |

A/B/C hanya merupakan kode pilihan tetap dan tidak berarti termurah/menengah/premium. Paket nonaktif atau belum dipublikasikan tidak dapat dipilih untuk Booking baru. Detail tier dan aturan konkurensi dijelaskan pada §5.3. Endpoint pada tabel ini mencerminkan route yang tersedia pada `CatalogPricingController`; route global `GET/POST /admin/pricing/packages` dan route `POST .../deactivate` tidak tersedia dan bukan kontrak runtime.

**Kontrak Add-on yang telah disetujui:** nilai pricingUnit Add-on V1 adalah `PER_PARTICIPANT`, `PER_BOOKING`, `PER_UNIT`, dan `PER_GUIDE`; kuantitas mengikuti aturan pada Business Rules §12.2.1.

#### 5.2 Inclusions paket

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/pricing/packages/{packageId}/inclusions` | `pricing.package.read` | — | Daftar inclusion lengkap dan berurutan, mencakup item aktif maupun nonaktif, beserta `updatedAt` parent package |
| PUT `/admin/pricing/packages/{packageId}/inclusions` | `pricing.package.manage` | Header wajib: `Idempotency-Key`; body: `expectedUpdatedAt` (timestamp parent PricePackage) dan ordered `items[]`: `title`, `description?`, `isActive`, `sortOrder` | Package inclusions beserta `updatedAt` parent package |

Inclusion berarti sudah termasuk dalam harga paket. Tambahan opsional merupakan AddOn, bukan inclusion. Snapshot Booking membekukan daftar inclusion saat pembelian. Replacement daftar wajib membawa `expectedUpdatedAt` dari parent PricePackage dan `Idempotency-Key`; timestamp stale menghasilkan HTTP 409 `REVISION_CONFLICT`. Penggantian daftar, pembaruan `PricePackage.updatedAt`, AuditEvent, dan response snapshot idempotensi dilakukan atomik. Replay key/payload yang sama mengembalikan hasil pertama tanpa mutasi atau audit kedua; key sama dengan payload berbeda menghasilkan `IDEMPOTENCY_CONFLICT`.

#### 5.2.1 Exclusions paket

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/pricing/packages/{packageId}/exclusions` | `pricing.package.read` | — | Daftar exclusion lengkap dan berurutan, mencakup item aktif maupun nonaktif, beserta `updatedAt` parent package |
| PUT `/admin/pricing/packages/{packageId}/exclusions` | `pricing.package.manage` | Header wajib: `Idempotency-Key`; body: `expectedUpdatedAt` (timestamp parent PricePackage) dan `items[]` berurutan yang berisi `title`, `description?`, `isActive`, `sortOrder` | Daftar exclusion package yang telah diperbarui beserta `updatedAt` parent package |

Request body example:

```json
{
  "expectedUpdatedAt": "2026-12-21T07:00:00.000Z",
  "items": [
    {
      "title": "Transportasi dari kota asal",
      "description": "Transportasi menuju meeting point tidak termasuk.",
      "isActive": true,
      "sortOrder": 1
    }
  ]
}
```

Endpoint GET memastikan PricePackage tersedia, mengembalikan seluruh item yang tersimpan (aktif dan nonaktif) dengan urutan berdasarkan `sortOrder` lalu ID stabil, serta menyertakan `updatedAt` parent terkini. Endpoint ini hanya membaca data dan menggunakan `Cache-Control: no-store`. Endpoint PUT mengganti seluruh koleksi exclusion untuk PricePackage yang ditentukan oleh `packageId`. Nilai `expectedUpdatedAt` harus sama dengan `updatedAt` PricePackage parent terkini; nilai yang sudah kedaluwarsa menghasilkan HTTP 409 `REVISION_CONFLICT` tanpa mengubah data. Timestamp parent diperbarui dalam transaksi yang berhasil agar perubahan bersamaan pada koleksi turunan package menggunakan revision yang sama sebagai acuan konkurensi. Penggantian daftar, pembaruan timestamp parent, dan audit event disimpan secara atomik; kegagalan apa pun membatalkan seluruh operasi. Pemanggil wajib mengirim `Idempotency-Key`: key dan payload kanonis yang sama akan mengembalikan ulang respons awal tanpa menjalankan mutasi/audit kembali, sedangkan key yang sama dengan payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`. Otorisasi diperiksa kembali saat permintaan diulang. Validasi dan pemeriksaan kepemilikan package berlaku untuk setiap item; respons mengembalikan identifier package, daftar exclusion tersimpan yang berurutan, dan `updatedAt` parent terkini.

Exclusion adalah item yang tidak termasuk dalam harga paket dan dikelola independen untuk setiap PricePackage A/B/C. Exclusion bukan AddOn dan tidak otomatis menimbulkan biaya; layanan berbayar tambahan hanya ditagihkan bila dikonfigurasi sebagai AddOn dan dipilih secara eksplisit. Hanya exclusion aktif yang masuk ke published TravelProductRevision. Untuk revision lama yang belum memiliki properti `exclusions`, consumer memperlakukannya sebagai daftar kosong; revision baru memproyeksikan `exclusions` sebagai array (termasuk array kosong).

#### 5.3 Harga paket bertingkat

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/catalog/travel-products/{productId}/packages` | `pricing.package.read` | — | Daftar PricePackage A/B/C dan ringkasan tier |
| POST `/admin/catalog/travel-products/{productId}/packages` | `pricing.package.manage` | `code`, `name`, `description?`, `terms?`, `minParticipants`, `maxParticipants?`, `baseAmount`, `currency`, `isPublic?`, `validFrom`, `validUntil?`; wajib `Idempotency-Key` | PricePackage baru; server menetapkan TIERED/PER_PARTICIPANT dan database membuat tier awal |
| PUT `/admin/pricing/packages/{packageId}` | `pricing.package.manage` | `expectedUpdatedAt`, `name`, `description?`, `terms?`, `isPublic`, `isActive`, `validFrom`, `validUntil?` | Metadata/visibility/validity PricePackage; code dan summary harga tidak dapat diedit langsung |
| GET `/admin/pricing/packages/{packageId}/tiers` | `pricing.package.read` | — | Daftar tier peserta |
| POST `/admin/pricing/packages/{packageId}/tiers` | `pricing.package.manage` | `minParticipants`, `maxParticipants?`, `baseAmount` (integer string Rupiah), `currency: IDR`; wajib `Idempotency-Key` | Tier paket baru |
| PUT `/admin/pricing/packages/{packageId}/tiers/{tierId}` | `pricing.package.manage` | `expectedUpdatedAt`, `minParticipants`, `maxParticipants?`, `baseAmount`, `currency` | Tier paket yang diperbarui |
| DELETE `/admin/pricing/packages/{packageId}/tiers/{tierId}?expectedUpdatedAt=...` | `pricing.package.manage` | Optimistic concurrency timestamp | Tier dihapus bila bukan tier terakhir dan tidak direferensikan Booking |

Rules:
- PricePackage adalah identitas stabil untuk pilihan A/B/C; satu PricePackage memiliki satu atau lebih PricePackageTier. Create PricePackage membuat tier awal dari min/max/baseAmount; server selalu menetapkan pricingMode `TIERED` dan pricingUnit `PER_PARTICIPANT`.
- Rentang peserta bersifat inklusif, tidak boleh overlap, dan setiap PricePackage harus mempertahankan minimal satu tier. Gap antar-rentang diperbolehkan tetapi checkout dengan jumlah peserta yang tidak cocok harus ditolak. DB trigger menjaga overlap/last-tier; FK Booking mencegah menghapus tier yang sudah dipakai.
- `baseAmount` adalah harga per peserta pada tier tersebut. Backend memilih tier berdasarkan `participantCount`; browser tidak memilih atau mengirim tier ID/harga. Create wajib memakai `Idempotency-Key`; update/delete memakai `expectedUpdatedAt`.
- `price_packages.min_participants`, `max_participants`, dan `base_amount` adalah ringkasan turunan dari tier, bukan sumber quote.

### 5.4 Kelayakan dan harga Meeting Point

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/meeting-points` | `pricing.meeting_point.read` | Query: `isActive`, search | Meeting Point master list |
| POST `/admin/meeting-points` | `pricing.meeting_point.manage` | `code`, `name`, `description?`, `address`, `latitude?`, `longitude?`, `mapUrl?`, `meetingInstructions?`; wajib `Idempotency-Key` | Meeting Point |
| PUT `/admin/meeting-points/{id}` | `pricing.meeting_point.manage` | `expectedUpdatedAt`, `name`, `description?`, `address`, `latitude?`, `longitude?`, `mapUrl?`, `meetingInstructions?`, `isActive` | Meeting Point |
| PUT `/admin/pricing/packages/{packageId}/meeting-points` | `pricing.package.manage` | `items[]`: `meetingPointId`, `additionalFeePerParticipant` (integer string Rupiah), `currency: IDR` | Full replacement of package Meeting Point eligibility and additional fee per participant |

Rules:
- Row pada `PackageMeetingPointPrice` wajib tersedia agar Meeting Point memenuhi syarat untuk suatu paket.
- `additionalFeePerParticipant` adalah biaya tambahan per peserta dan dipetakan ke `package_meeting_point_prices.amount`. Nilai ini ditambahkan ke `price_package_tiers.base_amount`; bukan harga penuh/override. Nilai `0` berarti Meeting Point tersebut tidak menambah biaya. Kolom amount wajib NOT NULL; NULL bukan fallback ke harga paket dan migration fail-closed sampai data lama direkonsiliasi.
- Mata uang harus sama dengan mata uang paket.
- `DepartureMeetingPoint.price_adjustment` tidak boleh ditambahkan lagi ke harga pada V1 karena akan menjadi sumber biaya kedua yang bertentangan dengan biaya per kombinasi paket/Meeting Point. Kolom legacy tetap ada pada schema saat ini; runtime quote tidak boleh membaca nilai non-zero sebagai surcharge. Menghapus mapping PackageMeetingPointPrice yang masih direferensikan DepartureMeetingPoint ditolak oleh FK.
- Booking Open Trip maupun Private Trip katalog publik hanya dapat memilih Meeting Point yang dipetakan untuk Departure + PricePackage tersebut. Private Trip katalog memakai jalur harga dan eligibility yang sama; tidak menggunakan snapshot Offer.

### 5.5 Endpoint add-on

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/pricing/add-ons` | `pricing.add_on.read` | Query: `isActive`, search | AddOn list | Service supplements only |
| POST `/admin/pricing/add-ons` | `pricing.add_on.manage` | `code`, `name`, `description?`, `pricingUnit`, `baseAmount` (integer string Rupiah), `currency: IDR`; wajib `Idempotency-Key` | AddOn | No merchandise/equipment rental |
| PUT `/admin/pricing/add-ons/{id}` | `pricing.add_on.manage` | `expectedUpdatedAt`, `name`, `description?`, `pricingUnit`, `baseAmount`, `currency`, `isActive` | AddOn | Historical BookingAddOn snapshot unchanged |
| PUT `/admin/catalog/travel-products/{productId}/add-ons` | `catalog.product.update` | `items[]`: `addOnId`, `isAvailable`, `minQuantity`, `maxQuantity?` | Full replacement of ProductAddOn mapping; omitted rows become unavailable | Validate quantity bounds; new mappings set legacy price_override NULL and updates preserve it |
| GET `/admin/catalog/travel-products/{productId}/add-ons/{productAddOnId}/eligibility` | `pricing.add_on.read` | — | Daftar kombinasi package + Departure yang tersimpan | Rows include availability state |
| PUT `/admin/catalog/travel-products/{productId}/add-ons/{productAddOnId}/eligibility` | `pricing.add_on.manage` | `items[]`: `pricePackageId`, `departureId`, `isAvailable` | ProductAddOnEligibility mapping | Full replacement: omitted prior rows become unavailable, not deleted; package and Departure must belong to the same TravelProduct; absence means not eligible |

### 5.6 Perilaku Add-on opsional

- Add-on tidak wajib dipilih. `addOns` boleh tidak dikirim atau berupa array kosong; kedua kondisi berarti tidak ada Add-on yang dibeli dan tidak menambahkan biaya.
- Setiap item pada `addOns[]` hanya menyatakan Add-on yang dipilih pelanggan beserta `addOnId` dan `quantity`; client tidak mengirim `unitAmount` atau `lineTotal`.
- Backend hanya membuat `BookingAddOn` untuk item yang benar-benar dipilih setelah memvalidasi AddOn aktif, ProductAddOn tersedia untuk TravelProduct, ProductAddOnEligibility aktif untuk PricePackage + Departure yang dipilih, kuantitas dalam batas, harga/currency dari konfigurasi server, dan tidak ada duplikasi/overlap manfaat yang sudah termasuk dalam paket.
- Field legacy `ProductAddOn.price_override` tidak diekspos pada kontrak Admin V1 dan tidak boleh dipakai sebagai sumber quote sampai Owner menyetujui precedence terhadap nominal master AddOn. Create mapping baru menyimpan NULL; update mapping tidak mengubah nilai historis.
- Satuan harga Add-on ditetapkan per Add-on sesuai jenisnya. Allowlist V1 adalah `PER_PARTICIPANT`, `PER_BOOKING`, `PER_UNIT`, dan `PER_GUIDE`: kuantitas per peserta 0..participantCount tanpa pemilihan identitas peserta; per Booking tepat 1 saat dipilih; per unit/per guide mengikuti min/max konfigurasi Admin. Admin menetapkan unit dan nominal harga. `minQuantity = 0` pada mapping katalog tidak menjadikan Add-on wajib; tidak dipilih berarti tidak ada baris BookingAddOn.
- Total akhir dihitung backend dari harga paket + biaya Meeting Point + Add-on yang dipilih, sesuai unit yang telah disahkan. Backend tidak menerima harga atau total dari browser.

### 6. Endpoint itinerary

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.read` | Query: `packageId`, `isActive` | Itinerary variants | Scoped to product |
| POST `/admin/catalog/travel-products/{productId}/itineraries` | `catalog.itinerary.manage` | `packageId`, `title`, `summary?`, `durationDays`, `days[]` | Variant dengan struktur hari dan item | Package harus menjadi bagian dari product yang sama |
| PUT `/admin/catalog/itineraries/{variantId}` | `catalog.itinerary.manage` | `expectedUpdatedAt`, title/summary/duration/days/items | Updated variant | Snapshot Booking yang sudah ada tidak berubah |
| POST `/admin/catalog/itineraries/{variantId}/deactivate` | `catalog.itinerary.manage` | `reason` | Inactive variant | Menandai nonaktif tanpa menghapus variant/day/item atau mapping Departure historis; variant nonaktif tidak dapat dipilih untuk konfigurasi/Booking baru |
| PUT `/admin/scheduling/departures/{departureId}/meeting-points` | `scheduling.departure.meeting_point.manage` | `Idempotency-Key`, `expectedUpdatedAt`, full replacement `items[]`: `pricePackageId`, `meetingPointId`, `itineraryVariantId?` | Departure Meeting Point mapping | Open Trip dan Private Trip katalog; package/product/Meeting Point/itinerary compatibility validated; currency diturunkan dari PricePackage |

Setiap mapping mengikat satu Departure + PricePackage + MeetingPoint; kombinasi package/MeetingPoint yang sama tidak boleh duplikat. Package harus milik TravelProduct Departure, aktif, dan memiliki row PackageMeetingPointPrice untuk MeetingPoint aktif tersebut. Currency selalu diturunkan dari PricePackage; client tidak mengirim currency atau nominal. `price_adjustment` adalah kolom legacy yang ditulis nol dan tidak pernah menjadi sumber harga V1. ItineraryVariant opsional selama konfigurasi, tetapi jika diisi harus aktif dan cocok dengan TravelProduct + PricePackage. Booking baru hanya boleh menggunakan mapping yang itinerary-nya sudah terisi. Aturan berlaku untuk Open Trip dan Private Trip katalog; PrivateTripOffer khusus tetap legacy/deferred dan bukan jalur V1.

### 7. Endpoint Scheduling dan ketersediaan

| Metode & path | Permission | Permintaan | Respons | Catatan |
|---|---|---|---|---|
| GET `/admin/scheduling/departures` | `scheduling.departure.read` | Query: product, package, date range, status | Departure summaries | Admin |
| POST `/admin/scheduling/departures` | `scheduling.departure.create` | `travelProductId`, `pricePackageId?`, `startsAt`, `endsAt`, `bookingOpensAt`, `bookingClosesAt`, `capacityUnit`, `capacityTotal` | Departure | Open Trip dan Private Trip katalog publik wajib mengacu pada TravelProduct dan PricePackage yang sesuai; Offer conversion adalah legacy/deferred dan bukan jalur create Departure V1 |
| GET `/admin/scheduling/departures/{id}` | `scheduling.departure.read` | — | Departure, mappings, allocation summary | No unnecessary PII |
| PUT `/admin/scheduling/departures/{id}` | `scheduling.departure.update` | `Idempotency-Key`, `expectedUpdatedAt`, mutable schedule/status/capacity fields | Departure | DRAFT dapat dipublikasikan setelah product/package/schedule/capacity valid; cancel/abort/complete bukan melalui PUT; schedule tidak dapat diubah saat allocation ACTIVE; capacity reduction tidak boleh di bawah active allocation |
| POST `/admin/scheduling/departures/{id}/cancel` | `scheduling.departure.cancel` + fresh MFA step-up | `Idempotency-Key`, `expectedUpdatedAt`, `reasonCategory`, `reason` | DepartureCancellationEvent OPEN + one resolution PENDING per Booking with CapacityAllocation ACTIVE; affected count | NUN cancellation before execution starts; atomic affected-booking snapshot; not customer cancellation |
| GET `/admin/scheduling/departure-cancellation-events/{eventId}` | `scheduling.departure.read` | — | Event status and affected Booking resolution summaries | No participant PII beyond Admin scope |
| POST `/admin/scheduling/departure-cancellation-resolutions/{resolutionId}/decision` | `scheduling.departure.cancel` + fresh MFA step-up | `Idempotency-Key`, `expectedUpdatedAt`, `customerChoice` (`FULL_REFUND` or `RESCHEDULE`), `targetDepartureId?`, `reason` | Resolution PROCESSING for payout-backed FULL_REFUND; COMPLETED for successful RESCHEDULE or no-cash outcome | Booker choice is received offline and recorded by Admin; no public/customer endpoint. FULL_REFUND mengikuti policy operator cancellation [Aturan Bisnis](../business/BusinessRules.md) §12.2.6 dan payout berjalan asinkron; RESCHEDULE requires compatible available target and no additional charge; if target unavailable request returns 409 and resolution remains PENDING; no client-supplied nominal refund |
| GET `/public/departures` | Public | Query: `travelProductId`, `from`, `to`, `packageId?` | Bookable departures, available Meeting Points, indicative capacity | Availability is indicative; booking revalidates atomically |
| GET `/public/departures/{departureId}` | Public | — | Safe schedule and available options | No participant/Booking details |

Public availability hanya mengembalikan Departure PUBLISHED pada booking window yang sedang terbuka dan masih memiliki kapasitas. Paket, MeetingPoint, dan ItineraryVariant harus cocok dengan published TravelProductRevision yang sama; sumber mutable yang belum dipublikasikan tidak diekspos. Mapping tanpa itinerary aktif tidak ditampilkan sebagai opsi yang dapat dipesan. Kapasitas yang ditampilkan adalah indikatif dan bukan hold/reservasi; Booking tetap mengulang seluruh validasi secara atomik.

Pembatalan oleh operator berbeda dari pembatalan yang diminta pelanggan. Event creation membuat satu resolution PENDING per Booking dengan allocation ACTIVE; endpoint decision hanya mengisi pilihan pada resolution tersebut, bukan membuat resolution baru. Booker menyampaikan pilihan melalui kanal NUN dan Admin berwenang mencatatnya; tidak ada customer account, OTP, portal, atau public resolution endpoint. FULL_REFUND membuat satu Refund untuk setiap peserta berdasarkan operator-cancellation policy [Aturan Bisnis](../business/BusinessRules.md) §12.2.6; satu Refund dapat mengacu pada beberapa transaksi sumber (DP dan BALANCE) yang memiliki alokasi untuk peserta yang sama. RESCHEDULE memindahkan Booking tanpa biaya tambahan dan mempertahankan snapshot harga awal, hanya jika belum pernah memakai satu kali reschedule. Status peserta CANCELLED/FORFEITED tidak direaktivasi. Endpoint tidak menerima nominal refund hasil kalkulasi client atau melewati persyaratan bukti payout Payment.

Open Trip dan Private Trip katalog V1 sama-sama menggunakan capacity unit PARTICIPANT. GROUP adalah legacy/deferred, tidak diterima untuk Departure V1 baru dan tidak diekspos pada katalog publik. Endpoint publik tidak pernah mengekspos baris alokasi internal atau identitas peserta.

### 8. Permission dan otorisasi

Katalog permission, cakupan resource, step-up, dan pemetaan role dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). Tabel route pada dokumen ini hanya menyatakan capability yang dibutuhkan tiap operasi; tabel ini tidak membuat katalog permission atau pemetaan role kedua. Permission Team Directory, Catalog, Pricing, dan Scheduling harus sudah terdaftar pada [Spesifikasi Keamanan](../security/SecuritySpecification.md) sebelum route terkait diaktifkan. Role NUN tetap menjadi konfigurasi instalasi.

### 9. Kesalahan kontrak API

| Kode kesalahan | HTTP | Kondisi | Kriteria penerimaan 
|---|---:|---|---
| `IDEMPOTENCY_CONFLICT` | 409 | Idempotency-Key sama pada scope operasi/resource yang sama tetapi canonical payload berbeda | ; ; 
| `REVISION_CONFLICT` | 409 | expectedRevisionId/expectedUpdatedAt tidak lagi current | ; ; ; ; 
| `INVALID_TEMPLATE` | 422 | templateKey tidak terdaftar | 
| `INVALID_CONTENT_SCHEMA` | 422 | contentSnapshot memiliki field/component/schemaVersion yang tidak didukung | ; 
| `MEDIA_NOT_PUBLISHABLE` | 422 | referenced media bukan CLEAN/PUBLIC | ; 
| `RESOURCE_ALREADY_REFERENCED` | 409 | Reserved: tidak ada route CMS/Catalog/Pricing/Scheduling V1 saat ini yang melakukan hard-delete atau operasi yang mengeluarkan kode ini; jangan gunakan sebelum route terkait disetujui dan dikontrak | Reserved; belum digunakan pada V1 
| `PACKAGE_SLOT_LIMIT` | 409 | lebih dari tiga slot A/B/C atau slot code duplikat per TravelProduct | 
| `PACKAGE_NOT_BOOKABLE` | 422 | package inactive, unpublished, atau di luar validity window | 
| `MEETING_POINT_NOT_ALLOWED` | 422 | Meeting Point tidak eligible untuk package/Departure | ; 
| `ITINERARY_INCOMPATIBLE` | 422 | itinerary variant tidak cocok dengan product/package/Meeting Point mapping | ; 
| `CURRENCY_MISMATCH` | 422 | package, override, adjustment, atau add-on currency mismatch | ; ; 
| `PRICE_CONFIGURATION_INCOMPLETE` | 422 | required pricing basis belum ditentukan atau invalid | ; 
| `DEPARTURE_NOT_BOOKABLE` | 409 | Departure status atau booking window tidak lagi mengizinkan Booking | ; 
| `RESCHEDULE_LIMIT_REACHED` | 409 | Booking telah menggunakan satu kali pemindahan Departure yang diizinkan | 
| `RESCHEDULE_TARGET_INCOMPATIBLE` | 422 | target Departure tidak kompatibel dengan Booking/Meeting Point snapshot | 
| `DEPARTURE_EXECUTION_ALREADY_STARTED` | 409 | TripExecution sudah IN_PROGRESS; pre-trip cancellation ditolak, gunakan abort flow | ; 
| `CANCELLATION_RESOLUTION_NOT_PENDING` | 409 | Resolution sudah diproses atau terminal | 
| `CANCELLATION_RESOLUTION_STALE` | 409 | expectedUpdatedAt tidak cocok; refresh resolution sebelum retry | 
| `RESOLUTION_TARGET_UNAVAILABLE` | 409 | Target tidak memiliki kapasitas; transaksi rollback dan resolution tetap PENDING | ; 
| `CAPACITY_UNAVAILABLE` | 409 | atomic allocation cannot be made | ; ; 

### 10. Penerimaan dan bukti rilis

Skenario penerimaan, cakupan pengujian penolakan otorisasi, kelengkapan OpenAPI, dan gerbang rilis CMS/Catalog/Scheduling ditetapkan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md). Implementasi/runtime MediaAsset lifecycle, deletion reservation, tombstone, scanner, variant, dan provider/environment activation dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md). Bagian ini menjadi sumber route, DTO, permission, dan perilaku API; checklist readiness dan lifecycle worker dimiliki dokumen yang sesuai.

## Operasional, Finance, Outbox, dan Audit

> **Cakupan Operations V1:** manifest peserta, TripExecution, checklist ON_TRIP/POST_TRIP, roster kru Departure sederhana, Departure History, Finance, Outbox, dan Audit. Konfirmasi kehadiran peserta serta koordinasi PRE_TRIP tetap menjadi tanggung jawab operasional NUN di luar Core.

> Dokumen ini menetapkan kontrak API Operations, Crew, Finance, Outbox, dan Audit untuk setiap instalasi klien. Mutasi roster menggunakan permission yang terikat pada instalasi serta exact Departure/entry binding. Importer Finance menggunakan allowlist source context dan source existence guard.

Semua cookie-authenticated mutation wajib mengikuti kontrak token CSRF synchronizer pada [Spesifikasi Keamanan](../security/SecuritySpecification.md) dan kriteria penerimaan [Pengujian dan Rilis](../testing/TestingAndRelease.md). middleware Origin adalah kontrol tambahan dan bukan pengganti CSRF token.

### 1. Prinsip

- Semua operasi mengikuti standar idempotensi dan kendali perubahan bersamaan pada §6; kebutuhan header dan perilaku spesifik tetap dinyatakan pada kontrak setiap endpoint.
- `expectedVersion`/`expectedUpdatedAt` tetap wajib pada update yang mensyaratkannya; idempotency tidak menggantikan kendali perubahan bersamaan.
- Operations mengelola pelaksanaan Departure; Booking dan Payment tetap menjadi sumber kebenaran untuk pemesanan dan uang.
- Manifest mengagregasi BookingParticipant per Departure. Manifest hanya menyatakan peserta yang terdaftar melalui Booking CONFIRMED.
- Departure History adalah snapshot historis; bukan AuditEvent dan bukan Restricted Evidence Archive.
- CrewProfile adalah data kru operasional, bukan akun User/Admin.
- Finance read-only terhadap source Booking/Payment/PaymentException/Refund. Finance hanya menulis Expense, FinanceAdjustment, dan ReconciliationRecord; `PaymentExceptionResolution RETURN_FUNDS` finalized adalah fakta cash-out milik Payment yang dibaca Finance, bukan row yang ditulis Finance. Finance read models hanya mengembalikan agregat/field operasional yang diizinkan; akses `finance.*` tidak memberi `participant.pii.read`, `participant.identity.read_full`, atau `evidence.*`. Query/join Booking atau peserta tidak boleh menyertakan nama, kontak, NIK, identitas penuh, metadata evidence sensitif, storage key, atau binary; kebutuhan identitas harus melalui use case dan permission peserta terpisah, bukan melalui Finance.
- Outbox dan Notification berjalan sebagai workload worker; external provider dipanggil setelah source transaction commit.
- AuditEvent append-only. Restricted Evidence dan Legal Hold memakai akses terpisah, purpose-bound, dan diaudit.
- Full NIK, token, secret, evidence binary, dan PII tidak boleh masuk log atau payload Outbox.

### 2. Operations — Manifest Peserta

#### 2.1 Manifest

| Metode / endpoint | Permission | Permintaan | Respons / aturan |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/manifest` | `operations.manifest.read` + `participant.pii.read` | Departure scope | Departure summary, Booking reference, participant reference, participant full name, masked participant phone (last 4 digits only), registered count, intake completeness |

Aturan manifest:
- Manifest mengagregasi Booking `CONFIRMED`, BookingParticipant `ACTIVE`, BookingParticipantDepartureAssignment `ACTIVE`, serta CapacityAllocationParticipant `ACTIVE` yang terhubung ke CapacityAllocation `ACTIVE` pada Departure yang sama dengan assignment. `Booking.departure_id` tetap checkout Departure dan bukan current Departure setelah reschedule parsial.
- Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, atau allocation `RELEASED` tidak masuk manifest aktif.
- Manifest adalah daftar peserta terdaftar, bukan absensi atau bukti kehadiran fisik.
- Core V1 tidak menyediakan check-in, hadir/tidak hadir, actual-departure status, QR/GPS attendance, atau attendance correction.
- Konfirmasi kehadiran, pengingat, keterlambatan, dan koordinasi peserta dilakukan NUN secara personal melalui kanal operasional seperti WhatsApp.
- Manifest response field allowlist V1 hanya `participantReference`, `bookingReference`, `fullName`, `phoneMasked` (last 4 digits), dan non-PII intake completeness; nomor telepon mentah hanya tersedia melalui scoped participant PII use case terpisah. DOB, gender, NIK/ciphertext, registered address, hiking booking code, emergency-contact name/relationship/phone, health/allergy notes, dan free-text special notes tidak boleh muncul pada manifest, list projection, export operasi, atau cache manifest.
- Full NIK/identity untuk verifikasi offline tidak menjadi field manifest; gunakan use case identitas terpisah dengan `participant.identity.read_full`, fresh MFA step-up, reason, scope Booking/Participant, dan AuditEvent. Manifest tidak menampilkan Restricted Evidence.

### 3. TripExecution dan checklist eksekusi

#### 3.1 TripExecution

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up sesuai kebijakan | `Idempotency-Key`, ringkasan awal opsional; timestamp server | TripExecution IN_PROGRESS; tidak ada gerbang kesiapan PRE_TRIP atau handoff kru terencana |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | — | Execution state, ON_TRIP/POST_TRIP checklist, operational notes; tidak menyajikan CrewAssignment aktual pada V1 |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `Idempotency-Key`, `summary?`; server timestamp | COMPLETED; Operations command orchestration updates Scheduling.Departure and Booking via command ports; BookingStatusHistory appended |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + fresh MFA step-up | `Idempotency-Key`, `reason`; server timestamp | ABORTED; Operations calls Scheduling.AbortDeparture in same transaction; no Booking/payment efek samping |

Lifecycle TripExecution: IN_PROGRESS → COMPLETED atau ABORTED. Satu TripExecution untuk setiap Departure. Start hanya diterima untuk Departure PUBLISHED dan mengunci Departure; jika operator cancellation menang lebih dahulu, start ditolak. Jika start menang lebih dahulu, pre-trip cancellation ditolak dan penghentian setelah mulai memakai abort. Operasi start/complete/abort bersifat idempoten; status terminal tidak dapat kembali menjadi aktif. Timestamp dari client tidak diterima. Memulai eksekusi tidak terhalang oleh ketiadaan checklist/readiness PRE_TRIP atau roster kru yang kosong/belum dikonfirmasi. Complete mengorkestrasi Scheduling.CompleteDeparture dan Booking.CompleteForDeparture dalam transaction context yang sama; Booking menulis BookingStatusHistory. Seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED. Departure History difinalisasi melalui endpoint terpisah setelah Departure terminal. Abort memanggil Scheduling.AbortDeparture tetapi tidak otomatis membuat History atau mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation; penanganan peserta dan remedy komersial setelah perjalanan sudah dimulai merupakan SOP/internal NUN di luar workflow Core; tidak ada efek otomatis pada Booking, Payment, Refund, atau CapacityAllocation.

#### 3.2 Template dan record checklist eksekusi

ChecklistRecord hanya digunakan untuk ON_TRIP/POST_TRIP. Panduan perlengkapan peserta PRE_TRIP merupakan konten editorial CMS; V1 tidak memiliki pemilihan template checklist PRE_TRIP atau aggregate DeparturePreparation.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | Query scope/isActive | OperationalChecklist + ChecklistItem (hanya ON_TRIP/POST_TRIP untuk penggunaan V1) |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `Idempotency-Key`, `name`, scope ON_TRIP/POST_TRIP, `items[]` | Checklist template |
| PUT `/admin/operations/checklist-templates/{id}` | `operations.checklist.manage` | Field template yang dapat diubah | Template yang telah diperbarui |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | — | ChecklistRecord snapshots |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | `Idempotency-Key`, `status` COMPLETED/SKIPPED, `notes?` | ChecklistRecord yang telah diperbarui |

#### 3.3 Catatan operasional

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/notes` | `operations.execution.read` | Filter category | Operational notes |
| POST `/admin/operations/departures/{departureId}/notes` | `operations.execution.manage` | `category`, `content` | Catatan yang telah dibuat |

OperationalNote harus terikat pada TripExecution dan kategori allowlist. Catatan ini tidak boleh digunakan untuk menyimpan data kesehatan/PII berlebihan atau dokumen bukti.

### 4. Kru

#### 4.1 CrewProfile

| Metode & path | Permission | Permintaan | Respons / invariant |
|---|---|---|---|
| GET `/admin/crew` | `crew.read` | Query status/search/pagination | CrewProfile list; private phone masked/omitted |
| GET `/admin/crew/{crewProfileId}/private-contact` | `crew.pii.read` | `departureId`, `reason` | Private phone hanya jika CrewProfile terhubung ke roster aktif pada exact Departure ID dalam installation; AuditEvent wajib; permission installation-scoped; tidak ada akses kontak massal |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?` | CrewProfile ACTIVE; tidak membuat User |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | `Idempotency-Key`, mutable profile fields, `expectedVersion` | CrewProfile; private phone response separately permissioned |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason | INACTIVE/ARCHIVED hanya jika tidak ada DepartureCrewRosterEntry aktif yang masih mereferensikan profil; tidak ada cascade atau mutasi CrewAssignment |

#### 4.2 Roster kru Departure — roster kru

Admin Dashboard mencatat roster kru saat ini untuk setiap Departure. Konfirmasi, ketersediaan, koordinasi penggantian, dan komunikasi kru tetap dilakukan secara offline melalui WhatsApp/telepon. Roster ini bukan alur penerimaan penugasan kru atau perpindahan planned-to-actual.

| Metode & path | Permission | Permintaan | Respons / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/crew-roster` | `operations.crew.roster.read` | — | Roster Departure saat ini; hanya field CrewProfile yang boleh ditampilkan |
| POST `/admin/operations/departures/{departureId}/crew-roster` | `operations.crew.roster.manage` | `crewProfileId`, `roleLabel`, `notes?`, `Idempotency-Key` | Entri roster; CrewProfile wajib ACTIVE |
| PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `operations.crew.roster.manage` | `Idempotency-Key`, `crewProfileId?`, `roleLabel?`, `notes?`, `expectedVersion` | Entri roster aktif yang telah diperbarui |
| DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `operations.crew.roster.manage` | `Idempotency-Key` | Menghapus entri roster aktif; AuditEvent wajib dibuat |

Label peran merupakan teks bebas yang dapat diedit; NUN dapat mengubah istilahnya sendiri melalui Admin tanpa perlu menetapkan katalog baku. Tidak diperlukan katalog CrewRole tetap, status konfirmasi kru, validasi multi-peran, mesin overlap/buffer lintas Departure, atau handoff ke TripExecution. Domain/invariant berada pada [Model Domain](../domain/DomainModel.md); use case pada [Arsitektur Sistem](../architecture/SystemArchitecture.md); UI Admin pada [Spesifikasi Frontend](../frontend/FrontendSpecification.md) §13A; CSRF/security pada [Spesifikasi Keamanan](../security/SecuritySpecification.md); kriteria penerimaan roster kru/ pada [Pengujian dan Rilis](../testing/TestingAndRelease.md).

#### 4.3 Kru aktual selama eksekusi — di luar NUN V1

NUN V1 tidak menyediakan endpoint, permission, atau persistence workflow untuk mencatat partisipasi kru aktual selama TripExecution. Model `CrewAssignment` tetap deferred: tidak digunakan, dibuat, dibaca, diubah, atau diekspos oleh runtime/API NUN V1. Tidak ada actual/planned assignment lifecycle, konfirmasi, source link, handoff dari roster, atau transisi `ACTUALIZED`.

### 5. Riwayat Departure

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/history` | `operations.departure_history.read` | — | Immutable history revisions |
| GET `/admin/operations/departure-history/{historyId}` | `operations.departure_history.read` | — | Snapshot peserta terdaftar dan roster kru (nama tampilan + label peran; tanpa nomor telepon pribadi) |
| POST `/admin/operations/departures/{departureId}/history/finalize` | `operations.departure_history.finalize` + step-up | `expectedUpdatedAt` current revision (or null for first finalize), reason, Idempotency-Key | Creates revision 1 on first finalization; creates revision N+1 for an authorized correction; never updates/deletes an existing revision |

Finalisasi adalah use case Admin terpisah dan hanya dapat dilakukan setelah Departure terminal; untuk Departure CANCELLED oleh operator, event harus CLOSED dan seluruh resolution terminal. Complete/abort tidak membuat history otomatis. Snapshot riwayat mencakup produk/gunung terkait, jadwal, Departure, Meeting Point, itinerary, kru, referensi Booking, dan opaque reference peserta yang pernah terdaftar melalui allocation pada Departure tersebut, termasuk allocation RELEASED karena reschedule/operator cancellation. Snapshot ini tidak merepresentasikan kehadiran fisik atau verifikasi keberangkatan aktual. Jangan menyalin NIK lengkap, bukti pembayaran, Restricted Evidence, atau PII yang tidak diperlukan.

Riwayat tidak dapat diubah setelah finalisasi. Endpoint `POST /admin/operations/departures/{departureId}/history/finalize` yang sama membuat revision 1 saat pertama kali dipanggil dan revision N+1 untuk koreksi berikutnya; koreksi wajib memakai `expectedUpdatedAt` revision terkini, reason, Idempotency-Key, permission, step-up, dan AuditEvent. Revision sebelumnya serta seluruh participant snapshot tetap immutable. Tautan identitas peserta dapat di-null/anonymize di kemudian hari, sementara snapshot referensi peserta tetap dipertahankan untuk traceability historis.

### 6. Finance

Finance merupakan pencatatan keuangan operasional sederhana, bukan General Ledger/ERP penuh. Seluruh nominal V1 menggunakan Rupiah bulat (IDR) tanpa pecahan; request nominal memakai string digit integer dan currency ditetapkan server, bukan dikirim klien. Modul ini tidak menetapkan pengakuan pendapatan formal, akuntansi akrual/kas, pelaporan pajak, chart of accounts, atau periode tutup buku. Workspace Expense, ExpenseCategory, FinanceAdjustment, dan ReconciliationRecord adalah akses Owner; Admin hanya dapat membuka Finance Overview serta laporan/ekspor jika diberi permission terkait, tanpa akses ke source record atau mutasinya.

#### 6.1 Ringkasan dan pengeluaran

| Method & path | Permission | Status pada main | Request | Response dan aturan |
|---|---|---|---|---|
| POST `/admin/finance/expenses/{expenseId}/attachment-upload-intents` | `finance.expense.attachment.upload` | Target; route tidak ditemukan pada subset runtime main | File metadata | Server assigns EXPENSE_ATTACHMENT + RESTRICTED; short-lived upload target; no client purpose |
| PUT `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.upload` | Target; route tidak ditemukan pada subset runtime main | `uploadIntentId` | Intent wajib CLEAN, purpose EXPENSE_ATTACHMENT, terikat pada Expense ini, dan belum di-claim |
| GET `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.read` + fresh MFA step-up | Target; route tidak ditemukan pada subset runtime main | Purpose/reason | Exact Expense scope + AuditEvent; private binary no-store; no storage key, archive locator, or permanent URL |

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/overview` | `finance.read` | Date range/filter allowlist | Separate currency-grouped measures: Booking value, recognized inflow, outstanding obligation, successful refund outflow, verified exceptional refund cash-out (separate metric), successful PaymentException return outflow (separate metric), RECORDED expenses, FinanceAdjustment, PaymentException queue, reconciliation status |
| GET `/admin/finance/expense-categories` | `finance.expense_category.read` (Owner) | — | Expense categories |
| POST `/admin/finance/expense-categories` | `finance.expense_category.manage` (Owner) | `Idempotency-Key`, `code`, `name` | Category |
| PUT `/admin/finance/expense-categories/{id}` | `finance.expense_category.manage` (Owner) | `Idempotency-Key`, `name`, `isActive`, `expectedUpdatedAt` | Kategori yang telah diperbarui; stale `expectedUpdatedAt` menghasilkan conflict |
| GET `/admin/finance/expenses` | `finance.expense.read` (Owner) | Date/category/status filters | Expense list; nominal ber-currency IDR |
| POST `/admin/finance/expenses` | `finance.expense.create` (Owner) | `expenseCategoryId`, `amount` (string digit integer positif, 1–12 digit Rupiah), `occurredAt`, `description?`, `Idempotency-Key` | RECORDED Expense; server menetapkan `currency=IDR` |
| POST `/admin/finance/expenses/{id}/void` | `finance.expense.void` (Owner) + fresh step-up 300s | `reason`, `Idempotency-Key` | VOIDED expense + immutable void metadata + AuditEvent |

ExpenseCategory memiliki `code` unik yang dinormalisasi uppercase dan tidak dapat diubah setelah dibuat. `name` dan `isActive` dapat diperbarui dengan optimistic concurrency (`expectedUpdatedAt`) dan Idempotency-Key; setiap mutasi diaudit. Kategori tidak dihapus secara fisik; kategori yang sudah digunakan Expense hanya dapat dinonaktifkan. GET kategori mengembalikan status aktif/nonaktif untuk workspace pengelolaan, sedangkan pilihan kategori saat membuat Expense hanya menggunakan kategori aktif. Nominal Expense harus positif berupa digit integer Rupiah (maksimum 12 digit); currency tidak dikirim klien dan server menetapkan IDR. Kategori harus aktif. VOIDED memerlukan reason dan AuditEvent; tidak ada hard delete. Lifecycle Expense, void transaction, dan lock order dimiliki [Model Domain](../domain/DomainModel.md) Aturan Transaksi pada [Model Domain](../domain/DomainModel.md) §14.2; purpose/claim/binary attachment MediaAsset dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md)/[Spesifikasi Keamanan](../security/SecuritySpecification.md). Bagian ini hanya mendefinisikan route dan DTO Expense.

#### 6.2 Penyesuaian dan rekonsiliasi

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/adjustments` | `finance.adjustment.read` (Owner) | Filters/pagination | Adjustment list; nominal IDR |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` (Owner) + fresh step-up 300s | `referenceType`, `referenceId`, signed non-zero `amount` (string digit Rupiah dengan tanda minus opsional, maksimum 12 digit), `reason` (8–500 karakter), optional `reversalOfAdjustmentId`, `Idempotency-Key`; reference type harus allowlisted dan source ada pada tabel terkait di database instalasi yang sama | Append-only reporting-only FinanceAdjustment; server menetapkan IDR; actor-bound idempotency dan AuditEvent; reversal menurunkan nominal negatif tepat dengan source/reference/currency yang sama; tidak mengubah source |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` (Owner) | Source type/ID, statement provider/account/date filters, pagination | Reconciliation list + discrepancy status; nominal IDR |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` (Owner) + fresh MFA step-up 300s | `sourceType`, `sourceId`, `statementProvider`, `settlementAccountReference`, `statementLineReference`, `reconciledAmount` (string digit integer positif, maksimum 12 digit Rupiah), `reconciledAt`, `referenceNote` (8–500 karakter), `Idempotency-Key`; tepat satu typed source ID | Immutable Owner-created ReconciliationRecord; server menetapkan IDR; duplicate key/payload returns first result |
| POST `/admin/finance/reconciliations/{reconciliationId}/reverse` | `finance.reconciliation.reverse` (Owner) + fresh MFA step-up 300s | `reason` (8–500 karakter), `evidenceReference` (2–500 karakter), `Idempotency-Key` | Append one full `ReconciliationReversal`; no partial reversal; original row/statement identity remains immutable and reserved |

ReconciliationRecord, FinanceAdjustment, source eligibility, statement-line identity, cumulative ceiling, full reversal, idempotency, dan definisi metrik dimiliki [Model Domain](../domain/DomainModel.md) [Transaction Rules](../domain/DomainModel.md) §§13–14. bagian dokumen ini hanya menetapkan route/DTO. Import `SYSTEM_IMPORT` adalah workload-only dan kontraknya dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md) [Finance Importer](../runtime/RuntimeOperations.md); API tidak membuat atau mengubah fakta finansial sumber.

#### 6.3 Laporan dan ekspor

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/reports/{reportKey}` | `finance.report.read` | `from`, `to` (ISO 8601 with offset; maximum 366 days) | Report projection with `dataAsOf`, `dateFilters`, `metricDateBase`, `currencyPolicy`, and `rows`; `reportKey` must be one of `booking-value`, `recognized-inflow`, `outstanding-obligation`, `refund-outflow`, `exceptional-refund-cash-out`, `payment-exception-return-cash-out`, `recorded-expenses`, `finance-adjustments`, `payment-exception-queue`, `reconciliation-status` |
| POST `/admin/finance/reports/{reportKey}/exports` | `finance.report.export` + fresh MFA step-up 300s | Allowlisted `from`, `to`, `format=CSV`, `reason` (8–500 karakter), `Idempotency-Key` | `FinanceReportExportJob` (QUEUED); expiry 24 jam dihitung setelah SUCCEEDED |
| GET `/admin/finance/reports/exports/{exportId}` | `finance.report.export` | Export ID; requester wajib actor yang sama | Job status, reportKey, format, dataAsOf, rowCount, expiresAt, dan safe failure code; tidak mengembalikan storage key/checksum internal; tidak memerlukan step-up atau reason |
| GET `/admin/finance/reports/exports/{exportId}/download` | `finance.report.download` + fresh MFA step-up 300s | Export ID + `reason` (8–500 chars); requester wajib actor yang sama | Authenticated private CSV stream; no storage URL atau public/signed URL |

V1 hanya menghasilkan CSV UTF-8 (BOM untuk kompatibilitas spreadsheet), maksimum 5.000 baris agregat, tanpa PII/identitas peserta. Text cell yang berpotensi menjadi formula spreadsheet dinetralkan; kolom nominal ditulis sebagai integer numeric Rupiah yang tervalidasi. Pembuatan export wajib actor-bound Idempotency-Key, alasan, dan MFA step-up; pembacaan status hanya memerlukan permission `finance.report.export` serta requester scope (tanpa step-up/reason); download memerlukan permission `finance.report.download`, MFA step-up 300 detik, reason 8–500 karakter, dan requester scope. Permission diperiksa ulang pada setiap operasi. Download mengalirkan file melalui authenticated endpoint, bukan URL artefak. Definisi metrik, basis tanggal, currency grouping, snapshot konsisten, serta FinanceReportExportJob transaction contract dimiliki [Model Domain](../domain/DomainModel.md) [Transaction Rules](../domain/DomainModel.md) §14. Lifecycle worker, lease/fencing, private storage, cleanup, dan download authorization runtime dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md). [Pengujian dan Rilis](../testing/TestingAndRelease.md) memiliki skenario penerimaan/kriteria penerimaan; T hanya mencatat hasil eksekusi aktual. Bagian ini hanya menetapkan route, request, response, dan permission API.

### 7. Outbox dan Notifikasi

#### 7.1 Batas worker

Envelope event Outbox, pengiriman at-least-once, aturan retry/dead-letter, idempotency, dan dependency antarmodul dimiliki [Arsitektur Sistem](../architecture/SystemArchitecture.md) §§6–8. Lease, worker claim, provider I/O, pemantauan sistem, alert, dan recovery runbook dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md). bagian API ini hanya mendefinisikan endpoint pemantauan/replay Admin dan template Notification; replay tidak boleh melewati domain guard atau consumer idempotency.

#### 7.2 Endpoint pemantauan Admin dan template

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/integrations/outbox` | `outbox.read` | Status/event/date filters | Sanitized queue metadata |
| GET `/admin/integrations/outbox/{messageId}` | `outbox.read` | — | Event metadata and sanitized error; payload redacted |
| POST `/admin/integrations/outbox/{messageId}/replay` | `outbox.replay` + fresh MFA step-up | `Idempotency-Key`, `reason` | Message moved DEAD_LETTER → RETRY_WAIT; replay tidak mengubah event/payload/deduplication key |
| GET `/admin/notifications/deliveries` | `notification.delivery.read` | Recipient hash/channel/status/date filters | Delivery metadata |
| GET `/admin/notifications/templates` | `notification.template.read` | Channel/status filters | Template list |
| POST `/admin/notifications/templates` | `notification.template.manage` | `Idempotency-Key`, `code`, `channel`, `subjectTemplate?`, `bodyTemplate` | Template baru; validasi channel/content dan uniqueness `(code, channel)` |
| PUT `/admin/notifications/templates/{id}` | `notification.template.manage` | `Idempotency-Key`, `expectedUpdatedAt`, konten template/status aktif | Template diperbarui; stale `expectedUpdatedAt` menghasilkan conflict |
| GET `/admin/whatsapp/settings` | Owner + session aktif | — | Status otomatisasi (default OFF) dan kesiapan konfigurasi; tanpa credential |
| POST `/admin/whatsapp/settings/connection-test` | Owner + fresh MFA step-up + CSRF | — | Memeriksa koneksi akun dan nomor pengirim; mengembalikan nomor bisnis termasking serta nama terverifikasi tanpa phone number ID atau credential; hasil diaudit |
| PUT `/admin/whatsapp/settings/automation` | Owner + fresh MFA step-up + CSRF | `enabled` | Mengaktifkan/menonaktifkan WhatsApp Automation; tidak memutus atau menghapus koneksi bisnis; perubahan diaudit |
| Test send | Belum tersedia pada workspace V1 saat ini | — | Jangan mengirim pesan uji bebas; perlu template uji yang disetujui dan konfirmasi nomor penerima sebelum diaktifkan |
| GET `/admin/participants` | `participant.read` | Filter Booking/Departure/status/reference, pagination | Data operasional peserta tanpa NIK, alamat lengkap, kontak darurat, atau PII yang tidak diperlukan |
| GET `/admin/participants/{participantId}` | `participant.read` dan `participant.pii.read` bila meminta field kontak | Participant ID + Booking/Departure scope | Detail operasional; field nama/kontak hanya bila permission PII terpisah tersedia; NIK/full identity tetap memerlukan `participant.identity.read_full` + step-up |
| GET `/admin/operations/departures/{departureId}/permits` | `participant.permit.read` | Departure ID | Peserta aktif yang sudah dibayar dan masih memiliki assignment serta alokasi aktif pada Departure; kode izin yang tercatat atau null |
| PUT `/admin/operations/departures/{departureId}/permits/{participantReference}` | `participant.permit.manage` | `Idempotency-Key`, `hikingBookingCode`, `expectedUpdatedAt`; CSRF | Mencatat/mengganti kode pada peserta aktif dalam scope Departure; stale version ditolak; perubahan diaudit tanpa menyalin nilai kode ke AuditEvent |

Permit workspace hanya mengelola `hikingBookingCode` resmi yang disediakan Admin. Kode kosong diberi label belum dicatat; respons dan UI tidak menyatakan izin terpenuhi/tidak terpenuhi, tidak menentukan dokumen yang berlaku, dan tidak memblokir Departure. Pembacaan dan perubahan memerlukan permission permit khusus; `participant.read`, `participant.pii.read`, dan `booking.read` tidak memberi akses kode ini.

Replay tidak mengubah payload, identitas event, referensi aggregate, atau deduplication key. Replay diaudit dan hanya diizinkan untuk DEAD_LETTER. Jangan menampilkan payload PII mentah, credential, evidence, atau secret provider pada tampilan antrean Admin.

Kosakata channel pada schema/API adalah EMAIL, WHATSAPP, SMS, IN_APP; allowlist tidak berarti semua channel otomatis aktif. WhatsApp V1 menggunakan adapter Meta Cloud API langsung dari backend NUN, tanpa BSP sebagai dependency. WhatsApp Automation tetap OFF secara default. Kredensial Meta diprovisikan pengembang melalui secret store/environment; Owner tidak diminta mencari atau menempel token di CMS. Untuk satu instalasi NUN milik bisnis sendiri, V1 menggunakan System User access token yang disiapkan pengembang; Embedded Signup tidak digunakan karena alur tersebut ditujukan untuk Tech Provider/Solution Partner yang meng-onboard bisnis pelanggan dan memerlukan App Review/Advanced Access. Workspace Owner menampilkan status konfigurasi, menyediakan uji koneksi untuk memeriksa nomor pengirim/nama bisnis terverifikasi, dan mengontrol ON/OFF tanpa memutus koneksi. Test send belum diaktifkan sampai template uji yang disetujui dan konfirmasi nomor penerima tersedia. Provider outage tidak memengaruhi transaksi sumber.

### 8. Audit, Restricted Evidence, Legal Hold, dan retensi

#### 8.1 AuditEvent

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/audit-events` | `audit.read` | Filter actor/action/entity/outcome/date/requestId; pagination | Sanitized immutable events |

AuditEvent bersifat append-only; tidak ada endpoint create/update/delete untuk Admin. AuditRecordPort, perilaku fail-closed, dan telemetry akses keamanan dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). Route di sini hanya menyediakan pembacaan metadata yang tersanitasi dan tidak mengembalikan payload/PII/secret.

#### 8.2 Restricted Evidence (opsional per instalasi; tidak diaktifkan untuk NUN V1)

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/restricted-evidence/search` | `evidence.restricted.search`; `participant.pii.read` additionally for name/phone filters | Booking/participant/Departure scope + evidence type; optional participant name/phone only within authorized scope | Hanya metadata minimum dalam scope; tidak mengembalikan storage key/binary dan tidak menyediakan pencarian NIK |
| GET `/admin/restricted-evidence/{id}` | `evidence.restricted.metadata.read` | — | One evidence metadata record; PII masked by default |
| POST `/admin/restricted-evidence/{id}/access` | `evidence.restricted.file.read` + fresh MFA step-up | `Idempotency-Key`, purpose/reason, subject scope | Akses file berumur pendek; otorisasi diperiksa ulang dan diaudit; tidak ada URL permanen |
| POST `/admin/restricted-evidence/{id}/disclosures` | `evidence.disclose` + fresh MFA step-up | `Idempotency-Key`, recipient, authority/legal basis reference, scope, purpose | Disclosure audit result |

RestrictedEvidence adalah domain terpisah dari MediaAsset. Purpose, klasifikasi, batas penyimpanan, step-up, disclosure, dan audit akses dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). Capability ini opsional per instalasi dan tidak diaktifkan untuk NUN V1; checkout tidak membuat RestrictedEvidenceRecord dan tidak mengumpulkan foto KTP.

#### 8.3 Pemenuhan hak privasi peserta

Permintaan akses/salinan dan penghapusan diterima NUN melalui email/WhatsApp resmi dan diverifikasi secara manual oleh Admin sebelum tindakan. V1 tidak menyediakan customer account, privacy portal, public endpoint, atau upload dokumen verifikasi. `requestReference` adalah referensi opaque ke korespondensi NUN; jangan menyalin isi pesan atau bukti identitas ke AuditEvent.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| POST `/admin/privacy/access-exports` | `participant.privacy.access.fulfill`; tambahkan `participant.identity.read_full` + fresh MFA step-up bila export memuat NIK/full identity | `bookingId`, `participantIds[]` terbatas pada Booking, `requestReference`, `verificationMethod` (EMAIL/WHATSAPP), `reason`, `includeFullIdentity` | Stream export allowlisted melalui authenticated TLS response; private/no-store, tanpa URL publik atau persistent export artifact; AuditEvent menyimpan actor, scope, verification method, reason, outcome, bukan payload PII |
| POST `/admin/privacy/erasure-reviews` | `participant.privacy.erasure.review` + fresh MFA step-up | `bookingId`, `participantIds[]` terbatas pada Booking, `requestReference`, `reason` | Disposition per subject/category: RETAIN, ELIGIBLE, DEFERRED, REJECTED; AuditEvent wajib; tidak melakukan DELETE/ANONYMIZE langsung dan tidak membuat/mengubah RetentionAssignment dari request |

Access export hanya mencakup subject yang telah diverifikasi dan field allowlist yang relevan; tidak ada global search/bulk export. NIK hanya disertakan bila diminta dan actor memiliki permission full-identity terpisah dengan step-up terbaru. Erasure review tidak melakukan DELETE/ANONYMIZE langsung dan tidak membuat/mengubah RetentionAssignment dari request. Data category, minimum retention, dan legal basis mengikuti [Aturan Bisnis](../business/BusinessRules.md) §12.2.4.1; permission/privacy boundary mengikuti [Spesifikasi Keamanan](../security/SecuritySpecification.md); lifecycle assignment dan destructive worker mengikuti [Operasional Runtime](../runtime/RuntimeOperations.md). API ini tidak membuka portal pelanggan atau endpoint publik.

#### 8.4 Legal Hold dan kebijakan retensi — target API contract

Route di bawah mendefinisikan target API setelah [Skema Basis Data](../database/DatabaseSchema.md) typed-retention/duration migration tersedia. Route ini bukan bukti implementasi aktif. Pada NUN V1, cleanup yang berjalan dibatasi pada MediaAsset sesuai [Operasional Runtime](../runtime/RuntimeOperations.md); generic Booking/Participant retention, Finance evidence archive, dan propagation worker tidak diaktifkan.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/legal-holds` | `legal_hold.read` | Status/subject filters | Case list |
| POST `/admin/legal-holds` | `legal_hold.manage` + step-up | `Idempotency-Key`, `caseReference`, `reason`, `authorityReference?`, `subjects[]` (setiap item wajib `retentionSubjectId` yang valid; tidak menerima polymorphic `subjectType`/`subjectId`) | OPEN LegalHoldCase |
| POST `/admin/legal-holds/{id}/close` | `legal_hold.manage` + step-up | `Idempotency-Key`, `reason` | CLOSED case |
| GET `/admin/data-retention-policies` | `retention_policy.read` | Category/status | Policy versions |
| POST `/admin/data-retention-policies` | `retention_policy.manage` + step-up | `Idempotency-Key`, `dataCategory`, `retentionBasis`, `retentionDurationValue`, `retentionDurationUnit` (DAY/MONTH/YEAR), `retentionAction`, `effectiveFrom` | DRAFT policy |
| POST `/admin/data-retention-policies/{id}/approve` | `retention_policy.manage` + step-up | `Idempotency-Key`, approval reason | Policy ACTIVE beserta approver |
| POST `/admin/data-retention-policies/{id}/retire` | `retention_policy.manage` + step-up | `Idempotency-Key`, reason/effective date | RETIRED policy |

Policy dan Legal Hold hanya dapat diubah oleh Admin dengan permission serta step-up yang sesuai. Tidak ada endpoint untuk mengirim due date/assignment action dari client, menjalankan worker, memaksa completion, atau menghapus data secara langsung. Legal Hold yang aktif/ambigu menghentikan tindakan destruktif; detail lock order, claim/lease, worker, Outbox, retry, dan propagation dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md). Field target, typed FK, duration unit, dan migration dependency dimiliki [Skema Basis Data](../database/DatabaseSchema.md). Kebijakan durasi/legal basis dimiliki [Aturan Bisnis](../business/BusinessRules.md)/[Spesifikasi Keamanan](../security/SecuritySpecification.md); tidak ada default universal retention duration dan engineering tidak boleh mengarang legal basis/durasi. Generic Booking/Participant retention serta Finance archive tetap future target, bukan release gate NUN V1.

### 9. System Backup dan Pemulihan melalui CMS

Seluruh endpoint berikut Owner-only. Permission dan role mapping ditetapkan pada [Spesifikasi Keamanan](../security/SecuritySpecification.md). Semua response memakai `Cache-Control: no-store`; file backup adalah private system artifact, bukan MediaAsset, bukan public URL, dan tidak boleh masuk CMS Media Library.

| Metode & path | Permission | Permintaan | Respons | Invariant |
|---|---|---|---|---|
| GET `/admin/system-backups` | `system.backup.read` | Pagination/status/date filter allowlist | Riwayat metadata backup yang disanitasi | Tidak menampilkan raw manifest, path, key, credential, atau secret |
| POST `/admin/system-backups` | `system.backup.create` + fresh MFA step-up | `reason`, `Idempotency-Key` | Backup job `QUEUED`/`RUNNING` + ID | Backend mengaktifkan maintenance fence, membuat PostgreSQL + Media Storage recovery set terenkripsi, verifikasi, lalu menyediakan satu file portabel |
| GET `/admin/system-backups/{backupId}` | `system.backup.read` | Backup ID | Status, waktu, ukuran, scope, verification status, safe failure code | Resource terikat instalasi; tidak ada detail internal |
| POST `/admin/system-backups/{backupId}/download` | `system.backup.download` + fresh MFA step-up | `reason` | Private binary stream (`application/octet-stream`) | Owner/request scope, SUCCEEDED + verified + unexpired; CSRF + `no-store`; tidak membuat permanent/public URL; reason tidak dimasukkan ke URL/log query |
| POST `/admin/system-backups/{backupId}/recover` | `system.backup.create` + fresh MFA step-up | `reason` | Recover interrupted backup maintenance | Only matching BACKUP quarantine marker; verify any produced bundle and audit before workers/traffic resume |
| POST `/admin/system-backup-restores/uploads` | `system.backup.restore` + fresh MFA step-up | Multipart satu file recovery set + `reason` + `Idempotency-Key` | Restore preflight record `VERIFYING`/`VERIFIED`/`REJECTED` + restore ID | Stream to private persistent root; bounded size; archive/path/link/entry allowlist; no MediaAsset; no active data mutation |
| GET `/admin/system-backup-restores` | `system.backup.read` | Pagination | Riwayat restore metadata yang disanitasi | Tidak menampilkan raw manifest/secret/path |
| GET `/admin/system-backup-restores/{restoreId}` | `system.backup.read` | Restore ID | Safe manifest summary, compatibility/preflight, progress, quarantine and sign-off status | No raw manifest/secret/path; Owner-only |
| POST `/admin/system-backup-restores/{restoreId}/confirm` | `system.backup.restore` + fresh MFA step-up | `reason`, `confirmationText` exact backup ID phrase, `Idempotency-Key` | Restore accepted with durable job ID + recovery-only HttpOnly cookie | Explicit Owner confirmation; exclusive lock; safety backup; staging restore; controlled swap/rollback; quarantine; no direct restore into active DB |
| GET `/admin/system-backup-restores/{restoreId}/recovery-status` | Recovery-only HttpOnly capability cookie | Restore ID | Sanitized progress/phase for the single active restore | `no-store`; capability cannot access business data or another restore |
| POST `/admin/system-backup-restores/{restoreId}/sign-off` | Recovery-only one-time capability bound to initiating Owner + restore ID | Eight checklist attestations | `AWAITING_OWNER_SIGNOFF` → `RELEASED` or remains `QUARANTINED` | Same-origin only; backend rechecks active OWNER + verified MFA on restored DB; capability is short-lived and single-purpose |
| POST `/admin/system-backup-restores/{restoreId}/recovery-rollback` | Recovery-only capability bound to initiating Owner + restore ID | `reason`, exact `ROLLBACK <backupId>` phrase | `ROLLED_BACK` or remains `QUARANTINED` | Same-origin only; rollback restores pre-restore DB + media; no release when rollback is uncertain |

Restore job yang terhenti sebelum maintenance marker dan sebelum journal/swap dimulai ditandai `FAILED` dengan safe code `SYSTEM_BACKUP_RESTORE_INTERRUPTED_BEFORE_SWAP`; Owner boleh mengulang confirm setelah preflight ulang, fresh MFA, reason, exact phrase, dan Idempotency-Key baru. State `QUARANTINED` atau journal fase non-terminal tidak dapat di-retry melalui confirm. Upload/verification alone never restores data. Both upload and confirm endpoints are idempotent for the same actor/key/payload and cannot create a second active restore. Conflicting payloads return deterministic conflict. If deployment preflight fails, no restore job may transition to execution. Restore failure/rollback uncertainty leaves the installation quarantined. Post-restore Owner/RBAC/MFA/session, AuditEvent/Outbox, media, Legal Hold/retention, and provider side effects must be reviewed under [Operasional Runtime](../runtime/RuntimeOperations.md). This API is not available to ADMIN even if other CMS permissions are granted.

### 10. Kesalahan domain

Katalog permission, cakupan resource, step-up, dan pemetaan role dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md). Tabel route pada dokumen ini hanya memetakan capability ke endpoint; tabel ini tidak membuat katalog permission kedua. Restricted Evidence bersifat opsional dan tidak aktif pada NUN V1. Permission Legal Hold/retention target baru dapat digunakan setelah schema/runtime gate [Skema Basis Data](../database/DatabaseSchema.md)/[Operasional Runtime](../runtime/RuntimeOperations.md) terpenuhi; generic Booking/Participant retention bukan scope V1.

### 10. Kesalahan domain

| Kode kesalahan | HTTP | Kondisi |
|---|---:|---|
| `PARTICIPANT_NOT_ON_DEPARTURE` | 404 | Participant bukan anggota Departure |
| `EXECUTION_ALREADY_TERMINAL` | 409 | TripExecution sudah COMPLETED/ABORTED |
| `CHECKLIST_REQUIRED_INCOMPLETE` | 409 | Required checklist belum selesai |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile tidak ACTIVE saat ditambahkan atau diganti pada roster Departure |
| `CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES` | 409 | CrewProfile tidak dapat dinonaktifkan selama masih direferensikan roster aktif; Admin harus menghapus entri roster terkait terlebih dahulu |
| `CREW_ROSTER_ENTRY_ALREADY_EXISTS` | 409 | Entri roster Departure/CrewProfile/role label yang sama sudah ada |
| `CREW_ROSTER_ENTRY_NOT_FOUND` | 404 | Roster entry tidak berada dalam scope Departure yang diizinkan |
| `IDEMPOTENCY_CONFLICT` | 409 | Idempotency-Key yang sama digunakan dengan payload request berbeda |
| `IDEMPOTENCY_RESULT_UNAVAILABLE` | 409 | Record idempotency lama tidak memiliki response snapshot yang diperlukan; operasi tidak dijalankan ulang |
| `HISTORY_REVISION_IMMUTABLE` | 409 | Percobaan mengubah/menghapus revision historis; koreksi harus membuat revision baru melalui endpoint finalize |
| `FINANCE_SOURCE_CEILING_EXCEEDED` | 409 | Cumulative reconciliation melampaui nominal canonical source: PaymentTransaction, RefundPayout sukses, VERIFIED RefundPayoutException, atau PaymentExceptionResolution RETURN_FUNDS yang finalized |
| `OUTBOX_NOT_REPLAYABLE` | 409 | Outbox status bukan DEAD_LETTER |
| `SYSTEM_BACKUP_NOT_VERIFIED` | 409 | Recovery set belum lolos seluruh pemeriksaan integritas/kompatibilitas |
| `SYSTEM_BACKUP_INSTALLATION_MISMATCH` | 422 | Backup dibuat untuk installation ID berbeda |
| `SYSTEM_BACKUP_RESTORE_UNAVAILABLE` | 409 | Deployment tidak memenuhi restore capability preflight |
| `SYSTEM_BACKUP_RESTORE_IN_PROGRESS` | 409 | Restore lain atau maintenance fence sedang aktif |
| `SYSTEM_BACKUP_CONFIRMATION_INVALID` | 422 | Konfirmasi backup ID tidak cocok |
| `SYSTEM_BACKUP_QUARANTINED` | 423 | Instalasi tetap dalam quarantine setelah restore/rollback tidak dapat dibuktikan aman |
| `LEGAL_HOLD_ACTIVE` | 409 | Record masih berada dalam Legal Hold aktif |
| `RETENTION_POLICY_NOT_APPROVED` | 409 | Policy belum berstatus ACTIVE/disetujui |

### 11. Penerimaan dan bukti rilis

Skenario penerimaan, ketergantungan, risiko tersisa, dan gerbang produksi Operations/Finance/Outbox ditetapkan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md). MediaAsset upload/claim/read, Finance archive generation, Legal Hold, worker/Outbox lifecycle, dan destructive boundary dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md); SQL event/schema berada pada [Skema Basis Data](../database/DatabaseSchema.md). Status runtime per route, source dan evidence pengujian, exact SHA, dan verifikasi environment hanya dicatat pada tracker `ImplementationProgress.md`.

## Kontrak Mutasi Sumber dan Revision TravelProduct

Seluruh endpoint mutasi Catalog/Pricing/Itinerary/Media yang mengubah data yang diproyeksikan ke halaman TravelProduct harus menggunakan satu transaksi database yang mencakup: penguncian sumber dan seluruh TravelProduct terdampak, validasi ownership/eligibility, mutasi sumber, pembangunan snapshot DRAFT lengkap untuk setiap produk terdampak, penggantian pointer current draft, pencatatan AuditEvent, dan penyimpanan response idempotency bila endpoint mendukung idempotency. Tidak boleh ada endpoint yang mengubah data sumber publik tanpa membuat revision draft terkait.

Untuk sumber master bersama MeetingPoint/AddOn, service harus mengidentifikasi seluruh TravelProduct yang benar-benar memakai master tersebut, mengunci produk berdasarkan ID stabil, dan membuat revision baru untuk semuanya secara atomik. Jika salah satu produk gagal, seluruh mutasi rollback. Request mutasi wajib membawa kendali concurrency yang disyaratkan endpoint; idempotency tidak menggantikan expected version. Response mutasi menyertakan `revisionUpdates[]` berisi `{ productId, revisionId, revisionNumber }` untuk seluruh produk terdampak agar Admin dapat mengetahui Preview/Review yang harus diulang. Mutasi yang tidak menghasilkan revision baru (misalnya create master yang belum direlasikan atau deactivation yang sudah nonaktif) mengembalikan daftar kosong. Idempotency replay mengembalikan response tersimpan beserta `revisionUpdates` dari eksekusi pertama, tanpa menjalankan coordinator kembali.

Preview membaca hanya current draft revision tersimpan yang diminta dan mengembalikan proyeksi halaman penuh dengan komponen publik yang sama, tanpa mengubah state. Review mencatat bukti append-only untuk revision ID tersebut. Publish mengunci produk, memeriksa expected revision masih current, memeriksa Review untuk revision yang sama, membangun/validasi snapshot lengkap dan asosiasi media yang dipin, lalu mengganti published pointer secara atomik. Unpublish mempertahankan published revision dan histori; tidak mengubah snapshot revision.


## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## Kontrak API Owner — permission akun, audit, laporan, Trip lifecycle (2026-12-22)

- Identity Admin workspace menyediakan daftar akun ADMIN dan operasi grant/revoke permission per akun. Hanya Owner yang boleh mengubah grant; setiap mutasi memerlukan session/CSRF, concurrency/idempotency contract sesuai command, serta AuditEvent atomik.
- Semua route membaca effective permission per User. Permission role-wide ADMIN yang memberi hak identik tidak boleh menjadi satu-satunya sumber otorisasi.
- Audit read API hanya mengembalikan event sesuai audit.read; filter waktu/aktor/action/target/paginasi harus stabil. Tidak ada UPDATE/DELETE endpoint untuk AuditEvent.
- Finance report API hanya menyediakan read dan export bagi permission laporan khusus. Response no-store untuk data sensitif. Tidak ada create/update/delete report endpoint; export tidak memutasi sumber.
- Trip Availability API membaca status ON/OFF dan histori ringkas, serta menyediakan command OFF (reason wajib) dan ON. Mutasi memerlukan permission granular, concurrency guard, dan audit atomik.
- Public Catalog/detail/search/sitemap/checkout API harus menerapkan filter availability ON pada server. Akses langsung ke Trip OFF tidak boleh mengungkap detail; gunakan not-found/unavailable contract konsisten.
- Draft save, preview/review, dan publish mengikat revisionId/expected version yang tepat. Publish revision baru ketika Trip OFF tidak mengubah availability. ON hanya mengubah availability dan tidak memublikasikan Draft.

### Audit Log read API

| Metode & path | Otorisasi | Permintaan | Respons/perilaku |
|---|---|---|---|
| GET /api/v1/admin/audit-events | Sesi penuh + audit.read | Filter from/to, actorUserId, action, entityType, entityId, outcome, limit, offset | Daftar immutable dengan actor display-name snapshot, timestamp, tindakan, target, hasil, alasan, metadata aman, dan paginasi; private no-store |
| GET /api/v1/admin/audit-events/{id} | Sesi penuh + audit.read | UUID event ID | Detail event termasuk before/after data yang telah disanitasi; private no-store |

Audit Log hanya read. Tidak ada endpoint create/update/delete untuk AuditEvent. Semua write terjadi dari transaction boundary use case yang diaudit.

### Partial update TravelProduct Draft

PUT /api/v1/admin/catalog/travel-products/{productId}/draft menerima contentSnapshot sebagai patch. Field content dan seo di-merge satu tingkat terhadap current draft revision (atau published revision jika belum ada draft); field yang tidak dikirim dipertahankan. Array yang dikirim menggantikan array tersebut secara utuh. Patch tetap divalidasi terhadap schema/template version. Update selalu membuat revision baru dan menginvalidasi Review untuk revision sebelumnya; tidak pernah mengubah published revision secara langsung.



## Keputusan Owner — Kelayakan payment plan dan forfeiture capacity (2026-12-24)
- POST /public/bookings tetap menerima paymentPlan FULL atau DEPOSIT_AND_BALANCE; server wajib menolak DEPOSIT_AND_BALANCE jika waktu database telah mencapai atau melewati Departure.starts_at - 3 hari. Nominal DP tetap tepat 50% dan dihitung server-side.
- Public checkout/departure projection harus menyediakan indikator kelayakan DP yang dihitung server-side agar frontend menampilkan DP 50% hanya sebelum cutoff; setelah cutoff hanya FULL 100% yang dapat dipilih. Validasi saat create Booking tetap otoritatif untuk menutup race antara pembacaan katalog dan submit.
- H-3 forfeiture mengembalikan kapasitas melalui Scheduling command/ledger idempoten dalam transaksi yang sama dengan status FORFEITED, tanpa mengubah booking_closes_at atau status/availability Departure. Detail DTO/route ledger mengikuti implementasi Scheduling; tidak ada endpoint publik untuk pelepasan kapasitas.

### Reschedule multi-Departure dan participant-scoped BALANCE

- Admin reschedule request memakai participantReferences[] dari satu Booking. requestReceivedAt merekam waktu pesan WhatsApp diterima; recordedAt server time disimpan terpisah. Backend menghitung NORMAL hanya bila requestReceivedAt berada pada H-14..H-7, ADMIN_EXCEPTION pada H-6..H-0 dengan approval Admin sah, atau REJECTED bila di luar rentang/Departure asal telah dimulai. Seluruh batas menggunakan tanggal kalender Asia/Jakarta dan dihitung per peserta.
- Approval khusus dicatat Admin berpermission booking.reschedule.manage. Approval tidak otomatis mewajibkan pelunasan: request AWAITING_PAYMENT hanya bila target H-3 atau lebih dekat dan remainingAmount belum lunas/terverifikasi. Target lebih dari H-3 dapat READY dengan saldo tersisa dan deadline H-3 target.
- GET eligibility bersifat preview. POST create dan POST execute selalu menghitung ulang window, status peserta, rescheduleUsed, target compatibility, booking window, availability, capacity, outstanding, attempt/provider state, dan permission; tidak mempercayai nilai eligibility dari browser.
- Booker tetap satu-satunya akses pembayaran publik melalui PublicBookingAccessGrant. BALANCE dapat ditujukan ke participantReference tertentu; jumlah dihitung dari snapshot dan alokasi backend. Tidak ada login/portal peserta atau endpoint pembayaran publik berbasis participantReference tanpa grant Booker.
- POST execute mengunci seluruh Departure sumber/tujuan UUID menaik, Booking, peserta/assignment, PaymentObligation, dan cohort allocations/memberships. Capacity reserve/join target dan release source, assignment history, reschedule request, audit/outbox, dan idempotency commit atomik.


## Kebijakan nominal API NUN V1 (keputusan Owner 2026-12-27)

- Semua request nominal uang menerima string integer Rupiah positif/negatif sesuai semantik endpoint; titik/koma desimal ditolak. Tidak ada float JSON untuk nominal uang.
- NUN V1 hanya menerima/menyimpan currency IDR. Field currency yang masih diwajibkan kontrak internal harus selalu bernilai IDR; field tersebut bukan pemilih mata uang dan tidak boleh ditampilkan sebagai input Owner/Admin. Kontrak DTO yang tidak memerlukan pilihan currency harus menetapkan IDR di server.
- Response nominal uang dikirim sebagai integer string Rupiah dan frontend menampilkan format `Rp` tanpa digit pecahan. Verifikasi Midtrans tetap membandingkan amount dan currency secara exact terhadap fakta lokal.
- Pembulatan half-up ke Rupiah terdekat diterapkan server untuk DP 50%, refund eligible amount, dan perhitungan persentase lain yang telah disetujui. Balance selalu dihitung dari total dikurangi DP rounded agar tidak ada selisih.
- API menolak nominal pecahan meskipun pemanggil melewati validasi browser. Data historis pecahan tidak dikonversi otomatis.| Product preview media | GET `/admin/catalog/travel-products/{productId}/preview-media/{mediaAssetId}?revisionId=...` | `catalog.product.read` + `catalog.product.media.read` | — | Private/no-store stream untuk safe display variant asset CATALOG_CONTENT pada current DRAFT revision; tidak pernah menghasilkan URL publik |

