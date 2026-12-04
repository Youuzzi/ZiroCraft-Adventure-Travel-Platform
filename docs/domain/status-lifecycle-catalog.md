# Katalog Status dan Lifecycle Domain V1

> Status: Konsolidasi state yang sudah tertulis pada workflow dan spesifikasi transaksi, 4 Desember 2026. Dokumen ini **bukan persetujuan final seluruh CHECK allowlist**. Nilai yang disebut eksplisit sebagai baseline dapat dipertahankan; nilai yang masih berupa kandidat atau belum didefinisikan harus ditutup sebelum DDL.

## 1. Prinsip

1. Status hanya menyatakan lifecycle satu aggregate/record. Jangan menyatukan status Booking, kewajiban pembayaran, bukti transfer, transaksi pembayaran, refund, atau pelaksanaan trip.
2. Status pembayaran yang diturunkan dari transaksi tidak boleh menjadi fakta independen yang dapat diedit bebas.
3. PaymentTransaction adalah fakta uang yang diakui dan tidak mempunyai status VOID/IGNORED. Koreksi memakai reversal/adjustment yang diaudit.
4. Status terminal tidak boleh diubah kembali tanpa use case koreksi eksplisit dan audit.
5. Setiap transisi harus memeriksa status asal, aktor/permission, waktu, dan invariant aggregate di dalam transaksi.
6. CHECK allowlist database membatasi nilai yang boleh disimpan; state machine aplikasi membatasi transisi yang boleh dilakukan. Keduanya dibutuhkan.
7. Jangan menambahkan status hanya agar proses teknis terasa mudah. Status worker harus merepresentasikan lease/retry yang benar-benar dipakai.

## 2. Lifecycle yang sudah terdokumentasi

### 2.1 Booking

| Status | Makna | Sumber |
|---|---|---|
| `PENDING_PAYMENT` | Booking dibuat dan menunggu pembayaran sesuai payment plan | Workflow V1 |
| `CONFIRMED` | Syarat konfirmasi Booking terpenuhi | Workflow V1 |
| `CANCELLED` | Dibatalkan melalui proses resmi | Workflow V1 |
| `EXPIRED` | Masa berlaku/hold yang memang ditetapkan telah habis | Workflow V1 |
| `COMPLETED` | Perjalanan selesai | Workflow V1 |

Transisi awal dan transisi pembatalan/expiry sudah dijelaskan. Aturan kapan DP cukup untuk `CONFIRMED`, apakah harus lunas, serta kapan pembayaran terlambat masih perlu keputusan bisnis. Jangan mengasumsikan status baru `PARTIALLY_CONFIRMED` atau `OVERDUE` pada Booking; keterlambatan pembayaran milik PaymentObligation.

### 2.2 PaymentObligation

| Status kandidat | Makna |
|---|---|
| `UNPAID` | Belum ada PaymentTransaction yang diakui |
| `PARTIALLY_PAID` | Tahap DP telah diakui dan saldo masih ada |
| `PAID` | Total kewajiban telah terpenuhi |

`OVERDUE` bukan state tersimpan pada baseline: kondisi ini diturunkan dari deadline yang terlewati dan saldo yang masih ada. Jika kelak diperlukan event/audit overdue, catat sebagai kejadian tanpa menjadikannya status kewajiban yang dapat diedit. `CANCELLED` juga tidak ditambahkan sebagai state PaymentObligation; pembatalan Booking tidak dengan sendirinya menghapus kewajiban atau menyelesaikan Refund. Refund tidak mengganti status kewajiban menjadi REFUNDED; status refund dihitung dari lifecycle Refund terpisah dan nilai pembayaran bersih.

### 2.3 PaymentSubmission

| Status kandidat | Makna |
|---|---|
| `PENDING_VERIFICATION` | Bukti/klaim pembayaran menunggu pemeriksaan |
| `ACCEPTED` | Submission diterima dan menghasilkan PaymentTransaction dalam transaksi yang sama |
| `REJECTED` | Submission ditolak dengan alasan |
| `WITHDRAWN` | Pengirim menarik submission sesuai aturan |

`ACCEPTED` hanya sah bila verifikasi dan pembuatan fakta PaymentTransaction berhasil atomik. Jika bukti diterima tetapi transaksi gagal dibuat, seluruh keputusan harus rollback.

### 2.4 PaymentVerification

Kolom `decision` merepresentasikan keputusan verifikasi, bukan lifecycle pembayaran. Nilai yang terdokumentasi adalah `ACCEPTED` dan `REJECTED`. Satu submission memiliki maksimal satu keputusan final; keputusan harus mencatat aktor, waktu, alasan, dan nominal terverifikasi bila diterima.

### 2.5 PaymentTransaction

Tidak memiliki kolom status. Baris hanya dibuat untuk uang yang telah diakui. FULL eksklusif dari DEPOSIT/BALANCE; untuk DEPOSIT_AND_BALANCE, BALANCE hanya diakui setelah DEPOSIT dan sebesar sisa kewajiban. Tidak ada cicilan tahap ketiga.

### 2.6 PrivateTripOffer

Nilai yang disebut eksplisit oleh aturan transisi:
- `SENT`: penawaran telah dikirim dan dapat diterima sampai valid_until.
- `ACCEPTED`: pelanggan menerima penawaran dan konversi Booking berhasil atomik.
- `SUPERSEDED`: revisi lama digantikan revisi baru.
- `EXPIRED`: masa berlaku habis sebelum diterima.

Status sebelum pengiriman (misalnya draft) dan penolakan eksplisit oleh pelanggan belum didefinisikan sebagai state tersendiri pada kontrak saat ini; jangan masukkan ke CHECK sebelum keputusan. `ACCEPTED` hanya satu revisi per PrivateTripRequest dan tidak boleh diedit. Revisi baru dibuat untuk perubahan material. `SUPERSEDED` dan `EXPIRED` merupakan status terminal untuk revisi tersebut.

### 2.7 Refund

Lifecycle konseptual Refund:
- `REQUESTED` → `APPROVED` atau `REJECTED`.
- `APPROVED` → `PROCESSING` atau `CANCELLED`.
- `PROCESSING` → `PARTIALLY_PAID` atau `PAID`; dapat menjadi `CANCELLED` hanya melalui keputusan berwenang.

Aturan:
- `PAID` hanya setelah agregat payout sukses memenuhi approved_amount; approval bukan bukti transfer.
- Kegagalan transfer dicatat sebagai `refund_payout_attempts.status = FAILED`; Refund tetap `PROCESSING` selama kewajiban belum selesai dan belum dibatalkan secara sah.
- `PARTIALLY_PAID` hanya digunakan bila kebijakan owner mengizinkan payout sebagian; struktur mendukungnya tetapi fitur tidak aktif secara default.
- `CANCELLED` harus memiliki alasan/aktor yang berwenang.
- Total refund yang selesai dan sudah berkomitmen tidak boleh melebihi pembayaran bersih yang diterima atau transaksi sumber.
- Booking `CANCELLED` tidak otomatis membuat Refund `PAID`.

### 2.8 CMS publication dan versioning

- `pages` dan katalog `travel_products` memakai fixed template dan field terstruktur; CMS V1 bukan page builder.
- Publication lifecycle untuk konten: `DRAFT` → `PUBLISHED`; `UNPUBLISHED` berarti konten tidak tampil publik tetapi tetap tersimpan. Preview adalah mode baca draft, bukan status tersendiri.
- Edit pada konten yang sudah published membuat revision baru. Konten publik tetap memakai published snapshot sampai Admin melakukan publish eksplisit.
- `page_revisions` dan `travel_product_revisions` menyimpan revision snapshot. Publish menerapkan snapshot terpilih secara atomik; media publik harus berstatus scan-clean dan public-visible.
- Allowlist final dan transisi teknis diturunkan ke migration setelah CMS contract test, bukan ditebak dari UI toggle ON/OFF.

### 2.9 Pembatalan Departure oleh NUN

- `departure_cancellation_events` mencatat peristiwa pembatalan oleh operator pada Departure.
- `departure_cancellation_resolutions` mencatat keputusan per Booking terdampak: `FULL_REFUND` atau `RESCHEDULE`.
- FULL_REFUND berarti mengembalikan 100% dana yang telah diterima tanpa potongan; Refund baru PAID setelah payout sukses.
- RESCHEDULE berarti pemindahan ke Departure lain tanpa biaya tambahan untuk reschedule; snapshot harga awal tidak ditulis ulang.
- Status event/resolution dan transisinya harus ditetapkan sebagai state machine aplikasi sebelum CHECK final. Jangan menggunakan `booking_cancellation_requests` untuk operator cancellation.

### TripExecution dan Departure history

- Satu `trip_executions` per Departure; status execution terpisah dari status Departure.
- TripExecution merekam operasi (mulai/selesai, checklist, kru, catatan); Departure History merekam snapshot final setelah selesai/dibatalkan.
- Historical roster membedakan `was_present` dan `actually_departed`; keduanya dapat belum diketahui sampai roster difinalisasi.
- Departure history revision bersifat append-only; koreksi membuat revision baru. Identitas personal tidak disalin sebagai NIK/nama ke snapshot.

| `data_retention_policies.status` | `DRAFT`, `ACTIVE`, `RETIRED`; ACTIVE wajib memiliki retention_days dan approver | Durasi dan kategori data ditetapkan setelah dasar hukum/operasional diverifikasi |
| `data_retention_policies.retention_action` | `DELETE`, `ANONYMIZE`, `ARCHIVE` | Worker tidak boleh menjalankan tindakan jika policy belum ACTIVE atau subject berada dalam Legal Hold |

## 3. Status/unit yang sudah memiliki aturan lokal

| Tabel/kolom | Nilai/aturan yang sudah jelas | Yang belum final |
|---|---|---|
| `capacity_allocations.status` | `ACTIVE`, `RELEASED`; maksimal satu ACTIVE per Booking | Apakah ada status terminal lain untuk audit? Rekomendasi: tidak, riwayat cukup lewat allocation baru |
| `travel_products.participation_type` | `OPEN_TRIP`, `PRIVATE_TRIP` | Tidak dicampur dengan kategori pengalaman Camping atau One Day Trip/Tektok; One Day Trip dan Tektok adalah dua label untuk format yang sama |
| `departures.capacity_unit` | `PARTICIPANT` untuk Open Trip; `GROUP` dapat digunakan Private Trip | Daftar unit tambahan tidak boleh dibuat tanpa kebutuhan |
| `payment_instructions.payment_stage` | `FULL`, `DEPOSIT`, `BALANCE` dengan batasan payment plan | Lifecycle status instruksi belum ditetapkan |
| `payment_submissions.payment_stage` | `FULL`, `DEPOSIT`, `BALANCE` | Aturan perubahan tahap mengikuti obligation |
| `payment_transactions.payment_stage` | `FULL`, `DEPOSIT`, `BALANCE` | Hanya satu transaksi diakui per tahap |
| `mfa_credentials.type` | Kolom allowlist wajib | Metode MFA V1 final harus ditetapkan pada security design |
| `product_safety_notices.severity` | Kolom allowlist wajib | Tingkat severity dan definisinya belum ditetapkan |
| `operational_checklists.scope` | Kolom allowlist wajib | Scope checklist final belum ditetapkan |
| `media_assets.visibility`, `scan_status` | Keduanya harus allowlist; file bukti pembayaran privat | Nilai dan transisi scan/visibility perlu security contract |
| `notification_templates.channel`, `notification_deliveries.channel` | Channel harus allowlist dan unik bersama template code | Provider dan channel aktif belum dipilih |
| `outbox_messages.status`, delivery/attempt status | Worker mendukung lease, retry, dead-letter, at-least-once | Nilai state final harus diturunkan dari implementasi worker yang dirancang |

## 4. Status yang belum boleh diberi CHECK final

Tabel berikut mempunyai kolom status atau state-like field, tetapi dokumen sumber belum menetapkan allowlist lengkap:
- `users.status`
- `articles.status`, `gallery_albums.status`
- `destinations.status`, `experience_categories.status`
- `departures.status`, `departure_cancellation_events.status`, `departure_cancellation_resolutions.status`
- `private_trip_requests.status`
- `bookings.status` (nilai awal tercatat, transisi final masih terbuka)
- `booking_participants.status` (status peserta perlu dibedakan dari status Booking; allowlist belum disetujui)
- `payment_obligations.status` (kandidat tersimpan `UNPAID`/`PARTIALLY_PAID`/`PAID`; `OVERDUE` diturunkan, bukan disimpan; `CANCELLED` tidak termasuk baseline)
- `payment_instructions.status`
- `payment_submissions.status` (candidate di atas)
- `booking_cancellation_requests.status` (SUBMITTED/UNDER_REVIEW/APPROVED/REJECTED/WITHDRAWN kandidat; allowlist final perlu review)
- `refunds.status` (REQUESTED/APPROVED/PARTIALLY_PAID/PAID/REJECTED/CANCELLED kandidat; allowlist final perlu review)
- `refund_payout_attempts.status` (PENDING/SUCCEEDED/FAILED kandidat; allowlist final perlu review)
- `refund_policies.status`
- `expenses.status`
- `trip_executions.status` (state machine terpisah dari Departure; snapshot history dibuat pada penutupan)
- `checklist_records.status`
- `crew_profiles.status`
- `outbox_messages.status`
- `notification_deliveries.status`
- `notification_delivery_attempts.status`

Tabel tanpa kolom status tidak perlu diberi status buatan. Boolean `is_active` atau `is_published` tetap memiliki aturan perubahan dan audit, tetapi bukan alasan menambahkan kolom status kedua.

## 5. Rekomendasi implementasi status

- Gunakan string constants/union types per domain dalam kode; validasi input API dan transisi pada application/domain layer.
- DDL CHECK hanya menggunakan allowlist yang disetujui di katalog ini dan diturunkan ke migration dari satu sumber terkontrol.
- Gunakan conditional UPDATE untuk transisi kritis: `UPDATE ... WHERE id = ? AND status = expected_status`; pastikan tepat satu row berubah.
- Gunakan row lock untuk aggregate yang memerlukan penghitungan lintas record, terutama PaymentObligation, PaymentTransaction sumber, Departure, dan Offer.
- Status awal harus ditulis bersama record dan history yang relevan pada transaksi yang sama.
- Jangan memakai `updated_at` sebagai history status.
- Setiap perubahan status sensitif menghasilkan AuditEvent; status Booking juga menghasilkan BookingStatusHistory.
- Jangan expose state internal worker/provider ke API publik bila cukup menyajikan status bisnis yang stabil.

## 6. Keputusan yang perlu ditutup sebelum migration

1. Finalisasi status Booking pada skenario DP: apakah Booking menjadi CONFIRMED setelah DP atau hanya setelah lunas.
2. Putuskan apakah PaymentObligation `OVERDUE` disimpan atau diturunkan dari deadline dan saldo.
3. Tetapkan status lengkap Departure, DepartureCancellationEvent/Resolution, PrivateTripRequest, PaymentInstruction, RefundPolicy, Expense, TripExecution, ChecklistRecord, CrewProfile, dan media scan.
4. Tetapkan lifecycle outbox/delivery berdasarkan worker nyata, termasuk retryable vs permanent failure.
5. Tetapkan user account lifecycle dan CMS publication lifecycle.
6. Susun tabel transisi yang diizinkan per state machine dan uji semua transisi terminal/konkurensi.

Sampai keputusan ini ditutup, jangan menulis CHECK allowlist yang ditebak pada DDL. Nilai eksplisit yang sudah ada tetap menjadi baseline dokumentasi, bukan klaim bahwa migration telah diuji.
