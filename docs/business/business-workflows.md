# Spesifikasi Alur Bisnis

> Status: Peta alur bisnis V1. Dokumen ini menjelaskan perjalanan pengguna dan urutan proses secara lintas domain; dokumen ini bukan sumber tunggal untuk invariant, lifecycle, aturan transaksi, atau kontrak API.
>
> **Urutan sumber kebenaran:** keputusan bisnis yang telah dikonfirmasi berada pada [Register Keputusan Bisnis NUN ADVENTURE V1](./client-decisions-and-open-items.md). Aturan perilaku tiap domain mengikuti spesifikasi domain dan lifecycle terkait. Batas atomisitas, locking, idempotency, dan rollback mengikuti [Spesifikasi Transaksi dan Konsistensi](../domain/transaction-specifications.md). Kontrak transport mengikuti dokumen pada direktori `docs/api/`. Dokumen ini merangkum alur end-to-end dan harus selaras dengan sumber-sumber tersebut; jika ditemukan konflik, jangan menafsirkan dokumen ini sebagai pengganti keputusan atau spesifikasi yang lebih otoritatif—rekonsiliasi seluruh dokumen terkait sebelum implementasi.
>
## 1. Prinsip alur
- Setiap proses memiliki aktor, prasyarat, hasil, dan kondisi gagal.
- Status pemesanan berbeda dari status pembayaran.
- Jadwal memiliki kapasitas; pemesanan mengalokasikan kapasitas melalui operasi atomik.
- Tindakan penting dicatat pada audit.
- Frontend mengatur pengalaman pengguna, tetapi backend memvalidasi aturan dan izin.

## 2. Penjelajahan katalog publik

### 2.1 Direktori Tim dan Profil Pemandu

1. Pengunjung membuka halaman Tim untuk melihat anggota tim yang berstatus aktif dan telah dipublikasikan.
2. Pengunjung dapat memfilter kategori Guide, Asisten, Porter, Dokumenter, atau Admin; kategori tanpa profil publik tidak ditampilkan.
3. Pengunjung membuka detail profil untuk membaca biografi, pengalaman, spesialisasi, sertifikasi/kredensial, dan statistik editorial yang disediakan NUN.
4. Tombol **Konsultasi Private Trip** membuka WhatsApp ke kontak resmi NUN. Pesan awal menyebut nama anggota tim yang dipilih dan meminta informasi rencana perjalanan dengan bahasa NUN, bukan menyalin template operator lain. Template kanonis:

   > Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip bersama **[Nama Anggota Tim]**.
   >
   > Berikut gambaran perjalanan yang ingin saya rencanakan:
   > - Tujuan/gunung:
   > - Tanggal rencana:
   > - Jumlah peserta:
   > - Durasi perjalanan:
   >
   > Mohon arahan dan informasi lebih lanjut. Terima kasih.

5. Nama anggota tim diisi dari profil yang sedang dibuka; nomor tujuan berasal dari kontak WhatsApp resmi pada konfigurasi instalasi. Pesan harus di-URL-encode dengan benar.
6. Percakapan dan tindak lanjut dilakukan oleh NUN di WhatsApp. Core tidak membuat Booking, PrivateTripRequest, Offer, alokasi kapasitas, pembayaran, atau penugasan guide dari CTA ini.
7. Admin mengelola profil, foto, urutan, dan status publikasi melalui CMS. Foto mengikuti pipeline Media SG-008; statistik dan rating adalah input editorial, bukan agregasi transaksi/review otomatis.

### 2.2 Penjelajahan katalog perjalanan

1. Pengunjung membuka website publik.
2. Frontend meminta halaman terbit, destinasi, kategori pengalaman, dan katalog perjalanan.
3. Pengunjung menggunakan filter yang tersedia.
4. Pengunjung membuka detail melalui slug.
5. Backend hanya menyajikan produk dan konten yang boleh dipublikasikan.
6. Halaman detail menampilkan itinerary, fasilitas, persyaratan, keselamatan, paket, titik kumpul, harga, dan jadwal.

Kondisi gagal: slug tidak ditemukan, konten belum terbit, produk tidak aktif, atau jadwal tidak tersedia. Respons tidak boleh membocorkan data internal.

## 3. Pemesanan Open Trip oleh tamu

Contoh: satu pemesan memilih tiga peserta.
1. Pengunjung memilih produk, jadwal, paket, titik kumpul, opsi tambahan, dan jumlah peserta.
2. Frontend meminta ketersediaan terbaru. Pemeriksaan ini belum menjadi reservasi permanen.
3. Pada halaman checkout yang sama, pemesan mengisi Data Pemesan (nama sesuai KTP, WhatsApp, email) dan jumlah peserta.
4. Halaman checkout menampilkan satu bagian Data Peserta untuk setiap orang. Data wajib peserta diisi langsung di halaman tersebut dan setiap orang memiliki record terpisah. Booker memberikan satu attestation tingkat checkout yang mencakup seluruh data peserta; tidak ada konfirmasi individual oleh peserta. Form dapat menyediakan prefill/copy dari Data Pemesan sebagai kemudahan. Tidak ada halaman intake eksternal, token undangan, link WhatsApp/email, reissue link, atau OTP.
5. Backend memvalidasi produk, jadwal, harga, jumlah peserta, kapasitas, dan kelengkapan seluruh data peserta sesuai policy perjalanan.
6. Dalam transaksi checkout, backend membuat Booking dan record BookingParticipant untuk setiap peserta, add-on, snapshot harga/terms/refund policy, PaymentObligation, capacity allocation, BookingStatusHistory, audit, dan outbox sesuai transaction boundary. Tidak perlu membuat placeholder peserta atau token intake jika seluruh data wajib dikirim dalam checkout.
7. Sistem membuat kode pemesanan unik dan satu kewajiban pembayaran total.
8. Pemesan memilih FULL 100% atau DEPOSIT_AND_BALANCE dengan satu DP agregat pada tingkat Booking tepat 50%, lalu satu pelunasan collectibleBalance peserta ACTIVE; semua produk Open Trip dan Private Trip mendukung DP. Jika peserta CANCELLED, unpaid remainingAmount langsung dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta ACTIVE lain; paid-share mengikuti refund policy snapshot. Metode target QRIS, Virtual Account, dan e-Wallet melalui Midtrans. Metode hanya ditampilkan setelah akun merchant NUN diverifikasi, dikonfigurasi, dan diuji. Frontend hanya menawarkan DP tetap 50%; backend menghitung nominal DP dari total Booking. Tidak ada persentase DP lain atau nominal bebas.
9. Setelah Booking dibuat, pemesan tetap berada di website NUN dan diarahkan ke halaman pembayaran internal website yang terhubung ke Booking. Di halaman tersebut pemesan melihat instruksi/metode Midtrans, melakukan pembayaran melalui metode yang tersedia pada akun merchant, lalu memeriksa status pembayaran. NUN V1 tidak menyediakan input referensi transfer manual, upload bukti pelanggan, PaymentSubmission, atau PAYMENT_PROOF. Tidak ada payment link terpisah atau redirect ke halaman pembayaran eksternal sebagai alur V1.
10. Sistem menampilkan status pembayaran di website. Status transaksi diperbarui dari callback Midtrans tervalidasi dan rekonsiliasi Get Status server-to-server. Admin hanya melakukan rekonsiliasi manual bila transaksi nyata belum tercermin atau terdapat exception; bukan verifikasi rutin atas bukti pembayaran pelanggan. Pelunasan wajib paling lambat H-3 sebelum keberangkatan.
11. Pemesanan terlihat pada modul Booking di Admin Dashboard.

Jika transaksi gagal, semua perubahan harus dibatalkan. Jika kuota berubah sebelum commit, permintaan ditolak dan pemesan diminta memilih ulang. Tidak boleh terjadi kelebihan kapasitas.

## 4. Pemesanan Private Trip

Transportasi dapat disediakan sebagai fasilitas atau komponen layanan dalam paket One Day Trip maupun Camping, termasuk dicantumkan dalam harga paket atau quotation jika sesuai itinerary. Ini tidak berarti NUN ADVENTURE membuka layanan rental kendaraan mandiri. Penginapan dapat dicantumkan sebagai komponen quotation Private Trip Camping bila diperlukan itinerary; pengelolaan inventaris/reservasi penginapan mandiri tetap di luar V1. Nama resmi format perjalanan satu hari adalah One Day Trip. Istilah atau label alternatif lain tidak digunakan sebagai nama produk.

1. Pengunjung memilih produk Private Trip, paket publik (jika tersedia), tanggal, jumlah peserta/rombongan, dan titik kumpul.
2. Jika kebutuhan sesuai paket standar publik dan jadwal tersedia, pelanggan dapat melanjutkan pemesanan dengan harga yang ditampilkan.
3. Jika pelanggan meminta layanan, fasilitas, itinerary, tanggal, atau konfigurasi di luar paket publik, pelanggan mengirim PrivateTripRequest.
4. Backend mencatat permintaan tanpa mengalokasikan kapasitas.
5. Petugas meninjau kebutuhan dan membuat penawaran khusus berisi rincian, harga, ketentuan, dan masa berlaku.
6. Pemesan menyetujui atau menolak penawaran.
7. Penerimaan penawaran mengunci revisi yang dipilih dan memastikan belum ada revisi lain pada request yang sama berstatus diterima.
8. Setelah jadwal ditetapkan, sistem mengalokasikan kapasitas sesuai konfigurasi Private Trip. Satu rombongan dapat mengalokasikan satu unit GROUP, sedangkan jumlah peserta aktual tetap dicatat.
9. Pada halaman penerimaan penawaran/checkout website, pemesan mengisi Data Pemesan dan satu form Data Peserta untuk setiap orang, lalu mengonfirmasi penawaran dan memilih FULL atau DP + satu kali pelunasan.
10. Dalam transaksi yang sama, sistem membuat Booking resmi, satu BookingParticipant per orang, snapshot harga/kebijakan, CapacityAllocation, dan satu PaymentObligation. Penawaran diterima hanya dapat dikonversi satu kali.
11. Pemesan tetap berada di website NUN untuk melihat instruksi dan status pembayaran Midtrans; tidak ada upload bukti pembayaran pelanggan, payment link, atau participant intake link terpisah.

PrivateTripRequest dan penawaran yang belum diterima bukan Booking resmi dan tidak menahan kapasitas secara default.

## 5. Pembayaran melalui website NUN

1. Pemesan memilih FULL 100% atau DEPOSIT_AND_BALANCE dengan DP tepat 50% dan satu pelunasan collectibleBalance peserta ACTIVE; semua produk Open Trip dan Private Trip mendukung DP. Metode target QRIS, Virtual Account, dan e-Wallet melalui Midtrans, sesuai metode yang telah aktif pada akun merchant NUN.
2. Sistem membuat satu PaymentObligation agregat untuk total Booking dan menampilkan halaman pembayaran internal website yang terikat pada Booking. Backend menghitung DP tepat 50%; satu kali pelunasan membayar collectibleBalance peserta ACTIVE setelah lifecycle peserta diterapkan. Transaksi provider tetap agregat, tetapi nominal transaksi terverifikasi dialokasikan secara internal kepada peserta melalui ledger immutable berdasarkan snapshot harga dan tahap pembayaran. Alokasi ini digunakan untuk menghitung saldo, refund, dan forfeiture per peserta; bukan transaksi provider individual.
3. Pemesan tetap berada di website NUN untuk melihat instruksi pembayaran Midtrans dan status transaksi. Pelanggan menyelesaikan pembayaran melalui metode yang tersedia pada akun merchant; frontend tidak meminta referensi transfer manual atau upload bukti pembayaran.
4. Status pembayaran diperbarui dari callback Midtrans yang tervalidasi dan direkonsiliasi melalui Get Status sesuai kontrak provider. Callback bukan instruksi otoritatif untuk memilih tenant, Booking, atau status; provider/fitur yang belum diintegrasikan tidak boleh dianggap tersedia.
5. Backend memvalidasi signature callback, merchant/environment, order/resource binding, amount, currency, status transaksi, replay/idempotency, dan keterkaitan PaymentObligation.
6. Tidak ada PaymentSubmission atau customer payment-proof upload pada NUN V1. Pembayaran yang tidak cocok, belum final, atau terlambat masuk PaymentException/reconciliation sesuai kontrak.
7. Admin berizin dapat memeriksa transaksi aktual melalui mutasi rekening/dashboard provider bila diperlukan untuk rekonsiliasi; Admin tidak memverifikasi file bukti yang diunggah pelanggan karena alur tersebut tidak tersedia pada NUN V1.
8. Jika dana nyata telah diterima tetapi belum tercermin pada sistem, Admin melakukan manual reconciliation melalui Dashboard dengan actor, waktu, provider/bank reference, alasan, nominal yang diakui, dan audit. Rekonsiliasi tidak boleh menciptakan transaksi tanpa verifikasi dana aktual.
9. Jika DP diverifikasi, sistem mencatat sisa pelunasan sesuai collectibleBalance peserta ACTIVE (pada kondisi tanpa pembatalan/forfeiture sama dengan gross kewajiban dikurangi DP) dengan deadline paling lambat H-3 sebelum keberangkatan. Jika pelunasan diverifikasi, kewajiban menjadi lunas.
10. Callback invalid, nominal/currency/order mismatch, transaksi belum final, duplikat/collision, atau pembayaran terlambat masuk exception/review dan tidak otomatis membuat kewajiban lunas. Tidak ada file bukti pembayaran pelanggan yang dapat diunggah atau dikirim ulang.
11. Finance membaca fakta pembayaran yang telah diakui untuk rekonsiliasi.

V1 mendukung pembayaran Midtrans FULL atau DP lalu satu kali pelunasan. Cicilan bertahap dan customer PaymentSubmission tidak didukung. Status PaymentTransaction hanya berasal dari fakta provider tervalidasi atau rekonsiliasi Admin atas dana nyata.

## 6. Pembatalan dan kedaluwarsa

1. Pelanggan menyampaikan permintaan melalui kanal resmi NUN. Admin mencatat permintaan tersebut di Dashboard beserta pihak pengaju, alasan, dan waktu penerimaan. V1 tidak menyediakan formulir pengajuan refund publik.
2. Sistem membuat cancellation request/case; pengajuan belum otomatis mengubah Booking menjadi CANCELLED.
3. Sistem menilai snapshot kebijakan Booking, kategori pembatalan, waktu terhadap Departure, pembayaran yang benar-benar diakui, serta pengecualian yang disetujui.
4. Petugas berwenang menerima/menolak permintaan atau mencatat keputusan pembatalan operator/keselamatan sesuai kewenangan.
5. Dampak keputusan mengikuti scope cancellation request: scope BOOKING dapat mentransisikan Booking ke CANCELLED; scope PARTICIPANT hanya mengubah BookingParticipant terkait menjadi CANCELLED dan tidak membatalkan peserta lain. Booking tetap berjalan selama peserta lain masih eligible dan kewajibannya terpenuhi. Keputusan, scope, peserta sasaran, aktor, dan alasan dicatat secara audit.
6. Refund, bila ada, dibuat sebagai kewajiban finansial terpisah yang menunjuk sumber transaksi pembayaran peserta dan cancellation case. Persetujuan refund belum berarti uang sudah dikirim.
7. Setiap Refund diselesaikan melalui tepat satu payout sukses dengan nominal sama persis dengan approved_amount. Payout attempt yang gagal dicatat terpisah dan bukan fakta uang keluar; payout sukses kedua untuk Refund yang sama tidak diperbolehkan.
8. Pelepasan CapacityAllocation diputuskan terpisah dari DP hangus/refund dan dilakukan secara idempoten sesuai kebijakan operasional.
9. Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak instruksi berhasil diterbitkan setelah transaksi Booking commit. Jika tidak ada pembayaran tepat waktu, Booking menjadi EXPIRED, CapacityAllocation dilepas tepat satu kali, dan instruksi aktif direvoke secara atomik. Aturan ini bukan masa berlaku instruksi BALANCE H-3.
10. Pembayaran yang dilaporkan setelah deadline dinilai memakai timestamp transaksi provider yang terautentikasi, bukan waktu webhook diterima atau timestamp dari browser/customer. Pembayaran yang terbukti selesai sebelum deadline tetapi callback-nya terlambat masuk rekonsiliasi terhadap status Booking dan kapasitas saat ini; dana yang benar-benar terlambat/ambigu juga masuk rekonsiliasi Admin. Tidak ada auto-reactivation atau reacquisition kapasitas.

Pembatalan Departure oleh NUN sebelum trip dimulai karena cuaca/force majeure/kuota tidak terpenuhi: Booker menyampaikan pilihan FULL_REFUND 100% dana yang telah diterima atau RESCHEDULE tanpa biaya tambahan melalui kanal operasional NUN; Admin berwenang mencatat pilihan dan memproses resolution. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint. Kebijakan pembatalan peserta telah dikonfirmasi Owner: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, di bawah H-7 termasuk H-0 refund 0% dari nominal yang telah dibayar untuk peserta terkait. Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, gratis, harga sama, sesuai ketersediaan. Tidak melunasi sampai H-3 menyebabkan peserta dan slot hangus; seluruh paid-share hangus tanpa refund, sedangkan unpaid remainingAmount tidak lagi ditagih. CollectibleBalance hanya mencakup peserta ACTIVE yang masih memenuhi syarat. Partial refund didukung; satu Refund yang disetujui memiliki satu payout sukses. SLA publik tidak dijanjikan saat ini; retensi khusus dicatat saat onboarding/legal review. Pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering. Sebelum checkout berbayar diaktifkan, UI wajib menampilkan policy yang telah dikonfirmasi, meminta persetujuan pelanggan, dan menyimpan snapshot versi policy; ini adalah gerbang publikasi/penerapan teknis, bukan keputusan bisnis yang masih menunggu NUN.

## 7. Operasional perjalanan
1. Jadwal yang memenuhi syarat ditampilkan dalam daftar keberangkatan.
2. Admin meninjau manifest peserta serta total pembayaran, saldo, dan status pembayaran pada tingkat Booking; sistem tidak menampilkan status pembayaran individual peserta.
3. Panduan packing/perlengkapan peserta ditulis sebagai konten editorial pada paket di CMS yang sudah ada; tidak ada checklist kesiapan internal atau evidence center.
4. Admin mengoordinasikan peserta dan kru internal melalui WhatsApp/telepon sesuai SOP NUN. NIK, alamat, data kesehatan, dan identitas sensitif tidak dikirim ke grup. NIK dikumpulkan sebagai teks pada form checkout dan dilindungi sebagai PII; foto/scan KTP tidak diunggah, tidak disimpan, dan tidak menggunakan Restricted Evidence pada NUN V1.
5. Admin dapat mencatat CrewProfile yang ditugaskan pada roster Departure dengan role label bebas dan catatan opsional. Konfirmasi, availability, dan penggantian kru tetap offline.
6. TripExecution mencatat pelaksanaan aktual. Checklist yang tersedia hanya ON_TRIP/POST_TRIP dan terikat pada TripExecution.
7. Setelah perjalanan, petugas mencatat penyelesaian dan catatan operasional relevan.
8. Penyelesaian perjalanan tidak mengubah fakta pembayaran secara implisit.

### 7.1 Batas operating model V1

Core menyediakan hanya kemampuan yang memerlukan dukungan sistem; aktivitas yang dapat ditangani NUN melalui komunikasi dan SOP tetap manual. Konten dan keputusan operasional khusus NUN tetap menjadi tanggung jawab NUN, sedangkan Core menyediakan struktur, validasi, penyimpanan, dan penyajian yang telah ditetapkan pada kontrak masing-masing. Panduan packing/perlengkapan adalah konten editorial paket/CMS yang sudah ada; jangan membuat modul CMS kedua, inventaris perlengkapan, assignment per barang, pengadaan, fulfillment, atau surcharge perlengkapan.

Koordinasi PRE_TRIP dilakukan NUN melalui WhatsApp/telepon dan SOP offline. Core tidak menyediakan checklist atau readiness state PRE_TRIP, konfirmasi wajib, upload center persiapan biasa, approval/reopen workflow, pengingat otomatis, atau otomasi WhatsApp. NUN menghubungi peserta, mengirim pengingat, menyampaikan titik kumpul/jadwal, mengonfirmasi rencana kedatangan, dan menangani keterlambatan/ketidakhadiran. Data identitas sensitif, NIK, alamat, dan kesehatan tidak dibagikan pada grup komunikasi. NUN V1 mengumpulkan NIK sebagai teks pada checkout; tidak ada foto/scan KTP atau upload identitas melalui Restricted Evidence.

Manifest Departure adalah read model peserta terdaftar dari Booking `CONFIRMED` dan `CapacityAllocation` eligible. Manifest bukan bukti kehadiran; Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, dan allocation `RELEASED` tidak masuk manifest aktif. Tidak ada attendance/check-in, present/absent, actual-departure, attendance row, atau Operations attendance port. Departure History hanya menyimpan snapshot referensi peserta terdaftar dan tidak menyatakan hadir/berangkat.

Roster adalah catatan administratif kru yang direncanakan NUN per Departure: Admin memilih `CrewProfile` aktif, mengisi `role_label` teks bebas yang dapat diedit, dan catatan opsional non-sensitif. Roster dibatasi scope Departure Admin dan tunduk pada permission/audit. Tidak ada kru self-service/acceptance, state PLANNED/CONFIRMED/ACTUALIZED/WITHDRAWN/CANCELLED, katalog role wajib, multi-role/overlap/buffer engine, notifikasi otomatis, atau handoff ke `TripExecution`. Konfirmasi, ketersediaan, penggantian, dan komunikasi kru dilakukan Admin secara offline. `CrewAssignment` tetap fakta kru aktual yang terikat pada `TripExecution`, deferred, dan tidak digunakan/dibuat/diekspose pada NUN V1. Konten CMS, Booking, Scheduling, Operations, dan Payment tetap dimiliki domain masing-masing; Payment tidak menulis data Operations.

## 8. Pengelolaan konten
1. Content Editor membuat atau mengubah Page statis dan SiteConfiguration melalui template/field yang diizinkan; mengelola FAQ, navigasi, galeri, dan media sesuai kontrak.
2. Profil tim/pemandu dikelola sebagai aggregate/revision CMS khusus `TeamMemberProfile`, terpisah dari Page statis dan `CrewProfile` operasional; Article bukan bagian CMS V1.
3. Package, inclusion, itinerary, dan informasi produk perjalanan dikelola melalui capability Catalog/Pricing yang tersedia pada Admin content workspace; CMS Page tidak menjadi pemilik data produk.
4. Backend memvalidasi schema, revision, relasi, media purpose, dan izin.
5. Konten disimpan sebagai draf dan diterbitkan melalui revision lifecycle.
6. API publik hanya menampilkan published snapshots; perubahan slug mengikuti kebijakan redirect.
7. Publikasi dan perubahan penting dicatat pada audit.

## 9. Finance

Finance merupakan modul khusus di dalam Admin Dashboard terpadu, bukan aplikasi/subdomain tersendiri pada V1. Aksesnya menggunakan permission Finance yang independen dari permission CMS. Rincian origin dan batas akses berada di [arsitektur website publik, admin, dan Finance](../architecture/backend-system-architecture.md).
1. Finance membaca transaksi dan pembayaran sesuai izin.
2. Finance mencatat biaya operasional beserta kategori, tanggal, nominal, catatan, dan lampiran bila dibutuhkan.
3. Sistem menyajikan ringkasan pemasukan, pengeluaran, dan selisih per periode.
4. Koreksi dilakukan sebagai penyesuaian dengan alasan dan jejak audit.
5. Finance tidak mengubah status pemesanan atau pembayaran melalui modul Finance.
6. Rekonsiliasi menghubungkan fakta pembayaran dengan catatan kas/bank tanpa menggandakan transaksi sumber.

## 10. Pengguna dan keamanan
1. Provisioning membuat instalasi, basis data, konfigurasi, dan tepat satu akun awal Owner.
2. Owner mengaktifkan akun dengan kredensial unik sekali pakai.
3. Owner membuat pengguna lain dan menetapkan izin sesuai tanggung jawab.
4. Backend memeriksa izin pada setiap permintaan terlindungi.
5. Tindakan sensitif memerlukan MFA atau autentikasi tambahan sesuai kebijakan.
6. Perubahan peran, status akun, verifikasi pembayaran, dan konfigurasi keamanan dicatat.
7. Penonaktifan akun mencegah sesi baru dan mencabut sesi aktif sesuai kebijakan.

## 11. Ringkasan status domain

Allowlist teknis dan state machine baseline ditetapkan pada [Katalog Status dan Lifecycle](../domain/domain-model-and-data-ownership.md). Dokumen ini hanya ringkasan alur; keputusan bisnis yang telah dikonfirmasi harus mengikuti [Register Keputusan Bisnis](./client-decisions-and-open-items.md), sedangkan detail atribusi pembayaran per peserta mengikuti spesifikasi transaksi dan Data Dictionary.

### Pemesanan
- PENDING_PAYMENT — menunggu pembayaran sesuai skema yang dipilih.
- CONFIRMED — memenuhi syarat konfirmasi.
- CANCELLED — dibatalkan melalui proses resmi.
- EXPIRED — melewati masa berlaku.
- COMPLETED — perjalanan selesai.

### Kewajiban pembayaran
- UNPAID — belum ada pembayaran yang diakui.
- PARTIALLY_PAID — pembayaran DP agregat Booking telah diakui dan masih ada saldo pelunasan.
- PAID — kewajiban pembayaran terpenuhi.
- OVERDUE — tenggat kewajiban terlewati.
- Status Refund tidak menjadi status PaymentObligation. Ringkasan REFUND_PENDING / PARTIALLY_REFUNDED / REFUNDED, bila dibutuhkan untuk tampilan, diturunkan dari aggregate Refund dan payout, bukan disimpan sebagai lifecycle kewajiban pembayaran.

### Status submission bukti pembayaran — ekstensi generic pembayaran manual

Status berikut hanya berlaku bagi instalasi Core yang secara eksplisit mengaktifkan pembayaran manual. Status ini **tidak digunakan pada NUN V1 Midtrans**, yang tidak memiliki PaymentSubmission atau unggah bukti pembayaran pelanggan.
- PENDING_VERIFICATION — menunggu pemeriksaan.
- ACCEPTED — diverifikasi dan menghasilkan transaksi pembayaran yang diakui.
- REJECTED — ditolak dengan alasan.
- WITHDRAWN — ditarik sesuai aturan.

Transisi Booking menjadi CONFIRMED setelah pembayaran DP agregat pada tingkat Booking sebesar 50% diverifikasi, atau pembayaran FULL 100% diverifikasi. Booking dapat berstatus `CONFIRMED` sementara PaymentObligation berstatus `PARTIALLY_PAID` sampai pelunasan diterima. Tidak ada PaymentObligation, transaksi provider, atau status kewajiban individual per peserta. Setiap transaksi agregat terverifikasi dialokasikan secara internal melalui ledger immutable per peserta untuk menghitung paid-share, sisa kewajiban, refund, dan forfeiture; ledger tidak mencatat siapa pengirim dana. Pembatalan tidak otomatis berarti refund selesai. Kebijakan pembatalan peserta dan konsekuensi H-3 telah dikonfirmasi Owner.

## 12. Skenario pengecualian wajib diuji
- Dua pengunjung memesan kuota terakhir secara bersamaan.
- Permintaan pemesanan dikirim berulang kali.
- Untuk instalasi yang mengaktifkan pembayaran manual generik: bukti diunggah setelah pemesanan kedaluwarsa.
- Untuk instalasi yang mengaktifkan pembayaran manual generik: bukti ditolak lalu diunggah ulang. Skenario ini tidak berlaku pada pembayaran pelanggan NUN V1 melalui Midtrans.
- Nominal kurang atau lebih dari tagihan.
- Admin mencoba verifikasi tanpa izin.
- Harga berubah setelah pemesanan dibuat.
- Jadwal dibatalkan ketika sudah memiliki peserta.
- Pengguna dinonaktifkan saat sesi masih aktif.
- Konten draf diminta melalui API publik.
- Proses kedaluwarsa/notifikasi berjalan berulang.

Setiap alur akan memiliki diagram transisi dan pengujian jalur berhasil, validasi gagal, konflik bersamaan, otorisasi, dan pengulangan permintaan.

## 13. Referensi keputusan klien

Keputusan bisnis V1 yang CONFIRMED serta item onboarding/konfigurasi non-blocking dirangkum pada [Register Keputusan Bisnis NUN ADVENTURE V1](client-decisions-and-open-items.md). Tidak ada OPEN DECISION bisnis yang saat ini menahan desain Core V1; register tersebut menjadi acuan untuk mencegah pertanyaan ulang atas hal yang sudah diputuskan.
