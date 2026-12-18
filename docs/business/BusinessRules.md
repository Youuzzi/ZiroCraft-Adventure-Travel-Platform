# Aturan Bisnis NUN ADVENTURE

> Dokumen induk untuk seluruh aturan, keputusan bisnis yang telah disetujui, alur layanan, dan batas operasional NUN ADVENTURE V1. Keputusan Owner yang tercantum di sini merupakan baseline; perubahan hanya dilakukan setelah persetujuan keputusan baru.

## 1. Prinsip alur
- Setiap proses memiliki aktor, prasyarat, hasil, dan kondisi gagal.
- Status pemesanan berbeda dari status pembayaran.
- Jadwal memiliki kapasitas; pemesanan mengalokasikan kapasitas melalui operasi atomik.
- Tindakan penting dicatat pada audit.
- Frontend mengatur pengalaman pengguna, tetapi backend memvalidasi aturan dan izin.

## 2. Penjelajahan katalog publik

### 2.1 Direktori Tim dan Profil Pemandu

1. Pengunjung membuka halaman Tim untuk melihat anggota tim yang berstatus aktif dan telah dipublikasikan.
2. Pengunjung dapat memfilter kategori Tim/Pemandu yang dipublikasikan sesuai allowlist pada [Register Keputusan Bisnis](./BusinessDecisions.md) §2.11; kategori tanpa profil publik tidak ditampilkan.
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
7. Admin mengelola profil, foto, urutan, dan status publikasi melalui CMS. Foto mengikuti pipeline pengelolaan media; statistik dan rating adalah input editorial, bukan agregasi transaksi/review otomatis.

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
3. Pada halaman checkout yang sama, pemesan mengisi data Booker sesuai field wajib bagian 12.2.4 dan menentukan jumlah peserta.
4. Halaman checkout menampilkan satu bagian Data Peserta untuk setiap orang. Data wajib peserta diisi langsung di halaman tersebut dan setiap orang memiliki record terpisah. Booker memberikan satu attestation tingkat checkout yang mencakup seluruh data peserta; tidak ada konfirmasi individual oleh peserta. Form dapat menyediakan prefill/copy dari Data Pemesan sebagai kemudahan. Tidak ada halaman intake eksternal, token undangan, link WhatsApp/email, reissue link, atau OTP.
5. Backend memvalidasi produk, jadwal, harga, jumlah peserta, kapasitas, dan kelengkapan seluruh data peserta sesuai policy perjalanan.
6. Dalam transaksi checkout, backend membuat Booking dan record BookingParticipant untuk setiap peserta, add-on, snapshot harga/terms/refund policy, PaymentObligation, capacity allocation, BookingStatusHistory, audit, dan outbox sesuai transaction boundary. Tidak perlu membuat placeholder peserta atau token intake jika seluruh data wajib dikirim dalam checkout.
7. Sistem membuat kode pemesanan unik dan satu kewajiban pembayaran total.
8. Booker memilih salah satu payment plan yang telah dikonfirmasi pada [Register Keputusan Bisnis](./BusinessDecisions.md) §2.5. Backend menghitung nominal dari plan tersebut untuk satu PaymentObligation agregat Booking; dampak lifecycle peserta terhadap paid-share dan collectibleBalance mengikuti keputusan keputusan bisnis terkait dan aturan transaksi [Model Domain](../domain/DomainModel.md).
9. Pemesan tetap berada di website NUN untuk melihat instruksi pembayaran internal yang terhubung ke Booking, menyelesaikan pembayaran melalui metode Midtrans yang telah diaktifkan, dan memeriksa statusnya. Detail provider, callback, rekonsiliasi, serta pelunasan dijelaskan pada §5. Tidak ada payment link terpisah, upload bukti pelanggan, atau redirect eksternal sebagai alur V1.
10. Pemesanan terlihat pada modul Booking di Admin Dashboard.

Jika transaksi gagal, semua perubahan harus dibatalkan. Jika kuota berubah sebelum commit, permintaan ditolak dan pemesan diminta memilih ulang. Tidak boleh terjadi kelebihan kapasitas.

## 4. Pemesanan Private Trip

Batas penggunaan transportasi/penginapan sebagai komponen paket atau quotation, serta larangan lini rental mandiri, mengikuti keputusan bisnis keputusan bisnis terkait §2.1. Bagian ini hanya menjelaskan alur Request/Offer dan konversi Private Trip menjadi Booking.

1. Pengunjung memilih produk Private Trip, paket publik (jika tersedia), tanggal, jumlah peserta/rombongan, dan titik kumpul.
2. Jika kebutuhan sesuai paket standar publik dan jadwal tersedia, pelanggan dapat melanjutkan pemesanan dengan harga yang ditampilkan.
3. Jika pelanggan meminta layanan, fasilitas, itinerary, tanggal, atau konfigurasi di luar paket publik, pelanggan mengirim PrivateTripRequest.
4. Backend mencatat permintaan tanpa mengalokasikan kapasitas.
5. Petugas meninjau kebutuhan dan membuat penawaran khusus berisi rincian, harga, ketentuan, dan masa berlaku.
6. Pemesan menyetujui atau menolak penawaran.
7. Penerimaan penawaran mengunci revisi yang dipilih dan memastikan belum ada revisi lain pada request yang sama berstatus diterima.
8. Setelah jadwal ditetapkan, sistem mengalokasikan kapasitas sesuai konfigurasi Private Trip. Satu rombongan dapat mengalokasikan satu unit GROUP, sedangkan jumlah peserta aktual tetap dicatat.
9. Pada halaman penerimaan penawaran/checkout website, pemesan mengisi Data Pemesan dan satu form Data Peserta untuk setiap orang, lalu mengonfirmasi penawaran dan memilih payment plan sesuai bagian 12.2.5.
10. Dalam transaksi yang sama, sistem membuat Booking resmi, satu BookingParticipant per orang, snapshot harga/kebijakan, CapacityAllocation, dan satu PaymentObligation. Penawaran diterima hanya dapat dikonversi satu kali.
11. Pemesan tetap berada di website NUN untuk melihat instruksi dan status pembayaran Midtrans; tidak ada upload bukti pembayaran pelanggan, payment link, atau participant intake link terpisah.

PrivateTripRequest dan penawaran yang belum diterima bukan Booking resmi dan tidak menahan kapasitas secara default.

## 5. Pembayaran melalui website NUN

1. Pemesan memilih payment plan sesuai bagian 12.2.5. Backend menerapkan satu payment plan untuk PaymentObligation agregat Booking dan satu pelunasan atas collectibleBalance peserta ACTIVE. Metode yang ditampilkan hanya metode Midtrans yang telah diaktifkan pada akun merchant NUN.
2. Sistem membuat satu PaymentObligation agregat untuk total Booking dan menampilkan halaman pembayaran internal website yang terikat pada Booking. Backend menghitung nilai tahap pembayaran berdasarkan payment plan keputusan bisnis terkait dan collectibleBalance peserta ACTIVE. Transaksi provider tetap agregat, tetapi nominal transaksi terverifikasi dialokasikan secara internal kepada peserta melalui ledger immutable berdasarkan snapshot harga dan tahap pembayaran. Alokasi ini digunakan untuk menghitung saldo, refund, dan forfeiture per peserta; bukan transaksi provider individual.
3. Pemesan tetap berada di website NUN untuk melihat instruksi pembayaran Midtrans dan status transaksi. Pelanggan menyelesaikan pembayaran melalui metode yang tersedia pada akun merchant; frontend tidak meminta referensi transfer manual atau upload bukti pembayaran.
4. Status pembayaran diperbarui dari callback Midtrans yang tervalidasi dan direkonsiliasi melalui Get Status sesuai kontrak provider. Callback bukan instruksi otoritatif untuk memilih tenant, Booking, atau status; provider/fitur yang belum diintegrasikan tidak boleh dianggap tersedia.
5. Backend memvalidasi signature callback, merchant/environment, order/resource binding, amount, currency, status transaksi, replay/idempotency, dan keterkaitan PaymentObligation.
6. Tidak ada PaymentSubmission atau customer payment-proof upload pada NUN V1. Pembayaran yang tidak cocok, belum final, atau terlambat masuk PaymentException/reconciliation sesuai kontrak.
7. Admin berizin dapat memeriksa transaksi aktual melalui mutasi rekening/dashboard provider bila diperlukan untuk rekonsiliasi; Admin tidak memverifikasi file bukti yang diunggah pelanggan karena alur tersebut tidak tersedia pada NUN V1.
8. Jika dana nyata telah diterima tetapi belum tercermin pada sistem, Admin melakukan manual reconciliation melalui Dashboard dengan actor, waktu, provider/bank reference, alasan, nominal yang diakui, dan audit. Rekonsiliasi tidak boleh menciptakan transaksi tanpa verifikasi dana aktual.
9. Jika tahap pembayaran awal diverifikasi, sistem mencatat collectibleBalance peserta ACTIVE dan deadline pelunasan sesuai bagian 12.2.9. Jika pelunasan diverifikasi, kewajiban menjadi lunas.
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
9. Expiry transaksi awal mengikuti konfigurasi/response Midtrans yang diverifikasi; H-3 adalah business deadline pelunasan terpisah. Backend merekonsiliasi status provider sebelum mentransisikan Booking menjadi EXPIRED dan melepas CapacityAllocation secara atomik/idempoten. Detail otoritatif berada pada bagian 12.2.9 dan [Runtime Booking](../runtime/BookingRuntime.md); jangan menetapkan TTL provider di dokumen alur ini.
10. Pembayaran yang dilaporkan setelah deadline dinilai memakai timestamp transaksi provider yang terautentikasi, bukan waktu webhook diterima atau timestamp dari browser/customer. Pembayaran yang terbukti selesai sebelum deadline tetapi callback-nya terlambat masuk rekonsiliasi terhadap status Booking dan kapasitas saat ini; dana yang benar-benar terlambat/ambigu juga masuk rekonsiliasi Admin. Tidak ada auto-reactivation atau reacquisition kapasitas.

Untuk pembatalan Departure oleh NUN sebelum trip dimulai, Booker menyampaikan pilihan resolution melalui kanal operasional NUN; Admin mencatat pilihan dan memproses resolution. Tidak ada customer account, OTP, customer portal, atau public resolution endpoint. Pilihan operator cancellation, kebijakan pembatalan peserta, refund per paid-share, reschedule, forfeiture, dan collectibleBalance mengikuti bagian 12.2.6–12.2.13. Backend melepaskan CapacityAllocation secara idempoten dan menyimpan snapshot policy yang disetujui Booker sebelum checkout berbayar diaktifkan.

## 7. Operasional perjalanan
1. Jadwal yang memenuhi syarat ditampilkan dalam daftar keberangkatan.
2. Admin meninjau manifest peserta serta total pembayaran, saldo, dan status pembayaran pada tingkat Booking; sistem tidak menampilkan status pembayaran individual peserta.
3. Panduan packing/perlengkapan peserta ditulis sebagai konten editorial pada paket di CMS yang sudah ada; tidak ada checklist kesiapan internal atau evidence center.
4. Admin mengoordinasikan peserta dan kru internal melalui kanal/SOP NUN. Penanganan NIK, alamat, data kesehatan, dan identitas sensitif mengikuti keputusan bagian 12.2.4 serta kontrol [Keamanan](../security/SecuritySpecification.md); data sensitif tidak dikirim ke grup komunikasi.
5. Admin dapat mencatat CrewProfile yang ditugaskan pada roster Departure dengan role label bebas dan catatan opsional. Konfirmasi, availability, dan penggantian kru tetap offline.
6. TripExecution mencatat pelaksanaan aktual. Checklist yang tersedia hanya ON_TRIP/POST_TRIP dan terikat pada TripExecution.
7. Setelah perjalanan, petugas mencatat penyelesaian dan catatan operasional relevan.
8. Penyelesaian perjalanan tidak mengubah fakta pembayaran secara implisit.

### 7.1 Batas operating model V1

Core menyediakan hanya kemampuan yang memerlukan dukungan sistem; aktivitas yang dapat ditangani NUN melalui komunikasi dan SOP tetap manual. Konten dan keputusan operasional khusus NUN tetap menjadi tanggung jawab NUN, sedangkan Core menyediakan struktur, validasi, penyimpanan, dan penyajian yang telah ditetapkan pada kontrak masing-masing. Panduan packing/perlengkapan adalah konten editorial paket/CMS yang sudah ada; jangan membuat modul CMS kedua, inventaris perlengkapan, assignment per barang, pengadaan, fulfillment, atau surcharge perlengkapan.

PRE_TRIP tetap koordinasi manual sesuai bagian 12.2.10; Core tidak menyediakan checklist/readiness state, approval/reopen, upload center persiapan, pengingat otomatis, atau otomasi WhatsApp. Penanganan NIK dan identitas sensitif mengikuti bagian 12.2.4 dan [Keamanan](../security/SecuritySpecification.md); tidak ada foto/scan KTP atau upload identitas melalui Restricted Evidence pada V1.

Manifest Departure adalah read model peserta terdaftar dari Booking `CONFIRMED` dan `CapacityAllocation` eligible sesuai [Model Domain](../domain/DomainModel.md); manifest bukan bukti kehadiran. Kelayakan peserta terminal/allocation mengikuti lifecycle [Model Domain](../domain/DomainModel.md). Tidak ada attendance/check-in atau present/absent workflow sesuai keputusan bagian 12.2.10. Departure History hanya menyimpan snapshot referensi peserta terdaftar.

Roster kru mengikuti scope sederhana bagian 12.2.10 dan model [Model Domain](../domain/DomainModel.md): Admin mengelola CrewProfile/role label/catatan pada Departure; konfirmasi, availability, dan penggantian tetap offline. Tidak ada crew self-service, role catalogue wajib, assignment/overlap engine, atau handoff otomatis. `CrewAssignment` aktual tetap deferred dan bukan bagian NUN V1. Konten CMS, Booking, Scheduling, Operations, dan Payment tetap dimiliki domain masing-masing; Payment tidak menulis data Operations.

## 8. Pengelolaan konten
1. Content Editor membuat atau mengubah Page statis dan SiteConfiguration melalui template/field yang diizinkan; mengelola FAQ, navigasi, galeri, dan media sesuai kontrak.
2. Profil tim/pemandu dikelola sebagai aggregate/revision CMS khusus `TeamMemberProfile`, terpisah dari Page statis dan `CrewProfile` operasional; Article bukan bagian CMS V1.
3. Package, inclusion, itinerary, dan informasi produk perjalanan dikelola melalui capability Catalog/Pricing yang tersedia pada Admin content workspace; CMS Page tidak menjadi pemilik data produk.
4. Backend memvalidasi schema, revision, relasi, media purpose, dan izin.
5. Konten disimpan sebagai draf dan diterbitkan melalui revision lifecycle.
6. API publik hanya menampilkan published snapshots; perubahan slug mengikuti kebijakan redirect.
7. Publikasi dan perubahan penting dicatat pada audit.

## 9. Finance

Finance merupakan modul khusus di dalam Admin Dashboard terpadu, bukan aplikasi/subdomain tersendiri pada V1. Aksesnya menggunakan permission Finance yang independen dari permission CMS. Rincian origin dan batas akses berada di [arsitektur website publik, admin, dan Finance](../architecture/SystemArchitecture.md).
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

## 11. Batas sumber kebenaran dan skenario pengecualian

Dokumen ini tidak mendefinisikan ulang allowlist status, lifecycle, atau aturan transaksi. Gunakan [Model Domain dan Kepemilikan Data](../domain/DomainModel.md) untuk aggregate/state machine dan [Spesifikasi Transaksi dan Konsistensi](../domain/TransactionRules.md) untuk locking, idempotency, rollback, serta atribusi nominal per peserta. Skenario uji, kriteria penerimaan, dan bukti eksekusi menjadi bagian [Pengujian dan Rilis](../testing/TestingAndRelease.md) pada [Spesifikasi Pengujian Backend](../testing/TestingStrategy.md).

## 12. Keputusan bisnis terkonfirmasi

### Otoritas dan pembagian tanggung jawab

Dokumen ini menjadi indeks tunggal keputusan bisnis klien dan batas tanggung jawab. Jika dokumen lama bertentangan, gunakan register ini untuk klasifikasi keputusan; domain/API/implementation specification tetap menjadi sumber detail teknis. Setiap perubahan keputusan harus dicatat dengan tanggal, dampak, dan dokumen turunan yang diperbarui.

- ZiroCraft bertanggung jawab atas arsitektur Core, database, API, workflow teknis, state machine, RBAC/permission, keamanan, validasi, audit, integrasi, testing, deployment, dan mekanisme konfigurasi.
- NUN bertanggung jawab atas kebijakan yang mengubah hasil bisnis: harga/arti komersial, syarat pembatalan/refund, keputusan operasional, konten, dan penetapan staf yang akan diberi akses.
- Jangan meminta NUN merancang struktur database, API, permission matrix, atau mekanisme teknis yang sudah ditetapkan ZiroCraft.

### Keputusan bisnis yang telah disetujui

#### Produk dan ruang lingkup
- Produk adalah Adventure Tour Operator Platform; ZiroCraft memiliki dan memelihara Core yang reusable dan brand-neutral. NUN ADVENTURE adalah klien/reference implementation pertama.
- Open Trip dan Private Trip adalah dua model partisipasi. Camping dan One Day Trip adalah format/pengalaman perjalanan. Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan dalam produk, CMS, website, maupun dokumentasi NUN.
- V1 tidak mencakup merchandise, penyewaan alat mandiri, transportasi/armada mandiri, rental kendaraan, atau inventaris/reservasi penginapan mandiri.
- Transportasi boleh menjadi fasilitas/add-on/komponen paket atau quotation trip bila relevan; penginapan boleh menjadi komponen quotation Private Trip Camping. Tidak ada sistem rental/fleet mandiri.
- Satu Booking berisi satu produk utama, satu Departure, banyak peserta, dan add-on yang melekat pada perjalanan; tidak ada multi-trip cart V1.

#### Arsitektur, CMS, dan website
- Instalasi klien berdiri sendiri dengan backend, database, deployment, domain, dan kredensial sendiri. Tidak ada shared operational database lintas klien untuk V1.
- Contoh domain deployment yang direncanakan: `nunadventure.com` (website publik), `admin.nunadventure.com` (satu Admin Dashboard), dan `api.nunadventure.com` (API). Domain resmi final dikonfirmasi saat onboarding deployment; Finance tetap modul di Admin Dashboard, bukan aplikasi/subdomain tersendiri.
- CMS adalah structured content management dengan template/field tetap, bukan page builder. Admin dapat membuat/mengedit konten terstruktur, preview, publish, dan unpublish. Tidak dapat mengatur layout bebas atau membuat komponen baru.
- CMS mengelola halaman statis seperti Home, About, Services, Contact, Header/Footer, serta konfigurasi situs. Detail TravelProduct/Open Trip/Private Trip dimiliki Catalog, bukan diduplikasi sebagai CMS Page.
- NUN mengelola konten dan data katalog melalui CMS/Admin yang disediakan. ZiroCraft menyiapkan template, field, validasi, preview, publikasi, dan API.
- Draft tidak mengubah konten publik sampai dipublikasikan. Public API hanya mengembalikan published snapshot yang aman.
- Isolasi tujuan media dan batas teknis penggunaan media merupakan tanggung jawab engineering ZiroCraft; NUN menetapkan staf nyata yang memerlukan akses, sedangkan ZiroCraft menyediakan permission dan penegakannya. Penetapan staf tidak mengubah batas tujuan media pada database.

#### Akun awal dan akses
- Setiap instalasi NUN memiliki tepat satu akun bootstrap Owner yang nyata dan menjadi milik NUN.
- Tidak membuat akun dummy, akun contoh, atau akun tambahan palsu.
- Owner mengaktifkan akun melalui provisioning aman dengan kredensial unik/sekali pakai; tidak ada shared default password. Owner kemudian mengundang/membuat Admin dan staf.
- ZiroCraft merancang RBAC, permission, backend guards, default-deny, MFA/step-up, session security, dan audit. NUN hanya menetapkan orang/staf nyata yang perlu diberi akses sesuai tanggung jawab.

#### Booking dan peserta
- Setiap peserta adalah record individual dengan stable opaque participant reference; peserta tidak digabung berdasarkan nama/NIK. Booker dan peserta adalah peran yang dapat berbeda.
- Data Pemesan wajib: nama lengkap sesuai KTP, nomor WhatsApp (format 08/62/+62 dinormalisasi), dan email.
- Data per peserta wajib: nama lengkap sesuai KTP, tanggal lahir, NIK 16 digit (untuk kebijakan WNI-only V1), gender, nomor WhatsApp peserta, alamat terdaftar untuk kebutuhan SIMAKSI, kode booking pendakian/SIMAKSI resmi, nama kontak darurat, hubungan, dan nomor kontak darurat. Nomor WhatsApp/email pemesan juga wajib.
- Catatan kesehatan/alergi bersifat opsional.
- Satu Booker mengisi seluruh field wajib pada form peserta yang terpisah untuk setiap orang dalam satu checkout, termasuk anggota rombongan yang tidak hadir. Setiap orang memperoleh record individual. Tidak ada akun/login pelanggan, OTP, konfirmasi individual, participant intake link, token undangan, atau integrasi lookup pihak ketiga yang diasumsikan. Prefill/copy dari Data Pemesan boleh disediakan sebagai kemudahan.
- Peserta wajib membawa KTP asli dan dokumen kesehatan saat keberangkatan, mengikuti SOP keselamatan, serta bertanggung jawab atas barang pribadi dan perlengkapan sewaan yang digunakan.
- Format tanggal untuk UI Indonesia adalah DD/MM/YYYY.
- Semua field peserta yang berstatus wajib dikumpulkan langsung pada checkout sebelum Booking dibuat. Setiap peserta memiliki bagian form dan record sendiri; satu persetujuan Booker pada checkout mencakup kebenaran dan tujuan penggunaan data seluruh peserta. Checkout juga menampilkan Privacy Notice NUN versi yang berlaku; `attestation_text_version` mengidentifikasi versi immutable gabungan teks attestation + Privacy Notice dan `data_attested_at` mencatat waktu acknowledgment oleh Booker. Ini adalah bukti versi pemberitahuan yang ditampilkan, bukan klaim bahwa consent merupakan satu-satunya dasar pemrosesan.
- **Kebijakan identitas V1: WNI-only.** Checkout NUN V1 hanya menerima peserta WNI dan menggunakan input NIK 16 digit. Ini adalah policy/configuration pada level tenant dan alur checkout, bukan constraint permanen pada shared Core atau database yang mengunci semua tenant sebagai WNI. NIK/KTP tidak otomatis membuktikan kewarganegaraan.
- **Extensibility Core:** model identitas peserta harus tetap nationality-neutral dan tidak menjadikan NIK sebagai satu-satunya identitas yang secara struktural wajib untuk semua instalasi. Jalur identity-document abstraction (misalnya paspor + negara penerbit) adalah extensibility Core untuk instalasi masa depan, bukan scope NUN V1. NUN V1 tetap memakai policy WNI dan input NIK yang telah dikonfirmasi.
- **Usia peserta V1:** peserta harus sudah berusia minimal 17 tahun pada saat checkout. Usia dihitung server-side dari tanggal lahir dan waktu checkout; peserta di bawah 17 tahun dan parent/guardian attestation tidak didukung pada V1.
- **Gender:** controlled code `MALE`/`FEMALE`, label UI `Laki-laki`/`Perempuan`; referensi eRinjani TNGR yang ditinjau menggunakan `Male`/`Female`.
- **Persetujuan checkout:** satu pernyataan Booker untuk seluruh data peserta yang diserahkan; server mencatat waktu dan versi teks. Tidak ada klaim bahwa peserta mengonfirmasi sendiri.

#### Kebijakan Privasi dan Hak Customer — acuan NUN ADVENTURE V1

NUN menggunakan kebijakan privasi yang disampaikan Owner sebagai baseline publik V1 dengan rekonsiliasi identitas yang telah diputuskan: **foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan**. Kategori data yang diproses adalah identitas peserta sesuai field wajib §2.4, kontak Booker, kontak darurat dan catatan kesehatan/alergi opsional, serta metadata pembayaran Midtrans yang tervalidasi (metode, jumlah, tanggal, status, dan referensi transaksi). Provider secret dan raw webhook payload bukan customer payment history.

Tujuan penggunaan: memproses Booking/trip; mengirim notifikasi dan reminder melalui email/WhatsApp; serta membantu NUN melakukan verifikasi identitas peserta saat keberangkatan. Verifikasi dan koordinasi keberangkatan adalah tanggung jawab operasional NUN di luar Core; Core tidak menambahkan attendance/check-in workflow.

Penyimpanan menggunakan database internal instalasi NUN dengan enkripsi dan akses terbatas kepada Admin/staf yang memang berwenang. NIK disimpan sebagai string terenkripsi, ditampilkan tersamarkan secara default, aksesnya dibatasi menurut kebutuhan tugas dan scope Booking/peserta/Departure, seluruh akses sensitif diaudit, serta plaintext dilarang masuk log/analytics. Sebelum go-live, ZiroCraft harus memverifikasi enkripsi field sensitif, database/storage/backup at rest, TLS in transit, least-privilege access, masking, dan audit akses.

**Retensi operasional peserta:** data peserta trip dipertahankan sekurang-kurangnya **12 bulan kalender setelah trip selesai** untuk arsip operasional. Ini adalah minimum bisnis NUN, bukan instruksi menghapus otomatis tepat pada bulan ke-12. Permintaan penghapusan setelah trip harus ditinjau per kategori, tujuan yang masih sah, Legal Hold, dan kewajiban audit/keuangan; hapus atau anonimisasi data yang memang sudah boleh dilepas, tetapi pertahankan fakta keuangan/audit dan data minimum yang masih wajib disimpan. Retensi finansial tidak mengikuti TTL PII peserta. Booking yang berakhir tanpa trip memerlukan pemetaan retention-start event lifecycle tersendiri sebelum policy terkait diaktifkan.

Customer dapat meminta akses/melihat data pribadi dan meminta penghapusan setelah trip melalui email atau WhatsApp resmi NUN. NUN menerima dan memverifikasi permintaan melalui kanal tersebut; Admin yang berwenang memproses akses/export atau erasure/anonimisasi secara scoped dan tercatat. V1 tidak menambahkan customer account/portal baru. Permintaan tidak otomatis menghapus data sebelum verifikasi identitas, pemeriksaan kewajiban retensi/Legal Hold, dan audit selesai.

Kontak privasi menggunakan kanal resmi NUN pada §2.14. Kontak tersebut menjadi konfigurasi CMS/SiteConfiguration, bukan konstanta backend; nomor WhatsApp harus dinormalisasi ke E.164 dan diverifikasi sebelum dipublikasikan.

#### Persyaratan SIMAKSI per tujuan

Alamat terdaftar dan kode booking pendakian/SIMAKSI resmi dikumpulkan hanya bila diwajibkan oleh izin tujuan terkait. Form field, format kode resmi, dan persyaratan dokumen diverifikasi per tujuan sebelum dipublikasikan; Core tidak menyimpan daftar kode atau meng-hardcode aturan izin per gunung. Pemeriksaan tambahan dan pengajuan izin tetap menjadi operasi manual NUN.

#### Pembayaran
- Seluruh proses pembayaran pelanggan berlangsung di website NUN dalam alur Booking/Checkout yang sama. Setelah Booking dibuat, pelanggan tetap berada di website untuk melihat instruksi pembayaran, memilih metode yang tersedia, dan memeriksa status pembayaran. NUN V1 menggunakan Midtrans; pelanggan tidak mengunggah bukti transfer/payment proof ke sistem. V1 tidak menggunakan payment link terpisah atau mengharuskan pelanggan berpindah ke situs lain untuk menyelesaikan proses pembayaran.
- Halaman/instruksi pembayaran adalah halaman website NUN yang terhubung ke Booking, bukan URL pembayaran eksternal yang dikirim lewat WhatsApp/email. Integrasi provider harus mengikuti prinsip pengalaman tetap di website; jangan mengasumsikan hosted checkout/redirect eksternal.
- Semua produk Open Trip dan Private Trip mendukung DP.
- Payment plan V1 hanya `FULL` 100% atau `DEPOSIT_AND_BALANCE` dengan DP tepat **50%**, lalu satu kali pelunasan seluruh sisa collectibleBalance peserta ACTIVE. Tidak ada persentase DP lain, nominal bebas, atau cicilan tahap ketiga. Booker hanya memilih `paymentPlan`; backend menghitung DP 50% dari total Booking dan client tidak mengirim `depositPercentage`/ `depositAmount`. Jika peserta CANCELLED, unpaid remainingAmount miliknya dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta ACTIVE lain; paid-share tetap mengikuti refund policy.
- Satu Booking memiliki satu PaymentObligation untuk total tagihan dan satu transaksi provider agregat per tahap pembayaran. Walaupun demikian, Core wajib menyimpan atribusi/alokasi nominal internal per peserta agar pembatalan, refund, pelunasan, dan forfeiture dapat dihitung per peserta. Alokasi bukan transaksi provider individual dan tidak menyatakan siapa yang secara pribadi mengirim uang. Rincian algoritme, pembulatan, rekonsiliasi, dan koreksi audit merupakan tanggung jawab engineering ZiroCraft.
- Batas pelunasan: paling lambat H-3 sebelum keberangkatan.
- **Booking confirmation:** pembayaran awal agregat pada tingkat Booking yang berhasil diverifikasi otomatis mengubah Booking menjadi `CONFIRMED`: DP 50% atau FULL 100%. Status Booking terpisah dari status PaymentObligation; Booking dapat `CONFIRMED` sementara PaymentObligation `PARTIALLY_PAID` sampai saldo dilunasi. Sistem menjalankan transisi Booking secara atomik. Peserta menjadi eligible untuk manifest melalui pembacaan Booking terkonfirmasi dan CapacityAllocation; tidak ada registrasi Operations atau attendance write. Sisa DP tetap jatuh tempo H-3.
- Midtrans dipilih sebagai provider pembayaran V1 untuk QRIS, Virtual Account, dan e-Wallet. Integrasi gateway otomatis termasuk dalam harga pembangunan; biaya transaksi/provider menjadi tanggungan NUN. Identitas merchant dan rekening settlement menggunakan identitas Owner serta rekening atas nama Owner. Metode tidak boleh diklaim aktif sebelum onboarding, konfigurasi, webhook, dan pengujian selesai.
- Rekonsiliasi manual tetap didukung sebagai tindakan Admin atas transaksi nyata yang diverifikasi melalui mutasi rekening/dashboard provider. Admin mencatat fakta transaksi, actor, waktu, referensi, alasan, dan audit melalui Dashboard; proses ini bukan upload bukti pembayaran oleh pelanggan.
- NUN V1 tidak menyediakan customer payment-proof upload, PaymentSubmission, atau purpose `PAYMENT_PROOF`. Status pembayaran berasal dari fakta transaksi Midtrans yang tervalidasi atau rekonsiliasi manual Admin atas dana yang benar-benar diterima. Under/overpayment atau tahap/nominal tidak cocok masuk exception/review dan tidak otomatis dianggap lunas.

#### Pembatalan oleh NUN
- Jika NUN membatalkan trip karena cuaca/force majeure/kuota tidak terpenuhi atau alasan pembatalan operator yang tercakup dalam keputusan ini, pelanggan memilih: refund 100% dari dana yang telah diterima tanpa potongan, atau reschedule ke tanggal lain tanpa biaya tambahan.
- Ini tidak menetapkan kebijakan pembatalan yang diminta peserta sendiri.

#### Pembatalan yang diminta peserta

Keputusan refund peserta dikonfirmasi Owner pada 9 Desember 2026 dan mengikuti acuan Tigadewa Adventure.
- Dasar persentase refund adalah nominal yang benar-benar telah dibayarkan peserta yang membatalkan, bukan total harga Booking.
- H-14 atau lebih awal: refund 100% dari nominal yang telah dibayarkan.
- H-13 sampai H-7: refund 50% dari nominal yang telah dibayarkan.
- Di bawah H-7 sampai hari keberangkatan (termasuk H-0): tidak ada refund; dana yang telah dibayarkan hangus.
- Jika satu peserta dari Booking rombongan membatalkan, kebijakan refund dihitung hanya untuk pembayaran yang dapat diatribusikan kepada peserta tersebut. Slot peserta yang membatalkan hangus; tidak dialihkan otomatis. Perlakuan kapasitas tersisa untuk penjualan kembali mengikuti keputusan operasional NUN.
- Reschedule maksimal satu kali, diajukan paling lambat H-7 sebelum keberangkatan awal, tanpa biaya tambahan, mengikuti ketersediaan jadwal, dan harga jadwal pengganti dianggap sama. Tidak ada penagihan/pengembalian selisih harga.
- Refund 50% pada rentang H-13 sampai H-7 merupakan 50% dari nominal yang telah dibayar untuk peserta terkait, bukan 50% dari total Booking. Nominal eligible dihitung sistem dari policy snapshot dan paid-share; Admin hanya menyetujui atau menolak hasil tersebut, bukan mengurangi/menentukan nominal secara discretionary. Satu Refund yang disetujui memiliki satu payout sukses; percobaan payout gagal dicatat terpisah. Multiple successful payout untuk satu Refund tidak diaktifkan.

#### Kanal operasional refund
- V1 tidak menyediakan public refund request form. Pelanggan menghubungi kanal resmi NUN; Admin mencatat dan memproses permintaan di Dashboard.
- Refund approval, payout attempt, dan payout yang benar-benar berhasil adalah fakta terpisah. Payout manual dicatat dengan reference dan bukti transfer.
- Finance V1 adalah operational recordkeeping/reconciliation, bukan ERP/general ledger/full accounting.

#### Kedaluwarsa Booking dan pelunasan H-3
- **Expiry transaksi Midtrans:** masa berlaku transaksi awal FULL/DEPOSIT adalah parameter integrasi provider yang harus mengikuti konfigurasi dan response Midtrans setelah merchant onboarding. TTL 15 menit berasal dari rancangan instruksi transfer manual lama dan tidak menjadi kebijakan bisnis V1 yang otomatis dibawa ke Midtrans. Backend hanya menetapkan expiry dari konfigurasi/response provider yang terverifikasi; jangan mengarang atau meng-hardcode 15 menit sebelum bukti sandbox/provider tersedia.
- Jika provider menyatakan transaksi expired, backend memeriksa status terkini melalui callback tervalidasi/Get Status, lalu merekonsiliasi Booking dan melepas CapacityAllocation tepat satu kali secara atomik/idempoten. Callback yang datang terlambat tidak otomatis berarti pembayaran terlambat; timestamp transaksi provider yang terautentikasi menjadi dasar keputusan. Deadline pelunasan H-3 adalah keputusan bisnis terpisah dan tetap berlaku.
- **Late payment:** pembayaran yang benar-benar terjadi setelah deadline tidak mengaktifkan kembali Booking secara otomatis. Sistem menandainya untuk rekonsiliasi; Admin memeriksa status transaksi dan ketersediaan kapasitas. Jika tidak dapat dipenuhi, dana ditangani melalui prosedur refund yang berlaku. Callback terlambat yang membuktikan transaksi provider berhasil sebelum deadline harus dibedakan dari pembayaran yang benar-benar dilakukan setelah deadline.
- **Pelunasan H-3 — keputusan Owner 9 Desember 2026:** jika peserta tidak melunasi sisa kewajiban teralokasinya sampai tenggat H-3, peserta terkait dinyatakan hangus, slot peserta tersebut hangus, seluruh paid-share peserta tersebut hangus tanpa refund, dan unpaid remainingAmount tidak lagi ditagih. Peserta lain dalam Booking yang sama tidak otomatis ikut hangus jika kewajiban mereka telah dipenuhi. Tidak ada toleransi otomatis karena peserta masih berkomunikasi dengan Admin. Aturan H-3 berbeda dari expiry transaksi provider pada pembayaran awal FULL/DEPOSIT.

#### Operasional PRE_TRIP dan roster kru
- operasional PRE_TRIP V1 hanya memakai konten editorial paket yang sudah ada untuk panduan peserta; koordinasi peserta/kru tetap offline. Tidak ada PRE_TRIP checklist, readiness, evidence center, approval, atau READY gate.
- roster kru V1 menyediakan pencatatan roster kru sederhana per Departure di Admin: CrewProfile, role label bebas, dan catatan opsional. Konfirmasi/availability tetap offline; tidak ada role catalogue, multi-role/overlap/buffer engine, atau handoff otomatis.
- Kedua arah ini sudah direkonsiliasi melalui keputusan penyederhanaan operasional V1. Jangan menanyakan kembali keputusan fitur yang telah dikeluarkan dari V1.

#### Direktori Tim dan Pemandu

Keputusan penambahan direktori publik Tim/Pemandu disetujui Owner pada 10 Desember 2026 dan termasuk dalam nilai proyek Rp7.800.000 sebagai bagian CMS terstruktur.
- Website memiliki halaman daftar tim dengan filter kategori Guide, Asisten, Porter, Dokumenter, dan Admin; kartu profil; serta halaman detail profil.
- Profil dikelola Admin melalui CMS, termasuk foto, nama, jabatan, biografi, pengalaman, jumlah trip, statistik rating/review, spesialisasi, sertifikasi/kredensial, status publikasi, dan urutan tampilan.
- Statistik rating/review, pengalaman, dan trip count pada V1 merupakan nilai editorial yang diinput/diverifikasi Admin; tidak ada sistem review pelanggan atau agregasi otomatis.
- Detail profil menyediakan CTA WhatsApp dengan kosa kata milik NUN sendiri. Label CTA: **Konsultasi Private Trip**. Pesan menyebut nama profil anggota tim yang sedang dilihat saja (tanpa jabatan/peran), lalu meminta informasi tujuan/gunung, tanggal rencana, jumlah peserta, dan durasi perjalanan. Nomor tujuan adalah kontak WhatsApp resmi NUN dari SiteConfigurationRevision published; frontend tidak boleh menyusun nomor atau pesan sendiri.
- CTA hanya membuka WhatsApp; tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, PaymentObligation, pembayaran, atau penugasan guide.
- Profil publik adalah aggregate CMS terpisah dari CrewProfile/DepartureCrewRosterEntry operasional dan tidak menciptakan User/Role Identity.
- Scope tidak mencakup sistem review pelanggan, kalender ketersediaan, HR, assignment guide, atau booking guide otomatis.
- ZiroCraft bertanggung jawab atas desain Core, schema, API, authorization, dan implementasi; NUN menyediakan serta memverifikasi data/foto/kredensial profil dan kontak resmi.

#### Unpaid share saat peserta CANCELLED sebelum H-3

Keputusan Owner pada 10 Desember 2026: jika pembatalan peserta disetujui sebelum H-3, unpaid remainingAmount peserta tersebut langsung dikeluarkan dari collectibleBalance dan tidak dialihkan kepada peserta ACTIVE lain. Gross PaymentObligation.amount_due serta transaksi provider historis tetap menjadi snapshot/fakta agregat dan tidak ditulis ulang. Paid-share peserta CANCELLED mengikuti refund policy pada §2.7; slot peserta hangus dan tidak dialihkan otomatis. Engineering merevoke/supersede PaymentInstruction BALANCE yang stale secara atomik/idempoten. Aturan ini melengkapi H-3 unpaid-balance deadline pada §2.9.

#### Departure ABORTED — batas operasional internal NUN

Jika TripExecution telah dimulai lalu operasi dihentikan, NUN menangani peserta, komunikasi, dan remedy komersial melalui SOP/internal mereka. Core V1 tidak menyediakan workflow remedy ABORTED, kalkulasi kompensasi, refund otomatis, reschedule otomatis, atau perubahan Booking/capacity akibat abort. Core hanya mencatat fakta lifecycle TripExecution ABORTED, Departure ABORTED, dan Departure History sesuai kontrak Operations. Penanganan internal NUN tidak menjadi OPEN DECISION atau acceptance scope sistem.

#### Kontak resmi NUN untuk konfigurasi instalasi

Owner telah memberikan akun Instagram nunadventure, TikTok nunadventureindonesia, WhatsApp 085782002725, dan email nalurinegriadventureindonesia@gmail.com. Nilai ini merupakan data konten/konfigurasi instalasi NUN, bukan konstanta backend, credential autentikasi, atau keputusan schema. Simpan pada field SiteConfiguration yang sesuai dan tampilkan hanya dari published revision. Nomor WhatsApp perlu dinormalisasi ke E.164 (perkiraan format Indonesia +6285782002725) dan diverifikasi oleh Owner sebelum link wa.me produksi diaktifkan. Akun sosial ditautkan sebagai URL profil publik yang tervalidasi; email dipakai sebagai kontak publik hanya sesuai persetujuan Owner.

### Informasi onboarding dan konfigurasi

Tidak ada keputusan bisnis V1 yang saat ini menahan desain Core. Butir berikut merupakan materi onboarding, konfigurasi, atau gerbang operasional; bukan alasan untuk membuka ulang keputusan yang telah disetujui.

#### Onboarding merchant dan deployment
- Merchant identity dan settlement account Midtrans adalah milik Owner. Pendaftaran/verifikasi merchant menggunakan identitas dan dokumen usaha Owner; rekening settlement menggunakan rekening atas nama Owner.
- Integrasi Midtrans otomatis termasuk dalam harga pembangunan yang disepakati. Metode yang dapat digunakan mengikuti hasil aktivasi merchant dan ketersediaan pada akun NUN; biaya transaksi/provider ditanggung NUN. Metode tidak boleh ditampilkan sebagai aktif sebelum onboarding, konfigurasi, webhook, dan pengujian selesai.
- Domain dan hosting berada di luar harga pembangunan Rp7.800.000 dan dibayar terpisah oleh NUN. Domain resmi final dikonfirmasi pada onboarding deployment.
- Identitas brand final, logo, foto, dan aset brand dikumpulkan sebagai materi onboarding. Tiga Dewa Adventure hanya menjadi referensi arah UI/UX, bukan sumber konten atau identitas NUN.
- Materi konten dan aset brand diserahkan NUN saat onboarding; pembagian tanggung jawab pengelolaan konten setelah handoff mengikuti §2.2.
- Alamat publik NUN belum dikonfirmasi dan tidak boleh ditampilkan sebagai alamat resmi sebelum Owner menyetujuinya.

#### Informasi operasional yang tidak memblokir desain
- SLA pengembalian dana tidak dijanjikan sebagai komitmen publik sampai NUN menentukan target. Finance V1 tetap mencatat persetujuan dan payout aktual tanpa mengotomatisasi janji SLA.
- Penyesuaian harga Meeting Point dikonfigurasi ZiroCraft. Jika NUN belum menetapkan biaya khusus, nilai awal adalah nol; konfirmasi nilai dilakukan saat konfigurasi katalog dan tidak menghambat desain.
- Persetujuan dasar hukum formal, kategori retensi finansial, dan pengecualian lain mengikuti kebijakan privasi §2.4.1 dan harus diperoleh sebelum policy terkait diaktifkan.
- Persyaratan dokumen khusus gunung/izin mengikuti §2.4.2 dan hanya ditambahkan bila ketentuan resmi tujuan telah diverifikasi.

### Batas tanggung jawab bisnis dan engineering

Register ini hanya menjadi sumber keputusan klien, kebijakan bisnis, dan informasi onboarding NUN. Detail implementasi teknis tidak didefinisikan ulang di sini: arsitektur dan batas modul dimiliki [Arsitektur Sistem](../architecture/SystemArchitecture.md); route/DTO [Kontrak API](../api/APIContracts.md); schema/migration [Database Schema](../database/DatabaseSchema.md); model dan transaksi [Model Domain](../domain/DomainModel.md); frontend [Spesifikasi Frontend](../frontend/FrontendSpecification.md); permission/privacy [Spesifikasi Keamanan](../security/SecuritySpecification.md); runtime/operasi [Operasional Runtime](../runtime/RuntimeOperations.md); skenario pengujian, acceptance, dan release gate [Pengujian dan Rilis](../testing/TestingAndRelease.md). Engineering harus menerapkan keputusan yang telah disetujui tanpa mengubahnya secara sepihak. Status pekerjaan dan evidence aktual hanya dicatat pada `ImplementationProgress.md`.

## 13. Pengendalian perubahan keputusan

Keputusan bisnis yang tercantum dalam dokumen ini merupakan baseline yang telah disetujui. Keputusan tidak boleh diubah sepihak atau ditanyakan ulang tanpa alasan baru yang nyata. Perubahan hanya dilakukan setelah persetujuan Owner, kemudian diperbarui pada bagian yang menjadi pemilik aturan ini. Status implementasi dan bukti pengerjaan tidak dicatat di sini; seluruhnya hanya dicatat pada `ImplementationProgress.md`.
