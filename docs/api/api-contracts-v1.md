# Kontrak API V1

> Status: kontrak rancangan engineering untuk integrasi frontend. Dokumen ini merupakan ringkasan lintas domain untuk resource, endpoint utama, permission, payload inti, error, dan idempotency. Rincian DTO, request/response, validasi, error, transaksi, dan keamanan yang lebih lengkap menjadi otoritas pada dokumen kontrak API detail tiap domain. Jika ringkasan ini berbeda, perbarui ringkasan mengikuti kontrak detail yang telah direkonsiliasi. Status default endpoint adalah **Rancangan** sampai controller, DTO, authorization guard, OpenAPI, dan integration test tersedia pada `main`; pengecualian implementasi yang sudah tersedia harus disebutkan secara eksplisit dan tidak boleh digeneralisasi ke seluruh domain. M2B invitation/password reset, M3C/M3E/M3F, IAM-014/First Owner bootstrap, CMS Page, Team Directory, serta subset CMS/Catalog Media telah tersedia pada `main` setelah PR #137 di-merge. SiteConfiguration, navigasi, FAQ, Gallery, Catalog/Pricing/Scheduling penuh, Booking/checkout, dan integrasi Midtrans tetap dibedakan sebagai kontrak target sampai runtime masing-masing terbukti. Kebijakan bisnis NUN yang telah dikonfirmasi tetap bersumber pada Register Keputusan Bisnis; kontrak API menerjemahkannya menjadi aturan transport dan tidak membuka kembali keputusan yang sudah CLOSED.

## 1. Konvensi umum

- Base path: `/api/v1`.
- Format: JSON UTF-8; nama field menggunakan `camelCase`.
- Identifier internal: UUID string. Reference bisnis seperti `bookingReference` bukan pengganti primary key.
- Timestamp: ISO 8601 dengan offset; penyimpanan dan response dinormalisasi ke UTC.
- Nominal uang: string desimal, bukan floating point; selalu disertai `currency` ISO 4217.
- List: `page` (mulai 1), `pageSize` (default 20, maksimum 100), `sort` dan filter hanya dari allowlist.
- Semua response memuat `requestId`; server juga menerima/menerbitkan correlation ID.
- Resource privat hanya dapat dibaca setelah autentikasi, permission, dan pemeriksaan kepemilikan/konteks resource.
- API publik hanya mengembalikan konten published dan data katalog yang memang boleh dipublikasikan.
- Frontend tidak mengirim nilai total harga, kapasitas tersedia, status pembayaran, atau keputusan status sebagai sumber kebenaran. Backend menghitung dan memvalidasi ulang.

### 1.1 Bentuk response standar

Berhasil untuk satu resource:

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

Berhasil untuk koleksi:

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

### 1.2 Bentuk error standar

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

Kode `error.code` stabil untuk mesin; `message` aman untuk ditampilkan; `details` hanya berisi detail validasi yang tidak sensitif. Stack trace, query, token, secret, dan PII tidak pernah dikembalikan.

| HTTP | Kode umum | Makna |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Format atau field tidak valid |
| 401 | `UNAUTHENTICATED` | Session tidak ada/tidak valid/kedaluwarsa |
| 403 | `FORBIDDEN` | Aktor tidak memiliki permission atau konteks akses |
| 404 | `RESOURCE_NOT_FOUND` | Resource tidak ada atau tidak boleh diungkap |
| 409 | `STATE_CONFLICT`, `CAPACITY_UNAVAILABLE`, `IDEMPOTENCY_CONFLICT` | Konflik state, kapasitas, atau key |
| 413 | `PAYLOAD_TOO_LARGE` | Upload/request terlalu besar |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Tipe berkas tidak didukung |
| 422 | `BUSINESS_RULE_VIOLATION` | Data valid secara format tetapi melanggar invariant |
| 429 | `RATE_LIMITED` | Batas permintaan tercapai |
| 500 | `INTERNAL_ERROR` | Kesalahan internal tanpa detail implementasi |

## 2. Autentikasi dan sesi Admin

Admin Dashboard menggunakan session cookie first-party yang aman. Bearer token sesi tidak disimpan pada localStorage. Cookie wajib HttpOnly, Secure pada HTTPS, dan SameSite sesuai konfigurasi deployment. Setiap mutasi yang memakai session cookie wajib mengirim `X-CSRF-Token` yang terikat pada cookie session tersebut dan lolos exact Origin/Referer policy. Response yang menerbitkan token wajib `Cache-Control: no-store`.

Persyaratan ini belum terpenuhi merata pada `main`: global Origin policy middleware tersedia, tetapi `CsrfGuard` tidak global dan mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, serta PaymentException belum memasang synchronizer token. Status route dan gap tersebut dicatat pada [kontrak Operations/Finance](./api-contracts-operations-finance-outbox-v1.md); jangan menyimpulkan seluruh API cookie-authenticated terlindungi dari keberadaan `CsrfGuard` pada route Identity atau Finance Reconciliation.

| Metode & path | Aktor | Permission | Permintaan inti | Respons inti | Idempotency |
|---|---|---|---|---|---|
| `POST /auth/login` | Staf | Publik untuk autentikasi; exact Origin wajib | `email`, `password` | Session cookie baru (full atau `MFA_PENDING`) + `csrfToken` dalam response no-store; token hanya berlaku untuk cookie session yang diterbitkan | Tidak |
| `POST /auth/mfa/verify` | Staf dengan session `MFA_PENDING` | Challenge-bound cookie session + `X-CSRF-Token` | `code` | Challenge diselesaikan; session cookie dipromosikan/dirotasi dan response no-store mengembalikan `csrfToken` baru | Wajib aman terhadap replay |
| `POST /auth/mfa/recovery` | Staf dengan session `MFA_PENDING` | Challenge-bound cookie session + `X-CSRF-Token` | `code` (recovery code) | Challenge diselesaikan; session cookie dipromosikan/dirotasi dan response no-store mengembalikan `csrfToken` baru; recovery code tidak dikembalikan | Single-use |
| `POST /auth/logout` | Staf | Session aktif | Tidak ada body | `{ "loggedOut": true }` | Idempoten |
| `GET /auth/me` | Staf | Session aktif | Tidak ada | User, role, permission, MFA state yang aman ditampilkan + `csrfToken` untuk session saat ini; response `Cache-Control: no-store` | Tidak |
| `POST /auth/mfa/enroll` | Staf | Active full session; current-user self scope | Tidak ada | `credentialId`, `secret`, `otpauthUrl` (secret/URI hanya ditampilkan saat enrollment dimulai) | Tidak |
| `POST /auth/mfa/enroll/verify` | Staf | Active full session; current-user self scope | `credentialId`, `code` | Credential aktif dan recovery code sekali tampil | Replay-protected |
| `POST /auth/mfa/recovery/rotate` | Staf | Active full session; current-user self scope + fresh TOTP step-up 300s | Tidak ada body; session step-up yang sama | Recovery code baru; seluruh unused code lama direvoke | Transactional; repeat rotation requires a new step-up |
| `POST /auth/password/reset/request` | Public | Exact Origin/Referer; durable account/IP rate limit; no RBAC | `email` | Response generik; hanya User ACTIVE + email verified menerima encrypted delivery | No enumeration; no-store; minimum response-time floor |
| `POST /auth/password/reset/confirm` | Public | Exact Origin/Referer; durable account/IP rate limit; token-bound; no RBAC | `token`, `newPassword` | Password diperbarui; token dikonsumsi; seluruh session dicabut; tidak auto-login; MFA dipertahankan | Hash-only, expiry 15 menit, single-use, atomic; no-store |
| `POST /auth/password/change` | Staf | Full session + current-user self scope; current password; fresh TOTP step-up bila MFA enabled | `currentPassword`, `newPassword`, `Idempotency-Key` | Password sendiri diperbarui; seluruh session dicabut dan cookie dibersihkan | Transactional + audit |
| `GET /admin/users` | Admin | `identity.user.read` | Filter status/role/email terallowlist; pagination | Direktori staf minimal; tanpa credential/session secret | — |
| `POST /admin/users/invitations` | Admin | `identity.user.invite` + fresh TOTP step-up | `email`, `displayName?`, `reason`, `Idempotency-Key` | User INVITED + invitation sekali pakai; role grant terpisah | Wajib |
| `POST /admin/users/{userId}/invitations/resend` | Admin | `identity.user.invite` + fresh TOTP step-up | `reason`, `Idempotency-Key` | Invitation lama direvoke; token baru dikirim melalui secure delivery | Wajib |
| `POST /admin/users/{userId}/invitations/revoke` | Admin | `identity.user.invite` + fresh TOTP step-up | `reason`, `Idempotency-Key` | Outstanding invitation direvoke | Wajib |
| `POST /auth/invitations/accept` | Public | Invitation token-bound context; rate limit; no RBAC | `token`, `password` | Token dikonsumsi; password diset; email diverifikasi; INVITED→ACTIVE | Hash-only, expiry-bound, single-use, atomic |

| `POST /admin/users/{userId}/suspend` | Admin | `identity.user.manage` + fresh TOTP step-up | `reason`, `Idempotency-Key` | ACTIVE→SUSPENDED + revoke semua session termasuk MFA_PENDING | Wajib |
| `POST /admin/users/{userId}/reactivate` | Admin | `identity.user.manage` + fresh TOTP step-up | `reason`, `Idempotency-Key` | SUSPENDED→ACTIVE; session lama tidak dipulihkan | Wajib |
| `POST /admin/users/{userId}/disable` | Admin | `identity.user.manage` + fresh TOTP step-up | `reason`, `Idempotency-Key` | ACTIVE/SUSPENDED→DISABLED terminal + revoke semua session | Wajib |
| `POST /admin/users/{userId}/sessions/revoke-all` | Admin | `identity.session.revoke` + fresh TOTP step-up | `reason`, `Idempotency-Key` | Seluruh session target lain dicabut, termasuk MFA_PENDING | Wajib |
| Bootstrap Owner (non-HTTP command) | ZiroCraft deployment operator | Deployment identity; no RBAC | Installation reference, target email, operation reference | One-time INVITED User + fixed Owner role grant; invitation acceptance mengaktifkan akun | One-time, locked, idempotent, BOOTSTRAP audit; no HTTP endpoint |
| `POST /auth/mfa/step-up` | Staf | Session aktif | `code` | Freshness/step-up context | Replay-protected |
| `GET /admin/roles` | Admin | `identity.role.read` | Filter/pagination allowlist | Katalog role dan permission codes aman; read-only | — |
| `GET /admin/users/{userId}/roles` | Admin | `identity.role.read` + user scope | Target user | Current role grants dan metadata aman | — |
| `POST /admin/users/{userId}/roles/{roleCode}/grant` | Admin | `identity.role.manage` + fresh step-up | `reason`, `Idempotency-Key` | Grant role existing yang delegable + AuditEvent | Wajib |
| `POST /admin/users/{userId}/roles/{roleCode}/revoke` | Admin | `identity.role.manage` + fresh step-up | `reason`, `Idempotency-Key` | Revoke grant aktif + AuditEvent | Wajib |

Semua mutasi Admin yang memakai session cookie, termasuk logout, MFA enrollment/verify, recovery rotation, password change, step-up, invitation management, lifecycle staf, session revoke, dan RBAC, mengirim header `X-CSRF-Token` dari response login atau `GET /auth/me`. Login awal sendiri tidak memiliki session cookie sebelumnya dan dilindungi exact Origin/Referer policy. `POST /auth/mfa/verify` dan `/auth/mfa/recovery` memakai token yang diterbitkan bersama cookie `MFA_PENDING`; response sukses mengganti cookie/session context dan menerbitkan token baru untuk full session. `GET /auth/me` mengembalikan token session yang sama agar frontend dapat memulihkan state setelah reload. Response token tidak boleh di-cache. Invitation accept dan password reset request/confirm adalah token-bound, non-cookie bootstrap flows: exact Origin/Referer, single-use token/rate limit, dan no-store tetap wajib; tidak memakai synchronizer token session.

M2B (Admin invitation create/resend/revoke, public invitation acceptance, dan self-service password reset request/confirm) diimplementasikan melalui PR #131: migration, runtime, encrypted delivery outbox/worker, rate limit, CSRF untuk mutasi cookie, dan PostgreSQL concurrency/rollback tests. Admin invitation mutations memerlukan `identity.user.invite`, fresh TOTP step-up, `X-CSRF-Token`, reason, Idempotency-Key, dan AuditEvent atomik. Invitation tidak menetapkan role; role grant tetap terpisah melalui delegation ceiling. Endpoint Admin identity lain (direktori, staff lifecycle, dan session revoke-all) tetap target contract sampai runtime masing-masing tersedia. Role catalog/assignment read serta grant/revoke role ADMIN (IAM-014) telah diimplementasikan pada branch PR #137, tetapi belum tersedia pada main sebelum merge. Password reset adalah self-service; tidak ada Admin endpoint untuk menetapkan password user lain. First Owner bootstrap command telah diimplementasikan pada branch PR #137 dan tetap hanya dijalankan melalui deployment procedure, tanpa HTTP endpoint; last privileged operator recovery juga tetap prosedur operasional terpisah.

Endpoint MFA tersedia pada `main` sejak PR #29 (commit `61cb3d6`); CI #181 dan #182 berhasil. Login dan seluruh endpoint verifikasi MFA menggunakan rate limiter berbasis PostgreSQL dengan scope HMAC akun dan IP klien, 429 + Retry-After, dan audit event. PostgreSQL replay/recovery concurrency/rollback tests lulus; full browser E2E dan key rotation/restore runbook tetap production gates. Detail ada pada [Spesifikasi Implementasi Identity dan Security V1](../implementation/identity-security-implementation-specification.md). Login, MFA challenge, enrollment, recovery, dan step-up memiliki rate limit durable.

## 3. API publik website

Endpoint publik hanya membaca published snapshot. Endpoint mutatif publik menerapkan rate limit, validasi, anti-abuse, dan idempotency.

| Metode & path | Tujuan | Permintaan inti | Respons inti | Idempotency |
|---|---|---|---|---|
| `GET /public/site` | Header/footer, navigasi, metadata global published | — | `siteConfiguration` snapshot | — |
| `GET /public/pages/{slug}` | Halaman published | — | `page`, `revisionId`, metadata | — |
| `GET /public/team-members` | Direktori anggota tim/pemandu published | Filter kategori, pagination | Kartu profil ACTIVE/published + pagination only; heading/intro/teamSummary editorial berasal dari CMS Page template TEAM_DIRECTORY | — |
| `GET /public/team-members/{slug}` | Detail profil tim/pemandu published | Slug | Snapshot profil, media publik, metadata CTA WhatsApp | — |
| `GET /public/destinations` | Daftar destinasi published | Filter/pagination | `items[]`, pagination | — |
| `GET /public/destinations/{slug}` | Detail destinasi | — | Detail destinasi dan produk published terkait | — |
| `GET /public/travel-products` | Katalog perjalanan published | Filter partisipasi/format/destinasi, pagination | Kartu produk dan harga mulai bila tersedia | — |
| `GET /public/travel-products/{slug}` | Detail produk | — | Snapshot produk, paket aktif, fasilitas, itinerary, syarat, media publik | — |
| `GET /public/departures` | Jadwal dan ketersediaan | `travelProductId`, rentang tanggal | Departure, Meeting Point yang tersedia, indikator kapasitas | — |
| `GET /public/departures/{departureId}` | Detail jadwal | — | Departure dan opsi yang dapat dipilih | — |
| `POST /public/checkout/contexts` | Membuat konteks checkout anonim + participant slots untuk sesi website | `participantCount` | Context/slot references + secure same-site cookie; bukan akun pelanggan | Wajib |
| Tidak ada endpoint upload KTP | — | — | — | Foto/scan KTP tidak dikumpulkan pada V1 |
| `POST /public/bookings` | Membuat Booking tamu Open Trip | Booker mengirim satu object lengkap pada `participants[]` untuk setiap peserta, termasuk NIK sebagai teks; tidak ada file KTP | Referensi Booking, snapshot harga, payment obligation, langkah pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie` | Wajib |
| `GET /public/bookings/{bookingReference}/summary` | Ringkasan Booking setelah verifikasi aman | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | Ringkasan minimal, tanpa PII peserta yang tidak perlu | — |
| `GET /public/bookings/{bookingReference}/payment-instructions` | Instruksi pembayaran Midtrans aktif | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | Tahap, nominal/currency dari backend, detail metode Midtrans yang tersedia (mis. QRIS/Virtual Account/e-wallet), provider reference/instruction, masa berlaku; tanpa secret merchant | — |
Pembayaran pelanggan NUN V1 diproses otomatis melalui Midtrans; tidak ada endpoint publik untuk upload bukti, membuat PaymentSubmission, atau mengirim klaim transfer. Callback provider tervalidasi menjadi sumber pengakuan PaymentTransaction. Lihat [Kontrak API Detail Booking dan Pembayaran](./api-contracts-booking-payment-v1.md).
| `POST /public/private-trip-requests` | Membuat Private Trip Request | Product, date range, participantCount, booker, requirements | Request reference/status; cookie `PublicPrivateTripRequestAccessGrant` melalui `Set-Cookie` | Wajib |
| `GET /public/private-trip-requests/current` | Membaca Request milik pemegang grant | Cookie `PublicPrivateTripRequestAccessGrant` valid | Ringkasan Request yang aman | — |
| `GET /public/private-trip-requests/current/offers` | Membaca Offer untuk Request tersebut | Cookie grant valid | Daftar Offer customer-facing | — |
| `GET /public/private-trip-requests/current/offers/{offerReference}` | Membaca detail Offer terkirim | Cookie grant valid | Detail Offer SENT; tanpa draft/internal notes | — |
| `POST /public/private-trip-offers/{offerReference}/accept` | Menerima Offer dan menyelesaikan checkout | Cookie grant Request + checkout context terikat Offer + `participants[]` dan Booker attestation | Booking/Departure/payment summary; cookie `PublicBookingAccessGrant` melalui `Set-Cookie` | Wajib |
| `POST /public/private-trip-offers/{offerReference}/decline` | Menolak Offer | Cookie `PublicPrivateTripRequestAccessGrant` valid untuk Request pemilik Offer | Offer status | Wajib |

### 3.1 Contoh pembuatan Booking Open Trip

Request:

```json
{
  "travelProductId": "uuid",
  "departureId": "uuid",
  "pricePackageId": "uuid",
  "meetingPointId": "uuid",
  "booker": {
    "fullName": "Nama Pemesan",
    "email": "pemesan@example.com",
    "phone": "081234567890"
  },
  "participantCount": 1,
  "participants": [
    {
      "checkoutParticipantSlotId": "uuid",
      "fullName": "Nama Peserta",
      "dateOfBirth": "1998-05-12",
      "nik": "0123456789012345",
      "gender": "FEMALE",
      "phone": "081234567891",
      "ktpAddress": "Alamat sesuai KTP",
      "hikingBookingCode": "MRB-2026-001234",
      "healthNotes": null,
      "emergencyContact": {
        "name": "Kontak Darurat",
        "relationship": "Orang Tua",
        "phone": "081234567892"
      }
    }
  ],
  "bookerAttestation": true,
  "addOns": [
    { "addOnId": "uuid", "quantity": 1 }
  ],
  "paymentPlan": "DEPOSIT_AND_BALANCE"
}
```

Header wajib: `Idempotency-Key: <random-unique-value>`.

Backend menghitung ulang harga, validasi published product/package, Departure, Meeting Point, add-on, participantCount, booking window, dan kapasitas di dalam transaksi. Checkout mengirim `participants[]` berisi satu data object per peserta, `checkoutParticipantSlotId` yang terikat pada slot yang benar; satu `bookerAttestation: true` mencakup seluruh pengajuan. Backend memvalidasi NIK sebagai string 16 digit dan mengenkripsinya saat menyimpan BookingParticipant. Tidak ada upload atau claim foto KTP. Booker dapat mengisi seluruh form peserta dalam satu sesi; tidak ada konfirmasi individual, akun pelanggan, token/link intake terpisah, atau OTP. `grandTotal`, nominal DP, balance, capacity, dan status tidak diterima sebagai nilai otoritatif dari browser.

Response sukses memuat (selain header `Set-Cookie` untuk akses Booking):

- `bookingId` dan `bookingReference`.
- `status` Booking.
- `priceSnapshot` dan `grandTotal`.
- `paymentObligation`: `amountDue`, `amountPaid`, `balanceDue`, `paymentPlan`, `depositPercentage` (selalu 50 untuk DEPOSIT_AND_BALANCE; nilai turunan server), `depositAmount` (dihitung server dari total Booking), dan `nextPaymentStage`. Nilai ini merupakan ringkasan agregat Booking; respons publik checkout tidak mengembalikan ledger alokasi atau status pembayaran peserta. Pembacaan alokasi internal hanya tersedia melalui endpoint Admin `GET /admin/bookings/{bookingId}/payment-allocations` dengan permission khusus.
- `participantSummary`: `requiredCount`, `completedCount` (jumlah participant forms yang berhasil divalidasi pada checkout).
- `createdAt` dan `requestId`.

Skema DP V1 adalah satu pembayaran awal tepat 50% dari total Booking, diikuti satu kali pelunasan seluruh sisa; FULL adalah 100%. Client hanya memilih `paymentPlan`; backend menghitung `depositAmount` otomatis dari total Booking. Client tidak mengirim `depositPercentage` atau nominal DP. PaymentObligation dan transaksi provider tetap agregat pada tingkat Booking. Setiap transaksi yang terverifikasi dialokasikan secara internal kepada peserta melalui ledger immutable berdasarkan snapshot harga dan tahap pembayaran; alokasi bukan transaksi provider individual dan tidak mencatat siapa yang mengirim dana. Saldo, refund, dan forfeiture dihitung per peserta. Balance deadline H-3 telah dikonfirmasi; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang telah dibayar hangus tanpa refund. Booking menjadi CONFIRMED setelah DP agregat 50% terverifikasi atau FULL 100% terverifikasi. Instruksi awal FULL/DEPOSIT berlaku 15 menit; pembayaran terlambat masuk rekonsiliasi tanpa aktivasi ulang otomatis. Masa berlaku instruksi BALANCE adalah keputusan engineering dan tidak mewarisi expiry awal.

## 4. CMS dan media Admin

Semua endpoint berikut membutuhkan session Admin dan permission resource-level. Preview/draft tidak pernah tersedia pada API publik.

| Metode & path | Permission | Permintaan/respons inti | Idempotency |
|---|---|---|---|

Endpoint Restricted Evidence pada tabel berikut hanya tersedia bila policy instalasi mengaktifkan subsistem generik tersebut. Endpoint ini tidak diaktifkan untuk NUN V1; tidak ada RestrictedEvidenceRecord identitas, upload KTP, atau pencarian evidence identitas pada checkout.
| `GET /admin/cms/pages` | `cms.page.read` | Filter status, template, pagination; daftar page | — |
| `/admin/team-members/*` | `cms.team_member.read/create/update/publish/archive/reorder` | Kelola profil terstruktur, revision, publikasi, arsip, dan urutan; detail endpoint ada pada kontrak CMS/Catalog/Scheduling | Sesuai operasi |
| `POST /admin/cms/pages` | `cms.page.create` | `slug`, `templateKey`, draft content; page + draft revision | Wajib |
| `GET /admin/cms/pages/{pageId}` | `cms.page.read` | Owner dan pointer revision | — |
| `PUT /admin/cms/pages/{pageId}/draft` | `cms.page.update` | `expectedRevisionId`, `content`; draft revision baru/terbarui | Wajib |
| `POST /admin/cms/pages/{pageId}/preview` | `cms.page.preview` | Draft revision ID | — |
| `POST /admin/cms/pages/{pageId}/publish` | `cms.page.publish` + step-up bila ditetapkan | `expectedRevisionId`; published revision | Wajib |
| `POST /admin/cms/pages/{pageId}/unpublish` | `cms.page.publish` | Alasan opsional; status UNPUBLISHED, revision tetap | Wajib |
| `POST /admin/cms/media/upload-intents` | `cms.media.upload` | Nama, content type, size, checksum | Wajib |
| `POST /admin/cms/media/{mediaAssetId}/complete` | `cms.media.upload` | Upload reference; status scan PENDING_SCAN | Wajib |
| `GET /admin/cms/media` | `cms.media.read` | Filter/pagination; metadata includes `updatedAt` | — |
| `POST /admin/cms/media/{mediaAssetId}/make-public` | `cms.media.manage` + fresh step-up | Reason, expectedUpdatedAt; promote CMS_CONTENT CLEAN media asset-wide across valid associations, clear delivery-revocation latch; return updatedAt | Wajib |

Konten Page menggunakan fixed template dan field terstruktur. Admin mengisi field yang disediakan; tidak dapat membuat arbitrary layout/page builder. SiteConfiguration, navigasi, FAQ, galeri, dan media mengikuti batas snapshot publikasi pada audit CMS.

## 5. Catalog, Pricing, Scheduling, dan Private Trip

| Metode & path | Permission | Permintaan/respons inti | Idempotency |
|---|---|---|---|
| `GET /admin/catalog/travel-products` | `catalog.product.read` | Filter/pagination | — |
| `POST /admin/catalog/travel-products` | `catalog.product.create` | Identitas produk dan draft snapshot | Wajib |
| `PUT /admin/catalog/travel-products/{productId}/draft` | `catalog.product.update` | `expectedRevisionId`, konten dan relasi draft | Wajib |
| `POST /admin/catalog/travel-products/{productId}/publish` | `catalog.product.publish` | `expectedRevisionId` | Wajib |
| `POST /admin/catalog/media/{mediaAssetId}/make-public` | `catalog.product.media.manage` + fresh step-up | Reason, expectedUpdatedAt; promote CATALOG_CONTENT CLEAN media asset-wide across valid associations, clear delivery-revocation latch; return updatedAt | Wajib |
| `GET /admin/catalog/destinations` | `catalog.destination.read` | Filter/pagination | — |
| `POST /admin/catalog/destinations` | `catalog.destination.manage` | Nama, slug, deskripsi, media | Wajib |
| `GET /admin/pricing/packages` | `pricing.package.read` | Filter produk/status | — |
| `POST /admin/pricing/packages` | `pricing.package.manage` | Kode slot A/B/C, konten dan nominal paket | Wajib |
| `PUT /admin/pricing/packages/{packageId}` | `pricing.package.manage` | Field yang dapat diedit; tidak mengubah snapshot transaksi | Wajib |
| `GET /admin/scheduling/departures` | `scheduling.departure.read` | Filter produk/tanggal/status | — |
| `POST /admin/scheduling/departures` | `scheduling.departure.create` | Produk, jadwal, kapasitas, opsi Meeting Point | Wajib |
| `PUT /admin/scheduling/departures/{id}` | `scheduling.departure.update` | Perubahan yang diizinkan terhadap state Departure | Wajib |
| `POST /admin/scheduling/departures/{id}/cancel` | `scheduling.departure.cancel` + fresh MFA step-up | `Idempotency-Key`, `expectedUpdatedAt`, reason/category; creates DepartureCancellationEvent and PENDING resolutions for active allocations | Wajib |
| `GET /admin/scheduling/departure-cancellation-events/{eventId}` | `scheduling.departure.read` | Event and affected Booking resolution summaries | — |
| `POST /admin/scheduling/departure-cancellation-resolutions/{resolutionId}/decision` | `scheduling.departure.cancel` + fresh MFA step-up | `Idempotency-Key`, `expectedUpdatedAt`, Booker choice recorded by Admin, targetDepartureId for RESCHEDULE, reason | Wajib |
| `GET /admin/private-trip-requests` | `booking.private_trip.read` | Filter status/tanggal | — |
| `GET /admin/private-trip-requests/{requestId}` | `booking.private_trip.read` | Request dan seluruh revision Offer | — |
| `POST /admin/private-trip-requests/{requestId}/close` | `booking.private_trip.close` + fresh MFA step-up | `targetStatus` (`CANCELLED` atau `CLOSED` sesuai lifecycle), reason, `expectedUpdatedAt` | Wajib |
| `POST /admin/private-trip-requests/{requestId}/offers` | `booking.private_trip.offer` | Jadwal usulan, Meeting Point, itinerary, line items, peserta, valid_until | Wajib |
| `PUT /admin/private-trip-offers/{offerId}` | `booking.private_trip.offer` | Perubahan field DRAFT | Wajib |
| `POST /admin/private-trip-offers/{offerId}/send` | `booking.private_trip.offer` | `expectedUpdatedAt` | Wajib |
| `POST /admin/private-trip-offers/{offerId}/withdraw` | `booking.private_trip.offer` | Alasan, `expectedUpdatedAt`; hanya DRAFT/SENT, snapshot tidak diubah | Wajib |

Penerimaan Private Trip mengonversi Offer menjadi Departure, Booking, PaymentObligation, dan GROUP CapacityAllocation secara atomik. Offer SENT/ACCEPTED immutable; perubahan material membuat revision baru. Public read/accept/decline wajib menggunakan cookie `PublicPrivateTripRequestAccessGrant` hash-only yang scope-nya satu Request; `offerReference` hanya locator. Penerimaan juga memerlukan checkout context yang terikat pada Offer dan Booker-level participant data.

## 6. Booking, Payment, Pembatalan, dan Refund Admin

| Metode & path | Permission | Permintaan/respons inti | Idempotency |
|---|---|---|---|
| `GET /admin/bookings` | `booking.read` | Filter/pagination; daftar Booking | — |
| `GET /admin/bookings/{bookingId}` | `booking.read` | Booking, peserta sesuai permission, snapshot, ringkasan pembayaran | — |
| `POST /admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.create` | `scopeType` bernilai BOOKING atau PARTICIPANT, `participantReference` wajib untuk PARTICIPANT, alasan/kategori; Admin merekam permintaan customer dari kanal resmi | Wajib |
| `GET /admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.review` | Riwayat permintaan dalam scope Booking; filter scope/peserta opsional | — |
| `POST /admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` | `booking.cancellation.review` + fresh MFA step-up | Keputusan, alasan, policy evaluation snapshot, collectibleBalance terbaru (tanpa data PII berlebih) | Wajib |
| `POST /admin/bookings/{bookingId}/reschedules` | `booking.reschedule.manage` + fresh MFA step-up | Permintaan: `targetDepartureId`, `reason`; Hanya untuk CUSTOMER_REQUEST dari Departure PUBLISHED dan memenuhi H-7; operator-cancellation RESCHEDULE hanya melalui resolution endpoint. Booking pointer dan allocation dipindahkan atomik; participant CANCELLED/FORFEITED tetap terminal, snapshot harga/PaymentObligation tetap, maksimal satu kali per Booking | Wajib |
| `GET /admin/payments/transactions` | `payment.transaction.read` | Filter Booking/obligation/stage/provider/date range; daftar transaksi provider yang diakui dengan reference, amount, currency, receivedAt | — |
| `GET /admin/payments/transactions/{transactionId}` | `payment.transaction.read` + Booking scope | Detail PaymentTransaction, provider/order reference, stage, nominal, currency, timestamp, dan status pengakuan; tanpa raw webhook payload/secret/PII berlebih | — |
| `GET /admin/payments/obligations/{obligationId}` | `payment.obligation.read` | Due, recognized, outstanding, dan tahap pembayaran | — |
| `GET /admin/bookings/{bookingId}/payment-allocations` | `payment.allocation.read` | Ringkasan alokasi, paid-share, remaining, refund ceiling, dan forfeiture per peserta; tanpa NIK | — |
| `POST /admin/bookings/{bookingId}/payment-allocation-adjustments` | `payment.allocation.adjust` + fresh MFA step-up | `paymentTransactionReference`, `sourceReference`, `reason`, minimal dua peserta berbeda dan `amountDelta` bertanda; response batch append-only zero-sum | Wajib |
| `GET /admin/payment-exceptions` | `payment.exception.read` | Filter status/provider/tanggal/Booking; daftar receipt yang belum diakui | — |
| `GET /admin/payment-exceptions/{exceptionId}` | `payment.exception.read` | Detail receipt, sumber bukti, dan resolusi; raw payload tidak diekspos | — |
| `POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents` | `payment.exception.resolve` + fresh MFA step-up | Metadata file; intent REFUND_PROOF + RESTRICTED terikat pada PaymentExceptionReturnPayoutAttempt yang sama | — |
| `GET /admin/payment-exception-return-payout-attempts/{attemptId}/proof` | `payment.exception.proof.read` + fresh MFA step-up | Reason; akses binary bukti RETURN_FUNDS dalam scope payout attempt/exception dan diaudit | — |
| `POST /admin/payment-exceptions/{exceptionId}/return-payout-attempts` | `payment.exception.resolve` + fresh MFA step-up | `intendedAmount`, `currency`, `reason`; membuat PaymentExceptionReturnPayoutAttempt PENDING, bukan cash-out | Wajib |
| `POST /admin/payment-exception-return-payout-attempts/{attemptId}/succeed` | `payment.exception.resolve` + fresh MFA step-up | `payoutReference`, `proofMediaAssetId`, `paidAt`; finalisasi attempt + RETURN_FUNDS resolution + AuditEvent atomik | Wajib |
| `POST /admin/payment-exception-return-payout-attempts/{attemptId}/fail` | `payment.exception.resolve` + fresh MFA step-up | `failureCode`, `failureReason`; attempt FAILED, bukan cash-out; retry membuat attempt baru | Wajib |
| `POST /admin/payment-exceptions/applications` | `payment.exception.resolve` + fresh MFA step-up | Obligation, stage, exception references, reason; membuat PaymentTransaction dan aplikasi receipt secara atomik jika nominal tahap tepat | Wajib |
| `POST /admin/payment-exceptions/{exceptionId}/resolutions` | `payment.exception.resolve` + fresh MFA step-up | `CLOSE_DUPLICATE`/`CLOSE_INVALID` dan alasan; tidak menerima RETURN_FUNDS langsung | Wajib |
| `GET /admin/refunds` | `payment.refund.read` | Filter status/Booking/tanggal; ringkasan Refund | — |
| `POST /admin/bookings/{bookingId}/refunds` | `payment.refund.create` | Peserta, transaksi sumber yang memiliki alokasi untuk peserta sama, dan alasan; nominal eligible dihitung server | Wajib |
| `POST /admin/refunds/{refundId}/decision` | `payment.refund.approve` + fresh MFA step-up | APPROVED/REJECTED, approved amount, dan decision reason | Wajib |
| `POST /admin/refunds/{refundId}/payout-attempts` | `payment.refund.payout` + fresh MFA step-up | `intendedAmount`, `externalReference`; membuat payout attempt PENDING | Wajib |
| `POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents` | `payment.refund.payout` + fresh MFA step-up | Metadata file; intent REFUND_PROOF + RESTRICTED terikat ke payout attempt | — |
| `POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/complete` | `payment.refund.payout` + fresh MFA step-up | Data sukses (amount/reference/proof intent/paidAt) atau kegagalan (code/reason); RefundPayout hanya untuk payout sukses | Wajib |
| `GET /admin/refunds/{refundId}/payouts/{payoutId}/proof` | `payment.refund.payout.proof.read` + fresh MFA step-up | Purpose/reason; akses baca REFUND_PROOF berumur pendek dan diaudit | — |
| `POST /admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.manage` + fresh MFA step-up | Payout attempt UNKNOWN, provider, settlement account reference, external transfer reference, amount/currency/time setelah payout canonical, reason; create PENDING_REVIEW | Wajib |
| `POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents` | `payment.refund.payout.exception.manage` + fresh MFA step-up | Metadata file; membuat REFUND_PROOF + RESTRICTED intent dan target upload privat berumur pendek dari MediaStorage gateway | — |
| `POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/verify` | `payment.refund.payout.exception.manage` + fresh MFA step-up | Proof intent CLEAN/RESTRICTED, verification reference, reason, Idempotency-Key; finalizes VERIFIED + EXTERNAL_DUPLICATE | Wajib |
| `POST /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/reject` | `payment.refund.payout.exception.manage` + fresh MFA step-up | Proof intent CLEAN/RESTRICTED, reason, Idempotency-Key; finalizes REJECTED and attempt FAILED; not a cash-out source | Wajib |
| `GET /admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.read` | Status/pagination | — |
| `GET /admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof` | `payment.refund.payout.exception.proof.read` + fresh MFA step-up | Purpose/reason; target baca privat berumur pendek dan diaudit; storage key tidak pernah dikembalikan | — |

Cancellation request dibuat Admin setelah customer menghubungi kanal resmi; tidak ada public refund form V1. Cancellation request tidak otomatis membatalkan Booking, melepas kapasitas, atau membuat payout. Keputusan refund dan payout adalah proses terpisah. Endpoint payout hanya mencatat uang yang benar-benar berhasil dikirim; failed attempt tidak dihitung sebagai payout. Kebijakan refund peserta mengikuti policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait. Satu payout sukses per Refund; multiple successful payout tidak diaktifkan.

## 7. Operations dan Kru

| Metode & path | Permission | Permintaan/respons inti | Idempotency |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/manifest` | `operations.manifest.read` + `participant.pii.read` sesuai field | Hanya Booking CONFIRMED + CapacityAllocation ACTIVE yang cocok dengan Booking.departure_id + BookingParticipant ACTIVE; field peserta masked/minimal | — |
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up sesuai kebijakan | `Idempotency-Key`, optional summary; server timestamp; hanya Departure PUBLISHED | Wajib |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | TripExecution state | — |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `Idempotency-Key`, optional summary; server timestamp; Operations mengorkestrasi Scheduling.CompleteDeparture dan Booking.CompleteForDeparture | Wajib |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + fresh MFA step-up | `Idempotency-Key`, reason; server timestamp; Operations memanggil Scheduling.AbortDeparture; tidak ada Booking/payment side effect otomatis | Wajib |
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | ON_TRIP/POST_TRIP execution templates only | — |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `name`, scope ON_TRIP/POST_TRIP, `items[]` | Wajib |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | Execution-bound ChecklistRecord snapshots | — |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | COMPLETED/SKIPPED and optional notes | Wajib |
| GET `/admin/crew` | `crew.read` | CrewProfile metadata | — |
| GET `/admin/crew/{crewProfileId}/private-contact` | `crew.pii.read` | `departureId`, `reason`; private phone hanya untuk CrewProfile pada roster aktif Departure dalam scope, AuditEvent | — |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?`; response CrewProfile ACTIVE, tidak membuat User | Wajib |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | `Idempotency-Key`, mutable profile fields, `expectedVersion`; CrewProfile diperbarui, private phone tetap permissioned | Wajib |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason; INACTIVE/ARCHIVED, ditolak jika masih direferensikan roster aktif | Wajib |
| GET `/admin/operations/departures/{departureId}/crew-roster` | `operations.crew.roster.read` | Current Departure crew roster; phone_private excluded | — |
| POST `/admin/operations/departures/{departureId}/crew-roster` | `operations.crew.roster.manage` | `Idempotency-Key`, `crewProfileId`, `roleLabel`, `notes?` | Wajib |
| PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `operations.crew.roster.manage` | Optional crewProfileId, roleLabel, notes, expectedVersion | Wajib |
| DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `operations.crew.roster.manage` | Remove current roster entry; AuditEvent | Wajib |
| GET `/admin/operations/departures/{departureId}/history` | `operations.departure_history.read` | Immutable Departure History revisions | — |
| POST `/admin/operations/departures/{departureId}/history/finalize` | `operations.departure_history.finalize` + step-up | Initial finalize or append-only correction; reason, `expectedUpdatedAt` current revision | Wajib |

Manifest menampilkan hanya Booking CONFIRMED, allocation ACTIVE yang cocok dengan Booking.departure_id, dan BookingParticipant ACTIVE. Core V1 tidak mencatat kehadiran fisik atau actual-departure; NUN menangani konfirmasi dan koordinasi peserta secara personal. Execution complete/abort tidak membuat Departure History otomatis; Admin memfinalisasi History secara terpisah setelah Departure terminal dan operator-cancellation resolutions selesai. SG-004 simple Departure crew roster merupakan kontrak terpisah. Tidak ada PRE_TRIP checklist persistence, readiness workflow, atau planned crew assignment lifecycle dalam V1.

## 8. Finance

| Metode & path | Permission | Permintaan/respons inti | Idempotency |
|---|---|---|---|
| GET `/admin/finance/overview` | `finance.read` | Booking value, recognized inflow, outstanding obligation, successful RefundPayout outflow, VERIFIED RefundPayoutException exceptional refund cash-out, finalized PaymentException RETURN_FUNDS exception-return outflow, PaymentException queue, Expense, adjustment, dan reconciliation sebagai measure terpisah per currency | — |
| GET `/admin/finance/expense-categories` | `finance.expense_category.read` | Expense categories | — |
| POST `/admin/finance/expense-categories` | `finance.expense_category.manage` | Expense category | Wajib |
| GET `/admin/finance/expenses` | `finance.expense.read` | Filter tanggal/kategori/status | — |
| POST `/admin/finance/expenses` | `finance.expense.create` | Kategori, nominal, currency, occurredAt, description, private attachment opsional | Wajib |
| POST `/admin/finance/expenses/{id}/void` | `finance.expense.void` + step-up sesuai policy | `reason`, `Idempotency-Key`; response VOIDED expense + AuditEvent | Wajib |
| GET `/admin/finance/adjustments` | `finance.adjustment.read` | Filter dan pagination | — |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` | Referensi sumber, nominal, currency, reason | Wajib |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` | Filter sumber/tanggal | — |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` + step-up sesuai policy | Tepat satu canonical source: committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, atau finalized PaymentExceptionResolution RETURN_FUNDS; nominal, waktu, statement-line reference, required `referenceNote` (reason/evidence) | Wajib |
| POST `/admin/finance/reconciliations/{reconciliationId}/reverse` | `finance.reconciliation.reverse` + fresh MFA step-up | Full reversal dengan reason, evidenceReference, Idempotency-Key; tidak ada partial reversal; statement-line identity original tetap reserved | Wajib |
| GET `/admin/finance/reports/{reportKey}` | `finance.report.read` | Date range dan filter allowlist | — |
| POST `/admin/finance/reports/{reportKey}/exports` | `finance.report.export` | Parameter laporan | Wajib |

Finance hanya membaca fakta Booking/Payment/PaymentException/Refund yang otoritatif. Finance tidak mengubah Booking, PaymentSubmission, PaymentTransaction, PaymentException/PaymentExceptionResolution, Refund, atau payout. PaymentException receipt/queue dan attempt yang belum sukses bukan cash; finalized RETURN_FUNDS resolution merupakan exception-return cash-out source terpisah. Semantik akuntansi formal dan periode laporan yang belum diputuskan tidak boleh diasumsikan. Lampiran Expense dibuat melalui endpoint upload/attach terpisah setelah Expense dibuat; endpoint create Expense tidak menerima binary attachment.

## 9. Identitas, akses, audit, Outbox, dan Restricted Evidence opsional (tidak diaktifkan pada NUN V1)

| Metode & path | Permission | Permintaan/respons inti | Idempotency |
|---|---|---|---|
| GET `/admin/users` | `identity.user.read` | Filter/pagination | — |
| POST `/admin/users/invitations` | `identity.user.invite` + fresh step-up | Email, displayName opsional, reason; role assignment terpisah | Wajib |
| POST `/admin/users/{id}/invitations/resend` | `identity.user.invite` + fresh step-up | Reason | Wajib |
| POST `/admin/users/{id}/invitations/revoke` | `identity.user.invite` + fresh step-up | Reason | Wajib |
| POST `/auth/invitations/accept` | Public + rate limit + origin policy | Token sekali pakai, password baru | Single-use + replay-safe |
| POST `/admin/users/{id}/suspend` | `identity.user.manage` + fresh step-up | Reason | Wajib |
| POST `/admin/users/{id}/reactivate` | `identity.user.manage` + fresh step-up | Reason; hanya SUSPENDED | Wajib |
| POST `/admin/users/{id}/disable` | `identity.user.manage` + fresh step-up | Reason; terminal | Wajib |
| POST `/admin/users/{id}/sessions/revoke-all` | `identity.session.revoke` + fresh step-up | Reason | Wajib |
| GET `/admin/roles` | `identity.role.read` | Role catalog dan permission mapping read-only | — |
| POST `/admin/users/{userId}/roles/{roleCode}/grant` | `identity.role.manage` + fresh step-up | Reason | Wajib |
| POST `/admin/users/{userId}/roles/{roleCode}/revoke` | `identity.role.manage` + fresh step-up | Reason | Wajib |
| GET `/admin/audit-events` | `audit.read` | Filter aktor/aksi/entity/tanggal, pagination | — |
| GET `/admin/integrations/outbox` | `outbox.read` | Queue metadata, status/event filters | — |
| POST `/admin/integrations/outbox/{messageId}/replay` | `outbox.replay` + step-up | Reason; hanya DEAD_LETTER | Wajib |
| GET `/admin/notifications/deliveries` | `notification.delivery.read` | Sanitized delivery metadata | — |
| GET `/admin/notifications/templates` | `notification.template.read` | Template per channel | — |
| POST `/admin/notifications/templates` | `notification.template.manage` | Template per channel | Wajib |
| GET `/admin/restricted-evidence/search` | `evidence.restricted.search`; `participant.pii.read` for name/phone filters | Booking/participant/Departure context + evidence type; name/phone only within scope, no NIK search | — |
| GET `/admin/restricted-evidence/{id}` | `evidence.restricted.metadata.read` | —; metadata minimal, PII masked by default | — |
| POST `/admin/restricted-evidence/{id}/access` | `evidence.restricted.file.read` + fresh step-up | Purpose/reason, subject scope; akses file berumur pendek dan diaudit | Wajib |
| POST `/admin/restricted-evidence/{id}/disclosures` | `evidence.disclose` + step-up | Recipient, legal basis/authority, scope, purpose | Wajib |
| GET `/admin/legal-holds` | `legal_hold.read` | Case and scoped subjects | — |
| POST `/admin/legal-holds` | `legal_hold.manage` + step-up | Case and scoped subjects; each subject item requires `retentionSubjectId` | Wajib |
| POST `/admin/legal-holds/{id}/close` | `legal_hold.manage` + step-up | Reason | Wajib |
| GET `/admin/data-retention-policies` | `retention_policy.read` | Category and status | — |
| POST `/admin/data-retention-policies` | `retention_policy.manage` + step-up | Category, basis, duration/action, effective period | Wajib |
| POST `/admin/data-retention-policies/{id}/approve` | `retention_policy.manage` + step-up | Approval reason | Wajib |
| POST `/admin/data-retention-policies/{id}/retire` | `retention_policy.manage` + step-up | Reason and effective date | Wajib |

Outbox worker memakai workload identity, bukan sesi Admin. Pengiriman menggunakan semantik at-least-once dan efek eksternal dilakukan setelah commit. AuditEvent bersifat append-only. Restricted Evidence merupakan subsistem generik opsional untuk instalasi yang benar-benar memiliki kebutuhan evidence terbatas; jika diaktifkan, data dienkripsi, privat, subject-scoped, purpose-bound, dan tidak pernah memiliki public URL. Subsistem ini tidak digunakan untuk foto KTP, checkout, atau pencarian NIK pada NUN V1. Search, metadata read, dan file read merupakan permission terpisah; file read memerlukan fresh step-up, purpose/reason, dan audit. Hak Admin tidak otomatis memberikan akses ke Restricted Evidence.

Legal Hold dan Retention API hanya mengekspos pembacaan case/policy serta command Admin yang terotorisasi untuk membuat/menutup Legal Hold dan membuat/approve/retire policy. Semua command wajib scope check, reason/authority yang relevan, fresh MFA step-up, Idempotency-Key, dan AuditEvent atomik. `RetentionAssignment` dibuat hanya oleh trusted lifecycle service; tidak ada API untuk membuat, mengedit, menjadwalkan ulang, menjalankan, retry, atau menyelesaikan assignment secara manual. Claim/process/propagation worker berjalan sebagai internal workload consumer, bukan endpoint publik/Admin. Admin tidak dapat memicu DELETE/ANONYMIZE/ARCHIVE langsung. Worker hanya memproses assignment due dengan typed source dan composite policy/category/version provenance valid, serta mengunci/recheck Legal Hold pada destructive boundary dan setiap target eksternal.

Permission bersifat granular dan tidak diwariskan secara implisit. CMS Editor tidak otomatis memiliki Finance, Payment verification, participant PII, Restricted Evidence, atau Audit access. `payment.transaction.read` memberi akses metadata transaksi Midtrans yang diakui untuk audit Finance; permission ini tidak memberi hak mengubah transaksi atau mengakses binary bukti payout.

### 9.1 Batas lifecycle User dan MFA Admin

Status User hanya `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`; `DISABLED` terminal. Suspend/disable wajib mencabut semua session termasuk MFA_PENDING dalam transaksi yang sama dengan perubahan status dan AuditEvent. Reactivation hanya SUSPENDED→ACTIVE dan tidak memulihkan session lama. Self-suspend/self-disable ditolak. Invitation token hash-only, single-use, expiry-bound, dapat direvoke, dan tidak boleh muncul pada log/AuditEvent/plaintext Outbox. Penerimaan invitation mengonsumsi token, memasang password baru, memverifikasi email, dan mengaktifkan User secara atomik. Admin-assisted MFA reset bukan endpoint umum; tunggu policy verifikasi identitas, dual-control, notifikasi, dan enrollment ulang dari ZiroCraft.

### 9.2 Password recovery dan Owner bootstrap

Password reset bersifat self-service untuk User ACTIVE dengan email verified. Request selalu memberi response generik, reset token hash-only/single-use/expiry 15 menit, dan reset confirmation mengubah password + mencabut semua session + menulis AuditEvent secara atomik. Reset tidak mengubah MFA; user wajib menyelesaikan MFA pada login berikutnya. Password change memerlukan current password dan fresh TOTP step-up bila MFA enabled. Tidak ada Admin password reset endpoint.

First Owner dibuat hanya melalui one-time ZiroCraft deployment/bootstrap command, bukan public signup atau endpoint HTTP. Command memberi grant Owner fixed dari deployment role catalog, membuat invitation, dan mencatat BOOTSTRAP AuditEvent; password ditetapkan melalui invitation acceptance. Setelah aktivasi, hanya MFA enrollment/verification dan logout/session endpoints yang diizinkan sampai TOTP terverifikasi; privileged permission ditolak. Last privileged operator recovery memakai break-glass runbook dua-orang yang disetujui ZiroCraft; bukan bypass API. Runbook, tooling, dan dual-control evidence tetap production gate.
## 10. Idempotency dan konkurensi

Header `Idempotency-Key` wajib untuk mutasi yang membuat resource atau upload intent, mengubah revision/publikasi/relasi, membuat transaksi, mengubah status sensitif, mengalokasikan kapasitas, mengakui pembayaran, membuat payout, atau menjadwalkan side effect. Pengecualian hanya berlaku jika tabel kontrak secara eksplisit menandai `—`.

Server menyimpan scope operasi/pemanggil, key, hash payload kanonis, status/hasil, reference hasil, dan waktu. Key sama + payload sama mengembalikan hasil operasi pertama. Key sama + payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`. Hasil operasi tetap tunduk pada otorisasi; key tidak dapat digunakan untuk membaca resource milik aktor lain.

Idempotency tidak menggantikan constraint database. Unique business key, conditional update/row lock, canonical lock order, dan transaksi PostgreSQL tetap wajib untuk kapasitas, penerimaan Offer, payment stage, refund ceiling, reconciliation ceiling, dan Outbox claim.

## 11. Katalog permission minimum

Permission code berikut menjadi kontrak teknis yang dikelola ZiroCraft. Role-to-permission assignment adalah konfigurasi instalasi dan tidak ditetapkan oleh nama role di frontend.

- Identity: `identity.user.read`, `identity.user.invite`, `identity.user.manage`, `identity.session.revoke`, `identity.role.read`, `identity.role.manage`. MFA self-service is authorized by current-session ownership rather than staff RBAC grants; Admin-assisted MFA reset remains blocked pending a separate ZiroCraft security policy and is not a V1 API endpoint.
- CMS: `cms.team_member.read`, `cms.team_member.create`, `cms.team_member.update`, `cms.team_member.publish`, `cms.team_member.archive`, `cms.team_member.reorder`, `cms.page.read`, `cms.page.create`, `cms.page.update`, `cms.page.preview`, `cms.page.publish`, `cms.site_configuration.read`, `cms.site_configuration.manage`, `cms.navigation.read`, `cms.navigation.manage`, `cms.faq.read`, `cms.faq.manage`, `cms.gallery.read`, `cms.gallery.manage`, `cms.media.read`, `cms.media.upload`, `cms.media.manage`.
- Catalog/Pricing: `catalog.product.read`, `catalog.product.create`, `catalog.product.update`, `catalog.product.publish`, `catalog.product.media.read`, `catalog.product.media.upload`, `catalog.product.media.manage`, `catalog.destination.read`, `catalog.destination.manage`, `catalog.experience_category.read`, `catalog.experience_category.manage`, `catalog.itinerary.read`, `catalog.itinerary.manage`, `pricing.package.read`, `pricing.package.manage`, `pricing.meeting_point.read`, `pricing.meeting_point.manage`, `pricing.add_on.read`, `pricing.add_on.manage`.
- Scheduling/Booking: `scheduling.departure.read`, `scheduling.departure.create`, `scheduling.departure.update`, `scheduling.departure.meeting_point.manage`, `scheduling.departure.cancel`, `booking.read`, `booking.private_trip.read`, `booking.private_trip.offer`, `booking.private_trip.close`, `booking.cancellation.create`, `booking.cancellation.review`, `booking.reschedule.manage`.
- Payment NUN V1: `payment.obligation.read`, `payment.transaction.read`, `payment.allocation.read`, `payment.allocation.adjust`, `payment.exception.read`, `payment.exception.resolve`, `payment.exception.proof.read`, `payment.refund.read`, `payment.refund.create`, `payment.refund.approve`, `payment.refund.payout`, `payment.refund.payout.proof.read`, `payment.refund.payout.exception.read`, `payment.refund.payout.exception.manage`, `payment.refund.payout.exception.proof.read`. `payment.submission.*` is generic manual-payment extension only and is not granted for NUN V1 Midtrans.
- Finance: `finance.read`, `finance.expense_category.read`, `finance.expense_category.manage`, `finance.expense.read`, `finance.expense.create`, `finance.expense.void`, `finance.adjustment.read`, `finance.adjustment.create`, `finance.reconciliation.read`, `finance.reconciliation.create`, `finance.reconciliation.reverse`, `finance.report.read`, `finance.report.export`.
- Outbox/Notification: `outbox.read`, `outbox.replay`, `notification.delivery.read`, `notification.template.read`, `notification.template.manage`.
- Audit/Evidence/Retention: `audit.read`, `evidence.intake`, `legal_hold.read`, `legal_hold.manage`, `retention_policy.read`, `retention_policy.manage`.
- Sensitive data permissions harus dipisah: `participant.pii.read`, `participant.identity.read_full`, `evidence.restricted.search`, `evidence.restricted.metadata.read`, `evidence.restricted.file.read`, `evidence.disclose`. `evidence.intake` adalah capability internal service/use-case, bukan grant Admin untuk mencari atau membuka file.

## 12. Batas implementasi dan artefak lanjutan

Detail endpoint, payload, response, permission, dan error untuk CMS, Catalog, Pricing, dan Scheduling tersedia pada [Kontrak API Detail CMS/Catalog/Pricing/Scheduling V1](./api-contracts-cms-catalog-scheduling-v1.md). Kontrak Booking, Private Trip, Payment, Cancellation, dan Refund tersedia pada [Kontrak API Detail Booking & Payment V1](./api-contracts-booking-payment-v1.md). Kontrak Operations, Crew, Finance, Outbox, dan Audit tersedia pada [Kontrak API Detail Operations V1](./api-contracts-operations-finance-outbox-v1.md). Kontrak rinci tetap menjadi target untuk route yang belum tersedia pada `main`. Route dengan runtime terbatas yang sudah ada ditandai per bagian; subset yang terimplementasi tidak menjadikan seluruh kontrak domain implemented. Pada `main`, runtime CMS mencakup Page, Team Directory, dan subset Media CMS/Catalog; IAM-014 dan First Owner bootstrap juga telah tersedia setelah PR #137 di-merge. SiteConfiguration, navigasi, FAQ, Gallery, Catalog/Pricing/Scheduling penuh, Booking/checkout, dan Midtrans tetap belum memiliki runtime API lengkap.

- Status default endpoint adalah Rancangan. Pengecualian yang tersedia pada `main` mencakup endpoint Identity, IAM-014/First Owner bootstrap, CMS Page, Team Directory, subset CMS/Catalog Media, runtime subset Operations M2E, Finance M3E/M3F, serta PaymentException M3B/M3B2 sesuai kontrak detail dan controller aktual. SiteConfiguration, navigasi, FAQ, Gallery, Catalog/Pricing/Scheduling penuh, Booking/checkout, dan Payment provider Midtrans tetap rancangan karena route/runtime lengkapnya belum tersedia pada `main`.
- Implementasi endpoint harus menambahkan controller, DTO/schema validation, application use case, permission guard, OpenAPI operation, integration test, serta audit/idempotency sesuai matriks.
- Nama endpoint dan field hanya dapat diubah melalui perubahan kontrak terdokumentasi; frontend tidak boleh menebak dari nama tabel Prisma.
- OpenAPI machine-readable harus dihasilkan sebelum integrasi frontend dianggap contract-complete.
- Tidak ada keputusan bisnis terbuka yang saat ini memblokir desain sistem Core V1. Penanganan peserta dan remedy komersial jika TripExecution ABORTED setelah perjalanan dimulai merupakan SOP/internal NUN di luar workflow Core; Core hanya mencatat lifecycle ABORTED dan Departure History, tanpa refund/kompensasi/reschedule otomatis atau perubahan Booking, Payment, Refund, maupun CapacityAllocation. Unpaid remainingAmount peserta CANCELLED sebelum H-3 telah dikonfirmasi Owner pada 10 Desember 2026: dikeluarkan dari collectibleBalance, tidak dialihkan ke peserta lain, dan paid-share mengikuti refund policy snapshot. SLA refund publik hanya menjadi keputusan tambahan jika NUN ingin menjanjikan target waktu; kontak resmi, brand asset, dan dokumen merchant merupakan materi onboarding. Kapasitas peserta yang hangus tidak dilepas otomatis; penjualan kembali mengikuti keputusan operasional NUN dan tindakan Admin harus diaudit.


## Persyaratan pembayaran dan peserta yang telah dikonfirmasi klien

- Payment plan: FULL 100% atau DEPOSIT_AND_BALANCE dengan satu pembayaran DP agregat tingkat Booking tepat 50% dari total Booking, lalu satu kali pelunasan collectibleBalance peserta ACTIVE setelah lifecycle peserta diterapkan. Semua produk Open Trip dan Private Trip mendukung DP. Tidak ada PaymentObligation atau transaksi provider individual per peserta. Namun setiap transaksi agregat terverifikasi dialokasikan secara internal melalui ledger immutable per peserta; paid-share, remaining, refund ceiling, dan forfeiture dihitung dari ledger. Ledger tidak mencatat atau menebak siapa yang mengirim dana.
- Batas pelunasan: paling lambat H-3 sebelum Departure.
- Provider pembayaran V1 yang dipilih adalah Midtrans untuk metode QRIS, Virtual Account, dan e-Wallet. Onboarding merchant, credential, konfigurasi webhook, serta pengujian settlement/reconciliation tetap menjadi dependensi engineering; metode tidak boleh dinyatakan aktif sebelum integrasi diverifikasi.
- Admin dapat merekonsiliasi dana yang benar-benar diterima secara manual setelah memeriksa mutasi rekening/catatan provider; bukti yang diunggah saja bukan transaksi yang diakui.
- Data Booker terpisah dari `participants[]`. Website checkout menampilkan form per peserta dalam sesi yang sama; Booker dapat mengisi seluruhnya dan memberikan satu attestation pada checkout. Jangan membuat konfirmasi individual, alur token/link intake terpisah atau OTP.
- Booking menjadi CONFIRMED setelah pembayaran awal agregat tingkat Booking yang dipilih sebesar 50% dari total Booking, atau pembayaran FULL 100%, berhasil diverifikasi. Transisi ini dijalankan sistem. Peserta pada Booking terkonfirmasi menjadi eligible untuk manifest Departure; tidak ada attendance record atau workflow registrasi Operations.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md).


### Finance proof read resolution — archive-transparent API contract

The existing proof read endpoints remain the only client-facing read surface for Finance evidence: PaymentException return-funds attempt proof, RefundPayout proof, RefundPayoutException proof, and Expense attachment. Each endpoint requires its existing source-specific permission, exact source scope, fresh MFA step-up, purpose/reason, and AuditEvent. No archive-specific endpoint or archive locator is exposed. Each endpoint resolves the source MediaAsset ID from its typed Finance source row, then internally reads either the original pinned MediaAsset object or its VERIFIED FinanceEvidenceArchive representation when the original binary has been tombstoned. The response shape, source scope, and existing permission remain unchanged. A missing, unverified, mismatched, or quarantined archive returns a controlled unavailable/conflict response and alert; it must never fall back to an unverified object, broaden scope, or reveal storage key/archive locator.

Every Finance proof binary read, including GET /admin/finance/expenses/{expenseId}/attachment, requires the existing source-specific permission, exact source resource scope, fresh MFA step-up, explicit purpose/reason, and an atomic AuditEvent. Audit records only opaque MediaAsset/archive references, source type, resolution path (LIVE_OBJECT or VERIFIED_ARCHIVE), actor, reason reference, and outcome; no binary, storage key, signed URL, NIK, or other PII. The service issues only a short-lived private read response/access mechanism; no permanent/public URL. Archive and original object are never directly addressable by client-supplied storage identifiers.


### MediaAsset lifecycle gate — API-wide invariant

Every API command that completes an upload, attaches/claims an asset, changes visibility, publishes a revision that references media, or creates/changes a Finance proof reference must execute the owning aggregate/attempt → MediaAssetUploadIntent (when applicable) → MediaAsset lock order in one database transaction. Recheck purpose, installation/tenant, target binding, scan state, and the asset-wide lifecycle fields under the MediaAsset row lock. Reject association/claim/publication/promotion when `storage_delete_reserved_at IS NOT NULL`, `storage_delete_started_at IS NOT NULL`, or `storage_deleted_at IS NOT NULL`; do not clear or reset these fields through any API. A stale request must not attach an asset after a reservation wins.

Upload completion pins and verifies the exact object version outside the DB transaction, then locks intent → MediaAsset and rejects any reservation/start/tombstone before AUTHORIZED → UPLOADED. Repeated completion is idempotent only for the same pinned version/checksum. CMS/Catalog list/detail responses expose safe metadata only and never storage keys, object versions, archive locators, or private object URLs; tombstoned, DELETING, or reserved assets are not attachable or publishable. Public delivery additionally requires `storage_delete_reserved_at`, `storage_delete_started_at`, and `storage_deleted_at` all NULL, alongside the existing purpose/visibility/CLEAN/published-revision gates. MakeMediaPublic must reject a reserved/started/tombstoned asset and must not confuse or clear the separate `public_delivery_blocked_at` scanner latch.

Finance proof reads remain source-scoped. Before delete-start, the source may resolve only to its exact pinned live object while that object remains available. Once `storage_delete_started_at` is set, the resolver may serve only a VERIFIED archive generation matching the same MediaAsset and pinned source version; if no such archive is available or verified, return controlled unavailable/conflict and alert. A reservation alone does not authorize an archive read. After `storage_deleted_at`, live-object fallback is forbidden. Existing proof endpoints, permissions, fresh MFA, purpose/reason, and AuditEvent remain mandatory; no archive endpoint is added.

## Consumer needs, integration qualities, dan API acceptance

<!-- consolidated-source: docs/api/api-and-integration-requirements.md -->

> Dipindahkan dari `docs/api/api-and-integration-requirements.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Kebutuhan API dan Integrasi

> Status: Kebutuhan API tingkat produk. Daftar operasi, kontrak request/response, permission, idempotency, dan error lintas domain dirinci pada [Kontrak API V1](api-contracts-v1.md). Dokumen ini tetap menjadi sumber kebutuhan dan prinsip; endpoint yang berstatus rancangan tidak boleh dianggap telah diimplementasikan.

### 1. Tujuan
Backend adalah sumber kebenaran data, aturan bisnis, otorisasi, status, dan kapasitas. Website publik serta portal admin merupakan aplikasi frontend terpisah yang mengonsumsi API. Kontrak harus memungkinkan frontend dibangun tanpa menebak struktur data.

### 2. Konsumen API

Untuk deployment NUN ADVENTURE, origin target adalah website publik `https://nunadventure.com`, Admin Dashboard `https://admin.nunadventure.com`, dan API `https://api.nunadventure.com`. Domain/origin merupakan konfigurasi per instalasi klien, bukan nilai hardcode pada ZiroCraft Core. Website publik dan Admin Dashboard adalah frontend terpisah yang menggunakan API dengan kontrak akses berbeda. Finance merupakan modul domain di dalam Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1 dan bukan bagian dari CMS. Detail topologi dan batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/backend-system-architecture.md).

| Konsumen | Kebutuhan |
|---|---|
| Website publik | Konten terbit, katalog, detail, jadwal, ketersediaan, pemesanan tamu, pembayaran Midtrans, pemeriksaan status |
| Portal admin | Autentikasi, dashboard, katalog, jadwal, pemesanan, pembayaran, operasional, kru, Finance, CMS, dan staff identity lifecycle |
| Layanan email | Pemberitahuan berdasarkan kejadian |
| Penyimpanan media | Berkas publik dan privat dengan kontrol akses |
| Penyedia pembayaran | Midtrans untuk pembayaran otomatis NUN V1; metode yang ditampilkan mengikuti aktivasi merchant, dan webhook/rekonsiliasi mengikuti kontrak Payment |

Portal Admin identity/session dan staff lifecycle frontend mengikuti [Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1](../implementation/frontend-integration-specification.md); spesifikasi tersebut tidak mengubah status route target menjadi implemented.

### 3. Prinsip API
1. Versi awal menggunakan prefix /api/v1.
2. Format utama JSON UTF-8.
3. Tanggal/waktu memakai ISO 8601 dan zona waktu bisnis ditetapkan eksplisit.
4. Uang memakai representasi desimal aman dan kode mata uang; hindari floating point.
5. Daftar data mendukung paginasi dan batas ukuran halaman.
6. Filter dan pengurutan hanya menerima parameter yang diizinkan.
7. Kesalahan memiliki bentuk konsisten dan tidak membocorkan detail internal.
8. Setiap permintaan memiliki request/correlation ID.
9. Mutasi kritis mendukung idempotensi atau perlindungan terhadap permintaan berulang.
10. Kontrak didokumentasikan dengan OpenAPI dan contoh request/response.
11. Perubahan kompatibel ditambahkan terkendali; perubahan pemutus kompatibilitas memerlukan strategi versi/migrasi.
12. API publik tidak mengekspos data pribadi peserta, data internal, konten draf, atau rahasia.

### 4. Kelompok kemampuan endpoint

Nama kelompok di bawah bukan janji bahwa seluruh path sudah final.

#### Publik dan CMS
- Membaca navigasi, halaman statis, FAQ, galeri, metadata SEO, dan direktori/detail profil Tim/Pemandu yang telah terbit. Team Directory menggunakan aggregate CMS tersendiri `TeamMemberProfile` beserta revision/media lifecycle; bukan field bebas pada template Page. Article bukan bagian CMS V1.
- Membaca daftar/detail destinasi dan perjalanan berdasarkan slug.
- Membaca kategori pengalaman dan jadwal tersedia.
- Mengirim formulir kontak bila diaktifkan.
- Memulai dan memeriksa pembayaran melalui integrasi Midtrans sesuai instruksi server; tidak ada unggah bukti transfer pelanggan pada NUN V1.

#### Katalog, harga, dan jadwal
- Mengelola destinasi, produk, kategori pengalaman, fasilitas, persyaratan, dan itinerary.
- Mengelola paket dan aturan harga.
- Mengelola jadwal, kapasitas, status keberangkatan, dan titik kumpul.
- Memeriksa ketersediaan tanpa menganggap pemeriksaan awal sebagai reservasi permanen.

#### Pemesanan
- Membuat pemesanan tamu.
- Membaca ringkasan pemesanan melalui verifikasi aman.
- Mengelola peserta, pembatalan, dan pengecualian.
- Mengakses daftar pemesanan melalui portal admin sesuai izin.
- Mengalokasikan/melepas kapasitas hanya melalui operasi resmi.

#### Pembayaran
- Membaca tagihan dan instruksi pembayaran.
- Memproses notifikasi/webhook Midtrans dan rekonsiliasi status melalui Get Status API.
- Mencatat pembayaran FULL/DP dan pelunasan, penolakan, serta refund sesuai kebijakan.
- Mencatat receipt underpayment, overpayment, late payment, atau nominal tidak cocok sebagai PaymentException sampai rekonsiliasi yang sah; receipt tidak otomatis menjadi PaymentTransaction atau mengonfirmasi Booking.
- Mengalokasikan setiap PaymentTransaction agregat terverifikasi ke peserta melalui ledger internal immutable untuk menghitung paid-share, saldo, refund, dan forfeiture tanpa mengidentifikasi pengirim dana.
- Menyediakan fakta pembayaran untuk dikonsumsi Finance.

#### Operasional dan kru
- Membaca Departure dan manifest peserta sesuai izin. Kehadiran fisik dan koordinasi peserta tetap proses operasional NUN di luar Core.
- Mengelola TripExecution, checklist ON_TRIP/POST_TRIP, catatan operasional, CrewProfile, dan roster kru sederhana per Departure. Panduan packing peserta tetap konten editorial CMS; tidak ada PRE_TRIP readiness workflow atau planned-crew confirmation/handoff.

#### Finance
- Membaca ringkasan transaksi/pembayaran yang diakui.
- Membuat dan mengubah entri biaya sesuai izin.
- Membaca laporan per periode/kategori.
- Membuat penyesuaian dengan alasan dan audit.
- Melakukan rekonsiliasi sesuai permission.
- Tidak mengubah status pemesanan, keputusan verifikasi, atau fakta pembayaran secara langsung.
- Permission Finance terpisah dari permission CMS; hak mengelola konten tidak memberikan akses Finance secara implisit.

#### Identitas, administrasi, dan audit
- Login, logout, pengelolaan sesi, dan identitas pengguna.
- Pengelolaan pengguna, peran, dan izin.
- Aktivasi awal Owner.
- MFA untuk tindakan sensitif.
- Membaca audit dan mengelola konfigurasi sesuai kewenangan.

### 5. Spesifikasi minimum setiap operasi
Setiap endpoint harus mendokumentasikan:
- Metode dan path.
- Tujuan serta aktor yang diizinkan.
- Path, query, dan header.
- Skema body serta field wajib/opsional.
- Validasi dan kebijakan bisnis.
- Prasyarat status.
- Contoh respons berhasil dan kesalahan.
- Efek samping dan batas transaksi.
- Idempotensi dan perilaku konkurensi.
- Keamanan, data pribadi, dan audit.

Contoh request dan response Booking yang bersifat otoritatif berada pada [Kontrak API Detail Booking, Private Trip, Payment, Cancellation, dan Refund](api-contracts-booking-payment-v1.md). Gunakan nama resource dan field dari kontrak tersebut; jangan mempertahankan contoh konseptual lama sebagai kontrak alternatif.

### 6. Standar kesalahan
Kategori minimum:
- Validasi tidak sah.
- Tidak terautentikasi.
- Tidak memiliki izin.
- Sumber daya tidak ditemukan/tidak dipublikasikan.
- Konflik status.
- Kapasitas tidak mencukupi.
- Idempotency key dipakai ulang dengan isi berbeda.
- Batas permintaan terlampaui.
- Berkas tidak didukung atau terlalu besar.
- Kegagalan internal.

Respons memuat kode mesin stabil, pesan aman, detail field bila relevan, dan request ID. Jangan mengembalikan stack trace, query, rahasia, atau data pribadi yang tidak perlu.

### 7. Keamanan API
- Semua endpoint admin memerlukan autentikasi dan pemeriksaan izin backend.
- Endpoint publik menerapkan validasi, pembatasan laju, dan proteksi penyalahgunaan.
- Pemeriksaan status pesanan tidak boleh mengandalkan kode yang mudah ditebak sebagai satu-satunya rahasia.
- Media Finance yang aktif pada NUN V1 (bukti payout refund dan lampiran biaya) disimpan privat, diperiksa tipe/ukuran, diberi nama aman, dan tidak disajikan sebagai berkas publik. Customer payment-proof upload/PAYMENT_PROOF tidak aktif pada jalur Midtrans NUN V1; PAYMENT_PROOF tetap hanya ekstensi generic untuk instalasi yang kelak mengaktifkan pembayaran manual.
- Mutasi cookie-authenticated/capability memakai `X-CSRF-Token` yang terikat pada cookie authority + exact Origin/Referer. Token issuance, bootstrap origin-only, MFA_PENDING rotation, PublicBooking checkout, dan PrivateTripRequest recovery ditetapkan pada Authentication/Authorization API dan Identity Security Specification; secret HMAC CSRF per instalasi disimpan di secret manager. CORS, SameSite, dan Fetch Metadata tidak menggantikan CSRF.
- Status implementasi `main`: Origin policy middleware berlaku pada mutasi HTTP, tetapi synchronizer-token coverage hanya terpasang pada route tertentu. `CsrfGuard` belum dipasang pada mutasi CrewProfile/CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException; tidak ditemukan global CSRF `APP_GUARD`. CMS Page, Team Directory, CMS/Catalog Media, IAM-014 role grant/revoke, Finance Reconciliation, dan RefundPayoutException memasang guard; route-level tests belum merata. Karena itu prinsip di atas adalah persyaratan kontrak, bukan klaim bahwa seluruh mutasi cookie-authenticated di `main` telah memenuhinya. Coverage route dan test harus ditutup sebelum klaim keamanan API penuh.
- Audit tidak menyimpan kata sandi, token, atau rahasia.
- Data peserta dibatasi sesuai kebutuhan dan kebijakan retensi.

### 8. Integrasi
- Frontend hanya mengakses API, bukan basis data.
- Notifikasi dipicu setelah kejadian domain berhasil dikomit.
- Gangguan email tidak membatalkan pemesanan yang sudah tersimpan.
- Midtrans adalah provider terpilih untuk NUN V1; integrasi otomatis termasuk scope pembangunan. Aktivasi metode pembayaran bergantung pada verifikasi merchant dan konfigurasi akun NUN; jangan menganggap seluruh metode/refund otomatis tersedia sebelum provider mengaktifkannya. Webhook Midtrans harus memverifikasi signature/authenticity, order/reference, timestamp, status, amount, currency, idempotensi, dan replay protection.
- Finance mengonsumsi fakta pembayaran otoritatif.
- Integrasi eksternal memiliki timeout, retry aman, pencatatan kegagalan, dan pengelolaan rahasia.

### 9. Artefak kontrak dan implementasi
1. [Kontrak API V1](api-contracts-v1.md) menetapkan katalog endpoint, aktor/permission, request/response inti, error, dan idempotency lintas domain.
2. OpenAPI machine-readable harus dibuat dari kontrak tersebut dan dijaga sinkron dengan controller/DTO aktual.
3. Matriks endpoint terhadap role/permission harus diverifikasi terhadap permission catalog dan authorization tests.
4. Contoh payload sukses/gagal, kamus data, aturan validasi, event/outbox, autentikasi frontend, unggah/akses media, versi, dan contract tests harus dilengkapi pada implementasi masing-masing domain.
5. [Kontrak autentikasi dan otorisasi Admin API](authentication-and-authorization.md) menjadi kontrak khusus identity/session; status implementasinya tetap mengikuti branch `main`, bukan PR terbuka.

### 10. Kriteria penerimaan
Frontend tidak menebak field, status, error, atau izin. Setiap endpoint yang diserahkan memiliki kontrak, contoh, aturan otorisasi, dan pengujian yang dapat dijalankan.

### Penyelarasan kebijakan peserta dan pembayaran

Checkout Booking diselesaikan pada website publik NUN. Form checkout mengumpulkan Data Pemesan dan satu form individual untuk setiap peserta dalam sesi yang sama; request Booking membawa `participantCount` dan `participants[]`, dengan satu object peserta yang divalidasi secara independen untuk setiap orang. Website tidak menerbitkan link intake peserta, token, OTP, atau undangan reissue terpisah. Field wajib tercatat pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md).

Pembayaran mendukung FULL 100% atau satu DP awal tepat 50%, kemudian satu pelunasan seluruh sisa; semua produk Open Trip dan Private Trip mendukung DP. Pembayaran provider tetap diagregasi melalui satu PaymentObligation per Booking. Setiap transaksi agregat yang terverifikasi dialokasikan secara internal ke peserta melalui ledger immutable berdasarkan price snapshot dan tahap pembayaran; ledger bukan transaksi provider individual dan tidak mencatat siapa yang mengirim dana. Paid-share, saldo, refund, dan forfeiture dihitung per peserta. Tenggat pelunasan H-3; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang telah dibayar hangus tanpa refund. Metode target adalah QRIS, Virtual Account, dan e-Wallet melalui integrasi Midtrans; integrasi otomatis termasuk harga pembangunan, sedangkan biaya transaksi provider ditanggung NUN. Akun merchant Midtrans belum dimiliki NUN; pendaftaran menggunakan dokumen Owner dan rekening settlement atas nama Owner. Domain/hosting di luar harga pembangunan Rp7.800.000. Booking CONFIRMED setelah DP agregat tepat 50% atau FULL 100% diverifikasi. Instruksi awal FULL/DEPOSIT berlaku 15 menit; late payment masuk rekonsiliasi tanpa auto-reactivation. Refund peserta mengikuti kebijakan Tigadewa yang telah ditetapkan. Masa berlaku instruksi BALANCE merupakan desain engineering dan tidak mewarisi expiry 15 menit.

> **Koreksi kontrak:** contoh request lama yang hanya mengirim `participantCount` lalu membuat token-intake slots sudah tidak berlaku. Gunakan `participants[]` pada checkout website, satu object per peserta. Satu Booker boleh mengisi seluruh object dan memberikan satu Booker-level attestation pada checkout; tidak ada konfirmasi individual peserta. Jangan mengimplementasikan participant invitation link, token, OTP, atau endpoint intake terpisah.

### Integrasi payment gateway Midtrans — NUN ADVENTURE V1

#### Kepemilikan akun dan onboarding merchant
- Midtrans menjadi gateway otomatis yang diintegrasikan ZiroCraft pada V1. Biaya pembangunan integrasi termasuk dalam harga proyek yang disepakati; biaya transaksi/provider menjadi tanggungan NUN.
- Akun merchant belum dimiliki NUN. Pendaftaran dan verifikasi merchant menggunakan identitas serta dokumen legalitas Owner/usaha NUN. Rekening settlement terdaftar atas nama Owner.
- Kredensial merchant (Server Key, Client Key, dan kredensial lain yang diberikan provider) hanya disimpan pada secret manager/environment server yang sesuai. Jangan pernah menyimpan secret pada frontend, repository, log, database bisnis, atau dokumen yang dibagikan.
- Aktivasi metode pembayaran mengikuti status verifikasi dan konfigurasi akun merchant NUN. Sistem tidak boleh mengiklankan atau menampilkan metode yang belum diaktifkan pada akun merchant.
- Domain dan hosting dibeli/dibayar terpisah oleh NUN dan bukan bagian harga pembangunan Rp7.800.000.

#### Alur integrasi
1. Booking dan PaymentObligation dibuat lebih dahulu dalam transaksi database internal.
2. Setelah commit, Outbox memicu pembuatan payment instruction melalui adapter Midtrans. Jangan memanggil Midtrans di dalam transaksi Booking.
3. Adapter mengirim reference internal yang unik, amount yang dihitung server, payment stage (`FULL`, `DEPOSIT`, `BALANCE`), expiry yang sesuai, dan metadata minimum yang tidak memuat NIK/PII peserta.
4. Simpan identifier transaksi/order Midtrans dan respons instruksi yang aman. Instruksi pembayaran ditampilkan pada halaman Booking di website NUN.
5. Status pembayaran hanya berubah setelah callback/webhook tervalidasi atau rekonsiliasi manual yang didukung bukti independen dari dashboard/rekening.
6. Webhook wajib memvalidasi signature/authenticity sesuai mekanisme Midtrans, memeriksa timestamp/status/order/amount/currency, menerapkan idempotency dan replay protection, serta mencocokkan PaymentObligation/PaymentInstruction internal.
7. Callback duplikat, out-of-order, terlambat, nominal tidak cocok, atau order yang sudah expired masuk rekonsiliasi/exception; webhook tidak boleh langsung mengubah Booking menjadi CONFIRMED tanpa validasi seluruh invariant internal.
8. Simpan raw provider payload hanya jika benar-benar diperlukan untuk audit/rekonsiliasi dan setelah redaksi field sensitif; jangan menyimpan credential atau PII peserta yang tidak diperlukan.

#### Status dan rekonsiliasi
- Status provider dipetakan ke state internal melalui adapter; jangan menyamakan status mentah provider dengan status Booking atau PaymentObligation.
- DP tepat 50% yang berhasil diverifikasi mengonfirmasi Booking; FULL 100% juga mengonfirmasi Booking.
- Pelunasan BALANCE tetap berlaku sampai H-3. Instruksi BALANCE tidak mewarisi expiry 15 menit yang hanya berlaku untuk instruksi awal FULL/DEPOSIT.
- Pembayaran yang terjadi setelah expiry tidak mengaktifkan Booking kembali otomatis. Transaksi yang ambigu/terlambat masuk antrean rekonsiliasi Admin.
- Satu Booking tetap memiliki satu PaymentObligation agregat dan transaksi provider tidak dibuat per peserta. Setiap transaksi agregat yang terverifikasi dialokasikan ke peserta melalui ledger internal immutable berdasarkan price snapshot dan tahap pembayaran. Ledger ini menjadi dasar perhitungan paid-share, saldo, refund, dan forfeiture per peserta; bukan transaksi provider individual.

#### Refund melalui Midtrans
- Refund otomatis hanya digunakan bila metode pembayaran dan transaksi sumber didukung oleh kemampuan refund Midtrans yang aktif pada akun merchant NUN.
- Jika metode tidak mendukung refund API atau provider mengharuskan proses merchant manual, Admin melakukan pengembalian dana melalui kanal yang sah dan mencatat payout reference, nominal, waktu, aktor, dan bukti REFUND_PROOF.
- Jangan menjanjikan seluruh metode pembayaran mendukung refund otomatis. Refund approval, provider refund request, payout attempt, dan payout sukses tetap merupakan fakta terpisah.
- Partial refund didukung sesuai policy Tigadewa. Satu Refund yang disetujui memiliki satu payout sukses; multiple successful payout untuk satu Refund tidak diaktifkan.

#### Kriteria penerimaan integrasi
- Sandbox dapat membuat instruksi FULL, DEPOSIT, dan BALANCE dengan amount serta reference yang tepat.
- Webhook signature invalid, replay, duplicate, out-of-order, amount mismatch, currency mismatch, dan callback terlambat ditolak atau diarahkan ke exception yang dapat diaudit.
- Pembayaran hanya diakui satu kali dan tidak pernah berdasarkan redirect/browser response.
- Production activation memerlukan akun merchant NUN yang lolos verifikasi, metode yang aktif, secret provisioning, webhook URL terdaftar, dan pengujian end-to-end.
- Kegagalan Midtrans tidak boleh meninggalkan Booking/PaymentInstruction internal dalam state yang tidak dapat direkonsiliasi.
