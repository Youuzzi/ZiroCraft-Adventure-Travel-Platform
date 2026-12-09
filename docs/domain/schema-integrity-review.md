# Hasil Review Integritas Skema PostgreSQL

> **HISTORICAL REVIEW — 4 DECEMBER 2026; NOT A CURRENT POLICY OR SCHEMA CONTRACT.** Findings accepted from this review were reconciled into the Logical Schema, Data Dictionary, DDL Design, and later migrations. Some decision statements below predate confirmed SG-001 policy and must not be treated as current (notably Booking confirmation after DP/FULL). Use [schema DDL audit](./schema-ddl-audit.md), [Status Lifecycle Catalog](./status-lifecycle-catalog.md), and current API/business contracts for the authoritative baseline; the scenario matrix remains reusable input for integration/concurrency tests.

## Ringkasan

Rancangan awal sudah mencerminkan keputusan bisnis V1. Review menemukan aturan yang perlu ditegaskan agar relasi lintas tabel tidak hanya bergantung pada validasi aplikasi. Fokus review adalah konsistensi referensi, idempotensi, kapasitas bersamaan, dan batas uang.

## Temuan dan keputusan desain

### 1. Konsistensi Booking, Departure, dan Capacity Allocation

FK sederhana hanya membuktikan bahwa Departure dan Booking ada. FK tersebut belum membuktikan bahwa Departure yang dipilih Booking memang milik produk perjalanan yang sama, atau bahwa CapacityAllocation merujuk ke Departure yang tercantum pada Booking.

Penguatan:
- Tambahkan UNIQUE komposit yang diperlukan sebagai target FK.
- `departures(price_package_id, travel_product_id)` harus merujuk ke paket yang benar-benar dimiliki produk tersebut.
- `bookings(departure_id, travel_product_id)` harus cocok dengan Departure.
- `capacity_allocations(booking_id, departure_id)` harus cocok dengan pasangan Booking–Departure.
- Satu alokasi ACTIVE per Booking dijaga dengan partial unique index.
- Perubahan jumlah peserta, departure, dan alokasi harus dilakukan melalui satu use case transaksional.

### 2. Penghitung kapasitas

`capacity_allocated` dipertahankan sebagai penghitung/cache untuk operasi cepat, tetapi bukan sumber kebenaran terpisah. Baris `capacity_allocations` adalah catatan alokasi. Perubahan keduanya harus atomik dan dikunci pada baris Departure.

Wajib ada rekonsiliasi yang membandingkan `capacity_allocated` dengan jumlah `capacity_units` pada alokasi ACTIVE. Jangan memperbaiki selisih dengan update manual tanpa audit.

Aturan:
- OPEN_TRIP: `capacity_units` sama dengan jumlah peserta yang dialokasikan.
- PRIVATE_TRIP dengan unit GROUP: satu rombongan memakai satu unit GROUP; `participant_count` tetap menyimpan jumlah orang.
- Pembatalan, kedaluwarsa, perubahan jumlah peserta, dan reschedule wajib mengubah alokasi secara idempoten setelah transisi bisnisnya disetujui. Waktu pelepasan alokasi pada pembatalan pelanggan harus dikonfirmasi terpisah dari kebijakan DP hangus/refund.

### 3. Konversi Private Trip Offer menjadi Booking

Pemeriksaan status penawaran di aplikasi saja rentan race condition jika dua request menerima penawaran secara bersamaan.

Penguatan:
- Kunci baris penawaran saat konversi.
- Dalam transaksi yang sama, validasi status dan masa berlaku, buat Booking, alokasi, snapshot, kewajiban pembayaran, dan ubah status penawaran.
- Tambahkan UNIQUE (`private_trip_request_id`, `revision_number`) pada `private_trip_offers`.
- Tambahkan partial unique index pada `private_trip_offers(private_trip_request_id) WHERE status = 'ACCEPTED'` agar satu request hanya memiliki satu penawaran diterima.
- Tambahkan partial unique index pada `bookings(private_trip_offer_id)` untuk nilai non-null.
- UNIQUE tersebut menjadi pertahanan database jika dua request berlomba.
- Harga dan rincian yang disetujui disalin ke snapshot Booking; perubahan penawaran/katalog sesudahnya tidak mengubah Booking.

### 4. Pembayaran FULL atau DP + BALANCE

Satu submission yang diproses dua worker dapat menghasilkan dua transaksi, atau transaksi FULL bercampur dengan tahap DP.

Penguatan:
- `payment_verifications.payment_submission_id` unik.
- `payment_transactions.payment_submission_id` unik.
- `(payment_obligation_id, payment_stage)` unik untuk transaksi yang diakui.
- Kunci PaymentSubmission dan PaymentObligation selama verifikasi.
- Validasi `payment_stage` terhadap `payment_plan`.
- FULL hanya untuk `FULL`; DEPOSIT dan BALANCE hanya untuk `DEPOSIT_AND_BALANCE`.
- Nilai yang diterima harus sesuai nominal tahap. Kekurangan/kelebihan masuk proses pengecualian, bukan dianggap lunas otomatis.
- Satu kewajiban tetap memiliki paling banyak dua transaksi yang diakui untuk skema DP, tanpa cicilan tambahan. DP V1 minimal 50% dan kurang dari 100%, FULL 100%; server memvalidasi nominal DP terhadap batas minimum dan total tagihan.

### 5. Refund dan batas pengembalian

Dua permintaan refund yang disetujui bersamaan dapat membuat total refund melebihi uang yang diterima jika setiap refund divalidasi sendiri-sendiri.

Penguatan:
- Persetujuan refund mengunci PaymentObligation atau transaksi sumber.
- Hitung total refund yang telah selesai dan yang sudah disetujui/menunggu payout.
- Total komitmen refund pada tingkat PaymentObligation tidak boleh melebihi total pembayaran bersih yang diterima, dan akumulasi refund pada satu PaymentTransaction tidak boleh melebihi nominal transaksi tersebut.
- `approved_amount` tidak boleh melebihi `requested_amount`.
- Refund selesai hanya setelah payout benar-benar dilakukan dan referensinya dicatat.
- Pembatalan Booking tidak otomatis menyelesaikan refund.

Kebijakan refund peserta masih belum final. Tidak ada persentase atau contoh kebijakan peserta yang boleh dijadikan seed aktif. Pembatalan oleh NUN sudah disepakati sebagai proses terpisah: pelanggan memilih pengembalian 100% dari dana yang telah diterima atau reschedule tanpa biaya tambahan. Keputusan apakah slot dilepas saat pembatalan pelanggan diterima juga belum dikonfirmasi; DP hangus tidak otomatis berarti slot tetap ditahan atau otomatis dilepas.

### 6. Harga dan referensi penawaran

Tabel generik `price_quotes` memakai `context_type` dan `context_id` polimorfik, sehingga PostgreSQL tidak dapat menjamin FK ke entitas pemilik. Untuk V1 tabel ini tidak diperlukan:
- Kalkulasi checkout standar dapat dilakukan tanpa menyimpan quote sementara.
- Penawaran Private Trip persisten disimpan pada `private_trip_offers` dan `private_trip_offer_lines`.
- `private_trip_offer_lines.line_category` dibatasi ke `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`. Transportasi dapat menjadi fasilitas/komponen paket Open Trip maupun Private Trip. Pada `private_trip_offer_lines`, TRANSPORT dapat dipakai dalam quotation Private Trip format apa pun sesuai itinerary; LODGING dapat dicatat pada quotation Private Trip Camping. Validasi dilakukan pada use case, bukan CHECK lintas tabel, dan tidak membuka rental mandiri.
- Harga transaksi resmi selalu dibekukan ke `booking_price_snapshots` dan barisnya.

### 7. Konsistensi harga, mata uang, dan kuantitas

- Setiap baris harga dan total pada satu transaksi harus menggunakan mata uang yang sama.
- Total snapshot harus sama dengan penjumlahan baris setelah diskon/biaya/pajak sesuai aturan pembulatan.
- Add-on harus tersedia untuk produk utama pada saat checkout; jangan hanya memeriksa bahwa `add_on_id` ada.
- Perubahan jumlah peserta harus menghitung ulang harga per peserta dan kapasitas dalam satu proses yang tervalidasi.
- Harga yang sudah disetujui pada quotation tidak boleh dihitung ulang dari katalog.

### 8. Konsistensi model, skema, dan pemrosesan notifikasi

- `PriceCalculation` dan Manifest adalah objek sementara/view, bukan tabel persisten V1.
- `BookingPriceSnapshot` dipetakan ke `booking_price_snapshots` dan `booking_price_snapshot_lines`; `BookingRefundPolicySnapshot` dipetakan ke `booking_refund_policy_snapshots`.
- `PaymentObligation` hanya dibuat untuk Booking resmi, bukan untuk PrivateTripRequest atau PrivateTripOffer yang belum diterima.
- `idempotency_records` berlaku lintas operasi mutatif; unique business key/provider event tetap menjadi perlindungan tambahan.
- `notification_deliveries` menyimpan satu delivery logis; retry disimpan pada `notification_delivery_attempts`.
- `capacity_allocations` menyimpan riwayat; satu Booking boleh memiliki banyak allocation historis tetapi maksimal satu ACTIVE.

### 9. Kebijakan refund yang belum dikonfirmasi

Skema menyimpan snapshot versi kebijakan jika kebijakan resmi telah tersedia pada saat Booking dibuat. Sistem dilarang mengaktifkan angka contoh sebagai kebijakan NUN ADVENTURE. Sebelum peluncuran produksi, pemilik bisnis harus menetapkan apakah pemesanan boleh diterima ketika belum ada kebijakan refund resmi yang dapat ditampilkan dan disetujui pelanggan.

Urutan lock lintas use case mengikuti spesifikasi transaksi: Departure → Booking → BookingCancellationRequest (bila relevan) → PaymentObligation → PaymentSubmission → PaymentTransaction → Refund. Konversi PrivateTripOffer menjadi Booking adalah pengecualian yang mengunci PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation; tidak ada jalur lain yang mengambil lock Request/Offer setelah Departure/Booking.

### 10. Pemisahan cancellation case, refund decision, dan payout

Model Cancellation/Refund dipisahkan menurut sumber peristiwa. Pembatalan peserta tetap menggunakan request/decision; pembatalan Departure oleh NUN memakai `departure_cancellation_events` dan `departure_cancellation_resolutions` per Booking. Model Refund/Payout tetap dipisahkan menjadi record berikut:
- `booking_cancellation_requests` merekam pemohon, alasan, review, keputusan, dan snapshot evaluasi; maksimal satu request menunggu review per Booking.
- `refunds` merekam kewajiban/keputusan refund dan menunjuk PaymentObligation + PaymentTransaction sumber; relasi cancellation request nullable untuk refund non-cancellation.
- `refund_payouts` hanya merekam uang yang benar-benar berhasil dikirim.
- `refund_payout_attempts` merekam percobaan transfer, termasuk kegagalan dan retry; attempt gagal tidak dihitung sebagai payout.

Payout sebagian didukung struktur data tetapi tidak diaktifkan sampai kebijakan NUN dikonfirmasi.
- Satu attempt gagal tidak mengubah kewajiban Refund menjadi gagal terminal; retry baru dibuat sebagai attempt berikutnya. Status Refund merepresentasikan lifecycle kewajiban, bukan hasil satu transfer.
- Actor, kategori pembatalan, alasan review, payout evidence, dan lifecycle masing-masing harus memiliki allowlist/validasi sebelum CHECK final dibuat.

Kapasitas tetap independen: cancellation decision dapat memicu pelepasan allocation sesuai kebijakan operasional, tetapi status DP/refund/payout tidak menentukan pelepasan slot secara otomatis.

### 11. Media katalog produk

**Kepemilikan konten:** tidak ada seed bisnis NUN yang diwajibkan oleh schema. NUN mengisi sendiri katalog, teks, kategori, foto, fasilitas, paket, harga, inclusion, Meeting Point, dan itinerary melalui wadah CMS/dashboard; platform hanya menyediakan struktur dan enforcement.

- `product_media` menghubungkan Travel Product dengan `media_assets` untuk foto cover dan galeri.
- Satu produk hanya boleh memiliki satu relasi media ber-role COVER; galeri dapat memiliki beberapa media dengan urutan dan caption/alt text yang dikelola NUN.
- Media publik hanya boleh ditampilkan setelah lolos pemeriksaan scan dan visibility; validasi ini dilakukan pada alur publikasi, bukan hanya karena FK media tersedia.
- Booking snapshot dapat menyimpan URL/key dan metadata media yang relevan bila dibutuhkan untuk bukti historis; katalog gambar yang berubah tidak boleh mengubah transaksi.

### 12. Katalog paket yang dikelola NUN

- Platform hanya menyediakan tiga identitas slot paket: A, B, dan C. Constraint membatasi `price_packages.code` ke allowlist tersebut dan UNIQUE per produk.
- Nama tampilan, deskripsi, harga, ketentuan, status publikasi, serta daftar inclusion diisi oleh NUN melalui dashboard. Sistem tidak memberi arti harga/tingkatan bawaan pada kode A/B/C.
- `package_inclusions` menyimpan inclusion spesifik paket; `product_facilities` tetap untuk fasilitas umum yang berlaku pada produk. Inclusion tidak boleh dicampur dengan add-on.
- Paket/inclusion yang pernah dipakai transaksi dinonaktifkan/diarsipkan, bukan dihapus. Booking membekukan konten paket dan inclusion yang dijanjikan.

### 13. Harga Paket, Meeting Point, dan Departure

- `price_packages.base_amount` adalah harga dasar penuh paket.
- Baris `package_meeting_point_prices` wajib ada untuk mengizinkan Meeting Point pada paket; `amount` nullable dan bila terisi adalah harga penuh override, bukan biaya tambahan. Jika NULL, gunakan base_amount.
- `departure_meeting_points.price_adjustment` ditambahkan satu kali setelah harga dasar/override. Semua sumber harus menggunakan currency yang sama.
- Rumus efektif: (harga override Meeting Point atau base_amount) + adjustment Departure. Tanda adjustment masih open decision dan tidak boleh diberi CHECK sebelum diputuskan.
- Booking snapshot menyimpan base/override, adjustment, currency, dan harga final agar audit dapat merekonstruksi harga transaksi.

### 14. Meeting Point dan Itinerary Variant

- `meeting_points` adalah master reusable; koordinat harus berpasangan dan tervalidasi, sedangkan map URL dan instruksi berkumpul opsional.
- `package_meeting_point_prices` mengizinkan Meeting Point pada satu paket dan dapat menyimpan harga penuh override opsional. `departure_meeting_points` hanya dapat menunjuk pasangan paket+Meeting Point yang diizinkan.
- Composite FK Booking ke pasangan (departure_id, meeting_point_id) mencegah pemesanan dengan Meeting Point yang tidak tersedia.
- `itinerary_variants` dimiliki oleh satu kombinasi produk+paket. `itinerary_days` mengacu ke variant, bukan langsung ke produk.
- Setiap opsi `departure_meeting_points` dapat menunjuk itinerary variant yang berlaku. Satu variant dapat digunakan ulang oleh beberapa Meeting Point/Departure; Meeting Point berbeda dalam Departure yang sama dapat menunjuk itinerary berbeda.
- Composite FK menjaga variant cocok dengan produk+paket Departure. Booking snapshot membekukan judul, durasi, hari, dan item itinerary.
- Private Trip yang itinerary-nya disusun khusus untuk permintaan pelanggan menyimpan itinerary yang disepakati pada snapshot offer/Booking, bukan dipaksakan ke itinerary katalog publik.

- Private Trip Offer: offer yang menunjuk Request produk A tidak dapat dipakai untuk Booking produk B atau currency berbeda (composite FK).
- Cancellation: dua request SUBMITTED/UNDER_REVIEW untuk Booking yang sama harus ditolak; request historis REJECTED/WITHDRAWN tetap dapat disimpan.
- Cancellation: request dibuat tidak otomatis mengubah Booking status atau melepaskan CapacityAllocation.
- Refund source: cancellation_request_id, booking_id, PaymentObligation, PaymentTransaction, dan currency yang tidak saling cocok harus ditolak oleh composite FK.
- Refund: approval saja tidak membuat payout sukses atau menandai Refund selesai.
- Payout: attempt FAILED tidak menambah agregat payout; retry membuat attempt baru dan tidak mengubah attempt lama.
- Payout: attempt SUCCEEDED wajib menunjuk satu payout aktual dengan refund dan currency yang sama.
- Payout: jumlah payout sukses tidak boleh melebihi approved_amount; total payout + refund lain yang sudah committed tidak boleh melebihi pembayaran bersih yang dapat dikembalikan.
- Payout sebagian hanya boleh diproses jika kebijakan owner mengaktifkannya; struktur dapat menampung beberapa payout tanpa mengaktifkan perilaku itu.

### Identity, access control, dan participant PII

- Data BookingParticipant dan Restricted Evidence hanya dapat diakses oleh Admin/Operations roles yang memiliki permission eksplisit; public API dan customer-facing API tidak pernah mengembalikan record peserta atau dokumen identitas.
- Backend memeriksa authorization pada setiap request/use case. Menyembunyikan tombol/menu di frontend bukan kontrol keamanan.
- Akses ke data identitas terenkripsi dan akses ke manifest operasional adalah permission terpisah. Dekripsi identity_reference_ciphertext hanya melalui service terotorisasi; tidak boleh diekspos melalui query/list umum.
- Role/permission assignments, session revocation, MFA, dan audit sensitif memiliki lifecycle tersendiri. Perubahan hak akses dan akses/ekspor/disclosure participant PII menghasilkan audit event.
- NIK bukan primary key, participant reference, booking reference, atau payment reference. Jangan masukkan NIK penuh ke manifest umum, log aplikasi, outbox, atau audit payload.

### Identifier dan penelusuran lintas domain

- `booking_reference` dibuat saat Booking dibuat, bukan saat pembayaran.
- `participant_reference` adalah identitas stabil untuk setiap record peserta; tidak diturunkan dari nama, NIK, atau transaksi pembayaran.
- `transaction_reference` dibuat untuk setiap PaymentTransaction yang diakui; DP dan pelunasan memiliki referensi berbeda.
- `departure_reference` mengidentifikasi jadwal Departure.
- Keempat reference unik dan saling tertaut melalui FK/domain relation. Payment reference adalah salah satu kunci pencarian, bukan identitas peserta.
- Akses, ekspor, dan disclosure data peserta/evidence dicatat pada audit log dengan actor, action, entity, timestamp, request/correlation reference, reason, dan legal basis bila relevan. Audit payload tidak menyimpan NIK penuh atau salinan dokumen.

### Data retention policy

- `data_retention_policies` menyimpan policy versioned per kategori data dengan basis retensi, durasi, tindakan akhir, effective period, status, dan approver.
- Policy boleh dibuat sebagai DRAFT dengan `retention_days` kosong. Worker tidak melakukan penghapusan/anonymization otomatis sampai policy ACTIVE, memiliki durasi dan approver, serta tidak ada Legal Hold yang berlaku.
- Perubahan durasi atau dasar membuat versi policy baru; policy lama tetap menjadi bukti konfigurasi yang berlaku pada periode sebelumnya.
- Tidak ada durasi universal yang di-seed untuk semua PII. NUN menetapkan durasi per kategori setelah dasar hukum dan kebutuhan operasional diverifikasi.

### Departure history dan tiga lapisan penyimpanan

- Manifest aktif adalah view operasional, bukan arsip permanen.
- Setelah Departure ditutup, buat snapshot append-only pada `departure_history_records` dan `departure_history_participants`, membedakan roster terdaftar dari kehadiran aktual.
- Snapshot historis menyimpan reference dan fakta attendance, bukan salinan NIK/dokumen identitas. Jika data personal perlu dianonimkan karena kewajiban erasure, jalankan proses privacy terkontrol dan audit; jangan menghapus fakta operasional yang memang wajib dipertahankan.
- Data operasional, departure history, dan restricted evidence archive memiliki tujuan/akses/retensi berbeda. Legal Hold menangguhkan deletion hanya pada subject yang secara eksplisit tercakup dan selama case aktif.
- Backup bukan arsip permanen; deletion/anonymization harus dipropagasikan sesuai siklus backup yang terdokumentasi.

### Pembatalan Departure oleh NUN

- Satu `departure_cancellation_events` mencatat keputusan operator pada Departure.
- `departure_cancellation_resolutions` mencatat pilihan tiap Booking terdampak: FULL_REFUND atau RESCHEDULE.
- FULL_REFUND mengembalikan 100% dana yang telah diterima (tanpa potongan). Satu resolution dapat memiliki beberapa Refund, satu untuk setiap PaymentTransaction sumber (misalnya DP dan BALANCE); setiap payout tetap diverifikasi dan dicatat melalui Refund/Payout.
- RESCHEDULE memindahkan Booking ke Departure lain tanpa biaya tambahan untuk reschedule; Booking price snapshot historis tidak ditulis ulang.
- Alur operator tidak memakai `booking_cancellation_requests` dan tidak mengubah kebijakan cancellation peserta.

### 14A. CMS fixed-template publication dan content versioning

- CMS V1 tidak menyimpan arbitrary page-builder blocks. `pages.template_key` memilih template tetap; `content` hanya berisi field terstruktur yang diizinkan template.
- `page_revisions` menyimpan snapshot draft/published. Perubahan draft tidak mengubah `published_content`; hanya operasi Publish eksplisit yang mengganti snapshot publik.
- Katalog perjalanan memakai `travel_product_revisions` untuk snapshot seluruh konten/relasi terstruktur (produk, media, fasilitas, requirements, safety notices, packages/inclusions, Meeting Points, itinerary).
- `travel_products.published_revision_id` menunjuk revision publik yang aktif. Composite FK memastikan revision berasal dari produk yang sama.
- Publish katalog menerapkan revision dan relasi normalisasi dalam satu transaksi; jika satu bagian gagal, published pointer dan data publik tidak berubah.
- Public API hanya membaca published revision/snapshot dan media yang scan-clean serta public-visible. Unpublish menyembunyikan konten tanpa menghapus data.
- Edit pada konten published membuat draft revision baru; tidak ada perubahan publik sebelum publish ulang.

### 14B. Finance, reconciliation, dan transactional outbox

- Finance V1 membaca fakta Booking/Payment tanpa mengubah status atau nominal sumber. Biaya dan finance adjustment adalah record terpisah/append-only; koreksi dibuat sebagai adjustment baru.
- `reconciliation_records` selalu menunjuk PaymentTransaction yang diakui. Total rekonsiliasi tidak boleh melebihi transaksi sumber; agregat dijaga dalam transaksi dengan lock pada sumber.
- `finance_adjustments.reference_type/reference_id` adalah polymorphic audit pointer, bukan FK. Service wajib memvalidasi tipe/entitas, actor, currency, dan reason sebelum insert.
- OutboxMessage dibuat dalam transaksi yang sama dengan perubahan domain. Tidak ada panggilan provider/email/WhatsApp/object storage di dalam transaksi bisnis.
- Worker memakai lease dan `SKIP LOCKED`, retry terbatas/backoff, serta dead-letter/manual review. Redelivery tidak boleh menggandakan efek; notification delivery unik per pesan/penerima/kanal.
- Payload outbox hanya membawa event dan identifier minimum; tidak menyimpan NIK, data peserta, bukti pembayaran, dokumen, token, atau secret. Worker mengambil detail melalui jalur internal yang terotorisasi.
- Kegagalan notifikasi/provider setelah commit tidak membatalkan Booking, pembayaran, refund, cancellation, atau reschedule.

## 15. Konsistensi lifecycle lintas aggregate

Lifecycle tidak boleh disimpulkan dari satu status lintas domain. State machine aplikasi menjadi pengendali transisi; CHECK database hanya membatasi allowlist final yang sudah disepakati.

- **Booking vs PaymentObligation (historical review note, superseded):** status Booking tetap milik Booking. Allowlist PaymentObligation yang diterapkan adalah `UNPAID`, `PARTIALLY_PAID`, dan `PAID`; `OVERDUE` diturunkan dari deadline yang terlewati dan saldo yang masih ada. `CANCELLED` bukan state PaymentObligation. The earlier statement that DP did not determine Booking `CONFIRMED` is superseded: Booking becomes `CONFIRMED` after a verified aggregate Booking-level DP payment (minimum 50%, below 100%) or verified FULL payment (100%). PaymentObligation status is aggregate and separate from Booking status; no participant-level payment allocation exists.
- **Submission vs transaksi uang:** PaymentSubmission `ACCEPTED` hanya boleh commit bersama PaymentVerification `ACCEPTED` dan satu PaymentTransaction yang valid. Jika pencatatan transaksi gagal, keputusan ACCEPTED harus rollback. `REJECTED` atau `WITHDRAWN` tidak menghasilkan PaymentTransaction.
- **Cancellation:** membuat cancellation request tidak mengubah Booking, PaymentObligation, atau CapacityAllocation. Hanya keputusan yang disetujui dapat mentransisikan Booking ke `CANCELLED`; pelepasan alokasi mengikuti kebijakan kapasitas tersendiri dan harus idempoten.
- **Refund vs payout:** Refund `PAID` hanya jika agregat payout sukses memenuhi approved_amount. `PARTIALLY_PAID` hanya boleh dipakai bila kebijakan owner mengaktifkan payout sebagian. Attempt `FAILED` tidak menambah jumlah payout; retry membuat attempt baru.
- **Private Trip Offer:** `SENT` dapat diterima sebelum valid_until; `ACCEPTED` hanya setelah konversi Booking atomik; revisi yang digantikan menjadi `SUPERSEDED`, dan penawaran yang kedaluwarsa menjadi `EXPIRED`. Status awal draft dan penolakan eksplisit pelanggan belum masuk allowlist pada saat review 4 Desember; gunakan allowlist dan schema saat ini untuk status implementasi.
- **CapacityAllocation:** `ACTIVE` dan `RELEASED` adalah state alokasi; transisi ACTIVE → RELEASED bersyarat, hanya mengurangi counter jika satu baris benar-benar berubah.

Status/allowlist yang masih kandidat pada katalog lifecycle tidak boleh dipromosikan menjadi CHECK final secara otomatis. Status yang belum diputuskan tetap tanpa CHECK final sampai kontrak transisinya lengkap.

## Matriks skenario untuk integration/concurrency tests

| Area | Skenario | Hasil wajib |
|---|---|---|
| Relasi | Booking memakai Departure produk lain | Ditolak oleh FK/constraint |
| Relasi | Allocation memakai Departure yang bukan milik Booking | Ditolak oleh FK/constraint |
| Katalog | Package code selain A/B/C atau slot duplikat pada produk yang sama | Ditolak oleh CHECK/UNIQUE |
| Katalog | Inclusion Paket A muncul pada Paket B tanpa konfigurasi | Tidak terjadi; inclusion terikat ke package_id |
| Harga | Meeting Point memiliki override harga | Dipakai sebagai harga penuh, bukan ditambahkan ke base_amount |
| Harga | Meeting Point diizinkan tetapi override amount NULL | Gunakan base_amount sebagai harga penuh paket |
| Katalog | Meeting Point tidak diizinkan pada paket | Departure tidak dapat membuka opsi tersebut karena composite FK |
| Harga | Currency harga paket, override, dan adjustment berbeda | Ditolak oleh validasi transaksi |
| Meeting Point | Booking memilih Meeting Point yang tidak tersedia pada Departure | Ditolak oleh composite FK |
| Itinerary | Departure memasangkan variant dari produk/paket berbeda | Ditolak oleh composite FK |
| Itinerary | Dua Meeting Point pada Departure sama memakai itinerary berbeda | Masing-masing menampilkan variant yang ditautkan pada opsi Meeting Point |
| Snapshot | Konten paket, inclusion, Meeting Point, atau itinerary berubah setelah Booking | Snapshot historis tidak berubah |
| Kapasitas | Dua booking berebut slot terakhir | Hanya yang memenuhi kapasitas berhasil |
| Kapasitas | Counter berbeda dari total alokasi aktif | Rekonsiliasi mendeteksi mismatch |
| Private Trip | Dua request mengonversi satu offer bersamaan | Hanya satu Booking berhasil |
| Private Trip | Offer memakai travel_product_id berbeda dari Request | Ditolak oleh composite FK |
| Private Trip | Offer dikirim tanpa snapshot itinerary atau snapshot Meeting Point tidak cocok dengan meeting_point_id | Ditolak oleh validasi use case/CHECK |
| Private Trip | Master Meeting Point berubah setelah Offer dikirim | Offer snapshot dan Booking hasil konversi tetap tidak berubah |
| Private Trip | Booking memakai Offer dari produk atau currency berbeda | Ditolak oleh composite FK |
| Private Trip | Departure GROUP capacity_total=1 dan dua Booking mengalokasikan bersamaan | Hanya satu alokasi GROUP berhasil |
| Snapshot | Currency atau grand_total PriceSnapshot berbeda dari Booking | Ditolak oleh composite FK |
| Pembayaran | Satu stage dibayar dengan nominal kurang/lebih dari instruksi | Masuk exception/review; tidak diakui otomatis sebagai paid |
| Pembayaran | Dua transaksi FULL untuk obligation yang sama | Ditolak oleh UNIQUE (payment_obligation_id, payment_stage) |
| Refund | Approval refund paralel pada sumber yang sama | Lock kanonis mencegah total approved/committed melampaui pembayaran bersih |
| Private Trip | Dua revisi offer pada request sama diterima bersamaan | Hanya satu offer berstatus ACCEPTED |
| Pembayaran | Dua worker memverifikasi submission yang sama | Satu keputusan/transaksi saja |
| Pembayaran | PaymentSubmission diterima tetapi PaymentTransaction gagal dibuat | Seluruh keputusan ACCEPTED rollback |
| Pembayaran | Deadline lewat tetapi saldo masih ada | OVERDUE dihitung sebagai kondisi turunan; tidak mengubah Booking status |
| Pembayaran | FULL dan DEPOSIT tercatat untuk obligation sama | Ditolak |
| Pembayaran | Dua transaksi BALANCE diakui | Ditolak |
| Refund | Dua refund bersamaan melampaui pembayaran bersih | Salah satu ditolak/ditahan |
| Refund | Booking dibatalkan | Tidak otomatis menandai refund selesai |
| Cancellation | Request pembatalan dibuat tetapi belum diputuskan | Booking, PaymentObligation, dan CapacityAllocation tidak berubah |
| Cancellation | Request pembatalan ditolak/ditarik | Booking tetap pada status sebelumnya; case tetap menjadi riwayat |
| Payout | Percobaan transfer refund gagal | Tidak dicatat sebagai payout sukses; Refund tetap dapat diproses ulang sesuai kewenangan |
| Payout | Refund ditandai PAID sebelum agregat payout memenuhi approved_amount | Ditolak oleh use case; status PAID tidak sah |
| Refund | Dua payout sukses paralel untuk satu Refund | Total payout sukses tidak boleh melebihi approved_amount |
| Harga | Paket berubah setelah booking | Snapshot historis tidak berubah |
| Add-on | Add-on tidak terkait produk dipilih | Ditolak |

## Hal yang tetap menjadi keputusan bisnis atau gerbang runtime

1. Apakah perubahan peserta setelah Booking dikonfirmasi diperbolehkan, dan sampai kapan?
2. Apakah DP harus dibayar dalam satu transfer dengan nominal tepat, atau pembayaran kurang/lebih boleh diselesaikan melalui proses penyesuaian manual?
3. Apakah checkout boleh dibuka sebelum kebijakan refund resmi dikonfirmasi?
4. Verifikasi PostgreSQL 18.7 pada CI/dev dan provider Prisma; strategi locking kapasitas/pembayaran harus dibuktikan melalui integration/concurrency test.

Departure Private Trip mendukung satu atau beberapa GROUP capacity unit. Satu jadwal untuk satu rombongan cukup memakai `capacity_total=1`; model tidak memaksa satu Departure per Booking.

Pertanyaan di atas tidak mengubah keputusan bisnis yang sudah disepakati. Hal yang masih terbuka adalah detail operasional, integration/concurrency coverage, atau policy NUN sebelum fitur terkait diaktifkan; tidak membatalkan keberhasilan clean migration deploy.