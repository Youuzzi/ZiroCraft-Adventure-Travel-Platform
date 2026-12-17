# Kontrak API V1

> Status: dokumen induk kontrak API lintas domain. Dokumen ini menetapkan standar transport, envelope, error, idempotency, dan aturan konsistensi API. Daftar endpoint, DTO, permission per operasi, domain error, callback, dan alur integrasi rinci hanya memiliki satu pemilik pada appendix domain. Status implementasi selalu merujuk pada bukti di `main`, bukan pada keberadaan kontrak desain.

## 1. Tujuan dan batas kontrak

API V1 menjadi batas integrasi antara website publik, Admin Dashboard, dan backend modular monolith pada satu instalasi klien. API tidak menjadi sumber kebenaran kedua untuk keputusan bisnis atau domain model.

- D2 `business-workflows.md` dan register keputusan adalah sumber kebijakan bisnis NUN.
- D3 `domain-model-and-data-ownership.md` adalah sumber aggregate, entity, state, ownership, dan invariant domain.
- D4 `postgresql-data-dictionary.md` dan DDL appendix adalah sumber struktur fisik database.
- D5 ini adalah sumber standar transport lintas domain; appendix domain adalah sumber route dan DTO rinci.
- D8 adalah sumber kebijakan security, privacy, authorization, dan permission enforcement.
- D9 adalah sumber perilaku runtime/integrasi operasional; D10 adalah sumber acceptance dan test evidence.

Base path API adalah `/api/v1`. Endpoint yang tidak ditampilkan pada appendix domain tidak boleh ditebak atau dibuat berdasarkan nama tabel.

## 2. Konvensi umum

- Format request/response: JSON UTF-8; nama field menggunakan `camelCase`.
- Identifier internal: UUID string. Business reference seperti `bookingReference` bukan primary key dan bukan bukti otorisasi.
- Timestamp: ISO 8601 dengan offset; persistence dan response dinormalisasi ke UTC.
- Nominal uang: decimal string, bukan floating point, selalu disertai `currency` ISO 4217.
- List: `page` mulai dari 1, `pageSize` default 20 dan maksimum 100; `sort` serta filter hanya menerima allowlist per endpoint.
- Setiap response memiliki `requestId`; server menerima atau menerbitkan correlation ID untuk observability.
- Resource privat hanya dapat dibaca setelah authentication, permission, dan resource ownership/context check.
- Public API hanya mengembalikan published content dan katalog yang memang boleh dipublikasikan.
- Frontend tidak mengirim total harga, kapasitas tersedia, payment status, refund amount, atau keputusan state sebagai sumber kebenaran. Backend menghitung dan memvalidasi ulang.
- Snapshot transaksi tidak berubah mengikuti perubahan master data setelah transaksi dibuat.

## 3. Response envelope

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

## 4. Error envelope dan HTTP semantics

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
| 413 | `PAYLOAD_TOO_LARGE` | Upload/request terlalu besar |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Tipe berkas tidak didukung |
| 422 | `BUSINESS_RULE_VIOLATION` | Format valid tetapi melanggar invariant bisnis/domain |
| 429 | `RATE_LIMITED` | Batas permintaan tercapai |
| 500 | `INTERNAL_ERROR` | Kesalahan internal tanpa detail implementasi |

Appendix domain dapat menambahkan error code yang spesifik, tetapi tidak boleh mengubah semantics umum di atas.

## 5. Authentication dan request security

- Admin Dashboard menggunakan first-party session cookie yang aman; bearer session token tidak disimpan di localStorage.
- Cookie session harus HttpOnly, Secure pada HTTPS, dan SameSite sesuai konfigurasi deployment.
- Mutasi cookie-authenticated wajib memakai synchronizer CSRF token yang terikat pada cookie authority dan exact Origin/Referer policy.
- Response yang menerbitkan token, memuat PII, atau menampilkan resource privat menggunakan `Cache-Control: no-store`.
- Public cookie-capability flow harus memiliki origin validation, anti-abuse/rate limit, token binding, expiry, revocation, dan no-store sesuai kontrak domain.
- Invitation acceptance dan password reset adalah token-bound bootstrap flow, bukan session-cookie flow.
- Authentication endpoints dan detail synchronizer token ditetapkan pada [Kontrak Autentikasi dan Otorisasi Admin API](./authentication-and-authorization.md); security control dan authorization policy kanonis berada pada D8.
- CSRF coverage pada `main` belum merata untuk seluruh cookie-authenticated mutation. Temuan route-specific dan controller yang belum memasang `CsrfGuard` tetap dicatat pada appendix Operations/Finance dan D8; keberadaan global Origin middleware bukan bukti synchronizer-token CSRF sudah diterapkan.

## 6. Idempotency dan konkurensi

Header `Idempotency-Key` wajib untuk mutasi yang membuat resource/upload intent, mengubah revision/publikasi/relasi, membuat transaksi, mengubah status sensitif, mengalokasikan kapasitas, mengakui pembayaran, membuat payout, atau menjadwalkan side effect. Pengecualian hanya berlaku jika kontrak operasi secara eksplisit menyatakan tidak diperlukan.

- Key terikat pada scope operasi/pemanggil dan hash payload kanonis.
- Key sama + payload sama mengembalikan hasil operasi pertama.
- Key sama + payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`.
- Hasil idempotency tetap tunduk pada otorisasi; key tidak dapat digunakan untuk membaca resource milik aktor lain.
- Idempotency tidak menggantikan database constraint, unique business key, conditional update/row lock, canonical lock order, atau transaksi PostgreSQL.
- `expectedRevisionId`, `expectedUpdatedAt`, dan `expectedVersion` tetap wajib ketika disyaratkan; idempotency tidak menggantikan optimistic concurrency.
- Retry, replay, callback, dan provider event harus mempertahankan satu hasil domain yang konsisten dan dapat diaudit.

Detail lock order, transaction boundary, dan concurrency invariant dimiliki D3 serta transaction appendix; detail per operasi tetap pada appendix domain.

## 7. Struktur appendix kontrak domain

| Appendix | Cakupan otoritatif |
|---|---|
| [Booking, Private Trip, Payment, Cancellation, dan Refund](./api-contracts-booking-payment-v1.md) | Checkout context, Booker/participant payload, Booking, Private Trip Request/Offer, PaymentObligation, Midtrans contract, payment exception, cancellation, reschedule, refund, payout, dan akses data sensitif terkait transaksi. |
| [CMS, Catalog, Pricing, dan Scheduling](./api-contracts-cms-catalog-scheduling-v1.md) | CMS Page/SiteConfiguration, Navigation/FAQ/Gallery, Team Directory, Media API, Destination/TravelProduct, package, Meeting Point, add-on, itinerary, Departure, dan availability. |
| [Operations, Crew, Finance, Outbox, dan Audit](./api-contracts-operations-finance-outbox-v1.md) | Manifest, TripExecution/checklist, CrewProfile/CrewRoster, Departure History, Finance, reconciliation, Outbox/Notification, AuditEvent, Restricted Evidence, Legal Hold, dan retention API. |
| [Authentication dan Authorization](./authentication-and-authorization.md) | Login/session, MFA, invitation/password reset, endpoint IAM yang tersedia, CSRF contract, authorization coverage, dan security production gates. |

Setiap operasi hanya boleh memiliki satu definisi kanonis pada appendix pemiliknya. Parent ini tidak menyalin kembali daftar route atau DTO dari appendix.

## 8. Standar minimum setiap operasi

Setiap operasi pada appendix domain harus menjelaskan, sesuai relevansi:

1. HTTP method dan path.
2. Status kontrak: tersedia pada `main`, target, deferred, atau environment-dependent.
3. Authentication/capability context dan permission.
4. Request headers, path/query parameter, dan request DTO.
5. Response DTO/envelope serta cache policy.
6. Validation, domain invariant, dan error code.
7. Idempotency, optimistic concurrency, dan replay behavior.
8. Transactional side effect, event/outbox, dan ownership domain.
9. PII/data exposure boundary dan audit requirement.
10. Acceptance/test reference pada D10.

Nama route, field, enum, permission identifier, dan test ID dipertahankan persis. Perubahan kontrak harus dilakukan pada appendix pemilik, lalu ringkasan parent diperbarui bila standar lintas domain ikut berubah.

## 9. Status implementasi dan batas klaim

Status implementasi API dinilai per operasi terhadap baseline `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` (18 Desember 2026), bukan terhadap keberadaan kontrak pada branch dokumentasi. Kontrak desain bukan bukti controller, DTO, permission guard, OpenAPI, integration test, atau workflow siap dipakai.

- Pada `main`, bukti runtime yang sudah tersedia mencakup Identity/MFA dan invitation/password reset sesuai cakupan yang tercatat pada appendix Auth; IAM-014/First Owner bootstrap; CMS Page dan Team Directory; subset CMS/Catalog Media; subset Operations/Crew/Finance; PaymentException dan RefundPayoutException.
- SiteConfiguration, navigation, FAQ, Gallery, Catalog/Pricing/Scheduling penuh, Booking/checkout, serta integrasi payment provider Midtrans tetap target contract sampai seluruh route/runtime masing-masing dibuktikan.
- Implementasi route membutuhkan controller, DTO/schema validation, application use case, permission guard, OpenAPI operation, integration test, dan audit/idempotency sesuai kebutuhan operasi.
- OpenAPI machine-readable harus dihasilkan dan diverifikasi sebelum integrasi frontend dinyatakan contract-complete.
- Exact file/test/CI evidence dan gap route-level dicatat pada appendix domain dan D10. Status kerja, PR, commit, CI, dan tanggal verifikasi terkini dicatat pada tracker T.

## 10. Referensi keputusan dan batas domain

Kebijakan bisnis NUN yang telah dikonfirmasi—termasuk DP 50% atau FULL 100%, Midtrans sebagai arah pembayaran otomatis V1, refund/reschedule, H-3, alokasi pembayaran peserta, WNI-only, tidak ada foto KTP, dan SOP Departure ABORTED—bersumber pada D2. Kontrak API menerjemahkan keputusan tersebut ke request, response, authorization, dan invariant transport; dokumen ini tidak membuka kembali keputusan yang telah CLOSED.

Core tidak menambahkan workflow komersial otomatis untuk remedy setelah TripExecution ABORTED. Core mencatat lifecycle ABORTED dan Departure History; penanganan peserta tetap SOP/internal NUN tanpa side effect otomatis terhadap Booking, Payment, Refund, atau CapacityAllocation.

Kapasitas peserta yang hangus tidak dilepas otomatis. Penjualan kembali mengikuti keputusan operasional NUN dan tindakan Admin harus diaudit. Detail collectible balance dan refund policy mengikuti keputusan D2 serta snapshot transaksi; jangan menghitung ulang policy pada frontend.
