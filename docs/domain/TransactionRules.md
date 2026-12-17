# Aturan Transaksi V1

 > Spesifikasi transaksi V1 untuk isolation, lock order, idempotency, rollback, concurrency, dan cross-domain transaction boundary. Dokumen ini menjadi acuan application transaction dan pengujian PostgreSQL; bukan migration SQL atau kontrak API final.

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
10. Payment plan, DP ratio, deadline pelunasan, refund schedule, forfeiture, dan reschedule adalah keputusan bisnis yang hanya dimiliki D2 — [Register Keputusan Bisnis](../business/BusinessDecisions.md). Dokumen transaksi ini menetapkan cara mengorkestrasi kewajiban agregat, alokasi nominal per peserta, locking, idempotency, dan transisi atomik tanpa membuat ulang nilai policy.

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

> **Batas NUN V1:** urutan ini digunakan untuk Legal Hold dan cleanup MediaAsset yang memang diaktifkan pada V1. Generic Booking/Participant retention, Finance evidence archive, RetentionAssignment queue/lease worker, serta propagation worker adalah future target dan tidak diaktifkan. Langkah yang menyebut lease/propagation generic menjelaskan target desain, bukan worker V1.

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

> Detail checkout, data peserta, akses Booker, transaksi, dan kriteria penerimaan: [Desain SG-001 V1](../runtime/BookingRuntime.md). Checkout context dan slot peserta adalah state intake sementara; tidak ada upload foto KTP.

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

**Re-scope SG-001 — direct participant checkout:** seluruh data peserta dikumpulkan pada form per orang di halaman checkout website publik. Checkout mengirim `participants[]`; satu Booker dapat mengisi seluruhnya dan mengirim satu Booker-level attestation. Backend membuat satu BookingParticipant per orang dalam transaksi Booking dan menyimpan slot ID yang sesuai. Tidak ada akun pelanggan, participant-intake token, invitation link, delivery channel, OTP, expiry, atau reissue. Backend menggunakan anonymous checkout context + participant slots untuk menjaga konsistensi slot peserta; tidak ada temporary upload KTP atau RestrictedEvidenceRecord KTP. `BookingParticipant.full_name` NOT NULL memastikan Booking tidak dibuat dengan placeholder kosong. M1A menghapus persistence dan deferred guard upload KTP lama; tidak diperlukan migration cleanup tambahan sebelum runtime checkout diaktifkan. Kontrak payload/alur berada pada [API Booking & Payment](../api/BookingPaymentAPI.md) dan [Restricted Evidence dan Checkout Upload Contract](../security/SecurityRules.md).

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
- `DEPOSIT_AND_BALANCE`: satu transaksi DP agregat sesuai rasio yang ditetapkan D2, lalu satu transaksi pelunasan sebesar collectibleBalance peserta ACTIVE.

Cicilan bertahap di luar dua tahap tersebut tidak didukung. Untuk `DEPOSIT_AND_BALANCE`, nominal DP awal dihitung dengan rasio yang ditetapkan D2 dan dibulatkan mengikuti aturan mata uang. Pada kondisi tanpa pembatalan/forfeiture peserta, BALANCE sama dengan `amount_due - deposit_amount`. Setelah lifecycle peserta berubah, jumlah BALANCE yang dapat ditagih dihitung dari jumlah `remainingAmount` peserta yang masih `ACTIVE`, bukan semata-mata gross `amount_due - deposit_amount`. Peserta `CANCELLED` maupun `FORFEITED` tidak lagi menjadi collectible balance. Unpaid remainingAmount peserta CANCELLED dihapus dari tagihan dan tidak dialihkan ke peserta lain; paid-share peserta CANCELLED mengikuti refund policy snapshot. Instruksi BALANCE harus dihitung ulang setelah lifecycle berubah. Backend menetapkan nominal tersebut secara server-side; client tidak mengirim persentase atau nominal DP. FULL mengikuti satu tahap pembayaran sesuai D2. Deadline pelunasan sisa mengikuti D2. Masa berlaku transaksi awal `FULL`/`DEPOSIT` mengikuti expiry yang dikonfigurasi dan dikembalikan Midtrans setelah merchant onboarding. Jangan menggunakan TTL rancangan instruksi transfer manual lama sebagai kebijakan V1 Midtrans. Backend menyimpan expiry provider yang terverifikasi; bila provider tidak memberi expiry, jangan mengarang TTL lokal. Expiry transaksi awal dan business deadline pelunasan adalah dua hal berbeda sesuai D2 §2.9. Instruksi BALANCE mengikuti expiry provider/configuration yang terverifikasi dan tidak mewarisi TTL transaksi awal.

Untuk rencana DP, API hanya menerima `paymentPlan=FULL` atau `paymentPlan=DEPOSIT_AND_BALANCE`; client tidak mengirim `depositPercentage`/`deposit_amount`. Backend menghitung DP sesuai policy D2. M1B mengganti CHECK legacy agar invariant database menegakkan rasio DP yang dimiliki D2 untuk DEPOSIT_AND_BALANCE; perubahan ini adalah enforcement schema, bukan keputusan DP baru. BALANCE adalah collectibleBalance peserta ACTIVE; tanpa perubahan lifecycle peserta nilainya sama dengan `amount_due - deposit_amount`. Semua nilai menggunakan mata uang yang sama. Alokasi peserta menggunakan satuan minor mata uang. Komponen yang secara eksplisit melekat pada peserta dialokasikan langsung; komponen bersama pada tingkat Booking (misalnya add-on rombongan) dibagi proporsional terhadap subtotal peserta sebelum pembulatan. Untuk setiap transaksi agregat yang diakui, sistem menghitung porsi setiap peserta dari komponen harga peserta dan tahap pembayaran terkait; sisa pembulatan dibagikan dengan metode largest-remainder dan tie-breaker berdasarkan urutan stabil `BookingParticipant.id`. Jumlah alokasi wajib sama persis dengan nominal transaksi agregat. Setiap alokasi menyimpan referensi transaksi sumber, peserta, tahap, nominal, mata uang, algoritme/versi, dan waktu pencatatan. Koreksi alokasi hanya melalui batch adjustment append-only yang memindahkan nominal antar peserta pada transaksi yang sama; jumlah seluruh delta per batch wajib nol, minimal dua peserta berbeda, dan saldo net setiap peserta tidak boleh negatif. Setelah seluruh adjustment yang telah commit diperhitungkan, net allocation peserta pada transaksi sumber juga tidak boleh turun di bawah jumlah source_amount yang telah dikomitmenkan oleh Refund berstatus REQUESTED, APPROVED, PROCESSING, atau PAID. Adjustment yang akan mengurangi backing amount di bawah komitmen refund ditolak. Batch memerlukan source reference, alasan, permission, fresh step-up, idempotency, dan audit; ledger sumber tidak diubah. Underpayment/overpayment yang belum diakui tidak masuk ledger; dana tersebut dicatat sebagai exception/unapplied receipt sampai Admin menyelesaikan rekonsiliasi terotorisasi.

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
- `collectibleBalance = SUM(remainingAmount)` untuk BookingParticipant ACTIVE saja. Peserta CANCELLED langsung dikeluarkan dari jumlah yang dapat ditagih; unpaid share tidak dialihkan ke peserta lain, sedangkan paid-share mengikuti refund policy snapshot D2. Peserta FORFEITED juga dikeluarkan dan paid-share hangus tanpa refund. Worker mengubah ACTIVE dengan remainingAmount > 0 menjadi FORFEITED pada business deadline D2 dan mencatat AuditEvent/Outbox atomik bersama lifecycle peserta.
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
5. Jika scope BOOKING disetujui, transisikan Booking ke CANCELLED melalui use case Booking. Jika scope PARTICIPANT disetujui, ubah hanya BookingParticipant sasaran menjadi CANCELLED; Booking dan peserta lain tidak ikut dibatalkan. Recompute `collectibleBalance` dari peserta ACTIVE saja, sehingga unpaid `remainingAmount` peserta CANCELLED langsung dihapus dari tagihan dan tidak dialihkan ke peserta lain. Refresh/revoke instruksi BALANCE aktif yang stale secara atomik. Paid-share peserta CANCELLED mengikuti refund policy snapshot; sesuai refund percentage pada policy snapshot D2.
6. Jika scope BOOKING disetujui, Booking menjadi CANCELLED. Jika seluruh peserta menjadi terminal melalui pembatalan/forfeiture per peserta, status Booking tidak berubah otomatis dan tidak ada workflow penutupan/rekonsiliasi Booking tambahan; status peserta, Booking, PaymentObligation, dan CapacityAllocation tetap merupakan fakta terpisah. Manifest tidak menampilkan peserta terminal dan collectibleBalance menjadi nol bila tidak ada peserta ACTIVE. Pengajuan/persetujuan cancellation request maupun seluruh peserta yang terminal tidak otomatis melepas atau mengubah CapacityAllocation. Pelepasan/penyesuaian kapasitas adalah aksi Admin terpisah yang terotorisasi, idempoten, dan diaudit; NUN menentukan apakah kapasitas tersisa dijual kembali. Slot peserta yang hangus tidak dialihkan otomatis. Pembatalan Departure oleh NUN mengikuti DepartureCancellationResolution tersendiri dan hanya mengubah kapasitas sesuai keputusan eksplisit resolution.
7. Buat kewajiban/record refund bila diperlukan sesuai kebijakan; jangan menandainya selesai.
8. Simpan status history, audit, outbox, lalu commit.

Untuk pembatalan peserta yang disetujui, peserta terkait menjadi `CANCELLED`; pada business deadline D2 status menjadi `FORFEITED`. Peserta lain dalam Booking tetap aktif bila kewajiban mereka terpenuhi. Slot peserta yang dibatalkan/forfeited tidak dialihkan otomatis dan CapacityAllocation tidak dilepas otomatis; NUN menentukan apakah kapasitas tersisa dijual kembali, lalu Admin melakukan penyesuaian kapasitas melalui aksi terotorisasi dan audit. Pelepasan kapasitas tidak menunggu payout refund. Kegagalan payout tidak mengembalikan peserta/Booking menjadi aktif.

### 8.2 Kebijakan refund

- Kebijakan yang berlaku saat pelanggan menyetujui Booking dibekukan pada booking_refund_policy_snapshots.
- Refund percentage, eligibility window, reschedule frequency/deadline/price, dan availability rule mengikuti keputusan tunggal D2. Backend menghitung nominal eligible dari snapshot; Admin hanya approve seluruh nominal hasil perhitungan atau reject. Pada rentang 0%, tidak dibuat Refund dengan nominal nol.
- Pembatalan peserta dan pembatalan oleh NUN adalah aggregate/proses terpisah. Pilihan operator cancellation mengikuti keputusan D2.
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

Refund baru PAID setelah tepat satu `RefundPayout` sukses dengan amount sama persis dengan `approved_amount`, `payout_reference`, dan `proof_media_asset_id` tercatat. Finalisasi payout attempt mengunci Refund lalu attempt (dan tidak mengubah source reservation); hanya satu attempt PENDING/UNKNOWN boleh aktif per Refund. Attempt UNKNOWN menahan retry sampai hasil transfer dipastikan. Admin dapat menandai UNKNOWN dengan reason/idempotency; status hanya berubah menjadi SUCCEEDED, FAILED, atau EXTERNAL_DUPLICATE setelah verifikasi eksternal. Retry hanya dibuat setelah attempt sebelumnya FAILED. Satu unique RefundPayout per refund_id adalah pertahanan database terakhir. Dua transfer eksternal yang sama-sama berhasil karena race tetap hanya menghasilkan satu RefundPayout canonical. Transfer tambahan yang diverifikasi dicatat sebagai RefundPayoutException append-only, dan attempt terkait menjadi EXTERNAL_DUPLICATE; exception VERIFIED adalah typed cash-out source terpisah, tidak mengubah Refund PAID atau membuat payout kedua. Bukti REFUND_PROOF, external reference, waktu, reason, actor, verifikasi bank/provider, dan AuditEvent wajib; Finance merekonsiliasinya sebagai exceptional refund cash-out. UNIQUE (`refund_id`) pada `refund_payouts` menegakkan satu payout sukses per Refund melalui M1D; M3B2 menegakkan UNKNOWN → EXTERNAL_DUPLICATE hanya setelah RefundPayoutException VERIFIED; kegagalan/retry tetap dicatat sebagai `RefundPayoutAttempt` dan tidak dihitung sebagai uang keluar. Finance mengakui fakta refund selesai; perubahan status Booking tidak menulis ulang transaksi pembayaran.

### 8.4 Pembatalan Departure oleh NUN

Pembatalan oleh operator tidak menggunakan `booking_cancellation_requests`, karena tabel tersebut merekam permintaan pembatalan pelanggan. Operator cancellation dimulai dari satu `departure_cancellation_events` pada Departure, lalu satu `departure_cancellation_resolutions` per Booking terdampak.

1. Admin mengunci Departure dan membuat `DepartureCancellationEvent`, mengubah Departure PUBLISHED → CANCELLED, serta membuat satu resolution PENDING untuk setiap Booking yang memiliki allocation ACTIVE pada Departure tersebut; semua perubahan ini atomik. Departure CANCELLED langsung menolak checkout/acceptance baru.
2. Resolution PENDING menunggu pilihan Booker; `customer_choice` NULL. Booker menyampaikan pilihan kepada NUN melalui kanal operasional; Admin berwenang mencatatnya pada Admin workflow. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint. FULL_REFUND dapat diproses setelah pilihan dan actor/time Admin dicatat. Untuk RESCHEDULE, pilihan dan target hanya di-commit bersama transaksi pemindahan setelah Departure tujuan lolos validasi dan kapasitas berhasil di-reserve. Lock Departure asal/tujuan UUID menaik → Booking → allocation/resolution. Jika target penuh/tidak kompatibel, rollback dan resolution tetap PENDING tanpa choice/target agar Booker dapat memilih target lain atau FULL_REFUND. Pilihan yang sudah diproses tidak dapat diganti diam-diam.
3. Untuk `FULL_REFUND`, Scheduling mengunci Departure sumber → Booking → allocation → resolution, lalu mengorkestrasi tiga owner: `Booking.CancelByOperator` (Booking menulis status CANCELLED + BookingStatusHistory), Scheduling melepaskan allocation/counter miliknya, dan `Payment.CreateOperatorRefunds` (Payment menulis Refund/source/payout request). Semua record database yang wajib atomik memakai transaction context yang sama; tidak ada cross-module table write. Payment menjalankan payout setelah commit melalui Outbox. Bila tidak ada dana yang pernah diakui, Payment tidak membuat Refund/Payout sintetis dan Scheduling dapat menyelesaikan resolution sebagai no-cash outcome dengan AuditEvent.
4. `RESCHEDULE` memindahkan seluruh Booking ke Departure tujuan yang tersedia tanpa biaya tambahan hanya jika Booking belum pernah dipindahkan sebelumnya. Untuk CUSTOMER_REQUEST, `Booking.Reschedule` menjadi orchestrator: Booking menulis `bookings.departure_id` miliknya dan memanggil Scheduling reserve/release CapacityAllocation command ports. Untuk OPERATOR_CANCELLATION, Scheduling tetap menjadi orchestrator dan memanggil primitive `Booking.UpdateDepartureForReschedule` command port untuk pointer Booking, sementara Scheduling mengelola capacity miliknya. Kedua jalur memakai transaction context yang sama dan tidak membentuk dependency cycle antar-orchestrator. Jika target tidak tersedia, rollback dan resolution tetap PENDING; jangan melepaskan allocation sumber sebelum target berhasil.
5. Status resolution COMPLETED hanya setelah pembatalan/refund yang diwajibkan atau reschedule berhasil. Status event RESOLVED setelah semua resolution tidak lagi PENDING; CLOSED setelah semua resolution terminal (COMPLETED/CANCELLED). Setiap perubahan dicatat AuditEvent/Outbox; notifikasi gagal tidak membatalkan transaksi sumber.

Alur ini hanya untuk pembatalan oleh NUN (misalnya cuaca/force majeure atau kuota tidak terpenuhi), dengan pilihan operator cancellation sesuai D2. Pembatalan yang diminta peserta menggunakan `BookingCancellationRequest` dan policy snapshot peserta pada §8.2; jangan menerapkan pilihan operator ini sebagai pengganti kebijakan peserta.

## 9. Reschedule Booking

Reschedule adalah pemindahan seluruh Booking beserta semua peserta terdaftar ke Departure lain, bukan pembatalan lalu booking baru. V1 tidak mendukung pemindahan sebagian peserta dari satu Booking; kebutuhan tersebut memerlukan proses pemisahan Booking yang terpisah dan bukan bagian dari kontrak saat ini.

Baseline V1:
- Admin mencatat dan mengeksekusi permintaan yang diterima melalui kanal resmi NUN; tidak ada public reschedule form.
- Batas frekuensi, deadline, dan eligibility reschedule untuk CUSTOMER_REQUEST serta OPERATOR_CANCELLATION mengikuti D2. Transaction layer menegakkan keputusan tersebut sebagai satu pemindahan maksimum per Booking dan menolak pemindahan berikutnya.
- Departure tujuan harus untuk TravelProduct dan participation type yang sama, berstatus PUBLISHED/bookable, memiliki capacity unit yang kompatibel, tersedia, dan mendukung Meeting Point yang tersimpan pada Booking.
- Sumber reschedule normal (permintaan Booker) harus Departure PUBLISHED dan memenuhi deadline D2. Sumber reschedule operator hanya boleh Departure CANCELLED yang memiliki DepartureCancellationEvent valid dan resolution PENDING; jalur ini mengikuti eligibility D2. Kedua jalur tetap memakai batas satu kali pemindahan yang sama.
- Reschedule tanpa biaya tambahan, mempertahankan harga serta seluruh snapshot harga/terms/refund policy awal dan PaymentObligation. Tidak ada charge, refund selisih, atau repricing akibat perpindahan jadwal.
- Penggunaan satu kali dibuktikan oleh riwayat `capacity_allocations.allocation_sequence`: alokasi awal sequence 1, satu reschedule menghasilkan sequence 2. Tidak boleh ada sequence reschedule ketiga. AuditEvent menyimpan aktor, alasan, Departure asal/tujuan, dan waktu.

Dalam satu transaksi:
1. Klaim IdempotencyRecord.
2. Baca Departure asal Booking tanpa lock, lalu kunci Departure asal dan tujuan dengan urutan UUID menaik.
3. Kunci Booking dan validasi ulang Departure asal serta status sesuai source mode: CUSTOMER_REQUEST mensyaratkan Departure PUBLISHED dan memenuhi deadline D2; OPERATOR_CANCELLATION mensyaratkan Departure CANCELLED serta resolution PENDING dari event yang sah. Pastikan Booking belum pernah di-reschedule.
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

Expiry transaksi Midtrans yang dikonfigurasi/dikembalikan dan diverifikasi setelah merchant onboarding disimpan pada target additive `PaymentInstruction.provider_expires_at`; kolom legacy `valid_until` bukan sumber expiry provider. Tidak boleh mengasumsikan `issued_at + 15 minutes`. Jika provider menyatakan transaksi expired, proses expiry mengunci Booking/Departure/PaymentInstruction sesuai urutan lock kanonis, memeriksa Get Status dan timestamp transaksi provider, lalu mengubah Booking menjadi `EXPIRED`, instruksi terkait menjadi `REVOKED`, dan CapacityAllocation menjadi `RELEASED` secara atomik/idempoten tepat satu kali. Callback yang terlambat tidak otomatis berarti pembayaran terlambat. Tidak ada reaktivasi Booking atau reacquisition kapasitas otomatis. Business deadline peserta tetap merupakan policy terpisah yang dimiliki D2.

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

## 13. Finance reconciliation

Rekonsiliasi Finance adalah catatan pencocokan dan kontrol antara statement dengan fakta sumber. Rekonsiliasi bukan ledger keuangan kedua dan bukan sumber pengakuan kas.

### 13.1 Fakta finansial kanonis

- Kas masuk yang diakui hanya bersumber dari PaymentTransaction yang telah di-commit dan diterima. PaymentSubmission, callback/event provider, PaymentException, dan PaymentExceptionApplication bukan inflow tambahan. Jika receipt exception telah diaplikasikan, PaymentTransaction hasil aplikasi dihitung satu kali; receipt exception terkait hanya menjadi provenance/disposition dan tidak boleh dijumlahkan lagi.
- Kas refund keluar yang diakui hanya bersumber dari RefundPayout sukses yang telah di-commit (maksimal satu per Refund sesuai kontrak V1). RefundPayoutAttempt berstatus PENDING/FAILED bukan fakta kas keluar. Attempt SUCCEEDED direpresentasikan oleh RefundPayout yang terhubung; jangan menghitung kedua row.
- ReconciliationRecord adalah snapshot/match immutable antara statement dan satu source. Record ini tidak membuat, mengakui, membalikkan, atau mengubah kas; tidak boleh mengubah state PaymentTransaction, RefundPayout, Refund, PaymentObligation, atau Booking. ReconciliationRecord tidak pernah ditambahkan ke total inflow/outflow yang diakui.
- Finance read model harus menampilkan ukuran yang terpisah: nilai Booking, PaymentTransaction inflow yang diakui, RefundPayout sukses, RefundPayoutException VERIFIED (exceptional refund cash-out), PaymentException RETURN_FUNDS sukses, receipt PaymentException yang belum terselesaikan, serta status/selisih rekonsiliasi. Exception-return outflow hanya bersumber dari resolution RETURN_FUNDS final setelah transfer sukses; exceptional refund cash-out hanya dari RefundPayoutException VERIFIED. Exception pending/rejected dan payout attempt pending/failed/unknown dikecualikan. Jangan menyimpulkan kas dari nilai Booking, submission, payout attempt, receipt exception yang sudah diaplikasikan, atau row rekonsiliasi.

### 13.2 Identitas source dan statement line deterministik

Setiap baris rekonsiliasi harus menunjuk tepat satu source kanonis:
- `source_type=PAYMENT_TRANSACTION` dengan tepat satu `payment_transaction_id`; atau
- `source_type=REFUND_PAYOUT` dengan tepat satu `refund_payout_id`; atau
- `source_type=REFUND_PAYOUT_EXCEPTION` dengan tepat satu `refund_payout_exception_id` yang menunjuk RefundPayoutException VERIFIED; atau
- `source_type=PAYMENT_EXCEPTION_RETURN` dengan tepat satu `payment_exception_resolution_id` yang menunjuk resolution RETURN_FUNDS final.

Target database menggunakan typed nullable FK dan CHECK yang memastikan hanya satu pasangan source_type/FK yang cocok. Identitas source immutable adalah pasangan bertipe (source_type, source UUID); free-form source ID dari caller tidak pernah menjadi otoritas. Currency source diwarisi dan harus sama dengan currency statement line. Set typed FK/CHECK target tepat salah satu dari `payment_transaction_id`, `refund_payout_id`, `refund_payout_exception_id`, atau `payment_exception_resolution_id`, dipasangkan dengan source_type yang sesuai.

Setiap statement line bank/provider yang diimpor atau dimasukkan manual memiliki tuple stabil `(statement_provider, settlement_account_reference, statement_line_reference)`. Tuple unik per instalasi dan tidak boleh ditautkan ke ReconciliationRecord kedua. Rekonsiliasi yang dibuat Admin wajib memiliki `reference_note` berisi alasan/referensi evidence yang tidak kosong. Satu-satunya jalur V1 tanpa reference_note adalah internal workload command `SYSTEM_IMPORT` (bukan HTTP/Admin caller), yang mencatat `creation_channel`, `import_batch_reference`, `import_row_reference`, `import_payload_hash`, dan `created_by_workload_id`; `idempotency_record_id` tetap wajib untuk kedua channel. Row Admin wajib memiliki user actor dan tanpa import provenance; row system-import wajib memiliki workload identity dan import provenance lengkap serta tidak memiliki user actor. Replay tuple dan canonical payload yang sama mengembalikan record pertama; tuple sama dengan payload berbeda menghasilkan conflict. Satu statement line hanya boleh cocok dengan maksimal satu source kanonis; satu source dapat memiliki beberapa partial match hanya jika jumlah kumulatif tetap dalam batas nominal source dan setiap statement line berbeda.

### 13.3 Perilaku rekonsiliasi atomik

- Kunci row source kanonis sebelum memeriksa status, amount, dan currency: PaymentTransaction untuk source PAYMENT_TRANSACTION, payout sukses untuk REFUND_PAYOUT, exception VERIFIED untuk REFUND_PAYOUT_EXCEPTION, dan resolution RETURN_FUNDS final untuk PAYMENT_EXCEPTION_RETURN. Klaim unique key statement line dilakukan pada transaksi yang sama.
- Source eligible hanya PaymentTransaction committed, RefundPayout sukses, RefundPayoutException VERIFIED, dan PaymentExceptionResolution RETURN_FUNDS final. RefundPayoutAttempt gagal/pending/unknown/EXTERNAL_DUPLICATE tanpa exception VERIFIED, RefundPayoutException pending/rejected, PaymentExceptionReturnPayoutAttempt PENDING/FAILED, PaymentException belum selesai, PaymentSubmission, atau arbitrary provider event tidak dapat dipilih sebagai source.
- `reconciled_amount > 0`; jumlah match kumulatif untuk satu source tidak boleh melebihi nominal kanonisnya. Batas source exception-return memakai resolved_amount pada resolution final. Partial match tetap partial dan tidak mengubah state source. Statement line unmatched/duplicate/mismatch hanya membuat discrepancy/audit finding; tidak membuat fakta finansial.
- Koreksi tidak pernah mengubah atau menghapus match sebelumnya. Unmatch V1 hanya mendukung **full reversal**: tambahkan tepat satu ReconciliationReversal untuk match asal, dengan nominal sama persis dengan seluruh `reconciled_amount`, actor, reason, evidence reference, idempotency, dan AuditEvent. Partial reversal tidak didukung. Jika nominal atau mapping source perlu diubah, reverse match lama sepenuhnya lalu buat match baru dengan **statement-line identity baru**. Tuple provider/account/line asal tetap dicadangkan permanen dan tidak boleh dipakai ulang setelah reversal. Net matched amount untuk source ceiling dihitung dari match yang belum direverse; reversal dan source ceiling diserialisasi dengan lock row source yang sama. Urutan lock reversal adalah row source kanonis terlebih dahulu, lalu row ReconciliationRecord asal; tidak ada provider I/O selama lock ditahan.
- Resolusi discrepancy oleh Admin adalah use case terpisah yang memerlukan authorization, lock source/statement, reason, step-up bila diwajibkan policy, idempotency, dan audit. Resolusi hanya boleh membuat fakta source-domain yang sesuai melalui use case milik Payment/Refund/PaymentException; rekonsiliasi sendiri tidak boleh membuatnya.
- PaymentException RETURN_FUNDS adalah fakta kas keluar tersendiri yang hanya direpresentasikan oleh PaymentExceptionResolution final setelah PaymentExceptionReturnPayoutAttempt sukses. Nilai ini dilaporkan terpisah dari RefundPayout dan tidak boleh disimpulkan dari row rekonsiliasi.

## 14. Pelaporan Finance, lifecycle Expense, dan batas FinanceAdjustment

### 14.1 Overview Finance dan kontrak metrik laporan

Finance overview terdiri dari metrik operasional yang diberi label terpisah, bukan satu angka aditif “total revenue/cash”. Setiap metrik dihitung dalam currency source dan dikelompokkan berdasarkan currency; currency berbeda tidak boleh dijumlahkan atau dikonversi menggunakan FX implisit.

| Metrik | Source kanonis dan basis tanggal | Perhitungan / pengecualian |
|---|---|---|
| Nilai Booking | Booking; `Booking.created_at` | Jumlah snapshot harga Booking untuk status Booking yang dipilih. Ini nilai komersial yang dibukukan, bukan recognized revenue atau kas diterima. Scope status harus selalu ditampilkan. |
| Inflow diakui | PaymentTransaction committed; `received_at` | Jumlahkan setiap PaymentTransaction satu kali. Kecualikan PaymentSubmission, receipt PaymentException, provider event, dan row rekonsiliasi. |
| Refund outflow diakui | RefundPayout sukses; `paid_at` | Jumlahkan nominal setiap payout immutable yang sukses satu kali dan maksimal satu payout per Refund. Kecualikan request/approved amount Refund dan seluruh RefundPayoutAttempt yang tidak sukses (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE). |
| Exceptional refund cash-out | RefundPayoutException berstatus VERIFIED; `transferred_at` | Jumlahkan transfer eksternal tambahan yang telah diverifikasi secara terpisah dari refund outflow normal; exception PENDING_REVIEW/REJECTED dan row attempt dikecualikan. |
| PaymentException return cash-out | PaymentExceptionResolution final dengan `resolution_code=RETURN_FUNDS`; `resolved_at` | Jumlahkan hanya setelah transfer sukses dan proof/reference wajib tersimpan. Return attempt PENDING/FAILED dikecualikan. |
| Outstanding obligation | PaymentObligation; basis filter due date | Untuk collectible outstanding, jumlahkan `remainingAmount` hanya dari BookingParticipant ACTIVE. Jangan memakai gross `amount_due - total PaymentTransaction` setelah peserta FORFEITED/CANCELLED. Ini receivable/balance operasional, bukan kas; obligation terminal/non-payable dikecualikan sesuai state machine. |
| Expense tercatat | Expense; `occurred_at` | Jumlahkan hanya status RECORDED. Expense VOIDED dikecualikan; jumlah/nilainya boleh ditampilkan terpisah. |
| Finance adjustments | FinanceAdjustment; `created_at` | Jumlahkan row adjustment bertanda sebagai metrik pelaporan terpisah per currency. Jangan tambahkan ke inflow diakui, refund outflow, expense, nilai Booking, atau outstanding obligation. |
| Antrean PaymentException | PaymentException; `received_at` dan status terkini | Tampilkan jumlah/nominal exception per status sebagai metrik antrean operasional. Ini bukan metrik kas dan tidak boleh ditambahkan ke total PaymentTransaction. Jangan menghitung nilai unresolved hanya dengan mengurangi application/RETURN_FUNDS tanpa memperhitungkan resolusi terminal CLOSE_DUPLICATE/CLOSE_INVALID. |
| Status rekonsiliasi | ReconciliationRecord; `reconciled_at` | Tampilkan matched/partial/unmatched/discrepancy secara terpisah sebagai metrik kontrol; nominal yang direkonsiliasi tidak pernah ditambahkan ke kas source. |

Filter tanggal mengikuti basis tanggal tiap metrik, bukan satu timestamp bersama. Response harus menyebut basis tanggal dan currency. Satu source record maksimal muncul satu kali pada tiap metrik; join terhadap relasi one-to-many harus mengagregasi tiap source secara terpisah sebelum join untuk mencegah row multiplication. Report tidak boleh menjumlahkan total lintas currency.

### 14.2 Lifecycle Expense

- Expense adalah record biaya operasional, bukan PaymentTransaction atau event sumber kas. Expense baru memerlukan category aktif, amount > 0, ISO currency, dan occurred_at; amount/currency/category/occurred_at/description serta identitas attachment immutable setelah dibuat.
- Satu-satunya transisi lifecycle V1 adalah RECORDED → VOIDED. Void adalah transisi state satu kali yang terkontrol, bukan penghapusan atau pengeditan fakta asal. Void wajib memiliki reason tidak kosong, actor, timestamp, step-up yang diwajibkan, dan AuditEvent dalam satu transaksi. Simpan `voided_at`, `voided_by_user_id`, dan `void_reason`; setelah terisi nilainya immutable. Tidak ada reaktivasi atau void kedua.
- Total Expense hanya memasukkan RECORDED. Record VOIDED tetap dapat dibaca untuk audit dan dikecualikan dari total net expense; report boleh menampilkan jumlah/nilai void secara terpisah. Void tidak membuat kas masuk/keluar dan tidak mengubah Payment/Booking/Refund.
- Attachment tetap terikat pada purpose RESTRICTED dan Expense yang tepat, serta hanya dapat dibaca melalui alur attachment-read yang diotorisasi terpisah. Claim upload-intent mengunci Expense → intent → MediaAsset dan hanya berhasil ketika Expense RECORDED; void mengunci Expense yang sama terlebih dahulu. Dengan demikian claim concurrent hanya dapat commit sebelum void dan tetap terikat, atau kalah terhadap void dan ditolak. Void tidak memindahkan, melepaskan, atau mempublikasikan attachment; binary read yang diotorisasi terpisah tetap tersedia untuk audit selama asset dipertahankan.

### 14.3 FinanceAdjustment — khusus pelaporan, bertanda, append-only

- FinanceAdjustment hanya merupakan anotasi/koreksi pelaporan operasional manual. Ini bukan payment, refund, expense, receivable, journal entry, atau fakta kas. FinanceAdjustment tidak dapat membuat, mengubah, atau membalikkan Booking, PaymentTransaction, Refund, RefundPayout, Expense, PaymentException, atau ReconciliationRecord.
- `amount` bertanda dan tidak boleh nol; nilai positif/negatif diperbolehkan untuk menunjukkan arah koreksi pelaporan. Currency wajib eksplisit. Setiap row wajib memiliki reason dan actor serta immutable setelah dibuat. `reference_type/reference_id` adalah referensi non-FK tervalidasi ke konteks operasional terkait; referensi ini tidak memberi kewenangan menulis source tersebut.
- Reversal adalah row FinanceAdjustment baru yang ditautkan melalui `reversal_of_adjustment_id`, dengan nominal berlawanan tepat, currency sama, dan reference target sama seperti original. Satu original hanya boleh memiliki satu reversal. Command mengunci row original, memvalidasi ulang bahwa row bukan reversal dan belum memiliki reversal, lalu memasukkan row baru serta AuditEvent secara atomik; unique partial index menjadi guard concurrency terakhir. Create dan reversal sama-sama mewajibkan Idempotency-Key. Tidak ada UPDATE/DELETE atau overwrite diam-diam.
- FinanceAdjustment hanya berkontribusi pada metrik Finance adjustments yang diberi label terpisah. Nilainya tidak pernah ditambahkan ke kas diakui, refund outflow, expense, nilai Booking, atau outstanding obligation. Jika kebutuhan masa depan memerlukan koreksi kas aktual, gunakan canonical source-domain use case Payment/Refund/PaymentException, bukan FinanceAdjustment.

### 14.4 Kontrol laporan dan ekspor

- Report key dan filter field harus allowlisted; caller tidak boleh memilih nama model/table/column sembarang atau memasukkan raw query fragment.
- Report/export menggunakan source scope dan definisi metrik yang sama dengan overview. Pembuatan report multi-query memakai satu snapshot PostgreSQL read-only REPEATABLE READ dan mencatat database `data_as_of` pada awal snapshot. Void yang commit setelah titik tersebut memang tidak terlihat pada export itu; void yang commit sebelumnya harus terlihat. Setiap export dilacak oleh FinanceReportExportJob yang menyimpan snapshot immutable actor/requester dan tenant/resource scope, report key, filter ternormalisasi, currency/date-basis dan definisi metrik, format, status, metadata worker attempt/lease, row count, waktu generation/data-as-of, private storage key/checksum, idempotency reference, created/completed/expiry timestamp, dan AuditEvent.
- Generation menggunakan snapshot database konsisten dan menulis output ke private encrypted storage dengan opaque immutable object key. Tidak ada public URL atau signed URL yang disimpan. Worker mengklaim job QUEUED/retry eligible memakai lease database-time, melepas DB lock sebelum query/storage I/O, dan hanya menyelesaikan job dengan lease fencing token yang cocok; worker stale tidak dapat menerbitkan atau menimpa artifact lebih baru. Artifact gagal/parsial tidak dapat diunduh dan dibersihkan secara idempoten.
- Download memeriksa ulang permission yang tepat, fresh step-up, requester ownership, tenant/resource scope, status SUCCEEDED, dan expiry database-time dalam authorization boundary yang sama serta tercatat sebelum menerbitkan URL berumur pendek. URL TTL tidak boleh melebihi configured short TTL atau sisa umur job; URL tidak diterbitkan bila expiry sudah dekat. Download V1 hanya untuk requester (tanpa akses tim/shared implisit); delegation memerlukan kontrak permission/scope tersendiri.
- Job expired menjadi EXPIRED dan artifact privat dihapus secara idempoten. Cleanup failure di-retry/alert dan tidak memperpanjang eligibility download. Data export diminimalkan: tanpa NIK/identitas peserta penuh, detail kontak di luar field masked yang disetujui, atau binary evidence secara default.
- Replay permintaan export dengan idempotency scope sama mengembalikan job asal; filter berubah dengan key sama menghasilkan conflict. Download diotorisasi dan diaudit secara terpisah. Step-up/approval mengikuti sensitivity policy.

## 15. Finance evidence archive dan handoff retensi — future target

Lifecycle binary bukti Finance terpisah dari lifecycle fakta finansial immutable. FK RefundPayout.proof_media_asset_id, RefundPayoutException.proof_media_asset_id, PaymentExceptionResolution.proof_media_asset_id, dan Expense.attachment_media_asset_id tetap terikat pada row MediaAsset asal. Retensi tidak mengosongkan source FK dan tidak menghapus atau menulis ulang PaymentTransaction, Refund, RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense, FinanceAdjustment, ReconciliationRecord, atau immutable Departure History.

Jika source policy tepercaya dan event eligibility lifecycle telah disetujui, workflow retensi dapat menyalin exact pinned MediaAsset object version ke archive privat terenkripsi. Archive baru eligible setelah verifikasi independen terhadap archive object version, SHA-256 checksum, byte length, MIME type, encryption-key reference, dan read-back sukses. Typed source map append-only harus mencakup setiap live Finance FK consumer; set yang dipetakan harus sama dengan set source reference yang ditemukan dari database. Archive di-resolve dari MediaAsset ID yang dipertahankan; row MediaAsset tetap ada sebagai tombstone non-deliverable setelah binary asli dihapus. Tidak ada public URL dan export Finance default tidak menyertakan binary.

Worker melakukan copy/verifikasi eksternal tanpa DB lock, lalu memperoleh kembali retention lock order (RetentionSubject → LegalHoldSubject → LegalHoldCase) dan memeriksa ulang hold, source reference, pinned version, serta assignment provenance. Hold atau ketidakpastian mempertahankan kedua copy dan mencegah detachment pointer RetentionSubject maupun penghapusan object asli. Sebelum setiap storage target destruktif, Legal Hold dan integritas archive diperiksa ulang. Finance source FK tidak diubah apa pun hasilnya. Tanpa source policy yang disetujui, trusted lifecycle event, typed source map lengkap, atau archive terverifikasi, tindakan Finance evidence tetap no-action/quarantine; duration atau legal basis tidak boleh diasumsikan. Seluruh archive Finance ini adalah future target dan tidak diaktifkan pada NUN V1.

### 15.1 Pembacaan bukti Finance berbasis archive

Pembacaan proof Finance tetap dimiliki source domain, bukan archive. Caller harus memakai permission dan source scope yang sudah berlaku untuk RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, atau Expense. Service me-resolve MediaAsset ID dari source lalu memilih live pinned object atau FinanceEvidenceArchive VERIFIED secara internal. Semua binary read memerlukan fresh MFA step-up, purpose/reason eksplisit, dan AuditEvent; binary read attachment Expense mengikuti syarat yang sama.

Archive yang hilang/tidak VERIFIED/tidak cocok, atau MediaAsset tombstone tanpa archive VERIFIED, harus fail-closed. Tidak ada client-facing archive endpoint, storage key, archive locator, permanent URL, atau generic archive permission. Metadata dan Finance report/export tetap tanpa binary. Source row, source FK, dan fakta finansial hanya dibaca saat akses proof.

### 15.2 Generasi archive dan konkurensi asosiasi sumber

Satu MediaAsset source version dapat memiliki beberapa generasi FinanceEvidenceArchive immutable; generasi tidak pernah ditimpa. Generasi lebih tinggi adalah replacement/correction terpisah yang diaudit; resolusi proof memilih generasi VERIFIED tertinggi yang cocok dengan immutable pinned source object version. Generasi VERIFIED dan QUARANTINED bersifat terminal. Typed archive-source map immutable per generasi dan harus mewakili tepat seluruh Finance source FK consumer yang masih hidup; setiap typed source pointer harus terbukti menunjuk MediaAsset yang sama.

Semua writer yang mengasosiasikan Finance evidence harus mengunci row MediaAsset FOR UPDATE sebelum commit source FK dan menolak deletion reservation atau storage tombstone. Writer mengambil aggregate lock yang sudah berlaku terlebih dahulu (misalnya Expense, lalu upload intent, lalu MediaAsset). Setelah memperoleh RetentionSubject → LegalHoldSubject → LegalHoldCase, archive worker mengunci MediaAsset hanya untuk serialisasi source-association, mengambil snapshot source reference yang telah commit, lalu menulis generation map lengkap dan delete reservation secara atomik sebelum commit dan external I/O. Worker tidak mengunci Finance source aggregate atau UploadIntent sehingga tidak membentuk lock-order inversion. Writer yang commit sebelum lock worker akan masuk ke snapshot; writer yang menunggu setelah reservation ditolak. Preflight tanpa lock atau completeness query tertunda tanpa shared lock ini tidak cukup.

## 16. Lifecycle MediaAsset dan batas destruktif

### 16.1 Batas upload, claim, cleanup, dan lock order

V1 hanya mengaktifkan MediaAsset upload/scan/public delivery dan orphan cleanup yang disetujui. Finance evidence archive/original deletion serta generic Booking/Participant retention pada bagian berikut adalah future target; tidak ada worker atau migration V1 untuk mengaktifkannya.

Urutan lock kanonis upload intent adalah domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset. Penyelesaian upload mem-pin exact provider version dan mengubah AUTHORIZED → UPLOADED dengan lock intent dan MediaAsset. Claim mengunci owner aggregate → intent → MediaAsset, lalu secara atomik memasang source association dan mengubah UPLOADED → CLAIMED setelah pemeriksaan CLEAN/purpose/resource. Revoke/expiry memakai urutan intent → MediaAsset dan tidak dapat membalikkan CLAIMED. Asosiasi CMS/Catalog tanpa upload intent mengunci owning aggregate/revision → MediaAsset. Semua jalur association/claim menolak asset-wide latch storage_delete_reserved_at, storage_delete_started_at, atau storage_deleted_at.

SG-008 orphan cleanup lebih dulu mengunci hold yang relevan (RetentionSubject → LegalHoldSubject → LegalHoldCase), lalu MediaAssetUploadIntent → MediaAsset. Worker secara atomik mencadangkan intent DELETING/delete_reserved_at, MediaAsset.storage_delete_reserved_at, dan Outbox sebelum external I/O; worker tidak mengunci source aggregate/association row. Finance archive retention memakai RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset dan tidak mengunci Finance source aggregate atau UploadIntent. Pembuatan/penutupan hold memakai urutan RetentionSubject/LegalHoldSubject/LegalHoldCase/MediaAsset yang sama. Legacy hold mapping yang hilang atau ambigu menghasilkan quarantine/no-action.

Reservation asset-wide tidak dapat dibatalkan setelah commit. Sebelum provider request destruktif pertama, worker melakukan pemeriksaan final yang terserialisasi terhadap Legal Hold, source map, dependency, exact version, dan Outbox lease, lalu menetapkan storage_delete_started_at. Hold yang commit sebelum batas ini menghentikan deletion. Hold yang terlihat setelah archive copy tetapi sebelum batas ini mempertahankan source dan archive serta mengubah retention menjadi ON_HOLD. Hold yang datang lebih akhir mempertahankan verified archive dan seluruh copy yang tersisa serta menghentikan target destruktif berikutnya. Tidak ada DB lock selama external I/O. Hasil provider yang ambigu mempertahankan reservation dan retry exact version yang sama. Hanya konfirmasi provider bahwa exact version sudah tidak ada yang mengizinkan storage_deleted_at/DELETED. Reservation/start marker tidak pernah dibersihkan oleh retry, cancellation, atau restore; cancellation sebelum reservation boleh mencabut candidate tanpa latch.

### 16.2 Gate API dan command Outbox

API command bukan trust boundary terpisah dari retention. Upload completion, CMS/Catalog attach, Finance claim, revision publish, dan MakeMediaPublic mengunci owning aggregate/attempt terlebih dahulu, lalu UploadIntent bila berlaku, kemudian MediaAsset. API memvalidasi ulang purpose, owner/tenant, target binding, scan state, serta storage_delete_reserved_at/storage_delete_started_at/storage_deleted_at di bawah asset row lock. Lifecycle field non-null apa pun menolak association/claim/promotion/publication baru; tidak ada API yang boleh mengosongkan field tersebut. MakeMediaPublic hanya boleh mengosongkan scanner latch terpisah public_delivery_blocked_at.

Outbox event adalah internal command berversi: media.asset.orphan_cleanup.requested.v1, finance.evidence.archive.requested.v1, dan finance.evidence.original_delete.requested.v1. Reservation/state transition dan OutboxMessage terkait harus di-commit atomik. Payload hanya berisi opaque ID dan generation metadata; worker memuat ulang exact pinned source version, purpose, tenant/resource scope, storage coordinates, source map lengkap, dan Legal Hold dari row database otoritatif. Storage key, signed URL, bytes, NIK, atau PII tidak boleh dimasukkan ke payload/log/dead-letter.

Finance archive memiliki dua tahap durable. Archive worker menyalin dan memverifikasi exact source version di luar DB lock; transaksi berikutnya memeriksa ulang source-map equality dan Legal Hold, meng-commit metadata VERIFIED, lalu menerbitkan event original-delete. Delete worker menjalankan final fenced lease + source-map + archive integrity + Legal Hold check, meng-commit storage_delete_started_at, kemudian memanggil provider di luar DB lock. Hanya exact-version absence yang mengizinkan tombstone completion. At-least-once delivery memakai deterministic target/source-version/generation idempotency; lease fencing mencegah stale completion. Replay menjalankan ulang seluruh guard dan tidak pernah mengosongkan reservation atau start marker. Hold atau ketidakpastian mempertahankan kedua copy dan menghentikan delete stage.

## 17. Matriks rollback dan hasil yang diharapkan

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

## 18. Matriks pengujian konkurensi dan integrasi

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

## 19. Kepemilikan keputusan dan batas kontrak

Keputusan komersial dan batas operasional NUN dimiliki D2; model aggregate, state, dan pemilik data dimiliki [Domain Model D3](./DomainModel.md); dokumen ini menetapkan transaction context, isolation, lock order, idempotency, rollback, dan concurrency. Physical schema/FK/constraint/migration dimiliki D4; route/DTO/error/permission API dimiliki D5; module boundary dan Outbox envelope dimiliki D6; frontend contract D7; privacy/security D8; worker/storage/deployment runtime D9; test ID, acceptance, dan release gate D10. Peta pemilik keputusan lintas domain berada di [D10 §17.2.1](../testing/TestingStrategy.md).

PrivateTripRequest/Offer tidak menahan kapasitas; GROUP allocation dibuat ketika Offer diterima dan Booking dikonversi dalam satu transaction context. Expiry transaksi provider mengikuti konfigurasi/response Midtrans yang diverifikasi, sedangkan business deadline tetap mengikuti D2 §2.9. Tidak ada provider/HTTP/email/WhatsApp/scanner/object-storage call saat PostgreSQL transaction lock masih ditahan; Outbox mencatat efek setelah commit.

## 20. Acceptance dan bukti

Test ID, transaction/concurrency acceptance, CI/release gate, dan sign-off criteria dimiliki D10. Status implementasi, exact SHA, migration run, test evidence, blocker, serta environment verification hanya dicatat pada T.

