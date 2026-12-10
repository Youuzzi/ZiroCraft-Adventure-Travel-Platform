# Spesifikasi Transaksi dan Konsistensi

> Status: Spesifikasi desain V1, 4 Desember 2026. Dokumen ini menjadi acuan implementasi use case, repository transaction, constraint, dan pengujian PostgreSQL. Dokumen ini belum merupakan migration SQL atau kontrak API final.

## 1. Tujuan dan prinsip global

Dokumen ini menetapkan urutan operasi atomik, perlindungan konkurensi, idempotensi, dan efek setelah commit untuk transaksi inti Adventure Tour Operator Platform.

Prinsip wajib:

1. Satu use case aplikasi mengorkestrasi satu transaksi PostgreSQL untuk seluruh perubahan yang harus atomik.
2. Transaksi tidak mencakup panggilan HTTP, gateway, email, WhatsApp, object storage, atau layanan eksternal.
3. Semua harga dihitung di server dari katalog/kebijakan yang berlaku. Nilai harga dari browser tidak dipercaya.
4. Nominal uang menggunakan numeric dan satu kode mata uang yang konsisten dalam satu kewajiban. Baseline fisik `numeric(14,2)` hanya merepresentasikan mata uang dengan minor-unit exponent 0–2; runtime wajib menerapkan pembulatan sesuai exponent mata uang yang dikonfigurasi dan menolak currency dengan exponent 3 sampai precision schema diperluas. NUN V1 menggunakan IDR (0 digit pecahan); tidak ada konversi FX atau penjumlahan lintas currency.
5. Snapshot harga, syarat penawaran, dan kebijakan refund yang disetujui tidak berubah akibat perubahan master data.
6. Status Booking, PaymentObligation, PaymentSubmission, PaymentTransaction, Refund, Departure, dan TripExecution adalah state terpisah.
7. Setiap transisi status dilakukan melalui use case domain yang berwenang, dicatat pada history/audit yang sesuai.
8. Kegagalan sebelum commit membatalkan seluruh perubahan atomik; efek eksternal dijalankan setelah commit melalui Outbox.
9. Konflik kapasitas, unique constraint, dan idempotency ditangani sebagai hasil domain yang terdefinisi, bukan diabaikan.
10. DP V1 adalah satu pembayaran agregat per Booking tepat 50%; FULL 100%. Client hanya memilih payment plan dan tidak mengirim persentase/nominal DP. Backend menghitung DP otomatis dari total Booking. CHECK database yang saat ini masih mengizinkan rentang >=50% dan <100% adalah guard legacy yang terlalu longgar; target schema wajib menambahkan guard tepat 50%. Semua Open Trip dan Private Trip mendukung DP. Pelunasan sisa paling lambat H-3 sebelum Departure. Pembayaran DP agregat yang terverifikasi tepat 50% atau FULL 100% otomatis mengubah Booking menjadi CONFIRMED. Sistem menerima pembayaran secara agregat pada Booking; engineering harus menghitung porsi pembayaran/refund peserta secara deterministik dari komponen harga dan pilihan DP tanpa mengubah provider settlement menjadi pembayaran individual. Kebijakan refund peserta mengikuti acuan Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 termasuk H-0 0%, dihitung dari jumlah yang telah dibayar untuk peserta yang membatalkan. Refund dan forfeiture peserta harus diproses per participant meskipun kewajiban/provider settlement tetap agregat pada Booking. Reschedule satu kali paling lambat H-7 sebelum jadwal awal, gratis, ketersediaan mengikuti Departure, dan harga sama.

### Identifier dan pencarian lintas transaksi

- Saat Booking dibuat, backend menghasilkan `booking_reference` yang unik; reference tidak menunggu pembayaran.
- Setiap row peserta mendapat `participant_reference` unik dan stabil, independen dari nama, NIK, atau pembayaran.
- Setiap PaymentTransaction yang diakui mendapat `transaction_reference` tersendiri; DP dan BALANCE adalah transaksi berbeda.
- Setiap Departure memiliki `departure_reference` tersendiri.
- UUID tetap menjadi primary key relasional; reference bisnis hanya identifier pencarian yang unik dan tidak boleh dipakai sebagai FK.
- Admin yang berwenang dapat menelusuri Booking → peserta → transaksi pembayaran → Departure. Akses sensitif/ekspor/disclosure harus melewati permission check, verifikasi kewenangan/dasar hukum, dan audit event. Jangan menggunakan payment reference sebagai participant identity.

## 2. Batas transaksi, isolation, dan locking

### 2.1 Isolation level

Baseline V1 menggunakan PostgreSQL `READ COMMITTED` dengan conditional UPDATE dan row-level lock untuk resource yang diperebutkan. Ini cukup untuk pola transaksi yang ditentukan di dokumen ini jika semua jalur penulisan mengikuti aturan lock.

`SERIALIZABLE` bukan default. Gunakan hanya bila invariant tertentu tidak dapat dijamin dengan unique constraint, conditional update, atau row lock yang terukur. Jika digunakan, aplikasi wajib menangani serialization failure dengan retry terbatas dan idempotensi yang sama.

Jangan menggunakan SELECT biasa untuk membaca kapasitas lalu melakukan INSERT alokasi tanpa penguncian atau conditional update.

### 2.2 Urutan lock kanonis

Urutan lock normal untuk resource yang saling terkait adalah:

1. IdempotencyRecord (unique claim) untuk operasi idempoten.
2. Departure yang terlibat, urut berdasarkan UUID menaik bila lebih dari satu.
3. PublicCheckoutContext rows (khusus checkout finalization), urut berdasarkan UUID menaik.
4. Checkout context dan participant slots yang relevan, setelah lock Departure/Offer sesuai urutan kanonis.
5. Booking rows, urut berdasarkan UUID menaik.
6. CapacityAllocation rows yang terkait, urut berdasarkan Departure lalu Booking.
7. BookingParticipant rows yang terlibat, urut berdasarkan UUID menaik; scope BOOKING mengunci seluruh peserta pada Booking.
8. BookingCancellationRequest rows yang diputuskan, urut berdasarkan UUID menaik.
9. DepartureCancellationResolution rows yang diputuskan, urut berdasarkan UUID menaik.
10. PaymentObligation.
11. PaymentException rows, urut UUID menaik bila lebih dari satu.
12. PaymentExceptionResolution rows yang sudah ada, bila resolusi sedang ditinjau/dikoreksi; row baru bersifat append-only.
13. PaymentSubmission.
14. PaymentTransaction.
15. PaymentExceptionApplication rows yang sudah ada bila operasi memeriksa/merekonsiliasi aplikasi receipt.
16. PaymentTransactionParticipantAllocation rows, urut UUID menaik untuk peserta yang terlibat.
17. PaymentAllocationAdjustment rows/batch yang sudah ada, setelah allocation sumber dikunci.
18. Refund dan refund source rows.
19. RefundPayoutAttempt dan RefundPayout rows. ReconciliationRecord rows yang terkait dikunci setelah canonical source row dan dalam urutan UUID menaik; statement-line unique key diklaim pada transaksi yang sama.
20. TripExecution (existing row, atau insert di dalam transaksi start).
21. CrewProfile rows, urut UUID menaik (hanya untuk roster writes yang perlu validasi profile).
22. DepartureCrewRosterEntry rows, urut UUID menaik setelah CrewProfile bila snapshot roster/finalisasi History memerlukannya.
23. DepartureHistoryRecord dan DepartureHistoryParticipant rows.

### 2.3 Module ownership dan command-port transaction

Setiap module hanya menulis tabel milik domainnya. Orchestrator boleh mengoordinasikan beberapa module dalam satu TransactionRunner/connection, tetapi perubahan ke tabel module lain wajib melalui application command port milik module tersebut; query lintas module menggunakan query port/read contract. Jangan menggunakan repository/Prisma model module lain untuk direct table write. Command ports menerima transaction context yang sama sehingga atomicity tidak berubah menjadi beberapa commit. Outbox/event dipakai untuk efek setelah commit seperti payout, notifikasi, dan sinkronisasi resolution.

Konversi PrivateTripOffer adalah satu-satunya alur yang memakai urutan khusus: IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant (untuk verifikasi/revoke grant) → PrivateTripOffer → Departure → PublicCheckoutContext/CheckoutParticipantSlots → Booking → CapacityAllocation → BookingParticipant rows → PaymentObligation. # Spesifikasi Transaksi dan Konsistensi

> Status: Spesifikasi desain V1, 4 Desember 2026. Dokumen ini menjadi acuan implementasi use case, repository transaction, constraint, dan pengujian PostgreSQL. Dokumen ini belum merupakan migration SQL atau kontrak API final.

## 1. Tujuan dan prinsip global

Dokumen ini menetapkan urutan operasi atomik, perlindungan konkurensi, idempotensi, dan efek setelah commit untuk transaksi inti Adventure Tour Operator Platform.

Prinsip wajib:

1. Satu use case aplikasi mengorkestrasi satu transaksi PostgreSQL untuk seluruh perubahan yang harus atomik.
2. Transaksi tidak mencakup panggilan HTTP, gateway, email, WhatsApp, object storage, atau layanan eksternal.
3. Semua harga dihitung di server dari katalog/kebijakan yang berlaku. Nilai harga dari browser tidak dipercaya.
4. Nominal uang menggunakan numeric dan satu kode mata uang yang konsisten dalam satu kewajiban. Baseline fisik `numeric(14,2)` hanya merepresentasikan mata uang dengan minor-unit exponent 0–2; runtime wajib menerapkan pembulatan sesuai exponent mata uang yang dikonfigurasi dan menolak currency dengan exponent 3 sampai precision schema diperluas. NUN V1 menggunakan IDR (0 digit pecahan); tidak ada konversi FX atau penjumlahan lintas currency.
5. Snapshot harga, syarat penawaran, dan kebijakan refund yang disetujui tidak berubah akibat perubahan master data.
6. Status Booking, PaymentObligation, PaymentSubmission, PaymentTransaction, Refund, Departure, dan TripExecution adalah state terpisah.
7. Setiap transisi status dilakukan melalui use case domain yang berwenang, dicatat pada history/audit yang sesuai.
8. Kegagalan sebelum commit membatalkan seluruh perubahan atomik; efek eksternal dijalankan setelah commit melalui Outbox.
9. Konflik kapasitas, unique constraint, dan idempotency ditangani sebagai hasil domain yang terdefinisi, bukan diabaikan.
10. DP V1 adalah satu pembayaran agregat per Booking tepat 50%; FULL 100%. Client hanya memilih payment plan dan tidak mengirim persentase/nominal DP. Backend menghitung DP otomatis dari total Booking. CHECK database yang saat ini masih mengizinkan rentang >=50% dan <100% adalah guard legacy yang terlalu longgar; target schema wajib menambahkan guard tepat 50%. Semua Open Trip dan Private Trip mendukung DP. Pelunasan sisa paling lambat H-3 sebelum Departure. Pembayaran DP agregat yang terverifikasi tepat 50% atau FULL 100% otomatis mengubah Booking menjadi CONFIRMED. Sistem menerima pembayaran secara agregat pada Booking; engineering harus menghitung porsi pembayaran/refund peserta secara deterministik dari komponen harga dan pilihan DP tanpa mengubah provider settlement menjadi pembayaran individual. Kebijakan refund peserta mengikuti acuan Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 termasuk H-0 0%, dihitung dari jumlah yang telah dibayar untuk peserta yang membatalkan. Refund dan forfeiture peserta harus diproses per participant meskipun kewajiban/provider settlement tetap agregat pada Booking. Reschedule satu kali paling lambat H-7 sebelum jadwal awal, gratis, ketersediaan mengikuti Departure, dan harga sama.

### Identifier dan pencarian lintas transaksi

- Saat Booking dibuat, backend menghasilkan `booking_reference` yang unik; reference tidak menunggu pembayaran.
- Setiap row peserta mendapat `participant_reference` unik dan stabil, independen dari nama, NIK, atau pembayaran.
- Setiap PaymentTransaction yang diakui mendapat `transaction_reference` tersendiri; DP dan BALANCE adalah transaksi berbeda.
- Setiap Departure memiliki `departure_reference` tersendiri.
- UUID tetap menjadi primary key relasional; reference bisnis hanya identifier pencarian yang unik dan tidak boleh dipakai sebagai FK.
- Admin yang berwenang dapat menelusuri Booking → peserta → transaksi pembayaran → Departure. Akses sensitif/ekspor/disclosure harus melewati permission check, verifikasi kewenangan/dasar hukum, dan audit event. Jangan menggunakan payment reference sebagai participant identity.

## 2. Batas transaksi, isolation, dan locking

### 2.1 Isolation level

Baseline V1 menggunakan PostgreSQL `READ COMMITTED` dengan conditional UPDATE dan row-level lock untuk resource yang diperebutkan. Ini cukup untuk pola transaksi yang ditentukan di dokumen ini jika semua jalur penulisan mengikuti aturan lock.

`SERIALIZABLE` bukan default. Gunakan hanya bila invariant tertentu tidak dapat dijamin dengan unique constraint, conditional update, atau row lock yang terukur. Jika digunakan, aplikasi wajib menangani serialization failure dengan retry terbatas dan idempotensi yang sama.

Jangan menggunakan SELECT biasa untuk membaca kapasitas lalu melakukan INSERT alokasi tanpa penguncian atau conditional update.

### 2.2 Urutan lock kanonis

Urutan lock normal untuk resource yang saling terkait adalah:

1. IdempotencyRecord (unique claim) untuk operasi idempoten.
2. Departure yang terlibat, urut berdasarkan UUID menaik bila lebih dari satu.
3. PublicCheckoutContext rows (khusus checkout finalization), urut berdasarkan UUID menaik.
4. Checkout context dan participant slots yang relevan, setelah lock Departure/Offer sesuai urutan kanonis.
5. Booking rows, urut berdasarkan UUID menaik.
6. CapacityAllocation rows yang terkait, urut berdasarkan Departure lalu Booking.
7. BookingParticipant rows yang terlibat, urut berdasarkan UUID menaik; scope BOOKING mengunci seluruh peserta pada Booking.
8. BookingCancellationRequest rows yang diputuskan, urut berdasarkan UUID menaik.
9. DepartureCancellationResolution rows yang diputuskan, urut berdasarkan UUID menaik.
10. PaymentObligation.
11. PaymentException rows, urut UUID menaik bila lebih dari satu.
12. PaymentExceptionResolution rows yang sudah ada, bila resolusi sedang ditinjau/dikoreksi; row baru bersifat append-only.
13. PaymentSubmission.
14. PaymentTransaction.
15. PaymentExceptionApplication rows yang sudah ada bila operasi memeriksa/merekonsiliasi aplikasi receipt.
16. PaymentTransactionParticipantAllocation rows, urut UUID menaik untuk peserta yang terlibat.
17. PaymentAllocationAdjustment rows/batch yang sudah ada, setelah allocation sumber dikunci.
18. Refund dan refund source rows.
19. RefundPayoutAttempt dan RefundPayout rows. ReconciliationRecord rows yang terkait dikunci setelah canonical source row dan dalam urutan UUID menaik; statement-line unique key diklaim pada transaksi yang sama.
20. TripExecution (existing row, atau insert di dalam transaksi start).
21. CrewProfile rows, urut UUID menaik (hanya untuk roster writes yang perlu validasi profile).
22. DepartureCrewRosterEntry rows, urut UUID menaik setelah CrewProfile bila snapshot roster/finalisasi History memerlukannya.
23. DepartureHistoryRecord dan DepartureHistoryParticipant rows.

### 2.3 Module ownership dan command-port transaction

Setiap module hanya menulis tabel milik domainnya. Orchestrator boleh mengoordinasikan beberapa module dalam satu TransactionRunner/connection, tetapi perubahan ke tabel module lain wajib melalui application command port milik module tersebut; query lintas module menggunakan query port/read contract. Jangan menggunakan repository/Prisma model module lain untuk direct table write. Command ports menerima transaction context yang sama sehingga atomicity tidak berubah menjadi beberapa commit. Outbox/event dipakai untuk efek setelah commit seperti payout, notifikasi, dan sinkronisasi resolution.

Konversi PrivateTripOffer adalah satu-satunya alur yang memakai urutan khusus: IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant (untuk verifikasi/revoke grant) → PrivateTripOffer → Departure → PublicCheckoutContext/CheckoutParticipantSlots → Booking → CapacityAllocation → BookingParticipant rows → PaymentObligation. Create/revise/send/supersede/withdraw/accept/decline/expiry dan close Request harus mengunci parent Request terlebih dahulu, lalu grant (bila ada untuk public capability), lalu Offer agar revision mutation, acceptance, expiry, dan closure memiliki urutan konsisten. Grant Request yang dicabut pada penutupan/konversi harus dikunci setelah parent Request dan sebelum Offer/Departure. Tidak ada alur lain yang boleh mengunci PrivateTripOffer setelah mengunci Departure atau Booking. Dengan demikian tidak terbentuk siklus lock balik antara konversi quotation dan use case Booking lainnya. PublicCheckoutContext dan CheckoutParticipantSlot hanya dikunci saat finalisasi checkout. Tidak ada upload intent identitas atau upload KTP yang mengunci checkout context. Penguncian MediaAssetUploadIntent, MediaAsset, dan resource tujuan mengikuti kontrak Media terpisah serta tidak boleh membalik urutan lock Departure/Booking; cleanup media tidak boleh mengambil lock parent setelah mengunci objek upload.

- Pembatalan dan reschedule membaca departure_id Booking tanpa lock terlebih dahulu, mengunci Departure terkait, lalu Booking, CapacityAllocation, BookingParticipant yang terlibat, dan BookingCancellationRequest sesuai scope/urutan kanonis sebelum memvalidasi ulang departure_id. Jika departure berubah sebelum lock diperoleh, ulangi transaksi secara aman.
- Reschedule membaca Departure asal tanpa lock, lalu mengunci Departure asal dan tujuan dalam urutan UUID menaik, kemudian Booking dan CapacityAllocation; setelah lock diperoleh, validasi ulang `bookings.departure_id` dan allocation ACTIVE agar tidak memakai sumber stale.
- Verifikasi pembayaran yang dapat mengubah Booking menjadi CONFIRMED membaca Departure tanpa lock, lalu mengunci Departure → Booking → PaymentObligation → PaymentSubmission → PaymentTransaction → PaymentTransactionParticipantAllocation rows dalam urutan peserta yang stabil. Setelah konfirmasi, peserta menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation; tidak ada attendance write.
- Konfirmasi Booking, penulisan roster kru Departure, pembaruan jadwal Departure, dan finalisasi history mengunci Departure sebelum row turunan yang berada dalam scope-nya. Konfirmasi Booking tidak mengunci Booking sebelum Departure.
- Departure crew roster writes lock Departure → CrewProfile rows in stable UUID order → roster entry rows. No CrewRole, overlap, buffer, or planned/actual handoff locks exist for SG-004 V1.
- Awal TripExecution mengunci Departure dan membuat TripExecution; proses ini tidak mengunci atau memvalidasi Preparation PRE_TRIP dan tidak menyalin row roster kru.
- History correction setelah finalization mengunci Departure → current history revision → participant snapshots; revision lama tidak diubah.
- Jangan menahan lock sambil menunggu tindakan manusia, provider, atau layanan eksternal.
- Deadlock PostgreSQL tetap mungkin terjadi karena operasi lain; tangani SQLSTATE deadlock dengan retry terbatas pada keseluruhan use case yang idempoten.

### 2.4 Batas waktu dan retry

Transaksi harus singkat. Query yang melakukan scan besar, upload file, pengiriman notifikasi, atau kalkulasi eksternal dikerjakan di luar transaksi. Gunakan batas retry kecil dengan jitter untuk deadlock/serialization failure; jangan retry semua error database. Unique violation yang menunjukkan request duplikat harus dibaca sebagai hasil idempotensi atau konflik domain.

## 3. Idempotensi dan request berulang

### 3.1 Kontrak key

Operasi mutatif dari klien publik atau provider wajib menerima/membentuk idempotency key dengan scope yang jelas. Record mengikat:
- scope operasi dan identitas pemanggil;
- idempotency key;
- hash payload kanonis (untuk payload publik yang memuat PII gunakan keyed HMAC, bukan hash tanpa kunci yang memungkinkan tebakan offline);
- status/hasil operasi;
- referensi hasil yang dapat dibaca ulang;
- waktu pembuatan dan kebijakan retensi.

Record disimpan pada tabel `idempotency_records`; scope mencakup jenis operasi dan identitas pemanggil, sedangkan response_reference adalah referensi hasil non-FK yang tidak boleh digunakan untuk melewati otorisasi. Key yang sama dan hash payload sama mengembalikan hasil operasi pertama, bukan membuat transaksi baru. Key yang sama dengan hash berbeda ditolak sebagai konflik. Key tidak boleh digunakan lintas akun/scope untuk mengakses hasil milik pihak lain.

Pembuatan record key dan hasil bisnis harus berada pada transaksi yang sama. Jika proses perlu status IN_PROGRESS lintas transaksi, desain lease/timeout harus ditambahkan secara eksplisit; baseline V1 menghindari proses transaksi panjang.

### 3.2 Operasi yang wajib idempoten

- Pembuatan Booking.
- Penerimaan PrivateTripOffer.
- Pengiriman PaymentSubmission.
- Verifikasi PaymentSubmission.
- Webhook provider pembayaran.
- Pembatalan Booking.
- Pelepasan CapacityAllocation.
- Reschedule Booking.
- Expiry worker.
- Pemrosesan Outbox dan notifikasi.

Unique constraint tetap diperlukan sebagai pertahanan database, karena idempotency key tidak menggantikan unique business key.

## 4. Booking Open Trip

### 4.1 Validasi sebelum transaksi

Aplikasi memvalidasi format request dan menghitung kalkulasi awal dari sumber tepercaya:
- Produk berstatus dapat dipesan dan bertipe OPEN_TRIP.
- Departure milik produk yang sama, aktif, berada dalam booking window, dan belum ditutup.
- Paket harga berlaku untuk produk dan periode pemesanan.
- Add-on tersedia untuk produk dan kuantitas berada dalam batas.
- Titik kumpul tersedia untuk Departure; penyesuaian harga mengikuti aturan paket.
- Jumlah peserta valid dan memenuhi batas paket.
- Kontak pemesan dan data peserta memenuhi field wajib yang telah ditetapkan.
- Kebijakan refund resmi yang berlaku harus tersedia, ditampilkan, disetujui pelanggan, dan disimpan sebagai immutable snapshot sebelum checkout berbayar production diaktifkan. NUN menyediakan/menyetujui isi kebijakan bisnis; ZiroCraft membangun publication gate dan snapshot. Jika kebijakan belum tersedia, checkout berbayar production diblokir. Sistem tidak boleh mengarang aturan.

Hasil kalkulasi awal bukan reservasi dan tidak menjamin slot tersedia. Harga dan kelayakan diperiksa kembali saat transaksi.

### 4.2 Validasi data peserta sebelum transaksi Booking

Tidak ada upload KTP pada V1. NIK dikirim sebagai teks, divalidasi, dan dienkripsi saat BookingParticipant disimpan.

1. Website membuat PublicCheckoutContext dengan expiry terbatas dan CheckoutParticipantSlot yang dibuat server.
2. Browser tidak meminta upload KTP. Booker mengirim data peserta sebagai teks, termasuk NIK.
3. Browser mengirim data peserta termasuk NIK sebagai string; backend memvalidasi format dan menerapkan enkripsi sebelum penyimpanan.
4. Checkout hanya dapat difinalisasi setelah seluruh field wajib peserta valid, termasuk NIK 16 digit.
5. Checkout context dan slot peserta adalah identifier teknis sementara; keduanya bukan akun pelanggan, login, OTP, invitation link, atau payment link.
6. NIK dan PII peserta dienkripsi dan dibatasi aksesnya. Tidak ada file identitas atau MediaAsset KTP.

> Detail checkout, data peserta, akses Booker, transaksi, dan kriteria penerimaan: [Desain SG-001 V1](../implementation/sg-001-booking-public-checkout-design.md). Checkout context dan slot peserta adalah state intake sementara; tidak ada upload foto KTP.

#### 4.2.1 Urutan transaksi Booking

1. Mulai transaksi dan klaim IdempotencyRecord.
2. Untuk Open Trip, kunci Departure. Untuk Private Trip, gunakan urutan khusus PrivateTripRequest → PrivateTripOffer → Departure.
3. Kunci PublicCheckoutContext dan validasi cookie credential, target, status/expiry/count, serta membership seluruh slot peserta. Tidak ada row upload KTP atau pemanggilan storage/scanner.
4. Revalidasi status Departure/Offer, booking window, package, Meeting Point, participant count, refund-policy snapshot requirement, dan kapasitas.
5. Hitung ulang harga dari data server yang konsisten.
6. Buat Booker sesuai aturan no-PII-dedup; buat Booking berstatus awal `PENDING_PAYMENT`.
7. Buat satu BookingParticipant per peserta dengan `checkout_participant_slot_id` yang sesuai. Validasi NIK 16 digit sebagai string dan enkripsi sebelum persistence. Tidak ada RestrictedEvidenceRecord KTP atau TemporaryRestrictedUpload yang di-claim.
8. Buat add-on, snapshot harga/syarat/refund policy, dan satu PaymentObligation dengan payment plan yang dipilih.
9. Buat CapacityAllocation ACTIVE dan perbarui counter kapasitas dalam transaksi yang sama.
10. Buat `PublicBookingAccessGrant` dan simpan hash token capability dalam transaksi yang sama; token mentah hanya diterbitkan melalui `Set-Cookie` setelah commit.
11. Buat BookingStatusHistory (bukan DepartureHistory), AuditEvent, OutboxMessage, dan selesaikan PublicCheckoutContext menjadi COMPLETED.
12. Simpan hasil idempotensi dan commit.

Booking tetap `PENDING_PAYMENT` sampai pembayaran awal terverifikasi. Saat Booking berubah menjadi `CONFIRMED`, peserta menjadi eligible untuk manifest melalui Booking dan CapacityAllocation. Tidak ada attendance row, attendance port, atau transaksi Operations tambahan.

Penerimaan Private Trip Offer menggunakan kontrak peserta yang sama: checkout context terikat pada Offer yang tepat, jumlah peserta yang dikirim sama dengan `participant_count` Offer yang immutable, setiap slot peserta digunakan tepat satu kali, dan Offer hanya dapat diterima/dikonversi satu kali. Tidak ada KTP upload intent atau verifikasi file identitas. Checkout context tidak menggantikan verifikasi penerima Offer; kontrak akses penerima yang sudah diverifikasi tetap wajib. Konversi Booking juga membuat `PublicBookingAccessGrant` dan menerbitkan cookie akses setelah commit.

**Re-scope SG-001 — direct participant checkout:** seluruh data peserta dikumpulkan pada form per orang di halaman checkout website publik. Checkout mengirim `participants[]`; satu Booker dapat mengisi seluruhnya dan mengirim satu Booker-level attestation. Backend membuat satu BookingParticipant per orang dalam transaksi Booking dan menyimpan slot ID yang sesuai. Tidak ada akun pelanggan, participant-intake token, invitation link, delivery channel, OTP, expiry, atau reissue. Backend menggunakan anonymous checkout context + participant slots untuk menjaga konsistensi slot peserta; tidak ada temporary upload KTP atau RestrictedEvidenceRecord KTP. `BookingParticipant.full_name` NOT NULL memastikan Booking tidak dibuat dengan placeholder kosong. Migration additive diperlukan untuk menghapus persistence dan deferred guard upload KTP lama sebelum runtime checkout diaktifkan. Kontrak payload/alur berada pada [API Booking & Payment](../api/api-contracts-booking-payment-v1.md) dan [Restricted Evidence dan Checkout Upload Contract](../implementation/restricted-evidence-and-checkout-upload-contract.md).

Jika langkah apa pun gagal, rollback juga mengembalikan counter kapasitas. Checkout Booking tidak mengunggah dokumen identitas dan tidak melakukan klaim Restricted Evidence. Unggahan media lain—seperti konten CMS/Katalog, bukti pembayaran, bukti payout refund, dan lampiran Finance—mengikuti lifecycle Media terpisah; verifikasi object/scanner dan claim asset tidak menjadi bagian dari transaksi finalisasi checkout identitas. Implementasi boleh mengalokasikan counter sebelum insert Booking atau setelah insert Booking, selama semua perubahan checkout berada dalam satu transaksi dan urutan lock konsisten.

### 4.3 Rumus kapasitas Open Trip

Untuk Departure dengan `capacity_unit = PARTICIPANT`:

- `requested_units = jumlah peserta aktif yang akan dipesan`.
- Conditional update hanya berhasil jika Departure masih menerima booking dan `capacity_allocated + requested_units <= capacity_total`.
- Jika tidak ada baris yang berubah, kembalikan hasil kuota tidak tersedia.
- Pada saat Booking dibuat, `participant_count` sama dengan jumlah BookingParticipant yang dibuat dari checkout slots; `capacity_units` dan counter konsisten dengan unit kapasitas yang dialokasikan. Setelah cancellation/forfeiture, jumlah ACTIVE boleh lebih kecil tanpa mengubah snapshot `Booking.participant_count`.

Booker dapat mengisi seluruh formulir peserta dalam satu sesi checkout. Setiap peserta tetap disimpan sebagai record tersendiri; data satu peserta tidak boleh disalin otomatis untuk memenuhi data peserta lain. Harga per peserta, add-on, diskon, biaya, dan pajak dibekukan pada snapshot. Perubahan harga katalog setelah commit tidak mengubah tagihan Booking.

## 5. Private Trip: request, quotation, acceptance

### 5.1 Request bukan Booking

PrivateTripRequest menyimpan kebutuhan pelanggan. Pembuatan request:
- tidak membuat Booking;
- tidak membuat PaymentObligation;
- tidak mengunci atau mengalokasikan kapasitas;
- tidak menjanjikan harga atau jadwal sebelum penawaran resmi diterbitkan.

Paket Private Trip standar yang tersedia untuk pembelian publik mengikuti jalur Booking standar. Kebutuhan di luar penawaran publik mengikuti quotation khusus.

### 5.2 Penerbitan penawaran

Admin membuat revisi penawaran baru yang memuat ruang lingkup, rincian biaya, mata uang, jadwal/rentang tanggal (`proposed_start_at`/`proposed_end_at`), jumlah peserta yang disepakati (`private_trip_offers.participant_count`), kapasitas yang diperlukan, masa berlaku, syarat, dan kebijakan perubahan/pembatalan yang berlaku. Nilai participant_count pada Offer membekukan hasil negosiasi dan tidak bergantung pada requested count awal di Request. Bila Meeting Point dipilih, Offer menyimpan referensi master dan snapshot nama/alamat/instruksi. Itinerary khusus disimpan sebagai ordered `itinerary_snapshot` pada Offer, bukan dipaksakan menjadi itinerary katalog publik. Setiap `private_trip_offer_line` memiliki `line_category`: `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`. Kategori `TRANSPORT` dapat digunakan untuk format perjalanan apa pun bila sesuai itinerary; `LODGING` hanya digunakan pada Private Trip Camping bila diperlukan. Validasi konteks dilakukan pada use case karena CHECK row-local tidak dapat membaca relasi produk/kategori. Kategori tersebut tidak mewakili rental transportasi, armada, atau inventaris penginapan mandiri.

- Setiap revisi memiliki `revision_number` unik dalam satu PrivateTripRequest. Maksimal satu revisi per request boleh berstatus ACCEPTED; unique partial index menjadi perlindungan database. Revisi penawaran yang telah dikirim/diterima tidak boleh diedit diam-diam. Perubahan material membuat revisi baru.
- Revisi lama yang tidak lagi dapat diterima ditandai SUPERSEDED atau EXPIRED sesuai alasan.
- Total penawaran harus sama dengan penjumlahan baris setelah diskon/biaya yang dinyatakan.
- Penawaran yang dikirim adalah snapshot komersial yang dapat diterima pelanggan: line items, harga/currency, terms, jadwal yang ditawarkan, Meeting Point snapshot, dan itinerary snapshot dibekukan bersama revisi. Perubahan material membuat revisi baru.
- Penawaran yang diterima tidak boleh diubah; perubahan berikutnya membutuhkan kesepakatan/revisi baru sesuai kebijakan.

### 5.3 Penerimaan dan konversi menjadi Booking

Dalam satu transaksi:
1. Klaim idempotency key penerimaan.
2. Kunci PrivateTripRequest, lalu PrivateTripOffer.
3. Validasi bahwa Offer milik Request yang benar, Request belum CONVERTED/CANCELLED/CLOSED, Offer berstatus SENT, `valid_until > database transaction time`, belum diterima, pelanggan berhak menerimanya, serta jadwal, agreed participant_count, Meeting Point, dan itinerary yang disepakati sudah terisi pada snapshot. Pemeriksaan waktu database tetap otoritatif meskipun worker belum sempat menandai Offer EXPIRED.
4. Kunci Departure yang ditetapkan untuk penawaran, jika sudah dibuat; validasi produk, tanggal, status, capacity_unit GROUP, dan kapasitas.
5. Buat atau tetapkan Departure Private Trip dari jadwal yang disetujui pada Offer; salin Meeting Point reference/snapshot dan itinerary snapshot ke Departure/Booking sesuai model, tanpa mengubah snapshot Offer. Itinerary khusus tetap berasal dari Offer snapshot, tidak perlu membuat itinerary_variants publik.
6. Buat Booking dengan referensi Offer sebagai satu-satunya sumber harga khusus; product, currency, grand_total, participant_count, dan Meeting Point Booking harus sama persis dengan Offer.
7. Buat peserta, snapshot harga dari offer, snapshot syarat, satu PaymentObligation, dan CapacityAllocation.
8. Ubah status Offer menjadi ACCEPTED dan Request menjadi CONVERTED; isi accepted_at. Status ACCEPTED berarti pelanggan telah menyetujui Offer dan konversi Booking berhasil dalam transaksi yang sama; tidak ada status CONVERTED terpisah pada Offer.
9. Buat history, audit, outbox, dan hasil idempotensi.
10. Commit.

Unique partial index pada `private_trip_offers.private_trip_request_id WHERE status='ACCEPTED'` memastikan satu Request hanya memiliki satu Offer diterima; unique partial index pada `bookings.private_trip_offer_id` memastikan satu Offer tidak menghasilkan lebih dari satu Booking. Lock Request→Offer menserialisasi revisi yang berbeda; kedua partial unique index tetap menjadi perlindungan database terakhir. Request duplikat dengan key sama menerima hasil pertama.

### 5.4 Unit kapasitas Private Trip

Untuk Departure dengan `capacity_unit = GROUP`, satu Booking/rombongan memakai satu unit GROUP. Offer participant_count harus sama dengan Booking participant_count dan digunakan untuk manifest, sedangkan capacity_units tetap satu. `capacity_total=1` berarti jadwal khusus satu rombongan; nilai lebih besar memungkinkan beberapa rombongan berbagi Departure bila NUN memilihnya. Jumlah orang tetap disimpan pada `participant_count` dan digunakan untuk manifest, keselamatan, serta batas paket; jangan menyimpulkan unit GROUP dari participant_count.

## 6. Capacity allocation, release, dan rekonsiliasi

### 6.1 Alokasi

Alokasi selalu mencatat Departure, Booking, allocation_sequence, capacity_units, participant_count snapshot saat alokasi dibuat, status, dan waktu. FK Booking dan Departure bersifat independen agar row RELEASED tetap dapat menunjuk Departure asal setelah Booking berpindah. `participant_count` tidak otomatis turun ketika peserta CANCELLED/FORFEITED; `capacity_units` adalah jumlah unit kapasitas yang masih ditahan dan hanya dapat diubah melalui aksi Admin terotorisasi serta audit. Hanya satu alokasi ACTIVE per Booking pada satu waktu; pada commit, Departure allocation ACTIVE wajib sama dengan `bookings.departure_id`.

Counter `departures.capacity_allocated` dan ledger `capacity_allocations` wajib diperbarui dalam transaksi yang sama. Conditional UPDATE/row lock adalah perlindungan otoritatif; tampilan ketersediaan publik hanya indikatif.

### 6.2 Pelepasan idempoten

Pelepasan dilakukan dengan transisi bersyarat ACTIVE → RELEASED:
- Kunci Departure lalu Booking mengikuti urutan lock.
- Ubah allocation hanya jika status masih ACTIVE.
- Kurangi counter hanya jika transisi ACTIVE → RELEASED benar-benar terjadi.
- Jika sudah RELEASED, kembalikan hasil idempoten tanpa mengurangi counter lagi.
- Counter tidak boleh menjadi negatif.
- Simpan alasan, aktor, waktu, history, audit, dan outbox sesuai use case.

### 6.3 Perubahan jumlah peserta

Penambahan/pengurangan peserta harus:
- memvalidasi batas paket dan waktu perubahan;
- menghitung selisih unit sesuai capacity_unit;
- mengunci Departure lalu Booking;
- memperbarui peserta, participant_count, allocation, dan counter secara atomik;
- membuat snapshot penyesuaian harga atau adjustment yang dapat diaudit;
- menolak perubahan jika kapasitas tidak cukup.

### 6.4 Rekonsiliasi

Job rekonsiliasi membandingkan counter Departure dengan SUM(capacity_units) dari allocation ACTIVE. Job juga memeriksa:
- satu alokasi ACTIVE per Booking;
- jumlah seluruh BookingParticipant vs `Booking.participant_count` snapshot; jumlah ACTIVE yang lebih kecil karena CANCELLED/FORFEITED bukan mismatch dan tidak memicu pelepasan kapasitas otomatis;
- kesesuaian Departure Booking dan Allocation;
- kapasitas tidak melebihi total.

Mismatch termasuk allocation ACTIVE yang Departure-nya berbeda dari `bookings.departure_id`, allocation RELEASED yang tidak lagi menunjuk Booking/Departure valid, atau counter berbeda dari SUM allocation ACTIVE. Temuan menghasilkan audit/alert. Koreksi dilakukan melalui use case administratif terkontrol, bukan update manual tanpa jejak.

## 7. Pembayaran FULL atau DP + BALANCE

### 7.1 Kewajiban dan pilihan pembayaran

Satu Booking memiliki satu PaymentObligation untuk total tagihan dan transaksi provider tetap agregat pada tingkat Booking. Sistem juga membuat alokasi internal setiap transaksi terverifikasi kepada BookingParticipant berdasarkan snapshot harga dan tahap pembayaran. Alokasi internal tidak membuat transaksi provider per peserta dan tidak menyatakan siapa yang mengirim dana. Pilihan V1:
- `FULL`: satu transaksi pembayaran untuk seluruh amount_due; atau
- `DEPOSIT_AND_BALANCE`: satu transaksi DP agregat tepat 50%, lalu satu transaksi pelunasan sebesar collectibleBalance peserta ACTIVE.

Cicilan bertahap di luar dua tahap tersebut tidak didukung. Untuk `DEPOSIT_AND_BALANCE`, nominal DP awal harus tepat `ROUND(amount_due * 0.50, 2)`. Pada kondisi tanpa pembatalan/forfeiture peserta, BALANCE sama dengan `amount_due - deposit_amount`. Setelah lifecycle peserta berubah, jumlah BALANCE yang dapat ditagih dihitung dari jumlah `remainingAmount` peserta yang masih `ACTIVE`, bukan semata-mata gross `amount_due - deposit_amount`. Peserta `CANCELLED` maupun `FORFEITED` tidak lagi menjadi collectible balance. Unpaid remainingAmount peserta CANCELLED dihapus dari tagihan dan tidak dialihkan ke peserta lain; paid-share peserta CANCELLED mengikuti refund policy snapshot. Instruksi BALANCE harus dihitung ulang setelah lifecycle berubah. Backend menetapkan nominal tersebut secara server-side; client tidak mengirim persentase atau nominal DP. FULL tetap membayar 100% dalam satu tahap. Pelunasan sisa wajib paling lambat H-3. Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak instruksi berhasil diterbitkan; expiry dan rekonsiliasi dana terlambat sudah diputuskan pada Booking/Payment API §4.1–4.2. Aturan 15 menit tersebut tidak berlaku untuk instruksi `BALANCE`; masa berlaku instruksi BALANCE tetap merupakan parameter engineering; konsekuensi H-3 sudah ditetapkan dan tidak bergantung pada komunikasi peserta.

Untuk rencana DP, API hanya menerima `paymentPlan=FULL` atau `paymentPlan=DEPOSIT_AND_BALANCE`; client tidak mengirim `depositPercentage`/`deposit_amount`. Backend menghitung DP tepat 50%. CHECK database legacy `deposit_amount >= ROUND(amount_due * 0.50, 2)` dan `< amount_due` masih terlalu longgar; migration additive harus menambahkan invariant `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. BALANCE adalah collectibleBalance peserta ACTIVE; tanpa perubahan lifecycle peserta nilainya sama dengan `amount_due - deposit_amount`. Semua nilai menggunakan mata uang yang sama. Alokasi peserta menggunakan satuan minor mata uang. Komponen yang secara eksplisit melekat pada peserta dialokasikan langsung; komponen bersama pada tingkat Booking (misalnya add-on rombongan) dibagi proporsional terhadap subtotal peserta sebelum pembulatan. Untuk setiap transaksi agregat yang diakui, sistem menghitung porsi setiap peserta dari komponen harga peserta dan tahap pembayaran terkait; sisa pembulatan dibagikan dengan metode largest-remainder dan tie-breaker berdasarkan urutan stabil `BookingParticipant.id`. Jumlah alokasi wajib sama persis dengan nominal transaksi agregat. Setiap alokasi menyimpan referensi transaksi sumber, peserta, tahap, nominal, mata uang, algoritme/versi, dan waktu pencatatan. Koreksi alokasi hanya melalui batch adjustment append-only yang memindahkan nominal antar peserta pada transaksi yang sama; jumlah seluruh delta per batch wajib nol, minimal dua peserta berbeda, dan saldo net setiap peserta tidak boleh negatif. Setelah seluruh adjustment yang telah commit diperhitungkan, net allocation peserta pada transaksi sumber juga tidak boleh turun di bawah jumlah source_amount yang telah dikomitmenkan oleh Refund berstatus REQUESTED, APPROVED, PROCESSING, atau PAID. Adjustment yang akan mengurangi backing amount di bawah komitmen refund ditolak. Batch memerlukan source reference, alasan, permission, fresh step-up, idempotency, dan audit; ledger sumber tidak diubah. Underpayment/overpayment yang belum diakui tidak masuk ledger; dana tersebut dicatat sebagai exception/unapplied receipt sampai Admin menyelesaikan rekonsiliasi terotorisasi.

### 7.2 Pengiriman bukti

Pengiriman bukti membuat PaymentSubmission dan metadata media privat. Ini tidak menambah pembayaran yang diakui dan tidak mengubah Booking menjadi CONFIRMED. File diunggah ke storage privat sebelum transaksi atau menggunakan alur staging; transaksi hanya menyimpan metadata yang sudah tersedia. Jika commit gagal, file staging dibersihkan oleh proses kompensasi.

### 7.3 Verifikasi manual

Dalam satu transaksi:
1. Jika operasi memakai IdempotencyRecord, claim record terlebih dahulu; kemudian baca `departure_id` dari Booking tanpa lock dan kunci Departure.
2. Kunci Booking dan revalidasi bahwa `Booking.departure_id` masih sama dengan Departure yang telah dikunci; jika berubah, rollback dan ulangi transaksi dengan Departure terbaru. Setelah itu kunci PaymentObligation lalu PaymentSubmission sesuai urutan kanonis.
3. Pastikan submission masih menunggu keputusan dan belum menghasilkan transaksi serta `payment_stage` sesuai `payment_plan` dan belum ada tahap yang bertentangan.
4. Validasi nominal terhadap nilai tahap yang diwajibkan.
5. Catat keputusan verifikasi append-only.
6. Jika ditolak, simpan alasan dan jangan buat PaymentTransaction.
7. Jika diterima, buat tepat satu PaymentTransaction dengan referensi submission unik.
8. Buat PaymentTransactionParticipantAllocation untuk seluruh peserta berdasarkan price snapshot dan tahap pembayaran; jumlah alokasi wajib sama persis dengan nominal PaymentTransaction.
9. Hitung ulang jumlah terbayar dan saldo kewajiban agregat dari transaksi yang diakui; paid-share/saldo peserta dihitung dari ledger alokasi.
10. Perbarui status PaymentObligation dan, hanya jika aturan konfirmasi terpenuhi, transisikan Booking.
11. Jika transisi Booking menjadi CONFIRMED, simpan perubahan Booking, PaymentVerification, dan ledger alokasi dalam transaksi yang sama. Manifest membaca peserta confirmed melalui Booking dan CapacityAllocation; tidak ada attendance write atau Operations registration port.
12. Buat audit dan outbox; commit.

Submission yang ditolak tetap menjadi riwayat. Pengiriman ulang membuat submission baru. Submission yang sudah diterima tidak dapat diverifikasi ulang.

### 7.4 Invariant tahap

- FULL eksklusif dengan DEPOSIT/BALANCE.
- DEPOSIT hanya dapat diakui satu kali.
- BALANCE hanya dapat diakui setelah DP diakui dan nilainya sama dengan collectibleBalance peserta ACTIVE pada saat verifikasi; tanpa perubahan lifecycle peserta nilainya sama dengan gross amount_due dikurangi deposit.
- FULL harus sama dengan seluruh amount_due.
- Nominal kurang/lebih tidak otomatis menandai tahap lunas; masuk exception/review dengan keputusan eksplisit.
- Unique constraint per obligation/stage dan unique payment_submission_id menjadi pertahanan database; lock PaymentObligation menegakkan kombinasi tahap.
- Webhook provider menggunakan provider event/reference unik dan signature verification sebelum transaksi pengakuan.

Status `PaymentObligation` tetap menggambarkan cakupan pembayaran agregat terhadap gross `amount_due` snapshot: UNPAID/PARTIALLY_PAID/PAID dihitung dari PaymentTransaction yang diakui. Status itu tidak sendirian menentukan jumlah yang masih boleh ditagih setelah peserta CANCELLED/FORFEITED. `collectibleBalance` adalah jumlah `remainingAmount` peserta ACTIVE; Finance outstanding dan nominal instruksi BALANCE harus memakai collectibleBalance. Peserta FORFEITED dikeluarkan dari collectibleBalance, sementara paid-share mereka tetap tercatat sebagai dana hangus dan tidak menjadi refund. Jangan mengubah gross amount_due atau transaksi historis untuk menyamarkan forfeiture. Refund adalah lifecycle terpisah dan tidak mengurangi jumlah pembayaran yang sudah diakui; jangan menjumlahkan submission yang belum diverifikasi.

### 7.5 Dana aktual yang belum dapat diakui (Payment Exception)

Setiap dana yang benar-benar diterima tetapi belum dapat diakui sebagai PaymentTransaction harus dicatat sebagai PaymentException, terpisah dari kewajiban dan transaksi pembayaran yang sah. Contoh: nominal kurang/lebih, tahap tidak cocok, referensi tidak cocok, pembayaran setelah expiry, atau dana diterima untuk Booking yang sudah EXPIRED/CANCELLED.

- PaymentException hanya dibuat dari webhook provider yang signature-nya valid atau rekonsiliasi bank/provider yang diverifikasi Admin. Timestamp/nominal yang dikirim browser atau pelanggan tidak menjadi bukti penerimaan dana. Waktu callback diterima tidak sama dengan waktu transaksi; gunakan timestamp transaksi provider yang terautentikasi untuk membedakan transaksi sebelum deadline yang callback-nya terlambat dari pembayaran yang benar-benar terjadi setelah `validUntil`. Jika Booking sudah EXPIRED/CANCELLED atau kapasitas telah dilepas, callback tidak mengaktifkan ulang Booking secara otomatis dan tetap memerlukan rekonsiliasi/pemulihan Admin.
- Event provider yang sama hanya menghasilkan satu fakta exception; provider event/reference memiliki unique constraint dan idempotency. Callback dengan signature tidak valid ditolak dan dicatat sebagai security/audit event, bukan sebagai dana diterima.
- PaymentException tidak membuat PaymentTransaction, tidak mengubah PaymentObligation menjadi PAID, tidak mengonfirmasi Booking, tidak mengalokasikan dana ke peserta, dan tidak menahan/mengambil kapasitas.
- Receipt exception dapat diterapkan ke tahap melalui `PaymentExceptionApplication` setelah total receipt yang dipilih tepat memenuhi nominal tahap yang sah dan seluruh kondisi Booking/kapasitas terpenuhi. `PaymentExceptionResolution` RETURN_FUNDS hanya difinalisasi setelah transfer benar-benar berhasil; row tersebut menjadi canonical cash-out fact dengan resolved_amount, currency, payout_reference, proof, resolved_at, reason, dan actor. Percobaan transfer sebelum sukses dicatat terpisah sebagai append-only `PaymentExceptionReturnPayoutAttempt`; FAILED/PENDING attempt bukan cash-out. Proof `REFUND_PROOF` diunggah melalui `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` dan wajib terikat pada payout attempt yang dimiliki exception yang sama. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent harus atomik; CLOSE_DUPLICATE/CLOSE_INVALID hanya menutup receipt tanpa mengalokasikan atau mengembalikan dana. Semua tindakan memerlukan Admin berizin, step-up, alasan, sumber bukti, idempotency, dan audit.
- Jika beberapa receipt exception digabung untuk memenuhi satu tahap, satu PaymentTransaction dibuat untuk nilai tahap yang tepat, kemudian dibuat PaymentTransactionParticipantAllocation berdasarkan price snapshot/tahap pembayaran dan setiap receipt dihubungkan melalui PaymentExceptionApplication. Jumlah aplikasi tidak boleh melebihi nilai receipt; jumlah aplikasi untuk PaymentTransaction harus sama persis dengan nominal transaksi. Pembuatan transaksi, alokasi peserta, dan seluruh aplikasi receipt harus atomik.
- Untuk Booking EXPIRED/CANCELLED atau kapasitas yang telah dilepas, aplikasi receipt ke PaymentTransaction ditolak secara default. Pemulihan hanya melalui use case Admin terpisah yang mengunci Departure/Booking, memeriksa ketersediaan, mengalokasikan kapasitas secara atomik, dan mencatat alasan; tidak ada reaktivasi otomatis.
- Underpayment yang belum dilengkapi tetap menjadi exception dan tidak dapat memenuhi tahap DP/BALANCE. Overpayment hanya dapat menerapkan nominal tahap yang sah; kelebihan harus dikembalikan atau tetap menjadi dana unapplied yang tercatat.
- PaymentException, PaymentExceptionApplication, dan PaymentExceptionResolution merupakan ledger append-only. Koreksi dilakukan melalui resolusi baru; jangan menimpa fakta receipt atau resolusi sebelumnya.
- Untuk setiap PaymentException, jumlah kumulatif `PaymentExceptionApplication.applied_amount` ditambah seluruh `PaymentExceptionResolution.resolved_amount` dengan kode `RETURN_FUNDS` tidak boleh melebihi `received_amount`. Lock row exception dan validasi lintas-row dilakukan atomik pada setiap aplikasi/resolusi; idempotency dan unique source reference mencegah receipt yang sama diaplikasikan atau dikembalikan dua kali. `CLOSE_DUPLICATE`/`CLOSE_INVALID` tidak mengalokasikan atau mengembalikan dana.


### 7.6 Collectible balance setelah lifecycle peserta

- `PaymentObligation.amount_due` adalah gross snapshot nilai Booking dan tidak diturunkan atau ditulis ulang ketika peserta CANCELLED/FORFEITED.
- `participantAmountDue` berasal dari snapshot harga/komponen peserta; `paidAmount` berasal dari ledger PaymentTransactionParticipantAllocation setelah adjustment yang sah; `remainingAmount = max(participantAmountDue - paidAmount, 0)`.
- `collectibleBalance = SUM(remainingAmount)` untuk BookingParticipant ACTIVE saja. Peserta CANCELLED langsung dikeluarkan dari jumlah yang dapat ditagih; unpaid share tidak dialihkan ke peserta lain, sedangkan paid-share mengikuti refund policy snapshot (H-14+ 100%, H-13..H-7 50%, di bawah H-7..H-0 0%). Peserta FORFEITED juga dikeluarkan dan paid-share hangus tanpa refund. H-3 worker mengubah ACTIVE dengan remainingAmount > 0 menjadi FORFEITED dan mencatat AuditEvent/Outbox atomik bersama lifecycle peserta.
- Nominal PaymentInstruction BALANCE dan PaymentTransaction BALANCE harus sama persis dengan collectibleBalance pada saat tahap diproses. Instruksi BALANCE aktif yang menjadi stale setelah lifecycle peserta berubah harus direvoke/supersede dan diterbitkan ulang setelah nilai baru dihitung; provider callback tidak boleh mengakui nominal lama yang tidak lagi sesuai.
- Jika tidak ada perubahan peserta, collectibleBalance sama dengan `amount_due - deposit_amount`. Jika ada peserta CANCELLED/FORFEITED, collectibleBalance menghitung hanya peserta ACTIVE; gross PaymentObligation dan transaksi historis tidak ditulis ulang. Perubahan lifecycle peserta wajib memicu recompute serta revoke/supersede instruksi BALANCE stale secara atomik.
- Status PaymentObligation UNPAID/PARTIALLY_PAID/PAID tetap menunjukkan coverage pembayaran terhadap gross amount_due. `collectibleBalance` adalah metrik terpisah dan menjadi dasar tagihan BALANCE serta Finance outstanding. Status PARTIALLY_PAID dapat tetap tampil ketika sebagian gross amount telah hangus dan collectibleBalance sudah nol; UI/API wajib menampilkan keduanya agar tidak memberi kesan masih ada tagihan.

## 8. Pembatalan dan refund

### 8.1 Pembatalan Booking
V1 tidak menyediakan public refund request form. Pelanggan menghubungi Admin melalui kanal resmi (telepon/WhatsApp); Admin memeriksa Booking dan pembayaran lalu mencatat Refund request/decision di Dashboard. Admin mencatat alasan, nominal yang diminta/disetujui, aktor, dan bukti transfer. Status PAID hanya ditetapkan setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount, payout_reference, dan proof_media_asset_id tersedia; UNIQUE (refund_id) membatasi satu payout sukses, sedangkan retry gagal dicatat pada RefundPayoutAttempt.



Pembatalan terdiri dari pengajuan (case) dan keputusan. Mengajukan pembatalan tidak otomatis mengubah status Booking, melepas kapasitas, atau membuat payout.

**Pengajuan cancellation:**
1. Baca departure_id Booking, kunci Departure, lalu kunci Booking dan validasi ulang status serta departure_id.
2. Kunci CapacityAllocation terkait, kemudian BookingParticipant sasaran untuk scope PARTICIPANT atau seluruh peserta untuk scope BOOKING (urut UUID menaik) sesuai urutan lock kanonis.
3. Tentukan `scope_type` BOOKING atau PARTICIPANT; scope PARTICIPANT wajib menyertakan `participant_id` yang berada pada Booking tersebut, sedangkan scope BOOKING wajib mengirim `participant_id = NULL`.
4. Di bawah Booking row lock, tolak scope BOOKING bila ada request PARTICIPANT aktif dan tolak scope PARTICIPANT bila ada request BOOKING aktif. Dua peserta berbeda boleh memiliki request PARTICIPANT aktif bersamaan; request duplikat untuk peserta sama ditolak oleh partial UNIQUE.
5. Buat `booking_cancellation_requests` dengan requester type, scope, participant_id, alasan/kategori, waktu, dan snapshot konteks kebijakan.
6. BookingParticipant, Booking, dan CapacityAllocation tidak berubah hanya karena request dibuat.

**Keputusan cancellation:**
1. Baca departure_id Booking, kunci Departure, lalu kunci Booking dan validasi ulang departure_id/status.
2. Kunci CapacityAllocation, BookingParticipant rows yang terlibat, BookingCancellationRequest, lalu PaymentObligation bila ada, mengikuti urutan lock kanonis.
3. Validasi kewenangan reviewer, status request, waktu keberangkatan, scope, dan aturan pembatalan.
4. Catat keputusan, aktor, waktu, alasan, dan evaluasi policy snapshot.
5. Jika scope BOOKING disetujui, transisikan Booking ke CANCELLED melalui use case Booking. Jika scope PARTICIPANT disetujui, ubah hanya BookingParticipant sasaran menjadi CANCELLED; Booking dan peserta lain tidak ikut dibatalkan. Recompute `collectibleBalance` dari peserta ACTIVE saja, sehingga unpaid `remainingAmount` peserta CANCELLED langsung dihapus dari tagihan dan tidak dialihkan ke peserta lain. Refresh/revoke instruksi BALANCE aktif yang stale secara atomik. Paid-share peserta CANCELLED mengikuti refund policy snapshot; di bawah H-7 termasuk H-3 sampai H-0 refund 0%.
6. Jika scope BOOKING disetujui, Booking menjadi CANCELLED. Jika seluruh peserta menjadi terminal melalui pembatalan/forfeiture per peserta, status Booking tidak berubah otomatis dan tidak ada workflow penutupan/rekonsiliasi Booking tambahan; status peserta, Booking, PaymentObligation, dan CapacityAllocation tetap merupakan fakta terpisah. Manifest tidak menampilkan peserta terminal dan collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. Pengajuan/persetujuan cancellation request maupun seluruh peserta yang terminal tidak otomatis melepas atau mengubah CapacityAllocation. Pelepasan/penyesuaian kapasitas adalah aksi Admin terpisah yang terotorisasi, idempoten, dan diaudit; NUN menentukan apakah kapasitas tersisa dijual kembali. Slot peserta yang hangus tidak dialihkan otomatis. Pembatalan Departure oleh NUN mengikuti DepartureCancellationResolution tersendiri dan hanya mengubah kapasitas sesuai keputusan eksplisit resolution.
7. Buat kewajiban/record refund bila diperlukan sesuai kebijakan; jangan menandainya selesai.
8. Simpan status history, audit, outbox, lalu commit.

Untuk pembatalan peserta yang disetujui, peserta terkait menjadi `CANCELLED`; pada forfeiture H-3 status menjadi `FORFEITED`. Peserta lain dalam Booking tetap aktif bila kewajiban mereka terpenuhi. Slot peserta yang dibatalkan/forfeited tidak dialihkan otomatis dan CapacityAllocation tidak dilepas otomatis; NUN menentukan apakah kapasitas tersisa dijual kembali, lalu Admin melakukan penyesuaian kapasitas melalui aksi terotorisasi dan audit. Pelepasan kapasitas tidak menunggu payout refund. Kegagalan payout tidak mengembalikan peserta/Booking menjadi aktif.

### 8.2 Kebijakan refund

- Kebijakan yang berlaku saat pelanggan menyetujui Booking dibekukan pada booking_refund_policy_snapshots.
- Kebijakan pembatalan peserta telah dikonfirmasi: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 termasuk H-0 refund 0% dari nominal yang telah dibayar untuk peserta terkait; reschedule satu kali minimal H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan.
- Pembatalan peserta dan pembatalan oleh NUN adalah aggregate/proses terpisah. Pembatalan Departure oleh NUN memberi setiap Booking terdampak pilihan refund 100% atau reschedule ke tanggal lain tanpa biaya tambahan.
- Checkout berbayar production baru boleh dibuat setelah kebijakan refund resmi dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot. Booking legacy yang tidak memiliki snapshot kebijakan tidak boleh diberi angka rekaan; kasusnya ditangani melalui review/manual sesuai keputusan yang tercatat dan audit.
- Kebijakan yang diubah berlaku ke Booking baru sesuai effective period; jangan mengubah snapshot Booking lama.

### 8.3 Persetujuan dan payout refund

Refund memiliki lifecycle tersendiri: REQUESTED → APPROVED/REJECTED → PROCESSING → PAID atau CANCELLED sesuai kebijakan final. Kegagalan transfer adalah status attempt, bukan kegagalan terminal kewajiban Refund. Timeout/hasil provider yang tidak pasti menjadi attempt UNKNOWN (bukan FAILED); selama UNKNOWN, Refund tetap PROCESSING dan attempt baru dilarang sampai status eksternal direkonsiliasi menjadi SUCCEEDED atau FAILED.

Saat menyetujui:
1. Semua operasi yang membuat/mengubah komitmen refund atau backing allocation memakai satu lock order: PaymentObligation → seluruh PaymentTransaction sumber (UUID menaik) → seluruh PaymentTransactionParticipantAllocation terkait (UUID menaik) → seluruh Refund yang sudah/akan memakai allocation tersebut (UUID menaik) → RefundPaymentTransactionSource rows (UUID menaik) → PaymentAllocationAdjustment batch/rows. Untuk cancellation, Departure dan Booking dikunci lebih dahulu sebelum urutan payment ini. Lock set harus mencakup seluruh Refund REQUESTED/APPROVED/PROCESSING/PAID yang menunjuk allocation sumber, bukan hanya Refund yang sedang diproses.
2. Setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama; transaksi milik peserta lain tidak boleh menjadi sumber Refund. Saat Refund REQUESTED dibuat, `refund_payment_transaction_sources` mengikat source_amount per transaksi dan menjadi reservation/commitment terhadap refundable share; total source_amount per Refund harus sama dengan requested_amount. Approval dapat menurunkan approved_amount tetapi tidak boleh menaikkan komitmen sumber tanpa transaksi amendment terpisah yang mengulang seluruh ceiling check.
3. Hitung source commitment seluruh Refund berstatus REQUESTED, APPROVED, PROCESSING, PAID, termasuk Refund yang dibuat bersamaan; REJECTED/CANCELLED tidak lagi mengunci refundable ceiling setelah terminal transition commit.
4. Pastikan total source commitment seluruh Refund aktif tidak melebihi total pembayaran bersih PaymentObligation maupun paid-share peserta; source_amount per transaksi tidak melebihi net allocation peserta setelah seluruh adjustment. Perhitungan dilakukan dari ledger sumber dan reservation aktif, bukan hanya approved_amount.
5. Pastikan approved_amount tidak melebihi requested_amount dan mata uang cocok.
6. Simpan aktor, alasan, nominal, dan status persetujuan.

Refund baru PAID setelah tepat satu `RefundPayout` sukses dengan amount sama persis dengan `approved_amount`, `payout_reference`, dan `proof_media_asset_id` tercatat. Finalisasi payout attempt mengunci Refund lalu attempt (dan tidak mengubah source reservation); hanya satu attempt PENDING/UNKNOWN boleh aktif per Refund. Attempt UNKNOWN menahan retry sampai hasil transfer dipastikan. Admin dapat menandai UNKNOWN dengan reason/idempotency; status hanya berubah menjadi SUCCEEDED atau FAILED setelah verifikasi eksternal. Retry hanya dibuat setelah attempt sebelumnya FAILED. Satu unique RefundPayout per refund_id adalah pertahanan database terakhir. Dua transfer eksternal yang sama-sama berhasil karena race tetap memerlukan reconciliation/manual exception handling untuk duplikasi dana keluar; database uniqueness tidak dapat membatalkan transfer eksternal kedua. Target schema menegakkan UNIQUE (`refund_id`) pada `refund_payouts`; kegagalan/retry tetap dicatat sebagai `RefundPayoutAttempt` dan tidak dihitung sebagai uang keluar. Finance mengakui fakta refund selesai; perubahan status Booking tidak menulis ulang transaksi pembayaran.

### 8.4 Pembatalan Departure oleh NUN

Pembatalan oleh operator tidak menggunakan `booking_cancellation_requests`, karena tabel tersebut merekam permintaan pembatalan pelanggan. Operator cancellation dimulai dari satu `departure_cancellation_events` pada Departure, lalu satu `departure_cancellation_resolutions` per Booking terdampak.

1. Admin mengunci Departure dan membuat `DepartureCancellationEvent`, mengubah Departure PUBLISHED → CANCELLED, serta membuat satu resolution PENDING untuk setiap Booking yang memiliki allocation ACTIVE pada Departure tersebut; semua perubahan ini atomik. Departure CANCELLED langsung menolak checkout/acceptance baru.
2. Resolution PENDING menunggu pilihan Booker; `customer_choice` NULL. Booker menyampaikan pilihan kepada NUN melalui kanal operasional; Admin berwenang mencatatnya pada Admin workflow. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint. FULL_REFUND dapat diproses setelah pilihan dan actor/time Admin dicatat. Untuk RESCHEDULE, pilihan dan target hanya di-commit bersama transaksi pemindahan setelah Departure tujuan lolos validasi dan kapasitas berhasil di-reserve. Lock Departure asal/tujuan UUID menaik → Booking → allocation/resolution. Jika target penuh/tidak kompatibel, rollback dan resolution tetap PENDING tanpa choice/target agar Booker dapat memilih target lain atau FULL_REFUND. Pilihan yang sudah diproses tidak dapat diganti diam-diam.
3. Untuk `FULL_REFUND`, Scheduling mengunci Departure sumber → Booking → allocation → resolution, lalu mengorkestrasi tiga owner: `Booking.CancelByOperator` (Booking menulis status CANCELLED + BookingStatusHistory), Scheduling melepaskan allocation/counter miliknya, dan `Payment.CreateOperatorRefunds` (Payment menulis Refund/source/payout request). Semua record database yang wajib atomik memakai transaction context yang sama; tidak ada cross-module table write. Payment menjalankan payout setelah commit melalui Outbox. Bila tidak ada dana yang pernah diakui, Payment tidak membuat Refund/Payout sintetis dan Scheduling dapat menyelesaikan resolution sebagai no-cash outcome dengan AuditEvent.
4. `RESCHEDULE` memindahkan seluruh Booking ke Departure tujuan yang tersedia tanpa biaya tambahan hanya jika Booking belum pernah dipindahkan sebelumnya. Untuk CUSTOMER_REQUEST, `Booking.Reschedule` menjadi orchestrator: Booking menulis `bookings.departure_id` miliknya dan memanggil Scheduling reserve/release CapacityAllocation command ports. Untuk OPERATOR_CANCELLATION, Scheduling tetap menjadi orchestrator dan memanggil primitive `Booking.UpdateDepartureForReschedule` command port untuk pointer Booking, sementara Scheduling mengelola capacity miliknya. Kedua jalur memakai transaction context yang sama dan tidak membentuk dependency cycle antar-orchestrator. Jika target tidak tersedia, rollback dan resolution tetap PENDING; jangan melepaskan allocation sumber sebelum target berhasil.
5. Status resolution COMPLETED hanya setelah pembatalan/refund yang diwajibkan atau reschedule berhasil. Status event RESOLVED setelah semua resolution tidak lagi PENDING; CLOSED setelah semua resolution terminal (COMPLETED/CANCELLED). Setiap perubahan dicatat AuditEvent/Outbox; notifikasi gagal tidak membatalkan transaksi sumber.

Alur ini hanya untuk pembatalan oleh NUN (misalnya cuaca/force majeure atau kuota tidak terpenuhi), dengan pilihan FULL_REFUND 100% dana yang telah diterima atau RESCHEDULE tanpa biaya tambahan. Pembatalan yang diminta peserta menggunakan `BookingCancellationRequest` dan policy snapshot peserta pada §8.2; jangan menerapkan pilihan operator ini sebagai pengganti kebijakan peserta.

## 9. Reschedule Booking

Reschedule adalah pemindahan seluruh Booking beserta semua peserta terdaftar ke Departure lain, bukan pembatalan lalu booking baru. V1 tidak mendukung pemindahan sebagian peserta dari satu Booking; kebutuhan tersebut memerlukan proses pemisahan Booking yang terpisah dan bukan bagian dari kontrak saat ini.

Baseline V1:
- Admin mencatat dan mengeksekusi permintaan yang diterima melalui kanal resmi NUN; tidak ada public reschedule form.
- Maksimal satu pemindahan Departure per Booking secara total, termasuk reschedule atas permintaan pelanggan maupun pilihan RESCHEDULE pada resolution pembatalan Departure oleh NUN. Reschedule atas permintaan pelanggan harus diterima paling lambat H-7 sebelum Departure awal; resolution operator dapat terjadi kapan pun sebagai akibat pembatalan oleh NUN, tetapi tetap memakai batas satu kali yang sama. Jika batas sudah digunakan, resolution operator hanya dapat memilih FULL_REFUND.
- Departure tujuan harus untuk TravelProduct dan participation type yang sama, berstatus PUBLISHED/bookable, memiliki capacity unit yang kompatibel, tersedia, dan mendukung Meeting Point yang tersimpan pada Booking.
- Sumber reschedule normal (permintaan Booker) harus Departure PUBLISHED dan memenuhi batas H-7. Sumber reschedule operator hanya boleh Departure CANCELLED yang memiliki DepartureCancellationEvent valid dan resolution PENDING; jalur ini tidak memakai batas H-7. Kedua jalur tetap memakai batas satu kali pemindahan yang sama.
- Reschedule tanpa biaya tambahan, mempertahankan harga serta seluruh snapshot harga/terms/refund policy awal dan PaymentObligation. Tidak ada charge, refund selisih, atau repricing akibat perpindahan jadwal.
- Penggunaan satu kali dibuktikan oleh riwayat `capacity_allocations.allocation_sequence`: alokasi awal sequence 1, satu reschedule menghasilkan sequence 2. Tidak boleh ada sequence reschedule ketiga. AuditEvent menyimpan aktor, alasan, Departure asal/tujuan, dan waktu.

Dalam satu transaksi:
1. Klaim IdempotencyRecord.
2. Baca Departure asal Booking tanpa lock, lalu kunci Departure asal dan tujuan dengan urutan UUID menaik.
3. Kunci Booking dan validasi ulang Departure asal serta status sesuai source mode: CUSTOMER_REQUEST mensyaratkan Departure PUBLISHED dan masih memenuhi batas H-7; OPERATOR_CANCELLATION mensyaratkan Departure CANCELLED serta resolution PENDING dari event yang sah. Pastikan Booking belum pernah di-reschedule.
4. Validasi Departure tujuan, produk/participation type, capacity unit, tanggal, booking window, Meeting Point, dan kapasitas.
5. Booking.Reschedule memanggil Scheduling `ReserveCapacityForReschedule` command port yang conditional-reserve counter Departure tujuan; belum membuat row allocation ACTIVE baru karena partial UNIQUE hanya mengizinkan satu allocation ACTIVE per Booking.
6. Scheduling `ReleaseCapacityForReschedule` mengubah allocation asal ACTIVE → RELEASED dan mengurangi counter asal tepat satu kali.
7. Booking module memperbarui `bookings.departure_id` miliknya melalui command port. Status BookingParticipant tidak berubah; CANCELLED/FORFEITED tetap terminal dan tidak direaktivasi. `participant_count` dan `capacity_units` snapshot dibawa sesuai allocation sumber; harga, PaymentObligation, dan snapshot komersial tidak berubah.
8. Scheduling membuat allocation tujuan ACTIVE dengan `allocation_sequence = 2`; pada commit harus menjadi satu-satunya allocation ACTIVE dan `departure_id`-nya sama dengan `bookings.departure_id`. Semua command port memakai TransactionRunner yang sama.
9. Simpan AuditEvent dan OutboxMessage `booking.rescheduled.v1`; tidak membuat BookingStatusHistory karena status Booking tidak berubah.
10. Simpan hasil idempotency dan commit.

Jika reserve counter tujuan atau langkah berikutnya gagal, seluruh transaksi rollback: Booking tetap pada Departure asal, allocation asal tetap ACTIVE, dan counter kedua Departure tidak berubah. Setelah commit hanya satu CapacityAllocation yang boleh ACTIVE untuk Booking tersebut dan harus menunjuk `bookings.departure_id`. Retry dengan Idempotency-Key dan payload yang sama mengembalikan hasil pertama; key sama dengan payload berbeda menghasilkan konflik.

## 10. Eksekusi Departure, manifest peserta, dan riwayat perjalanan

1. Departure memiliki jadwal, opsi Meeting Point yang dikonfigurasi, kompatibilitas paket/itinerary, dan kapasitas.
2. Manifest peserta aktif diturunkan dari Booking CONFIRMED dan CapacityAllocation yang eligible. PENDING_PAYMENT, CANCELLED, EXPIRED, dan allocation RELEASED tidak disertakan.
3. Konfirmasi Booking tidak membuat peserta Operations atau record kehadiran terpisah. Verifikasi pembayaran mengubah Booking melalui use case Booking; Payment tidak pernah menulis data milik Operations.
4. Core V1 tidak menyimpan kehadiran fisik, check-in, status hadir/tidak hadir, atau status keberangkatan aktual. NUN mengonfirmasi kehadiran, mengirim pengingat, menangani keterlambatan, dan mengoordinasikan peserta secara langsung melalui kanal operasionalnya.
5. Departure History menyimpan snapshot akhir Departure, Meeting Point/itinerary terpilih, referensi Booking, referensi peserta yang pernah terdaftar melalui allocation pada Departure tersebut (termasuk allocation RELEASED untuk jejak reschedule/operator cancellation), snapshot nama/tugas kru, dan fakta eksekusi yang relevan. Dokumen ini bukan daftar kehadiran.
6. Departure History difinalisasi melalui use case Admin terpisah setelah Departure terminal; untuk operator cancellation, seluruh resolution harus terminal dan event CLOSED. Finalisasi mengunci Departure → Booking rows → CapacityAllocation → BookingParticipant rows → TripExecution → CrewProfile rows → DepartureCrewRosterEntry rows → current history revision, lalu membuat snapshot immutable. Koreksi membuat revision baru dengan actor/reason; V1 tidak menambahkan alur koreksi kehadiran atau revisi attendance.
7. Panduan perlengkapan peserta tetap menjadi konten editorial CMS. Operations tidak menyimpan kesiapan PRE_TRIP. Roster kru Departure adalah catatan administrasi sederhana; konfirmasi dan ketersediaan kru tetap offline. Awal TripExecution tidak melakukan handoff kru.
8. Start TripExecution mengunci Departure dan hanya menerima Departure PUBLISHED; bila operator cancellation mengunci dan membatalkan Departure lebih dahulu, start ditolak. Sebaliknya, bila start berhasil lebih dahulu, operator cancellation sebelum-trip ditolak dan penghentian berikutnya menggunakan TripExecution abort.
9. `Operations.CompleteExecution` mengunci Departure → Booking rows (UUID menaik) → CapacityAllocation rows → BookingParticipant rows (UUID menaik) → TripExecution. Operations menulis TripExecution; ia memanggil `Scheduling.CompleteDeparture` untuk status Departure dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED dengan allocation ACTIVE. Booking menulis BookingStatusHistory. Seluruh command ports memakai transaction context yang sama; tidak ada Operations direct write ke tabel Booking/Scheduling. Abort mengubah TripExecution melalui Operations dan memanggil `Scheduling.AbortDeparture` untuk status Departure; tidak ada Booking/Payment side effect otomatis. Departure History bukan efek otomatis dari execution close.
10. Abort mengubah TripExecution ABORTED melalui Operations dan Departure ABORTED melalui Scheduling.AbortDeparture dalam satu transaksi. History difinalisasi kemudian melalui use case Admin terpisah. Abort tidak otomatis mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial setelah trip dimulai lalu dihentikan merupakan SOP/internal NUN di luar workflow Core; Core tidak mengotomatisasi refund, kompensasi, reschedule, atau perubahan kapasitas.


## 11. Booking expiry dan worker

Untuk instruksi pembayaran awal `FULL`/`DEPOSIT`, `PaymentInstruction.valid_until` adalah `issued_at + 15 minutes`; bila tidak ada pembayaran tepat waktu yang diakui, Booking menjadi `EXPIRED`, instruksi awal aktif menjadi `REVOKED`, dan CapacityAllocation menjadi `RELEASED` secara atomik/idempoten tepat satu kali. Gunakan timestamp transaksi provider yang terautentikasi untuk rekonsiliasi dana terlambat; callback yang terlambat tidak otomatis berarti pembayaran terlambat. Tidak ada reaktivasi Booking atau reacquisition kapasitas otomatis. Aturan ini tidak menetapkan expiry untuk instruksi `BALANCE` dan tidak mengubah H-3.

Worker:
1. Memilih kandidat yang due dengan query terindeks dan `FOR UPDATE SKIP LOCKED`.
2. Memvalidasi ulang deadline dan status setelah lock.
3. Mengunci Departure lalu Booking mengikuti urutan kanonis; bila diperlukan, ambil kandidat tanpa lock terlebih dahulu kemudian jalankan transaksi per Booking.
4. Transisikan Booking menjadi EXPIRED jika masih memenuhi syarat.
5. Lepaskan alokasi hanya jika masih ACTIVE.
6. Terapkan aturan payment/refund untuk uang yang telah diterima sebagai proses terpisah; pembayaran terlambat tidak otomatis mengaktifkan Booking.
7. Simpan history, audit, outbox, lalu commit.

Worker boleh berjalan berulang atau paralel. Transisi status dan pelepasan alokasi harus idempoten. Gunakan indeks pada status dan deadline untuk menghindari scan seluruh tabel.

## 12. Transactional Outbox dan notifikasi

- OutboxMessage ditulis dalam transaksi yang sama dengan perubahan domain yang menghasilkan event.
- Worker mengklaim pesan tersedia dengan `FOR UPDATE SKIP LOCKED`, mencatat lease/attempt, lalu melakukan pengiriman di luar transaksi database utama.
- Semantik pengiriman adalah at-least-once; duplikasi mungkin terjadi. Setiap consumer/provider call menggunakan event ID atau idempotency key agar efek ganda dicegah.
- Kegagalan sementara dijadwalkan ulang menggunakan backoff dan batas retry. Kegagalan permanen masuk dead-letter/manual review.
- NotificationDelivery adalah satu delivery per pesan, penerima, dan kanal; setiap percobaan disimpan append-only pada tabel NotificationDeliveryAttempt agar riwayat retry tidak hilang.
- Outbox tidak menyimpan secret, bukti pembayaran, atau PII berlebihan. Payload membawa identifier dan data minimum; worker mengambil detail dengan otorisasi internal.
- Email/WhatsApp gagal tidak membatalkan Booking, pembayaran, pembatalan, atau reschedule yang telah commit.

## 13. Matriks rollback dan hasil yang diharapkan

| Skenario | Hasil wajib |
|---|---|
| Kuota tidak cukup | Tidak ada Booking, allocation, atau counter berubah |
| Error setelah counter dialokasikan sebelum commit | Seluruh transaksi rollback; counter kembali |
| Idempotency key dan payload sama | Hasil awal dikembalikan tanpa duplikasi |
| Idempotency key sama, payload berbeda | Konflik; tidak ada perubahan |
| Dua penerimaan offer bersamaan | Satu Booking saja |
| Dua verifikasi submission bersamaan | Satu keputusan dan satu PaymentTransaction saja |
| Submission ditolak | Tidak ada PaymentTransaction; riwayat tetap ada |
| Pembatalan diulang | Counter tidak berkurang dua kali |
| Refund approval bersamaan | Total komitmen tidak melebihi batas pembayaran |
| Reschedule tujuan penuh | Booking dan alokasi asal tidak berubah |
| Expiry worker berjalan paralel | Satu transisi EXPIRED dan satu pelepasan |
| Email/provider gagal setelah commit | Transaksi bisnis tetap commit; Outbox retry |
| Webhook provider duplikat | Tidak ada PaymentTransaction kedua |
| Harga katalog berubah | Snapshot transaksi lama tetap identik |

## 14. Matriks pengujian konkurensi dan integrasi

Pengujian wajib memakai PostgreSQL nyata dengan dua atau lebih koneksi/transaksi bersamaan; mock repository tidak cukup untuk membuktikan lock dan constraint.

1. Dua Open Trip booking memperebutkan satu slot tersisa; hanya satu berhasil.
2. Dua Private Trip acceptance memproses offer sama; satu Booking tercipta.
3. Dua submission berbeda mencoba membayar tahap sama; hanya satu transaksi tahap diakui.
4. FULL dan DEPOSIT bersamaan untuk obligation yang sama; kombinasi ditolak.
5. Dua refund disetujui bersamaan; ceiling tetap terjaga.
6. Dua cancellation/expiry mencoba melepas alokasi sama; counter hanya berkurang sekali.
7. Dua reschedule ke Departure tujuan yang sama berebut slot terakhir; satu berhasil.
8. Dua reschedule yang melibatkan Departure sama dengan urutan input terbalik; lock sorting mencegah deadlock yang dapat dihindari.
9. Worker Outbox mengklaim pesan yang sama; hanya satu lease aktif, consumer tetap aman terhadap redelivery.
10. Deadlock/serialization failure yang disimulasikan; retry terbatas tidak membuat duplikasi.
11. Constraint FK komposit menolak Booking/Allocation lintas Departure/produk.
12. Reconciliation mendeteksi counter dan participant_count yang tidak sesuai.

## 15. Status keputusan bisnis dan pekerjaan teknis yang masih terbuka

### 15.1 Keputusan NUN
Tidak ada keputusan bisnis yang saat ini menunggu konfirmasi untuk desain sistem Core V1. Penanganan peserta dan remedy komersial setelah TripExecution ABORTED merupakan SOP/internal NUN di luar workflow Core. Unpaid remainingAmount peserta CANCELLED sebelum H-3 dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta lain; paid-share mengikuti refund policy snapshot. Keputusan pembatalan peserta, refund, reschedule, H-3 forfeiture, H-0 forfeiture, input NIK tanpa upload KTP, harga pembangunan, Midtrans, serta domain/hosting telah dicatat pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md). SLA refund publik tidak dijanjikan; penetapan target hanya diperlukan jika NUN ingin membuat komitmen waktu kepada pelanggan. Kontak resmi dan brand asset merupakan materi onboarding, bukan keputusan desain.

### 15.2 Pekerjaan desain dan implementasi ZiroCraft
1. Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak berhasil diterbitkan setelah transaksi Booking commit. Aturan ini sudah diputuskan; bukan pending NUN.
2. Masa berlaku instruksi `BALANCE` dan jendela pengiriman ulang pembayaran ditetapkan ZiroCraft berdasarkan kemampuan provider dan kontrak pembayaran. Jangan menerapkan aturan 15 menit pada `BALANCE` tanpa dasar eksplisit.
3. Slot Private Trip tidak ditahan sebelum Offer diterima pada baseline.
4. Pelepasan CapacityAllocation, locking, idempotency, dan rekonsiliasi setelah pembatalan merupakan tanggung jawab engineering.
5. Kapasitas Private Trip menggunakan unit `GROUP` satu unit per rombongan; jumlah peserta aktual tetap dicatat terpisah.
6. Retensi idempotency, Outbox, audit, backup, dan proses erasure/anonymization merupakan desain teknis. Kewajiban khusus yang diberikan NUN dicatat saat onboarding/legal review.
7. Integrasi Midtrans yang telah dipilih untuk QRIS, Virtual Account, e-Wallet, konfigurasi webhook, dan rekonsiliasi merupakan pekerjaan engineering ZiroCraft. Akun merchant belum dimiliki NUN; onboarding memakai dokumen Owner dan rekening settlement atas nama Owner.
8. API-ACCESS-001: kontrak akses Booker pasca-checkout melalui `PublicBookingAccessGrant` terpisah dari `PublicCheckoutContext` telah dirancang; migration dan runtime cookie belum tersedia pada main. Ini blocker engineering.
9. API-ACCESS-002: kontrak public read Request/Offer dan verifikasi penerima melalui `PublicPrivateTripRequestAccessGrant` hash-only, request-scoped, tanpa akun pelanggan, OTP, magic link, atau participant-intake link telah dirancang; migration dan runtime belum tersedia.
10. PAY-EXCEPTION-001: model `PaymentException`, `PaymentExceptionApplication`, `PaymentExceptionResolution`, `PaymentExceptionReturnPayoutAttempt`, rekonsiliasi receipt, serta proof pengembalian dana telah dirancang; persistence migration dan target upload intent `payment_exception_return_payout_attempt_id` yang terikat pada payout attempt, runtime, locking, dan pengujian masih menjadi blocker engineering.
11. Refund/forfeiture berlaku per peserta sedangkan PaymentObligation dan settlement provider tetap agregat per Booking. Ledger atribusi internal immutable dari price snapshot dan transaksi agregat telah dirancang, termasuk largest-remainder, ceiling refund, adjustment append-only, dan rekonsiliasi jumlah; migration, runtime, locking, serta pengujian masih harus dibuat. Ledger tidak menyatakan atau menebak siapa pengirim dana.
12. NUN V1 tidak mengunggah foto KTP. Migration additive harus menghapus TemporaryRestrictedUpload dan guard KTP_FRONT lama sebelum runtime checkout.
13. **Keputusan desain yang telah ditetapkan:** PaymentObligation dan transaksi provider tetap agregat per Booking; sistem tidak menyimpan pembayaran atau identitas pengirim pada tingkat peserta. Setiap PaymentTransaction agregat yang terverifikasi dialokasikan secara internal dan immutable ke peserta berdasarkan snapshot komponen harga, tahap pembayaran, satuan minor mata uang, largest-remainder, dan tie-breaker stabil. Status `paid-share`, `remainingAmount`, `refundableCeiling`, dan `forfeitedAmount` dihitung dari ledger tersebut. Pada H-3, setiap peserta ACTIVE yang masih memiliki `remainingAmount > 0` menjadi FORFEITED; sisa unpaid mereka dikeluarkan dari collectibleBalance dan tidak boleh ditagih setelah forfeiture. Peserta dengan kewajiban teralokasi yang telah terpenuhi tetap dapat melanjutkan. Gross `PaymentObligation.amount_due` dan PaymentTransaction historis tidak ditulis ulang. Receipt parsial yang belum memenuhi nominal tahap tetap menjadi PaymentException dan tidak dihitung sebagai pembayaran peserta sampai rekonsiliasi tahap berhasil. Sistem tidak boleh menebak siapa pengirim dana atau memberi pengecualian peserta berdasarkan identitas pengirim yang tidak tercatat.

### 15.3 Aturan pengelolaan keputusan
Setiap perubahan keputusan bisnis diperbarui pada Register Keputusan Bisnis, lalu dampaknya ditelusuri ke domain, database, API, transaksi, integrasi, keamanan, dan pengujian. Keputusan CONFIRMED tidak boleh kembali ditampilkan sebagai pending pada dokumen turunan.

## 16. Kriteria selesai sebelum migration

- [ ] Seluruh use case di dokumen ini dipetakan ke tabel/kolom aktual.
- [ ] Urutan lock tidak berlawanan antar-use case.
- [ ] Setiap counter/ledger punya operasi atomik dan rekonsiliasi.
- [ ] Constraint unique/check/FK komposit terdefinisi dan dapat diuji.
- [ ] Payment stage FULL vs DP/BALANCE tidak dapat tercampur.
- [ ] Refund ceiling aman terhadap persetujuan bersamaan.
- [ ] Reschedule mempertahankan alokasi asal jika tujuan gagal.
- [ ] Outbox memiliki lease, retry, dead-letter, dan delivery attempt history.
- [ ] Kebijakan bisnis yang memengaruhi uang/expiry sudah disetujui klien.
- [ ] Pengujian integrasi menggunakan PostgreSQL nyata direncanakan.


## Keputusan pembayaran dan pengisian data peserta yang telah dikonfirmasi (9 Desember 2026)

- Payment plan: FULL 100% atau DEPOSIT_AND_BALANCE dengan DP tepat 50% dan satu kali pelunasan seluruh sisa; semua Open Trip dan Private Trip mendukung DP. Tidak ada installment ketiga.
- Deadline pelunasan: paling lambat H-3 sebelum keberangkatan; peserta yang tidak melunasi, slotnya, dan seluruh dana yang sudah dibayar hangus tanpa refund.
- Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak berhasil diterbitkan; expiry melepas kapasitas dan mencabut instruksi tepat satu kali. Dana terlambat direkonsiliasi secara manual/audited dan tidak otomatis mengaktifkan Booking atau mengambil kapasitas kembali. Aturan ini tidak berlaku untuk instruksi `BALANCE`.
- Payment methods target: QRIS, Virtual Account, e-Wallet. Provider selection/integration is an engineering dependency.
- Admin manual reconciliation diperbolehkan setelah memeriksa rekening/provider dashboard; bukti submission bukan payment fact. Under/overpayment tidak otomatis dianggap lunas.
- Data Pemesan terpisah dari `participants[]`. Seluruh form peserta diselesaikan langsung pada checkout website dalam satu sesi, satu object per orang; satu Booker-level attestation mencakup seluruh pengajuan. Tidak ada konfirmasi individual peserta, customer-facing participant intake link/token/OTP atau endpoint intake terpisah. Internal `CheckoutParticipantSlot` tetap merupakan identifier teknis untuk menjaga konsistensi slot peserta. NIK disimpan sebagai PII teks terenkripsi; tidak ada file KTP atau Restricted Evidence KTP.
- Pemicu konfirmasi Booking telah diputuskan Owner: pembayaran DP agregat tingkat Booking yang terverifikasi (tepat 50%) atau FULL 100% yang terverifikasi otomatis mengubah Booking menjadi CONFIRMED. Setiap transaksi agregat terverifikasi dialokasikan secara internal melalui ledger immutable ke peserta berdasarkan snapshot harga dan tahap pembayaran; ledger bukan transaksi provider individual dan tidak mencatat siapa pengirim dana.



## 17. Finance reconciliation — source facts, statement matching, and idempotency

Finance reconciliation is a matching/control record, not a second financial ledger and not a source of cash recognition.

### 17.1 Canonical financial facts

- Recognized incoming cash is sourced only from a committed, accepted `PaymentTransaction`. A `PaymentSubmission`, provider callback/event, `PaymentException`, or `PaymentExceptionApplication` is not an additional recognized inflow. When exception receipts are applied, the resulting `PaymentTransaction` is counted once; linked exception receipts are provenance/disposition records and must not be summed again.
- Recognized outgoing refund cash is sourced only from a committed successful `RefundPayout` (one per Refund under the V1 contract). `RefundPayoutAttempt` in PENDING/FAILED state is not an outgoing cash fact. A SUCCEEDED attempt is represented by its linked `RefundPayout`, not by counting both rows.
- A `ReconciliationRecord` is an immutable statement-to-source match/snapshot. It does not create, recognize, reverse, or modify cash; it cannot change PaymentTransaction, RefundPayout, Refund, PaymentObligation, or Booking state. It must never be added to recognized inflow/outflow totals.
- Finance read models must expose distinct measures: Booking value, recognized incoming PaymentTransaction amount, successful RefundPayout amount, successful PaymentException RETURN_FUNDS amount, unresolved PaymentException receipt, and reconciliation status/difference. Exception-return outflow is sourced only from finalized RETURN_FUNDS resolutions after successful transfer; pending/failed `PaymentExceptionReturnPayoutAttempt` rows are excluded. Never derive cash from Booking value, submissions, payout attempts, exception receipts already applied, or reconciliation rows.

### 17.2 Deterministic source and statement-line identity

Each reconciliation row must identify exactly one canonical source:
- `source_type=PAYMENT_TRANSACTION` with exactly one `payment_transaction_id`; or
- `source_type=REFUND_PAYOUT` with exactly one `refund_payout_id`; or
- `source_type=PAYMENT_EXCEPTION_RETURN` with exactly one `payment_exception_resolution_id` referencing a finalized RETURN_FUNDS resolution.

The database target uses typed nullable FKs plus a CHECK enforcing exactly one matching source type/FK pair. The immutable source identity is the typed pair (source_type, source UUID); no caller-supplied free-form source ID is authoritative. The source currency is inherited and must match the statement line currency. The target typed FK/CHECK set is exactly one of payment_transaction_id, refund_payout_id, or payment_exception_resolution_id.

Each imported/entered bank or provider statement line has a stable tuple `(statement_provider, settlement_account_reference, statement_line_reference)`. It is unique within the installation and cannot be attached to a second ReconciliationRecord. Admin-created reconciliation requires a non-empty `reference_note` carrying the reason/evidence reference; only a documented system-import path may omit it when equivalent provenance and idempotency are recorded. Replay of the same tuple and same canonical payload returns the first record; same tuple with different payload is a conflict. One statement line may match at most one canonical source; one source may have multiple partial statement matches only when cumulative reconciled amount remains within its amount and each statement line is distinct.

### 17.3 Atomic reconciliation behavior

- Lock the canonical source row before checking status, amount, and currency; for PaymentTransaction lock the transaction, for RefundPayout lock the successful payout row, and for PAYMENT_EXCEPTION_RETURN lock the finalized RETURN_FUNDS resolution row. Claim the statement-line unique key in the same transaction.
- Only committed PaymentTransaction, successful RefundPayout, and finalized PaymentExceptionResolution RETURN_FUNDS rows are eligible. Failed/pending RefundPayoutAttempt or PaymentExceptionReturnPayoutAttempt, unresolved PaymentException, PaymentSubmission, or arbitrary provider event cannot be selected as a source.
- `reconciled_amount > 0`; cumulative matches for a source cannot exceed its canonical amount; exception-return source ceiling uses finalized resolution resolved_amount. Partial matches remain partial and do not change source state. An unmatched/duplicate/mismatch statement line creates a discrepancy/audit finding only; it does not create a financial fact.
- A correction never edits/deletes a prior reconciliation match. Record an explicit reversal/unmatch or superseding reconciliation event with actor, reason, evidence/reference, idempotency key, and AuditEvent. Re-match requires a new statement-line identity or a formally reversed prior match.
- Admin resolution of a discrepancy is a separate authorized use case with source/statement locks, reason, step-up where policy requires, idempotency, and audit. It may create the appropriate source-domain fact only through the owning Payment/Refund/PaymentException use case; reconciliation itself cannot do so.
- PaymentException RETURN_FUNDS is a distinct outgoing cash-out fact represented only by a finalized PaymentExceptionResolution after a successful PaymentExceptionReturnPayoutAttempt. It is reported separately from RefundPayout and must not be inferred from a reconciliation row.


## 18. Finance reporting, Expense lifecycle, and FinanceAdjustment boundaries

### 18.1 Finance overview and report metric contract

Finance overview is a set of separately labelled operational measures, not one additive "total revenue/cash" number. Every metric is calculated in the source currency and grouped by currency; do not sum unlike currencies or apply an implicit FX rate.

| Metric | Canonical source and date basis | Calculation / exclusions |
|---|---|---|
| Booking value | Booking; `Booking.created_at` | Sum the Booking price snapshot for the selected Booking statuses. It is booked commercial value, not recognized revenue or received cash. Always show status scope. |
| Recognized inflow | committed `PaymentTransaction`; `received_at` | Sum amount once per PaymentTransaction. Exclude PaymentSubmission, PaymentException receipts, provider events, and reconciliation rows. |
| Refund cash-out | successful `RefundPayout`; `paid_at` | Sum only one successful payout per Refund. |
| PaymentException return cash-out | finalized `PaymentExceptionResolution` with `resolution_code=RETURN_FUNDS`; `resolved_at` | Sum only after transfer success and required proof/reference are persisted. Exclude PENDING/FAILED return attempts. |
| Successful refund outflow | `RefundPayout`; `paid_at` | Sum amount once per successful immutable payout. Exclude Refund requests/approved amounts and PENDING/FAILED payout attempts. |
| Outstanding obligation | `PaymentObligation`; due-date basis for date filtering | Untuk collectible outstanding, jumlahkan `remainingAmount` hanya dari BookingParticipant berstatus ACTIVE; jangan memakai gross `amount_due - PaymentTransaction total` setelah peserta FORFEITED/CANCELLED. This is a receivable/operational balance, not cash; terminal/non-payable obligations are excluded according to the obligation state machine. |
| Recorded expenses | `Expense`; `occurred_at` | Sum only status RECORDED. VOIDED expenses are excluded; show void count/value separately if useful. |
| Finance adjustments | `FinanceAdjustment`; `created_at` | Sum signed adjustment rows as a separate reporting-only measure by currency. Never add them to recognized inflow, refund outflow, expense, Booking value, or outstanding obligation. |
| Payment exception queue | `PaymentException`; `received_at` and current status | Display exception count/amount by status as an operational queue measure. It is not a cash measure and must not be added to PaymentTransaction totals. Do not derive unresolved value by subtracting only application/RETURN_FUNDS without accounting for CLOSE_DUPLICATE/CLOSE_INVALID terminal resolutions. |
| Reconciliation status | `ReconciliationRecord`; `reconciled_at` | Show matched/partial/unmatched/discrepancy amounts separately as a control measure; never add reconciled amount to source cash. |

Date filters apply using each metric's stated date basis, not one shared timestamp. The response must disclose the date basis and currency. The same source record must appear at most once per metric; joins across one-to-many relations must aggregate each source independently before joining to avoid row multiplication. Reports must not sum totals across currencies.

### 18.2 Expense lifecycle

- Expense is an operational expense record, not a PaymentTransaction or cash-source event. A new Expense requires an active category, amount > 0, ISO currency, and occurred_at; its amount/currency/category/occurred_at/description and attachment identity are immutable after creation.
- The only V1 lifecycle transition is RECORDED → VOIDED. Void is a one-time controlled state transition, not deletion or edit of the original facts. It requires a non-empty reason, actor, timestamp, required step-up, and AuditEvent in one transaction. Store `voided_at`, `voided_by_user_id`, and `void_reason`; once populated they are immutable. No reactivation or second void.
- Expense totals include RECORDED only. VOIDED records remain queryable for audit and are excluded from net recorded expense totals; reports may expose their count/value separately. Voiding never creates cash inflow/outflow and never changes Payment/Booking/Refund.
- An attachment remains purpose-bound to the exact Expense, RESTRICTED, and accessible only through the separately authorized attachment-read flow. Voiding does not reassign or publicly expose the attachment.

### 18.3 FinanceAdjustment — reporting-only, signed, append-only

- FinanceAdjustment is a manual operational reporting annotation/correction only. It is not a payment, refund, expense, receivable, journal entry, or cash fact. It cannot create, mutate, or reverse Booking, PaymentTransaction, Refund, RefundPayout, Expense, PaymentException, or ReconciliationRecord.
- `amount` is signed and non-zero; positive/negative values are allowed to represent the direction of the reporting correction. Keep currency explicit. Each row requires a reason and actor and is immutable after creation. `reference_type/reference_id` is a validated, non-FK reference to the affected operational context; it does not grant write authority over that source.
- A reversal is a new FinanceAdjustment row linked by `reversal_of_adjustment_id`, with exactly the opposite amount, same currency, and same reference target as the original. Only one reversal per original is allowed. No UPDATE/DELETE or silent overwrite.
- FinanceAdjustment contributes only to the separately labelled Finance adjustments measure. It is never added into recognized cash, refund outflow, expenses, Booking value, or outstanding obligations. If a future requirement needs an actual cash correction, it must use a canonical Payment/Refund/PaymentException source-domain use case, not FinanceAdjustment.

### 18.4 Reporting and export controls

- Report keys and filter fields are allowlisted; callers cannot choose arbitrary model/table/column names or supply raw query fragments.
- Report/export uses the same source scopes and metric definitions as overview. Each export is tracked by a persisted FinanceReportExportJob containing actor, report key, normalized filters, currency/date-basis snapshot, format, row count, status, private storage key/checksum, idempotency reference, created/completed/expiry timestamps, and AuditEvent. Output is generated in private encrypted storage; never store a public URL. Download issues a short-lived URL only after separate finance.report.download authorization, requester/resource scope, SUCCEEDED status, and expiry checks. Exported data is minimized and no NIK/full participant identity or evidence binary is included by default.
- Replaying an export request with the same idempotency scope returns the original job; changed filters under the same key conflict. Download is separately authorized and audited. Step-up/approval applies according to sensitivity policy.
 Tidak ada upload intent identitas atau upload KTP yang mengunci checkout context. Penguncian MediaAssetUploadIntent, MediaAsset, dan resource tujuan mengikuti kontrak Media terpisah serta tidak boleh membalik urutan lock Departure/Booking; cleanup media tidak boleh mengambil lock parent setelah mengunci objek upload.

- Pembatalan dan reschedule membaca departure_id Booking tanpa lock terlebih dahulu, mengunci Departure terkait, lalu Booking, CapacityAllocation, BookingParticipant yang terlibat, dan BookingCancellationRequest sesuai scope/urutan kanonis sebelum memvalidasi ulang departure_id. Jika departure berubah sebelum lock diperoleh, ulangi transaksi secara aman.
- Reschedule membaca Departure asal tanpa lock, lalu mengunci Departure asal dan tujuan dalam urutan UUID menaik, kemudian Booking dan CapacityAllocation; setelah lock diperoleh, validasi ulang `bookings.departure_id` dan allocation ACTIVE agar tidak memakai sumber stale.
- Verifikasi pembayaran yang dapat mengubah Booking menjadi CONFIRMED membaca Departure tanpa lock, lalu mengunci Departure → Booking → PaymentObligation → PaymentSubmission → PaymentTransaction → PaymentTransactionParticipantAllocation rows dalam urutan peserta yang stabil. Setelah konfirmasi, peserta menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation; tidak ada attendance write.
- Konfirmasi Booking, penulisan roster kru Departure, pembaruan jadwal Departure, dan finalisasi history mengunci Departure sebelum row turunan yang berada dalam scope-nya. Konfirmasi Booking tidak mengunci Booking sebelum Departure.
- Departure crew roster writes lock Departure → CrewProfile rows in stable UUID order → roster entry rows. No CrewRole, overlap, buffer, or planned/actual handoff locks exist for SG-004 V1.
- Awal TripExecution mengunci Departure dan membuat TripExecution; proses ini tidak mengunci atau memvalidasi Preparation PRE_TRIP dan tidak menyalin row roster kru.
- History correction setelah finalization mengunci Departure → current history revision → participant snapshots; revision lama tidak diubah.
- Jangan menahan lock sambil menunggu tindakan manusia, provider, atau layanan eksternal.
- Deadlock PostgreSQL tetap mungkin terjadi karena operasi lain; tangani SQLSTATE deadlock dengan retry terbatas pada keseluruhan use case yang idempoten.

### 2.4 Batas waktu dan retry

Transaksi harus singkat. Query yang melakukan scan besar, upload file, pengiriman notifikasi, atau kalkulasi eksternal dikerjakan di luar transaksi. Gunakan batas retry kecil dengan jitter untuk deadlock/serialization failure; jangan retry semua error database. Unique violation yang menunjukkan request duplikat harus dibaca sebagai hasil idempotensi atau konflik domain.

## 3. Idempotensi dan request berulang

### 3.1 Kontrak key

Operasi mutatif dari klien publik atau provider wajib menerima/membentuk idempotency key dengan scope yang jelas. Record mengikat:
- scope operasi dan identitas pemanggil;
- idempotency key;
- hash payload kanonis (untuk payload publik yang memuat PII gunakan keyed HMAC, bukan hash tanpa kunci yang memungkinkan tebakan offline);
- status/hasil operasi;
- referensi hasil yang dapat dibaca ulang;
- waktu pembuatan dan kebijakan retensi.

Record disimpan pada tabel `idempotency_records`; scope mencakup jenis operasi dan identitas pemanggil, sedangkan response_reference adalah referensi hasil non-FK yang tidak boleh digunakan untuk melewati otorisasi. Key yang sama dan hash payload sama mengembalikan hasil operasi pertama, bukan membuat transaksi baru. Key yang sama dengan hash berbeda ditolak sebagai konflik. Key tidak boleh digunakan lintas akun/scope untuk mengakses hasil milik pihak lain.

Pembuatan record key dan hasil bisnis harus berada pada transaksi yang sama. Jika proses perlu status IN_PROGRESS lintas transaksi, desain lease/timeout harus ditambahkan secara eksplisit; baseline V1 menghindari proses transaksi panjang.

### 3.2 Operasi yang wajib idempoten

- Pembuatan Booking.
- Penerimaan PrivateTripOffer.
- Pengiriman PaymentSubmission.
- Verifikasi PaymentSubmission.
- Webhook provider pembayaran.
- Pembatalan Booking.
- Pelepasan CapacityAllocation.
- Reschedule Booking.
- Expiry worker.
- Pemrosesan Outbox dan notifikasi.

Unique constraint tetap diperlukan sebagai pertahanan database, karena idempotency key tidak menggantikan unique business key.

## 4. Booking Open Trip

### 4.1 Validasi sebelum transaksi

Aplikasi memvalidasi format request dan menghitung kalkulasi awal dari sumber tepercaya:
- Produk berstatus dapat dipesan dan bertipe OPEN_TRIP.
- Departure milik produk yang sama, aktif, berada dalam booking window, dan belum ditutup.
- Paket harga berlaku untuk produk dan periode pemesanan.
- Add-on tersedia untuk produk dan kuantitas berada dalam batas.
- Titik kumpul tersedia untuk Departure; penyesuaian harga mengikuti aturan paket.
- Jumlah peserta valid dan memenuhi batas paket.
- Kontak pemesan dan data peserta memenuhi field wajib yang telah ditetapkan.
- Kebijakan refund resmi yang berlaku harus tersedia, ditampilkan, disetujui pelanggan, dan disimpan sebagai immutable snapshot sebelum checkout berbayar production diaktifkan. NUN menyediakan/menyetujui isi kebijakan bisnis; ZiroCraft membangun publication gate dan snapshot. Jika kebijakan belum tersedia, checkout berbayar production diblokir. Sistem tidak boleh mengarang aturan.

Hasil kalkulasi awal bukan reservasi dan tidak menjamin slot tersedia. Harga dan kelayakan diperiksa kembali saat transaksi.

### 4.2 Validasi data peserta sebelum transaksi Booking

Tidak ada upload KTP pada V1. NIK dikirim sebagai teks, divalidasi, dan dienkripsi saat BookingParticipant disimpan.

1. Website membuat PublicCheckoutContext dengan expiry terbatas dan CheckoutParticipantSlot yang dibuat server.
2. Browser tidak meminta upload KTP. Booker mengirim data peserta sebagai teks, termasuk NIK.
3. Browser mengirim data peserta termasuk NIK sebagai string; backend memvalidasi format dan menerapkan enkripsi sebelum penyimpanan.
4. Checkout hanya dapat difinalisasi setelah seluruh field wajib peserta valid, termasuk NIK 16 digit.
5. Checkout context dan slot peserta adalah identifier teknis sementara; keduanya bukan akun pelanggan, login, OTP, invitation link, atau payment link.
6. NIK dan PII peserta dienkripsi dan dibatasi aksesnya. Tidak ada file identitas atau MediaAsset KTP.

> Detail checkout, data peserta, akses Booker, transaksi, dan kriteria penerimaan: [Desain SG-001 V1](../implementation/sg-001-booking-public-checkout-design.md). Checkout context dan slot peserta adalah state intake sementara; tidak ada upload foto KTP.

#### 4.2.1 Urutan transaksi Booking

1. Mulai transaksi dan klaim IdempotencyRecord.
2. Untuk Open Trip, kunci Departure. Untuk Private Trip, gunakan urutan khusus PrivateTripRequest → PrivateTripOffer → Departure.
3. Kunci PublicCheckoutContext dan validasi cookie credential, target, status/expiry/count, serta membership seluruh slot peserta. Tidak ada row upload KTP atau pemanggilan storage/scanner.
4. Revalidasi status Departure/Offer, booking window, package, Meeting Point, participant count, refund-policy snapshot requirement, dan kapasitas.
5. Hitung ulang harga dari data server yang konsisten.
6. Buat Booker sesuai aturan no-PII-dedup; buat Booking berstatus awal `PENDING_PAYMENT`.
7. Buat satu BookingParticipant per peserta dengan `checkout_participant_slot_id` yang sesuai. Validasi NIK 16 digit sebagai string dan enkripsi sebelum persistence. Tidak ada RestrictedEvidenceRecord KTP atau TemporaryRestrictedUpload yang di-claim.
8. Buat add-on, snapshot harga/syarat/refund policy, dan satu PaymentObligation dengan payment plan yang dipilih.
9. Buat CapacityAllocation ACTIVE dan perbarui counter kapasitas dalam transaksi yang sama.
10. Buat `PublicBookingAccessGrant` dan simpan hash token capability dalam transaksi yang sama; token mentah hanya diterbitkan melalui `Set-Cookie` setelah commit.
11. Buat BookingStatusHistory (bukan DepartureHistory), AuditEvent, OutboxMessage, dan selesaikan PublicCheckoutContext menjadi COMPLETED.
12. Simpan hasil idempotensi dan commit.

Booking tetap `PENDING_PAYMENT` sampai pembayaran awal terverifikasi. Saat Booking berubah menjadi `CONFIRMED`, peserta menjadi eligible untuk manifest melalui Booking dan CapacityAllocation. Tidak ada attendance row, attendance port, atau transaksi Operations tambahan.

Penerimaan Private Trip Offer menggunakan kontrak peserta yang sama: checkout context terikat pada Offer yang tepat, jumlah peserta yang dikirim sama dengan `participant_count` Offer yang immutable, setiap slot peserta digunakan tepat satu kali, dan Offer hanya dapat diterima/dikonversi satu kali. Tidak ada KTP upload intent atau verifikasi file identitas. Checkout context tidak menggantikan verifikasi penerima Offer; kontrak akses penerima yang sudah diverifikasi tetap wajib. Konversi Booking juga membuat `PublicBookingAccessGrant` dan menerbitkan cookie akses setelah commit.

**Re-scope SG-001 — direct participant checkout:** seluruh data peserta dikumpulkan pada form per orang di halaman checkout website publik. Checkout mengirim `participants[]`; satu Booker dapat mengisi seluruhnya dan mengirim satu Booker-level attestation. Backend membuat satu BookingParticipant per orang dalam transaksi Booking dan menyimpan slot ID yang sesuai. Tidak ada akun pelanggan, participant-intake token, invitation link, delivery channel, OTP, expiry, atau reissue. Backend menggunakan anonymous checkout context + participant slots untuk menjaga konsistensi slot peserta; tidak ada temporary upload KTP atau RestrictedEvidenceRecord KTP. `BookingParticipant.full_name` NOT NULL memastikan Booking tidak dibuat dengan placeholder kosong. Migration additive diperlukan untuk menghapus persistence dan deferred guard upload KTP lama sebelum runtime checkout diaktifkan. Kontrak payload/alur berada pada [API Booking & Payment](../api/api-contracts-booking-payment-v1.md) dan [Restricted Evidence dan Checkout Upload Contract](../implementation/restricted-evidence-and-checkout-upload-contract.md).

Jika langkah apa pun gagal, rollback juga mengembalikan counter kapasitas. Checkout Booking tidak mengunggah dokumen identitas dan tidak melakukan klaim Restricted Evidence. Unggahan media lain—seperti konten CMS/Katalog, bukti pembayaran, bukti payout refund, dan lampiran Finance—mengikuti lifecycle Media terpisah; verifikasi object/scanner dan claim asset tidak menjadi bagian dari transaksi finalisasi checkout identitas. Implementasi boleh mengalokasikan counter sebelum insert Booking atau setelah insert Booking, selama semua perubahan checkout berada dalam satu transaksi dan urutan lock konsisten.

### 4.3 Rumus kapasitas Open Trip

Untuk Departure dengan `capacity_unit = PARTICIPANT`:

- `requested_units = jumlah peserta aktif yang akan dipesan`.
- Conditional update hanya berhasil jika Departure masih menerima booking dan `capacity_allocated + requested_units <= capacity_total`.
- Jika tidak ada baris yang berubah, kembalikan hasil kuota tidak tersedia.
- Pada saat Booking dibuat, `participant_count` sama dengan jumlah BookingParticipant yang dibuat dari checkout slots; `capacity_units` dan counter konsisten dengan unit kapasitas yang dialokasikan. Setelah cancellation/forfeiture, jumlah ACTIVE boleh lebih kecil tanpa mengubah snapshot `Booking.participant_count`.

Booker dapat mengisi seluruh formulir peserta dalam satu sesi checkout. Setiap peserta tetap disimpan sebagai record tersendiri; data satu peserta tidak boleh disalin otomatis untuk memenuhi data peserta lain. Harga per peserta, add-on, diskon, biaya, dan pajak dibekukan pada snapshot. Perubahan harga katalog setelah commit tidak mengubah tagihan Booking.

## 5. Private Trip: request, quotation, acceptance

### 5.1 Request bukan Booking

PrivateTripRequest menyimpan kebutuhan pelanggan. Pembuatan request:
- tidak membuat Booking;
- tidak membuat PaymentObligation;
- tidak mengunci atau mengalokasikan kapasitas;
- tidak menjanjikan harga atau jadwal sebelum penawaran resmi diterbitkan.

Paket Private Trip standar yang tersedia untuk pembelian publik mengikuti jalur Booking standar. Kebutuhan di luar penawaran publik mengikuti quotation khusus.

### 5.2 Penerbitan penawaran

Admin membuat revisi penawaran baru yang memuat ruang lingkup, rincian biaya, mata uang, jadwal/rentang tanggal (`proposed_start_at`/`proposed_end_at`), jumlah peserta yang disepakati (`private_trip_offers.participant_count`), kapasitas yang diperlukan, masa berlaku, syarat, dan kebijakan perubahan/pembatalan yang berlaku. Nilai participant_count pada Offer membekukan hasil negosiasi dan tidak bergantung pada requested count awal di Request. Bila Meeting Point dipilih, Offer menyimpan referensi master dan snapshot nama/alamat/instruksi. Itinerary khusus disimpan sebagai ordered `itinerary_snapshot` pada Offer, bukan dipaksakan menjadi itinerary katalog publik. Setiap `private_trip_offer_line` memiliki `line_category`: `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`. Kategori `TRANSPORT` dapat digunakan untuk format perjalanan apa pun bila sesuai itinerary; `LODGING` hanya digunakan pada Private Trip Camping bila diperlukan. Validasi konteks dilakukan pada use case karena CHECK row-local tidak dapat membaca relasi produk/kategori. Kategori tersebut tidak mewakili rental transportasi, armada, atau inventaris penginapan mandiri.

- Setiap revisi memiliki `revision_number` unik dalam satu PrivateTripRequest. Maksimal satu revisi per request boleh berstatus ACCEPTED; unique partial index menjadi perlindungan database. Revisi penawaran yang telah dikirim/diterima tidak boleh diedit diam-diam. Perubahan material membuat revisi baru.
- Revisi lama yang tidak lagi dapat diterima ditandai SUPERSEDED atau EXPIRED sesuai alasan.
- Total penawaran harus sama dengan penjumlahan baris setelah diskon/biaya yang dinyatakan.
- Penawaran yang dikirim adalah snapshot komersial yang dapat diterima pelanggan: line items, harga/currency, terms, jadwal yang ditawarkan, Meeting Point snapshot, dan itinerary snapshot dibekukan bersama revisi. Perubahan material membuat revisi baru.
- Penawaran yang diterima tidak boleh diubah; perubahan berikutnya membutuhkan kesepakatan/revisi baru sesuai kebijakan.

### 5.3 Penerimaan dan konversi menjadi Booking

Dalam satu transaksi:
1. Klaim idempotency key penerimaan.
2. Kunci PrivateTripRequest, lalu PrivateTripOffer.
3. Validasi bahwa Offer milik Request yang benar, Request belum CONVERTED/CANCELLED/CLOSED, Offer berstatus SENT, `valid_until > database transaction time`, belum diterima, pelanggan berhak menerimanya, serta jadwal, agreed participant_count, Meeting Point, dan itinerary yang disepakati sudah terisi pada snapshot. Pemeriksaan waktu database tetap otoritatif meskipun worker belum sempat menandai Offer EXPIRED.
4. Kunci Departure yang ditetapkan untuk penawaran, jika sudah dibuat; validasi produk, tanggal, status, capacity_unit GROUP, dan kapasitas.
5. Buat atau tetapkan Departure Private Trip dari jadwal yang disetujui pada Offer; salin Meeting Point reference/snapshot dan itinerary snapshot ke Departure/Booking sesuai model, tanpa mengubah snapshot Offer. Itinerary khusus tetap berasal dari Offer snapshot, tidak perlu membuat itinerary_variants publik.
6. Buat Booking dengan referensi Offer sebagai satu-satunya sumber harga khusus; product, currency, grand_total, participant_count, dan Meeting Point Booking harus sama persis dengan Offer.
7. Buat peserta, snapshot harga dari offer, snapshot syarat, satu PaymentObligation, dan CapacityAllocation.
8. Ubah status Offer menjadi ACCEPTED dan Request menjadi CONVERTED; isi accepted_at. Status ACCEPTED berarti pelanggan telah menyetujui Offer dan konversi Booking berhasil dalam transaksi yang sama; tidak ada status CONVERTED terpisah pada Offer.
9. Buat history, audit, outbox, dan hasil idempotensi.
10. Commit.

Unique partial index pada `private_trip_offers.private_trip_request_id WHERE status='ACCEPTED'` memastikan satu Request hanya memiliki satu Offer diterima; unique partial index pada `bookings.private_trip_offer_id` memastikan satu Offer tidak menghasilkan lebih dari satu Booking. Lock Request→Offer menserialisasi revisi yang berbeda; kedua partial unique index tetap menjadi perlindungan database terakhir. Request duplikat dengan key sama menerima hasil pertama.

### 5.4 Unit kapasitas Private Trip

Untuk Departure dengan `capacity_unit = GROUP`, satu Booking/rombongan memakai satu unit GROUP. Offer participant_count harus sama dengan Booking participant_count dan digunakan untuk manifest, sedangkan capacity_units tetap satu. `capacity_total=1` berarti jadwal khusus satu rombongan; nilai lebih besar memungkinkan beberapa rombongan berbagi Departure bila NUN memilihnya. Jumlah orang tetap disimpan pada `participant_count` dan digunakan untuk manifest, keselamatan, serta batas paket; jangan menyimpulkan unit GROUP dari participant_count.

## 6. Capacity allocation, release, dan rekonsiliasi

### 6.1 Alokasi

Alokasi selalu mencatat Departure, Booking, allocation_sequence, capacity_units, participant_count snapshot saat alokasi dibuat, status, dan waktu. FK Booking dan Departure bersifat independen agar row RELEASED tetap dapat menunjuk Departure asal setelah Booking berpindah. `participant_count` tidak otomatis turun ketika peserta CANCELLED/FORFEITED; `capacity_units` adalah jumlah unit kapasitas yang masih ditahan dan hanya dapat diubah melalui aksi Admin terotorisasi serta audit. Hanya satu alokasi ACTIVE per Booking pada satu waktu; pada commit, Departure allocation ACTIVE wajib sama dengan `bookings.departure_id`.

Counter `departures.capacity_allocated` dan ledger `capacity_allocations` wajib diperbarui dalam transaksi yang sama. Conditional UPDATE/row lock adalah perlindungan otoritatif; tampilan ketersediaan publik hanya indikatif.

### 6.2 Pelepasan idempoten

Pelepasan dilakukan dengan transisi bersyarat ACTIVE → RELEASED:
- Kunci Departure lalu Booking mengikuti urutan lock.
- Ubah allocation hanya jika status masih ACTIVE.
- Kurangi counter hanya jika transisi ACTIVE → RELEASED benar-benar terjadi.
- Jika sudah RELEASED, kembalikan hasil idempoten tanpa mengurangi counter lagi.
- Counter tidak boleh menjadi negatif.
- Simpan alasan, aktor, waktu, history, audit, dan outbox sesuai use case.

### 6.3 Perubahan jumlah peserta

Penambahan/pengurangan peserta harus:
- memvalidasi batas paket dan waktu perubahan;
- menghitung selisih unit sesuai capacity_unit;
- mengunci Departure lalu Booking;
- memperbarui peserta, participant_count, allocation, dan counter secara atomik;
- membuat snapshot penyesuaian harga atau adjustment yang dapat diaudit;
- menolak perubahan jika kapasitas tidak cukup.

### 6.4 Rekonsiliasi

Job rekonsiliasi membandingkan counter Departure dengan SUM(capacity_units) dari allocation ACTIVE. Job juga memeriksa:
- satu alokasi ACTIVE per Booking;
- jumlah seluruh BookingParticipant vs `Booking.participant_count` snapshot; jumlah ACTIVE yang lebih kecil karena CANCELLED/FORFEITED bukan mismatch dan tidak memicu pelepasan kapasitas otomatis;
- kesesuaian Departure Booking dan Allocation;
- kapasitas tidak melebihi total.

Mismatch termasuk allocation ACTIVE yang Departure-nya berbeda dari `bookings.departure_id`, allocation RELEASED yang tidak lagi menunjuk Booking/Departure valid, atau counter berbeda dari SUM allocation ACTIVE. Temuan menghasilkan audit/alert. Koreksi dilakukan melalui use case administratif terkontrol, bukan update manual tanpa jejak.

## 7. Pembayaran FULL atau DP + BALANCE

### 7.1 Kewajiban dan pilihan pembayaran

Satu Booking memiliki satu PaymentObligation untuk total tagihan dan transaksi provider tetap agregat pada tingkat Booking. Sistem juga membuat alokasi internal setiap transaksi terverifikasi kepada BookingParticipant berdasarkan snapshot harga dan tahap pembayaran. Alokasi internal tidak membuat transaksi provider per peserta dan tidak menyatakan siapa yang mengirim dana. Pilihan V1:
- `FULL`: satu transaksi pembayaran untuk seluruh amount_due; atau
- `DEPOSIT_AND_BALANCE`: satu transaksi DP agregat tepat 50%, lalu satu transaksi pelunasan sebesar collectibleBalance peserta ACTIVE.

Cicilan bertahap di luar dua tahap tersebut tidak didukung. Untuk `DEPOSIT_AND_BALANCE`, nominal DP awal harus tepat `ROUND(amount_due * 0.50, 2)`. Pada kondisi tanpa pembatalan/forfeiture peserta, BALANCE sama dengan `amount_due - deposit_amount`. Setelah lifecycle peserta berubah, jumlah BALANCE yang dapat ditagih dihitung dari jumlah `remainingAmount` peserta yang masih `ACTIVE`, bukan semata-mata gross `amount_due - deposit_amount`. Peserta `CANCELLED` maupun `FORFEITED` tidak lagi menjadi collectible balance. Unpaid remainingAmount peserta CANCELLED dihapus dari tagihan dan tidak dialihkan ke peserta lain; paid-share peserta CANCELLED mengikuti refund policy snapshot. Instruksi BALANCE harus dihitung ulang setelah lifecycle berubah. Backend menetapkan nominal tersebut secara server-side; client tidak mengirim persentase atau nominal DP. FULL tetap membayar 100% dalam satu tahap. Pelunasan sisa wajib paling lambat H-3. Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak instruksi berhasil diterbitkan; expiry dan rekonsiliasi dana terlambat sudah diputuskan pada Booking/Payment API §4.1–4.2. Aturan 15 menit tersebut tidak berlaku untuk instruksi `BALANCE`; masa berlaku instruksi BALANCE tetap merupakan parameter engineering; konsekuensi H-3 sudah ditetapkan dan tidak bergantung pada komunikasi peserta.

Untuk rencana DP, API hanya menerima `paymentPlan=FULL` atau `paymentPlan=DEPOSIT_AND_BALANCE`; client tidak mengirim `depositPercentage`/`deposit_amount`. Backend menghitung DP tepat 50%. CHECK database legacy `deposit_amount >= ROUND(amount_due * 0.50, 2)` dan `< amount_due` masih terlalu longgar; migration additive harus menambahkan invariant `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE. BALANCE adalah collectibleBalance peserta ACTIVE; tanpa perubahan lifecycle peserta nilainya sama dengan `amount_due - deposit_amount`. Semua nilai menggunakan mata uang yang sama. Alokasi peserta menggunakan satuan minor mata uang. Komponen yang secara eksplisit melekat pada peserta dialokasikan langsung; komponen bersama pada tingkat Booking (misalnya add-on rombongan) dibagi proporsional terhadap subtotal peserta sebelum pembulatan. Untuk setiap transaksi agregat yang diakui, sistem menghitung porsi setiap peserta dari komponen harga peserta dan tahap pembayaran terkait; sisa pembulatan dibagikan dengan metode largest-remainder dan tie-breaker berdasarkan urutan stabil `BookingParticipant.id`. Jumlah alokasi wajib sama persis dengan nominal transaksi agregat. Setiap alokasi menyimpan referensi transaksi sumber, peserta, tahap, nominal, mata uang, algoritme/versi, dan waktu pencatatan. Koreksi alokasi hanya melalui batch adjustment append-only yang memindahkan nominal antar peserta pada transaksi yang sama; jumlah seluruh delta per batch wajib nol, minimal dua peserta berbeda, dan saldo net setiap peserta tidak boleh negatif. Setelah seluruh adjustment yang telah commit diperhitungkan, net allocation peserta pada transaksi sumber juga tidak boleh turun di bawah jumlah source_amount yang telah dikomitmenkan oleh Refund berstatus REQUESTED, APPROVED, PROCESSING, atau PAID. Adjustment yang akan mengurangi backing amount di bawah komitmen refund ditolak. Batch memerlukan source reference, alasan, permission, fresh step-up, idempotency, dan audit; ledger sumber tidak diubah. Underpayment/overpayment yang belum diakui tidak masuk ledger; dana tersebut dicatat sebagai exception/unapplied receipt sampai Admin menyelesaikan rekonsiliasi terotorisasi.

### 7.2 Pengiriman bukti

Pengiriman bukti membuat PaymentSubmission dan metadata media privat. Ini tidak menambah pembayaran yang diakui dan tidak mengubah Booking menjadi CONFIRMED. File diunggah ke storage privat sebelum transaksi atau menggunakan alur staging; transaksi hanya menyimpan metadata yang sudah tersedia. Jika commit gagal, file staging dibersihkan oleh proses kompensasi.

### 7.3 Verifikasi manual

Dalam satu transaksi:
1. Jika operasi memakai IdempotencyRecord, claim record terlebih dahulu; kemudian baca `departure_id` dari Booking tanpa lock dan kunci Departure.
2. Kunci Booking dan revalidasi bahwa `Booking.departure_id` masih sama dengan Departure yang telah dikunci; jika berubah, rollback dan ulangi transaksi dengan Departure terbaru. Setelah itu kunci PaymentObligation lalu PaymentSubmission sesuai urutan kanonis.
3. Pastikan submission masih menunggu keputusan dan belum menghasilkan transaksi serta `payment_stage` sesuai `payment_plan` dan belum ada tahap yang bertentangan.
4. Validasi nominal terhadap nilai tahap yang diwajibkan.
5. Catat keputusan verifikasi append-only.
6. Jika ditolak, simpan alasan dan jangan buat PaymentTransaction.
7. Jika diterima, buat tepat satu PaymentTransaction dengan referensi submission unik.
8. Buat PaymentTransactionParticipantAllocation untuk seluruh peserta berdasarkan price snapshot dan tahap pembayaran; jumlah alokasi wajib sama persis dengan nominal PaymentTransaction.
9. Hitung ulang jumlah terbayar dan saldo kewajiban agregat dari transaksi yang diakui; paid-share/saldo peserta dihitung dari ledger alokasi.
10. Perbarui status PaymentObligation dan, hanya jika aturan konfirmasi terpenuhi, transisikan Booking.
11. Jika transisi Booking menjadi CONFIRMED, simpan perubahan Booking, PaymentVerification, dan ledger alokasi dalam transaksi yang sama. Manifest membaca peserta confirmed melalui Booking dan CapacityAllocation; tidak ada attendance write atau Operations registration port.
12. Buat audit dan outbox; commit.

Submission yang ditolak tetap menjadi riwayat. Pengiriman ulang membuat submission baru. Submission yang sudah diterima tidak dapat diverifikasi ulang.

### 7.4 Invariant tahap

- FULL eksklusif dengan DEPOSIT/BALANCE.
- DEPOSIT hanya dapat diakui satu kali.
- BALANCE hanya dapat diakui setelah DP diakui dan nilainya sama dengan collectibleBalance peserta ACTIVE pada saat verifikasi; tanpa perubahan lifecycle peserta nilainya sama dengan gross amount_due dikurangi deposit.
- FULL harus sama dengan seluruh amount_due.
- Nominal kurang/lebih tidak otomatis menandai tahap lunas; masuk exception/review dengan keputusan eksplisit.
- Unique constraint per obligation/stage dan unique payment_submission_id menjadi pertahanan database; lock PaymentObligation menegakkan kombinasi tahap.
- Webhook provider menggunakan provider event/reference unik dan signature verification sebelum transaksi pengakuan.

Status `PaymentObligation` tetap menggambarkan cakupan pembayaran agregat terhadap gross `amount_due` snapshot: UNPAID/PARTIALLY_PAID/PAID dihitung dari PaymentTransaction yang diakui. Status itu tidak sendirian menentukan jumlah yang masih boleh ditagih setelah peserta CANCELLED/FORFEITED. `collectibleBalance` adalah jumlah `remainingAmount` peserta ACTIVE; Finance outstanding dan nominal instruksi BALANCE harus memakai collectibleBalance. Peserta FORFEITED dikeluarkan dari collectibleBalance, sementara paid-share mereka tetap tercatat sebagai dana hangus dan tidak menjadi refund. Jangan mengubah gross amount_due atau transaksi historis untuk menyamarkan forfeiture. Refund adalah lifecycle terpisah dan tidak mengurangi jumlah pembayaran yang sudah diakui; jangan menjumlahkan submission yang belum diverifikasi.

### 7.5 Dana aktual yang belum dapat diakui (Payment Exception)

Setiap dana yang benar-benar diterima tetapi belum dapat diakui sebagai PaymentTransaction harus dicatat sebagai PaymentException, terpisah dari kewajiban dan transaksi pembayaran yang sah. Contoh: nominal kurang/lebih, tahap tidak cocok, referensi tidak cocok, pembayaran setelah expiry, atau dana diterima untuk Booking yang sudah EXPIRED/CANCELLED.

- PaymentException hanya dibuat dari webhook provider yang signature-nya valid atau rekonsiliasi bank/provider yang diverifikasi Admin. Timestamp/nominal yang dikirim browser atau pelanggan tidak menjadi bukti penerimaan dana. Waktu callback diterima tidak sama dengan waktu transaksi; gunakan timestamp transaksi provider yang terautentikasi untuk membedakan transaksi sebelum deadline yang callback-nya terlambat dari pembayaran yang benar-benar terjadi setelah `validUntil`. Jika Booking sudah EXPIRED/CANCELLED atau kapasitas telah dilepas, callback tidak mengaktifkan ulang Booking secara otomatis dan tetap memerlukan rekonsiliasi/pemulihan Admin.
- Event provider yang sama hanya menghasilkan satu fakta exception; provider event/reference memiliki unique constraint dan idempotency. Callback dengan signature tidak valid ditolak dan dicatat sebagai security/audit event, bukan sebagai dana diterima.
- PaymentException tidak membuat PaymentTransaction, tidak mengubah PaymentObligation menjadi PAID, tidak mengonfirmasi Booking, tidak mengalokasikan dana ke peserta, dan tidak menahan/mengambil kapasitas.
- Receipt exception dapat diterapkan ke tahap melalui `PaymentExceptionApplication` setelah total receipt yang dipilih tepat memenuhi nominal tahap yang sah dan seluruh kondisi Booking/kapasitas terpenuhi. `PaymentExceptionResolution` RETURN_FUNDS hanya difinalisasi setelah transfer benar-benar berhasil; row tersebut menjadi canonical cash-out fact dengan resolved_amount, currency, payout_reference, proof, resolved_at, reason, dan actor. Percobaan transfer sebelum sukses dicatat terpisah sebagai append-only `PaymentExceptionReturnPayoutAttempt`; FAILED/PENDING attempt bukan cash-out. Proof `REFUND_PROOF` diunggah melalui `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` dan wajib terikat pada payout attempt yang dimiliki exception yang sama. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent harus atomik; CLOSE_DUPLICATE/CLOSE_INVALID hanya menutup receipt tanpa mengalokasikan atau mengembalikan dana. Semua tindakan memerlukan Admin berizin, step-up, alasan, sumber bukti, idempotency, dan audit.
- Jika beberapa receipt exception digabung untuk memenuhi satu tahap, satu PaymentTransaction dibuat untuk nilai tahap yang tepat, kemudian dibuat PaymentTransactionParticipantAllocation berdasarkan price snapshot/tahap pembayaran dan setiap receipt dihubungkan melalui PaymentExceptionApplication. Jumlah aplikasi tidak boleh melebihi nilai receipt; jumlah aplikasi untuk PaymentTransaction harus sama persis dengan nominal transaksi. Pembuatan transaksi, alokasi peserta, dan seluruh aplikasi receipt harus atomik.
- Untuk Booking EXPIRED/CANCELLED atau kapasitas yang telah dilepas, aplikasi receipt ke PaymentTransaction ditolak secara default. Pemulihan hanya melalui use case Admin terpisah yang mengunci Departure/Booking, memeriksa ketersediaan, mengalokasikan kapasitas secara atomik, dan mencatat alasan; tidak ada reaktivasi otomatis.
- Underpayment yang belum dilengkapi tetap menjadi exception dan tidak dapat memenuhi tahap DP/BALANCE. Overpayment hanya dapat menerapkan nominal tahap yang sah; kelebihan harus dikembalikan atau tetap menjadi dana unapplied yang tercatat.
- PaymentException, PaymentExceptionApplication, dan PaymentExceptionResolution merupakan ledger append-only. Koreksi dilakukan melalui resolusi baru; jangan menimpa fakta receipt atau resolusi sebelumnya.
- Untuk setiap PaymentException, jumlah kumulatif `PaymentExceptionApplication.applied_amount` ditambah seluruh `PaymentExceptionResolution.resolved_amount` dengan kode `RETURN_FUNDS` tidak boleh melebihi `received_amount`. Lock row exception dan validasi lintas-row dilakukan atomik pada setiap aplikasi/resolusi; idempotency dan unique source reference mencegah receipt yang sama diaplikasikan atau dikembalikan dua kali. `CLOSE_DUPLICATE`/`CLOSE_INVALID` tidak mengalokasikan atau mengembalikan dana.


### 7.6 Collectible balance setelah lifecycle peserta

- `PaymentObligation.amount_due` adalah gross snapshot nilai Booking dan tidak diturunkan atau ditulis ulang ketika peserta CANCELLED/FORFEITED.
- `participantAmountDue` berasal dari snapshot harga/komponen peserta; `paidAmount` berasal dari ledger PaymentTransactionParticipantAllocation setelah adjustment yang sah; `remainingAmount = max(participantAmountDue - paidAmount, 0)`.
- `collectibleBalance = SUM(remainingAmount)` untuk BookingParticipant ACTIVE saja. Peserta CANCELLED langsung dikeluarkan dari jumlah yang dapat ditagih; unpaid share tidak dialihkan ke peserta lain, sedangkan paid-share mengikuti refund policy snapshot (H-14+ 100%, H-13..H-7 50%, di bawah H-7..H-0 0%). Peserta FORFEITED juga dikeluarkan dan paid-share hangus tanpa refund. H-3 worker mengubah ACTIVE dengan remainingAmount > 0 menjadi FORFEITED dan mencatat AuditEvent/Outbox atomik bersama lifecycle peserta.
- Nominal PaymentInstruction BALANCE dan PaymentTransaction BALANCE harus sama persis dengan collectibleBalance pada saat tahap diproses. Instruksi BALANCE aktif yang menjadi stale setelah lifecycle peserta berubah harus direvoke/supersede dan diterbitkan ulang setelah nilai baru dihitung; provider callback tidak boleh mengakui nominal lama yang tidak lagi sesuai.
- Jika tidak ada perubahan peserta, collectibleBalance sama dengan `amount_due - deposit_amount`. Jika ada peserta CANCELLED/FORFEITED, collectibleBalance menghitung hanya peserta ACTIVE; gross PaymentObligation dan transaksi historis tidak ditulis ulang. Perubahan lifecycle peserta wajib memicu recompute serta revoke/supersede instruksi BALANCE stale secara atomik.
- Status PaymentObligation UNPAID/PARTIALLY_PAID/PAID tetap menunjukkan coverage pembayaran terhadap gross amount_due. `collectibleBalance` adalah metrik terpisah dan menjadi dasar tagihan BALANCE serta Finance outstanding. Status PARTIALLY_PAID dapat tetap tampil ketika sebagian gross amount telah hangus dan collectibleBalance sudah nol; UI/API wajib menampilkan keduanya agar tidak memberi kesan masih ada tagihan.

## 8. Pembatalan dan refund

### 8.1 Pembatalan Booking
V1 tidak menyediakan public refund request form. Pelanggan menghubungi Admin melalui kanal resmi (telepon/WhatsApp); Admin memeriksa Booking dan pembayaran lalu mencatat Refund request/decision di Dashboard. Admin mencatat alasan, nominal yang diminta/disetujui, aktor, dan bukti transfer. Status PAID hanya ditetapkan setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount, payout_reference, dan proof_media_asset_id tersedia; UNIQUE (refund_id) membatasi satu payout sukses, sedangkan retry gagal dicatat pada RefundPayoutAttempt.



Pembatalan terdiri dari pengajuan (case) dan keputusan. Mengajukan pembatalan tidak otomatis mengubah status Booking, melepas kapasitas, atau membuat payout.

**Pengajuan cancellation:**
1. Baca departure_id Booking, kunci Departure, lalu kunci Booking dan validasi ulang status serta departure_id.
2. Kunci CapacityAllocation terkait, kemudian BookingParticipant sasaran untuk scope PARTICIPANT atau seluruh peserta untuk scope BOOKING (urut UUID menaik) sesuai urutan lock kanonis.
3. Tentukan `scope_type` BOOKING atau PARTICIPANT; scope PARTICIPANT wajib menyertakan `participant_id` yang berada pada Booking tersebut, sedangkan scope BOOKING wajib mengirim `participant_id = NULL`.
4. Di bawah Booking row lock, tolak scope BOOKING bila ada request PARTICIPANT aktif dan tolak scope PARTICIPANT bila ada request BOOKING aktif. Dua peserta berbeda boleh memiliki request PARTICIPANT aktif bersamaan; request duplikat untuk peserta sama ditolak oleh partial UNIQUE.
5. Buat `booking_cancellation_requests` dengan requester type, scope, participant_id, alasan/kategori, waktu, dan snapshot konteks kebijakan.
6. BookingParticipant, Booking, dan CapacityAllocation tidak berubah hanya karena request dibuat.

**Keputusan cancellation:**
1. Baca departure_id Booking, kunci Departure, lalu kunci Booking dan validasi ulang departure_id/status.
2. Kunci CapacityAllocation, BookingParticipant rows yang terlibat, BookingCancellationRequest, lalu PaymentObligation bila ada, mengikuti urutan lock kanonis.
3. Validasi kewenangan reviewer, status request, waktu keberangkatan, scope, dan aturan pembatalan.
4. Catat keputusan, aktor, waktu, alasan, dan evaluasi policy snapshot.
5. Jika scope BOOKING disetujui, transisikan Booking ke CANCELLED melalui use case Booking. Jika scope PARTICIPANT disetujui, ubah hanya BookingParticipant sasaran menjadi CANCELLED; Booking dan peserta lain tidak ikut dibatalkan. Recompute `collectibleBalance` dari peserta ACTIVE saja, sehingga unpaid `remainingAmount` peserta CANCELLED langsung dihapus dari tagihan dan tidak dialihkan ke peserta lain. Refresh/revoke instruksi BALANCE aktif yang stale secara atomik. Paid-share peserta CANCELLED mengikuti refund policy snapshot; di bawah H-7 termasuk H-3 sampai H-0 refund 0%.
6. Jika scope BOOKING disetujui, Booking menjadi CANCELLED. Jika seluruh peserta menjadi terminal melalui pembatalan/forfeiture per peserta, status Booking tidak berubah otomatis dan tidak ada workflow penutupan/rekonsiliasi Booking tambahan; status peserta, Booking, PaymentObligation, dan CapacityAllocation tetap merupakan fakta terpisah. Manifest tidak menampilkan peserta terminal dan collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. Pengajuan/persetujuan cancellation request maupun seluruh peserta yang terminal tidak otomatis melepas atau mengubah CapacityAllocation. Pelepasan/penyesuaian kapasitas adalah aksi Admin terpisah yang terotorisasi, idempoten, dan diaudit; NUN menentukan apakah kapasitas tersisa dijual kembali. Slot peserta yang hangus tidak dialihkan otomatis. Pembatalan Departure oleh NUN mengikuti DepartureCancellationResolution tersendiri dan hanya mengubah kapasitas sesuai keputusan eksplisit resolution.
7. Buat kewajiban/record refund bila diperlukan sesuai kebijakan; jangan menandainya selesai.
8. Simpan status history, audit, outbox, lalu commit.

Untuk pembatalan peserta yang disetujui, peserta terkait menjadi `CANCELLED`; pada forfeiture H-3 status menjadi `FORFEITED`. Peserta lain dalam Booking tetap aktif bila kewajiban mereka terpenuhi. Slot peserta yang dibatalkan/forfeited tidak dialihkan otomatis dan CapacityAllocation tidak dilepas otomatis; NUN menentukan apakah kapasitas tersisa dijual kembali, lalu Admin melakukan penyesuaian kapasitas melalui aksi terotorisasi dan audit. Pelepasan kapasitas tidak menunggu payout refund. Kegagalan payout tidak mengembalikan peserta/Booking menjadi aktif.

### 8.2 Kebijakan refund

- Kebijakan yang berlaku saat pelanggan menyetujui Booking dibekukan pada booking_refund_policy_snapshots.
- Kebijakan pembatalan peserta telah dikonfirmasi: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 termasuk H-0 refund 0% dari nominal yang telah dibayar untuk peserta terkait; reschedule satu kali minimal H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan.
- Pembatalan peserta dan pembatalan oleh NUN adalah aggregate/proses terpisah. Pembatalan Departure oleh NUN memberi setiap Booking terdampak pilihan refund 100% atau reschedule ke tanggal lain tanpa biaya tambahan.
- Checkout berbayar production baru boleh dibuat setelah kebijakan refund resmi dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot. Booking legacy yang tidak memiliki snapshot kebijakan tidak boleh diberi angka rekaan; kasusnya ditangani melalui review/manual sesuai keputusan yang tercatat dan audit.
- Kebijakan yang diubah berlaku ke Booking baru sesuai effective period; jangan mengubah snapshot Booking lama.

### 8.3 Persetujuan dan payout refund

Refund memiliki lifecycle tersendiri: REQUESTED → APPROVED/REJECTED → PROCESSING → PAID atau CANCELLED sesuai kebijakan final. Kegagalan transfer adalah status attempt, bukan kegagalan terminal kewajiban Refund. Timeout/hasil provider yang tidak pasti menjadi attempt UNKNOWN (bukan FAILED); selama UNKNOWN, Refund tetap PROCESSING dan attempt baru dilarang sampai status eksternal direkonsiliasi menjadi SUCCEEDED atau FAILED.

Saat menyetujui:
1. Semua operasi yang membuat/mengubah komitmen refund atau backing allocation memakai satu lock order: PaymentObligation → seluruh PaymentTransaction sumber (UUID menaik) → seluruh PaymentTransactionParticipantAllocation terkait (UUID menaik) → seluruh Refund yang sudah/akan memakai allocation tersebut (UUID menaik) → RefundPaymentTransactionSource rows (UUID menaik) → PaymentAllocationAdjustment batch/rows. Untuk cancellation, Departure dan Booking dikunci lebih dahulu sebelum urutan payment ini. Lock set harus mencakup seluruh Refund REQUESTED/APPROVED/PROCESSING/PAID yang menunjuk allocation sumber, bukan hanya Refund yang sedang diproses.
2. Setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama; transaksi milik peserta lain tidak boleh menjadi sumber Refund. Saat Refund REQUESTED dibuat, `refund_payment_transaction_sources` mengikat source_amount per transaksi dan menjadi reservation/commitment terhadap refundable share; total source_amount per Refund harus sama dengan requested_amount. Approval dapat menurunkan approved_amount tetapi tidak boleh menaikkan komitmen sumber tanpa transaksi amendment terpisah yang mengulang seluruh ceiling check.
3. Hitung source commitment seluruh Refund berstatus REQUESTED, APPROVED, PROCESSING, PAID, termasuk Refund yang dibuat bersamaan; REJECTED/CANCELLED tidak lagi mengunci refundable ceiling setelah terminal transition commit.
4. Pastikan total source commitment seluruh Refund aktif tidak melebihi total pembayaran bersih PaymentObligation maupun paid-share peserta; source_amount per transaksi tidak melebihi net allocation peserta setelah seluruh adjustment. Perhitungan dilakukan dari ledger sumber dan reservation aktif, bukan hanya approved_amount.
5. Pastikan approved_amount tidak melebihi requested_amount dan mata uang cocok.
6. Simpan aktor, alasan, nominal, dan status persetujuan.

Refund baru PAID setelah tepat satu `RefundPayout` sukses dengan amount sama persis dengan `approved_amount`, `payout_reference`, dan `proof_media_asset_id` tercatat. Finalisasi payout attempt mengunci Refund lalu attempt (dan tidak mengubah source reservation); hanya satu attempt PENDING/UNKNOWN boleh aktif per Refund. Attempt UNKNOWN menahan retry sampai hasil transfer dipastikan. Admin dapat menandai UNKNOWN dengan reason/idempotency; status hanya berubah menjadi SUCCEEDED atau FAILED setelah verifikasi eksternal. Retry hanya dibuat setelah attempt sebelumnya FAILED. Satu unique RefundPayout per refund_id adalah pertahanan database terakhir. Dua transfer eksternal yang sama-sama berhasil karena race tetap memerlukan reconciliation/manual exception handling untuk duplikasi dana keluar; database uniqueness tidak dapat membatalkan transfer eksternal kedua. Target schema menegakkan UNIQUE (`refund_id`) pada `refund_payouts`; kegagalan/retry tetap dicatat sebagai `RefundPayoutAttempt` dan tidak dihitung sebagai uang keluar. Finance mengakui fakta refund selesai; perubahan status Booking tidak menulis ulang transaksi pembayaran.

### 8.4 Pembatalan Departure oleh NUN

Pembatalan oleh operator tidak menggunakan `booking_cancellation_requests`, karena tabel tersebut merekam permintaan pembatalan pelanggan. Operator cancellation dimulai dari satu `departure_cancellation_events` pada Departure, lalu satu `departure_cancellation_resolutions` per Booking terdampak.

1. Admin mengunci Departure dan membuat `DepartureCancellationEvent`, mengubah Departure PUBLISHED → CANCELLED, serta membuat satu resolution PENDING untuk setiap Booking yang memiliki allocation ACTIVE pada Departure tersebut; semua perubahan ini atomik. Departure CANCELLED langsung menolak checkout/acceptance baru.
2. Resolution PENDING menunggu pilihan Booker; `customer_choice` NULL. Booker menyampaikan pilihan kepada NUN melalui kanal operasional; Admin berwenang mencatatnya pada Admin workflow. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint. FULL_REFUND dapat diproses setelah pilihan dan actor/time Admin dicatat. Untuk RESCHEDULE, pilihan dan target hanya di-commit bersama transaksi pemindahan setelah Departure tujuan lolos validasi dan kapasitas berhasil di-reserve. Lock Departure asal/tujuan UUID menaik → Booking → allocation/resolution. Jika target penuh/tidak kompatibel, rollback dan resolution tetap PENDING tanpa choice/target agar Booker dapat memilih target lain atau FULL_REFUND. Pilihan yang sudah diproses tidak dapat diganti diam-diam.
3. Untuk `FULL_REFUND`, Scheduling mengunci Departure sumber → Booking → allocation → resolution, lalu mengorkestrasi tiga owner: `Booking.CancelByOperator` (Booking menulis status CANCELLED + BookingStatusHistory), Scheduling melepaskan allocation/counter miliknya, dan `Payment.CreateOperatorRefunds` (Payment menulis Refund/source/payout request). Semua record database yang wajib atomik memakai transaction context yang sama; tidak ada cross-module table write. Payment menjalankan payout setelah commit melalui Outbox. Bila tidak ada dana yang pernah diakui, Payment tidak membuat Refund/Payout sintetis dan Scheduling dapat menyelesaikan resolution sebagai no-cash outcome dengan AuditEvent.
4. `RESCHEDULE` memindahkan seluruh Booking ke Departure tujuan yang tersedia tanpa biaya tambahan hanya jika Booking belum pernah dipindahkan sebelumnya. Untuk CUSTOMER_REQUEST, `Booking.Reschedule` menjadi orchestrator: Booking menulis `bookings.departure_id` miliknya dan memanggil Scheduling reserve/release CapacityAllocation command ports. Untuk OPERATOR_CANCELLATION, Scheduling tetap menjadi orchestrator dan memanggil primitive `Booking.UpdateDepartureForReschedule` command port untuk pointer Booking, sementara Scheduling mengelola capacity miliknya. Kedua jalur memakai transaction context yang sama dan tidak membentuk dependency cycle antar-orchestrator. Jika target tidak tersedia, rollback dan resolution tetap PENDING; jangan melepaskan allocation sumber sebelum target berhasil.
5. Status resolution COMPLETED hanya setelah pembatalan/refund yang diwajibkan atau reschedule berhasil. Status event RESOLVED setelah semua resolution tidak lagi PENDING; CLOSED setelah semua resolution terminal (COMPLETED/CANCELLED). Setiap perubahan dicatat AuditEvent/Outbox; notifikasi gagal tidak membatalkan transaksi sumber.

Alur ini hanya untuk pembatalan oleh NUN (misalnya cuaca/force majeure atau kuota tidak terpenuhi), dengan pilihan FULL_REFUND 100% dana yang telah diterima atau RESCHEDULE tanpa biaya tambahan. Pembatalan yang diminta peserta menggunakan `BookingCancellationRequest` dan policy snapshot peserta pada §8.2; jangan menerapkan pilihan operator ini sebagai pengganti kebijakan peserta.

## 9. Reschedule Booking

Reschedule adalah pemindahan seluruh Booking beserta semua peserta terdaftar ke Departure lain, bukan pembatalan lalu booking baru. V1 tidak mendukung pemindahan sebagian peserta dari satu Booking; kebutuhan tersebut memerlukan proses pemisahan Booking yang terpisah dan bukan bagian dari kontrak saat ini.

Baseline V1:
- Admin mencatat dan mengeksekusi permintaan yang diterima melalui kanal resmi NUN; tidak ada public reschedule form.
- Maksimal satu pemindahan Departure per Booking secara total, termasuk reschedule atas permintaan pelanggan maupun pilihan RESCHEDULE pada resolution pembatalan Departure oleh NUN. Reschedule atas permintaan pelanggan harus diterima paling lambat H-7 sebelum Departure awal; resolution operator dapat terjadi kapan pun sebagai akibat pembatalan oleh NUN, tetapi tetap memakai batas satu kali yang sama. Jika batas sudah digunakan, resolution operator hanya dapat memilih FULL_REFUND.
- Departure tujuan harus untuk TravelProduct dan participation type yang sama, berstatus PUBLISHED/bookable, memiliki capacity unit yang kompatibel, tersedia, dan mendukung Meeting Point yang tersimpan pada Booking.
- Sumber reschedule normal (permintaan Booker) harus Departure PUBLISHED dan memenuhi batas H-7. Sumber reschedule operator hanya boleh Departure CANCELLED yang memiliki DepartureCancellationEvent valid dan resolution PENDING; jalur ini tidak memakai batas H-7. Kedua jalur tetap memakai batas satu kali pemindahan yang sama.
- Reschedule tanpa biaya tambahan, mempertahankan harga serta seluruh snapshot harga/terms/refund policy awal dan PaymentObligation. Tidak ada charge, refund selisih, atau repricing akibat perpindahan jadwal.
- Penggunaan satu kali dibuktikan oleh riwayat `capacity_allocations.allocation_sequence`: alokasi awal sequence 1, satu reschedule menghasilkan sequence 2. Tidak boleh ada sequence reschedule ketiga. AuditEvent menyimpan aktor, alasan, Departure asal/tujuan, dan waktu.

Dalam satu transaksi:
1. Klaim IdempotencyRecord.
2. Baca Departure asal Booking tanpa lock, lalu kunci Departure asal dan tujuan dengan urutan UUID menaik.
3. Kunci Booking dan validasi ulang Departure asal serta status sesuai source mode: CUSTOMER_REQUEST mensyaratkan Departure PUBLISHED dan masih memenuhi batas H-7; OPERATOR_CANCELLATION mensyaratkan Departure CANCELLED serta resolution PENDING dari event yang sah. Pastikan Booking belum pernah di-reschedule.
4. Validasi Departure tujuan, produk/participation type, capacity unit, tanggal, booking window, Meeting Point, dan kapasitas.
5. Booking.Reschedule memanggil Scheduling `ReserveCapacityForReschedule` command port yang conditional-reserve counter Departure tujuan; belum membuat row allocation ACTIVE baru karena partial UNIQUE hanya mengizinkan satu allocation ACTIVE per Booking.
6. Scheduling `ReleaseCapacityForReschedule` mengubah allocation asal ACTIVE → RELEASED dan mengurangi counter asal tepat satu kali.
7. Booking module memperbarui `bookings.departure_id` miliknya melalui command port. Status BookingParticipant tidak berubah; CANCELLED/FORFEITED tetap terminal dan tidak direaktivasi. `participant_count` dan `capacity_units` snapshot dibawa sesuai allocation sumber; harga, PaymentObligation, dan snapshot komersial tidak berubah.
8. Scheduling membuat allocation tujuan ACTIVE dengan `allocation_sequence = 2`; pada commit harus menjadi satu-satunya allocation ACTIVE dan `departure_id`-nya sama dengan `bookings.departure_id`. Semua command port memakai TransactionRunner yang sama.
9. Simpan AuditEvent dan OutboxMessage `booking.rescheduled.v1`; tidak membuat BookingStatusHistory karena status Booking tidak berubah.
10. Simpan hasil idempotency dan commit.

Jika reserve counter tujuan atau langkah berikutnya gagal, seluruh transaksi rollback: Booking tetap pada Departure asal, allocation asal tetap ACTIVE, dan counter kedua Departure tidak berubah. Setelah commit hanya satu CapacityAllocation yang boleh ACTIVE untuk Booking tersebut dan harus menunjuk `bookings.departure_id`. Retry dengan Idempotency-Key dan payload yang sama mengembalikan hasil pertama; key sama dengan payload berbeda menghasilkan konflik.

## 10. Eksekusi Departure, manifest peserta, dan riwayat perjalanan

1. Departure memiliki jadwal, opsi Meeting Point yang dikonfigurasi, kompatibilitas paket/itinerary, dan kapasitas.
2. Manifest peserta aktif diturunkan dari Booking CONFIRMED dan CapacityAllocation yang eligible. PENDING_PAYMENT, CANCELLED, EXPIRED, dan allocation RELEASED tidak disertakan.
3. Konfirmasi Booking tidak membuat peserta Operations atau record kehadiran terpisah. Verifikasi pembayaran mengubah Booking melalui use case Booking; Payment tidak pernah menulis data milik Operations.
4. Core V1 tidak menyimpan kehadiran fisik, check-in, status hadir/tidak hadir, atau status keberangkatan aktual. NUN mengonfirmasi kehadiran, mengirim pengingat, menangani keterlambatan, dan mengoordinasikan peserta secara langsung melalui kanal operasionalnya.
5. Departure History menyimpan snapshot akhir Departure, Meeting Point/itinerary terpilih, referensi Booking, referensi peserta yang pernah terdaftar melalui allocation pada Departure tersebut (termasuk allocation RELEASED untuk jejak reschedule/operator cancellation), snapshot nama/tugas kru, dan fakta eksekusi yang relevan. Dokumen ini bukan daftar kehadiran.
6. Departure History difinalisasi melalui use case Admin terpisah setelah Departure terminal; untuk operator cancellation, seluruh resolution harus terminal dan event CLOSED. Finalisasi mengunci Departure → Booking rows → CapacityAllocation → BookingParticipant rows → TripExecution → CrewProfile rows → DepartureCrewRosterEntry rows → current history revision, lalu membuat snapshot immutable. Koreksi membuat revision baru dengan actor/reason; V1 tidak menambahkan alur koreksi kehadiran atau revisi attendance.
7. Panduan perlengkapan peserta tetap menjadi konten editorial CMS. Operations tidak menyimpan kesiapan PRE_TRIP. Roster kru Departure adalah catatan administrasi sederhana; konfirmasi dan ketersediaan kru tetap offline. Awal TripExecution tidak melakukan handoff kru.
8. Start TripExecution mengunci Departure dan hanya menerima Departure PUBLISHED; bila operator cancellation mengunci dan membatalkan Departure lebih dahulu, start ditolak. Sebaliknya, bila start berhasil lebih dahulu, operator cancellation sebelum-trip ditolak dan penghentian berikutnya menggunakan TripExecution abort.
9. `Operations.CompleteExecution` mengunci Departure → Booking rows (UUID menaik) → CapacityAllocation rows → BookingParticipant rows (UUID menaik) → TripExecution. Operations menulis TripExecution; ia memanggil `Scheduling.CompleteDeparture` untuk status Departure dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED dengan allocation ACTIVE. Booking menulis BookingStatusHistory. Seluruh command ports memakai transaction context yang sama; tidak ada Operations direct write ke tabel Booking/Scheduling. Abort mengubah TripExecution melalui Operations dan memanggil `Scheduling.AbortDeparture` untuk status Departure; tidak ada Booking/Payment side effect otomatis. Departure History bukan efek otomatis dari execution close.
10. Abort mengubah TripExecution ABORTED melalui Operations dan Departure ABORTED melalui Scheduling.AbortDeparture dalam satu transaksi. History difinalisasi kemudian melalui use case Admin terpisah. Abort tidak otomatis mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial setelah trip dimulai lalu dihentikan merupakan SOP/internal NUN di luar workflow Core; Core tidak mengotomatisasi refund, kompensasi, reschedule, atau perubahan kapasitas.


## 11. Booking expiry dan worker

Untuk instruksi pembayaran awal `FULL`/`DEPOSIT`, `PaymentInstruction.valid_until` adalah `issued_at + 15 minutes`; bila tidak ada pembayaran tepat waktu yang diakui, Booking menjadi `EXPIRED`, instruksi awal aktif menjadi `REVOKED`, dan CapacityAllocation menjadi `RELEASED` secara atomik/idempoten tepat satu kali. Gunakan timestamp transaksi provider yang terautentikasi untuk rekonsiliasi dana terlambat; callback yang terlambat tidak otomatis berarti pembayaran terlambat. Tidak ada reaktivasi Booking atau reacquisition kapasitas otomatis. Aturan ini tidak menetapkan expiry untuk instruksi `BALANCE` dan tidak mengubah H-3.

Worker:
1. Memilih kandidat yang due dengan query terindeks dan `FOR UPDATE SKIP LOCKED`.
2. Memvalidasi ulang deadline dan status setelah lock.
3. Mengunci Departure lalu Booking mengikuti urutan kanonis; bila diperlukan, ambil kandidat tanpa lock terlebih dahulu kemudian jalankan transaksi per Booking.
4. Transisikan Booking menjadi EXPIRED jika masih memenuhi syarat.
5. Lepaskan alokasi hanya jika masih ACTIVE.
6. Terapkan aturan payment/refund untuk uang yang telah diterima sebagai proses terpisah; pembayaran terlambat tidak otomatis mengaktifkan Booking.
7. Simpan history, audit, outbox, lalu commit.

Worker boleh berjalan berulang atau paralel. Transisi status dan pelepasan alokasi harus idempoten. Gunakan indeks pada status dan deadline untuk menghindari scan seluruh tabel.

## 12. Transactional Outbox dan notifikasi

- OutboxMessage ditulis dalam transaksi yang sama dengan perubahan domain yang menghasilkan event.
- Worker mengklaim pesan tersedia dengan `FOR UPDATE SKIP LOCKED`, mencatat lease/attempt, lalu melakukan pengiriman di luar transaksi database utama.
- Semantik pengiriman adalah at-least-once; duplikasi mungkin terjadi. Setiap consumer/provider call menggunakan event ID atau idempotency key agar efek ganda dicegah.
- Kegagalan sementara dijadwalkan ulang menggunakan backoff dan batas retry. Kegagalan permanen masuk dead-letter/manual review.
- NotificationDelivery adalah satu delivery per pesan, penerima, dan kanal; setiap percobaan disimpan append-only pada tabel NotificationDeliveryAttempt agar riwayat retry tidak hilang.
- Outbox tidak menyimpan secret, bukti pembayaran, atau PII berlebihan. Payload membawa identifier dan data minimum; worker mengambil detail dengan otorisasi internal.
- Email/WhatsApp gagal tidak membatalkan Booking, pembayaran, pembatalan, atau reschedule yang telah commit.

## 13. Matriks rollback dan hasil yang diharapkan

| Skenario | Hasil wajib |
|---|---|
| Kuota tidak cukup | Tidak ada Booking, allocation, atau counter berubah |
| Error setelah counter dialokasikan sebelum commit | Seluruh transaksi rollback; counter kembali |
| Idempotency key dan payload sama | Hasil awal dikembalikan tanpa duplikasi |
| Idempotency key sama, payload berbeda | Konflik; tidak ada perubahan |
| Dua penerimaan offer bersamaan | Satu Booking saja |
| Dua verifikasi submission bersamaan | Satu keputusan dan satu PaymentTransaction saja |
| Submission ditolak | Tidak ada PaymentTransaction; riwayat tetap ada |
| Pembatalan diulang | Counter tidak berkurang dua kali |
| Refund approval bersamaan | Total komitmen tidak melebihi batas pembayaran |
| Reschedule tujuan penuh | Booking dan alokasi asal tidak berubah |
| Expiry worker berjalan paralel | Satu transisi EXPIRED dan satu pelepasan |
| Email/provider gagal setelah commit | Transaksi bisnis tetap commit; Outbox retry |
| Webhook provider duplikat | Tidak ada PaymentTransaction kedua |
| Harga katalog berubah | Snapshot transaksi lama tetap identik |

## 14. Matriks pengujian konkurensi dan integrasi

Pengujian wajib memakai PostgreSQL nyata dengan dua atau lebih koneksi/transaksi bersamaan; mock repository tidak cukup untuk membuktikan lock dan constraint.

1. Dua Open Trip booking memperebutkan satu slot tersisa; hanya satu berhasil.
2. Dua Private Trip acceptance memproses offer sama; satu Booking tercipta.
3. Dua submission berbeda mencoba membayar tahap sama; hanya satu transaksi tahap diakui.
4. FULL dan DEPOSIT bersamaan untuk obligation yang sama; kombinasi ditolak.
5. Dua refund disetujui bersamaan; ceiling tetap terjaga.
6. Dua cancellation/expiry mencoba melepas alokasi sama; counter hanya berkurang sekali.
7. Dua reschedule ke Departure tujuan yang sama berebut slot terakhir; satu berhasil.
8. Dua reschedule yang melibatkan Departure sama dengan urutan input terbalik; lock sorting mencegah deadlock yang dapat dihindari.
9. Worker Outbox mengklaim pesan yang sama; hanya satu lease aktif, consumer tetap aman terhadap redelivery.
10. Deadlock/serialization failure yang disimulasikan; retry terbatas tidak membuat duplikasi.
11. Constraint FK komposit menolak Booking/Allocation lintas Departure/produk.
12. Reconciliation mendeteksi counter dan participant_count yang tidak sesuai.

## 15. Status keputusan bisnis dan pekerjaan teknis yang masih terbuka

### 15.1 Keputusan NUN
Tidak ada keputusan bisnis yang saat ini menunggu konfirmasi untuk desain sistem Core V1. Penanganan peserta dan remedy komersial setelah TripExecution ABORTED merupakan SOP/internal NUN di luar workflow Core. Unpaid remainingAmount peserta CANCELLED sebelum H-3 dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta lain; paid-share mengikuti refund policy snapshot. Keputusan pembatalan peserta, refund, reschedule, H-3 forfeiture, H-0 forfeiture, input NIK tanpa upload KTP, harga pembangunan, Midtrans, serta domain/hosting telah dicatat pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md). SLA refund publik tidak dijanjikan; penetapan target hanya diperlukan jika NUN ingin membuat komitmen waktu kepada pelanggan. Kontak resmi dan brand asset merupakan materi onboarding, bukan keputusan desain.

### 15.2 Pekerjaan desain dan implementasi ZiroCraft
1. Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak berhasil diterbitkan setelah transaksi Booking commit. Aturan ini sudah diputuskan; bukan pending NUN.
2. Masa berlaku instruksi `BALANCE` dan jendela pengiriman ulang pembayaran ditetapkan ZiroCraft berdasarkan kemampuan provider dan kontrak pembayaran. Jangan menerapkan aturan 15 menit pada `BALANCE` tanpa dasar eksplisit.
3. Slot Private Trip tidak ditahan sebelum Offer diterima pada baseline.
4. Pelepasan CapacityAllocation, locking, idempotency, dan rekonsiliasi setelah pembatalan merupakan tanggung jawab engineering.
5. Kapasitas Private Trip menggunakan unit `GROUP` satu unit per rombongan; jumlah peserta aktual tetap dicatat terpisah.
6. Retensi idempotency, Outbox, audit, backup, dan proses erasure/anonymization merupakan desain teknis. Kewajiban khusus yang diberikan NUN dicatat saat onboarding/legal review.
7. Integrasi Midtrans yang telah dipilih untuk QRIS, Virtual Account, e-Wallet, konfigurasi webhook, dan rekonsiliasi merupakan pekerjaan engineering ZiroCraft. Akun merchant belum dimiliki NUN; onboarding memakai dokumen Owner dan rekening settlement atas nama Owner.
8. API-ACCESS-001: kontrak akses Booker pasca-checkout melalui `PublicBookingAccessGrant` terpisah dari `PublicCheckoutContext` telah dirancang; migration dan runtime cookie belum tersedia pada main. Ini blocker engineering.
9. API-ACCESS-002: kontrak public read Request/Offer dan verifikasi penerima melalui `PublicPrivateTripRequestAccessGrant` hash-only, request-scoped, tanpa akun pelanggan, OTP, magic link, atau participant-intake link telah dirancang; migration dan runtime belum tersedia.
10. PAY-EXCEPTION-001: model `PaymentException`, `PaymentExceptionApplication`, `PaymentExceptionResolution`, `PaymentExceptionReturnPayoutAttempt`, rekonsiliasi receipt, serta proof pengembalian dana telah dirancang; persistence migration dan target upload intent `payment_exception_return_payout_attempt_id` yang terikat pada payout attempt, runtime, locking, dan pengujian masih menjadi blocker engineering.
11. Refund/forfeiture berlaku per peserta sedangkan PaymentObligation dan settlement provider tetap agregat per Booking. Ledger atribusi internal immutable dari price snapshot dan transaksi agregat telah dirancang, termasuk largest-remainder, ceiling refund, adjustment append-only, dan rekonsiliasi jumlah; migration, runtime, locking, serta pengujian masih harus dibuat. Ledger tidak menyatakan atau menebak siapa pengirim dana.
12. NUN V1 tidak mengunggah foto KTP. Migration additive harus menghapus TemporaryRestrictedUpload dan guard KTP_FRONT lama sebelum runtime checkout.
13. **Keputusan desain yang telah ditetapkan:** PaymentObligation dan transaksi provider tetap agregat per Booking; sistem tidak menyimpan pembayaran atau identitas pengirim pada tingkat peserta. Setiap PaymentTransaction agregat yang terverifikasi dialokasikan secara internal dan immutable ke peserta berdasarkan snapshot komponen harga, tahap pembayaran, satuan minor mata uang, largest-remainder, dan tie-breaker stabil. Status `paid-share`, `remainingAmount`, `refundableCeiling`, dan `forfeitedAmount` dihitung dari ledger tersebut. Pada H-3, setiap peserta ACTIVE yang masih memiliki `remainingAmount > 0` menjadi FORFEITED; sisa unpaid mereka dikeluarkan dari collectibleBalance dan tidak boleh ditagih setelah forfeiture. Peserta dengan kewajiban teralokasi yang telah terpenuhi tetap dapat melanjutkan. Gross `PaymentObligation.amount_due` dan PaymentTransaction historis tidak ditulis ulang. Receipt parsial yang belum memenuhi nominal tahap tetap menjadi PaymentException dan tidak dihitung sebagai pembayaran peserta sampai rekonsiliasi tahap berhasil. Sistem tidak boleh menebak siapa pengirim dana atau memberi pengecualian peserta berdasarkan identitas pengirim yang tidak tercatat.

### 15.3 Aturan pengelolaan keputusan
Setiap perubahan keputusan bisnis diperbarui pada Register Keputusan Bisnis, lalu dampaknya ditelusuri ke domain, database, API, transaksi, integrasi, keamanan, dan pengujian. Keputusan CONFIRMED tidak boleh kembali ditampilkan sebagai pending pada dokumen turunan.

## 16. Kriteria selesai sebelum migration

- [ ] Seluruh use case di dokumen ini dipetakan ke tabel/kolom aktual.
- [ ] Urutan lock tidak berlawanan antar-use case.
- [ ] Setiap counter/ledger punya operasi atomik dan rekonsiliasi.
- [ ] Constraint unique/check/FK komposit terdefinisi dan dapat diuji.
- [ ] Payment stage FULL vs DP/BALANCE tidak dapat tercampur.
- [ ] Refund ceiling aman terhadap persetujuan bersamaan.
- [ ] Reschedule mempertahankan alokasi asal jika tujuan gagal.
- [ ] Outbox memiliki lease, retry, dead-letter, dan delivery attempt history.
- [ ] Kebijakan bisnis yang memengaruhi uang/expiry sudah disetujui klien.
- [ ] Pengujian integrasi menggunakan PostgreSQL nyata direncanakan.


## Keputusan pembayaran dan pengisian data peserta yang telah dikonfirmasi (9 Desember 2026)

- Payment plan: FULL 100% atau DEPOSIT_AND_BALANCE dengan DP tepat 50% dan satu kali pelunasan seluruh sisa; semua Open Trip dan Private Trip mendukung DP. Tidak ada installment ketiga.
- Deadline pelunasan: paling lambat H-3 sebelum keberangkatan; peserta yang tidak melunasi, slotnya, dan seluruh dana yang sudah dibayar hangus tanpa refund.
- Instruksi pembayaran awal `FULL`/`DEPOSIT` berlaku 15 menit sejak berhasil diterbitkan; expiry melepas kapasitas dan mencabut instruksi tepat satu kali. Dana terlambat direkonsiliasi secara manual/audited dan tidak otomatis mengaktifkan Booking atau mengambil kapasitas kembali. Aturan ini tidak berlaku untuk instruksi `BALANCE`.
- Payment methods target: QRIS, Virtual Account, e-Wallet. Provider selection/integration is an engineering dependency.
- Admin manual reconciliation diperbolehkan setelah memeriksa rekening/provider dashboard; bukti submission bukan payment fact. Under/overpayment tidak otomatis dianggap lunas.
- Data Pemesan terpisah dari `participants[]`. Seluruh form peserta diselesaikan langsung pada checkout website dalam satu sesi, satu object per orang; satu Booker-level attestation mencakup seluruh pengajuan. Tidak ada konfirmasi individual peserta, customer-facing participant intake link/token/OTP atau endpoint intake terpisah. Internal `CheckoutParticipantSlot` tetap merupakan identifier teknis untuk menjaga konsistensi slot peserta. NIK disimpan sebagai PII teks terenkripsi; tidak ada file KTP atau Restricted Evidence KTP.
- Pemicu konfirmasi Booking telah diputuskan Owner: pembayaran DP agregat tingkat Booking yang terverifikasi (tepat 50%) atau FULL 100% yang terverifikasi otomatis mengubah Booking menjadi CONFIRMED. Setiap transaksi agregat terverifikasi dialokasikan secara internal melalui ledger immutable ke peserta berdasarkan snapshot harga dan tahap pembayaran; ledger bukan transaksi provider individual dan tidak mencatat siapa pengirim dana.



## 17. Finance reconciliation — source facts, statement matching, and idempotency

Finance reconciliation is a matching/control record, not a second financial ledger and not a source of cash recognition.

### 17.1 Canonical financial facts

- Recognized incoming cash is sourced only from a committed, accepted `PaymentTransaction`. A `PaymentSubmission`, provider callback/event, `PaymentException`, or `PaymentExceptionApplication` is not an additional recognized inflow. When exception receipts are applied, the resulting `PaymentTransaction` is counted once; linked exception receipts are provenance/disposition records and must not be summed again.
- Recognized outgoing refund cash is sourced only from a committed successful `RefundPayout` (one per Refund under the V1 contract). `RefundPayoutAttempt` in PENDING/FAILED state is not an outgoing cash fact. A SUCCEEDED attempt is represented by its linked `RefundPayout`, not by counting both rows.
- A `ReconciliationRecord` is an immutable statement-to-source match/snapshot. It does not create, recognize, reverse, or modify cash; it cannot change PaymentTransaction, RefundPayout, Refund, PaymentObligation, or Booking state. It must never be added to recognized inflow/outflow totals.
- Finance read models must expose distinct measures: Booking value, recognized incoming PaymentTransaction amount, successful RefundPayout amount, successful PaymentException RETURN_FUNDS amount, unresolved PaymentException receipt, and reconciliation status/difference. Exception-return outflow is sourced only from finalized RETURN_FUNDS resolutions after successful transfer; pending/failed `PaymentExceptionReturnPayoutAttempt` rows are excluded. Never derive cash from Booking value, submissions, payout attempts, exception receipts already applied, or reconciliation rows.

### 17.2 Deterministic source and statement-line identity

Each reconciliation row must identify exactly one canonical source:
- `source_type=PAYMENT_TRANSACTION` with exactly one `payment_transaction_id`; or
- `source_type=REFUND_PAYOUT` with exactly one `refund_payout_id`; or
- `source_type=PAYMENT_EXCEPTION_RETURN` with exactly one `payment_exception_resolution_id` referencing a finalized RETURN_FUNDS resolution.

The database target uses typed nullable FKs plus a CHECK enforcing exactly one matching source type/FK pair. The immutable source identity is the typed pair (source_type, source UUID); no caller-supplied free-form source ID is authoritative. The source currency is inherited and must match the statement line currency. The target typed FK/CHECK set is exactly one of payment_transaction_id, refund_payout_id, or payment_exception_resolution_id.

Each imported/entered bank or provider statement line has a stable tuple `(statement_provider, settlement_account_reference, statement_line_reference)`. It is unique within the installation and cannot be attached to a second ReconciliationRecord. Admin-created reconciliation requires a non-empty `reference_note` carrying the reason/evidence reference; only a documented system-import path may omit it when equivalent provenance and idempotency are recorded. Replay of the same tuple and same canonical payload returns the first record; same tuple with different payload is a conflict. One statement line may match at most one canonical source; one source may have multiple partial statement matches only when cumulative reconciled amount remains within its amount and each statement line is distinct.

### 17.3 Atomic reconciliation behavior

- Lock the canonical source row before checking status, amount, and currency; for PaymentTransaction lock the transaction, for RefundPayout lock the successful payout row, and for PAYMENT_EXCEPTION_RETURN lock the finalized RETURN_FUNDS resolution row. Claim the statement-line unique key in the same transaction.
- Only committed PaymentTransaction, successful RefundPayout, and finalized PaymentExceptionResolution RETURN_FUNDS rows are eligible. Failed/pending RefundPayoutAttempt or PaymentExceptionReturnPayoutAttempt, unresolved PaymentException, PaymentSubmission, or arbitrary provider event cannot be selected as a source.
- `reconciled_amount > 0`; cumulative matches for a source cannot exceed its canonical amount; exception-return source ceiling uses finalized resolution resolved_amount. Partial matches remain partial and do not change source state. An unmatched/duplicate/mismatch statement line creates a discrepancy/audit finding only; it does not create a financial fact.
- A correction never edits/deletes a prior reconciliation match. Record an explicit reversal/unmatch or superseding reconciliation event with actor, reason, evidence/reference, idempotency key, and AuditEvent. Re-match requires a new statement-line identity or a formally reversed prior match.
- Admin resolution of a discrepancy is a separate authorized use case with source/statement locks, reason, step-up where policy requires, idempotency, and audit. It may create the appropriate source-domain fact only through the owning Payment/Refund/PaymentException use case; reconciliation itself cannot do so.
- PaymentException RETURN_FUNDS is a distinct outgoing cash-out fact represented only by a finalized PaymentExceptionResolution after a successful PaymentExceptionReturnPayoutAttempt. It is reported separately from RefundPayout and must not be inferred from a reconciliation row.


## 18. Finance reporting, Expense lifecycle, and FinanceAdjustment boundaries

### 18.1 Finance overview and report metric contract

Finance overview is a set of separately labelled operational measures, not one additive "total revenue/cash" number. Every metric is calculated in the source currency and grouped by currency; do not sum unlike currencies or apply an implicit FX rate.

| Metric | Canonical source and date basis | Calculation / exclusions |
|---|---|---|
| Booking value | Booking; `Booking.created_at` | Sum the Booking price snapshot for the selected Booking statuses. It is booked commercial value, not recognized revenue or received cash. Always show status scope. |
| Recognized inflow | committed `PaymentTransaction`; `received_at` | Sum amount once per PaymentTransaction. Exclude PaymentSubmission, PaymentException receipts, provider events, and reconciliation rows. |
| Refund cash-out | successful `RefundPayout`; `paid_at` | Sum only one successful payout per Refund. |
| PaymentException return cash-out | finalized `PaymentExceptionResolution` with `resolution_code=RETURN_FUNDS`; `resolved_at` | Sum only after transfer success and required proof/reference are persisted. Exclude PENDING/FAILED return attempts. |
| Successful refund outflow | `RefundPayout`; `paid_at` | Sum amount once per successful immutable payout. Exclude Refund requests/approved amounts and PENDING/FAILED payout attempts. |
| Outstanding obligation | `PaymentObligation`; due-date basis for date filtering | Untuk collectible outstanding, jumlahkan `remainingAmount` hanya dari BookingParticipant berstatus ACTIVE; jangan memakai gross `amount_due - PaymentTransaction total` setelah peserta FORFEITED/CANCELLED. This is a receivable/operational balance, not cash; terminal/non-payable obligations are excluded according to the obligation state machine. |
| Recorded expenses | `Expense`; `occurred_at` | Sum only status RECORDED. VOIDED expenses are excluded; show void count/value separately if useful. |
| Finance adjustments | `FinanceAdjustment`; `created_at` | Sum signed adjustment rows as a separate reporting-only measure by currency. Never add them to recognized inflow, refund outflow, expense, Booking value, or outstanding obligation. |
| Payment exception queue | `PaymentException`; `received_at` and current status | Display exception count/amount by status as an operational queue measure. It is not a cash measure and must not be added to PaymentTransaction totals. Do not derive unresolved value by subtracting only application/RETURN_FUNDS without accounting for CLOSE_DUPLICATE/CLOSE_INVALID terminal resolutions. |
| Reconciliation status | `ReconciliationRecord`; `reconciled_at` | Show matched/partial/unmatched/discrepancy amounts separately as a control measure; never add reconciled amount to source cash. |

Date filters apply using each metric's stated date basis, not one shared timestamp. The response must disclose the date basis and currency. The same source record must appear at most once per metric; joins across one-to-many relations must aggregate each source independently before joining to avoid row multiplication. Reports must not sum totals across currencies.

### 18.2 Expense lifecycle

- Expense is an operational expense record, not a PaymentTransaction or cash-source event. A new Expense requires an active category, amount > 0, ISO currency, and occurred_at; its amount/currency/category/occurred_at/description and attachment identity are immutable after creation.
- The only V1 lifecycle transition is RECORDED → VOIDED. Void is a one-time controlled state transition, not deletion or edit of the original facts. It requires a non-empty reason, actor, timestamp, required step-up, and AuditEvent in one transaction. Store `voided_at`, `voided_by_user_id`, and `void_reason`; once populated they are immutable. No reactivation or second void.
- Expense totals include RECORDED only. VOIDED records remain queryable for audit and are excluded from net recorded expense totals; reports may expose their count/value separately. Voiding never creates cash inflow/outflow and never changes Payment/Booking/Refund.
- An attachment remains purpose-bound to the exact Expense, RESTRICTED, and accessible only through the separately authorized attachment-read flow. Voiding does not reassign or publicly expose the attachment.

### 18.3 FinanceAdjustment — reporting-only, signed, append-only

- FinanceAdjustment is a manual operational reporting annotation/correction only. It is not a payment, refund, expense, receivable, journal entry, or cash fact. It cannot create, mutate, or reverse Booking, PaymentTransaction, Refund, RefundPayout, Expense, PaymentException, or ReconciliationRecord.
- `amount` is signed and non-zero; positive/negative values are allowed to represent the direction of the reporting correction. Keep currency explicit. Each row requires a reason and actor and is immutable after creation. `reference_type/reference_id` is a validated, non-FK reference to the affected operational context; it does not grant write authority over that source.
- A reversal is a new FinanceAdjustment row linked by `reversal_of_adjustment_id`, with exactly the opposite amount, same currency, and same reference target as the original. Only one reversal per original is allowed. No UPDATE/DELETE or silent overwrite.
- FinanceAdjustment contributes only to the separately labelled Finance adjustments measure. It is never added into recognized cash, refund outflow, expenses, Booking value, or outstanding obligations. If a future requirement needs an actual cash correction, it must use a canonical Payment/Refund/PaymentException source-domain use case, not FinanceAdjustment.

### 18.4 Reporting and export controls

- Report keys and filter fields are allowlisted; callers cannot choose arbitrary model/table/column names or supply raw query fragments.
- Report/export uses the same source scopes and metric definitions as overview. Each export is tracked by a persisted FinanceReportExportJob containing actor, report key, normalized filters, currency/date-basis snapshot, format, row count, status, private storage key/checksum, idempotency reference, created/completed/expiry timestamps, and AuditEvent. Output is generated in private encrypted storage; never store a public URL. Download issues a short-lived URL only after separate finance.report.download authorization, requester/resource scope, SUCCEEDED status, and expiry checks. Exported data is minimized and no NIK/full participant identity or evidence binary is included by default.
- Replaying an export request with the same idempotency scope returns the original job; changed filters under the same key conflict. Download is separately authorized and audited. Step-up/approval applies according to sensitivity policy.
