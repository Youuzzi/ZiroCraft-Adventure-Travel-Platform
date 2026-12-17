# Kontrak API Detail V1 — Booking, Private Trip, Pembayaran, Pembatalan, dan Refund

> Status: kontrak desain Booking, Private Trip, Payment, Cancellation, dan Refund. Sebagian persistence M1A–M3B2/M2A tersedia pada `main`, termasuk runtime terbatas untuk PaymentException dan RefundPayoutException; hal itu tidak berarti alur Booking/checkout atau integrasi Midtrans tersedia. Status setiap bagian mengikuti bukti implementasi yang dinyatakan eksplisit di dokumen ini. Nominal dikirim sebagai decimal string; backend adalah sumber kebenaran harga dan kewajiban pembayaran.

## 1. Aturan umum

- Mutasi public wajib `Idempotency-Key`; key terikat scope dan hash payload. Key sama + payload sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan conflict.
- Mutasi Admin yang pada [Kontrak API V1](./api-contracts-v1.md) ditandai `Wajib` juga harus mengirim `Idempotency-Key`. Fresh MFA step-up tidak menggantikan idempotency; key tidak boleh digunakan ulang dengan payload berbeda.
- Booking reference, Offer code, UUID, atau URL token bukan bukti otorisasi. Setiap akses ke resource Booking/pembayaran privat memerlukan access context yang diverifikasi; endpoint konten publik tetap dapat dibaca tanpa sesi pelanggan.
- Booking snapshot membekukan product/package/Meeting Point/itinerary/pricing/terms saat transaksi dibuat. Perubahan master tidak mengubah Booking lama.
- Satu Booking V1 memuat satu TravelProduct dan satu Departure, banyak participant, serta optional trip add-ons. Tidak ada multi-trip cart.
- Participant record terpisah per orang; nama duplikat tidak menjadi identity key.
- PaymentTransaction, PaymentObligation, Refund, dan RefundPayout adalah fakta domain terpisah. PaymentSubmission/PaymentVerification tetap capability generik untuk metode manual pada instalasi lain, tetapi tidak digunakan pada NUN V1 Midtrans.
- Kebijakan pembatalan/refund peserta mengikuti keputusan Owner 9 Desember 2026 dan harus dievaluasi dari snapshot policy serta jumlah yang telah dibayar untuk peserta terkait.
- V1 tidak menyediakan formulir permintaan refund publik. Pelanggan menghubungi Admin melalui kanal resmi; Admin mencatatnya di Dashboard.

## 2. Open Trip Booking

### 2.0 Konteks checkout anonim dan input data peserta

| Metode & path | Aktor | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| POST `/public/checkout/contexts` | Publik; dibatasi rate | Header `Idempotency-Key`; `checkoutKind`, typed target (`departureId` atau `privateTripOfferId`), `participantCount`; bila target Private Trip, Request grant cookie + `X-CSRF-Token` | Context ID opaque, participant slot ID yang dibuat server, expiry; response menetapkan cookie context host-only Secure/HttpOnly dan mengembalikan `csrfToken` hanya untuk Open Trip bootstrap | Open Trip tanpa cookie capability sebelumnya adalah origin-only bootstrap; token terikat cookie context. Private Trip Offer memerlukan Request grant dan token yang terikat pada grant tersebut. Tepat satu typed target; jumlah peserta/slot immutable; context ID bukan credential |
| Tidak ada endpoint input NIK | — | — | — | Foto/scan KTP tidak dikumpulkan pada V1; NIK dikirim sebagai field teks pada payload peserta |


Checkout context adalah state sesi anonim sementara, bukan akun pelanggan, login, undangan peserta, atau bukti identitas. Context terikat pada satu target checkout dan jumlah peserta yang tidak dapat diubah; perubahan salah satunya mewajibkan pencabutan context lama dan pembuatan context baru. Credential cookie tidak pernah dikembalikan dalam JSON atau ditempatkan pada URL. Open Trip context bootstrap yang belum memiliki cookie authority sebelumnya memakai exact Origin/Referer, rate limit, anti-abuse, dan Idempotency-Key; response no-store mengembalikan `csrfToken` yang terikat pada cookie context. `POST /public/bookings` mengirim token itu melalui `X-CSRF-Token`. Untuk Private Trip Offer, context creation dan acceptance memakai `X-CSRF-Token` yang terikat pada `PublicPrivateTripRequestAccessGrant`, karena grant Request adalah capability utama; checkout context tetap wajib sebagai binding Offer/participant slots. Semua mutasi cookie-capability memvalidasi token + Origin/Referer. Penerimaan Private Trip juga memerlukan akses penerima Offer yang telah diverifikasi; cookie context saja tidak memberi wewenang menerima Offer.

Lifecycle checkout context hanya mengelola context dan slot peserta. Tidak ada proses unggah, pemindaian, atau penyimpanan foto KTP pada V1.

### 2.1 Membuat Booking

| Metode & path | Aktor / permission | Permintaan | Respons |
|---|---|---|---|
| POST `/public/bookings` | Public; rate-limited; cookie checkout context valid (ACTIVE untuk pembuatan pertama atau COMPLETED hanya untuk replay idempotent identik) | Header `Idempotency-Key` + `X-CSRF-Token`; body di bawah | Booking reference, status awal, ringkasan snapshot harga/kewajiban pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie` |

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
      "registeredAddress": "Alamat terdaftar untuk kebutuhan SIMAKSI",
      "hikingBookingCode": "MRB-2026-001234",
      "checkoutParticipantSlotId": "uuid",
      "healthNotes": null,
      "emergencyContact": { "name": "Kontak Darurat", "relationship": "Orang Tua", "phone": "081234567892" }
    }
  ],
  "bookerAttestation": true,
  "addOns": [
    { "addOnId": "uuid", "quantity": 1 }
  ],
  "paymentPlan": "FULL"
}
```

Aturan:
- Tidak ada `participantConfirmation` pada setiap peserta. Satu `bookerAttestation` pada level checkout/Booking menyatakan bahwa Booker telah mengumpulkan dan memasukkan data rombongan dengan benar untuk keperluan pemesanan/perizinan. Server membuat timestamp dan menyimpan versi teks; browser hanya mengirim deklarasi boolean, bukan timestamp. Ini bukan bukti bahwa peserta sendiri mengisi/meninjau data atau verifikasi identitas.
- Checkout V1 menerapkan eligibility WNI-only. Tidak ada `region`/nationality field, nationality selector, passport field, atau WNA flow pada payload V1. Kebijakan ini tidak boleh dijadikan constraint permanen pada identity model; dukungan WNA kelak memerlukan identity-document abstraction dan perubahan API/schema yang additive.
- Gender menggunakan controlled code `MALE`/`FEMALE`, ditampilkan sebagai `Laki-laki`/`Perempuan`. Panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male`/`Female`.
- `participantCount` adalah jumlah orang yang dipesan dan dipakai untuk validasi package/capacity. `participants[]` wajib memuat tepat satu object per orang. Field contoh disingkat; seluruh field wajib pada §9.1 harus disediakan. Booker boleh mengisi seluruh object peserta dalam satu sesi checkout; tidak ada pengisian atau konfirmasi individual oleh peserta.
- `pricePackageId` harus milik product yang dipilih, aktif, publik, dalam validity window, dan tersedia untuk Departure.
- Meeting Point harus diizinkan oleh package dan terdaftar pada Departure.
- Backend menghitung seluruh nominal dari published snapshot dan konfigurasi harga; request tidak menerima `unitAmount`, `grandTotal`, `discountTotal`, atau `capacityUnits`.
- Payment plan hanya `FULL` atau `DEPOSIT_AND_BALANCE`.
- FULL = 100% grand total dalam satu tahap.
- DEPOSIT_AND_BALANCE = satu pembayaran DP tepat 50%, lalu satu kali pelunasan sebesar collectibleBalance peserta ACTIVE. Backend menghitung `depositAmount` dari trusted gross Booking total; client hanya memilih payment plan dan tidak mengirim `depositPercentage` atau `depositAmount`. Tidak ada nominal bebas atau persentase DP lain. Tidak ada cicilan tahap ketiga. Peserta CANCELLED/FORFEITED dikeluarkan dari collectibleBalance; unpaid share CANCELLED tidak dialihkan ke peserta lain dan paid-share CANCELLED mengikuti refund policy snapshot.
- Transaksi checkout awal mencakup Booking, row BookingParticipant, snapshot harga/terms/refund policy, add-on, PaymentObligation, capacity allocation, PublicBookingAccessGrant, BookingStatusHistory, audit, Outbox, hasil idempotency, dan penyelesaian checkout context. `history` berarti BookingStatusHistory, bukan DepartureHistory. Booking dibuat `PENDING_PAYMENT`. Ketika Booking menjadi `CONFIRMED`, peserta eligible masuk ke Departure manifest melalui pembacaan Booking dan CapacityAllocation; tidak dibuat attendance row, check-in record, atau Operations attendance port. Setiap peserta dikirim sebagai objek terpisah dalam payload checkout; jumlahnya harus sama dengan participantCount dan seluruh required fields harus lengkap sebelum commit.
- Form peserta ditampilkan per orang dalam satu sesi checkout website dan dapat seluruhnya diisi oleh Booker. Satu persetujuan Booker mencakup pengiriman data seluruh peserta. Tidak ada akun pelanggan, konfirmasi individual peserta, token intake, undangan/link peserta, delivery channel, reissue, OTP, atau unggahan foto KTP. NIK dikirim sebagai string dan dilindungi sebagai PII.

Contoh response:

```json
{
  "bookingReference": "BK-2027-000001",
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

Selain response JSON, server mengirim cookie `__Secure-booking-access-{bookingReference}` melalui header `Set-Cookie`. Cookie berisi token acak 256-bit untuk `PublicBookingAccessGrant`; nilai token tidak pernah dimasukkan ke JSON. Detail scope, expiry, rotasi idempotent, dan penanganan kehilangan cookie mengikuti [SG-001 Design V1](../implementation/booking-public-checkout-design.md#411-publicbookingaccessgrant-kebutuhan-additive-hasil-audit-silang-api).

### 2.2 Membaca Booking

| Metode & path | Aktor / permission | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| GET `/public/bookings/{bookingReference}/summary` | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | — | Ringkasan aman Booking, snapshot itinerary/Meeting Point, ringkasan tahap pembayaran | Reference saja tidak cukup |
| GET `/admin/bookings` | `booking.read` | Query status, Departure, date range, reference, pagination | Booking summaries | PII masked by default |
| GET `/admin/bookings/{bookingId}` | `booking.read` | — | Booking detail + snapshots | Sensitive fields require separate PII permissions |

Public summary tidak boleh mengembalikan seluruh data peserta. Booker hanya melihat ringkasan Booking dan informasi pembayaran melalui cookie `PublicBookingAccessGrant` yang diterbitkan server setelah checkout berhasil; booking reference saja tidak memberi akses. Tidak ada magic link, payment link, atau OTP pelanggan. PII peserta tidak otomatis ditampilkan kepada Booker; setiap response dibatasi pada kebutuhan dan access scope. Admin melihat PII minimum sesuai permission dan scope Departure/Booking.

### 2.3 Record peserta dan checkout

BookingParticipant adalah satu record per orang dengan stable `participant_reference`. Full NIK/identity reference bukan primary key dan tidak digunakan sebagai participant ID. Identity reference bila diperlukan dienkripsi; tidak dikembalikan pada response normal dan tidak dicatat di log/AuditEvent.

**Semua data peserta dikumpulkan langsung pada halaman checkout website publik.** Form checkout menampilkan satu bagian untuk setiap peserta dalam satu sesi pemesanan. Payload `POST /public/bookings` membawa `participants[]`; jumlah elemen harus sama dengan `participantCount`. Setiap elemen berisi field wajib peserta, `checkoutParticipantSlotId` opaque yang diterbitkan server. Booker mengirim satu deklarasi `bookerAttestation` pada level request/checkout. Tidak ada pemeriksaan upload file identitas atau pembuatan RestrictedEvidenceRecord. NIK divalidasi dan dienkripsi sesuai kebijakan PII.

Tidak ada alur participant intake terpisah: jangan membuat token undangan peserta, secure share link, email/WhatsApp delivery link, endpoint `/public/participant-intake/current`, reissue link oleh Admin, expiry/revocation token, atau OTP. Checkout context dan slot peserta hanya state teknis sementara untuk mengikat satu sesi checkout ke target dan jumlah peserta; bukan akun pelanggan, bukan link peserta, dan bukan bukti verifikasi identitas. Tidak ada upload authorization untuk dokumen identitas pada V1. Satu `bookerAttestation` pada checkout adalah pernyataan Booker atas seluruh data peserta yang diserahkan; peserta tidak melakukan konfirmasi individual.

> Kontrak detail field/keamanan/transaksi: [SG-001 Design V1](../implementation/booking-public-checkout-design.md). Bagian ini merupakan kontrak API rancangan, bukan runtime yang telah diimplementasikan.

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

**Kebijakan kelayakan identitas:** checkout NUN V1 hanya menerima peserta WNI. Ketentuan ini harus disampaikan dengan jelas pada checkout; payload tidak mengumpulkan field `region`, nationality, country, atau passport. Pengumpulan NIK/KTP saja tidak boleh dinyatakan sebagai bukti bahwa kewarganegaraan telah diverifikasi. Kebijakan WNI-only merupakan kebijakan instalasi NUN, bukan pembatas permanen pada database Core. Dukungan WNA di masa depan harus menambahkan model/kontrak dokumen identitas secara aditif (termasuk jenis dokumen dan negara penerbit), bukan menjadikan NIK sebagai kunci identitas universal. Timestamp dan versi Booker-level checkout attestation dibuat oleh server; client hanya mengirim pernyataan dan tidak boleh menentukan timestamp. NIK disimpan sebagai string (bukan JSON number) agar angka nol di depan tidak hilang; server memvalidasi tepat 16 digit sebelum enkripsi. Kosakata `gender` V1 dikendalikan DB CHECK: `MALE`/`FEMALE`, ditampilkan sebagai `Laki-laki`/`Perempuan`. Pemetaan izin khusus tujuan diperiksa saat onboarding tujuan. `POST /public/bookings` mewajibkan `bookerAttestation: true`; server menyimpan `data_attested_by_booker=true`, `data_attested_at`, dan `attestation_text_version='booker-group-data-v1'` pada Booking.

Schema decision:
- SG-001 lama yang mengusulkan `BookingParticipantIntake` token/delivery workflow dibatalkan.
- Fondasi SG-001 dari PR #40 menyediakan field peserta, attestation Booker tingkat Booking, dan binding slot checkout persisten. M1A pada PR #128 telah menghapus artefak upload KTP legacy dan guard KTP-specific dari schema/migration `main`; M1B–M1D juga telah tersedia. Ini adalah status persistence, bukan bukti bahwa controller/service checkout atau seluruh runtime Booking telah selesai. Tidak ada tabel token participant-intake.
- Tidak ada temporary upload atau RestrictedEvidenceRecord KTP pada V1. NIK dikirim sebagai string, divalidasi 16 digit, dienkripsi, dan dilindungi sebagai PII. Lihat [Kontrak Data Identitas dan Checkout](../implementation/identity-security-implementation-specification.md).

## 3. Private Trip Request dan Offer

### 3.1 Membuat Request

| Metode & path | Aktor | Permintaan | Respons | Invariant |
|---|---|---|---|---|
| POST `/public/private-trip-requests` | Public; rate-limited; exact Origin/Referer; Idempotency-Key; origin-only bootstrap tanpa cookie grant sebelumnya | `travelProductId`, `requestedStartDate`, `requestedEndDate?`, `participantCount`, `booker`, `requirements` | Request reference/status; cookie `PublicPrivateTripRequestAccessGrant` melalui `Set-Cookie`; `csrfToken` opaque dalam response no-store, terikat pada grant | Tidak membuat Booking, Departure allocation final, atau PaymentObligation; grant/token tidak dikembalikan sebagai credential URL atau field selain token CSRF yang disimpan memory-only |

Request fields:
- `booker.fullName` wajib; email/phone sesuai contact policy.
- `requirements` adalah structured JSON dengan schema version/allowlist; bukan arbitrary executable content.
- Request status awal SUBMITTED.
- Private Trip Request bukan Booking dan tidak menahan kapasitas Departure. Kapasitas GROUP dialokasikan saat Offer diterima dan Booking dikonversi secara atomik; tidak ada temporary capacity hold pada Request V1.
- Server membuat request-scoped access grant acak minimum 256-bit, menyimpan hash saja, dan mengirim cookie Secure/HttpOnly/SameSite=Lax melalui response. Cookie tidak boleh masuk JSON, URL, log, atau analytics.
- Grant berlaku untuk satu Request saja, masa berlaku maksimum 180 hari, dapat dicabut, dan dicabut ketika Request ditutup atau dikonversi menjadi Booking. Setelah konversi, akses Booking menggunakan `PublicBookingAccessGrant` yang terpisah.
- Kehilangan cookie tidak dipulihkan dengan akun pelanggan, OTP, magic link, atau participant-intake link. Pelanggan menghubungi kanal resmi NUN untuk bantuan Admin yang diaudit; tidak ada transfer grant otomatis ke perangkat lain.

### 3.2 Akses publik Request dan Offer

| Metode & path | Akses | Response | Aturan |
|---|---|---|---|
| GET `/public/private-trip-requests/current` | Cookie `PublicPrivateTripRequestAccessGrant` valid | Ringkasan Request dan status | Hanya Request yang terikat pada grant; mengembalikan `csrfToken` terikat pada grant dengan `Cache-Control: no-store`; tidak mengembalikan PII peserta atau data internal Admin |
| GET `/public/private-trip-requests/current/offers` | Cookie grant valid | Daftar Offer revision yang ditujukan kepada Request | Hanya Offer milik Request yang sama; hanya field customer-facing |
| GET `/public/private-trip-requests/current/offers/{offerReference}` | Cookie grant valid | Detail Offer SENT yang masih dapat dilihat | `offerReference` hanya locator; cookie tetap wajib; draft/internal notes tidak pernah dikembalikan |

Cookie request-scoped tidak memberi akses ke Booking atau PII peserta. Setiap mutasi memvalidasi Origin/Referer, `X-CSRF-Token` yang terikat pada Request grant, rate limit, status Request/Offer, dan idempotency. `GET /public/private-trip-requests/current` mengembalikan token yang sama secara no-store agar UI dapat pulih setelah reload; token disimpan hanya di memory. Offer revision yang sudah SENT immutable. Tidak ada endpoint publik yang dapat mencari Request berdasarkan email/nomor telepon atau melakukan enumeration. Setelah acceptance, Request grant dicabut; `PublicBookingAccessGrant` hanya memberi read access pada V1 dan tidak memerlukan CSRF token sampai ada unsafe mutation endpoint.

### 3.3 Pengelolaan Request dan Offer oleh Admin

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/private-trip-requests` | `booking.private_trip.read` | Filters/status/pagination | Request summaries |
| GET `/admin/private-trip-requests/{requestId}` | `booking.private_trip.read` | — | Request + Offer revisions |
| POST `/admin/private-trip-requests/{requestId}/close` | `booking.private_trip.close` + fresh MFA step-up | `targetStatus` (`CANCELLED` atau `CLOSED` sesuai lifecycle), `reason`, `expectedUpdatedAt`, `Idempotency-Key` | Request terminal; seluruh grant aktif dicabut dan seluruh Offer revision DRAFT/SENT menjadi WITHDRAWN secara atomik; acceptance yang berlomba diserialisasi oleh parent Request lock |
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

### 3.4 Menerima/menolak Offer

| Metode & path | Aktor | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| POST `/public/private-trip-offers/{offerReference}/accept` | Cookie `PublicPrivateTripRequestAccessGrant` valid + `X-CSRF-Token` terikat pada grant + checkout context yang terikat pada Offer; Idempotency-Key | Acceptance, `participants[]` dengan slot refs, payment plan, satu Booker-level checkout attestation | Booking reference, Departure reference, ringkasan kewajiban pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie`; Request grant dicabut | Konversi atomik |
| POST `/public/private-trip-offers/{offerReference}/decline` | Cookie `PublicPrivateTripRequestAccessGrant` valid + `X-CSRF-Token` terikat pada grant; Idempotency-Key | Optional reason | Offer status | Offer revision terminal |

**Kontrak akses Private Trip:** pelanggan membaca Request/Offer melalui cookie `PublicPrivateTripRequestAccessGrant` yang dibuat saat Request dikirim. `offerReference` hanya locator dan tidak pernah menjadi credential. Cookie dibatasi pada satu Request, disimpan hash-only di server, dikirim melalui `Set-Cookie`, dan tidak pernah dikembalikan pada JSON/URL/log. Response create dan `GET /public/private-trip-requests/current` mengembalikan `csrfToken` no-store yang terikat pada grant; semua mutasi Offer mengirimnya di `X-CSRF-Token`. Tidak ada akun pelanggan, OTP, magic link, atau participant-intake link. Penerimaan Offer memerlukan cookie Request yang valid dan checkout context yang terikat pada Offer yang sama; setelah konversi, akses pelanggan beralih ke `PublicBookingAccessGrant` read-only.

Penerimaan penawaran dilakukan melalui halaman checkout/penerimaan penawaran pada website NUN. Pelanggan meninjau Offer yang disepakati, mengisi Data Pemesan dan satu formulir langsung untuk setiap peserta, memilih FULL atau DP, lalu mengirim seluruh data peserta melalui satu Booker-level checkout attestation. Proses penerimaan secara atomik memvalidasi Request/Offer/penerima/kedaluwarsa, membuat atau menetapkan Departure, membuat Booking dan satu BookingParticipant untuk setiap peserta, menyimpan snapshot, alokasi kapasitas GROUP, dan PaymentObligation, kemudian mengubah Offer menjadi ACCEPTED dan Request menjadi CONVERTED. Halaman penerimaan terlebih dahulu membuat checkout context yang terikat pada `privateTripOfferId` tersebut; setiap participant slot terikat pada context itu. Request penerimaan wajib membawa cookie context HttpOnly yang sesuai beserta referensi slot setiap peserta. Jumlah peserta yang dikirim harus sama dengan `participant_count` Offer yang tidak dapat diubah; validasi NIK dan idempotency sama dengan Open Trip. Tidak ada KTP upload intent, claim Restricted Evidence KTP, atau hasil scan KTP. Pelanggan tetap berada di website NUN untuk melihat instruksi dan status pembayaran Midtrans; pelanggan tidak mengunggah foto struk, screenshot QRIS, bukti transfer, atau file pembayaran lain. Tidak ada payment link atau participant intake link terpisah. Satu Request hanya dapat memiliki satu Offer yang diterima dan satu Offer hanya dapat menghasilkan satu Booking. Unit kapasitas GROUP adalah satu unit per rombongan Private Trip; `participant_count` tetap dicatat terpisah untuk manifest.

## 4. Kewajiban pembayaran dan instruksi

### 4.1 Kontrak kewajiban pembayaran

PaymentObligation dibuat oleh orkestrasi Booking; client tidak dapat membuat atau mengubahnya secara langsung.

| Plan | amount_due | payment stages | Required amounts |
|---|---:|---|---|
| FULL | Grand total | FULL | 100% grand total |
| DEPOSIT_AND_BALANCE | Grand total (gross snapshot) | DEPOSIT lalu BALANCE | Satu pembayaran DEPOSIT agregat tepat 50% dari grand total Booking; BALANCE sebesar collectibleBalance peserta ACTIVE setelah lifecycle peserta diterapkan |

- Satu PaymentObligation untuk setiap Booking; pembayaran dinilai terhadap grand total agregat Booking, bukan per BookingParticipant.
- Untuk `DEPOSIT_AND_BALANCE`, request hanya memilih `paymentPlan=DEPOSIT_AND_BALANCE`; backend menghitung `depositAmount = ROUND(amountDue × 0.50, 2)`. Client tidak mengirim `depositPercentage` atau `depositAmount`. Untuk `FULL`, `depositPercentage` tidak dikirim.
- Provider menerima satu nominal agregat per tahap pada tingkat Booking. Setelah transaksi terverifikasi, sistem membuat alokasi internal nominal transaksi tersebut ke setiap peserta berdasarkan snapshot komponen harga dan jadwal pembayaran peserta. Alokasi harus deterministik, menggunakan satuan minor mata uang, aturan pembulatan largest-remainder dengan urutan peserta stabil, serta menjaga jumlah seluruh alokasi sama persis dengan nominal transaksi agregat. Alokasi bukan transaksi provider individual dan tidak mencatat siapa yang mengirim uang.
- PaymentTransaction memiliki keunikan pada pasangan `(payment_obligation_id, payment_stage)`.
- FULL bersifat eksklusif terhadap DEPOSIT/BALANCE.
- Tidak ada cicilan tahap ketiga.
- **Masa berlaku instruksi pembayaran awal checkout publik:** instruksi untuk tahap awal `FULL` atau `DEPOSIT` berlaku selama 15 menit. Penghitungan dimulai hanya setelah transaksi Booking berhasil commit dan instruksi/referensi pembayaran berhasil diterbitkan. Aturan ini berlaku untuk checkout Open Trip dan Private Trip yang ditawarkan secara publik, tanpa membedakan format perjalanan.
- Server menyimpan tenggat absolut pada `PaymentInstruction.valid_until`; field ini wajib untuk instruksi awal `FULL`/`DEPOSIT` yang aktif dan dihitung dari waktu penerbitan yang dicatat server ditambah 15 menit. Tenggat tidak dapat diubah untuk percobaan checkout tersebut. Penggantian/penerbitan ulang instruksi atau pemilihan metode pembayaran lain tidak boleh mengatur ulang atau memperpanjang tenggat awal.
- Aturan 15 menit hanya berlaku untuk pembayaran awal checkout. Aturan ini **tidak** berlaku untuk instruksi `BALANCE` berikutnya; sisa saldo wajib dibayar paling lambat H-3 sesuai skema DP. Tenggat pelunasan H-3 adalah deadline kewajiban pembayaran, bukan definisi otomatis masa berlaku/expiry instruksi `BALANCE`. Masa berlaku atau expiry instruksi `BALANCE` tersendiri harus ditetapkan sebagai detail engineering sebelum diaktifkan dan tidak boleh disimpulkan dari aturan 15 menit maupun deadline H-3.
- Hitung mundur pada browser hanya untuk tampilan. Jam backend dan `valid_until` yang tersimpan merupakan sumber kebenaran; timestamp atau status hitung mundur dari client tidak pernah diterima sebagai bukti pembayaran tepat waktu.
- Saat tenggat tercapai tanpa pembayaran tepat waktu yang diakui, Booking berubah dari `PENDING_PAYMENT` menjadi `EXPIRED`, `CapacityAllocation` aktif berubah dari `ACTIVE` menjadi `RELEASED` tepat satu kali, dan instruksi pembayaran awal aktif berubah dari `ACTIVE` menjadi `REVOKED`. Status `PaymentObligation` tetap diturunkan dari transaksi yang diakui (biasanya `UNPAID`); jangan membuat status `EXPIRED` baru untuk PaymentInstruction/PaymentObligation. Transisi ini memakai nilai schema yang sudah ada dan tidak memerlukan status atau kolom baru.
- Callback provider yang diterima setelah tenggat dinilai menggunakan timestamp transaksi provider yang terautentikasi, bukan waktu callback diterima. Pembayaran provider yang terbukti selesai sebelum tenggat tidak boleh salah dikategorikan sebagai terlambat hanya karena webhook tertunda; transaksi tersebut masuk rekonsiliasi terhadap status Booking dan kapasitas tersisa. Jika Booking sudah EXPIRED dan kapasitas telah dilepas, pemulihan hanya dapat dilakukan melalui keputusan Admin yang diaudit dan tidak pernah mengambil kapasitas kembali secara otomatis. Pembayaran yang benar-benar terlambat atau ambigu juga masuk rekonsiliasi Admin yang diaudit berdasarkan nominal/mata uang terverifikasi, bukti provider, status Booking, dan kapasitas tersisa. `transferredAt` dari pelanggan atau timestamp browser bukan bukti provider yang tepercaya. Jika kapasitas tidak tersedia, ikuti prosedur refund yang disetujui; jangan pernah menjual melebihi kapasitas.
- Perlombaan proses expiry dan callback/verifikasi pembayaran harus diserialisasi mengikuti urutan lock transaksi kanonis dan bersifat idempoten. Job expiry atau callback duplikat tidak boleh melepas kapasitas dua kali atau mengonfirmasi Booking yang sudah kedaluwarsa.
- Tenggat H-3 dan konsekuensi forfeiture telah diputuskan: peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang telah dibayar hangus tanpa refund. API harus mengekspos state otoritatif dari backend dan tidak menilai status berdasarkan timer browser.
- Status `PaymentObligation` diturunkan dari agregat `PaymentTransaction` yang diakui terhadap gross `amount_due` snapshot; client tidak dapat mengaturnya. `UNPAID` berarti belum ada dana yang diakui; `PARTIALLY_PAID` berarti agregat dana yang diakui lebih besar dari nol tetapi masih di bawah gross `amount_due`; `PAID` berarti agregat dana yang diakui telah memenuhi gross `amount_due`. Status ini bukan ukuran `collectibleBalance` setelah lifecycle peserta berubah. Status Booking merupakan lifecycle terpisah: Booking dapat berstatus `CONFIRMED` sementara PaymentObligation masih `PARTIALLY_PAID` dan saldo masih harus dilunasi.


#### 4.1.1 Gross obligation vs collectible balance

`PaymentObligation.amount_due` tetap merupakan gross Booking snapshot. Untuk collection setelah lifecycle peserta berubah, backend menghitung `collectibleBalance = SUM(remainingAmount)` hanya bagi peserta ACTIVE. Peserta CANCELLED dan FORFEITED tidak lagi ditagih; unpaid remainingAmount peserta CANCELLED tidak dialihkan ke peserta lain, sedangkan paid-share mengikuti refund policy snapshot. Status PaymentObligation tetap menunjukkan coverage pembayaran terhadap gross amount_due, bukan collectibleBalance. Nominal instruksi dan transaksi BALANCE harus sama persis dengan collectibleBalance saat ini. Instruksi lama harus direvoke/supersede bila nilai berubah.

### 4.2 Membaca alokasi pembayaran per peserta

Ledger alokasi adalah proyeksi internal dari transaksi provider agregat. Endpoint ini tidak membuka atau mengubah transaksi provider dan hanya tersedia bagi staf yang memiliki permission khusus.

| Metode & path | Permission | Response | Aturan |
|---|---|---|---|
| GET `/admin/bookings/{bookingId}/payment-allocations` | `payment.allocation.read` | Ringkasan per peserta: `participantReference`, `amountDue`, `paidAmount`, `remainingAmount`, `refundableCeiling`, `forfeitedAmount`, dan rincian alokasi per tahap/transaksi sumber | Scope wajib pada Booking; tidak mengembalikan NIK; total alokasi harus dapat direkonsiliasi ke PaymentTransaction dan PaymentObligation |
| POST `/admin/bookings/{bookingId}/payment-allocation-adjustments` | `payment.allocation.adjust` + fresh MFA step-up | `Idempotency-Key`; `paymentTransactionReference`, `sourceReference`, `reason`, `adjustments[]` berisi minimal dua `participantReference` berbeda dan `amountDelta` bertanda | Hanya untuk menyelesaikan exception rekonsiliasi; server membuat `adjustmentBatchId`; total delta dalam satu batch wajib nol, seluruh peserta harus berasal dari transaksi/Booking yang sama, saldo net tidak negatif dan tidak boleh turun di bawah source_amount Refund aktif yang telah dikomitmenkan; append-only, atomik, idempoten, wajib audit |

Aturan ledger:
- Satu transaksi provider terverifikasi menghasilkan satu set alokasi internal peserta yang jumlahnya sama persis dengan nominal transaksi sumber.
- Komponen harga yang melekat pada peserta dialokasikan langsung. Komponen bersama tingkat Booking dibagi proporsional berdasarkan subtotal peserta sebelum pembulatan.
- Perhitungan memakai satuan minor mata uang dan largest-remainder; tie-breaker stabil menggunakan `BookingParticipant.id`.
- Underpayment/overpayment yang belum diakui tidak menghasilkan alokasi. Dana dicatat sebagai exception/unapplied receipt sampai Admin menyelesaikan rekonsiliasi.
- Koreksi hanya melalui batch adjustment append-only yang memindahkan nominal antar peserta pada transaksi yang sama; jumlah delta satu batch wajib nol sehingga total alokasi tetap sama dengan transaksi sumber. Batch memerlukan aktor, alasan, source reference, permission, step-up, idempotency, dan audit; saldo net peserta tidak boleh negatif.
- Ledger ini tidak berarti provider menerima pembayaran terpisah dari setiap peserta dan tidak mengidentifikasi siapa yang mengirim dana.

### 4.3 Membaca instruksi pembayaran

Instruksi pembayaran dirender di halaman pembayaran internal website NUN yang terikat pada Booking (misalnya route pembayaran milik website NUN). API memasok instruksi untuk halaman tersebut; API tidak membuat atau mengembalikan hosted payment URL/link terpisah. Alur pelanggan V1 tidak mengarahkan browser ke halaman pembayaran eksternal.

| Metode & path | Aktor | Response | Aturan |
|---|---|---|---|
| GET `/public/bookings/{bookingReference}/payment-instructions` | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | `bookingStatus` plus active instruction(s): `paymentStage`, `amountExpected`, `destinationName`, `destinationAccount`, `validUntil` | `validUntil` adalah timestamp ISO 8601 UTC yang dibuat server. Instruksi awal `FULL`/`DEPOSIT` selalu menampilkan deadline yang tersimpan. Jika Booking `EXPIRED`, kembalikan `bookingStatus=EXPIRED` dan array active-instructions kosong; jangan mengembalikan instruksi aktif yang sudah kedaluwarsa. Jangan mengekspos konfigurasi rekening kepada pemanggil yang belum terverifikasi |
| GET `/admin/payments/obligations/{obligationId}` | `payment.obligation.read` | Obligation, recognized transactions and outstanding amount | Read-only |

Rekonsiliasi manual atas penerimaan dana nyata tetap didukung setelah Admin memeriksa mutasi rekening/catatan provider; bukti unggahan pelanggan sendiri bukan bukti penerimaan dana. Midtrans dipilih sebagai provider pembayaran V1 untuk QRIS, Virtual Account, dan e-Wallet. Onboarding merchant, credential, webhook, dan pengujian settlement/reconciliation masih merupakan pekerjaan integrasi. Integrasi harus mempertahankan perjalanan pelanggan di website NUN; jangan menerapkan hosted checkout redirect maupun payment link terpisah.

Untuk instruksi awal `FULL`/`DEPOSIT`, response memuat `bookingStatus` dan `activeInstructions[]`; setiap instruksi memiliki `validUntil` yang tidak null. Instruksi `BALANCE` berikutnya dapat mengembalikan `validUntil: null` sampai kebijakan masa berlakunya ditetapkan oleh engineering. Contoh saat menunggu pembayaran awal:

```json
{
  "bookingStatus": "PENDING_PAYMENT",
  "activeInstructions": [
    {
      "paymentStage": "FULL",
      "amountExpected": "1500000.00",
      "destinationName": "NUN ADVENTURE",
      "destinationAccount": "configured-account-reference",
      "validUntil": "2026-12-07T18:30:00Z"
    }
  ]
}
```

Setelah kedaluwarsa, response adalah `{"bookingStatus":"EXPIRED","activeInstructions":[]}`. API tidak menambahkan status `EXPIRED` baru pada PaymentInstruction: status instruksi tersimpan menjadi `REVOKED`, Booking menjadi `EXPIRED`, dan alokasi kapasitas menjadi `RELEASED`. Aturan 15 menit untuk instruksi awal tidak menentukan masa berlaku instruksi `BALANCE` berikutnya.

### 4.4 Pembayaran otomatis melalui Midtrans — NUN V1

NUN V1 menggunakan Midtrans sebagai jalur pembayaran pelanggan. Pelanggan tidak mengunggah foto struk, screenshot QRIS, bukti transfer, atau file pembayaran lain. Tidak ada endpoint publik `payment-proof-upload-intents`, `payment-submissions`, atau akses binary `PAYMENT_PROOF` untuk checkout NUN V1.

Backend membuat instruksi/transaksi provider berdasarkan PaymentObligation dan payment stage FULL, DEPOSIT, atau BALANCE. `order_id`/provider reference harus terikat pada satu Booking, PaymentObligation, dan stage; nominal/currency ditentukan backend dan tidak pernah diterima sebagai nilai otoritatif dari browser.

Notifikasi provider diproses melalui adapter Midtrans terautentikasi dengan kontrak berikut:
- Endpoint notification adalah exact machine-to-machine route per instalasi, hanya HTTPS, tanpa redirect, tanpa Admin cookie/session, dan tanpa CORS credentials. Route ini tidak membutuhkan Origin/Referer; sebelum callback adapter aktif, global browser-origin middleware harus diubah menjadi route-classified policy sehingga hanya exact callback route ini dikecualikan dari browser CSRF/Origin gate. Tidak boleh ada broad `/webhooks/*` atau all-POST bypass. Handler wajib memverifikasi `signature_key` menggunakan Signature Secret Key Midtrans dan constant-time comparison. Jangan mencatat atau mengembalikan secret/signature mentah. Signature Secret Key adalah credential khusus untuk verifikasi notifikasi; jangan menganggap Server Key sebagai pengganti otomatis. Rotasi secret memakai dual-configuration window yang terkontrol: deploy secret baru, verifikasi traffic dengan secret baru, lalu revoke secret lama; secret disimpan di secret manager dan tidak pernah di database bisnis/log.
- Verifikasi signature dilakukan sebelum menerima event sebagai fakta dana. Cocokkan merchant/provider environment, `order_id` yang dibuat server, `transaction_id`, gross amount, currency, payment type, status code, transaction status, fraud status bila ada, serta timestamp/status provider terhadap PaymentInstruction yang terikat. Status sukses hanya mengikuti status/fraud combination yang diizinkan Midtrans untuk metode terkait; `pending`, `expire`, `cancel`, `deny`, `refund`, atau status lain tidak boleh dipetakan menjadi paid.
- Parser notification harus toleran terhadap field tambahan yang tidak dikenal tetapi tetap memvalidasi tipe dan keberadaan field wajib untuk keputusan bisnis. Jangan menyimpan raw body secara default; simpan hanya allowlisted normalized fields, payload digest, event/reference, signature-validation outcome, dan correlation metadata yang tidak mengandung secret/PII berlebih.
- Claim idempotency/provider event dan unique provider transaction reference/order-stage harus atomik. Gunakan identitas event yang stabil dari provider (transaction ID + status/event version atau canonical event digest sesuai adapter); jangan memakai waktu penerimaan webhook sebagai dedupe key. Duplicate yang identik menghasilkan ACK tanpa side effect; collision dengan payload/status berbeda dikarantina sebagai security/integrity anomaly.
- Webhook handler harus mengakui penerimaan secepatnya setelah event tervalidasi dan tersimpan durable ke inbox/idempotency record; target response <5 detik. Jangan mengembalikan 2xx sebelum durable acceptance. Proses bisnis dapat dilanjutkan oleh internal worker; worker wajib memakai transaksi/lock kanonis dan idempotency yang sama. Bila durable acceptance gagal, kembalikan status non-2xx yang sesuai agar provider dapat retry; jangan mengirim redirect.
- Event yang out-of-order tidak boleh menurunkan state yang sudah lebih maju (mis. SETTLEMENT/CAPTURE tidak boleh turun menjadi PENDING). Untuk status ambigu/out-of-order, ambil Get Status API dari Midtrans melalui server-side credential dan bandingkan dengan state provider terkini sebelum mutasi. Get Status response juga harus diverifikasi sebagai respons provider yang terautentikasi dan dicocokkan dengan order/transaction ID, merchant, amount, currency, serta environment. Credential/signature verification untuk Get Status memakai Server Key sesuai kontrak API Midtrans dan tetap terpisah dari Signature Secret Key khusus notification; jangan memakai satu credential sebagai pengganti yang lain.
- Rekonsiliasi Get Status dijalankan sebagai internal workload atau operasi Admin terbatas yang permissioned, reasoned, idempotent, dan diaudit; tidak ada endpoint publik untuk memaksa paid. Rekonsiliasi periodik menelusuri instruksi/transaksi yang masih pending/uncertain dan callback yang hilang, dengan rate limit/concurrency/backoff sesuai batas provider. Hasil rekonsiliasi tidak boleh membuat duplikasi PaymentTransaction.
- Simpan `provider_transaction_time` dan `provider_settlement_time` terpisah bila disediakan. `PaymentTransaction.received_at` adalah waktu provider yang menunjukkan dana sukses/settled sesuai status yang diakui (gunakan settlement timestamp bila tersedia); jangan menyamakan waktu transaksi dimulai, waktu callback diterima, dan waktu settlement.
- PaymentTransaction hanya diakui bila status provider sukses dan nominal/currency/stage cocok dengan instruksi aktif. Ketidaksesuaian, callback atas Booking EXPIRED/CANCELLED, atau status dana yang belum final masuk PaymentException/reconciliation; tidak mengaktifkan Booking atau kapasitas otomatis.
- Provider callback tidak boleh mengirim status Booking/PaymentObligation yang akan langsung dipercaya; backend menghitung transisi dari fakta provider tervalidasi. Browser redirect/return, screenshot pelanggan, dan callback tanpa signature valid bukan bukti pembayaran.

Rujukan implementasi provider: [Midtrans HTTP(S) Notification/Webhooks](https://docs.midtrans.com/docs/https-notification-webhooks), [Signature Secret Key / Access Keys](https://docs.midtrans.com/docs/access-keys), [GET Status API](https://docs.midtrans.com/docs/get-status-api-requests), dan [Best Practices to Handle Notification](https://docs.midtrans.com/reference/best-practices-to-handle-notification). Kontrak adapter harus mengikuti dokumentasi Midtrans terbaru saat onboarding; jangan hardcode retry schedule provider sebagai retry policy internal Core.

### 4.5 Rekam transaksi dan audit Finance

PaymentTransaction merupakan fakta uang yang diakui dan menjadi sumber Finance CMS. Simpan referensi provider/order, stage, amount, currency, status/fakta settlement yang relevan, `received_at`, serta relasi Booking/PaymentObligation. Simpan metadata event/idempotency dan AuditEvent yang cukup untuk menelusuri callback serta hasil validasi; jangan menyimpan secret, full raw payload yang tidak diperlukan, atau PII berlebihan pada log/AuditEvent.

PaymentTransactionParticipantAllocation tetap dibuat immutable oleh backend dari price snapshot dan stage. Jumlah seluruh alokasi harus sama persis dengan nominal PaymentTransaction. Finance membaca PaymentTransaction, allocation, PaymentException, Refund/Payout, dan reconciliation; Finance tidak mengubah source facts atau memutuskan status pembayaran.

### 4.6 Batas MediaAsset pembayaran

`PAYMENT_PROOF` dan PaymentSubmission merupakan capability generik untuk instalasi yang secara eksplisit memakai metode pembayaran manual; keduanya tidak digunakan atau diaktifkan pada NUN V1 Midtrans. Jangan membuat MediaAsset, upload intent, atau storage object untuk bukti transaksi Midtrans. `REFUND_PROOF` tetap digunakan bila NUN melakukan refund/return-funds secara manual dan membutuhkan bukti payout yang diunggah Admin.

## 6. Exception pembayaran dan rekonsiliasi dana

PaymentException mencatat dana aktual yang belum dapat diakui sebagai PaymentTransaction. Hanya event provider dengan signature valid atau bukti bank/provider yang diverifikasi Admin yang dapat menjadi sumber receipt exception. Data dari browser/pelanggan bukan bukti penerimaan dana.

| Metode & path | Permission | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| GET `/admin/payment-exceptions` | `payment.exception.read` | Filter status, provider, tanggal, Booking/obligation | Daftar exception dengan nominal, mata uang, referensi provider, kode exception, status | Tidak menampilkan PII peserta; masking referensi sesuai policy |
| GET `/admin/payment-exceptions/{exceptionId}` | `payment.exception.read` | — | Detail receipt, sumber bukti, riwayat resolusi | Scope sesuai Booking/obligation; raw payload tidak diekspos |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents` | `payment.exception.resolve` + fresh MFA step-up | Metadata file | `mediaAssetId`, `uploadIntentId`, expiry | Hanya untuk bukti pengembalian dana; server menetapkan purpose `REFUND_PROOF` + visibility `RESTRICTED` dan mengikat intent ke attempt yang sama |
| GET `/admin/payment-exception-return-payout-attempts/{attemptId}/proof` | `payment.exception.proof.read` + fresh MFA step-up | Reason akses | Binary bukti pengembalian dana | Exception scope; audit sebelum/bersama disclosure; tidak menerima asset dari exception lain |
| POST `/admin/payment-exceptions/applications` | `payment.exception.resolve` + fresh MFA step-up | `Idempotency-Key`; `paymentObligationReference`, `paymentStage`, `exceptionReferences[]`, `reason` | PaymentTransaction reference dan daftar aplikasi receipt | Total receipt yang dipilih harus tepat sama dengan nominal tahap; Booking/kapasitas harus eligible; atomik dan idempoten |
| POST `/admin/payment-exceptions/{exceptionId}/return-payout-attempts` | `payment.exception.resolve` + fresh MFA step-up | `intendedAmount`, `currency`, `reason`, `Idempotency-Key` | PaymentExceptionReturnPayoutAttempt PENDING | Menyimpan intent transfer; bukan cash-out. |
| POST `/admin/payment-exceptions/{exceptionId}/resolutions` | `payment.exception.resolve` + fresh MFA step-up | `resolutionCode` CLOSE_DUPLICATE/CLOSE_INVALID, `reason`, `Idempotency-Key` | Resolution record | Tidak menerima RETURN_FUNDS langsung; hanya untuk disposition tanpa pengembalian uang. Append-only. |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/unknown` | `payment.exception.resolve` + fresh MFA step-up | `reason`, `externalStatusReference?`, `Idempotency-Key` | Attempt UNKNOWN | Dipakai hanya ketika hasil transfer eksternal belum dapat dipastikan; tidak membuat resolution/cash-out dan menahan retry sampai verifikasi eksternal. Transition PENDING → UNKNOWN hanya sekali/idempoten. |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/succeed` | `payment.exception.resolve` + fresh MFA step-up | `payoutReference`, `uploadIntentId`, `paidAt`, `Idempotency-Key` | Attempt SUCCEEDED + PaymentExceptionResolution RETURN_FUNDS | Hanya setelah transfer berhasil; server mengklaim intent REFUND_PROOF yang CLEAN/RESTRICTED dan terikat pada payout attempt yang sama; client tidak mengirim `proofMediaAssetId`. Completion, intent claim, resolution, AuditEvent atomik. |
| POST `/admin/payment-exception-return-payout-attempts/{attemptId}/fail` | `payment.exception.resolve` + fresh MFA step-up | `failureCode`, `failureReason`, `Idempotency-Key` | Attempt FAILED | Hanya setelah kegagalan transfer terkonfirmasi; tidak membuat resolution RETURN_FUNDS atau cash-out; retry membuat attempt baru. UNKNOWN harus diverifikasi dahulu dan tidak boleh langsung diubah menjadi FAILED tanpa bukti eksternal. |

Aturan:
- Proof RETURN_FUNDS memakai purpose `REFUND_PROOF` + visibility `RESTRICTED`; field `payment_exception_return_payout_attempt_id` pada MediaAssetUploadIntent telah tersedia melalui migration M3B di `main`. RETURN_FUNDS hanya dicatat sebagai resolution setelah payout attempt sukses; payout attempt PENDING/FAILED bukan cash-out. Endpoint dan permission pada bagian ini adalah kontrak rancangan, bukan runtime aktif.
- PaymentException tidak membuat PaymentTransaction, tidak mengonfirmasi Booking, tidak mengubah PaymentObligation, dan tidak membuat alokasi peserta secara otomatis.
- Beberapa receipt exception dapat digabung untuk memenuhi satu tahap. Satu PaymentTransaction tetap unik per obligation/stage dan harus tepat sesuai nominal tahap; setiap receipt dihubungkan melalui PaymentExceptionApplication.
- Underpayment tetap exception sampai receipt tambahan membuat total tahap tepat. Overpayment hanya menerapkan nominal tahap yang sah; kelebihan dikembalikan atau tetap tercatat sebagai unapplied.
- Booking EXPIRED/CANCELLED atau kapasitas yang telah dilepas tidak dapat dipulihkan otomatis. Penerapan dana memerlukan use case pemulihan Admin terpisah yang memeriksa dan mengalokasikan kapasitas atomik.
- Callback signature tidak valid tidak menjadi receipt exception; hanya dicatat sebagai security event.
- Setiap resolusi memerlukan aktor, alasan, step-up, sumber bukti, idempotency, dan AuditEvent.
- Total kumulatif receipt yang diaplikasikan ke PaymentTransaction ditambah `resolvedAmount` untuk RETURN_FUNDS tidak boleh melampaui `received_amount`; server mengunci exception dan menolak resolusi/aplikasi yang melebihi sisa dana. CLOSE_DUPLICATE/CLOSE_INVALID tidak boleh digunakan untuk menutup receipt yang masih memiliki dana unapplied.

## 7. Permintaan pembatalan dan reschedule oleh pelanggan

V1 tidak menyediakan formulir pembatalan/refund/reschedule publik. Pelanggan menghubungi kanal resmi NUN; Admin mencatat permintaan pembatalan atau reschedule dan menjalankan aksi yang diizinkan melalui Dashboard.

| Metode & path | Permission | Permintaan | Hasil | Aturan |
|---|---|---|---|---|
| POST `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.create` | `Idempotency-Key`; `scopeType=BOOKING` atau `PARTICIPANT`, `participantReference` wajib untuk PARTICIPANT, `requestedByType=CUSTOMER`, `reasonCategory?`, `reason?` | Permintaan pembatalan berstatus SUBMITTED | Admin mencatat kontak pelanggan; participantReference wajib milik Booking tersebut untuk scope PARTICIPANT; replay identik mengembalikan request pertama dan payload berbeda konflik; pengajuan tidak langsung mengubah peserta/Booking |
| GET `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.review` | Filter scope/peserta opsional | Riwayat permintaan | Satu request BOOKING aktif per Booking atau satu request PARTICIPANT aktif per peserta; scope BOOKING dan PARTICIPANT tidak boleh aktif bersamaan. Pembatalan Departure oleh NUN memakai DepartureCancellationEvent/Resolution, bukan endpoint ini |
| POST `/admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` | `booking.cancellation.review` + fresh step-up | `Idempotency-Key`; `decision` APPROVED/REJECTED, `decisionReason`, `policyEvaluationSnapshot` | Keputusan akhir permintaan | Scope PARTICIPANT hanya mengubah peserta sasaran menjadi CANCELLED; Booking/peserta lain tetap aktif. Jika seluruh peserta menjadi CANCELLED/FORFEITED, Booking.status tidak berubah otomatis dan tidak ada workflow penutupan Booking tersendiri; manifest mengecualikan semua peserta terminal dan collectibleBalance menjadi nol. Unpaid remainingAmount langsung dikeluarkan dari collectibleBalance dan tidak dialihkan; instruksi BALANCE stale direvoke/supersede atomik. Paid-share mengikuti refund policy snapshot (H-14+ 100%, H-13..H-7 50%, di bawah H-7..H-0 0%); pada H-3 atau lebih dekat refund 0%, unpaid remainder tidak ditagih, slot hangus. Scope BOOKING yang disetujui membatalkan Booking. Tidak otomatis melepas kapasitas atau membuat payout sebelum refund disetujui; seluruh peserta terminal juga tidak menjadi pemicu pelepasan CapacityAllocation.
| POST `/admin/bookings/{bookingId}/reschedules` | `booking.reschedule.manage` + fresh MFA step-up; Idempotency-Key | `targetDepartureId`, `reason`; Admin mencatat permintaan pelanggan yang diterima melalui kanal resmi | Departure Booking berpindah; CapacityAllocation baru dibuat dengan sequence berikutnya; snapshot harga dan pembayaran awal tetap | Seluruh Booking beserta semua peserta terdaftar dipindahkan bersama; maksimal satu reschedule per Booking; permintaan pelanggan harus diterima paling lambat H-7 sebelum Departure awal; tanpa biaya tambahan atau refund selisih harga |

Permintaan pembatalan, permintaan reschedule, dan keputusan masing-masing merupakan fakta/operasi terpisah. Request scope BOOKING dan PARTICIPANT dikunci melalui Booking row lock; request aktif lintas-scope yang tumpang tindih ditolak. Dua peserta berbeda boleh memiliki request PARTICIPANT aktif bersamaan, sedangkan duplikasi untuk peserta yang sama ditolak. Pembatalan oleh NUN pada tingkat Departure tetap menggunakan DepartureCancellationEvent/Resolution dan bukan BookingCancellationRequest. Reschedule yang diminta pelanggan dicatat Admin melalui kanal resmi, memindahkan seluruh Booking beserta semua peserta, maksimal satu kali per Booking, diajukan paling lambat H-7 sebelum Departure awal, tanpa biaya tambahan, mempertahankan harga/snapshot, dan bergantung ketersediaan Departure tujuan. Reschedule operator sebagai hasil pembatalan Departure oleh NUN tetap melalui resolution operator tersendiri dan memakai batas satu pemindahan total per Booking yang sama; jika batas telah digunakan, resolution operator hanya dapat memilih FULL_REFUND. Pelepasan kapasitas dan Refund tetap merupakan operasi terpisah.

## 8. Refund dan pencairan dana

Refund payout proof upload intent dibatasi pada payout attempt tertentu dan membuat purpose REFUND_PROOF + visibility RESTRICTED. Upload intent terikat pada RefundPayoutAttempt tersebut dan hanya dapat di-claim satu kali; asset tidak dapat digunakan ulang untuk RefundPayout atau purpose lain. Binary read menggunakan `payment.refund.payout.proof.read` dengan step-up baru, reason, dan audit.

Refund dikelola Admin; tidak ada formulir refund publik. Refund terhubung ke peserta yang dibatalkan dan PaymentTransaction sumber. Nominal eligible dihitung dari atribusi pembayaran peserta yang diturunkan dari price snapshot dan pembayaran agregat Booking; satu Refund dapat merujuk lebih dari satu transaksi sumber bila pembayaran DP dan BALANCE telah terjadi.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/refunds` | `payment.refund.read` | Filters by Booking, status, date | Refund summaries |
| POST `/admin/bookings/{bookingId}/refunds` | `payment.refund.create` | `Idempotency-Key`; `participantReference`, `paymentTransactionReferences[]`, `reason`, optional cancellation/resolution reference; setiap transaksi sumber harus memiliki alokasi untuk peserta yang sama dan masih memiliki refundable share; requested/eligible amount dihitung server dari policy snapshot dan paid-share peserta | REQUESTED Refund |
| POST `/admin/refunds/{refundId}/decision` | `payment.refund.approve` + fresh MFA step-up | `decision` APPROVED/REJECTED, `decisionReason`, `Idempotency-Key`; tidak menerima `approvedAmount` | Refund decision; APPROVED menetapkan approved_amount sama dengan nominal eligible yang dihitung server |
| POST `/admin/refunds/{refundId}/payout-attempts` | `payment.refund.payout` + fresh MFA step-up | `Idempotency-Key`; `intendedAmount` wajib sama persis dengan `Refund.approved_amount`, `externalReference` | PENDING payout attempt; nominal tidak boleh dipecah menjadi beberapa attempt sukses |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents` | `payment.refund.payout` + fresh MFA step-up | Metadata file | `mediaAssetId`, `uploadIntentId`, target upload berumur pendek, `uploadExpiresAt`; server menetapkan REFUND_PROOF + RESTRICTED dan mengikat upload intent ke payout attempt yang tepat |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/mark-unknown` | `payment.refund.payout` + fresh MFA step-up | `reason`, `providerReference?`, `Idempotency-Key` | Attempt UNKNOWN; Refund tetap PROCESSING; tidak ada payout/cash-out; retry diblokir sampai hasil transfer diverifikasi |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/complete` | `payment.refund.payout` + fresh MFA step-up | `Idempotency-Key`; untuk sukses: `amount` harus sama dengan `approved_amount` dan `intendedAmount`, `payoutReference`, `proofUploadIntentId`, `paidAt`; untuk gagal: `failureCode` dan `failureReason`; UNKNOWN hanya boleh difinalisasi setelah verifikasi eksternal | Hasil percobaan; hanya satu RefundPayout sukses per Refund; bukti wajib menggunakan REFUND_PROOF + RESTRICTED |
| GET `/admin/refunds/{refundId}/payouts/{payoutId}/proof` | `payment.refund.payout.proof.read` + fresh MFA step-up | Purpose/reason | Akses baca REFUND_PROOF berumur pendek; wajib scope subject dan AuditEvent |
| POST `/admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.manage` + fresh MFA step-up | `payoutAttemptId`, `externalProvider`, `settlementAccountReference`, `externalTransferReference`, `amount`, `currency`, `transferredAt`, `reason`, `Idempotency-Key` | PENDING_REVIEW exception; hanya jika Refund sudah memiliki satu RefundPayout canonical dan attempt terkait masih PENDING/UNKNOWN |
| POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents` | `payment.refund.payout.exception.manage` + fresh MFA step-up | Metadata file | REFUND_PROOF + RESTRICTED intent terikat pada RefundPayoutException tepat |
| POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/verify` | `payment.refund.payout.exception.manage` + fresh MFA step-up | `proofUploadIntentId`, `verificationReference`, `reason`, `Idempotency-Key` | VERIFIED exception + attempt EXTERNAL_DUPLICATE; bukti bank/provider diperiksa; tidak membuat RefundPayout kedua atau mengubah Refund PAID |
| GET `/admin/refunds/{refundId}/payout-exceptions` | `payment.refund.payout.exception.read` | Pagination/status | Exception records; binary proof tetap permission terpisah |
| GET `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof` | `payment.refund.payout.exception.proof.read` + fresh MFA step-up | Purpose/reason | Akses binary REFUND_PROOF berumur pendek, scoped, dan diaudit |

Aturan:
- Persetujuan Refund bukan bukti bahwa dana telah dikirim.
- Backend membuat `RefundPolicyCalculationSnapshot` immutable yang mengikat policy/version, Booking/peserta/Departure, departure timestamp, cancellation effective timestamp, policy timezone, days-before-departure, percentage, paid-share, eligible amount, dan currency. `days_before_departure` dihitung sebagai selisih tanggal kalender lokal `DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone)`; H-0 berarti tanggal lokal sama, bukan selisih durasi 24 jam. `eligible_amount = ROUND(paid_share_amount * refund_percentage / 100, 2)` dengan PostgreSQL NUMERIC rounding dua desimal (positive half-cent dibulatkan menjauh dari nol). `requested_amount` dihitung backend dari snapshot ini; paid-share peserta: H-14 atau lebih awal 100%; H-13 sampai H-7 (inklusif) 50%; H-6 sampai H-1 (inklusif) dan H-0 0%. Admin hanya dapat approve seluruh nominal eligible atau reject; request/decision API tidak menerima nominal bebas atau `approvedAmount`. Untuk entitlement 0%, tidak dibuat Refund/payout reservation bernilai nol.
- Hanya RefundPayout yang berhasil dihitung sebagai refund outflow normal; RefundPayoutException berstatus VERIFIED dihitung pada metrik exceptional refund cash-out terpisah. RefundPayoutAttempt FAILED/UNKNOWN/PENDING tidak dihitung sebagai uang keluar.
- Status `PAID` hanya diberikan setelah tepat satu `RefundPayout` berhasil dengan nominal yang sama persis dengan `approved_amount`, `payout_reference`, dan bukti tersedia. M1D pada schema `main` menegakkan UNIQUE (`refund_id`); payout sukses kedua ditolak sebagai RefundPayout; transfer tambahan yang benar-benar terkonfirmasi dicatat sebagai RefundPayoutException terpisah. Bukti payout menggunakan purpose REFUND_PROOF yang ditetapkan server, bukan media CMS; pembacaan binary memerlukan `payment.refund.payout.proof.read`, step-up terbaru, alasan, dan audit.
- Refund peserta mengikuti policy snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 (inklusif) 50%, dan H-6 sampai H-0 0% dari nominal yang telah dibayar peserta terkait. Nilai Refund boleh parsial terhadap paid-share peserta sesuai persentase kebijakan, tetapi payout untuk Refund tersebut harus dibayar sekaligus sebesar approved_amount. Payout parsial terhadap approved_amount dan payout sukses kedua untuk Refund yang sama tidak diaktifkan; payout attempt gagal tetap dicatat terpisah.
- Batas maksimum Refund divalidasi secara atomik terhadap PaymentTransaction dan PaymentObligation sumber; total pengembalian tidak boleh melebihi dana bersih yang benar-benar diterima. `requested_amount` dan source reservation sama dengan nominal eligible hasil policy; saat APPROVED `approved_amount` harus sama persis, bukan nominal discretionary yang lebih kecil.
- Keputusan pembatalan operator `FULL_REFUND` berarti pengembalian 100% dari paid-share yang telah diterima untuk setiap peserta terdampak; backend membuat satu Refund per peserta dan menghubungkannya ke seluruh transaksi sumber yang memiliki alokasi untuk peserta yang sama. Request tidak boleh menerima nominal bebas dari client.
- Operator cancellation `RESCHEDULE` transfers capacity to another Departure without additional charge and preserves original price snapshot.
- Kebijakan pembatalan peserta mengikuti Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 termasuk H-0 0% dari nominal yang telah dibayar untuk peserta terkait. Reschedule maksimal satu kali, diajukan paling lambat H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan.

## 9. Izin dan akses data sensitif

- Public booking/offer/payment routes require verified access context and rate limits; identifiers alone are insufficient.
- Pembacaan Booking Admin: `booking.read`; PII peserta: `participant.pii.read`; identitas lengkap: `participant.identity.read_full` dengan step-up, tujuan akses, dan audit.
- Payment NUN V1: `payment.obligation.read`, `payment.transaction.read`, `payment.allocation.read`, `payment.allocation.adjust`, `payment.exception.read`, `payment.exception.resolve`, `payment.exception.proof.read`. `payment.submission.*` is generic manual-payment extension only and is not granted for NUN V1 Midtrans.
- Refund: `payment.refund.read`, `payment.refund.create`, `payment.refund.approve`, `payment.refund.payout`, `payment.refund.payout.proof.read`, `payment.refund.payout.exception.read`, `payment.refund.payout.exception.manage`, `payment.refund.payout.exception.proof.read`.
- Petugas verifikasi pembayaran tidak otomatis memperoleh izin persetujuan atau payout Refund.
- NUN V1 tidak membuat PAYMENT_PROOF MediaAsset untuk pembayaran Midtrans. Bukti payout Refund/PaymentException RETURN_FUNDS memakai REFUND_PROOF + RESTRICTED; pembacaan binary memerlukan permission khusus. Dokumen identitas terbatas mengikuti kontrak Restricted Evidence yang terpisah.
- Seluruh verifikasi pembayaran, keputusan refund, percobaan/hasil payout, dan pembacaan evidence sensitif harus diaudit. Full NIK, token, binary bukti, atau kredensial bank tidak boleh dimasukkan ke metadata AuditEvent.

## 10. Kode kesalahan domain

| Kode kesalahan | HTTP | Kondisi |
|---|---:|---|
| `BOOKING_NOT_ACCESSIBLE` | 404 | Caller has no verified access to Booking |
| `DEPARTURE_NOT_BOOKABLE` | 409 | Departure/status/booking window invalid |
| `CAPACITY_UNAVAILABLE` | 409 | Atomic allocation fails |
| `RESCHEDULE_LIMIT_REACHED` | 409 | Booking has already used its one permitted reschedule |
| `RESCHEDULE_WINDOW_CLOSED` | 409 | Customer-requested reschedule received later than H-7 before original Departure |
| `RESCHEDULE_TARGET_INCOMPATIBLE` | 422 | Departure tujuan tidak cocok dengan produk/jenis partisipasi atau tidak memenuhi syarat |
| `PACKAGE_NOT_BOOKABLE` | 422 | Package inactive/unpublished/out of validity |
| `MEETING_POINT_NOT_ALLOWED` | 422 | Meeting Point not valid for package/Departure |
| `PRICE_CHANGED` | 409 | Client quote no longer matches authoritative server price |
| `IDEMPOTENCY_CONFLICT` | 409 | Same key with different payload |
| `PAYMENT_STAGE_INVALID` | 422 | Stage conflicts with payment plan/current recognized facts |
| `PAYMENT_STAGE_ALREADY_RECOGNIZED` | 409 | Stage already has recognized transaction |
| `PAYMENT_EVIDENCE_NOT_PRIVATE_OR_CLEAN` | 422 | Evidence cannot be accepted |
| `PAYMENT_AMOUNT_MISMATCH` | 409 | Claimed/verified amount differs from expected stage; exception review required |
| `REFUND_EXCEEDS_RECEIVED` | 409 | Refund exceeds source recognized funds/remaining ceiling |
| `REFUND_NOT_APPROVED` | 409 | Payout attempted before approval |
| `REFUND_PROOF_REQUIRED` | 422 | Success cannot be recorded without proof/reference |

## 11. Kesenjangan dan pekerjaan yang masih harus ditutup

Bagian ini memisahkan pekerjaan engineering dari kebijakan bisnis yang belum ditetapkan. Daftar ini bukan daftar pertanyaan meeting NUN.

1. **Runtime SG-001:** field peserta, Booker-level attestation, checkout context/participant slots tersedia pada schema/migration `main`; M1A telah menghapus artefak upload KTP dan guard KTP-specific. Status persistence tidak membuktikan runtime checkout, enkripsi NIK, validasi usia, atau integrasi provider telah selesai; seluruhnya harus dinilai dari source dan pengujian aktual.
2. **Dokumen tambahan per tujuan:** jangan menambah field/dokumen generik. Persyaratan tambahan hanya diproses jika ada ketentuan resmi spesifik untuk tujuan/izin yang ditunjukkan NUN.
3. **Akses Booking setelah checkout:** persistence `PublicBookingAccessGrant` telah tersedia pada `main` melalui M2A, terpisah dari `PublicCheckoutContext`. Runtime cookie/route, expiry/revocation, security, dan E2E masih harus diverifikasi; kehilangan cookie tidak memiliki pemulihan mandiri V1 dan ditangani melalui kanal resmi NUN.
4. **Akses Request/Offer Private Trip:** persistence API-ACCESS-002 melalui `PublicPrivateTripRequestAccessGrant` telah tersedia pada `main` melalui M2A. Provisioning cookie, public read/accept/decline runtime, expiry/revocation behavior, dan E2E masih harus diverifikasi; jangan mengklaim fitur sudah berjalan sebelum acceptance evidence tersedia.
5. **Under/overpayment:** backend wajib menahan transaksi yang tidak cocok sebagai PaymentException dan tidak boleh mengakuinya sebagai PaymentTransaction atau melunasi Booking secara otomatis. Persistence dan backend lifecycle PaymentException/PaymentExceptionApplication/PaymentExceptionResolution telah tersedia pada `main` melalui M3B; RefundPayoutException dan typed proof target tersedia melalui M3B2. Adapter Midtrans dan bukti E2E/deployment tetap merupakan gerbang terpisah. RefundPayoutException proof upload intent/complete/verify/reject/read sudah terhubung ke Media Runtime pada `main`; upload/claim/read untuk PaymentException RETURN_FUNDS dan Finance Expense attachment tetap belum tersedia.
6. **Payment instruction expiry:** instruksi awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan setelah transaksi Booking commit. Deadline `validUntil` otoritatif di server; expiry Booking, pelepasan kapasitas, dan pencabutan instruksi harus atomik/idempoten. Late payment masuk rekonsiliasi dan tidak mengaktifkan ulang Booking atau mengambil kapasitas secara otomatis. Ketentuan ini sudah CLOSED, bukan keputusan NUN yang terbuka.
7. **SLA refund:** belum ada target waktu refund yang dijanjikan kepada pelanggan. Jangan menampilkan SLA publik sebelum ditetapkan; pencatatan refund/payout aktual tetap dapat dilakukan.
8. **Kapasitas setelah pembatalan:** ZiroCraft menetapkan mekanisme pelepasan/penahanan CapacityAllocation berdasarkan hasil pembatalan yang sah, secara konsisten dan idempoten. Jangan meminta NUN menentukan locking atau urutan transaksi.
9. **Refund peserta:** mengikuti policy snapshot H-14 atau lebih awal 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait. Satu Refund yang disetujui memiliki satu payout sukses; multiple successful payout tidak diaktifkan.
10. **Provider pembayaran:** Midtrans telah dipilih untuk QRIS, Virtual Account, dan e-Wallet. Onboarding merchant atas nama Owner, credential, konfigurasi webhook, settlement, dan rekonsiliasi merupakan pekerjaan integrasi ZiroCraft; metode tidak boleh diklaim aktif sebelum konfigurasi dan pengujian berhasil.
11. **Pemisahan aktor persetujuan dan payout:** merupakan keputusan kontrol internal yang dinilai melalui threat/risk dan matriks permission oleh ZiroCraft. Jangan menjadikannya pertanyaan NUN tanpa kebutuhan bisnis yang terbukti.

Proposal token-based participant intake sudah dibatalkan. Alur V1 mengumpulkan seluruh data peserta langsung dalam satu sesi checkout yang diisi Booker. Checkout context dan participant slot hanya identifier teknis sementara untuk mengikat sesi checkout dan urutan peserta; keduanya bukan tautan undangan, akun pelanggan, atau alur intake terpisah. Jangan menghidupkan kembali desain invitation link atau OTP.


## 12. Persyaratan peserta dan pembayaran yang sudah dikonfirmasi klien

### 12.1 Data Booker dan peserta

Data Pemesan wajib: nama lengkap sesuai KTP, nomor WhatsApp yang dinormalisasi dari format 08/62/+62, dan email. Setiap peserta merupakan record individual yang terpisah. Semua form peserta diselesaikan langsung dalam satu sesi checkout website; satu persetujuan Booker pada level checkout mencakup seluruh data peserta. Tidak ada akun pelanggan atau link pengisian peserta terpisah. Backend menggunakan checkout context anonim sementara dan participant slot opaque untuk mengikat setiap form peserta ke slot yang dibuat server serta menjaga urutan peserta. Slot tidak mengikat file, bukan credential, dan tidak membuat langkah login atau tautan bagi peserta. Field wajib setiap peserta:

- nama lengkap sesuai KTP;
- kebijakan kelayakan WNI-only V1 disampaikan pada checkout (tidak ada field nationality/region dan tidak ada pengumpulan paspor); NIK/KTP tidak boleh dianggap otomatis membuktikan kewarganegaraan;
- tanggal lahir (peserta harus sudah berusia minimal 17 tahun saat checkout; server menghitung usia dari tanggal lahir dan waktu checkout; tidak ada alur peserta di bawah 17 tahun atau wali pada V1);
- NIK (16 digit);
- gender;
- nomor WhatsApp peserta;
- alamat terdaftar yang diketik untuk pendaftaran SIMAKSI;
- kode booking pendakian/SIMAKSI resmi;
- nama, hubungan, dan nomor telepon kontak darurat.

Catatan kesehatan/alergi bersifat opsional. V1 hanya menggunakan guest checkout: tidak ada login/registrasi akun pelanggan. Booker dapat mengisi seluruh data peserta pada formulir checkout; setiap peserta tetap memiliki record individual yang lengkap, tetapi tidak perlu mengisi sendiri atau melakukan konfirmasi individual. Integrasi atau lookup TigaDewa ID tidak dianggap tersedia. Peserta harus diberi informasi untuk membawa KTP asli dan dokumen kesehatan saat keberangkatan, mengikuti SOP keselamatan, serta bertanggung jawab atas barang pribadi dan perlengkapan sewaan yang digunakan.

NIK merupakan data identitas sensitif: enkripsi saat tersimpan, masking pada tampilan biasa, permission backend dan access log yang ketat, serta redaksi NIK lengkap dari audit/log biasa. NIK bukan primary key. Format tanggal UI adalah DD/MM/YYYY. NUN V1 tidak menerima atau menyimpan foto/scan KTP; tidak ada batas ukuran, MIME, upload intent, atau scanner KTP.

### 12.2 Aturan pembayaran Midtrans dan rekonsiliasi

- FULL = pembayaran 100% sekaligus; DEPOSIT_AND_BALANCE = satu pembayaran DP tepat 50%, lalu satu kali pelunasan collectibleBalance peserta ACTIVE. Tanpa perubahan peserta, nilainya sama dengan gross sisa setelah DP. Tidak ada cicilan tahap ketiga.
- Semua produk Open Trip dan Private Trip mendukung DP; pilihan FULL tetap tersedia.
- Batas pelunasan adalah paling lambat H-3 sebelum Departure.
- Midtrans dipilih sebagai provider pembayaran V1 untuk QRIS, Virtual Account, dan e-Wallet. Onboarding merchant atas nama Owner, credential, konfigurasi webhook, settlement, dan rekonsiliasi merupakan pekerjaan integrasi; metode tidak boleh diklaim aktif sebelum konfigurasi dan pengujian berhasil.
- Callback Midtrans tervalidasi adalah jalur normal pengakuan pembayaran. Admin dapat melakukan rekonsiliasi terbatas bila callback hilang/bermasalah dengan memeriksa status transaksi pada dashboard/API provider; catat petugas, waktu, referensi provider, alasan, nominal yang diverifikasi, dan AuditEvent. Rekonsiliasi tidak boleh menerima klaim browser atau screenshot pelanggan sebagai bukti penerimaan dana.
- Underpayment/overpayment, nominal/currency/stage mismatch, callback tidak final, atau pembayaran terlambat masuk PaymentException/review dan tidak otomatis dianggap lunas. Tidak ada upload PaymentSubmission/PAYMENT_PROOF untuk NUN V1.
- **Kebijakan konfirmasi Booking:** setelah pembayaran awal agregat berhasil diverifikasi, Booking menjadi `CONFIRMED`. DP 50% atau FULL 100% memenuhi konfirmasi. PaymentObligation dan transaksi provider tetap agregat per Booking; nominal transaksi yang diakui dialokasikan secara internal kepada peserta berdasarkan snapshot harga/komponen dan tahap pembayaran. Alokasi peserta menjadi sumber kebenaran untuk menghitung sisa kewajiban, refund, serta forfeiture H-3 per peserta. Saldo setiap peserta wajib lunas paling lambat H-3. Konfirmasi Booking dan alokasi pembayaran dilakukan atomik. Tidak ada pencatatan attendance atau Operations attendance port.

### 12.3 Batas pembatalan dan refund

Pembatalan oleh NUN: pelanggan memilih refund 100% dari dana yang telah diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan. Pembatalan oleh peserta: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 termasuk H-0 refund 0% dari nominal yang telah dibayar untuk peserta terkait. Reschedule satu kali, minimal H-7 sebelum jadwal awal, tanpa biaya tambahan, harga sama, sesuai ketersediaan. Partial refund didukung; satu payout sukses per Refund, tanpa multiple successful payout. Checkout berbayar production harus mensyaratkan refund policy resmi yang dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot versi. Instruksi, tampilan metode Midtrans, dan status pembayaran ditangani pada halaman Booking/Pembayaran website NUN; halaman menampilkan instruksi/provider reference yang aman dan tidak meminta upload bukti. Tidak ada akun pelanggan atau payment link yang dapat digunakan untuk mengakses Booking lain.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) untuk keputusan terkonfirmasi dan materi onboarding/legal-operasional yang masih menyusul.


### Catatan dependency migration SG-001 legacy KTP

Migration M1A pada PR #128 telah menghapus `TemporaryRestrictedUpload`, guard/constraint KTP_FRONT, dan dependency deferred checkout terhadap bukti KTP dari schema `main`; field alamat terenkripsi kini menggunakan `registered_address_ciphertext`. `PublicCheckoutContext` dan `CheckoutParticipantSlot` tetap dipertahankan untuk alur checkout langsung. Tidak ada endpoint KTP upload atau scanner identitas pada NUN V1. Preflight populated database tetap wajib sebelum deployment; jangan mengubah migration historis yang sudah diterapkan.
