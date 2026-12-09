# Kontrak API Detail V1 — Booking, Private Trip, Pembayaran, Pembatalan, dan Refund

> Status: kontrak endpoint rancangan. Endpoint ini belum dianggap tersedia sampai controller, DTO, authorization, PostgreSQL integration tests, dan OpenAPI ada di main. Nominal dikirim sebagai decimal string; backend adalah sumber kebenaran harga dan kewajiban pembayaran.

## 1. Aturan umum

- Mutasi public wajib `Idempotency-Key`; key terikat scope dan hash payload. Key sama + payload sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan conflict.
- Booking reference, Offer code, UUID, atau URL token bukan bukti otorisasi. Setiap akses ke resource Booking/pembayaran privat memerlukan access context yang diverifikasi; endpoint konten publik tetap dapat dibaca tanpa sesi pelanggan.
- Booking snapshot membekukan product/package/Meeting Point/itinerary/pricing/terms saat transaksi dibuat. Perubahan master tidak mengubah Booking lama.
- Satu Booking V1 memuat satu TravelProduct dan satu Departure, banyak participant, serta optional trip add-ons. Tidak ada multi-trip cart.
- Participant record terpisah per orang; nama duplikat tidak menjadi identity key.
- PaymentSubmission, PaymentVerification, PaymentTransaction, PaymentObligation, Refund, dan RefundPayout adalah entitas terpisah.
- Kebijakan pembatalan/refund peserta yang belum disepakati tidak boleh disimpulkan dari endpoint atau status teknis.
- V1 tidak menyediakan formulir permintaan refund publik. Pelanggan menghubungi Admin melalui kanal resmi; Admin mencatatnya di Dashboard.

## 2. Open Trip Booking

### 2.0 Konteks checkout anonim dan unggahan KTP

| Metode & path | Aktor | Request | Response | Aturan |
|---|---|---|---|---|
| POST `/public/checkout/contexts` | Publik; dibatasi rate | `checkoutKind`, typed target (`departureId` atau `privateTripOfferId`), `participantCount` | Context ID opaque, participant slot ID yang dibuat server, expiry; response menetapkan cookie context host-only Secure/HttpOnly | Tepat satu typed target; jumlah peserta/slot immutable; context ID bukan credential |
| POST `/public/checkout/contexts/{contextId}/participants/{slotId}/ktp-upload-intents` | Cookie context yang sesuai; dibatasi rate | `evidenceType`, `mimeType`, `sizeBytes`, checksum opsional | Upload intent ID, target upload write-only berumur pendek, expiry, dan header wajib | Slot wajib berasal dari context terkait; server menentukan object key dan evidence type yang diizinkan |
| POST `/public/checkout/contexts/{contextId}/uploads/{uploadIntentId}/complete` | Cookie context yang sesuai | Client tidak mengirim hasil scan yang dipercaya | Status verifikasi/scan terkini | Backend secara independen memverifikasi object/version/checksum dan mengantrekan scanning tepercaya; browser tidak dapat menetapkan UPLOADED/CLEAN |
| GET `/public/checkout/contexts/{contextId}/uploads/{uploadIntentId}` | Cookie context yang sesuai | — | Status upload/scan dan expiry yang aman | Tidak mengekspos object key, signed URL, atau metadata evidence |

Checkout context adalah state sesi anonim sementara, bukan akun pelanggan, login, undangan peserta, atau bukti identitas. Context terikat pada satu target checkout dan jumlah peserta yang tidak dapat diubah; perubahan salah satunya mewajibkan pencabutan context lama dan pembuatan context baru. Credential cookie tidak pernah dikembalikan dalam JSON atau ditempatkan pada URL. Semua request API yang mengubah state memvalidasi Origin secara tepat dan perlindungan CSRF. Penerimaan Private Trip juga memerlukan akses penerima Offer yang telah diverifikasi; cookie context saja tidak memberi wewenang menerima Offer.

Nama route di atas merupakan kontrak kanonis lifecycle checkout context; controller/service runtime belum diimplementasikan. Penyelesaian upload hanya meminta server memverifikasi object; status scanner tetap dikendalikan server. KTP tetap merupakan Restricted Evidence dan tidak pernah menggunakan MediaAsset.

### 2.1 Membuat Booking

| Metode & path | Actor / permission | Request | Response |
|---|---|---|---|
| POST `/public/bookings` | Public; rate-limited; cookie checkout context valid (ACTIVE untuk pembuatan pertama atau COMPLETED hanya untuk replay idempotent identik) | Header `Idempotency-Key`; body di bawah | Booking reference, status awal, ringkasan snapshot harga/kewajiban pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie` |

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
      "ktpAddress": "Alamat sesuai KTP",
      "hikingBookingCode": "MRB-2026-001234",
      "checkoutParticipantSlotId": "uuid",
      "ktpUploadIntents": [
        { "evidenceType": "KTP_FRONT", "uploadIntentId": "uuid" }
      ],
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
- DEPOSIT_AND_BALANCE = satu pembayaran DP dengan `depositPercentage` salah satu dari `50`, `60`, atau `70`, lalu satu kali pelunasan seluruh sisa kewajiban. Backend menghitung `depositAmount` dari trusted grand total; nominal bebas dan persentase lain ditolak. Tidak ada cicilan tahap ketiga.
- Transaksi checkout awal mencakup Booking, row BookingParticipant, RestrictedEvidenceRecord + temporary-upload claim, snapshot harga/terms/refund policy, add-on, PaymentObligation, capacity allocation, PublicBookingAccessGrant, BookingStatusHistory, audit, Outbox, hasil idempotency, dan penyelesaian checkout context. `history` berarti BookingStatusHistory, bukan DepartureHistory. Booking dibuat `PENDING_PAYMENT`. Ketika Booking menjadi `CONFIRMED`, peserta eligible masuk ke Departure manifest melalui pembacaan Booking dan CapacityAllocation; tidak dibuat attendance row, check-in record, atau Operations attendance port. Setiap peserta dikirim sebagai objek terpisah dalam payload checkout; jumlahnya harus sama dengan participantCount dan seluruh required fields harus lengkap sebelum commit.
- Form peserta ditampilkan per orang dalam satu sesi checkout website dan dapat seluruhnya diisi oleh Booker. Satu persetujuan Booker mencakup pengiriman data seluruh peserta. Tidak ada akun pelanggan, konfirmasi individual peserta, token intake, undangan/link peserta, delivery channel, reissue, atau OTP. Upload KTP memakai temporary upload intent yang terikat pada anonymous checkout context dan participant slot; bukan RestrictedEvidenceRecord permanen sebelum Booking dibuat.

Contoh response:

```json
{
  "bookingReference": "BK-2027-000001",
  "status": "PENDING_PAYMENT",
  "participantCount": 2,
  "participantSummary": {
    "requiredCount": 2,
    "completedCount": 2
  },
  "currency": "IDR",
  "grandTotal": "2000000.00",
  "paymentObligation": {
    "paymentPlan": "DEPOSIT_AND_BALANCE",
    "amountDue": "2000000.00",
    "depositPercentage": 50,
    "depositAmount": "1000000.00",
    "balanceAmount": "1000000.00",
    "status": "UNPAID"
  }
}
```

Response tidak mengembalikan identity reference lengkap, storage key internal, URL bukti Payment, atau data peserta lain yang tidak dibutuhkan.

Selain response JSON, server mengirim cookie `__Secure-booking-access-{bookingReference}` melalui header `Set-Cookie`. Cookie berisi token acak 256-bit untuk `PublicBookingAccessGrant`; nilai token tidak pernah dimasukkan ke JSON. Detail scope, expiry, rotasi idempotent, dan penanganan kehilangan cookie mengikuti [SG-001 Design V1](../implementation/sg-001-booking-public-checkout-design.md#411-publicbookingaccessgrant-kebutuhan-additive-hasil-audit-silang-api).

### 2.2 Membaca Booking

| Metode & path | Actor / permission | Request | Response | Aturan |
|---|---|---|---|---|
| GET `/public/bookings/{bookingReference}/summary` | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | — | Ringkasan aman Booking, snapshot itinerary/Meeting Point, ringkasan tahap pembayaran | Reference saja tidak cukup |
| GET `/admin/bookings` | `booking.read` | Query status, Departure, date range, reference, pagination | Booking summaries | PII masked by default |
| GET `/admin/bookings/{bookingId}` | `booking.read` | — | Booking detail + snapshots | Sensitive fields require separate PII permissions |

Public summary tidak boleh mengembalikan seluruh data peserta. Booker hanya melihat ringkasan Booking dan informasi pembayaran melalui cookie `PublicBookingAccessGrant` yang diterbitkan server setelah checkout berhasil; booking reference saja tidak memberi akses. Tidak ada magic link, payment link, atau OTP pelanggan. PII peserta tidak otomatis ditampilkan kepada Booker; setiap response dibatasi pada kebutuhan dan access scope. Admin melihat PII minimum sesuai permission dan scope Departure/Booking.

### 2.3 Record peserta dan checkout

BookingParticipant adalah satu record per orang dengan stable `participant_reference`. Full NIK/identity reference bukan primary key dan tidak digunakan sebagai participant ID. Identity reference bila diperlukan dienkripsi; tidak dikembalikan pada response normal dan tidak dicatat di log/AuditEvent.

**Semua data peserta dikumpulkan langsung pada halaman checkout website publik.** Form checkout menampilkan satu bagian untuk setiap peserta dalam satu sesi pemesanan. Payload `POST /public/bookings` membawa `participants[]`; jumlah elemen harus sama dengan `participantCount`. Setiap elemen berisi field wajib peserta, `checkoutParticipantSlotId` opaque yang diterbitkan server, dan `ktpUploadIntents[]` opaque yang masing-masing terikat pada slot yang sama dan evidence type yang diizinkan. Booker mengirim satu deklarasi `bookerAttestation` pada level request/checkout. Upload harus berstatus CLEAN sebelum checkout dapat difinalisasi. Pada transaksi Booking, server membuat satu BookingParticipant dan RestrictedEvidenceRecord permanen untuk peserta tersebut, lalu meng-claim upload intent secara atomik. File KTP tidak diunggah sebagai public MediaAsset.

Tidak ada alur participant intake terpisah: jangan membuat token undangan peserta, secure share link, email/WhatsApp delivery link, endpoint `/public/participant-intake/current`, reissue link oleh Admin, expiry/revocation token, atau OTP. Checkout context dan upload authorization hanya state teknis sementara untuk mengamankan upload file di dalam website; bukan akun pelanggan, bukan link peserta, dan bukan bukti verifikasi identitas. Satu `bookerAttestation` pada checkout adalah pernyataan Booker atas seluruh data peserta yang diserahkan; peserta tidak melakukan konfirmasi individual.

> Kontrak detail field/keamanan/transaksi: [SG-001 Design V1](../implementation/sg-001-booking-public-checkout-design.md). Bagian ini merupakan kontrak API rancangan, bukan runtime yang telah diimplementasikan.

#### Rujukan endpoint checkout context dan unggahan KTP

Daftar endpoint checkout context, slot peserta, upload intent, penyelesaian upload, dan pemeriksaan status hanya didefinisikan pada §2.0. Jangan membuat definisi route kedua pada bagian ini. `POST /public/bookings` didefinisikan pada §2.1; seluruh upload KTP harus berstatus CLEAN dan terikat pada slot peserta yang sama sebelum Booking dapat dibuat.

Aturan implementasi:
- Data Pemesan dan Data Peserta adalah bagian berbeda pada checkout; Booker tetap dicatat sebagai pemesan.
- Setiap peserta disimpan sebagai record independen. Booker dapat mengisi seluruh form peserta dalam satu checkout; setiap peserta tidak perlu mengisi atau mengonfirmasi sendiri.
- Backend memvalidasi kelengkapan dan jumlah data peserta sebelum membuat Booking. Jangan membuat placeholder BookingParticipant dengan `full_name` kosong.
- Setiap peserta memiliki stable opaque reference. NIK tidak pernah menjadi primary key.
- KTP/NIK ditangani sebagai data identitas sensitif: enkripsi saat tersimpan, penyimpanan Restricted Evidence, masking, cakupan permission yang sempit, access logging, dan redaksi audit/log.
- Unggahan KTP V1 maksimum 10 MiB per gambar. Satu konfigurasi backend menjadi sumber kebenaran untuk UI, otorisasi unggahan, kebijakan storage, scanner, dan pengujian. MIME allowlist adalah JPEG/PNG. HEIC dinonaktifkan dan harus ditolak pada V1.
- Additional mountain/permit-specific documents hanya ditambahkan bila ada persyaratan resmi yang terverifikasi.

**Kebijakan kelayakan identitas:** checkout NUN V1 hanya menerima peserta WNI. Ketentuan ini harus disampaikan dengan jelas pada checkout; payload tidak mengumpulkan field `region`, nationality, country, atau passport. Pengumpulan NIK/KTP saja tidak boleh dinyatakan sebagai bukti bahwa kewarganegaraan telah diverifikasi. Kebijakan WNI-only merupakan kebijakan instalasi NUN, bukan pembatas permanen pada database Core. Dukungan WNA di masa depan harus menambahkan model/kontrak dokumen identitas secara aditif (termasuk jenis dokumen dan negara penerbit), bukan menjadikan NIK sebagai kunci identitas universal. Timestamp dan versi Booker-level checkout attestation dibuat oleh server; client hanya mengirim pernyataan dan tidak boleh menentukan timestamp. NIK disimpan sebagai string (bukan JSON number) agar angka nol di depan tidak hilang; server memvalidasi tepat 16 digit sebelum enkripsi. Kosakata `gender` V1 dikendalikan DB CHECK: `MALE`/`FEMALE`, ditampilkan sebagai `Laki-laki`/`Perempuan`. Pemetaan izin khusus tujuan diperiksa saat onboarding tujuan. `POST /public/bookings` mewajibkan `bookerAttestation: true`; server menyimpan `data_attested_by_booker=true`, `data_attested_at`, dan `attestation_text_version='booker-group-data-v1'` pada Booking.

Schema decision:
- SG-001 lama yang mengusulkan `BookingParticipantIntake` token/delivery workflow dibatalkan.
- Baseline main sebelumnya belum memiliki beberapa field peserta dan persistence checkout yang diwajibkan. PR #40 menggabungkan migration Prisma/SQL SG-001 ke `main`, menambahkan field peserta, attestation Booker tingkat Booking, binding slot checkout persisten, serta tabel context/upload sementara; controller/service runtime belum diimplementasikan. Tidak ada tabel token participant-intake.
- Temporary upload harus di-claim menjadi RestrictedEvidenceRecord setelah checkout berhasil. Detail schema/lifecycle/RBAC ada pada [Restricted Evidence dan Checkout Upload Contract](../implementation/restricted-evidence-and-checkout-upload-contract.md) dan [Blueprint Resolusi Schema Gaps V1](../implementation/schema-gap-resolution-blueprint.md).

## 3. Private Trip Request dan Offer

### 3.1 Create Request

| Metode & path | Aktor | Request | Response | Invariant |
|---|---|---|---|---|
| POST `/public/private-trip-requests` | Public; rate-limited; Idempotency-Key | `travelProductId`, `requestedStartDate`, `requestedEndDate?`, `participantCount`, `booker`, `requirements` | Request reference/status | Tidak membuat Booking, Departure allocation final, atau PaymentObligation; mekanisme akses pelanggan setelah submit belum ditetapkan |

Request fields:
- `booker.fullName` wajib; email/phone sesuai contact policy.
- `requirements` adalah structured JSON dengan schema version/allowlist; bukan arbitrary executable content.
- Request status awal SUBMITTED.
- Private Trip request bukan Booking dan tidak menahan capacity kecuali ada kebijakan hold eksplisit yang belum diputuskan.

### 3.2 Admin Request and Offer management

| Metode & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/private-trip-requests` | `booking.private_trip.read` | Filters/status/pagination | Request summaries |
| GET `/admin/private-trip-requests/{requestId}` | `booking.private_trip.read` | — | Request + Offer revisions |
| POST `/admin/private-trip-requests/{requestId}/offers` | `booking.private_trip.offer` | Schedule, participantCount, Meeting Point, itinerary snapshot, lines, currency, validity | DRAFT Offer revision |
| PUT `/admin/private-trip-offers/{offerId}` | `booking.private_trip.offer` | Mutable DRAFT fields | Updated DRAFT revision |
| POST `/admin/private-trip-offers/{offerId}/send` | `booking.private_trip.offer` + step-up per policy | `expectedUpdatedAt` | SENT immutable Offer |
| POST `/admin/private-trip-offers/{offerId}/withdraw` | `booking.private_trip.offer` | `reason` | WITHDRAWN Offer |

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

### 3.3 Accept/decline Offer

| Metode & path | Aktor | Request | Response | Aturan |
|---|---|---|---|---|
| POST `/public/private-trip-offers/{offerCode}/accept` | Request-scoped Offer access yang terverifikasi + matching active checkout context cookie; Idempotency-Key | Acceptance, `participants[]` dengan slot/upload refs, payment plan, satu Booker-level checkout attestation | Booking reference, Departure reference, ringkasan kewajiban pembayaran; cookie `PublicBookingAccessGrant` melalui `Set-Cookie` | Konversi atomik |
| POST `/public/private-trip-offers/{offerCode}/decline` | Request-scoped Offer access yang terverifikasi; Idempotency-Key | Optional reason | Offer status | Offer revision terminal |

**Kesenjangan akses yang ditemukan audit silang:** alur bisnis menetapkan bahwa pelanggan meninjau Offer dan menyetujui/menolak melalui website, tetapi kontrak saat ini belum menyediakan endpoint public untuk membaca Request/Offer dan belum mendefinisikan cara memverifikasi penerima. `offerCode` tidak boleh dianggap credential. Mekanisme ini harus dirancang oleh ZiroCraft melalui request-scoped browser context/access grant yang aman, tanpa membuat akun pelanggan, OTP, magic link, atau participant-intake link. Sampai kontrak tersebut selesai, Private Trip acceptance API belum matang.

Penerimaan penawaran dilakukan melalui halaman checkout/penerimaan penawaran pada website NUN. Pelanggan meninjau Offer yang disepakati, mengisi Data Pemesan dan satu formulir langsung untuk setiap peserta, memilih FULL atau DP, lalu mengirim seluruh data peserta melalui satu Booker-level checkout attestation. Proses penerimaan secara atomik memvalidasi Request/Offer/penerima/kedaluwarsa, membuat atau menetapkan Departure, membuat Booking dan satu BookingParticipant untuk setiap peserta, menyimpan snapshot, alokasi kapasitas GROUP, dan PaymentObligation, kemudian mengubah Offer menjadi ACCEPTED dan Request menjadi CONVERTED. Halaman penerimaan terlebih dahulu membuat checkout context yang terikat pada `privateTripOfferId` tersebut; setiap participant slot dan KTP upload intent juga terikat pada context itu. Request penerimaan wajib membawa cookie context HttpOnly yang sesuai beserta referensi slot/unggahan setiap peserta. Jumlah peserta yang dikirim harus sama dengan `participant_count` Offer yang tidak dapat diubah; aturan claim Restricted Evidence, hasil scan CLEAN, dan idempotency sama dengan Open Trip. Pelanggan tetap berada di website NUN untuk melihat instruksi pembayaran dan mengirim bukti; tidak ada payment link atau participant intake link terpisah. Satu Request hanya dapat memiliki satu Offer yang diterima dan satu Offer hanya dapat menghasilkan satu Booking. Unit kapasitas GROUP adalah satu unit per rombongan Private Trip; `participant_count` tetap dicatat terpisah untuk manifest.

## 4. Kewajiban pembayaran, instruksi, dan pengiriman bukti

### 4.1 Kontrak kewajiban pembayaran

PaymentObligation dibuat oleh orkestrasi Booking; client tidak dapat membuat atau mengubahnya secara langsung.

| Plan | amount_due | payment stages | Required amounts |
|---|---:|---|---|
| FULL | Grand total | FULL | 100% grand total |
| DEPOSIT_AND_BALANCE | Grand total | DEPOSIT then BALANCE | One aggregate DEPOSIT payment at exactly 50%, 60%, or 70% of the Booking grand total, selected by `depositPercentage`; BALANCE is the entire remaining amount |

- Satu PaymentObligation untuk setiap Booking; pembayaran dinilai terhadap grand total agregat Booking, bukan per BookingParticipant.
- Untuk `DEPOSIT_AND_BALANCE`, request wajib memuat `depositPercentage` dan hanya menerima `50`, `60`, atau `70`; backend menghitung `depositAmount = ROUND(amountDue × depositPercentage / 100, 2)`. Nilai `depositAmount` dari client bukan sumber kebenaran dan harus ditolak jika dikirim sebagai input. Untuk `FULL`, `depositPercentage` tidak dikirim.
- Sistem mencatat pembayaran yang diakui secara agregat terhadap kewajiban ini. Sistem tidak mengalokasikan kepemilikan pembayaran, status pembayaran, atau saldo kepada peserta individual; cara rombongan mengumpulkan atau membagi uang berada di luar cakupan sistem.
- PaymentTransaction memiliki keunikan pada pasangan `(payment_obligation_id, payment_stage)`.
- FULL bersifat eksklusif terhadap DEPOSIT/BALANCE.
- Tidak ada cicilan tahap ketiga.
- **Masa berlaku instruksi pembayaran awal checkout publik:** instruksi untuk tahap awal `FULL` atau `DEPOSIT` berlaku selama 15 menit. Penghitungan dimulai hanya setelah transaksi Booking berhasil commit dan instruksi/referensi pembayaran berhasil diterbitkan. Aturan ini berlaku untuk checkout Open Trip dan Private Trip yang ditawarkan secara publik, tanpa membedakan format perjalanan.
- Server menyimpan tenggat absolut pada `PaymentInstruction.valid_until`; field ini wajib untuk instruksi awal `FULL`/`DEPOSIT` yang aktif dan dihitung dari waktu penerbitan yang dicatat server ditambah 15 menit. Tenggat tidak dapat diubah untuk percobaan checkout tersebut. Penggantian/penerbitan ulang instruksi atau pemilihan metode pembayaran lain tidak boleh mengatur ulang atau memperpanjang tenggat awal.
- Aturan 15 menit hanya berlaku untuk pembayaran awal checkout. Aturan ini **tidak** berlaku untuk instruksi `BALANCE` berikutnya; sisa saldo tetap dapat dibayar sampai tenggat H-3 sesuai skema DP. Masa berlaku BALANCE mengikuti tenggat pelunasan H-3, bukan expiry instruksi checkout awal.
- Hitung mundur pada browser hanya untuk tampilan. Jam backend dan `valid_until` yang tersimpan merupakan sumber kebenaran; timestamp atau status hitung mundur dari client tidak pernah diterima sebagai bukti pembayaran tepat waktu.
- Saat tenggat tercapai tanpa pembayaran tepat waktu yang diakui, Booking berubah dari `PENDING_PAYMENT` menjadi `EXPIRED`, `CapacityAllocation` aktif berubah dari `ACTIVE` menjadi `RELEASED` tepat satu kali, dan instruksi pembayaran awal aktif berubah dari `ACTIVE` menjadi `REVOKED`. Status `PaymentObligation` tetap diturunkan dari transaksi yang diakui (biasanya `UNPAID`); jangan membuat status `EXPIRED` baru untuk PaymentInstruction/PaymentObligation. Transisi ini memakai nilai schema yang sudah ada dan tidak memerlukan status atau kolom baru.
- Callback provider yang diterima setelah tenggat dinilai menggunakan timestamp transaksi provider yang terautentikasi, bukan waktu callback diterima. Pembayaran provider yang terbukti selesai sebelum tenggat tidak boleh salah dikategorikan sebagai terlambat hanya karena webhook tertunda; transaksi tersebut masuk rekonsiliasi terhadap status Booking dan kapasitas tersisa. Jika Booking sudah EXPIRED dan kapasitas telah dilepas, pemulihan hanya dapat dilakukan melalui keputusan Admin yang diaudit dan tidak pernah mengambil kapasitas kembali secara otomatis. Pembayaran yang benar-benar terlambat atau ambigu juga masuk rekonsiliasi Admin yang diaudit berdasarkan nominal/mata uang terverifikasi, bukti provider, status Booking, dan kapasitas tersisa. `transferredAt` dari pelanggan atau timestamp browser bukan bukti provider yang tepercaya. Jika kapasitas tidak tersedia, ikuti prosedur refund yang disetujui; jangan pernah menjual melebihi kapasitas.
- Perlombaan proses expiry dan callback/verifikasi pembayaran harus diserialisasi mengikuti urutan lock transaksi kanonis dan bersifat idempoten. Job expiry atau callback duplikat tidak boleh melepas kapasitas dua kali atau mengonfirmasi Booking yang sudah kedaluwarsa.
- Timestamp jatuh tempo dan konsekuensi final bagi peserta yang belum melunasi pada H-3 tetapi masih dapat dihubungi merupakan kebijakan NUN yang terpisah; API tidak boleh mengarang tanggal nullable.
- Status PaymentObligation diturunkan dari agregat PaymentTransaction yang diakui dan jumlah kewajiban pada tingkat Booking; client tidak dapat mengaturnya. `UNPAID` berarti belum ada dana yang diakui; `PARTIALLY_PAID` berarti agregat dana yang diakui lebih besar dari nol tetapi masih di bawah nilai kewajiban; `PAID` berarti agregat dana yang diakui telah memenuhi seluruh kewajiban. Status Booking merupakan lifecycle terpisah: Booking dapat berstatus `CONFIRMED` sementara PaymentObligation masih `PARTIALLY_PAID` dan saldo masih harus dilunasi.

### 4.2 Membaca instruksi pembayaran

Instruksi pembayaran dirender di halaman pembayaran internal website NUN yang terikat pada Booking (misalnya route pembayaran milik website NUN). API memasok instruksi untuk halaman tersebut; API tidak membuat atau mengembalikan hosted payment URL/link terpisah. Alur pelanggan V1 tidak mengarahkan browser ke halaman pembayaran eksternal.

| Metode & path | Aktor | Response | Aturan |
|---|---|---|---|
| GET `/public/bookings/{bookingReference}/payment-instructions` | Cookie `PublicBookingAccessGrant` valid untuk Booking tersebut | `bookingStatus` plus active instruction(s): `paymentStage`, `amountExpected`, `destinationName`, `destinationAccount`, `validUntil` | `validUntil` adalah timestamp ISO 8601 UTC yang dibuat server. Instruksi awal `FULL`/`DEPOSIT` selalu menampilkan deadline yang tersimpan. Jika Booking `EXPIRED`, kembalikan `bookingStatus=EXPIRED` dan array active-instructions kosong; jangan mengembalikan instruksi aktif yang sudah kedaluwarsa. Jangan mengekspos konfigurasi rekening kepada pemanggil yang belum terverifikasi |
| GET `/admin/payments/obligations/{obligationId}` | `payment.obligation.read` | Obligation, recognized transactions and outstanding amount | Read-only |

Manual transfer/evidence verification adalah baseline yang didukung. QRIS, Virtual Account, dan e-Wallet merupakan metode target yang bergantung pada integrasi provider. Integrasi provider harus mempertahankan perjalanan pelanggan di website NUN; jangan mengasumsikan atau menerapkan hosted checkout redirect maupun payment link terpisah.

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

### 4.3.1 Intent unggahan bukti pembayaran

| Metode & path | Aktor | Request | Response | Aturan |
|---|---|---|---|---|
| POST `/public/bookings/{bookingReference}/payment-proof-upload-intents` | Cookie `PublicBookingAccessGrant` valid; rate-limited | `originalFilename`, `mimeType`, `sizeBytes`, `checksum` | `mediaAssetId`, `uploadIntentId`, short-lived upload target, `uploadExpiresAt` | Server creates purpose PAYMENT_PROOF + visibility RESTRICTED; no client purpose; object remains quarantined until scan CLEAN |

Upload intent merupakan bagian dari alur pembayaran website NUN yang sama, bukan hosted checkout atau payment link terpisah. Asset bukti yang kedaluwarsa/tidak terpasang direkonsiliasi oleh proses pembersihan media; asset bukti tidak dapat dipasang ke Booking lain atau purpose lain.

### 4.3 Mengirim bukti pembayaran

| Metode & path | Aktor | Request | Response |
|---|---|---|---|
| POST `/public/bookings/{bookingReference}/payment-submissions` | Verified Booking access; Idempotency-Key | `paymentStage`, `submittedAmount`, `transferReference?`, `transferredAt?`, `proofUploadIntentId` | Submission ID/status, submitted amount, stage |

Rules:
- Submission is a claim, not recognized money.
- Media bukti harus dibuat melalui alur upload Payment dengan purpose PAYMENT_PROOF dan visibility RESTRICTED yang ditetapkan server, dipindai malware, dan tidak dapat diakses publik. Asset CMS_CONTENT/CATALOG_CONTENT tidak dapat dipasang sebagai bukti pembayaran.
- `submittedAmount` records what customer claims to have transferred; it does not override server-calculated expected stage amount.
- Submission yang ditolak dapat dikirim ulang sebagai klaim baru untuk tahap tersebut. Tahap yang sudah diterima tidak dapat dikirim ulang sebagai transaksi yang diakui lainnya.
- Same idempotency key/payload does not create duplicate submission.
- Public caller cannot change PaymentObligation, PaymentTransaction, Booking status or refund state.

### 4.4 Membaca bukti pembayaran

| Metode & path | Permission | Request | Response | Aturan |
|---|---|---|---|---|
| GET `/admin/payments/submissions/{submissionId}/proof` | `payment.submission.proof.read` + Booking scope | Purpose/reason | Short-lived read-only access to PAYMENT_PROOF | Binary read is separate from submission metadata and verification |

## 5. Verifikasi pembayaran dan transaksi yang diakui

| Metode & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/payments/submissions` | `payment.submission.read` | Filters: stage, status, booking reference, date range | Submission metadata; proof access separately scoped |
| GET `/admin/payments/submissions/{submissionId}` | `payment.submission.read` | — | Submission metadata; binary proof requires separate `payment.submission.proof.read` with Booking scope and audit |
| POST `/admin/payments/submissions/{submissionId}/verification` | `payment.submission.verify` + fresh MFA step-up | `decision` ACCEPTED/REJECTED, `verifiedAmount?`, `reason` | PaymentVerification + recognized transaction summary if accepted |

On ACCEPTED:
1. Baca `departure_id` Booking tanpa lock, kunci Departure terlebih dahulu, lalu kunci Booking dan validasi ulang bahwa `Booking.departure_id` masih cocok dengan Departure yang dikunci. Jika tidak cocok, rollback dan ulangi menggunakan Departure terbaru. Setelah itu kunci PaymentObligation → PaymentSubmission sesuai kontrak transaksi.
2. Validate stage is allowed and not already recognized.
3. Verify actual received funds and expected stage amount.
4. Create PaymentVerification ACCEPTED and exactly one PaymentTransaction atomically.
5. Hitung ulang kewajiban dan terapkan transisi Booking yang diizinkan. Saat Booking menjadi `CONFIRMED`, row peserta menjadi eligible untuk manifest Departure melalui pembacaan Booking dan CapacityAllocation yang eligible. Jangan membuat record attendance/check-in atau memanggil attendance port.
6. Write AuditEvent and OutboxMessage.

On REJECTED:
- Record reason/actor/time.
- Do not create PaymentTransaction.
- Submission lama tetap menjadi riwayat terminal; pelanggan dapat mengirim klaim baru untuk tahap tersebut.

Underpayment/overpayment masuk penanganan exception untuk ditinjau Admin dan tidak boleh otomatis menandai tahap/kewajiban sebagai lunas. Audit silang menemukan bahwa schema saat ini belum memiliki aggregate untuk mencatat dana aktual yang diterima tetapi belum dapat diakui sebagai PaymentTransaction. Ini menjadi blocker PAY-EXCEPTION-001: ZiroCraft harus merancang persistence unapplied receipt/payment exception, status penahanan, audit, dan mekanisme rekonsiliasi sebelum kontrak verifikasi dinyatakan final. Jangan membuat aturan otomatis tanpa dasar.

## 6. Permintaan pembatalan oleh pelanggan

V1 tidak menyediakan formulir pembatalan/refund publik. Pelanggan menghubungi kanal resmi NUN; Admin mencatat permintaan tersebut di Dashboard.

| Metode & path | Permission | Request | Response | Aturan |
|---|---|---|---|---|
| POST `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.create` | `requestedByType=CUSTOMER`, `reasonCategory?`, `reason?`, request time | SUBMITTED cancellation request | Admin records customer contact; does not cancel Booking |
| GET `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.review` | — | Request history | One active request per Booking |
| POST `/admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` | `booking.cancellation.review` + fresh step-up | `decision` APPROVED/REJECTED, `decisionReason`, `policyEvaluationSnapshot` | Final request decision | Approval does not automatically release capacity or create payout |

Permintaan pembatalan dan keputusan pembatalan merupakan dua fakta yang berbeda. Pelepasan kapasitas, perubahan state Booking, dan Refund adalah operasi terpisah. Kebijakan yang masih memerlukan keputusan NUN adalah kelayakan pembatalan oleh peserta, nominal refund/perlakuan DP, batas waktu, alasan yang diterima, serta reschedule. ZiroCraft menetapkan mekanisme teknis pelepasan kapasitas secara konsisten dan idempoten setelah hasil pembatalan sah.

## 7. Refund dan pencairan dana

Refund payout proof upload intent dibatasi pada payout attempt tertentu dan membuat purpose REFUND_PROOF + visibility RESTRICTED. Upload intent terikat pada RefundPayoutAttempt tersebut dan hanya dapat di-claim satu kali; asset tidak dapat digunakan ulang untuk RefundPayout atau purpose lain. Binary read menggunakan `payment.refund.payout.proof.read` dengan step-up baru, reason, dan audit.

Refund dikelola Admin; tidak ada formulir refund publik. Refund terhubung ke PaymentTransaction sumber tertentu. Booking dengan DP dan saldo dapat memiliki record Refund terpisah untuk setiap transaksi sumber.

| Metode & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/refunds` | `payment.refund.read` | Filters by Booking, status, date | Refund summaries |
| POST `/admin/bookings/{bookingId}/refunds` | `payment.refund.create` | `paymentTransactionId`, `requestedAmount`, `reason`, optional cancellation/resolution reference | REQUESTED Refund |
| POST `/admin/refunds/{refundId}/decision` | `payment.refund.approve` + fresh MFA step-up | `decision` APPROVED/REJECTED, `approvedAmount?`, `decisionReason` | Refund decision |
| POST `/admin/refunds/{refundId}/payout-attempts` | `payment.refund.payout` + fresh MFA step-up | `intendedAmount`, `externalReference` | PENDING payout attempt |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents` | `payment.refund.payout` + fresh MFA step-up | Metadata file | `mediaAssetId`, `uploadIntentId`, target upload berumur pendek, `uploadExpiresAt`; server menetapkan REFUND_PROOF + RESTRICTED dan mengikat upload intent ke payout attempt yang tepat |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/complete` | `payment.refund.payout` + fresh MFA step-up | Success: `amount`, `payoutReference`, `proofUploadIntentId`, `paidAt`; failure: `failureCode`, `failureReason` | Attempt result; RefundPayout only on success; proof must be REFUND_PROOF + RESTRICTED |
| GET `/admin/refunds/{refundId}/payouts/{payoutId}/proof` | `payment.refund.payout.proof.read` + fresh MFA step-up | Purpose/reason | Akses baca REFUND_PROOF berumur pendek; wajib scope subject dan AuditEvent |

Rules:
- Refund approval is not proof that money was sent.
- Hanya RefundPayout yang berhasil dihitung sebagai uang keluar; RefundPayoutAttempt yang gagal tidak dihitung.
- `PAID` only when successful payout aggregate fulfills approved amount and each successful payout has proof/reference. Payout proof is server-assigned REFUND_PROOF, not CMS media; binary read requires `payment.refund.payout.proof.read`, fresh step-up, reason, and audit.
- Partial payout dan multiple successful transfer dinonaktifkan pada baseline V1. Rekomendasi engineering adalah satu payout sukses untuk setiap Refund yang disetujui. Jangan membuat workflow multi-payout; payout attempt yang gagal tetap dicatat secara terpisah.
- Refund ceiling is checked transactionally against source PaymentTransaction and PaymentObligation; no over-refund.
- Resolution pembatalan oleh operator `FULL_REFUND` berarti 100% dana yang telah diterima; backend menghitung refund yang terhubung ke transaksi sumber. Request tidak boleh menerima nominal bebas dari client.
- Operator cancellation `RESCHEDULE` transfers capacity to another Departure without additional charge and preserves original price snapshot.
- Kebijakan pembatalan yang diminta peserta masih menunggu keputusan NUN; jangan mengarang aturan eligibility atau nominal otomatis.

## 8. Izin dan akses data sensitif

- Public booking/offer/payment routes require verified access context and rate limits; identifiers alone are insufficient.
- Admin Booking read: `booking.read`; participant PII: `participant.pii.read`; full identity: `participant.identity.read_full` with step-up/purpose/audit.
- Payment: `payment.obligation.read`, `payment.submission.read`, `payment.submission.verify`, `payment.submission.proof.read`.
- Refund: `payment.refund.read`, `payment.refund.create`, `payment.refund.approve`, `payment.refund.payout`, `payment.refund.payout.proof.read`.
- Payment verifier does not automatically gain refund approval/payout permission.
- Payment proof media is purpose PAYMENT_PROOF + visibility RESTRICTED; refund payout proof is REFUND_PROOF + RESTRICTED. Binary reads require separate proof-read permissions. Restricted identity documents use separate Restricted Evidence contract.
- Seluruh verifikasi pembayaran, keputusan refund, percobaan/hasil payout, dan pembacaan evidence sensitif harus diaudit. Full NIK, token, binary bukti, atau kredensial bank tidak boleh dimasukkan ke metadata AuditEvent.

## 9. Kode kesalahan domain

| Error code | HTTP | When |
|---|---:|---|
| `BOOKING_NOT_ACCESSIBLE` | 404 | Caller has no verified access to Booking |
| `DEPARTURE_NOT_BOOKABLE` | 409 | Departure/status/booking window invalid |
| `CAPACITY_UNAVAILABLE` | 409 | Atomic allocation fails |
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
| `CANCELLATION_POLICY_UNRESOLVED` | 409 | Workflow cannot auto-decide participant-side policy |

## 10. Kesenjangan dan pekerjaan yang masih harus ditutup

Bagian ini memisahkan pekerjaan engineering dari kebijakan bisnis yang belum ditetapkan. Daftar ini bukan daftar pertanyaan meeting NUN.

1. **Runtime SG-001:** field peserta, Booker-level attestation, checkout context/participant slots, dan persistence unggahan KTP sementara sudah ada pada baseline Prisma/SQL di `main`. Runtime checkout, enkripsi/validasi usia, Restricted Evidence storage/scanner adapter, dan integrasi provider belum boleh diklaim tersedia sebelum dibuktikan pada source dan pengujian.
2. **Dokumen tambahan per tujuan:** jangan menambah field/dokumen generik. Persyaratan tambahan hanya diproses jika ada ketentuan resmi spesifik untuk tujuan/izin yang ditunjukkan NUN.
3. **Akses Booking setelah checkout:** kontrak `PublicBookingAccessGrant` sudah dirancang pada SG-001 dan dokumen lintas domain. Persistence migration serta runtime cookie belum tersedia; kehilangan cookie tidak memiliki pemulihan mandiri V1 dan ditangani melalui kanal resmi NUN.
4. **Akses Request/Offer Private Trip:** API-ACCESS-002 masih terbuka. Website membutuhkan public read Request/Offer dan verifikasi penerima melalui request-scoped browser context/access grant. ZiroCraft menyelesaikan desain ini tanpa akun pelanggan, password, OTP, magic link, atau participant-intake link.
5. **Under/overpayment:** backend wajib menahan transaksi yang tidak cocok dan tidak boleh mengakuinya sebagai PaymentTransaction atau melunasi Booking secara otomatis. Persistence untuk dana aktual yang belum diakui belum tersedia pada schema; PAY-EXCEPTION-001 harus ditutup sebelum kontrak verifikasi/rekonsiliasi Payment dinyatakan final.
6. **Payment instruction expiry:** instruksi awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan setelah transaksi Booking commit. Deadline `validUntil` otoritatif di server; expiry Booking, pelepasan kapasitas, dan pencabutan instruksi harus atomik/idempoten. Late payment masuk rekonsiliasi dan tidak mengaktifkan ulang Booking atau mengambil kapasitas secara otomatis. Ketentuan ini sudah CLOSED, bukan keputusan NUN yang terbuka.
7. **Kebijakan pembatalan peserta dan SLA refund:** masih memerlukan kebijakan bisnis NUN jika alur tersebut akan diaktifkan. Kebijakan pembatalan oleh NUN sudah CONFIRMED dan tidak boleh dicampur dengan pembatalan yang diminta peserta.
8. **Kapasitas setelah pembatalan:** ZiroCraft menetapkan mekanisme pelepasan/penahanan CapacityAllocation berdasarkan hasil pembatalan yang sah, secara konsisten dan idempoten. Jangan meminta NUN menentukan locking atau urutan transaksi.
9. **Partial refund dan multiple payout:** tetap dinonaktifkan pada baseline V1. Rekomendasi engineering adalah satu payout sukses untuk setiap Refund yang disetujui. Tidak perlu meminta keputusan tambahan kecuali NUN memang menghendaki skenario di luar baseline.
10. **Provider pembayaran:** pemilihan provider, konfigurasi webhook, QRIS, Virtual Account, e-Wallet, dan rekonsiliasi manual adalah pekerjaan integrasi ZiroCraft. Ketersediaan metode tidak boleh diklaim sebelum provider benar-benar terintegrasi dan diuji.
11. **Pemisahan aktor persetujuan dan payout:** merupakan keputusan kontrol internal yang dinilai melalui threat/risk dan matriks permission oleh ZiroCraft. Jangan menjadikannya pertanyaan NUN tanpa kebutuhan bisnis yang terbukti.

Proposal token-based participant intake sudah dibatalkan. Alur V1 mengumpulkan seluruh data peserta langsung dalam satu sesi checkout yang diisi Booker. Checkout context dan participant slot hanya identifier teknis sementara untuk mengikat unggahan KTP ke peserta yang tepat; keduanya bukan tautan undangan, akun pelanggan, atau alur intake terpisah. Jangan menghidupkan kembali desain invitation link atau OTP.


## 11. Persyaratan peserta dan pembayaran yang sudah dikonfirmasi klien

### 11.1 Data Booker dan peserta

Data Pemesan wajib: nama lengkap sesuai KTP, nomor WhatsApp yang dinormalisasi dari format 08/62/+62, dan email. Setiap peserta merupakan record individual yang terpisah. Semua form peserta diselesaikan langsung dalam satu sesi checkout website; satu persetujuan Booker pada level checkout mencakup seluruh data peserta. Tidak ada akun pelanggan atau link pengisian peserta terpisah. Backend tetap menggunakan checkout context anonim sementara dan participant slot opaque khusus untuk mengikat file KTP ke orang yang benar; mekanisme ini tidak terlihat sebagai langkah login atau tautan bagi peserta. Field wajib setiap peserta:

- nama lengkap sesuai KTP;
- kebijakan kelayakan WNI-only V1 disampaikan pada checkout (tidak ada field nationality/region dan tidak ada pengumpulan paspor); NIK/KTP tidak boleh dianggap otomatis membuktikan kewarganegaraan;
- tanggal lahir (peserta harus sudah berusia minimal 17 tahun saat checkout; server menghitung usia dari tanggal lahir dan waktu checkout; tidak ada alur peserta di bawah 17 tahun atau wali pada V1);
- NIK (16 digit);
- gender;
- nomor WhatsApp peserta;
- alamat sesuai KTP untuk pendaftaran SIMAKSI;
- kode booking pendakian/SIMAKSI resmi;
- foto KTP sisi depan saja (`KTP_FRONT`);
- nama, hubungan, dan nomor telepon kontak darurat.

Catatan kesehatan/alergi bersifat opsional. V1 hanya menggunakan guest checkout: tidak ada login/registrasi akun pelanggan. Booker dapat mengisi seluruh data peserta pada formulir checkout; setiap peserta tetap memiliki record individual yang lengkap, tetapi tidak perlu mengisi sendiri atau melakukan konfirmasi individual. Integrasi atau lookup TigaDewa ID tidak dianggap tersedia. Peserta harus diberi informasi untuk membawa KTP asli dan dokumen kesehatan saat keberangkatan, mengikuti SOP keselamatan, serta bertanggung jawab atas barang pribadi dan perlengkapan sewaan yang digunakan.

NIK/KTP merupakan data identitas sensitif: enkripsi saat tersimpan, simpan dokumen melalui Restricted Evidence, lakukan masking pada tampilan biasa, gunakan permission backend dan access log yang ketat, serta jangan menyalin NIK/KTP lengkap ke audit/log biasa. NIK bukan primary key. Format tanggal UI adalah DD/MM/YYYY. Baseline unggahan KTP V1 adalah maksimum 10 MiB per gambar; format JPEG/PNG saja, HEIC dinonaktifkan pada V1, dimensi maksimum 12.000 pixel per sisi dan 40 megapixel total. Satu sumber konfigurasi backend mengendalikan UI, otorisasi unggahan, storage, scanner, dan pengujian.

### 11.2 Aturan pembayaran dan rekonsiliasi manual

- FULL = pembayaran 100% sekaligus; DEPOSIT_AND_BALANCE = satu pembayaran DP sebesar 50%, 60%, atau 70%, lalu satu kali pelunasan seluruh sisa kewajiban. Tidak ada cicilan tahap ketiga.
- Semua produk Open Trip dan Private Trip mendukung DP; pilihan FULL tetap tersedia.
- Batas pelunasan adalah paling lambat H-3 sebelum Departure.
- Metode pembayaran yang ditargetkan: QRIS, Virtual Account, dan e-Wallet. Ketersediaan aktual bergantung pada integrasi provider yang dipilih dan tidak boleh dinyatakan sudah tersedia sebelum diverifikasi.
- Admin dapat melakukan rekonsiliasi manual atas penerimaan dana nyata setelah memeriksa mutasi rekening/dashboard provider. Catat petugas, waktu, referensi eksternal, alasan, nominal yang diakui, dan audit event.
- Bukti yang diunggah hanya menjadi PaymentSubmission, bukan PaymentTransaction yang telah diakui. Bukti tidak valid ditolak dan dapat dikirim ulang. Underpayment/overpayment masuk exception/review dan tidak otomatis diterima atau dianggap lunas.
- **Kebijakan konfirmasi Booking:** setelah pembayaran awal berhasil diverifikasi, Booking otomatis menjadi `CONFIRMED`. Pembayaran DP agregat yang dipilih sebesar 50%, 60%, atau 70% dari total Booking sudah mencukupi; pembayaran FULL 100% juga mencukupi. Nominal DP yang diterima dicatat sebagai `depositAmount` agregat Booking dan sisa kewajiban dihitung darinya. Kewajiban dan status pembayaran merupakan agregat pada tingkat Booking; sistem tidak melacak peserta mana yang menyetor bagian pembayaran tertentu. Untuk DP, sisa saldo wajib dilunasi paling lambat H-3. Use case konfirmasi Booking memperbarui Booking dan fakta pembayaran dalam transaksi yang sama. Tidak ada pencatatan attendance, tidak ada Operations attendance port, dan Payment tidak menulis tabel milik Operations.

### 11.3 Batas pembatalan dan refund

Pembatalan oleh NUN: pelanggan memilih refund 100% dari dana yang telah diterima tanpa potongan ATAU reschedule ke tanggal lain tanpa biaya tambahan. Kebijakan pembatalan/refund yang diminta peserta masih menunggu keputusan NUN. Partial refund dan multiple payout dinonaktifkan pada baseline V1; rekomendasi engineering adalah satu payout sukses untuk setiap Refund yang disetujui. Checkout berbayar production harus mensyaratkan refund policy resmi yang dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot versi. Instruksi pembayaran, pengiriman bukti, dan status pembayaran ditangani pada halaman Booking/Pembayaran website NUN; tidak ada payment link terpisah atau redirect hosted-checkout eksternal dalam perjalanan pelanggan V1.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) untuk keputusan terkonfirmasi dan hal yang masih menunggu.
