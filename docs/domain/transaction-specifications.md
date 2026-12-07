# Spesifikasi Transaksi dan Konsistensi

> **SG-003/SG-004 amendment notice:** The SG-003 PRE_TRIP snapshot/readiness lock protocol and SG-004 planned/actual overlap, row-lock, and atomic handoff protocols below are superseded for V1. No PRE_TRIP Preparation transaction or READY gate is required. Crew roster writes are simple Departure-scoped administrative transactions; no automated cross-Departure overlap/buffer validation or TripExecution handoff is required. See [controlled amendment](../implementation/sg-003-sg-004-operational-simplification-amendment.md). Remaining generic/SG-002 transaction rules are unaffected.


> Status: Spesifikasi desain V1, 4 Desember 2026. Dokumen ini menjadi acuan implementasi use case, repository transaction, constraint, dan pengujian PostgreSQL. Dokumen ini belum merupakan migration SQL atau kontrak API final.

## 1. Tujuan dan prinsip global

Dokumen ini menetapkan urutan operasi atomik, perlindungan konkurensi, idempotensi, dan efek setelah commit untuk transaksi inti Adventure Tour Operator Platform.

Prinsip wajib:

1. Satu use case aplikasi mengorkestrasi satu transaksi PostgreSQL untuk seluruh perubahan yang harus atomik.
2. Transaksi tidak mencakup panggilan HTTP, gateway, email, WhatsApp, object storage, atau layanan eksternal.
3. Semua harga dihitung di server dari katalog/kebijakan yang berlaku. Nilai harga dari browser tidak dipercaya.
4. Nominal uang menggunakan numeric dan satu kode mata uang yang konsisten dalam satu kewajiban.
5. Snapshot harga, syarat penawaran, dan kebijakan refund yang disetujui tidak berubah akibat perubahan master data.
6. Status Booking, PaymentObligation, PaymentSubmission, PaymentTransaction, Refund, Departure, dan TripExecution adalah state terpisah.
7. Setiap transisi status dilakukan melalui use case domain yang berwenang, dicatat pada history/audit yang sesuai.
8. Kegagalan sebelum commit membatalkan seluruh perubahan atomik; efek eksternal dijalankan setelah commit melalui Outbox.
9. Konflik kapasitas, unique constraint, dan idempotency ditangani sebagai hasil domain yang terdefinisi, bukan diabaikan.
10. DP V1 minimal 50% dan kurang dari 100%; FULL 100%. Semua Open Trip dan Private Trip mendukung DP. Pelunasan sisa paling lambat H-3 sebelum Departure. Pembayaran tahap terpilih yang berhasil diverifikasi (DP sesuai nominal DP yang dipilih atau FULL 100%) otomatis mengubah Booking menjadi CONFIRMED. Kebijakan refund peserta tetap menunggu NUN.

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
3. OperationalChecklist rows (khusus PRE_TRIP snapshot), urut berdasarkan UUID menaik.
4. ChecklistItem rows (khusus PRE_TRIP snapshot), urut berdasarkan UUID menaik.
5. PublicCheckoutContext rows (khusus checkout finalization), urut berdasarkan UUID menaik.
6. TemporaryRestrictedUpload rows (khusus checkout finalization), urut berdasarkan UUID menaik.
7. Booking rows, urut berdasarkan UUID menaik.
8. BookingCancellationRequest bila use case memutuskan cancellation.
9. PaymentObligation.
10. PaymentSubmission.
11. PaymentTransaction.
12. Refund.
13. DeparturePreparation (untuk readiness/reopen/TripExecution start).
14. TripExecution (existing row, atau insert di dalam transaksi start sebelum CrewRole/CrewProfile lock).
15. CrewRole rows, urut code menaik.
16. CrewProfile rows, urut UUID menaik.
17. DepartureParticipantAttendance rows, urut participant_reference/id.
18. DepartureCrewAssignment/CrewAssignment rows, urut UUID menaik.
19. DepartureHistoryRecord dan DepartureHistoryParticipant rows.

Konversi PrivateTripOffer adalah satu-satunya alur yang memakai urutan khusus: IdempotencyRecord (jika digunakan) → PrivateTripRequest → PrivateTripOffer → Departure → PublicCheckoutContext → TemporaryRestrictedUpload (urut UUID) → Booking → PaymentObligation. Tidak ada alur lain yang boleh mengunci PrivateTripOffer setelah mengunci Departure atau Booking. Dengan demikian tidak terbentuk siklus lock balik antara konversi quotation dan use case Booking lainnya. Checkout context/upload locks hanya digunakan pada finalization; upload-intent creation mengunci context → upload tanpa mengunci Departure/Booking, sedangkan cleanup hanya mengunci upload row dan tidak pernah mengambil lock parent.

- Pembatalan dan reschedule membaca departure_id Booking tanpa lock terlebih dahulu, mengunci Departure terkait, lalu mengunci Booking dan memvalidasi ulang departure_id. Jika departure berubah sebelum lock diperoleh, ulangi transaksi secara aman.
- Reschedule mengunci Departure asal dan tujuan dalam urutan UUID menaik, lalu Booking.
- Verifikasi pembayaran yang dapat mengubah Booking menjadi CONFIRMED harus membaca departure_id tanpa lock, lalu mengunci Departure → Booking → PaymentObligation → PaymentSubmission → PaymentTransaction → DepartureParticipantAttendance. Attendance registration dilakukan melalui Operations port dalam transaksi yang sama. Jika verifikasi tidak mengubah Booking status, tetap ikuti subset urutan yang sama.
- Booking confirmation, attendance marking, preparation, planned/actual crew, Departure schedule update, dan history finalization selalu mengunci Departure lebih dahulu. Booking confirmation tidak boleh mengunci Booking sebelum Departure.
- PRE_TRIP preparation create mengunci IdempotencyRecord → Departure → selected OperationalChecklist rows sorted → active ChecklistItem rows sorted; snapshot parent/children, hash, actor/time, AuditEvent, and OutboxMessage are committed atomically. Template-management writes lock template → item and never acquire Departure, preventing a reverse lock cycle.
- Preparation item update/READY/reopen mengunci Departure → DeparturePreparation → child records in stable ID order; every successful mutation increments parent version. Append locks Departure → source template/item → DeparturePreparation → child rows to preserve the canonical lock order, requires parent DRAFT, recomputes the hash over the full ordered snapshot set, and preserves all prior snapshot rows.
- TripExecution start mengunci Departure → DeparturePreparation only when the approved mandatory-preparation policy applies → TripExecution insert → CrewRole rows sorted → CrewProfile rows sorted → planned assignment rows. It rejects any unresolved PLANNED assignment, copies CONFIRMED rows only, marks them ACTUALIZED, and creates actual rows in the same transaction. If crew validation/handoff fails, TripExecution insert and all crew changes roll back.
- Material Departure schedule/route/Meeting Point changes mengunci Departure → DeparturePreparation → CrewProfile sorted → assignment rows; if Preparation is READY, the same transaction returns it to DRAFT, clears the current ready marker, increments version, and records system actor/reason/audit. Departure cancellation before execution locks Departure → Preparation and makes it CANCELLED. History finalization locks Departure → Preparation → history rows and snapshots the preparation state.
- Planned assignment create/replacement locks Departure → CrewRole rows sorted → CrewProfile rows sorted → planned assignment rows. Confirm/withdraw/cancel locks Departure → CrewProfile → planned row and validates expectedVersion. Actual add/remove locks Departure → TripExecution → CrewRole → CrewProfile → actual row. Departure schedule update locks Departure → DeparturePreparation → CrewProfile sorted → planned/actual assignment rows and revalidates overlap. CrewProfile deactivation locks CrewProfile and rejects while active PLANNED/CONFIRMED or IN_PROGRESS ACTIVE assignments exist; CrewRole deactivation locks the role row and prevents new assignment but does not rewrite existing/history rows.
- Attendance marking locks Departure → attendance rows sorted. History finalization locks Departure → DeparturePreparation → attendance rows sorted → history rows, so the archived preparation and participant facts share one consistent snapshot. Booking confirmation adds Booking/Payment locks before attendance according to the canonical order.
- History correction setelah finalization mengunci Departure → current history revision → participant snapshots; revision lama tidak diubah.
- Jangan menahan lock sambil menunggu tindakan manusia, provider, atau layanan eksternal.
- Deadlock PostgreSQL tetap mungkin terjadi karena operasi lain; tangani SQLSTATE deadlock dengan retry terbatas pada keseluruhan use case yang idempoten.

### 2.3 Batas waktu dan retry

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
- Kebijakan refund yang wajib ditampilkan/disetujui tersedia. Rekomendasi engineering: paid public checkout production diblokir bila tidak ada refund policy resmi yang published, ditampilkan, disetujui, dan disimpan sebagai immutable snapshot. Ini masih PENDING NUN/go-live decision; sistem tidak boleh mengarang aturan.

Hasil kalkulasi awal bukan reservasi dan tidak menjamin slot tersedia. Harga dan kelayakan diperiksa kembali saat transaksi.

### 4.2 Upload evidence sebelum transaksi Booking

Upload KTP terjadi sebelum Booking/BookingParticipant permanen ada dan tidak boleh dipaksakan ke dalam SQL transaction Booking.

1. Website membuat PublicCheckoutContext dengan expiry terbatas dan CheckoutParticipantSlot yang dibuat server.
2. Browser meminta TemporaryRestrictedUpload intent untuk slot yang benar; backend memberi write-only short-lived authorization untuk satu object di private quarantine storage.
3. Browser mengunggah KTP; backend memverifikasi object/checksum/size dan scanner memprosesnya di luar transaksi Booking.
4. Checkout hanya dapat difinalisasi setelah setiap KTP wajib berstatus CLEAN. TemporaryRestrictedUpload harus terikat pada PublicCheckoutContext + CheckoutParticipantSlot, belum expired, dan belum claimed.
5. Upload authorization bukan akun pelanggan, login, OTP, invitation link, atau payment link. Tidak dikirim keluar dari sesi website.
6. File tetap private dan tidak menjadi MediaAsset. Detail lifecycle, retry, cleanup, RBAC, dan audit ada di [Restricted Evidence dan Checkout Upload Contract](../implementation/restricted-evidence-and-checkout-upload-contract.md).

> Detailed checkout session, upload security, data field, migration, and acceptance contract: [SG-001 Design V1](../implementation/sg-001-booking-public-checkout-design.md). Context and upload rows are temporary intake state; they do not replace Booking or RestrictedEvidenceRecord.

### 4.2.1 Urutan transaksi Booking

1. Mulai transaksi dan klaim IdempotencyRecord.
2. Untuk Open Trip, kunci Departure. Untuk Private Trip, gunakan urutan khusus PrivateTripRequest → PrivateTripOffer → Departure.
3. Kunci PublicCheckoutContext, lalu TemporaryRestrictedUpload rows berdasarkan UUID menaik. Validasi cookie credential/context target, status/expiry/count, slot membership, exact object version/checksum, scan CLEAN, belum expired, dan belum claimed. Lock context/upload setelah Departure/Offer sesuai urutan kanonis; jangan melakukan storage/scanner call saat lock ditahan.
4. Revalidasi status Departure/Offer, booking window, package, Meeting Point, participant count, refund-policy snapshot requirement, dan kapasitas.
5. Hitung ulang harga dari data server yang konsisten.
6. Buat Booker sesuai aturan no-PII-dedup; buat Booking berstatus awal `PENDING_PAYMENT`.
7. Buat satu BookingParticipant per peserta dengan `checkout_participant_slot_id` yang sesuai, dan RestrictedEvidenceRecord untuk setiap KTP wajib; ubah TemporaryRestrictedUpload terkait menjadi CLAIMED dengan exact object version dan encryption key reference yang telah diverifikasi. Composite participant+booking FK dan deferred slot/evidence guard mencegah cross-booking atau cross-slot association.
8. Buat add-on, snapshot harga/syarat/refund policy, dan satu PaymentObligation dengan payment plan yang dipilih.
9. Buat CapacityAllocation ACTIVE dan perbarui counter kapasitas dalam transaksi yang sama.
10. Buat BookingStatusHistory (bukan DepartureHistory), AuditEvent, OutboxMessage, dan selesaikan PublicCheckoutContext menjadi COMPLETED.
11. Simpan hasil idempotensi dan commit.

**Attendance tidak termasuk transaksi checkout:** Booking tetap `PENDING_PAYMENT`; tidak ada `DepartureParticipantAttendance` yang dibuat. Saat Booking kemudian berubah menjadi `CONFIRMED`, gunakan transaksi konfirmasi terpisah yang mengunci Departure → Booking → PaymentObligation/Submission/Transaction → attendance rows, lalu panggil Operations registration port. Booking status CONFIRMED dan seluruh attendance registration harus commit atau rollback bersama.

Private Trip Offer acceptance uses the same inline participant/evidence contract: the checkout context is bound to the exact Offer, the submitted participant count equals the immutable Offer participant_count, each participant slot has one CLEAN KTP upload intent, and the Offer can be accepted/converted only once. The upload context does not replace Offer-recipient verification; the existing verified recipient access contract remains required.

**Re-scope SG-001 — direct participant checkout:** seluruh data peserta dikumpulkan pada form per orang di halaman checkout website publik. Checkout mengirim `participants[]`; satu Booker dapat mengisi seluruhnya dan mengirim satu Booker-level attestation. Backend membuat satu BookingParticipant per orang dalam transaksi Booking dan menyimpan slot ID yang sesuai. Tidak ada akun pelanggan, participant-intake token, invitation link, delivery channel, OTP, expiry, atau reissue. Backend menggunakan anonymous checkout context + participant slots untuk mengikat temporary KTP upload ke orang yang benar; mekanisme ini bukan alur login atau intake terpisah. `BookingParticipant.full_name` NOT NULL memastikan Booking tidak dibuat dengan placeholder kosong. SG-001 Prisma/SQL migration dan API contract telah merged ke main melalui PR #40; RestrictedEvidenceRecord permanen dibuat dan dihubungkan ke participant saat Booking berhasil. Kontrak payload/alur berada pada [API Booking & Payment](../api/api-contracts-booking-payment-v1.md) dan [Restricted Evidence dan Checkout Upload Contract](../implementation/restricted-evidence-and-checkout-upload-contract.md).

Jika langkah apa pun gagal, rollback juga mengembalikan counter kapasitas. Object storage/scanner tidak menjadi bagian transaksi SQL: file CLEAN telah diverifikasi sebelum transaksi; bila transaksi gagal, upload tetap temporary dan claim DB rollback. Cleanup worker hanya dapat menghapus object setelah berhasil me-reserve status DELETING pada row upload, sehingga tidak ada penghapusan object di tengah claim. Implementasi boleh mengalokasikan counter sebelum insert Booking atau setelah insert Booking, selama semua perubahan satu transaksi dan urutan lock konsisten.

### 4.3 Rumus kapasitas Open Trip

Untuk Departure dengan `capacity_unit = PARTICIPANT`:

- `requested_units = jumlah peserta aktif yang akan dipesan`.
- Conditional update hanya berhasil jika Departure masih menerima booking dan `capacity_allocated + requested_units <= capacity_total`.
- Jika tidak ada baris yang berubah, kembalikan hasil kuota tidak tersedia.
- `participant_count`, jumlah peserta aktif, `capacity_units`, dan counter harus konsisten setelah commit.

Setiap peserta harus mengisi data miliknya sendiri pada record peserta masing-masing; data satu peserta tidak boleh disalin otomatis untuk memenuhi peserta lain. Harga per peserta, add-on, diskon, biaya, dan pajak dibekukan pada snapshot. Perubahan harga katalog setelah commit tidak mengubah tagihan Booking.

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
3. Validasi bahwa Offer milik Request yang benar, Request belum CONVERTED/CANCELLED/CLOSED, Offer berstatus SENT, belum kedaluwarsa, belum diterima, pelanggan berhak menerimanya, serta jadwal, agreed participant_count, Meeting Point, dan itinerary yang disepakati sudah terisi pada snapshot.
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

Alokasi selalu mencatat Departure, Booking, allocation_sequence, capacity_units, participant_count, status, dan waktu. Hanya satu alokasi ACTIVE per Booking pada satu waktu.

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
- jumlah peserta aktif vs participant_count;
- kesesuaian Departure Booking dan Allocation;
- kapasitas tidak melebihi total.

Mismatch menghasilkan temuan audit/alert. Koreksi dilakukan melalui use case administratif terkontrol, bukan update manual tanpa jejak.

## 7. Pembayaran FULL atau DP + BALANCE

### 7.1 Kewajiban dan pilihan pembayaran

Satu Booking memiliki satu PaymentObligation. Pilihan V1:
- `FULL`: satu transaksi pembayaran untuk seluruh amount_due; atau
- `DEPOSIT_AND_BALANCE`: satu transaksi DP minimal 50% dan kurang dari 100%, lalu satu transaksi pelunasan seluruh sisa kewajiban.

Cicilan bertahap di luar dua tahap tersebut tidak didukung. Untuk `DEPOSIT_AND_BALANCE`, nominal DP harus minimal `ROUND(amount_due * 0.50, 2)` dan lebih kecil dari `amount_due`; satu kali BALANCE adalah `amount_due - deposit_amount`. Nominal yang dipilih/ditetapkan harus divalidasi server-side dan tidak boleh kurang dari batas minimum atau membuat total pembayaran melebihi kewajiban. FULL tetap membayar 100% dalam satu tahap. Pelunasan sisa wajib paling lambat H-3; aturan pembayaran terlambat/expiry tetap menunggu keputusan.

Untuk rencana DP, batas minimum dihitung dengan `ROUND(amount_due * 0.50, 2)`; `deposit_amount` aktual dapat lebih besar dari batas minimum tetapi harus kurang dari `amount_due`. BALANCE adalah sisa `amount_due - deposit_amount`. Semua nilai menggunakan mata uang yang sama.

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
8. Hitung ulang jumlah terbayar dan saldo kewajiban dari transaksi yang diakui.
9. Perbarui status PaymentObligation dan, hanya jika aturan konfirmasi terpenuhi, transisikan Booking.
10. Jika transisi Booking menjadi CONFIRMED, kunci `DepartureParticipantAttendance` setelah PaymentTransaction dan daftarkan seluruh peserta melalui Operations port dalam transaksi yang sama. Jika port gagal, rollback juga PaymentVerification/PaymentTransaction dan status CONFIRMED.
11. Buat audit dan outbox; commit.

Submission yang ditolak tetap menjadi riwayat. Pengiriman ulang membuat submission baru. Submission yang sudah diterima tidak dapat diverifikasi ulang.

### 7.4 Invariant tahap

- FULL eksklusif dengan DEPOSIT/BALANCE.
- DEPOSIT hanya dapat diakui satu kali.
- BALANCE hanya dapat diakui setelah DP diakui dan nilainya sama dengan sisa kewajiban.
- FULL harus sama dengan seluruh amount_due.
- Nominal kurang/lebih tidak otomatis menandai tahap lunas; masuk exception/review dengan keputusan eksplisit.
- Unique constraint per obligation/stage dan unique payment_submission_id menjadi pertahanan database; lock PaymentObligation menegakkan kombinasi tahap.
- Webhook provider menggunakan provider event/reference unik dan signature verification sebelum transaksi pengakuan.

Status PaymentObligation diturunkan dari amount_due, PaymentTransaction yang diakui, dan refund yang selesai. Jangan menjumlahkan submission yang belum diverifikasi.

## 8. Pembatalan dan refund

### 8.1 Pembatalan Booking
V1 tidak menyediakan public refund request form. Pelanggan menghubungi Admin melalui kanal resmi (telepon/WhatsApp); Admin memeriksa Booking dan pembayaran lalu mencatat Refund request/decision di Dashboard. Admin mencatat alasan, nominal yang diminta/disetujui, aktor, dan bukti transfer. Status PAID hanya ditetapkan setelah transfer sukses, payout_reference dan proof_media_asset_id tersedia, serta agregat payout memenuhi approved_amount.



Pembatalan terdiri dari pengajuan (case) dan keputusan. Mengajukan pembatalan tidak otomatis mengubah status Booking, melepas kapasitas, atau membuat payout.

**Pengajuan cancellation:**
1. Validasi Booking masih dapat dimintakan pembatalan dan pemohon berwenang.
2. Buat `booking_cancellation_requests` dengan requester type, alasan/kategori, waktu, dan snapshot konteks kebijakan.
3. Partial UNIQUE memastikan maksimal satu request SUBMITTED/UNDER_REVIEW per Booking.
4. Booking dan CapacityAllocation tidak berubah hanya karena request dibuat.

**Keputusan cancellation:**
1. Baca departure_id Booking, kunci Departure, lalu kunci Booking dan validasi ulang departure_id/status.
2. Kunci cancellation request yang diputuskan dan PaymentObligation bila ada, mengikuti urutan lock kanonis.
3. Validasi kewenangan reviewer, status request, waktu keberangkatan, dan aturan pembatalan.
4. Catat keputusan, aktor, waktu, alasan, dan evaluasi policy snapshot.
5. Jika disetujui, transisikan Booking ke CANCELLED melalui use case Booking.
6. Terapkan keputusan kapasitas dari policy/operational rule: RELEASED untuk slot yang boleh dijual kembali, atau tetap ACTIVE sementara bila NUN secara eksplisit harus menahan slot. Jangan menyimpulkan dari DP hangus atau status refund. Setiap perubahan allocation/counter tetap idempoten dan atomik.
7. Buat kewajiban/record refund bila diperlukan sesuai kebijakan; jangan menandainya selesai.
8. Simpan status history, audit, outbox, lalu commit.

Jika kebijakan menyatakan slot dilepas, pelepasan kapasitas tidak menunggu payout refund. Kegagalan payout tidak boleh mengembalikan Booking menjadi aktif. Request yang ditolak/ditarik tetap menjadi histori dan Booking tetap pada status sebelumnya.

### 8.2 Kebijakan refund

- Kebijakan yang berlaku saat pelanggan menyetujui Booking dibekukan pada booking_refund_policy_snapshots.
- Kelayakan, nominal, potongan, batas waktu, dan perlakuan DP untuk pembatalan peserta belum final sampai dikonfirmasi NUN ADVENTURE.
- Pembatalan peserta dan pembatalan oleh NUN adalah aggregate/proses terpisah. Pembatalan Departure oleh NUN memberi setiap Booking terdampak pilihan refund 100% atau reschedule ke tanggal lain tanpa biaya tambahan.
- Bila tidak ada kebijakan aktif, sistem tidak boleh mengarang angka refund. Keputusan harus masuk review/manual sesuai aturan go-live yang disetujui.
- Kebijakan yang diubah berlaku ke Booking baru sesuai effective period; jangan mengubah snapshot Booking lama.

### 8.3 Persetujuan dan payout refund

Refund memiliki lifecycle tersendiri: REQUESTED → APPROVED/REJECTED → PROCESSING → PAID atau CANCELLED sesuai kebijakan final. Kegagalan transfer adalah status attempt, bukan kegagalan terminal kewajiban Refund.

Saat menyetujui:
1. Kunci Booking, lalu PaymentObligation, kemudian PaymentTransaction sumber, lalu Refund sesuai urutan lock kanonis.
2. Hitung jumlah refund yang sudah selesai dan jumlah yang sudah disetujui/berkomitmen tetapi belum selesai.
3. Pastikan total komitmen refund pada PaymentObligation tidak melebihi total pembayaran bersih yang diterima dan akumulasi refund pada PaymentTransaction sumber tidak melebihi nominal transaksi tersebut.
4. Pastikan approved_amount tidak melebihi requested_amount dan mata uang cocok.
5. Simpan aktor, alasan, nominal, dan status persetujuan.

Refund baru PAID setelah agregat payout sukses memenuhi approved_amount dan setiap payout sukses memiliki payout_reference serta proof_media_asset_id. Finance mengakui fakta refund selesai; perubahan status Booking tidak menulis ulang transaksi pembayaran.

### 8.4 Pembatalan Departure oleh NUN

Pembatalan oleh operator tidak menggunakan `booking_cancellation_requests`, karena tabel tersebut merekam permintaan pembatalan pelanggan. Operator cancellation dimulai dari satu `departure_cancellation_events` pada Departure, lalu satu `departure_cancellation_resolutions` per Booking terdampak.

1. Admin berwenang mencatat alasan dan membatalkan Departure melalui transisi yang sah.
2. Sistem mengambil daftar Booking terdampak dan membuat resolution idempoten per Booking.
3. Setiap pelanggan memilih `FULL_REFUND` atau `RESCHEDULE`; pilihan dicatat bersama aktor/waktu dan tidak boleh diganti diam-diam setelah diproses.
4. `FULL_REFUND` mengembalikan 100% dana yang telah diterima tanpa potongan. Karena satu Booking dapat memiliki transaksi DP dan BALANCE terpisah, sistem membuat satu Refund per PaymentTransaction sumber yang perlu dikembalikan; seluruh Refund ditautkan ke satu resolution. Status masing-masing Refund PAID hanya setelah payout aktual dan payout_reference serta proof_media_asset_id tercatat.
5. `RESCHEDULE` memindahkan alokasi ke Departure tujuan yang tersedia tanpa biaya tambahan. Harga awal/snapshot tetap dipertahankan; tidak ada repricing tambahan kepada pelanggan.
6. Kedua opsi dicatat di audit log dan outbox; notifikasi gagal tidak membatalkan keputusan yang sudah commit.

Alur ini hanya untuk pembatalan oleh NUN (misalnya cuaca/force majeure atau kuota tidak terpenuhi). Ini tidak menetapkan kelayakan/nominal refund untuk pembatalan yang diminta peserta.

## 9. Reschedule Booking

Reschedule adalah pemindahan alokasi, bukan pembatalan lalu booking baru.

Baseline V1:
- Hanya Booking pada status dan rentang waktu yang diizinkan kebijakan yang dapat dipindah.
- Reschedule harus memiliki persetujuan aktor dan alasan.
- Harga awal tetap menjadi snapshot historis. Selisih harga, biaya perubahan, atau pengembalian selisih dibuat sebagai adjustment/charge/refund yang terpisah dan dapat diaudit.
- Repricing otomatis belum ditetapkan; aturan final harus disepakati sebelum implementasi.

Dalam satu transaksi:
1. Baca Departure asal Booking.
2. Kunci Departure asal dan tujuan dengan urutan UUID menaik.
3. Kunci Booking dan validasi ulang Departure asal serta status.
4. Validasi Departure tujuan, produk/tipe partisipasi, tanggal, booking window, kapasitas, dan syarat.
5. Alokasikan kapasitas tujuan terlebih dahulu.
6. Perbarui referensi Departure Booking dan buat CapacityAllocation baru dengan allocation_sequence berikutnya.
7. Lepaskan alokasi asal dan kurangi counter asal.
8. Buat snapshot perubahan/adjustment bila ada, status history, audit, dan outbox.
9. Commit.

Jika alokasi tujuan gagal, seluruh transaksi rollback dan alokasi asal tetap aktif. Satu Booking hanya boleh memiliki satu alokasi ACTIVE setelah commit.

## 10. Departure execution dan historical roster

`trip_executions` adalah catatan pelaksanaan operasional untuk satu Departure (UNIQUE `departure_id`), bukan arsip historis dan bukan sumber roster utama. ON_TRIP/POST_TRIP ChecklistRecord, actual CrewAssignment, dan operational notes menaut ke TripExecution. PRE_TRIP disimpan pada DeparturePreparation; planned crew disimpan pada DepartureCrewAssignment.

### 10.1 SG-003 — PRE_TRIP preparation transaction contracts

**Create and snapshot**
1. Claim IdempotencyRecord; same key/same payload returns the original preparation, same key/different payload conflicts.
2. Lock Departure and verify it is eligible, not cancelled, and has no TripExecution.
3. Lock explicitly selected OperationalChecklist rows and active ChecklistItem rows in deterministic UUID order. Reject inactive/wrong-scope/duplicate/foreign templates, inactive items, or a selected template with no active items.
4. Create exactly one DeparturePreparation (DRAFT, version 1), snapshot active PRE_TRIP template/item fields and source IDs, and compute lowercase SHA-256 hex over canonical UTF-8 JSON with fixed field order (sourceChecklistId, sourceChecklistItemId, checklistNameSnapshot, scopeSnapshot, itemLabelSnapshot, sortOrderSnapshot, isRequiredSnapshot); sort templates by UUID and items by sort_order then item UUID. The empty applicable set hashes the canonical empty array. Persist actor/time.
5. Write AuditEvent and OutboxMessage in the same transaction; no external calls or evidence upload occur.

**Update checklist / append**
- Item update/READY/reopen locks Departure → Preparation → child row(s); require expectedVersion and increment parent version on every accepted mutation. Append locks Departure → source OperationalChecklist/ChecklistItem → Preparation → child rows to preserve canonical lock order.
- COMPLETED captures actor/time from server. SKIPPED is allowed only for optional snapshot items and requires non-empty notes as the skip reason. Reopen an item to PENDING only while parent is DRAFT and with a separate non-empty reason/audit.
- Append is allowed only while parent is DRAFT, only from an active PRE_TRIP template/item, requires reason/audit, and inserts a new immutable source snapshot; recompute template_set_hash over the complete ordered snapshot set and clear no_checklist_reason; never rewrite/delete existing snapshot rows.

**Mark READY / reopen**
- Lock Departure → Preparation → child rows; verify expectedVersion and every required item COMPLETED. Empty child set requires explicit no-checklist reason.
- READY sets server ready actor/time and increments version. Reopen requires permission, non-empty reason, and audit; clears the current ready marker, records last reopen metadata, sets DRAFT, and increments version. CANCELLED is terminal.

**Execution start / schedule change / cancellation / history**
- Execution start locks Departure → Preparation when the approved mandatory-preparation policy applies, validates READY/expected version, inserts TripExecution, then locks referenced CrewRole rows by code and CrewProfile rows by UUID before planned/actual assignment rows. It rejects unresolved PLANNED rows, copies CONFIRMED rows only, marks sources ACTUALIZED, and writes audit/outbox atomically. Failure rolls back TripExecution and leaves Preparation READY.
- Material schedule/route/Meeting Point change locks Departure → Preparation and invalidates READY to DRAFT in the same transaction. Non-material display edits do not invalidate readiness.
- Departure cancellation before TripExecution start makes Preparation CANCELLED atomically. If execution already exists, use TripExecution ABORTED lifecycle; do not mutate preparation.
- Departure History finalization locks Departure → DeparturePreparation → TripExecution → CrewRole rows by code → CrewProfile rows by UUID → attendance rows → planned/actual assignment rows → history rows; it snapshots preparation status/version/hash, participant facts, and planned/actual crew with display-name snapshots. Previous history revisions remain immutable.

1. Sebelum perjalanan, manifest operasional dibentuk hanya dari Booking CONFIRMED/BookingParticipant yang memiliki allocation aktif pada Departure tersebut. Booking PENDING_PAYMENT tidak masuk manifest.
2. Ketika Booking berubah menjadi CONFIRMED, Booking confirmation use case membuat satu DepartureParticipantAttendance ACTIVE/PENDING/PENDING per BookingParticipant melalui Operations port dalam transaksi yang sama; initial checkout PENDING_PAYMENT tidak membuat attendance row. Trigger CONFIRMED telah diputuskan: DP terverifikasi sesuai nominal DP yang dipilih (minimal 50%, kurang dari 100%) atau FULL 100% terverifikasi. Admin/Operations kemudian mencatat registrationStatus ACTIVE/CANCELLED/RESCHEDULED, attendanceStatus PENDING/PRESENT/ABSENT, dan departureStatus PENDING/DEPARTED/NOT_DEPARTED. ABSENT otomatis NOT_DEPARTED; PRESENT dapat berakhir DEPARTED atau NOT_DEPARTED.
3. Perubahan roster/attendance harus dilakukan oleh role yang berwenang dan menghasilkan audit event; jangan menyalin NIK penuh ke manifest atau audit.
4. If NUN approves the recommended mandatory-preparation policy, TripExecution start requires DeparturePreparation READY (no-checklist reason wajib jika snapshot kosong); until approval, this is a documented recommendation, not an active runtime rule. The transaction locks Departure → Preparation when applicable → inserts TripExecution → locks referenced CrewRole rows by code → CrewProfile rows by UUID → planned assignment rows. It rejects unresolved PLANNED rows, copies only CONFIRMED rows into actual CrewAssignment, marks sources ACTUALIZED, and commits audit/outbox atomically. Planned/actual facts remain separate; actual add/remove after start uses reason/audit.
5. Saat Departure ditutup selesai atau dibatalkan, sistem membuat `departure_history_records` dan `departure_history_participants` sebagai snapshot immutable, termasuk Booking/Participant Reference, itinerary/Meeting Point, kru, ringkasan operasional, dan attendance/final roster.
6. Jika Departure dibatalkan sebelum TripExecution dimulai, historical record tetap dapat dibuat dengan `trip_execution_id` nullable.
7. Koreksi historis membuat revision baru; tidak menimpa revision lama. Data personal pada snapshot diminimalkan dan dapat dianonimkan melalui proses privacy terkontrol bila dasar retensinya berakhir.
8. Restricted evidence disimpan terpisah dalam encrypted private object storage. Pengambilan, akses, ekspor, dan disclosure dicatat di audit log dengan reason/legal basis; audit tidak menyimpan dokumen/NIK penuh.
9. Legal Hold menangguhkan deletion hanya pada subject yang dicatat pada case aktif. Setelah hold ditutup dan masa retensi berakhir, proses erasure/anonymization dapat dilanjutkan.

Status allowlist Departure dan TripExecution tetap ditutup setelah state machine lintas domain diaudit; aturan snapshot/attendance di atas tidak bergantung pada tebakan status.

### 10.2 SG-004 — planned/actual crew assignment transactions

**Create planned assignment**
1. Claim IdempotencyRecord; same key/same payload returns the original row, same key/different payload conflicts.
2. Lock Departure; reject if TripExecution already exists or Departure is not assignable.
3. Lock CrewRole rows by code, then CrewProfile rows by UUID. Require the role to be active for a new assignment and CrewProfile ACTIVE.
4. Lock/re-read overlapping planned and IN_PROGRESS actual assignment rows after the CrewProfile lock. Apply the approved overlap buffer (baseline 0 minutes until NUN decides otherwise); reject conflict with CREW_SCHEDULE_CONFLICT.
5. Insert PLANNED row with actor/time, version 1, AuditEvent and OutboxMessage in the same transaction. Never hard-delete assignment history.

**Confirm / withdraw / cancel / replace**
- Confirm locks Departure → CrewProfile → planned row, checks expectedVersion and captures confirming actor/time. Whether confirmation represents Admin offline confirmation or crew self-acceptance remains a NUN policy gate.
- Withdraw/cancel locks the same resources, requires non-empty reason, changes state and records actor/time/audit; terminal rows are immutable.
- Replace locks Departure → new CrewRole → old/new CrewProfile rows sorted → old/new planned rows. In one transaction mark old row SUPERSEDED with reason and insert a new PLANNED row; overlap validation occurs after all locks.
- Every POST command uses Idempotency-Key; PUT edits use expectedVersion. Every accepted planned-row mutation increments version.

**TripExecution start handoff**
- Claim IdempotencyRecord, lock Departure, and lock DeparturePreparation only if the approved SG-003 mandatory-preparation policy requires it.
- Insert TripExecution within the uncommitted transaction, then lock all referenced CrewRole rows by code, CrewProfile rows by UUID, and all planned rows in stable ID order. A role deactivated after its planned assignment was created does not invalidate that existing plan or block its handoff; it only blocks new assignments.
- Reject start if any planned assignment remains PLANNED; Admin must confirm it or transition it to WITHDRAWN/CANCELLED/SUPERSEDED with reason. Do not add a NOT_ACTUALIZED status.
- Copy each CONFIRMED planned row exactly once into an ACTIVE CrewAssignment with source_planned_assignment_id and matching Departure/CrewProfile/role; transition source to ACTUALIZED. Source rows already terminal are not copied.
- Write AuditEvent/OutboxMessage atomically. Retry with the same key returns the same TripExecution and actual crew; any failure rolls back TripExecution and all handoff changes.

**Actual add/remove and CrewProfile lifecycle**
- Ad-hoc actual add locks Departure → TripExecution → active CrewRole → CrewProfile → CrewAssignment; require TripExecution IN_PROGRESS, operations.crew.actual.manage, and a non-empty API `reason` persisted in `CrewAssignment.notes`, plus overlap validation. source_planned_assignment_id is NULL.
- Actual removal locks the same resources, requires reason and expectedVersion, and changes ACTIVE → REMOVED with actor/time/audit. No hard delete.
- COMPLETED/ABORTED freezes actual CrewAssignment rows. An IN_PROGRESS actual assignment reserves the CrewProfile until execution becomes terminal, so overruns block conflicting future planned assignments.
- CrewProfile INACTIVE/ARCHIVED transition locks the profile and is rejected while PLANNED/CONFIRMED planned rows or ACTIVE assignments on IN_PROGRESS executions remain.
- CrewRole code is immutable. Deactivation prevents new assignments but does not rewrite existing planned/actual rows or history.

**Departure schedule changes and history**
- Material Departure schedule changes lock Departure → DeparturePreparation → CrewProfile rows sorted → planned/actual assignment rows; reject changes after TripExecution exists and reject any newly created overlap.
- Departure History finalization locks Departure → DeparturePreparation when applicable → TripExecution → CrewRole rows by code → CrewProfile rows by UUID → attendance rows → planned/actual assignment rows → history rows. Snapshot planned and actual crew separately, including role code/display-name and CrewProfile display-name snapshots, status, source link, and transition reasons. Never include phone_private or credentials.
- Use READ COMMITTED with CrewProfile row-lock then re-query overlap state, or SERIALIZABLE with bounded retry. REPEATABLE READ without a serializable retry strategy is not accepted for these write paths.

## 11. Booking expiry dan worker

Expiry hanya berlaku pada Booking/hold yang memang memiliki expires_at atau payment deadline dan statusnya memenuhi aturan kedaluwarsa. Jangan menganggap semua Booking otomatis expired hanya karena belum lunas tanpa kebijakan eksplisit.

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

## 15. Keputusan bisnis/teknis yang masih terbuka

Tidak boleh diisi dengan asumsi implementasi:

1. Penanganan pembayaran terlambat/expiry dan mekanisme operasional penetapan nominal DP di atas batas minimum bila pilihan tersebut dibuka.
2. Kebijakan refund peserta, termasuk DP, pembatalan oleh peserta, cuaca/keselamatan, dan pengecualian. Operator cancellation 100% refund atau reschedule tanpa biaya sudah disepakati.
3. Apakah slot Private Trip perlu ditahan sementara sebelum offer diterima.
4. Aturan expiry/pembayaran terlambat dan transisi Booking untuk pembayaran yang tidak memenuhi tahap DP/FULL yang dipilih.
5. Kebijakan reschedule, biaya/selisih harga, batas waktu, dan batas frekuensi.
6. Apakah Booking unpaid memiliki hold expiry; durasi dan perilaku setelah deadline.
7. Apakah kapasitas GROUP selalu satu unit per booking atau perlu unit konfigurasi yang lebih fleksibel.
8. Durasi retensi per kategori PII/evidence; field peserta wajib sudah dikonfirmasi dan tercatat pada Client Decision Register.
9. Retensi idempotency record, outbox, audit, dan proses erasure/anonymization.
10. Provider pembayaran dan kanal notifikasi yang akan digunakan.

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


## Keputusan pembayaran dan intake yang telah dikonfirmasi (6 Desember 2026)

- Payment plan: FULL 100% atau DEPOSIT_AND_BALANCE dengan DP minimal 50% dan satu kali pelunasan seluruh sisa; semua Open Trip dan Private Trip mendukung DP. Tidak ada installment ketiga.
- Deadline pelunasan: paling lambat H-3 sebelum keberangkatan.
- Payment methods target: QRIS, Virtual Account, e-Wallet. Provider selection/integration is an engineering dependency.
- Admin manual reconciliation diperbolehkan setelah memeriksa rekening/provider dashboard; bukti submission bukan payment fact. Under/overpayment tidak otomatis dianggap lunas.
- Data Pemesan terpisah dari `participants[]`. Seluruh form peserta diselesaikan langsung pada checkout website dalam satu sesi, satu object per orang; satu Booker-level attestation mencakup seluruh pengajuan. Tidak ada konfirmasi individual peserta, customer-facing participant intake link/token/OTP atau endpoint intake terpisah. Internal `CheckoutParticipantSlot` tetap merupakan identifier teknis untuk mengikat temporary KTP upload ke peserta yang tepat. NIK/KTP tetap memakai restricted encrypted handling.
- Booking confirmation trigger telah diputuskan product owner: verified selected DP stage (minimum 50%, below 100%) or verified FULL (100%) automatically changes Booking to CONFIRMED.

