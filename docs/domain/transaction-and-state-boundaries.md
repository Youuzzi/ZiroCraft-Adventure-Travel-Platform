# Batas Transaksi dan Konsistensi Data

> Status: Baseline transaksi teknis; implementation details follow canonical domain specifications. Business policies remain independently configurable where marked pending.

## Tujuan

Dokumen ini menetapkan operasi mana yang harus atomik, domain mana yang berwenang mengubah data, bagaimana menghadapi request bersamaan, dan bagaimana efek lanjutan diproses dengan aman.

Semua domain berjalan dalam satu aplikasi modular monolith dan satu PostgreSQL database per instalasi klien. Satu database tidak berarti setiap modul boleh menulis tabel modul lain.

## Prinsip transaksi

1. Satu use case aplikasi mengorkestrasi operasi lintas domain yang perlu atomik.
2. Setiap domain tetap menulis data miliknya melalui interface/repository milik domain tersebut.
3. Transaksi database dibuka pada application use case dan transaction context yang sama diteruskan ke operasi domain yang terlibat.
4. Jika operasi utama gagal, seluruh perubahan yang diwajibkan atomik harus rollback.
5. Email, webhook keluar, dan pemanggilan layanan eksternal tidak dilakukan di tengah transaksi database.
6. Efek lanjutan yang wajib terkirim dicatat ke Outbox dalam transaksi yang sama, lalu diproses setelah commit.
7. Retry harus aman melalui idempotency key atau kunci unik domain.
8. Tidak ada status yang berubah hanya karena frontend menampilkan halaman sukses.

## Matriks batas transaksi

| Use case | Perubahan yang harus atomik | Efek setelah commit |
|---|---|---|
| Membuat Booking Open Trip | Alokasi kapasitas, Booking, peserta, snapshot harga, kewajiban pembayaran, idempotency result | Email/in-app notification |
| Menyetujui Private Trip Offer | Persetujuan penawaran, pembekuan harga, pembuatan Booking, alokasi kapasitas bila diperlukan, kewajiban pembayaran | Pemberitahuan pemesan |
| Mengirim bukti transfer | PaymentSubmission dan metadata berkas privat | Notifikasi petugas verifikasi |
| Memverifikasi pembayaran | Keputusan verifikasi, PaymentTransaction atau penolakan, perhitungan kewajiban, transisi Booking yang diizinkan, audit | Pemberitahuan pemesan dan Finance |
| Memutus pembatalan Booking | Keputusan cancellation, transisi Booking, perubahan alokasi hanya bila kebijakan operasional memerintahkannya, dan record refund bila relevan | Pemberitahuan dan proses payout refund bila eksternal |
| Mengakhiri masa Booking | Transisi menjadi EXPIRED dan pelepasan alokasi satu kali bila expiry policy menyatakan slot dilepas, audit | Pemberitahuan dan tindak lanjut pembayaran terlambat |
| Menerbitkan konten | Status publikasi, revisi/slug aktif, redirect slug lama, audit | Cache/index invalidation bila digunakan |
| Mencatat biaya Finance | Expense atau FinanceAdjustment dan audit | Pembaruan laporan/cache bila diperlukan |
| Menyelesaikan perjalanan | Status TripExecution, checklist/manifest/penugasan yang relevan, audit | Pemberitahuan dan ringkasan operasional |

Baris transaksi harus disesuaikan bila aturan DP, multi-invoice, atau pembayaran eksternal menambah langkah. Efek eksternal tidak boleh menjadi prasyarat commit kecuali ada kebutuhan bisnis khusus yang dirancang eksplisit.

## Pembuatan Booking dan alokasi kapasitas

Pembuatan Booking Open Trip merupakan operasi integritas paling kritis. V1 membatasi satu Booking pada satu produk perjalanan utama, satu Departure, satu paket harga, dan nol atau lebih add-on.

### Urutan konseptual

1. Validasi request, Idempotency-Key, produk, paket, add-on, dan keberangkatan.
2. Ambil kalkulasi harga terbaru dari Pricing dan hasilkan rincian yang akan dibekukan.
3. Mulai transaksi PostgreSQL.
4. Periksa kembali keberangkatan masih menerima pemesanan.
5. Alokasikan kapasitas melalui operasi resmi Scheduling dengan perlindungan konkurensi.
6. Buat Booker/Booking dan peserta.
7. Simpan PriceSnapshot yang tidak bergantung pada harga katalog berikutnya.
8. Buat PaymentObligation dan instruksi awal jika kebijakan telah ditentukan.
9. Simpan hasil idempotensi serta AuditEvent.
10. Commit, kemudian proses Outbox untuk notifikasi.

Jika salah satu langkah wajib gagal, transaksi rollback termasuk alokasi kapasitas. Pemeriksaan ketersediaan di halaman publik hanya informasi sementara; operasi alokasi saat checkout adalah pemeriksaan otoritatif.

### Perlindungan konkurensi

Gunakan salah satu strategi PostgreSQL yang diuji:
- Atomic conditional update terhadap penghitung kapasitas dengan syarat kapasitas tersisa mencukupi; atau
- Row-level lock pada record Departure/kapasitas dalam urutan lock yang konsisten.

Strategi akhir dipilih berdasarkan bentuk skema dan pengujian beban. Jangan mengandalkan pola baca jumlah peserta lalu menulis jumlah baru tanpa lock/constraint karena dua request dapat membaca sisa kuota yang sama.

Sistem menyimpan unit kapasitas pada Departure dan CapacityAllocation. Departure Open Trip menggunakan PARTICIPANT sehingga tiga peserta mengalokasikan tiga unit. Departure Private Trip menggunakan GROUP sehingga satu rombongan mengalokasikan satu unit. `capacity_total=1` berarti satu rombongan; nilai lebih besar memungkinkan beberapa rombongan berbagi Departure bila NUN memilihnya. Jumlah peserta aktual tetap dicatat terpisah.

## Idempotensi dan request berulang

Operasi yang wajib memiliki perlindungan idempotensi:
- Pembuatan Booking publik.
- Pengiriman bukti pembayaran.
- Verifikasi pembayaran.
- Penerimaan webhook pembayaran jika gateway ditambahkan.
- Pembatalan dan kedaluwarsa Booking.
- Pelepasan kapasitas.
- Pengiriman notifikasi/outbox.

Idempotency record sekurangnya mengikat key ke jenis operasi, lingkup pemanggil, hash payload, status pemrosesan, dan hasil yang dapat dikembalikan. Penggunaan key yang sama dengan payload berbeda harus ditolak sebagai konflik. Retensi key dan masa berlaku harus ditetapkan sesuai risiko operasi.

Selain idempotency key, gunakan constraint unik untuk identitas kejadian eksternal dan referensi pembayaran yang tidak boleh diproses dua kali.

## Verifikasi bukti dan pencatatan pembayaran

Tiga konsep harus tetap terpisah:

1. **PaymentSubmission:** klaim dari pemesan bahwa transfer telah dilakukan, termasuk referensi dan bukti privat.
2. **PaymentVerification:** keputusan petugas berizin untuk menerima atau menolak klaim.
3. **PaymentTransaction:** fakta nominal pembayaran yang telah diakui oleh sistem.

Mengunggah bukti tidak menambah jumlah pembayaran yang diakui. PaymentTransaction baru dicatat setelah verifikasi berhasil atau konfirmasi penyedia pembayaran yang sah. Penolakan menyimpan alasan dan aktor; pemesan dapat mengirim klaim baru sesuai aturan.

Ketika pembayaran diverifikasi, use case mengorkestrasi perubahan Payment dan transisi Booking yang diizinkan dalam transaction context yang sama. Jika salah satu perubahan wajib gagal, keduanya rollback. V1 memiliki satu PaymentObligation agregat per Booking dan satu fakta PaymentTransaction untuk setiap tahap FULL atau DEPOSIT dan BALANCE; pembayaran tidak dialokasikan per peserta. Submission ulang hanya membuat klaim baru setelah penolakan, bukan transaksi tambahan untuk tahap yang sudah diakui. Nominal kurang/lebih atau tahap yang tidak sesuai masuk exception/review dan tidak otomatis menambah pembayaran yang diakui. Finance membaca fakta pembayaran yang telah diakui, bukan membuat transaksi pembayaran duplikat.

## Pembatalan, kedaluwarsa, dan pelepasan kapasitas

- `booking_cancellation_requests` menyimpan pengajuan, actor type, alasan, status review, keputusan, dan snapshot evaluasi kebijakan; pengajuan tidak otomatis mengubah status Booking.
- Maksimal satu request SUBMITTED/UNDER_REVIEW per Booking; request ditolak/ditarik tetap menjadi histori.
- Keputusan pembatalan yang diterima mentransisikan Booking melalui operasi domain resmi dan menghasilkan history/audit.
- `refunds` menyimpan keputusan refund dan mengacu ke satu PaymentTransaction sumber; sumber dapat berupa cancellation request peserta atau operator cancellation resolution, tidak keduanya sekaligus.
- `refund_payouts` hanya mencatat uang yang benar-benar keluar dan wajib memiliki payout_reference serta proof_media_asset_id; `refund_payout_attempts` mencatat seluruh percobaan termasuk gagal/retry.
- Refund harus menunjuk PaymentObligation dan PaymentTransaction sumber; payout sukses tidak disimpulkan dari approval atau status Booking.
- Persetujuan refund mengikuti urutan lock kanonis lengkap pada `transaction-specifications.md`: Booking → PaymentObligation → PaymentTransaction sumber → Refund. Hitung pembayaran bersih, payout sukses, dan refund approved/committed sebelum commit. Agregat ini tidak dapat ditegakkan CHECK per baris.
- Payout attempts hanya mencatat percobaan; hanya `refund_payouts` menambah total uang keluar. Payout sebagian belum menjadi alur operasional sampai NUN mengizinkannya.
- Pelepasan kapasitas menggunakan referensi alokasi dan operasi idempoten. Alokasi yang sama tidak boleh dilepas dua kali.
- DP hangus, status refund, atau payout belum selesai tidak dengan sendirinya menentukan apakah slot dipertahankan atau dilepas.
- Pembayaran yang datang setelah Booking kedaluwarsa masuk proses pengecualian/review sesuai kebijakan; tidak otomatis menghidupkan Booking.
- Job kedaluwarsa dapat berjalan berulang dan pada beberapa worker tanpa menggandakan perubahan.

## Private Trip

PrivateTripRequest bukan Booking dan tidak mengunci kapasitas secara otomatis. PrivateTripOffer yang belum diterima juga tidak membuat PaymentObligation. Offer menyimpan proposed schedule, Meeting Point reference/snapshot, dan itinerary snapshot; saat ACCEPTED schedule dan Meeting Point wajib final. Private Trip dapat menggunakan harga standar publik yang tersedia pada paket atau penawaran khusus untuk kebutuhan di luar paket publik. Petugas dapat membuat PrivateTripOffer yang berisi ruang lingkup, rincian harga, jadwal/rentang tanggal, masa berlaku, dan ketentuan.

Saat penawaran disetujui:
- Sistem memvalidasi penawaran masih berlaku dan belum pernah dikonversi, serta schedule dan Meeting Point telah disepakati dan tersimpan pada snapshot.
- Produk Offer harus sama dengan produk Request; produk dan currency Offer harus sama dengan Booking.
- Departure ditetapkan/dibuat sebelum Booking dikomit; tanggalnya sesuai rentang permintaan atau pengecualian dicatat.
- `capacity_unit=GROUP`; `capacity_total=1` untuk satu rombongan atau lebih besar jika beberapa rombongan boleh berbagi Departure. Satu Booking mengalokasikan satu unit GROUP; participant_count tetap mencatat jumlah orang.
- Booking, PriceSnapshot, snapshot Offer/line, dan PaymentObligation dibuat atomik.
- Partial UNIQUE satu Booking per Offer dan satu Offer ACCEPTED per Request mencegah konversi/revisi ganda.

Baseline V1 mengalokasikan kapasitas setelah penawaran diterima dan jadwal ditetapkan. Penahanan slot sementara sebelum persetujuan belum termasuk dan dapat ditambahkan setelah kebijakan operasional dikonfirmasi.

## State dan pemilik transisi

Urutan lock rinci, termasuk urutan khusus konversi PrivateTripOffer, mengacu tunggal pada `transaction-specifications.md` bagian 2.2. Dokumen ini tidak mendefinisikan urutan lock alternatif.

| State/konsep | Pemilik | Catatan |
|---|---|---|
| Status produk/publikasi | Catalog atau CMS | Hanya konten/produk yang memenuhi aturan dapat tampil publik |
| Status Departure | Scheduling | Mengontrol apakah keberangkatan menerima alokasi |
| Status Booking | Booking | Tidak disamakan dengan pembayaran |
| Status PaymentObligation | Payment | Ditentukan oleh kewajiban dan pembayaran yang diakui; Refund merupakan aggregate terpisah |
| Status PaymentSubmission | Payment | Menunggu verifikasi, diterima, atau ditolak |
| Status TripExecution | Operations | Tidak mengubah status pembayaran |
| Status Expense | Finance | Tidak mengubah fakta sumber Payment/Booking |

### Status Booking

- PENDING_PAYMENT
- CONFIRMED
- CANCELLED
- EXPIRED
- COMPLETED

Allowlist teknis dan baseline state machine ditetapkan pada [Katalog Status dan Lifecycle](./status-lifecycle-catalog.md). Transisi PENDING_PAYMENT ke CONFIRMED telah diputuskan: pembayaran DP agregat pada pilihan 50%, 60%, atau 70% dari total Booking, atau pembayaran FULL 100%, setelah diverifikasi. Expiry instruksi awal FULL/DEPOSIT selama 15 menit dan rekonsiliasi pembayaran terlambat tanpa auto-reactivation juga telah dikonfirmasi. Kebijakan pembatalan/refund peserta dan konsekuensi H-3 bagi peserta yang masih dapat dihubungi tetap menunggu NUN. Pelepasan kapasitas setelah pembatalan yang sah merupakan mekanisme engineering.

V1 memiliki satu PaymentObligation agregat per Booking. Pilihan pembayaran adalah FULL atau DEPOSIT_AND_BALANCE; cicilan bertahap tidak didukung. Skema DP memiliki satu tahap DEPOSIT dan satu tahap BALANCE. Sistem tidak menyimpan pembayar atau status pembayaran individual peserta. DP dipilih pada 50%, 60%, atau 70%; backend menghitung nominal dari kewajiban dan balance adalah seluruh sisa kewajiban. Database tetap memiliki CHECK rentang umum >=50% dan <100% sebagai guard integritas tambahan. Semua Open Trip dan Private Trip mendukung DP; FULL tetap tersedia. Pelunasan paling lambat H-3 sebelum keberangkatan. Instruksi pembayaran awal FULL/DEPOSIT memiliki expiry 15 menit sejak berhasil diterbitkan; pembayaran terlambat/ambigu masuk rekonsiliasi Admin dan tidak mengaktifkan Booking atau mengambil kapasitas secara otomatis. Aturan ini tidak menentukan validitas instruksi BALANCE atau konsekuensi H-3 bagi peserta yang masih berkomunikasi.

### Kandidat status kewajiban pembayaran

- UNPAID
- PARTIALLY_PAID
- PAID

`OVERDUE` direkomendasikan sebagai kondisi turunan dari deadline yang terlewati dan saldo yang masih ada, bukan status tersimpan. `CANCELLED` tidak ditambahkan sebagai state PaymentObligation pada baseline ini; pembatalan Booking, kewajiban pembayaran, dan Refund tetap merupakan lifecycle terpisah. Jika kelak dibutuhkan penutupan kewajiban yang belum lunas, maknanya harus ditentukan eksplisit agar tidak mencampur pembatalan Booking dengan penghapusan utang atau refund.

Status ini bukan pengganti status PaymentSubmission atau Refund. Nilai pembayaran diturunkan dari amount_due dan PaymentTransaction yang diakui. Refund tidak mengubah PaymentObligation menjadi REFUNDED; ringkasan refund dihitung terpisah.

### Kandidat status PaymentSubmission

- PENDING_VERIFICATION
- ACCEPTED
- REJECTED
- WITHDRAWN

Satu submission yang ditolak tetap menjadi riwayat. Pengiriman ulang membuat submission baru, bukan menghapus keputusan sebelumnya.

### Kandidat status Departure dan TripExecution

Status Departure perlu membedakan draft/publikasi, penerimaan booking, penutupan, pembatalan, dan keberangkatan selesai. Status TripExecution melacak persiapan, pelaksanaan, dan penyelesaian. Nama serta transisi final ditetapkan bersama aturan operasional.

## Outbox, notifikasi, dan audit

- OutboxMessage ditulis di transaksi domain yang menghasilkan kejadian.
- Worker mengklaim OutboxMessage dengan lease/`FOR UPDATE SKIP LOCKED` dalam transaksi singkat, lalu mengirimkannya di luar transaksi utama.
- Satu NotificationDelivery mewakili satu pesan/penerima/kanal; setiap percobaan disimpan pada NotificationDeliveryAttempt.
- Pengiriman memiliki retry terbatas, backoff, status, dan dead-letter/review untuk kegagalan permanen.
- Consumer harus idempoten karena satu pesan dapat diproses lebih dari sekali.
- Kegagalan email tidak membatalkan Booking yang sudah commit.
- AuditEvent untuk tindakan sensitif disimpan dalam transaksi yang sama dengan perubahan yang diaudit.
- Log teknis tidak menggantikan audit bisnis.

## Kebijakan waktu dan uang

- Simpan waktu absolut menggunakan timestamptz; zona waktu bisnis instalasi ditentukan eksplisit.
- Deadline pembayaran disimpan sebagai instant yang jelas, bukan string tanggal lokal tanpa zona.
- Nilai uang memakai numeric dan kode mata uang.
- Hindari floating point untuk harga, nominal pembayaran, biaya, dan refund.
- Snapshot menyimpan komponen harga dan total pada waktu transaksi.
- Aturan pembulatan dan perlakuan pajak/biaya harus menjadi bagian dari Pricing policy.

## Skenario pengujian integritas wajib

1. Dua transaksi bersamaan memperebutkan kapasitas terakhir; hanya transaksi yang memenuhi kapasitas yang boleh berhasil.
2. Request Booking dikirim dua kali dengan key dan payload sama; hasilnya tidak menggandakan Booking atau alokasi.
3. Key yang sama digunakan dengan payload berbeda; request ditolak.
4. Kegagalan setelah alokasi tetapi sebelum commit; seluruh perubahan rollback.
5. Dua petugas memverifikasi submission yang sama; hanya satu keputusan sah yang tercatat.
6. Submission ditolak lalu pemesan mengirim bukti baru; riwayat lama tetap utuh.
7. Worker kedaluwarsa berjalan berulang; kapasitas hanya dilepas sekali.
8. Pembatalan Booking dengan pembayaran yang telah diakui tidak menandai refund selesai secara otomatis.
9. Webhook eksternal duplikat tidak menggandakan PaymentTransaction.
10. Email gagal setelah commit; Booking tetap tersimpan dan Outbox dapat dicoba ulang.
11. Harga katalog berubah setelah Booking dibuat; PriceSnapshot historis tetap sama.
12. Finance membuat koreksi; transaksi sumber Payment dan Booking tidak berubah.

## Keputusan bisnis NUN yang masih terbuka

- Kebijakan pembatalan yang diminta peserta: kelayakan, jendela waktu, perlakuan DP, nominal refund/potongan, alasan yang diterima, penggantian peserta, dan reschedule.
- Konsekuensi pelunasan H-3 bagi peserta yang belum melunasi tetapi masih dapat dihubungi atau memberi kabar.
- Penyesuaian harga Meeting Point hanya jika digunakan dengan nilai non-nol; NUN menetapkan nilai dan dasar per peserta/per Booking. Jika tidak ada penyesuaian, gunakan nol.
- Durasi retensi per kategori dan dasar hukum/operasional khusus yang wajib dipenuhi NUN.

Masa berlaku instruksi BALANCE, penanganan under/overpayment, kebijakan pembayaran terlambat, pelepasan kapasitas, hold Private Trip, locking/isolation, retensi idempotency/Outbox, serta parameter PostgreSQL connection/pool merupakan pekerjaan engineering ZiroCraft.


## Penyelarasan keputusan klien

DP agregat tingkat Booking sebesar 50%, 60%, atau 70%, FULL 100%, dukungan DP untuk seluruh Open Trip/Private Trip, dan pelunasan H-3 adalah keputusan CONFIRMED. Underpayment/overpayment tidak otomatis diakui; Admin hanya merekonsiliasi dana yang benar-benar diterima setelah memeriksa sumber eksternal. Pembatalan oleh NUN memberikan pilihan refund 100% dana diterima tanpa potongan atau reschedule tanpa biaya tambahan. Yang masih menunggu keputusan NUN adalah kebijakan pembatalan/refund peserta, konsekuensi H-3 bagi peserta yang masih dapat dihubungi, serta kebijakan bisnis retensi. Checkout refund-policy gate merupakan mekanisme engineering yang mensyaratkan NUN menyediakan policy resmi. Partial/multiple payout tidak aktif pada baseline V1. Expiry instruksi pembayaran awal dan rekonsiliasi pembayaran terlambat sudah CONFIRMED dan CLOSED. Booking menjadi CONFIRMED setelah DP agregat atau FULL terverifikasi. Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md).
