# Kontrak API Detail V1 — Booking, Private Trip, Payment, Cancellation, dan Refund

> Status: kontrak endpoint rancangan. Endpoint ini belum dianggap tersedia sampai controller, DTO, authorization, PostgreSQL integration tests, dan OpenAPI ada di main. Nominal dikirim sebagai decimal string; backend adalah sumber kebenaran harga dan kewajiban pembayaran.

## 1. Aturan umum

- Mutasi public wajib `Idempotency-Key`; key terikat scope dan hash payload. Key sama + payload sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan conflict.
- Booking reference, Offer code, UUID, atau URL token bukan bukti otorisasi. Setiap public read/mutasi memerlukan verified access context.
- Booking snapshot membekukan product/package/Meeting Point/itinerary/pricing/terms saat transaksi dibuat. Perubahan master tidak mengubah Booking lama.
- Satu Booking V1 memuat satu TravelProduct dan satu Departure, banyak participant, serta optional trip add-ons. Tidak ada multi-trip cart.
- Participant record terpisah per orang; nama duplikat tidak menjadi identity key.
- PaymentSubmission, PaymentVerification, PaymentTransaction, PaymentObligation, Refund, dan RefundPayout adalah entitas terpisah.
- Customer cancellation/refund policy yang belum disepakati tidak boleh disimpulkan dari endpoint atau status teknis.
- Tidak ada public refund request form V1. Customer menghubungi Admin melalui kanal resmi; Admin mencatatnya di Dashboard.

## 2. Open Trip Booking

### 2.0 Checkout context anonim dan unggah KTP

| Method & path | Actor | Request | Response | Rule |
|---|---|---|---|---|
| POST `/public/checkout/contexts` | Public; rate-limited | `checkoutKind`, typed target (`departureId` or `privateTripOfferId`), `participantCount` | Opaque context ID, server-created participant slot IDs, expiry; response sets host-only Secure/HttpOnly context cookie | Exactly one typed target; participant count/slots immutable; context ID is not a credential |
| POST `/public/checkout/contexts/{contextId}/participants/{slotId}/ktp-upload-intents` | Matching context cookie; rate-limited | `evidenceType`, `mimeType`, `sizeBytes`, optional checksum | Upload intent ID, short-lived write-only upload target, expiry and required headers | Slot must belong to context; server chooses object key and allowed evidence type |
| POST `/public/checkout/contexts/{contextId}/uploads/{uploadIntentId}/complete` | Matching context cookie | No trusted scan result supplied by client | Current verification/scan state | Backend independently verifies object/version/checksum and queues trusted scanning; browser cannot set UPLOADED/CLEAN |
| GET `/public/checkout/contexts/{contextId}/uploads/{uploadIntentId}` | Matching context cookie | — | Safe upload/scan state and expiry | No object key, signed URL, or evidence metadata disclosure |

Checkout context merupakan state sesi anonim sementara, bukan akun pelanggan, login, undangan peserta, atau bukti identitas. Context terikat pada satu target checkout dan jumlah peserta yang immutable; perubahan salah satunya mengharuskan pencabutan context lama dan pembuatan context baru. Kredensial cookie tidak pernah dikembalikan dalam JSON atau ditempatkan pada URL. Semua API request yang mengubah data harus memvalidasi Origin secara tepat dan menerapkan perlindungan CSRF. Penerimaan Private Trip juga memerlukan akses penerima Offer yang sudah diverifikasi; cookie context saja tidak memberikan otorisasi untuk menerima Offer.

Nama route di atas merupakan kontrak API kanonis untuk lifecycle checkout context; controller/service runtime belum diimplementasikan. Penyelesaian unggahan hanya meminta server memverifikasi object; status scanner tetap dikendalikan server. KTP tetap berada pada Restricted Evidence dan tidak pernah menggunakan MediaAsset.

### 2.1 Create Booking

| Method & path | Actor / permission | Request | Response |
|---|---|---|---|
| POST `/public/bookings` | Public; rate-limited; matching active checkout context cookie | Header `Idempotency-Key`; body di bawah | Booking reference, initial status, price snapshot summary, payment obligation summary, and internal NUN website payment route |

Request contract:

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

Rules:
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
- Initial checkout transaction mencakup Booking, BookingParticipant rows, RestrictedEvidenceRecord + temporary-upload claim, price/terms/refund-policy snapshots, add-ons, PaymentObligation, capacity allocation, BookingStatusHistory, audit, outbox, idempotency result, dan completion checkout context. `history` berarti BookingStatusHistory, bukan DepartureHistory. Booking dibuat `PENDING_PAYMENT`. Ketika Booking menjadi `CONFIRMED`, peserta eligible masuk ke Departure manifest melalui pembacaan Booking dan CapacityAllocation; tidak dibuat attendance row, check-in record, atau Operations attendance port. Setiap peserta dikirim sebagai objek terpisah dalam payload checkout; jumlahnya harus sama dengan participantCount dan seluruh required fields harus lengkap sebelum commit.
- Form peserta ditampilkan per orang dalam satu sesi checkout website dan dapat seluruhnya diisi oleh Booker. Satu persetujuan Booker mencakup pengiriman data seluruh peserta. Tidak ada akun pelanggan, konfirmasi individual peserta, token intake, undangan/link peserta, delivery channel, reissue, atau OTP. Upload KTP memakai temporary upload intent yang terikat pada anonymous checkout context dan participant slot; bukan RestrictedEvidenceRecord permanen sebelum Booking dibuat.

Response example:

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

Response tidak mengembalikan full identity reference, internal storage key, Payment proof URL, atau data participant lain yang tidak dibutuhkan.

### 2.2 Read Booking

| Method & path | Actor / permission | Request | Response | Rule |
|---|---|---|---|---|
| GET `/public/bookings/{bookingReference}/summary` | Verified Booker/participant access context | — | Safe Booking summary, itinerary/Meeting Point snapshot, payment stage summary | Reference saja tidak cukup |
| GET `/admin/bookings` | `booking.read` | Query status, Departure, date range, reference, pagination | Booking summaries | PII masked by default |
| GET `/admin/bookings/{bookingId}` | `booking.read` | — | Booking detail + snapshots | Sensitive fields require separate PII permissions |

Public summary tidak boleh mengembalikan data semua participant. Booker hanya melihat ringkasan Booking dan informasi pembayaran melalui first-party Booking access context yang dibuat oleh website setelah checkout (misalnya secure same-site session/cookie); booking reference saja tidak memberi akses. Tidak ada magic link, payment link, atau OTP pelanggan. Participant PII tidak otomatis ditampilkan kepada Booker; setiap response dibatasi pada kebutuhan dan access scope. Admin melihat PII minimum sesuai permission dan Departure/Booking scope.

### 2.3 Participant records and checkout

BookingParticipant adalah satu record per orang dengan stable `participant_reference`. Full NIK/identity reference bukan primary key dan tidak digunakan sebagai participant ID. Identity reference bila diperlukan dienkripsi; tidak dikembalikan pada response normal dan tidak dicatat di log/AuditEvent.

**Semua data peserta dikumpulkan langsung pada halaman checkout website publik.** Form checkout menampilkan satu bagian untuk setiap peserta dalam satu sesi pemesanan. Payload `POST /public/bookings` membawa `participants[]`; jumlah elemen harus sama dengan `participantCount`. Setiap elemen berisi field wajib peserta, `checkoutParticipantSlotId` opaque yang diterbitkan server, dan `ktpUploadIntents[]` opaque yang masing-masing terikat pada slot yang sama dan evidence type yang diizinkan. Booker mengirim satu deklarasi `bookerAttestation` pada level request/checkout. Upload harus berstatus CLEAN sebelum checkout dapat difinalisasi. Pada transaksi Booking, server membuat satu BookingParticipant dan RestrictedEvidenceRecord permanen untuk peserta tersebut, lalu meng-claim upload intent secara atomik. File KTP tidak diunggah sebagai public MediaAsset.

Tidak ada alur participant intake terpisah: jangan membuat token undangan peserta, secure share link, email/WhatsApp delivery link, endpoint `/public/participant-intake/current`, reissue link oleh Admin, expiry/revocation token, atau OTP. Checkout context dan upload authorization hanya state teknis sementara untuk mengamankan upload file di dalam website; bukan akun pelanggan, bukan link peserta, dan bukan bukti verifikasi identitas. Satu `bookerAttestation` pada checkout adalah pernyataan Booker atas seluruh data peserta yang diserahkan; peserta tidak melakukan konfirmasi individual.

> Kontrak detail field/security/transaksi: [Rancangan SG-001 V1](../implementation/sg-001-booking-public-checkout-design.md). Bagian ini merupakan rancangan kontrak API, bukan runtime yang sudah diimplementasikan.

#### Checkout context dan KTP upload endpoints (proposed contract)

| Method & path | Access context | Request | Response / invariant |
|---|---|---|---|
| POST `/public/checkout/contexts` | Anonymous public checkout; abuse/rate limit | `checkoutKind`, `participantCount`, and exactly one typed target: `departureId` for OPEN_TRIP_BOOKING or `privateTripOfferId` for PRIVATE_TRIP_OFFER_ACCEPTANCE | Opaque context + participant slot references; Secure/HttpOnly context cookie set by server; target/count become immutable |
| POST `/public/checkout/contexts/{contextId}/participants/{slotId}/ktp-upload-intents` | Active checkout context cookie | `evidenceType` + file metadata, size, MIME, checksum bila tersedia | Upload intent ID + short-lived write-only upload authorization; one object/slot/evidence type |
| POST `/public/checkout/contexts/{contextId}/uploads/{uploadId}/complete` | Same checkout context | Upload completion metadata | Server verifies object/checksum; scan state starts PENDING |
| GET `/public/checkout/contexts/{contextId}/uploads/{uploadId}` | Same checkout context | — | PENDING/CLEAN/REJECTED/ERROR; no storage key or download URL |
| POST `/public/bookings` | Same checkout context + Idempotency-Key | `participants[]` with `ktpUploadIntents[]` per participant | Booking created only when every required evidence-type upload is CLEAN and bound to the matching participant slot |

Route tersebut merupakan rancangan kontrak yang harus diselaraskan dengan kontrak implementasi API. Otorisasi unggah merupakan mekanisme transport internal dari browser ke private storage, bukan tautan untuk pelanggan. Otorisasi hanya mengizinkan penulisan satu object, berlaku singkat, dan tidak pernah dikirim melalui email/WhatsApp. Backend memverifikasi keberadaan object dan hasil scanner; callback penyelesaian dari browser tidak dipercaya sebagai bukti.

Aturan implementasi:
- Data Pemesan dan Data Peserta adalah bagian berbeda pada checkout; Booker tetap dicatat sebagai pemesan.
- Setiap peserta disimpan sebagai record independen. Booker dapat mengisi seluruh form peserta dalam satu checkout; setiap peserta tidak perlu mengisi atau mengonfirmasi sendiri.
- Backend memvalidasi kelengkapan dan jumlah data peserta sebelum membuat Booking. Jangan membuat placeholder BookingParticipant dengan `full_name` kosong.
- Setiap peserta memiliki stable opaque reference. NIK tidak pernah menjadi primary key.
- KTP/NIK ditangani sebagai data identitas sensitif: encryption at rest, restricted evidence storage, masking, permission scope sempit, access logging, dan redaksi audit/log.
- Batas unggah KTP V1 maksimal 10 MiB per gambar. Satu konfigurasi backend menjadi sumber kebenaran untuk UI, otorisasi unggah, kebijakan storage, scanner, dan tests. MIME allowlist adalah JPEG/PNG. HEIC tidak didukung pada V1 dan wajib ditolak.
- Additional mountain/permit-specific documents hanya ditambahkan bila ada persyaratan resmi yang terverifikasi.

**Kebijakan kelayakan identitas:** checkout V1 hanya ditujukan bagi peserta WNI. Informasi kelayakan ini harus disampaikan dengan jelas pada checkout; payload tidak mengumpulkan field `region`, nationality, country, atau passport. Pengumpulan NIK/KTP saja tidak boleh dinyatakan sebagai bukti bahwa kewarganegaraan telah diverifikasi. Prosedur verifikasi operasional yang diwajibkan NUN harus diselesaikan sebagai gate engineering/operasional sebelum peluncuran. Ini bukan pembatasan permanen pada tingkat database: dukungan WNA di masa depan harus menambahkan model/kontrak identity-document secara additive (termasuk jenis dokumen dan negara penerbit), bukan mendefinisikan ulang NIK sebagai kunci identitas universal. Timestamp/version attestation checkout pada tingkat Booker dibuat oleh server; client hanya mengirim deklarasi dan tidak memasok timestamp. NIK harus berupa string (bukan JSON number) agar angka nol di depan tetap terjaga; server memvalidasi tepat 16 digit sebelum enkripsi. Kosakata `gender` V1 dikendalikan oleh DB CHECK: `MALE`/`FEMALE`, ditampilkan sebagai `Laki-laki`/`Perempuan`; pemetaan izin khusus destinasi diperiksa saat onboarding destinasi. `POST /public/bookings` mewajibkan `bookerAttestation: true`; server menyimpan `data_attested_by_booker=true`, `data_attested_at`, dan `attestation_text_version='booker-group-data-v1'` pada Booking.

Schema decision:
- SG-001 lama yang mengusulkan `BookingParticipantIntake` token/delivery workflow dibatalkan.
- Baseline `main` sebelumnya belum memiliki beberapa field peserta dan persistensi checkout yang diwajibkan. PR #40 telah menggabungkan migration Prisma/SQL SG-001 ke `main`, menambahkan field peserta, Booker attestation pada tingkat Booking, pengikatan checkout slot persisten, serta tabel context/unggahan sementara; controller/service runtime masih belum diimplementasikan. Tidak ada tabel token participant-intake.
- Temporary upload harus di-claim menjadi RestrictedEvidenceRecord setelah checkout berhasil. Detail schema/lifecycle/RBAC ada pada [Restricted Evidence dan Checkout Upload Contract](../implementation/restricted-evidence-and-checkout-upload-contract.md) dan [Blueprint Resolusi Schema Gaps V1](../implementation/schema-gap-resolution-blueprint.md).

## 3. Private Trip Request dan Offer

### 3.1 Create Request

| Method & path | Actor | Request | Response | Invariant |
|---|---|---|---|---|
| POST `/public/private-trip-requests` | Public; rate-limited; Idempotency-Key | `travelProductId`, `requestedStartDate`, `requestedEndDate?`, `participantCount`, `booker`, `requirements` | Request reference/status | Tidak membuat Booking, Departure allocation final, atau PaymentObligation |

Request fields:
- `booker.fullName` wajib; email/phone sesuai contact policy.
- `requirements` adalah structured JSON dengan schema version/allowlist; bukan arbitrary executable content.
- Request status awal SUBMITTED.
- Private Trip request bukan Booking dan tidak menahan capacity kecuali ada kebijakan hold eksplisit yang belum diputuskan.

### 3.2 Admin Request and Offer management

| Method & path | Permission | Request | Response |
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

| Method & path | Actor | Request | Response | Rule |
|---|---|---|---|---|
| POST `/public/private-trip-offers/{offerCode}/accept` | Verified Offer recipient + matching active checkout context cookie; Idempotency-Key | Acceptance, `participants[]` with slot/upload refs, payment plan, one Booker-level checkout attestation | Booking reference, Departure reference, payment obligation summary, internal website payment route | Atomic conversion |
| POST `/public/private-trip-offers/{offerCode}/decline` | Verified Offer recipient; Idempotency-Key | Optional reason | Offer status | Offer revision terminal |

Penerimaan Offer dilakukan melalui halaman checkout/penerimaan Offer pada website NUN. Pelanggan meninjau Offer yang disepakati, melengkapi Data Pemesan dan satu form untuk setiap peserta, memilih FULL atau DP, lalu mengirim seluruh data peserta dengan satu Booker attestation pada tingkat checkout. Proses penerimaan secara atomik memvalidasi Request/Offer/penerima/masa berlaku, membuat atau menetapkan Departure, membuat Booking dan satu BookingParticipant untuk setiap peserta, membuat snapshot, alokasi kapasitas GROUP, serta PaymentObligation, kemudian mengubah Offer menjadi ACCEPTED dan Request menjadi CONVERTED. Halaman penerimaan terlebih dahulu membuat checkout context yang terikat pada `privateTripOfferId` tersebut; setiap participant slot dan KTP upload intent terikat pada context itu. Request penerimaan mewajibkan cookie context HttpOnly yang cocok dan menyertakan referensi slot/unggahan setiap peserta. Jumlah peserta yang dikirim harus sama dengan `participant_count` Offer yang immutable; aturan claim Restricted Evidence, status scan CLEAN, dan idempotency sama dengan Open Trip. Pelanggan tetap berada di website NUN untuk instruksi pembayaran dan pengiriman bukti; tidak ada payment link atau tautan participant intake terpisah. Satu Request hanya dapat memiliki satu Offer yang diterima dan satu Offer hanya menghasilkan satu Booking. Unit kapasitas GROUP berarti satu unit untuk satu rombongan Private Trip; `participant_count` tetap disimpan terpisah untuk manifest.

## 4. Payment obligation, instructions, and submission

### 4.1 Payment obligation contract

PaymentObligation dibuat oleh orkestrasi Booking; client tidak dapat membuat atau mengubahnya secara langsung.

| Plan | amount_due | payment stages | Required amounts |
|---|---:|---|---|
| FULL | Grand total | FULL | 100% grand total |
| DEPOSIT_AND_BALANCE | Grand total | DEPOSIT then BALANCE | One aggregate DEPOSIT payment at exactly 50%, 60%, or 70% of the Booking grand total, selected by `depositPercentage`; BALANCE is the entire remaining amount |

- Satu PaymentObligation untuk setiap Booking; pembayaran dihitung terhadap grand total agregat Booking, bukan per BookingParticipant.
- Untuk `DEPOSIT_AND_BALANCE`, request wajib menyertakan `depositPercentage` dan hanya menerima `50`, `60`, atau `70`; backend menghitung `depositAmount = ROUND(amountDue × depositPercentage / 100, 2)`. `depositAmount` yang dikirim client bukan nilai otoritatif dan harus ditolak jika diberikan sebagai input. Untuk `FULL`, `depositPercentage` tidak dikirim.
- Sistem mencatat pembayaran yang diakui secara agregat terhadap kewajiban ini. Sistem tidak mengalokasikan kepemilikan pembayaran, status pembayaran, atau saldo terutang kepada masing-masing peserta; cara rombongan mengumpulkan atau membagi uang berada di luar cakupan sistem.
- PaymentTransaction unique by (payment_obligation_id, payment_stage).
- FULL is exclusive with DEPOSIT/BALANCE.
- No third installment.
- **Masa berlaku instruksi pembayaran awal pada public checkout:** instruksi untuk tahap awal `FULL` atau `DEPOSIT` berlaku selama 15 menit. Penghitungan dimulai hanya setelah transaksi Booking berhasil commit dan payment instruction/reference berhasil diterbitkan. Aturan ini berlaku untuk checkout Open Trip maupun Private Trip yang ditawarkan secara publik, terlepas dari format perjalanan.
- Server menyimpan tenggat absolut pada `PaymentInstruction.valid_until`; field ini wajib untuk instruksi awal `FULL`/`DEPOSIT` yang aktif dan dihitung dari waktu penerbitan yang dicatat server + 15 menit. Tenggat bersifat immutable untuk percobaan checkout tersebut. Mengganti/menerbitkan ulang instruksi atau memilih metode pembayaran lain yang didukung tidak boleh mengatur ulang atau memperpanjang tenggat awal.
- Aturan 15 menit ini hanya berlaku untuk pembayaran awal checkout. Aturan tersebut **tidak** menentukan masa berlaku instruksi `BALANCE` berikutnya; sisa pembayaran tetap jatuh tempo H-3 sesuai jadwal DP yang terpisah. Jangan menerapkan jendela 15 menit awal pada pembayaran H-3 tanpa aturan terpisah yang telah disetujui.
- Hitung mundur pada browser hanya untuk tampilan. Jam backend dan `valid_until` yang tersimpan merupakan sumber kebenaran; timestamp atau state hitung mundur dari client tidak pernah diterima sebagai bukti pembayaran tepat waktu.
- Pada saat tenggat tercapai, jika belum ada pembayaran tepat waktu yang diakui, Booking berpindah dari `PENDING_PAYMENT` ke `EXPIRED`, `CapacityAllocation` aktif berpindah dari `ACTIVE` ke `RELEASED` tepat satu kali, dan instruksi pembayaran awal yang aktif berpindah dari `ACTIVE` ke `REVOKED`. `PaymentObligation` tetap diturunkan dari transaksi yang diakui (umumnya `UNPAID`); jangan membuat status `EXPIRED` baru untuk PaymentInstruction/PaymentObligation. Transisi ini menggunakan nilai schema yang sudah ada dan tidak memerlukan status atau kolom baru.
- Provider callback yang diterima setelah tenggat dievaluasi menggunakan timestamp transaksi provider yang terautentikasi, bukan waktu callback diterima. Pembayaran provider yang terbukti selesai sebelum tenggat tidak boleh salah diklasifikasikan sebagai terlambat hanya karena webhook tertunda; pembayaran tersebut masuk proses rekonsiliasi terhadap status Booking dan sisa kapasitas. Jika Booking sudah EXPIRED dan kapasitas telah dilepas, pemulihan hanya boleh dilakukan melalui keputusan Admin yang diaudit dan tidak pernah mengambil kembali kapasitas secara otomatis. Pembayaran yang benar-benar terlambat atau ambigu juga masuk rekonsiliasi Admin yang diaudit berdasarkan nominal/mata uang terverifikasi, bukti provider, status Booking, dan sisa kapasitas. `transferredAt` dari pelanggan atau timestamp browser bukan bukti provider yang tepercaya. Jika kapasitas tidak tersedia, ikuti prosedur refund yang telah disetujui; jangan menjual melebihi kapasitas.
- Persaingan antara proses expiry dan callback/verifikasi pembayaran harus diserialisasi mengikuti urutan transaction lock kanonis dan bersifat idempotent. Expiry job/callback duplikat tidak boleh melepas kapasitas dua kali atau mengonfirmasi Booking yang sudah expired.
- Timestamp jatuh tempo dan konsekuensi akhir bagi peserta yang melewati H-3 tetapi masih dapat dihubungi merupakan kebijakan NUN yang terpisah; API tidak boleh mengarang tanggal atau konsekuensinya.
- Status PaymentObligation diturunkan dari agregat PaymentTransaction yang diakui dan nominal kewajiban pada tingkat Booking; client tidak dapat menetapkannya. `UNPAID` berarti belum ada nominal yang diakui; `PARTIALLY_PAID` berarti total pembayaran yang diakui lebih besar dari nol tetapi masih di bawah kewajiban; `PAID` berarti total pembayaran yang diakui telah memenuhi seluruh kewajiban. Status Booking merupakan lifecycle terpisah: Booking dapat berstatus `CONFIRMED` sementara PaymentObligation masih `PARTIALLY_PAID` dan masih memiliki sisa tagihan.

### 4.2 Read payment instructions

Instruksi pembayaran dirender di halaman pembayaran internal website NUN yang terikat pada Booking (misalnya route pembayaran milik website NUN). API memasok instruksi untuk halaman tersebut; API tidak membuat atau mengembalikan hosted payment URL/link terpisah. Alur pelanggan V1 tidak mengarahkan browser ke halaman pembayaran eksternal.

| Method & path | Actor | Response | Rule |
|---|---|---|---|
| GET `/public/bookings/{bookingReference}/payment-instructions` | Verified Booking access | `bookingStatus` plus active instruction(s): `paymentStage`, `amountExpected`, `destinationName`, `destinationAccount`, `validUntil` | `validUntil` is an ISO 8601 UTC timestamp generated by the server. Initial `FULL`/`DEPOSIT` instructions always expose the persisted deadline. If Booking is `EXPIRED`, return `bookingStatus=EXPIRED` and an empty active-instructions array; do not return a stale active instruction. Never expose bank configuration to an unverified caller |
| GET `/admin/payments/obligations/{obligationId}` | `payment.obligation.read` | Obligation, recognized transactions and outstanding amount | Read-only |

Manual transfer/evidence verification adalah baseline yang didukung. QRIS, Virtual Account, dan e-Wallet merupakan metode target yang bergantung pada integrasi provider. Integrasi provider harus mempertahankan perjalanan pelanggan di website NUN; jangan mengasumsikan atau menerapkan hosted checkout redirect maupun payment link terpisah.

For the initial `FULL`/`DEPOSIT` instruction, the response includes `bookingStatus` and `activeInstructions[]`; each instruction includes a non-null `validUntil`. A later `BALANCE` instruction may return `validUntil: null` until its separate validity policy is defined. Example while awaiting initial payment:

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

After expiry the response is `{"bookingStatus":"EXPIRED","activeInstructions":[]}`. The API does not introduce a new `EXPIRED` PaymentInstruction status: persisted instruction status is `REVOKED`, Booking status is `EXPIRED`, and the capacity allocation is `RELEASED`. The initial 15-minute rule does not determine validity for a later `BALANCE` instruction.

### 4.3.1 Payment proof upload intent

| Method & path | Actor | Request | Response | Rule |
|---|---|---|---|---|
| POST `/public/bookings/{bookingReference}/payment-proof-upload-intents` | Verified Booking access; rate-limited | `originalFilename`, `mimeType`, `sizeBytes`, `checksum` | `mediaAssetId`, `uploadIntentId`, short-lived upload target, `uploadExpiresAt` | Server creates purpose PAYMENT_PROOF + visibility RESTRICTED; no client purpose; object remains quarantined until scan CLEAN |

Upload intent merupakan bagian dari alur pembayaran pada website NUN yang sudah ada, bukan hosted checkout atau payment link terpisah. Proof asset yang kedaluwarsa/tidak terpasang direkonsiliasi melalui proses pembersihan media; proof asset tidak dapat dipasang pada Booking lain atau purpose lain.

### 4.3 Submit payment evidence

| Method & path | Actor | Request | Response |
|---|---|---|---|
| POST `/public/bookings/{bookingReference}/payment-submissions` | Verified Booking access; Idempotency-Key | `paymentStage`, `submittedAmount`, `transferReference?`, `transferredAt?`, `proofUploadIntentId` | Submission ID/status, submitted amount, stage |

Rules:
- Submission merupakan klaim pembayaran, bukan uang yang sudah diakui.
- Proof media harus dibuat melalui alur unggah Payment dengan purpose PAYMENT_PROOF dan visibility RESTRICTED yang ditetapkan server, diperiksa malware, dan tidak pernah dapat diakses secara publik. Asset CMS_CONTENT/CATALOG_CONTENT tidak dapat dipasang sebagai bukti pembayaran.
- `submittedAmount` mencatat nominal yang diklaim telah ditransfer pelanggan; field ini tidak menggantikan nominal tahap pembayaran yang dihitung server.
- Submission yang ditolak dapat dikirim ulang sebagai klaim baru untuk tahap tersebut. Tahap yang telah diterima tidak dapat dikirim ulang sebagai transaksi yang diakui lainnya.
- Idempotency key/payload yang sama tidak membuat submission duplikat.
- Public caller cannot change PaymentObligation, PaymentTransaction, Booking status or refund state.

### 4.4 Read payment proof

| Method & path | Permission | Request | Response | Rule |
|---|---|---|---|---|
| GET `/admin/payments/submissions/{submissionId}/proof` | `payment.submission.proof.read` + Booking scope | Purpose/reason | Short-lived read-only access to PAYMENT_PROOF | Binary read is separate from submission metadata and verification |

## 5. Payment verification and recognized transaction

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/payments/submissions` | `payment.submission.read` | Filters: stage, status, booking reference, date range | Submission metadata; proof access separately scoped |
| GET `/admin/payments/submissions/{submissionId}` | `payment.submission.read` | — | Submission metadata; binary proof requires separate `payment.submission.proof.read` with Booking scope and audit |
| POST `/admin/payments/submissions/{submissionId}/verification` | `payment.submission.verify` + fresh MFA step-up | `decision` ACCEPTED/REJECTED, `verifiedAmount?`, `reason` | PaymentVerification + recognized transaction summary if accepted |

On ACCEPTED:
1. Read Booking `departure_id` without lock, lock Departure first, then Booking and revalidate that `Booking.departure_id` still matches the locked Departure; if not, rollback/retry with the latest Departure. Then lock PaymentObligation → PaymentSubmission according to transaction contract.
2. Validate stage is allowed and not already recognized.
3. Verify actual received funds and expected stage amount.
4. Create PaymentVerification ACCEPTED and exactly one PaymentTransaction atomically.
5. Recalculate the obligation and apply the allowed Booking transition. When Booking becomes `CONFIRMED`, participant rows become eligible for the Departure manifest through Booking and eligible CapacityAllocation reads. Do not create attendance/check-in records or call an attendance port.
6. Write AuditEvent and OutboxMessage.

On REJECTED:
- Record reason/actor/time.
- Do not create PaymentTransaction.
- Submission tetap menjadi record historis dan terminal; pelanggan dapat mengirim klaim baru untuk tahap tersebut.

Pembayaran kurang/lebih merupakan pengecualian yang harus ditinjau Admin dan tidak boleh otomatis menandai tahap/kewajiban sebagai lunas. Penyelesaian operasional yang tepat (tolak/kirim ulang, akui sebagian, kembalikan kelebihan, atau penanganan lain) masih menjadi keputusan terbuka; jangan menambahkan aturan otomatis secara diam-diam. Schema saat ini mendukung keputusan ACCEPTED/REJECTED, sehingga state pengecualian baru memerlukan tinjauan lifecycle/schema secara eksplisit.

## 6. Customer cancellation request

Tidak ada asumsi form pembatalan/refund publik. Pelanggan menghubungi telepon/WhatsApp Admin resmi; Admin mencatat permintaan tersebut.

| Method & path | Permission | Request | Response | Rule |
|---|---|---|---|---|
| POST `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.create` | `requestedByType=CUSTOMER`, `reasonCategory?`, `reason?`, request time | SUBMITTED cancellation request | Admin records customer contact; does not cancel Booking |
| GET `/admin/bookings/{bookingId}/cancellation-requests` | `booking.cancellation.review` | — | Request history | One active request per Booking |
| POST `/admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` | `booking.cancellation.review` + fresh step-up | `decision` APPROVED/REJECTED, `decisionReason`, `policyEvaluationSnapshot` | Final request decision | Approval does not automatically release capacity or create payout |

Cancellation request dan keputusan pembatalan merupakan hal berbeda. Pelepasan kapasitas, perubahan status Booking, dan Refund adalah operasi terpisah. Kelayakan dari sisi peserta, nominal refund/potongan DP, waktu, serta kebijakan pelepasan kapasitas masih belum diputuskan sampai NUN mengonfirmasinya.

## 7. Refund and payout

Refund payout proof upload intent dibatasi pada satu payout attempt tertentu dan membuat asset dengan purpose REFUND_PROOF serta visibility RESTRICTED. Upload intent terikat pada RefundPayoutAttempt tersebut dan hanya dapat di-claim satu kali; asset tidak dapat digunakan ulang untuk RefundPayout lain atau purpose lain. Pembacaan binary memerlukan `payment.refund.payout.proof.read`, step-up terbaru, alasan, dan audit.

Refund dikelola Admin; tidak ada form refund publik. Refund terhubung ke PaymentTransaction sumber tertentu. Karena itu, Booking dengan DP dan pelunasan dapat memiliki record Refund terpisah untuk setiap transaksi sumber.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/refunds` | `payment.refund.read` | Filters by Booking, status, date | Refund summaries |
| POST `/admin/bookings/{bookingId}/refunds` | `payment.refund.create` | `paymentTransactionId`, `requestedAmount`, `reason`, optional cancellation/resolution reference | REQUESTED Refund |
| POST `/admin/refunds/{refundId}/decision` | `payment.refund.approve` + fresh MFA step-up | `decision` APPROVED/REJECTED, `approvedAmount?`, `decisionReason` | Refund decision |
| POST `/admin/refunds/{refundId}/payout-attempts` | `payment.refund.payout` + fresh MFA step-up | `intendedAmount`, `externalReference` | PENDING payout attempt |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents` | `payment.refund.payout` + fresh MFA step-up | File metadata | `mediaAssetId`, `uploadIntentId`, short-lived upload target, `uploadExpiresAt` | Server assigns REFUND_PROOF + RESTRICTED and binds upload intent to the specific payout attempt |
| POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/complete` | `payment.refund.payout` + fresh MFA step-up | Success: `amount`, `payoutReference`, `proofUploadIntentId`, `paidAt`; failure: `failureCode`, `failureReason` | Attempt result; RefundPayout only on success; proof must be REFUND_PROOF + RESTRICTED |
| GET `/admin/refunds/{refundId}/payouts/{payoutId}/proof` | `payment.refund.payout.proof.read` + fresh MFA step-up | Purpose/reason | Short-lived read-only REFUND_PROOF access | Subject scope and AuditEvent required |

Rules:
- Persetujuan Refund bukan bukti bahwa uang telah dikirim.
- Hanya RefundPayout yang berhasil dihitung sebagai uang keluar; RefundPayoutAttempt yang gagal tidak dihitung.
- Status `PAID` hanya diberikan ketika agregat payout berhasil memenuhi nominal yang disetujui dan setiap payout berhasil memiliki bukti/referensi. Payout proof menggunakan REFUND_PROOF yang ditetapkan server, bukan CMS media; pembacaan binary memerlukan `payment.refund.payout.proof.read`, step-up terbaru, alasan, dan audit.
- Payout sebagian/beberapa transfer berhasil tetap dinonaktifkan sampai ada keputusan eksplisit dari NUN. Jangan menyimpulkan adanya workflow multi-payout; payout attempt yang gagal tetap dicatat secara terpisah.
- Batas maksimal Refund diperiksa dalam transaksi terhadap PaymentTransaction sumber dan PaymentObligation; tidak boleh terjadi over-refund.
- Resolusi pembatalan oleh operator `FULL_REFUND` berarti 100% dana yang telah diterima; backend menghitung refund yang terhubung ke transaksi sumber. Backend tidak boleh menerima nominal bebas dari client.
- Pembatalan oleh operator dengan pilihan `RESCHEDULE` memindahkan kapasitas ke Departure lain tanpa biaya tambahan dan mempertahankan snapshot harga awal.
- Kebijakan pembatalan yang diminta pelanggan masih belum diputuskan; jangan mengarang aturan otomatis mengenai kelayakan atau nominal.

## 8. Permission and sensitive access

- Route Booking/Offer/Payment publik mewajibkan access context terverifikasi dan rate limit; identifier saja tidak cukup.
- Admin Booking read: `booking.read`; participant PII: `participant.pii.read`; full identity: `participant.identity.read_full` with step-up/purpose/audit.
- Payment: `payment.obligation.read`, `payment.submission.read`, `payment.submission.verify`, `payment.submission.proof.read`.
- Refund: `payment.refund.read`, `payment.refund.create`, `payment.refund.approve`, `payment.refund.payout`, `payment.refund.payout.proof.read`.
- Payment verifier tidak otomatis memperoleh permission persetujuan/pencairan refund.
- Payment proof media menggunakan purpose PAYMENT_PROOF + visibility RESTRICTED; refund payout proof menggunakan REFUND_PROOF + RESTRICTED. Pembacaan binary memerlukan permission proof-read terpisah. Dokumen identitas terbatas menggunakan kontrak Restricted Evidence yang terpisah.
- All payment verification, refund decisions, payout attempts/results and sensitive evidence reads are audited. No full NIK, token, proof binary or bank credentials in AuditEvent metadata.

## 9. Domain errors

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

## 10. Open schema/API decisions before implementation

1. SG-001 participant fields, Booker-level attestation, checkout context/participant slots, and temporary KTP upload persistence are implemented in the main Prisma/SQL baseline (PR #40); runtime checkout and provider/scanner adapters remain unimplemented.
2. Required participant fields and KTP-front-only V1 rule are confirmed; product/mountain-specific additional documents require a verified official requirement.
3. Verified Booker/participant access mechanism for public Booking summary, payment submission and Offer acceptance.
4. Under/overpayment operational resolution and whether an exception state/model is required.
5. The initial FULL/DEPOSIT payment-instruction expiry is closed at 15 minutes after successful issuance, with server-authoritative `validUntil`, atomic Booking expiry/capacity release/instruction revocation, and late-payment reconciliation. Still open: final H-3 consequence for a reachable participant, later BALANCE instruction validity, and any separate payment resubmission window.
6. Customer cancellation eligibility, DP treatment, refund amount and refund SLA start clock.
7. Capacity release timing after participant cancellation.
8. Partial payout remains disabled; confirm whether single payout per Refund is the operational rule.
9. Provider gateway/webhook and QRIS/manual bank transfer configuration details.
10. Whether Admin must separate refund approval and payout actors in every installation.



Proposal SG-001 token-based participant intake telah dibatalkan. Lihat [Blueprint Resolusi Schema Gaps V1](../implementation/schema-gap-resolution-blueprint.md) untuk audit ulang apakah BookingParticipant yang ada perlu penyesuaian agar mendukung data checkout langsung. Jangan membuat ulang participant invitation link atau OTP.


## 9. Client-confirmed participant and payment requirements

### 9.1 Booker and participant intake

Data Pemesan wajib: full name as on KTP, WhatsApp phone normalized from 08/62/+62, and email. Each participant is an independent record. Semua form peserta diselesaikan langsung dalam satu sesi checkout website; satu persetujuan Booker pada level checkout mencakup seluruh data peserta. Tidak ada akun pelanggan atau link pengisian peserta terpisah. Backend tetap menggunakan checkout context anonim sementara dan participant slot opaque khusus untuk mengikat file KTP ke orang yang benar; mekanisme ini tidak terlihat sebagai langkah login atau tautan bagi peserta. Required participant fields:

- full name as on KTP;
- WNI-only V1 eligibility is communicated at checkout (no nationality/region field is submitted); any required verification procedure remains a pre-launch gate;
- date of birth (participant must already be at least 17 years old at checkout; server calculates age from DOB and checkout time; no under-17/guardian flow in V1);
- NIK (16 digits);
- gender;
- participant WhatsApp phone;
- address as on KTP for SIMAKSI registration;
- official hiking/SIMAKSI booking code;
- KTP front image only (`KTP_FRONT`);
- emergency contact name, relationship, and phone.

Health/allergy notes are optional. V1 uses guest checkout only: no customer account login/registration. Booker may enter all participants' data in the checkout forms; every participant still has a complete individual record, but no participant self-entry or individual confirmation is required. TigaDewa ID lookup/integration is not assumed to exist. Participants must be informed to bring original KTP and health documents at departure, follow safety SOP, and take responsibility for personal belongings and rented equipment.

NIK/KTP are sensitive identity data: encrypt at rest, store documents in restricted evidence handling, mask normal display, use narrow backend permissions and access logs, and never copy full NIK/KTP into ordinary audit/log events. NIK is not a primary key. UI date format is DD/MM/YYYY. V1 KTP upload baseline is 10 MiB per image; JPEG/PNG, with HEIC disabled until decoder/scanner capability is verified. One backend configuration source controls UI, upload authorization, storage, scanner and tests.

### 9.2 Payment rules and manual reconciliation

- FULL = 100% once; DEPOSIT_AND_BALANCE = one DP payment at 50%, 60%, or 70%, then one final payment of the entire remainder. No third installment.
- All Open Trip and Private Trip products support DP; FULL remains available.
- Balance deadline is no later than H-3 before Departure.
- Target payment methods: QRIS, Virtual Account, and e-Wallet. Actual provider availability depends on the selected provider integration and must not be represented as implemented until verified.
- Admin may manually reconcile a real receipt after checking bank statement/provider dashboard. Record operator, timestamp, external reference, reason, recognized amount, and audit event.
- Uploaded proof is only a PaymentSubmission, not an acknowledged PaymentTransaction. Invalid proof is rejected and may be resubmitted. Under/overpayment is exception/review and is not automatically accepted or treated as paid.
- Booking confirmation policy: once the initial payment is successfully verified, Booking automatically becomes `CONFIRMED`. A verified aggregate DP payment selected at 50%, 60%, or 70% of the total Booking amount is sufficient; a verified FULL payment (100%) is sufficient. The actual accepted DP amount is recorded as the Booking's aggregate `depositAmount`, and the remaining obligation is calculated from it. The payment obligation and payment status are Booking-level aggregates; the system does not track which participant supplied any portion of the payment. For DP, the remaining balance remains due no later than H-3. The confirmation use case registers Operations attendance in the same transaction; Payment does not write Operations tables directly.

### 9.3 Refund and cancellation boundary

Operator/NUN cancellation: customer chooses 100% refund of money received without deduction OR reschedule to another date without extra charge. Participant-side cancellation/refund policy remains pending. Partial/multiple payout is disabled until NUN approval; recommended V1 is one successful payout per approved Refund. Production paid checkout is recommended to require a published, displayed, accepted refund policy snapshot; final go-live gate remains pending NUN. Payment instructions, proof submission, and payment status are handled on the NUN website's own booking/payment page; no separate payment link or external hosted-checkout redirect is part of the V1 customer journey.

See [Client Decision Register](../business/client-decisions-and-open-items.md) for confirmed decisions and open items.
