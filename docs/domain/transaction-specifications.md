# Spesifikasi Transaksi dan Konsistensi

 > Status: Spesifikasi desain V1, 4 Desember 2026. Dokumen ini menjadi acuan implementasi use case, repository transaction, constraint, dan pengujian PostgreSQL. Dokumen ini belum merupakan migration SQL atau kontrak API final. Source `main` terbaru setelah PR #131 dan PR #136: 114 Prisma models/tables dan 28 migration directories pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Dokumen transaksi tetap menjadi kontrak desain; migration/runtime hanya diklaim tersedia sesuai status paket yang telah diverifikasi.

## 1. Tujuan dan prinsip global

Dokumen ini menetapkan urutan operasi atomik, perlindungan konkurensi, idempotensi, dan efek setelah commit untuk transaksi inti Adventure Tour Operator Platform.

Prinsip wajib:

1. Satu use case aplikasi mengorkestrasi satu transaksi PostgreSQL untuk seluruh perubahan yang harus atomik.
2. Transaksi tidak mencakup panggilan HTTP, gateway, email, WhatsApp, object storage, atau layanan eksternal.
3. Semua harga dihitung di server dari katalog/kebijakan yang berlaku. Nilai harga dari browser tidak dipercaya.
4. Nominal uang menggunakan numeric dan satu kode mata uang yang konsisten dalam satu kewajiban. Baseline fisik `numeric(14,2)` hanya merepresentasikan mata uang dengan minor-unit exponent 0–2; runtime wajib menerapkan pembulatan sesuai exponent mata uang yang dikonfigurasi dan menolak currency dengan exponent 3 sampai precision schema diperluas. NUN V1 menggunakan IDR (0 digit pecahan); tidak ada konversi FX atau penjumlahan lintas currency.
5. Snapshot harga, syarat penawaran, dan kebijakan refund yang disetujui tidak berubah akibat perubahan master data.
6. Status Booking, PaymentObligation, PaymentTransaction, Refund, Departure, dan TripExecution adalah state terpisah. `PaymentSubmission`/`PaymentVerification` hanya ekstensi generik pembayaran manual dan tidak digunakan pada NUN V1 Midtrans.
7. Setiap transisi status dilakukan melalui use case domain yang berwenang, dicatat pada history/audit yang sesuai.
8. Kegagalan sebelum commit membatalkan seluruh perubahan atomik; efek eksternal dijalankan setelah commit melalui Outbox.
9. Konflik kapasitas, unique constraint, dan idempotency ditangani sebagai hasil domain yang terdefinisi, bukan diabaikan.
10. Kebijakan NUN menetapkan DP tepat 50%; pilihan sistem hanya DP 50% atau FULL 100%. Untuk `DEPOSIT_AND_BALANCE`, nominal yang dihitung backend dan ditegakkan constraint database tetap tepat 50%. Client hanya memilih payment plan dan tidak mengirim persentase/nominal DP. Backend menghitung DP otomatis dari total Booking. CHECK legacy yang dahulu mengizinkan rentang >=50% dan <100% telah diperketat menjadi equality tepat 50% melalui M1B pada `main`; populated-database preflight tetap menjadi gerbang deployment. Semua Open Trip dan Private Trip mendukung DP. Pelunasan sisa paling lambat H-3 sebelum Departure. Pembayaran DP agregat yang terverifikasi tepat 50% atau FULL 100% otomatis mengubah Booking menjadi CONFIRMED. Sistem menerima pembayaran secara agregat pada Booking; engineering harus menghitung porsi pembayaran/refund peserta secara deterministik dari komponen harga dan pilihan DP tanpa mengubah provider settlement menjadi pembayaran individual. Kebijakan refund peserta mengikuti acuan Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 termasuk H-0 0%, dihitung dari jumlah yang telah dibayar untuk peserta yang membatalkan. Refund dan forfeiture peserta harus diproses per participant meskipun kewajiban/provider settlement tetap agregat pada Booking. Reschedule satu kali paling lambat H-7 sebelum jadwal awal, gratis, ketersediaan mengikuti Departure, dan harga sama.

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
12. PaymentExceptionReturnPayoutAttempt rows, urut UUID menaik bila transfer RETURN_FUNDS sedang difinalisasi.
13. PaymentExceptionResolution rows yang sudah ada, bila resolusi sedang ditinjau/dikoreksi; row baru bersifat append-only.
14. PaymentSubmission (hanya generic manual-payment extension).
15. PaymentInstruction/provider-reference claim, bila use case memvalidasi atau mengakui instruksi provider.
16. PaymentTransaction, urut UUID menaik bila lebih dari satu.
17. PaymentExceptionApplication rows yang sudah ada bila operasi memeriksa/merekonsiliasi aplikasi receipt.
18. PaymentTransactionParticipantAllocation rows, urut UUID menaik untuk peserta yang terlibat.
19. Refund rows yang sudah ada/akan diubah, urut UUID menaik.
20. RefundPaymentTransactionSource rows terkait, urut UUID menaik.
21. PaymentAllocationAdjustment batch/rows terkait, setelah Refund dan source reservation dikunci.
22. RefundPayoutAttempt lalu RefundPayout rows terkait, urut UUID menaik. Finalisasi payout selalu mengunci Refund lebih dahulu.
23. RefundPayoutException rows terkait, urut UUID menaik; verifikasi duplicate external transfer mengunci Refund → attempt → exception → upload intent/MediaAsset.
24. ReconciliationRecord rows terkait dikunci setelah canonical source row dan dalam urutan UUID menaik; statement-line unique key diklaim pada transaksi yang sama.
25. TripExecution (existing row, atau insert di dalam transaksi start).
26. CrewProfile rows, urut UUID menaik (hanya untuk roster writes yang perlu validasi profile).
27. DepartureCrewRosterEntry rows, urut UUID menaik setelah CrewProfile bila snapshot roster/finalisasi History memerlukannya.
28. DepartureHistoryRecord dan DepartureHistoryParticipant rows.
29. Expense rows untuk void atau pemasangan lampiran, urut UUID menaik; MediaAssetUploadIntent lalu MediaAsset dikunci setelah Expense.
30. FinanceAdjustment original rows untuk reversal, urut UUID menaik. Create adjustment tanpa reversal target tidak mengambil lock sumber operasional.

### 2.3 Urutan lock khusus Legal Hold dan Retention

Retention merupakan lock domain tersendiri dan tidak menambahkan Booking/payment lock ke urutan kanonis umum. Semua jalur Legal Hold dan destructive retention wajib mengikuti urutan berikut:

1. **Lease claim adalah transaksi pendek dan terpisah.** Worker memilih satu RetentionAssignment due dengan `FOR UPDATE SKIP LOCKED`, menaikkan `attempt_count` sebagai fencing generation monotonik, menetapkan `lease_owner` unik untuk eksekusi claim dan `lease_until` berdasarkan database time, lalu commit. Row lock assignment dilepas sebelum worker mengunci RetentionSubject atau melakukan I/O; claim transaction tidak pernah memegang lock domain lain.
2. **Execution transaction dimulai setelah claim commit.** Worker memvalidasi ulang status PROCESSING dan pasangan `lease_owner` + `lease_until` + `attempt_count` claim, lalu mengunci `RetentionSubject` terkait (`FOR UPDATE`).
3. Worker mengunci/membaca seluruh `LegalHoldSubject` untuk retention subject tersebut, lalu `LegalHoldCase` terkait dalam urutan UUID menaik; status OPEN berarti hold aktif. Jika subject memiliki MediaAsset target, MediaAsset dikunci setelah seluruh lock Legal Hold.
4. Worker memvalidasi ulang immutable policy snapshot, due timestamp berbasis database time, typed source pointer, dan status hold. Hold aktif atau status hold tidak dapat diverifikasi menghasilkan no-action/ON_HOLD; tidak ada destructive DB mutation.
5. Setiap perubahan state/progress RetentionAssignment memakai conditional fenced UPDATE yang mensyaratkan status PROCESSING serta `lease_owner`, `lease_until`, dan `attempt_count` masih sama dengan claim yang sedang berjalan. Update dilakukan setelah lock RetentionSubject → LegalHoldSubject → LegalHoldCase (dan MediaAsset bila relevan); mismatch/expired lease berarti worker stale dan seluruh transaksi domain dibatalkan. Tindakan database DELETE/ANONYMIZE, pelepasan typed source pointer, perubahan assignment ke PROPAGATION_PENDING, AuditEvent, dan Outbox intent dilakukan atomik. Tidak ada external I/O saat lock ditahan.
6. Setiap target eksternal memiliki satu OutboxMessage dengan deduplication key deterministik assignment+target dan opaque reference tanpa PII. Consumer wajib mengunci RetentionSubject lalu memeriksa ulang Legal Hold sebelum menghapus/mengubah object/index/cache/archive. Hold yang sudah commit menghentikan target yang belum diproses (Outbox tetap RETRY_WAIT); target yang telah selesai tidak dapat dipulihkan oleh hold yang datang belakangan. Assignment COMPLETED hanya jika semua target PROCESSED dan propagation_completed_count = propagation_target_count.

Pembuatan Legal Hold wajib mengunci semua RetentionSubject target dalam urutan UUID menaik sebelum memasukkan LegalHoldSubject; penutupan Legal Hold wajib mengunci semua RetentionSubject tertaut dalam urutan yang sama, lalu LegalHoldCase, sebelum mengubah status menjadi CLOSED. Dengan demikian worker, create, dan close memakai urutan RetentionSubject → LegalHoldSubject → LegalHoldCase dan tidak membentuk lock inversion. Insert case dan link subject tetap satu transaksi; kegagalan satu subject membatalkan seluruh batch. Untuk hold dengan banyak subject, lock seluruh subject secara terurut sebelum menulis link pertama.

**Titik linearization:** hold yang commit sebelum transaksi destructive DB commit wajib menang dan membatalkan/no-op tindakan database. Hold yang commit setelah destructive DB commit tidak membalikkan perubahan database yang sudah commit, tetapi wajib menghentikan propagation eksternal yang belum berjalan. API/operasional tidak boleh menyatakan data yang sudah dihapus dapat dipulihkan oleh Legal Hold. Assignment baru berstatus COMPLETED hanya setelah seluruh target yang diwajibkan terkonfirmasi; hold selama propagation membuat assignment ON_HOLD dan menyisakan target yang belum diproses.

### 2.4 Module ownership dan command-port transaction

Setiap module hanya menulis tabel milik domainnya. Orchestrator boleh mengoordinasikan beberapa module dalam satu TransactionRunner/connection, tetapi perubahan ke tabel module lain wajib melalui application command port milik module tersebut; query lintas module menggunakan query port/read contract. Jangan menggunakan repository/Prisma model module lain untuk direct table write. Command ports menerima transaction context yang sama sehingga atomicity tidak berubah menjadi beberapa commit. Outbox/event dipakai untuk efek setelah commit seperti payout, notifikasi, dan sinkronisasi resolution.

Konversi PrivateTripOffer adalah satu-satunya alur yang memakai urutan khusus: IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant (untuk verifikasi/revoke grant) → PrivateTripOffer → Departure → PublicCheckoutContext/CheckoutParticipantSlots → Booking → CapacityAllocation → BookingParticipant rows → PaymentObligation. Create/revise/send/supersede/withdraw/accept/decline/expiry dan close Request harus mengunci parent Request terlebih dahulu, lalu grant (bila ada untuk public capability), lalu Offer agar revision mutation, acceptance, expiry, dan closure memiliki urutan konsisten. Admin withdraw memindahkan Offer DRAFT atau SENT ke WITHDRAWN tanpa mengubah snapshot; close/cancel Request juga memindahkan seluruh revision DRAFT/SENT miliknya ke WITHDRAWN dalam transaksi yang sama. Grant Request yang dicabut pada penutupan/konversi harus dikunci setelah parent Request dan sebelum Offer/Departure. Tidak ada alur lain yang boleh mengunci PrivateTripOffer setelah mengunci Departure atau Booking. Dengan demikian tidak terbentuk siklus lock balik antara konversi quotation dan use case Booking lainnya. PublicCheckoutContext dan CheckoutParticipantSlot hanya dikunci saat finalisasi checkout. Tidak ada upload intent identitas atau upload KTP yang mengunci checkout context. Penguncian MediaAssetUploadIntent, MediaAsset, dan resource tujuan mengikuti kontrak Media terpisah serta tidak boleh membalik urutan lock Departure/Booking; cleanup media tidak boleh mengambil lock parent setelah mengunci objek upload.

- Pembatalan dan reschedule membaca departure_id Booking tanpa lock terlebih dahulu, mengunci Departure terkait, lalu Booking, CapacityAllocation, BookingParticipant yang terlibat, dan BookingCancellationRequest sesuai scope/urutan kanonis sebelum memvalidasi ulang departure_id. Jika departure berubah sebelum lock diperoleh, ulangi transaksi secara aman.
- Reschedule membaca Departure asal tanpa lock, lalu mengunci Departure asal dan tujuan dalam urutan UUID menaik, kemudian Booking dan CapacityAllocation; setelah lock diperoleh, validasi ulang `bookings.departure_id` dan allocation ACTIVE agar tidak memakai sumber stale.
- Pengakuan pembayaran Midtrans yang dapat mengubah Booking menjadi CONFIRMED mengklaim provider-event IdempotencyRecord terlebih dahulu, membaca Departure tanpa lock, lalu mengunci Departure → Booking → PaymentObligation → PaymentInstruction/provider-reference claim → PaymentTransaction → PaymentTransactionParticipantAllocation rows dalam urutan peserta yang stabil. PaymentSubmission tidak menjadi source/lock pada NUN V1. Setelah konfirmasi, peserta menjadi eligible untuk manifest berdasarkan Booking dan CapacityAllocation; tidak ada attendance write.
- Konfirmasi Booking, penulisan roster kru Departure, pembaruan jadwal Departure, dan finalisasi history mengunci Departure sebelum row turunan yang berada dalam scope-nya. Konfirmasi Booking tidak mengunci Booking sebelum Departure.
- Departure crew roster writes lock Departure → CrewProfile rows in stable UUID order → roster entry rows. No CrewRole, overlap, buffer, or planned/actual handoff locks exist for SG-004 V1.
- Awal TripExecution mengunci Departure dan membuat TripExecution; proses ini tidak mengunci atau memvalidasi Preparation PRE_TRIP dan tidak menyalin row roster kru.
- History correction setelah finalization mengunci Departure → current history revision → participant snapshots; revision lama tidak diubah.
- Jangan menahan lock sambil menunggu tindakan manusia, provider, atau layanan eksternal.
- Deadlock PostgreSQL tetap mungkin terjadi karena operasi lain; tangani SQLSTATE deadlock dengan retry terbatas pada keseluruhan use case yang idempoten.

### 2.5 Batas waktu dan retry

Transaksi harus singkat. Query yang melakukan scan besar, upload file, pengiriman notifikasi, atau kalkulasi eksternal dikerjakan di luar transaksi. Gunakan batas retry kecil dengan jitter untuk deadlock/serialization failure; jangan retry semua error database. Unique violation yang menunjukkan request duplikat harus dibaca sebagai hasil idempotensi atau konflik domain.

### 2.6 Finance-specific locking dan report snapshot

- Expense void dan attachment claim sama-sama mengunci row Expense terlebih dahulu. Setelah Expense, attachment claim mengunci MediaAssetUploadIntent lalu MediaAsset; void tidak mengambil lock media karena tidak mengubah attachment. Attachment claim hanya boleh berhasil saat Expense masih RECORDED. Jika void telah commit lebih dahulu, claim ditolak; jika claim commit lebih dahulu, void tetap mempertahankan attachment yang sudah terpasang. Tidak ada alur yang mengunci MediaAsset/intent lalu mengambil lock Expense.
- FinanceAdjustment reversal mengunci original FinanceAdjustment row sebelum memeriksa ulang eligibility/reversal target dan memasukkan reversal. UNIQUE partial index tetap menjadi guard terakhir terhadap reversal kedua; konflik concurrent dipetakan ke hasil domain yang deterministik. Tidak ada lock pada referenced operational source karena pointer tersebut bukan write-through FK.
- Overview dan export report yang membutuhkan satu keadaan lintas-query harus membaca dalam satu transaksi read-only `REPEATABLE READ`. Snapshot PostgreSQL pertama menjadi batas konsistensi; `data_as_of` diambil dari database pada awal transaksi/snapshot dan disimpan bersama hasil export. Jangan memakai beberapa query `READ COMMITTED` terpisah lalu mengklaim satu snapshot konsisten. Transaksi report tidak mengambil row lock dan tidak menahan transaksi selama storage I/O. Expense void yang commit sebelum snapshot terlihat VOIDED; void yang commit setelah snapshot tidak mengubah hasil snapshot tersebut. Overview yang menjalankan satu query atomik boleh memakai statement snapshot tunggal.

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
- Pengiriman PaymentSubmission (generic manual-payment extension; tidak tersedia pada NUN V1 Midtrans).
- Verifikasi PaymentSubmission (generic manual-payment extension; tidak tersedia pada NUN V1 Midtrans).
- Webhook provider pembayaran.
- Pembatalan Booking.
- Pelepasan CapacityAllocation.
- Reschedule Booking.
- Expiry worker.
- Pemrosesan Outbox dan notifikasi.

Daftar di atas memuat use case inti dan bukan allowlist tertutup. Seluruh mutasi Admin yang pada API V1 summary/kontrak domain ditandai `Wajib` atau mewajibkan `Idempotency-Key` juga harus mengikuti kontrak key §3.1, meskipun tidak diulang satu per satu pada daftar ini. Kontrak endpoint tetap menjadi sumber eksplisit header/key per route; tidak boleh ada detail route yang menghilangkan key ketika API summary menyatakan Wajib. Worker/Outbox consumer harus memakai deduplication identity deterministik dan memvalidasi ulang guard domain sebelum side effect.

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

> Detail checkout, data peserta, akses Booker, transaksi, dan kriteria penerimaan: [Desain SG-001 V1](../implementation/booking-public-checkout-design.md). Checkout context dan slot peserta adalah state intake sementara; tidak ada upload foto KTP.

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

**Re-scope SG-001 — direct participant checkout:** seluruh data peserta dikumpulkan pada form per orang di halaman checkout website publik. Checkout mengirim `participants[]`; satu Booker dapat mengisi seluruhnya dan mengirim satu Booker-level attestation. Backend membuat satu BookingParticipant per orang dalam transaksi Booking dan menyimpan slot ID yang sesuai. Tidak ada akun pelanggan, participant-intake token, invitation link, delivery channel, OTP, expiry, atau reissue. Backend menggunakan anonymous checkout context + participant slots untuk menjaga konsistensi slot peserta; tidak ada temporary upload KTP atau RestrictedEvidenceRecord KTP. `BookingParticipant.full_name` NOT NULL memastikan Booking tidak dibuat dengan placeholder kosong. M1A pada `main` telah menghapus persistence dan deferred guard upload KTP lama; tidak diperlukan migration cleanup tambahan sebelum runtime checkout diaktifkan. Kontrak payload/alur berada pada [API Booking & Payment](../api/api-contracts-booking-payment-v1.md) dan [Restricted Evidence dan Checkout Upload Contract](../implementation/identity-security-implementation-specification.md).

Jika langkah apa pun gagal, rollback juga mengembalikan counter kapasitas. Checkout Booking tidak mengunggah dokumen identitas dan tidak melakukan klaim Restricted Evidence. Unggahan media lain—seperti konten CMS/Katalog, bukti payout refund manual, dan lampiran Finance—mengikuti lifecycle Media terpisah. Bukti pembayaran manual hanya merupakan generic extension untuk instalasi lain dan tidak digunakan pada NUN V1 Midtrans; verifikasi object/scanner dan claim asset tidak menjadi bagian dari transaksi finalisasi checkout identitas. Implementasi boleh mengalokasikan counter sebelum insert Booking atau setelah insert Booking, selama semua perubahan checkout berada dalam satu transaksi dan urutan lock konsisten.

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

### 6.3 Imutabilitas jumlah peserta setelah Booking dibuat

NUN ADVENTURE V1 tidak mendukung penambahan, penggantian, atau penghapusan peserta setelah Booking dibuat. `Booking.participant_count` dan snapshot `CapacityAllocation.participant_count` tetap mencatat jumlah saat checkout/Offer acceptance; perubahan status peserta menjadi CANCELLED/FORFEITED tidak mengubah keduanya dan tidak otomatis mengubah `capacity_units` maupun counter Departure. Tidak ada transfer slot kepada peserta lain.

Jika kebutuhan operasional mengharuskan perubahan unit kapasitas yang ditahan, tindakan itu merupakan use case Admin Scheduling terpisah: wajib authorization, reason, optimistic concurrency, idempotency, audit, lock Departure → Booking → CapacityAllocation, conditional counter update, dan perubahan counter/ledger dalam satu transaksi. Aksi tersebut tidak menambah/mengganti BookingParticipant dan tidak menulis ulang snapshot participant_count. Perubahan peserta di luar lifecycle cancellation/forfeiture bukan bagian V1.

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

Untuk rencana DP, API hanya menerima `paymentPlan=FULL` atau `paymentPlan=DEPOSIT_AND_BALANCE`; client tidak mengirim `depositPercentage`/`deposit_amount`. Backend menghitung DP tepat 50%. M1B pada PR #128 telah mengganti CHECK legacy menjadi invariant `deposit_amount = ROUND(amount_due * 0.50, 2)` untuk DEPOSIT_AND_BALANCE; tidak diperlukan migration DP tambahan. BALANCE adalah collectibleBalance peserta ACTIVE; tanpa perubahan lifecycle peserta nilainya sama dengan `amount_due - deposit_amount`. Semua nilai menggunakan mata uang yang sama. Alokasi peserta menggunakan satuan minor mata uang. Komponen yang secara eksplisit melekat pada peserta dialokasikan langsung; komponen bersama pada tingkat Booking (misalnya add-on rombongan) dibagi proporsional terhadap subtotal peserta sebelum pembulatan. Untuk setiap transaksi agregat yang diakui, sistem menghitung porsi setiap peserta dari komponen harga peserta dan tahap pembayaran terkait; sisa pembulatan dibagikan dengan metode largest-remainder dan tie-breaker berdasarkan urutan stabil `BookingParticipant.id`. Jumlah alokasi wajib sama persis dengan nominal transaksi agregat. Setiap alokasi menyimpan referensi transaksi sumber, peserta, tahap, nominal, mata uang, algoritme/versi, dan waktu pencatatan. Koreksi alokasi hanya melalui batch adjustment append-only yang memindahkan nominal antar peserta pada transaksi yang sama; jumlah seluruh delta per batch wajib nol, minimal dua peserta berbeda, dan saldo net setiap peserta tidak boleh negatif. Setelah seluruh adjustment yang telah commit diperhitungkan, net allocation peserta pada transaksi sumber juga tidak boleh turun di bawah jumlah source_amount yang telah dikomitmenkan oleh Refund berstatus REQUESTED, APPROVED, PROCESSING, atau PAID. Adjustment yang akan mengurangi backing amount di bawah komitmen refund ditolak. Batch memerlukan source reference, alasan, permission, fresh step-up, idempotency, dan audit; ledger sumber tidak diubah. Underpayment/overpayment yang belum diakui tidak masuk ledger; dana tersebut dicatat sebagai exception/unapplied receipt sampai Admin menyelesaikan rekonsiliasi terotorisasi.

### 7.2 Generic manual-payment extension (tidak digunakan NUN V1)

PaymentSubmission dan PaymentVerification tetap dapat dipakai oleh instalasi Core lain yang secara eksplisit memilih pembayaran manual. Capability ini tidak diaktifkan untuk NUN V1 Midtrans: tidak ada endpoint customer proof upload, MediaAsset PAYMENT_PROOF, atau Admin submission verification. Jangan membangun alur ini untuk NUN V1.

### 7.3 Pengakuan otomatis Midtrans

Dalam satu transaksi setelah callback/status Midtrans tervalidasi:
1. Klaim IdempotencyRecord/provider-event key; signature/authenticity dan provider reference harus sudah diverifikasi sebelum transaksi bisnis.
2. Baca departure_id Booking tanpa lock; kunci Departure, lalu Booking dan validasi ulang relasinya.
3. Kunci PaymentObligation dan PaymentInstruction/provider-reference claim; validasi order/reference, stage, amount, currency, provider status sukses, dan timestamp transaksi.
4. Pastikan tidak ada PaymentTransaction yang sudah diakui untuk obligation/stage dan provider transaction reference belum pernah digunakan.
5. Buat PaymentTransaction tanpa PaymentSubmission/PaymentVerification; buat PaymentTransactionParticipantAllocation immutable dan pastikan totalnya sama dengan nominal transaksi.
6. Hitung ulang PaymentObligation dan paid-share peserta; terapkan Booking transition yang diizinkan hanya dari fakta provider tervalidasi.
7. Simpan transaction, allocation, obligation/Booking state, idempotency result, AuditEvent, dan Outbox atomik. Provider API, notification, dan external I/O tidak dipanggil saat lock ditahan.

Callback tidak valid hanya menghasilkan security event dan tidak pernah membuat PaymentException receipt. Handler notification memvalidasi Signature Secret Key Midtrans, merchant/environment, signature dengan constant-time comparison, order_id/transaction_id, status code, gross amount, currency, payment type, transaction/fraud status, dan timestamp yang relevan sebelum durable acceptance. Signature Secret Key disimpan pada secret manager; rotasi credential menggunakan overlap terkontrol dan revoke secret lama setelah traffic terverifikasi memakai secret baru. Jangan menyimpan secret atau raw notification body; simpan normalized allowlist, payload digest, correlation/event reference, dan hasil validasi.

Notification endpoint hanya HTTPS dan tidak boleh redirect. Handler mengembalikan 2xx hanya setelah event tervalidasi berhasil disimpan durable ke provider inbox/idempotency claim; target respons di bawah 5 detik. Kegagalan durable write menghasilkan non-2xx agar Midtrans dapat retry. Worker bisnis melanjutkan pemrosesan dengan idempotency yang sama; duplicate identik di-ACK tanpa side effect, sedangkan collision event/reference dengan isi berbeda dikarantina dan diaudit. Event key tidak boleh menggunakan received-at time. Provider event/reference dan transaction ID memiliki unique guard.

State provider bersifat monotonic terhadap fakta sukses: callback PENDING/EXPIRE/CANCEL/DENY yang terlambat tidak boleh menurunkan SETTLEMENT/CAPTURE yang sudah diakui. Callback out-of-order/ambigu memicu Get Status API server-to-server; hasilnya harus dicocokkan kembali dengan merchant/environment, order/transaction ID, nominal, currency, payment method dan PaymentInstruction sebelum keputusan bisnis. Rekonsiliasi terjadwal untuk pending/uncertain/missing callback memakai internal workload atau Admin operation terbatas dengan permission, reason, idempotency, audit, provider rate limit dan backoff. Tidak ada public endpoint untuk memaksa paid. Simpan provider transaction time dan settlement time secara terpisah; PaymentTransaction.received_at merepresentasikan waktu provider yang menyatakan dana sukses/settled (settlement time bila tersedia), bukan waktu webhook diterima atau waktu transaksi dimulai.

Callback yang signature-nya tidak valid hanya menghasilkan security event. Provider event yang sah tetapi tidak dapat diakui karena mismatch, pembayaran terlambat, status belum final, atau Booking terminal masuk PaymentException/reconciliation dan tidak mengaktifkan Booking/kapasitas otomatis.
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
- Receipt exception dapat diterapkan ke tahap melalui `PaymentExceptionApplication` setelah total receipt yang dipilih tepat memenuhi nominal tahap yang sah dan seluruh kondisi Booking/kapasitas terpenuhi. `PaymentExceptionResolution` RETURN_FUNDS hanya difinalisasi setelah transfer benar-benar berhasil; row tersebut menjadi canonical cash-out fact dengan resolved_amount, currency, payout_reference, proof, resolved_at, reason, dan actor. Percobaan transfer sebelum sukses dicatat terpisah sebagai append-only `PaymentExceptionReturnPayoutAttempt`; PENDING/UNKNOWN/FAILED attempt bukan cash-out. Admin dapat menandai PENDING menjadi UNKNOWN dengan reason, fresh step-up, dan Idempotency-Key saat hasil eksternal belum dapat dipastikan; UNKNOWN menahan retry sampai hasil diverifikasi menjadi SUCCEEDED atau FAILED. Proof `REFUND_PROOF` diunggah melalui `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` dan wajib terikat pada payout attempt yang dimiliki exception yang sama. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent harus atomik; CLOSE_DUPLICATE/CLOSE_INVALID hanya menutup receipt tanpa mengalokasikan atau mengembalikan dana. Semua tindakan memerlukan Admin berizin, step-up, alasan, sumber bukti, idempotency, dan audit.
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
V1 tidak menyediakan public refund request form. Pelanggan menghubungi Admin melalui kanal resmi (telepon/WhatsApp); Admin mencatat permintaan dan alasan di Dashboard. Backend membuat `RefundPolicyCalculationSnapshot` immutable per peserta dan menghitung `requested_amount` dari policy version, `paid_share_amount`, dan persentase policy; nominal tidak dikirim/ditentukan pelanggan atau Admin. `days_before_departure` adalah selisih tanggal kalender lokal `DATE(departure_at AT TIME ZONE policy_timezone) - DATE(cancellation_effective_at AT TIME ZONE policy_timezone)`; H-0 berarti kedua tanggal lokal sama. `eligible_amount = ROUND(paid_share_amount * refund_percentage / 100, 2)` memakai PostgreSQL NUMERIC rounding ke dua desimal (nilai positif tepat setengah dibulatkan menjauh dari nol). Admin hanya dapat menyetujui tepat nominal hasil perhitungan atau menolak permintaan. Status PAID hanya ditetapkan setelah satu RefundPayout sukses dengan amount tepat sama dengan approved_amount, payout_reference, dan proof_media_asset_id tersedia; UNIQUE (refund_id) membatasi satu payout sukses, sedangkan retry gagal dicatat pada RefundPayoutAttempt.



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
- Kebijakan pembatalan peserta telah dikonfirmasi: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 termasuk H-0 refund 0% dari nominal yang telah dibayar untuk peserta terkait; reschedule satu kali minimal H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan. Backend menghitung nominal eligible dari snapshot; Admin hanya approve seluruh nominal hasil perhitungan atau reject. Pada rentang 0%, tidak dibuat Refund dengan nominal nol.
- Pembatalan peserta dan pembatalan oleh NUN adalah aggregate/proses terpisah. Pembatalan Departure oleh NUN memberi setiap Booking terdampak pilihan refund 100% atau reschedule ke tanggal lain tanpa biaya tambahan.
- Checkout berbayar production baru boleh dibuat setelah kebijakan refund resmi dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot. Booking legacy yang tidak memiliki snapshot kebijakan tidak boleh diberi angka rekaan; kasusnya ditangani melalui review/manual sesuai keputusan yang tercatat dan audit.
- Kebijakan yang diubah berlaku ke Booking baru sesuai effective period; jangan mengubah snapshot Booking lama.

### 8.3 Persetujuan dan payout refund

Refund memiliki lifecycle tersendiri: REQUESTED → APPROVED/REJECTED → PROCESSING → PAID atau CANCELLED sesuai kebijakan final. Kegagalan transfer adalah status attempt, bukan kegagalan terminal kewajiban Refund. Timeout/hasil provider yang tidak pasti menjadi attempt UNKNOWN (bukan FAILED); selama UNKNOWN, Refund tetap PROCESSING dan attempt baru dilarang sampai status eksternal direkonsiliasi menjadi SUCCEEDED atau FAILED.

Saat menyetujui:
1. Semua operasi yang membuat/mengubah komitmen refund atau backing allocation memakai satu lock order: PaymentObligation → seluruh PaymentTransaction sumber (UUID menaik) → seluruh PaymentTransactionParticipantAllocation terkait (UUID menaik) → seluruh Refund yang sudah/akan memakai allocation tersebut (UUID menaik) → RefundPaymentTransactionSource rows (UUID menaik) → PaymentAllocationAdjustment batch/rows. Untuk cancellation, Departure dan Booking dikunci lebih dahulu sebelum urutan payment ini. Lock set harus mencakup seluruh Refund REQUESTED/APPROVED/PROCESSING/PAID yang menunjuk allocation sumber, bukan hanya Refund yang sedang diproses.
2. Setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama; transaksi milik peserta lain tidak boleh menjadi sumber Refund. Saat Refund REQUESTED dibuat, `refund_payment_transaction_sources` mengikat source_amount per transaksi dan menjadi reservation/commitment terhadap refundable share; total source_amount per Refund harus sama dengan nominal eligible `requested_amount` hasil policy snapshot. Saat APPROVED, `approved_amount` wajib sama persis dengan `requested_amount`; Admin tidak dapat menurunkan/menaikkan nominal atau membuat amendment discretionary. Koreksi hanya melalui pembatalan/penolakan dan evaluasi ulang policy/sumber melalui use case terotorisasi.
3. Hitung source commitment seluruh Refund berstatus REQUESTED, APPROVED, PROCESSING, PAID, termasuk Refund yang dibuat bersamaan; REJECTED/CANCELLED tidak lagi mengunci refundable ceiling setelah terminal transition commit.
4. Pastikan total source commitment seluruh Refund aktif tidak melebihi total pembayaran bersih PaymentObligation maupun paid-share peserta; source_amount per transaksi tidak melebihi net allocation peserta setelah seluruh adjustment. Perhitungan dilakukan dari ledger sumber dan reservation aktif, bukan hanya approved_amount.
5. Pastikan `approved_amount = requested_amount` saat APPROVED dan mata uang cocok. `requested_amount` adalah nominal hasil perhitungan server, bukan input bebas; jika policy menghasilkan 0%, tidak dibuat Refund.
6. Simpan aktor, alasan, nominal hasil policy, versi snapshot, dan status keputusan. APPROVED menetapkan `approved_amount` sama dengan `requested_amount`; REJECTED tidak menghasilkan payout.

Refund baru PAID setelah tepat satu `RefundPayout` sukses dengan amount sama persis dengan `approved_amount`, `payout_reference`, dan `proof_media_asset_id` tercatat. Finalisasi payout attempt mengunci Refund lalu attempt (dan tidak mengubah source reservation); hanya satu attempt PENDING/UNKNOWN boleh aktif per Refund. Attempt UNKNOWN menahan retry sampai hasil transfer dipastikan. Admin dapat menandai UNKNOWN dengan reason/idempotency; status hanya berubah menjadi SUCCEEDED, FAILED, atau EXTERNAL_DUPLICATE setelah verifikasi eksternal. Retry hanya dibuat setelah attempt sebelumnya FAILED. Satu unique RefundPayout per refund_id adalah pertahanan database terakhir. Dua transfer eksternal yang sama-sama berhasil karena race tetap hanya menghasilkan satu RefundPayout canonical. Transfer tambahan yang diverifikasi dicatat sebagai RefundPayoutException append-only, dan attempt terkait menjadi EXTERNAL_DUPLICATE; exception VERIFIED adalah typed cash-out source terpisah, tidak mengubah Refund PAID atau membuat payout kedua. Bukti REFUND_PROOF, external reference, waktu, reason, actor, verifikasi bank/provider, dan AuditEvent wajib; Finance merekonsiliasinya sebagai exceptional refund cash-out. Schema `main` telah menegakkan UNIQUE (`refund_id`) pada `refund_payouts` melalui M1D; M3B2 menegakkan UNKNOWN → EXTERNAL_DUPLICATE hanya setelah RefundPayoutException VERIFIED; kegagalan/retry tetap dicatat sebagai `RefundPayoutAttempt` dan tidak dihitung sebagai uang keluar. Finance mengakui fakta refund selesai; perubahan status Booking tidak menulis ulang transaksi pembayaran.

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
| Dua callback/provider event pembayaran yang sama diterima bersamaan | Satu pengakuan dan satu PaymentTransaction saja |
| PaymentException receipt ditolak/tidak dapat diterapkan | Tidak ada PaymentTransaction; receipt dan resolusinya tetap tercatat |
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
3. Dua callback/provider event berbeda mencoba memenuhi tahap pembayaran yang sama; hanya satu transaksi tahap yang dapat diakui.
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
8. API-ACCESS-001: persistence `PublicBookingAccessGrant` telah tersedia pada `main` melalui M2A, terpisah dari `PublicCheckoutContext`; runtime cookie/route, expiry/revocation, security, dan E2E masih harus diverifikasi. Ini blocker engineering.
9. API-ACCESS-002: persistence `PublicPrivateTripRequestAccessGrant` telah tersedia pada `main` melalui M2A; runtime cookie/public read Request/Offer, accept/decline, expiry/revocation, security, dan E2E masih harus diverifikasi. Tidak ada akun pelanggan, OTP, magic link, atau participant-intake link.
10. PAY-EXCEPTION-001: schema/migration dan backend lifecycle `PaymentException`, `PaymentExceptionApplication`, `PaymentExceptionResolution`, `PaymentExceptionReturnPayoutAttempt`, rekonsiliasi receipt, serta typed proof target telah tersedia pada `main` melalui M3B/M3B2. Media upload completion/scanning lokal untuk proof masih berada pada PR #137; provider integration, end-to-end proof flow, locking, dan deployment evidence tetap harus diverifikasi.
11. Refund/forfeiture berlaku per peserta sedangkan PaymentObligation dan settlement provider tetap agregat per Booking. Ledger atribusi internal immutable dari price snapshot dan transaksi agregat telah tersedia pada schema/migration `main` melalui M3A, termasuk largest-remainder, ceiling refund, adjustment append-only, dan sumber DP/BALANCE. Runtime orchestration, locking, dan pengujian lintas alur tetap harus diverifikasi. Ledger tidak menyatakan atau menebak siapa pengirim dana.
12. NUN V1 tidak mengunggah foto KTP. M1A pada PR #128 telah menghapus TemporaryRestrictedUpload dan guard KTP_FRONT dari schema/migration `main`; checkout memakai NIK teks terenkripsi dan alamat terdaftar.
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
- Finance read models must expose distinct measures: Booking value, recognized incoming PaymentTransaction amount, successful RefundPayout amount, VERIFIED RefundPayoutException amount (exceptional refund cash-out), successful PaymentException RETURN_FUNDS amount, unresolved PaymentException receipt, and reconciliation status/difference. Exception-return outflow is sourced only from finalized RETURN_FUNDS resolutions after successful transfer; exceptional refund cash-out is sourced only from VERIFIED RefundPayoutException; pending/rejected exceptions and pending/failed/unknown payout attempts are excluded. Never derive cash from Booking value, submissions, payout attempts, exception receipts already applied, or reconciliation rows.

### 17.2 Deterministic source and statement-line identity

Each reconciliation row must identify exactly one canonical source:
- `source_type=PAYMENT_TRANSACTION` with exactly one `payment_transaction_id`; or
- `source_type=REFUND_PAYOUT` with exactly one `refund_payout_id`; or
- `source_type=REFUND_PAYOUT_EXCEPTION` with exactly one `refund_payout_exception_id` referencing a VERIFIED RefundPayoutException; or
- `source_type=PAYMENT_EXCEPTION_RETURN` with exactly one `payment_exception_resolution_id` referencing a finalized RETURN_FUNDS resolution.

The database target uses typed nullable FKs plus a CHECK enforcing exactly one matching source type/FK pair. The immutable source identity is the typed pair (source_type, source UUID); no caller-supplied free-form source ID is authoritative. The source currency is inherited and must match the statement line currency. The target typed FK/CHECK set is exactly one of `payment_transaction_id`, `refund_payout_id`, `refund_payout_exception_id`, or `payment_exception_resolution_id`, paired with the matching source_type.

Each imported/entered bank or provider statement line has a stable tuple `(statement_provider, settlement_account_reference, statement_line_reference)`. It is unique within the installation and cannot be attached to a second ReconciliationRecord. Admin-created reconciliation requires a non-empty `reference_note` carrying the reason/evidence reference. The only V1 omission path is an internal `SYSTEM_IMPORT` workload command (never an HTTP/Admin caller) that records `creation_channel`, `import_batch_reference`, `import_row_reference`, `import_payload_hash`, and `created_by_workload_id`; `idempotency_record_id` remains mandatory for both channels. Admin rows require a user actor and no import provenance; system-import rows require workload identity and complete import provenance and have no user actor. Replay of the same tuple and same canonical payload returns the first record; same tuple with different payload is a conflict. One statement line may match at most one canonical source; one source may have multiple partial statement matches only when cumulative reconciled amount remains within its amount and each statement line is distinct.

### 17.3 Atomic reconciliation behavior

- Lock the canonical source row before checking status, amount, and currency; for PaymentTransaction lock the transaction, for RefundPayout lock the successful payout row, for REFUND_PAYOUT_EXCEPTION lock the VERIFIED exception row, and for PAYMENT_EXCEPTION_RETURN lock the finalized RETURN_FUNDS resolution row. Claim the statement-line unique key in the same transaction.
- Only committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, and finalized PaymentExceptionResolution RETURN_FUNDS rows are eligible. Failed/pending/unknown/EXTERNAL_DUPLICATE RefundPayoutAttempt without a VERIFIED exception, pending/rejected RefundPayoutException, PaymentExceptionReturnPayoutAttempt PENDING/FAILED, unresolved PaymentException, PaymentSubmission, or arbitrary provider event cannot be selected as a source.
- `reconciled_amount > 0`; cumulative matches for a source cannot exceed its canonical amount; exception-return source ceiling uses finalized resolution resolved_amount. Partial matches remain partial and do not change source state. An unmatched/duplicate/mismatch statement line creates a discrepancy/audit finding only; it does not create a financial fact.
- A correction never edits/deletes a prior reconciliation match. V1 unmatch is a **full reversal only**: append exactly one `ReconciliationReversal` for the original match, equal to its full `reconciled_amount`, with actor, reason, evidence reference, idempotency, and AuditEvent. Partial reversal is not supported; if the amount/source mapping must change, fully reverse the old match and create a new match using a **new statement-line identity**. The original provider/account/line tuple remains permanently reserved and is never reused, even after reversal. Net matched amount for source-ceiling checks is the sum of unreversed matches; reversal and source ceiling are serialized under the same source-row lock. Reversal lock order is canonical source row first, then original ReconciliationRecord row; no provider I/O occurs while either lock is held.
- Admin resolution of a discrepancy is a separate authorized use case with source/statement locks, reason, step-up where policy requires, idempotency, and audit. It may create the appropriate source-domain fact only through the owning Payment/Refund/PaymentException use case; reconciliation itself cannot do so.
- PaymentException RETURN_FUNDS is a distinct outgoing cash-out fact represented only by a finalized PaymentExceptionResolution after a successful PaymentExceptionReturnPayoutAttempt. It is reported separately from RefundPayout and must not be inferred from a reconciliation row.


## 18. Finance reporting, Expense lifecycle, and FinanceAdjustment boundaries

### 18.1 Finance overview and report metric contract

Finance overview is a set of separately labelled operational measures, not one additive "total revenue/cash" number. Every metric is calculated in the source currency and grouped by currency; do not sum unlike currencies or apply an implicit FX rate.

| Metric | Canonical source and date basis | Calculation / exclusions |
|---|---|---|
| Booking value | Booking; `Booking.created_at` | Sum the Booking price snapshot for the selected Booking statuses. It is booked commercial value, not recognized revenue or received cash. Always show status scope. |
| Recognized inflow | committed `PaymentTransaction`; `received_at` | Sum amount once per PaymentTransaction. Exclude PaymentSubmission, PaymentException receipts, provider events, and reconciliation rows. |
| Recognized refund outflow | successful `RefundPayout`; `paid_at` | Sum amount once per successful immutable payout and at most one per Refund. Exclude Refund requests/approved amounts and all non-successful `RefundPayoutAttempt` states (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE). |
| Exceptional refund cash-out | `RefundPayoutException` with status VERIFIED; `transferred_at` | Sum verified additional external transfers separately from recognized refund outflow; PENDING_REVIEW/REJECTED exceptions and attempt rows are excluded. |
| PaymentException return cash-out | finalized `PaymentExceptionResolution` with `resolution_code=RETURN_FUNDS`; `resolved_at` | Sum only after transfer success and required proof/reference are persisted. Exclude PENDING/FAILED return attempts. |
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
- An attachment remains purpose-bound to the exact Expense, RESTRICTED, and accessible only through the separately authorized attachment-read flow. Upload-intent claim locks Expense → intent → MediaAsset and requires Expense RECORDED; void locks the same Expense first. Thus a concurrent claim either commits before void and remains bound, or loses to void and is rejected. Voiding does not reassign, detach, or publicly expose the attachment; separately authorized binary read remains available for audit while the asset is retained.

### 18.3 FinanceAdjustment — reporting-only, signed, append-only

- FinanceAdjustment is a manual operational reporting annotation/correction only. It is not a payment, refund, expense, receivable, journal entry, or cash fact. It cannot create, mutate, or reverse Booking, PaymentTransaction, Refund, RefundPayout, Expense, PaymentException, or ReconciliationRecord.
- `amount` is signed and non-zero; positive/negative values are allowed to represent the direction of the reporting correction. Keep currency explicit. Each row requires a reason and actor and is immutable after creation. `reference_type/reference_id` is a validated, non-FK reference to the affected operational context; it does not grant write authority over that source.
- A reversal is a new FinanceAdjustment row linked by `reversal_of_adjustment_id`, with exactly the opposite amount, same currency, and same reference target as the original. Only one reversal per original is allowed. The command locks the original row, revalidates that it is not itself a reversal and has no existing reversal, then inserts the new row and AuditEvent atomically; a unique partial index is the final concurrency guard. Create and reversal both require Idempotency-Key. No UPDATE/DELETE or silent overwrite.
- FinanceAdjustment contributes only to the separately labelled Finance adjustments measure. It is never added into recognized cash, refund outflow, expenses, Booking value, or outstanding obligations. If a future requirement needs an actual cash correction, it must use a canonical Payment/Refund/PaymentException source-domain use case, not FinanceAdjustment.

### 18.4 Reporting and export controls

- Report keys and filter fields are allowlisted; callers cannot choose arbitrary model/table/column names or supply raw query fragments.
- Report/export uses the same source scopes and metric definitions as overview. Multi-query report generation uses one read-only PostgreSQL REPEATABLE READ snapshot and records database `data_as_of` at snapshot start; voids committed after that point are intentionally absent from that export, while voids committed before it are visible. Each export is tracked by a persisted FinanceReportExportJob containing immutable actor/requester and tenant/resource scope, report key, normalized filters, currency/date-basis and metric-definition snapshots, format, status, worker attempt/lease metadata, row count, generation/data-as-of timestamps, private storage key/checksum, idempotency reference, created/completed/expiry timestamps, and AuditEvent. Generation uses a consistent database snapshot and records `data_as_of`; output is written to private encrypted storage under an opaque, immutable object key. No public URL or signed URL is persisted. The worker claims QUEUED/eligible retry jobs with a database-time lease, releases DB locks before storage/query I/O, and completes only with a matching lease fencing token; stale workers cannot publish or overwrite a newer artifact. Failed/partial artifacts are never downloadable and are cleaned up idempotently. Download rechecks exact permission, fresh step-up, requester ownership, tenant/resource scope, SUCCEEDED status, and database-time expiry in the same audited authorization boundary before issuing a short-lived URL. URL TTL must not exceed the configured short TTL or remaining job lifetime; no URL is issued if expiry is imminent. V1 download is requester-only (no implicit shared/team access); delegation requires a separately defined permission/scope contract. Expired jobs become EXPIRED and private artifacts are deleted idempotently; a cleanup failure is retried/alerted and never extends download eligibility. Exported data is minimized: no NIK/full participant identity, contact details beyond explicitly approved masked fields, or evidence binary by default.
- Replaying an export request with the same idempotency scope returns the original job; changed filters under the same key conflict. Download is separately authorized and audited. Step-up/approval applies according to sensitivity policy.

### 19. Finance evidence archive and retention handoff

Finance evidence binary lifecycle is separate from the immutable financial fact lifecycle. RefundPayout.proof_media_asset_id, RefundPayoutException.proof_media_asset_id, PaymentExceptionResolution.proof_media_asset_id, and Expense.attachment_media_asset_id remain attached to the original MediaAsset row. Retention never nulls these source FKs and never deletes or rewrites PaymentTransaction, Refund, RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense, FinanceAdjustment, ReconciliationRecord, or immutable Departure History.

When a trusted source policy and lifecycle eligibility event are approved, a retention workflow may copy the exact pinned MediaAsset object version to a private encrypted archive. The archive is eligible only after independent verification of archive object version, SHA-256 checksum, byte length, MIME type, encryption-key reference, and successful read-back. An append-only typed source map must enumerate every live Finance FK consumer; the mapped set must equal the database-discovered source-reference set. The archive is resolved from the retained MediaAsset ID; the MediaAsset row remains as a non-deliverable tombstone after original binary deletion. No public URL or default Finance export includes the binary.

The worker performs external copy/verification without DB locks, then reacquires the retention lock order (RetentionSubject → LegalHoldSubject → LegalHoldCase) and rechecks holds, source references, pinned version, and assignment provenance. A hold or uncertainty preserves both copies and prevents RetentionSubject pointer detachment and original-object deletion. Before each destructive storage target, recheck Legal Hold and archive integrity. Finance source FKs remain untouched regardless of outcome. Without approved source policy, trusted lifecycle event, complete typed source mapping, or verified archive, Finance evidence remains no-action/quarantine; no duration or legal basis is inferred.


### 20. Archive-backed Finance evidence read

Finance proof reads remain source-owned, not archive-owned. The caller must use the existing permission and source scope for RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, or Expense. The service resolves the source MediaAsset ID and selects the live pinned object or VERIFIED FinanceEvidenceArchive internally. All binary reads require fresh MFA step-up, explicit purpose/reason, and AuditEvent; Expense attachment binary read follows the same requirement. A missing/unverified/mismatched archive or tombstoned MediaAsset without VERIFIED archive fails closed. No client-facing archive endpoint, storage key, archive locator, permanent URL, or generic archive permission is introduced. Metadata and Finance report/export responses remain binary-free. The source row, source FK, and financial facts are read-only during proof access.

### 21. Archive generation and source-association concurrency

Each MediaAsset source version may have multiple immutable FinanceEvidenceArchive generations; no generation is overwritten. A higher generation is a separately audited replacement/correction, and proof resolution selects the highest VERIFIED generation matching the immutable pinned source object version. VERIFIED and QUARANTINED generations are terminal. The typed archive-source map is immutable per generation and must exactly represent all live Finance source FK consumers, with every typed source pointer proven to reference the same MediaAsset.

All writers that associate Finance evidence must lock the MediaAsset row FOR UPDATE before committing the source FK and reject a deletion reservation or storage tombstone. They acquire their existing aggregate locks first (e.g. Expense then upload intent then MediaAsset). After acquiring RetentionSubject → LegalHoldSubject → LegalHoldCase, the archive worker locks MediaAsset only for source-association serialization, snapshots committed source references and writes the complete generation map plus delete reservation atomically, then commits before external I/O. It never locks Finance source aggregate rows or UploadIntent, avoiding lock-order inversion. A writer that commits before the worker lock is included; one that waits behind the reservation is rejected. An unlocked preflight or deferred completeness query without this shared lock is not sufficient.


## 22. Unified MediaAsset lifecycle and destructive boundary

The canonical upload-intent lock order is domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset. Upload completion pins the exact provider version and moves AUTHORIZED → UPLOADED under intent and MediaAsset locks. Claim locks owner aggregate → intent → MediaAsset and atomically attaches the source + changes UPLOADED → CLAIMED after CLEAN/purpose/resource checks. Revoke/expiry uses intent → MediaAsset and cannot reverse CLAIMED. CMS/Catalog association without an upload intent locks owning aggregate/revision → MediaAsset. All association/claim paths reject asset-wide storage_delete_reserved_at, storage_delete_started_at, or storage_deleted_at.

SG-008 orphan cleanup acquires applicable hold locks first (RetentionSubject → LegalHoldSubject → LegalHoldCase), then MediaAssetUploadIntent → MediaAsset. It atomically reserves intent DELETING/delete_reserved_at, MediaAsset.storage_delete_reserved_at, and Outbox before external I/O; it never locks source aggregate/association rows. Finance archive retention uses RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset and never locks Finance source aggregates or UploadIntent. Hold creation/release uses the same RetentionSubject/LegalHoldSubject/LegalHoldCase/MediaAsset order. Missing or ambiguous legacy hold mapping is quarantine/no-action.

The asset-wide reservation is irreversible after commit. Before the first destructive provider request, the worker performs a final serialized Legal Hold, source-map, dependency, exact-version, and Outbox-lease check, then sets storage_delete_started_at. A hold committed before this boundary blocks deletion. A hold observed after archive copy but before this boundary preserves source + archive and moves retention ON_HOLD. A later hold preserves the verified archive and all remaining copies and blocks subsequent destructive targets. No DB lock is held during external I/O. Ambiguous provider outcomes retain reservation and retry the same exact version. Only provider-confirmed exact-version absence permits storage_deleted_at/DELETED. Reservation/start markers are never cleared by retry, cancellation, or restore; a pre-reservation cancellation may revoke the candidate without a latch.


## 23. MediaAsset API gate and Outbox command lifecycle

API commands are not a separate trust boundary from retention. Upload completion, CMS/Catalog attach, Finance claim, revision publish, and MakeMediaPublic all lock their owning aggregate/attempt first, then UploadIntent when applicable, then MediaAsset. They revalidate purpose, owner/tenant, target binding, scan state, and `storage_delete_reserved_at`, `storage_delete_started_at`, `storage_deleted_at` under the asset row lock. Any non-null lifecycle field rejects new association/claim/promotion/publication; no API clears these fields. MakeMediaPublic only clears the independent scanner latch `public_delivery_blocked_at`.

Outbox events are versioned internal commands: `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, and `finance.evidence.original_delete.requested.v1`. The reservation/state transition and corresponding OutboxMessage commit atomically. Payloads contain opaque IDs and generation metadata only; workers reload exact pinned source version, purpose, tenant/resource scope, storage coordinates, complete source map, and Legal Hold from authoritative DB rows. No storage key, signed URL, bytes, NIK, or PII is placed in payloads/logs/dead-letter records.

Finance archive uses two durable stages. The archive worker copies and verifies the exact source version outside DB locks; a transaction then rechecks source-map equality and Legal Hold, commits VERIFIED metadata, and emits the original-delete event. The delete worker performs a final fenced lease + source-map + archive integrity + Legal Hold check, commits `storage_delete_started_at`, then calls the provider outside DB locks. Only exact-version absence permits tombstone completion. At-least-once delivery uses deterministic target/source-version/generation idempotency; lease fencing prevents stale completion. Replay re-runs all guards and never clears a reservation or start marker. A hold or uncertainty preserves both copies and blocks the delete stage.


## Cross-audit Retention/Finance locking — 12 Desember 2026

- RetentionAssignment lease claim is a short committed transaction; execution then locks RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset and conditionally fences every state/progress update with the same `attempt_count` + `lease_owner` + `lease_until` tuple. This matches the target DDL/Data Dictionary.
- Finance source association serializes on MediaAsset after source aggregate locks; archive worker does not lock Finance source aggregates or UploadIntent. Archive reservation/source-map/Outbox intent commit before external I/O; copy and original delete are separate phases, with fresh hold/dependency/version checks at destructive boundary.
- Lock order and split-point behavior are consistent in the reviewed Retention/Finance sections. Remaining use-case lock/rollback/concurrency coverage and executable evidence are still open.

## Ringkasan batas transaksi dan ownership status

<!-- consolidated-source: docs/domain/transaction-and-state-boundaries.md -->

> Dipindahkan dari `docs/domain/transaction-and-state-boundaries.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Peta Batas Transaksi dan Konsistensi Data

> Status: dokumen ringkasan lintas domain. Dokumen ini membantu pembaca memahami batas transaksi utama, tetapi **bukan sumber detail transaksi atau lifecycle**. Spesifikasi kanonis berada pada [Spesifikasi Transaksi dan Konsistensi](transaction-specifications.md), sedangkan status dan transisi berada pada [Katalog Status dan Lifecycle](domain-model-and-data-ownership.md).

### 1. Tujuan dan otoritas

Dokumen ini merangkum operasi yang harus atomik, domain pemilik data, dan efek yang hanya boleh dijalankan setelah transaksi database berhasil commit. Rincian urutan lock, isolation, idempotency, rollback, dan skenario konkurensi tidak diulang di sini agar tidak menciptakan kontrak kedua yang dapat menyimpang.

Semua domain berjalan dalam satu modular monolith dan satu PostgreSQL database untuk setiap instalasi klien. Satu database tidak berarti setiap modul boleh menulis tabel milik modul lain. Use case lintas domain diorkestrasi melalui application interface milik domain sumber dengan satu transaction context yang sama jika konsistensi atomik diwajibkan.

### 2. Invariant lintas domain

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

### 3. Peta transaksi utama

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

Tabel ini merupakan peta, bukan pengganti spesifikasi transaksi. Rincian urutan lock dan rollback setiap use case mengikuti [Spesifikasi Transaksi dan Konsistensi](transaction-specifications.md).

### 4. Konkurensi, idempotency, dan kegagalan

- Booking dan reschedule harus mengunci sumber kapasitas dengan urutan kanonis dan memperbarui allocation serta counter secara atomik.
- Penerimaan Offer harus mencegah dua penerimaan atas Offer/Request yang sama.
- Pengakuan pembayaran Midtrans harus mencegah satu provider event/transaction reference menghasilkan lebih dari satu PaymentTransaction. PaymentSubmission hanya memiliki invariant terpisah pada ekstensi generik pembayaran manual dan tidak digunakan pada NUN V1.
- Expiry dan callback pembayaran harus diserialisasi; callback terlambat tidak boleh menghidupkan Booking atau mengambil kapasitas secara otomatis.
- Refund dan rekonsiliasi harus mengunci sumber dana dan menjaga jumlah kumulatif tidak melampaui batas.
- Worker Outbox harus menggunakan lease, deduplication key, retry terbatas, dan penanganan DEAD_LETTER yang diaudit.
- Setiap mutasi yang gagal sebelum commit harus mengembalikan seluruh fakta yang wajib atomik ke kondisi sebelumnya.

Detail isolation, canonical lock order, key scope, retry, dan matriks konkurensi terdapat pada [Spesifikasi Transaksi dan Konsistensi](transaction-specifications.md), [Kontrak Integrasi Antar Modul](../implementation/backend-module-integration-contracts.md), dan [Spesifikasi Pengujian Backend](../implementation/backend-testing-specification.md).

### 5. Kepemilikan status

- Booking mengatur lifecycle pemesanan dan tidak digabung dengan status PaymentObligation.
- Payment mengelola instruksi Midtrans, callback/Get Status, transaksi yang diakui, PaymentException/receipt resolution, PaymentObligation, Refund, dan payout. PaymentSubmission/PaymentVerification hanya capability generik pembayaran manual, bukan alur NUN V1.
- Scheduling memiliki Departure dan CapacityAllocation.
- Operations membaca manifest dari Booking CONFIRMED dan allocation eligible; Operations tidak membuat record kehadiran.
- Departure History adalah snapshot historis peserta terdaftar dan fakta eksekusi, bukan attendance register.
- Finance hanya menulis record Finance miliknya dan tidak mengubah sumber Booking/Payment.
- `PublicBookingAccessGrant` adalah capability akses browser; kondisi aktif/revoked/expired diturunkan dari hash dan timestamp, bukan status Booking.

Gunakan [Katalog Status dan Lifecycle](domain-model-and-data-ownership.md) untuk allowlist dan transisi resmi. Jangan menyalin atau membuat state machine kedua pada dokumen ini.

### 6. Keputusan bisnis dan pekerjaan engineering

Register keputusan bisnis adalah satu-satunya indeks status CONFIRMED/PENDING/ENGINEERING. Keputusan DP tepat 50%, FULL 100%, pelunasan H-3, expiry instruksi awal 15 menit, rekonsiliasi pembayaran terlambat, konfirmasi Booking setelah DP/FULL terverifikasi, dan pembatalan oleh NUN sudah CONFIRMED.

Kebijakan pembatalan peserta mengikuti Tigadewa dan telah dikonfirmasi: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait. Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan. Forfeiture H-3 juga telah dikonfirmasi: peserta, slot, dan paid-share peserta yang belum melunasi hangus tanpa refund; tidak ada toleransi otomatis karena masih berkomunikasi. Penyesuaian harga Meeting Point default nol. SLA refund pelanggan tidak dijanjikan. Detail locking, pelepasan kapasitas, masa berlaku BALANCE, ledger alokasi peserta, model exception pembayaran, provider, dan retensi teknis merupakan tanggung jawab engineering ZiroCraft.

Dokumen ini tidak membuat daftar pertanyaan meeting baru dan tidak mengubah keputusan bisnis yang sudah CONFIRMED.

### 7. Dokumen terkait

- [Model Domain dan Kepemilikan Data](domain-model-and-data-ownership.md)
- [Rancangan Skema Logis PostgreSQL](postgresql-logical-schema.md)
- [Data Dictionary PostgreSQL](postgresql-data-dictionary.md)
- [Spesifikasi Transaksi dan Konsistensi](transaction-specifications.md)
- [Katalog Status dan Lifecycle](domain-model-and-data-ownership.md)
- [Kontrak API V1](../api/api-contracts-v1.md)
- [Kontrak Integrasi Antar Modul Backend V1](../implementation/backend-module-integration-contracts.md)
- [Spesifikasi Pengujian Backend V1](../implementation/backend-testing-specification.md)
- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
