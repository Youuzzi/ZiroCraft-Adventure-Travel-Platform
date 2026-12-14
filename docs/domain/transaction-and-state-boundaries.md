# Peta Batas Transaksi dan Konsistensi Data

> Status: dokumen ringkasan lintas domain. Dokumen ini membantu pembaca memahami batas transaksi utama, tetapi **bukan sumber detail transaksi atau lifecycle**. Spesifikasi kanonis berada pada [Spesifikasi Transaksi dan Konsistensi](./transaction-specifications.md), sedangkan status dan transisi berada pada [Katalog Status dan Lifecycle](./status-lifecycle-catalog.md).

## 1. Tujuan dan otoritas

Dokumen ini merangkum operasi yang harus atomik, domain pemilik data, dan efek yang hanya boleh dijalankan setelah transaksi database berhasil commit. Rincian urutan lock, isolation, idempotency, rollback, dan skenario konkurensi tidak diulang di sini agar tidak menciptakan kontrak kedua yang dapat menyimpang.

Semua domain berjalan dalam satu modular monolith dan satu PostgreSQL database untuk setiap instalasi klien. Satu database tidak berarti setiap modul boleh menulis tabel milik modul lain. Use case lintas domain diorkestrasi melalui application interface milik domain sumber dengan satu transaction context yang sama jika konsistensi atomik diwajibkan.

## 2. Invariant lintas domain

1. Backend adalah sumber kebenaran harga, kapasitas, status, otorisasi, dan jumlah pembayaran yang diakui.
2. Setiap entitas ditulis oleh domain pemiliknya. Modul lain menggunakan application interface/query port; tidak melakukan cross-module table write.
3. Snapshot transaksi membekukan harga, paket, itinerary, Meeting Point, dan policy yang berlaku saat transaksi dibuat.
4. Booking, PaymentObligation, PaymentTransaction, Refund, Departure, dan TripExecution memiliki lifecycle masing-masing. `PaymentSubmission`/`PaymentVerification` hanya ekstensi generik pembayaran manual untuk instalasi lain dan tidak digunakan pada NUN V1 Midtrans.
5. Mutasi yang berpotensi membuat transaksi ganda wajib idempoten. Idempotency tidak menggantikan FK, CHECK, UNIQUE, conditional update, atau row lock.
6. Tidak ada panggilan HTTP/provider/email/WhatsApp/object storage/scanner di dalam transaksi PostgreSQL.
7. Efek lanjutan yang wajib diproses dicatat pada Outbox dalam transaksi sumber, lalu dijalankan setelah commit.
8. Kegagalan sebelum commit membatalkan seluruh perubahan yang dinyatakan atomik; tidak boleh meninggalkan counter, allocation, peserta, evidence claim, atau kewajiban pembayaran parsial.
9. Kehadiran fisik, check-in, present/absent, dan koordinasi PRE_TRIP bukan fakta yang dicatat Core V1. Manifest hanya menunjukkan peserta terdaftar dari Booking CONFIRMED dan CapacityAllocation yang eligible.
10. `PublicCheckoutContext` hanya untuk proses checkout sementara. Akses Booking setelah checkout menggunakan `PublicBookingAccessGrant` yang terpisah dan tidak membuka PII lengkap peserta.

## 3. Peta transaksi utama

| Use case | Orkestrator | Perubahan atomik utama | Efek setelah commit |
|---|---|---|---|
| Open Trip Booking | Booking | Booking, Booker, peserta, snapshot harga/terms/policy, add-on, CapacityAllocation dan counter, PaymentObligation, penyelesaian checkout context, BookingAccessGrant, status history, audit, Outbox, idempotency | Penerbitan cookie akses Booking dan pekerjaan Outbox |
| Penerimaan Private Trip Offer | Booking | Validasi Offer/penerima, Departure, Booking, peserta, snapshot Offer, kapasitas GROUP, PaymentObligation, BookingAccessGrant, history, audit, Outbox, idempotency | Penerbitan cookie akses Booking dan pekerjaan Outbox |
| Booking reschedule | Booking orchestrator; Scheduling capacity command ports | Booking menulis `Booking.departure_id`; Scheduling menulis CapacityAllocation/counter melalui reserve/release command ports; satu TransactionRunner | Allocation sequence 1 RELEASED + sequence 2 ACTIVE; tidak ada direct cross-module table write |
| Pengakuan pembayaran Midtrans | Payment dengan Booking transition port | Provider event/callback tervalidasi, PaymentTransaction agregat, PaymentTransactionParticipantAllocation per peserta, agregat PaymentObligation, transisi Booking bila pembayaran awal sah, BookingStatusHistory, audit, Outbox; PaymentException untuk dana yang belum dapat diakui | Get Status/reconciliation dan notifikasi setelah commit |
| Expiry instruksi pembayaran awal | Worker Booking/Payment sesuai ownership | Booking EXPIRED, CapacityAllocation RELEASED dan counter, PaymentInstruction REVOKED, history, audit, Outbox | Notifikasi dan cleanup terjadwal |
| Pembatalan Departure oleh NUN | Scheduling orchestrator; Booking dan Payment command ports | Scheduling menulis Departure/event/resolution/CapacityAllocation miliknya; memanggil Booking.CancelByOperator atau Booking.Reschedule untuk Booking + BookingStatusHistory, dan Payment.CreateOperatorRefunds untuk Refund; semua record database memakai transaction context yang sama | Payment payout setelah commit; `refund.payout.succeeded.v1` dikonsumsi Scheduling untuk menyelesaikan resolution; tidak ada cross-module table write |
| Keputusan dan payout Refund | Payment | Keputusan Refund, ceiling dana sumber, payout attempt, bukti dan hasil payout, history/audit | Pemrosesan payout/provider atau rekonsiliasi manual |
| TripExecution COMPLETED | Operations orchestrator; Scheduling dan Booking command ports | Operations menulis TripExecution; memanggil Scheduling.CompleteDeparture dan Booking.CompleteForDeparture. Booking menulis Booking + BookingStatusHistory; Scheduling menulis Departure; Operations menulis TripExecution | Departure History difinalisasi Admin secara terpisah setelah terminal |
| TripExecution ABORTED | Operations orchestrator dan Scheduling command port | Operations menulis TripExecution; memanggil Scheduling.AbortDeparture. Scheduling menulis Departure ABORTED; Operations menulis TripExecution ABORTED; tidak ada Booking command, Payment command, Refund, atau perubahan CapacityAllocation | Departure History difinalisasi Admin secara terpisah setelah terminal; peserta/remedy ditangani SOP internal NUN di luar Core |
| Finance reconciliation | Finance | ReconciliationRecord append-only dan batas kumulatif terhadap PaymentTransaction sumber | Laporan/read model diperbarui |

Tabel ini merupakan peta, bukan pengganti spesifikasi transaksi. Rincian urutan lock dan rollback setiap use case mengikuti [Spesifikasi Transaksi dan Konsistensi](./transaction-specifications.md).

## 4. Konkurensi, idempotency, dan kegagalan

- Booking dan reschedule harus mengunci sumber kapasitas dengan urutan kanonis dan memperbarui allocation serta counter secara atomik.
- Penerimaan Offer harus mencegah dua penerimaan atas Offer/Request yang sama.
- Pengakuan pembayaran Midtrans harus mencegah satu provider event/transaction reference menghasilkan lebih dari satu PaymentTransaction. PaymentSubmission hanya memiliki invariant terpisah pada ekstensi generik pembayaran manual dan tidak digunakan pada NUN V1.
- Expiry dan callback pembayaran harus diserialisasi; callback terlambat tidak boleh menghidupkan Booking atau mengambil kapasitas secara otomatis.
- Refund dan rekonsiliasi harus mengunci sumber dana dan menjaga jumlah kumulatif tidak melampaui batas.
- Worker Outbox harus menggunakan lease, deduplication key, retry terbatas, dan penanganan DEAD_LETTER yang diaudit.
- Setiap mutasi yang gagal sebelum commit harus mengembalikan seluruh fakta yang wajib atomik ke kondisi sebelumnya.

Detail isolation, canonical lock order, key scope, retry, dan matriks konkurensi terdapat pada [Spesifikasi Transaksi dan Konsistensi](./transaction-specifications.md), [Kontrak Integrasi Antar Modul](../implementation/backend-module-integration-contracts.md), dan [Spesifikasi Pengujian Backend](../implementation/backend-testing-specification.md).

## 5. Kepemilikan status

- Booking mengatur lifecycle pemesanan dan tidak digabung dengan status PaymentObligation.
- Payment mengelola instruksi Midtrans, callback/Get Status, transaksi yang diakui, PaymentException/receipt resolution, PaymentObligation, Refund, dan payout. PaymentSubmission/PaymentVerification hanya capability generik pembayaran manual, bukan alur NUN V1.
- Scheduling memiliki Departure dan CapacityAllocation.
- Operations membaca manifest dari Booking CONFIRMED dan allocation eligible; Operations tidak membuat record kehadiran.
- Departure History adalah snapshot historis peserta terdaftar dan fakta eksekusi, bukan attendance register.
- Finance hanya menulis record Finance miliknya dan tidak mengubah sumber Booking/Payment.
- `PublicBookingAccessGrant` adalah capability akses browser; kondisi aktif/revoked/expired diturunkan dari hash dan timestamp, bukan status Booking.

Gunakan [Katalog Status dan Lifecycle](./status-lifecycle-catalog.md) untuk allowlist dan transisi resmi. Jangan menyalin atau membuat state machine kedua pada dokumen ini.

## 6. Keputusan bisnis dan pekerjaan engineering

Register keputusan bisnis adalah satu-satunya indeks status CONFIRMED/PENDING/ENGINEERING. Keputusan DP tepat 50%, FULL 100%, pelunasan H-3, expiry instruksi awal 15 menit, rekonsiliasi pembayaran terlambat, konfirmasi Booking setelah DP/FULL terverifikasi, dan pembatalan oleh NUN sudah CONFIRMED.

Kebijakan pembatalan peserta mengikuti Tigadewa dan telah dikonfirmasi: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait. Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan. Forfeiture H-3 juga telah dikonfirmasi: peserta, slot, dan paid-share peserta yang belum melunasi hangus tanpa refund; tidak ada toleransi otomatis karena masih berkomunikasi. Penyesuaian harga Meeting Point default nol. SLA refund pelanggan tidak dijanjikan. Detail locking, pelepasan kapasitas, masa berlaku BALANCE, ledger alokasi peserta, model exception pembayaran, provider, dan retensi teknis merupakan tanggung jawab engineering ZiroCraft.

Dokumen ini tidak membuat daftar pertanyaan meeting baru dan tidak mengubah keputusan bisnis yang sudah CONFIRMED.

## 7. Dokumen terkait

- [Model Domain dan Kepemilikan Data](./domain-model-and-data-ownership.md)
- [Rancangan Skema Logis PostgreSQL](./postgresql-logical-schema.md)
- [Data Dictionary PostgreSQL](./postgresql-data-dictionary.md)
- [Spesifikasi Transaksi dan Konsistensi](./transaction-specifications.md)
- [Katalog Status dan Lifecycle](./status-lifecycle-catalog.md)
- [Kontrak API V1](../api/api-contracts-v1.md)
- [Kontrak Integrasi Antar Modul Backend V1](../implementation/backend-module-integration-contracts.md)
- [Spesifikasi Pengujian Backend V1](../implementation/backend-testing-specification.md)
- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)


