# Aturan Bisnis NUN ADVENTURE

> Dokumen induk untuk seluruh aturan, keputusan bisnis yang telah disetujui, alur layanan, dan batas operasional NUN ADVENTURE V1. Keputusan Owner yang tercantum di sini merupakan baseline; perubahan hanya dilakukan setelah persetujuan keputusan baru.

## 1. Prinsip alur

- Setiap proses memiliki aktor, prasyarat, hasil, dan kondisi gagal.
- Status pemesanan berbeda dari status pembayaran.
- Jadwal memiliki kapasitas; pemesanan mengalokasikan kapasitas melalui operasi atomik.
- Tindakan penting dicatat pada audit.
- Antarmuka pengguna mengatur pengalaman pengguna, tetapi backend memvalidasi aturan dan izin.

## 2. Penjelajahan katalog publik

### 2.1 Direktori Tim dan Profil Pemandu

1. Pengunjung membuka halaman Tim dan melihat profil yang aktif serta telah dipublikasikan.
2. Pengunjung dapat memfilter kategori yang tersedia dan membuka detail profil. Kategori, field profil, urutan, publikasi, dan statistik editorial mengikuti §12.2.11.
3. CTA **Konsultasi Private Trip** membuka WhatsApp ke kontak resmi NUN dengan nama anggota tim yang sedang dilihat dan meminta informasi tujuan, tanggal rencana, jumlah peserta, serta durasi perjalanan. Template pesan menggunakan bahasa NUN:

   > Halo NUN ADVENTURE, saya ingin konsultasi mengenai rencana Private Trip bersama **[Nama Anggota Tim]**.
   >
   > Berikut gambaran perjalanan yang ingin saya rencanakan:
   >
   > - Tujuan/gunung:
   > - Tanggal rencana:
   > - Jumlah peserta:
   > - Durasi perjalanan:
   >
   > Mohon arahan dan informasi lebih lanjut. Terima kasih.

4. Percakapan dan tindak lanjut dilakukan NUN melalui WhatsApp. CTA tidak membuat Booking, PrivateTripRequest, Offer, alokasi kapasitas, pembayaran, atau penugasan pemandu.

### 2.2 Penjelajahan katalog perjalanan

1. Pengunjung membuka situs web publik.
2. Antarmuka pengguna meminta halaman terbit, destinasi, kategori pengalaman, dan katalog perjalanan.
3. Pengunjung menggunakan filter yang tersedia.
4. Pengunjung membuka detail melalui slug.
5. Backend hanya menyajikan produk dan konten yang boleh dipublikasikan.
6. Halaman detail menampilkan itinerary, fasilitas, persyaratan, keselamatan, paket, titik kumpul, harga, dan jadwal.

Kondisi gagal: slug tidak ditemukan, konten belum terbit, produk tidak aktif, atau jadwal tidak tersedia. Respons tidak boleh membocorkan data internal.

## 3. Pemesanan Open Trip

1. Pengunjung memilih produk, Departure, tepat satu paket yang tersedia, Meeting Point yang diizinkan, jumlah peserta, serta nol atau lebih Add-on opsional. Tidak memilih Add-on adalah pilihan yang sah dan tidak menambah biaya.
   - Paket A/B/C adalah alternatif, bukan komponen harga kumulatif. Backend memilih satu tier harga per peserta yang rentangnya cocok dengan jumlah peserta; harga tier, biaya Meeting Point per peserta, dan Add-on terpilih dihitung sebagai komponen terpisah.
2. Antarmuka pengguna memeriksa ketersediaan terbaru; pemeriksaan ini belum menjadi reservasi kapasitas permanen.
3. Booker mengisi data pemesan dan seluruh data peserta pada checkout yang sama. Persyaratan field, identitas, attestation, dan privasi mengikuti §12.2.4.
4. Backend memvalidasi katalog, harga, jumlah peserta, kapasitas, dan kelengkapan data.
5. Dalam satu transaksi, backend membuat Booking, record peserta individual, snapshot harga/kebijakan, PaymentObligation, CapacityAllocation, status history, audit, dan Outbox sesuai kontrak domain.
6. Booker memilih rencana pembayaran yang disetujui pada §12.2.5. Backend menghitung nominal dan alokasi peserta; client tidak menentukan nominal DP.
7. Booker tetap berada di website NUN untuk menyelesaikan pembayaran dan memeriksa status melalui metode yang telah diaktifkan. Ketentuan provider dan rekonsiliasi mengikuti §12.2.5.
8. Booking internal berstatus `PENDING_PAYMENT` tetap dapat disimpan untuk mengikat snapshot, PaymentObligation, kapasitas, dan proses pembayaran, tetapi **tidak ditampilkan pada daftar/workspace Booking operasional Admin dan tidak dihitung sebagai peserta terdaftar/manifest Departure**. CapacityAllocation yang sudah dibuat tetap merupakan hold kapasitas sementara selama proses pembayaran; hold ini bukan bukti peserta terdaftar dan dilepas tepat satu kali setelah expiry provider diverifikasi. Booking baru masuk workspace operasional setelah pembayaran awal DP tepat 50% atau FULL 100% berhasil diverifikasi backend dan transisi Booking menjadi `CONFIRMED`. Setelah pernah dikonfirmasi, Booking tetap tersedia pada riwayat/operasional sesuai lifecycle berikutnya (misalnya CANCELLED atau COMPLETED).

Jika transaksi gagal, seluruh perubahan harus rollback. Jika kapasitas berubah sebelum commit, permintaan ditolak tanpa membuat Booking atau alokasi parsial. Tidak boleh terjadi kelebihan kapasitas.

## 4. Pemesanan Private Trip

Private Trip V1 memiliki dua jalur yang berbeda:

1. **Produk Private Trip yang tersedia di katalog publik.** Pengunjung memilih TravelProduct Private Trip yang sudah dipublikasikan, paket yang tersedia, tanggal/Departure, jumlah peserta, dan Meeting Point. Booking dilakukan langsung melalui checkout publik. Produk katalog dapat dipesan mulai satu peserta. Harga per peserta mengikuti tier jumlah peserta yang dikonfigurasi Admin secara eksplisit; sistem tidak membuat harga tier melalui rumus biaya atau persentase.
   - Package A/B/C adalah pilihan alternatif, bukan harga kumulatif. Setiap PricePackage memiliki satu atau lebih tier harga per peserta dengan rentang jumlah peserta inklusif yang tidak saling overlap. Backend memilih tepat satu tier yang cocok; jika tidak ada tier yang cocok, checkout ditolak. Nominal tier ditetapkan Owner/Admin dan bukan dihitung dari jarak, transportasi, kendaraan, atau biaya operasional.
2. **Permintaan tujuan/perjalanan khusus yang belum tersedia di katalog publik.** Pelanggan menghubungi NUN melalui kanal komunikasi resmi. Admin dan pelanggan membahas kebutuhan, harga, dan pengaturan perjalanan secara langsung di luar sistem. V1 tidak menyediakan workflow PrivateTripRequest/Offer atau kalkulator quotation khusus untuk jalur ini.

Jalur konsultasi khusus tidak membuat Booking, Offer, atau alokasi kapasitas di sistem. Jika pelanggan kemudian ingin memesan produk yang tersedia di katalog publik, pelanggan menggunakan alur Booking publik yang berlaku.

## 5. Pembayaran

1. Booker memilih rencana pembayaran FULL atau DEPOSIT_AND_BALANCE sesuai §12.2.5. Backend membuat `BookingPriceSnapshot` yang immutable saat Booking resmi dibuat; total PaymentObligation berasal dari snapshot tersebut.
2. Backend membuat satu PaymentObligation agregat untuk total Booking. Nominal provider tetap agregat, sedangkan alokasi internal per peserta digunakan untuk saldo, refund, dan forfeiture.
3. Setiap permintaan pembayaran ke Midtrans dicatat sebagai PaymentAttempt tersendiri. PaymentAttempt memiliki order reference unik dan stage pembayaran; retry yang sah membuat attempt baru, bukan menimpa attempt lama.
4. PaymentAttempt bukan bukti dana diterima. PaymentTransaction hanya dibuat setelah status provider yang sah diverifikasi dan nominal/currency/stage cocok. Satu PaymentTransaction yang diakui per tahap pembayaran; pembayaran sukses duplikat/terlambat yang tidak dapat diterapkan masuk PaymentException.
5. Booker tetap berada di website NUN. Backend membuat transaksi Midtrans Snap dan memberikan token pembayaran yang diperlukan ke antarmuka pengguna melalui response no-store; Server Key dan Signature Secret Key tidak pernah dikirim ke browser.
6. Status transaksi berasal dari webhook Midtrans yang signature-nya tervalidasi dan rekonsiliasi Get Status. Pemrosesan webhook wajib idempoten; notifikasi berulang tidak boleh menggandakan transaksi/alokasi. Status ambigu, tidak berurutan, nominal tidak cocok, atau reversal tidak boleh otomatis dianggap lunas.
7. Admin tidak dapat membuat PaymentTransaction atau menandai pembayaran lunas secara manual. Jika status pembayaran belum jelas, Admin menelusuri Booking/PaymentAttempt di CMS dan meminta pemeriksaan status Midtrans (Get Status); PaymentTransaction hanya diakui setelah status provider, referensi, nominal, mata uang, tahap, dan waktu transaksi berhasil diverifikasi.
8. Finance membaca fakta pembayaran yang telah diakui; Finance tidak membuat atau mengubah fakta provider.
9. Deadline pelunasan, expiry provider, late payment, collectibleBalance, dan dampak peserta CANCELLED mengikuti §12.2.5 dan §12.2.9.

V1 hanya mendukung FULL atau DP tepat 50% diikuti satu kali pelunasan. Cicilan tahap ketiga dan customer unggah bukti pembayaran tidak tersedia.

## 6. Pembatalan, refund, dan kedaluwarsa

1. Pelanggan menyampaikan permintaan melalui kanal resmi NUN; Admin mencatat pengaju, alasan, dan waktu penerimaan di Dashboard.
2. Sistem membuat cancellation case. Pengajuan belum otomatis mengubah Booking atau peserta.
3. Admin memutuskan scope pembatalan dan memprosesnya sesuai kebijakan yang telah disetujui pada §12.2.6–§12.2.13.
4. Dampak pembatalan terhadap Booking, peserta, paid-share, collectibleBalance, kapasitas, refund, dan reschedule mengikuti aturan pada bagian tersebut.
5. Persetujuan refund, payout attempt, dan payout sukses merupakan fakta terpisah. Satu Refund hanya boleh memiliki satu payout sukses.
6. Expiry transaksi provider mengikuti status Midtrans yang diverifikasi; H-3 adalah deadline bisnis terpisah. Tidak ada auto-reactivation atau reacquisition kapasitas setelah expiry.
7. Pembatalan operator dan Departure ABORTED ditangani sesuai pembagian tanggung jawab NUN dan Core pada §12.2.6 dan §12.2.13.

## 7. Operasional perjalanan

1. Jadwal yang memenuhi syarat ditampilkan dalam daftar keberangkatan.
2. Admin meninjau manifest peserta serta total pembayaran, saldo, dan status pembayaran pada tingkat Booking; sistem tidak menampilkan status pembayaran individual peserta.
3. Panduan packing/perlengkapan peserta ditulis sebagai konten editorial pada paket di CMS yang sudah ada; tidak ada checklist kesiapan internal atau evidence center.
4. Admin mengoordinasikan peserta dan kru internal melalui kanal/SOP NUN. Penanganan NIK, alamat, data kesehatan, dan identitas sensitif mengikuti keputusan §12.2.4 serta kontrol [Keamanan](../security/SecuritySpecification.md); data sensitif tidak dikirim ke grup komunikasi.
5. Admin dapat mencatat CrewProfile yang ditugaskan pada roster Departure dengan label peran bebas dan catatan opsional. Konfirmasi, availability, dan penggantian kru tetap offline.
6. Core V1 tidak menyediakan TripExecution, OperationalChecklist, ChecklistItem, ChecklistRecord, attendance/check-in, atau Departure History workflow.
7. Pelaksanaan perjalanan, konfirmasi peserta/kru, pencatatan kejadian, dan penutupan operasional ditangani NUN melalui SOP serta komunikasi offline.
8. Status Booking dan fakta pembayaran tetap mengikuti lifecycle domain masing-masing; pencatatan offline tidak mengubah fakta transaksi sistem.

### 7.1 Batas model operasional V1

Core menyediakan hanya kemampuan yang memerlukan dukungan sistem; aktivitas yang dapat ditangani NUN melalui komunikasi dan SOP tetap manual. Konten dan keputusan operasional khusus NUN tetap menjadi tanggung jawab NUN, sedangkan Core menyediakan struktur, validasi, penyimpanan, dan penyajian yang telah ditetapkan pada kontrak masing-masing. Panduan packing/perlengkapan adalah konten editorial paket/CMS yang sudah ada; jangan membuat modul CMS kedua, inventaris perlengkapan, assignment per barang, pengadaan, fulfillment, atau surcharge perlengkapan.

PRE_TRIP readiness tetap koordinasi manual sesuai §12.2.10; Core tidak menyediakan checklist/readiness state, approval/reopen, upload center persiapan, atau otomasi koordinasi bebas. Pengecualian terbatas adalah template notifikasi transaksi/pembayaran/status yang secara eksplisit disetujui pada §12.2.4.3; notifikasi tersebut bukan checklist atau pengganti koordinasi Admin. Penanganan NIK dan identitas sensitif mengikuti §12.2.4 dan [Keamanan](../security/SecuritySpecification.md); tidak ada foto/scan KTP atau upload identitas melalui Restricted Evidence pada V1.

Manifest Departure adalah read model peserta terdaftar dari Booking `CONFIRMED` dan `CapacityAllocation` eligible sesuai [Model Domain](../domain/DomainModel.md); manifest bukan bukti kehadiran. Kelayakan peserta terminal/allocation mengikuti lifecycle [Model Domain](../domain/DomainModel.md). Tidak ada attendance/check-in, present/absent workflow, atau sistem Departure History. Riwayat dan catatan pelaksanaan keberangkatan dikelola NUN secara offline.

Roster kru mengikuti model [Model Domain](../domain/DomainModel.md): Admin mengelola CrewProfile/role label/catatan pada Departure; konfirmasi, availability, dan penggantian tetap offline. Tidak ada crew self-service, role catalogue wajib, assignment/overlap engine, atau handoff otomatis. Tidak ada CrewAssignment aktual. Konten CMS, Booking, Scheduling, Operations, dan Payment tetap dimiliki domain masing-masing; Payment tidak menulis data Operations.

## 8. Pengelolaan konten

1. Owner dan staf yang memiliki permission domain terkait mengelola konten melalui template, field, dan relasi terstruktur yang disediakan sistem. CMS bukan page builder; Catalog/Pricing bukan CMS Page. Owner mengisi nilai bisnis (deskripsi, harga, fasilitas, inclusions, exclusions, itinerary, media, dan informasi lain) sedangkan Core menyediakan struktur, validasi, penyimpanan, publikasi, dan penyajian. CMS/Catalog Admin tidak memberi Owner kendali atas layout, komponen, warna, tipografi, spacing, atau design system antarmuka pengguna. `cms.site_configuration.manage` tetap terpisah dari permission Page/Navigation sesuai matriks otorisasi.
2. Produk perjalanan, paket, itinerary, Meeting Point, dan add-on dimiliki Catalog/Pricing, bukan CMS Page.
3. Direktori Tim merupakan aggregate CMS terpisah dari CrewProfile operasional.
4. Perubahan disimpan sebagai draf/revision; API publik hanya menyajikan snapshot yang telah diterbitkan.
5. Informasi produk dan seluruh komponen komersial/editorial yang terlihat pelanggan—paket A/B/C, tier harga, inclusions dan exclusions masing-masing paket, biaya Meeting Point, Add-on, eligibility, itinerary, dan media—dibekukan dalam TravelProductRevision saat publish. Perubahan source Pricing tidak langsung mengubah harga/opsi publik; perubahan baru berlaku setelah revision produk baru berhasil dipublikasikan. Public catalog dan checkout memakai nilai dari revisi yang telah diterbitkan yang sama. Ketersediaan Departure, kapasitas, dan booking window tetap diperiksa live saat checkout dan dapat memblokir pemesanan tanpa mengubah snapshot terbit.
6. Detail revision, media association, authorization, dan publikasi mengikuti [Kontrak API](../api/APIContracts.md), [Spesifikasi Keamanan](../security/SecuritySpecification.md), dan [Operasional Runtime](../runtime/RuntimeOperations.md).
7. Provisioning Header/Footer dijalankan satu kali hanya bila SiteConfiguration PRIMARY belum ada; pembuatan konfigurasi, menu, dan item awal atomik. Jika konfigurasi sudah ada, retry menjadi no-op dan tidak menambal item yang hilang atau membuat ulang item yang sengaja dihapus Owner. CMS menjadi sumber kebenaran setelah inisialisasi.
8. Owner dapat mengelola Header Navigation dan Footer Navigation secara independen: label, target, urutan, tambah, sembunyikan/nonaktifkan, dan delete. Item selalu flat; target dapat berupa Page telah diterbitkan (`PAGE`), URL absolut HTTP/HTTPS (`URL`), atau rute sistem yang masuk daftar izin (`SYSTEM_ROUTE`). V1 menyediakan `TRIP_CATALOG` sebagai system route untuk katalog perjalanan; key stabil dipetakan ke path oleh antarmuka pengguna dan bukan path bebas dari CMS. CTA Header terpisah dan opsional/null; target CTA tetap PAGE atau URL.
9. Perubahan CMS mengikuti Draft → Preview → validasi → Publish atomik. Public website hanya membaca snapshot SiteConfiguration yang telah diterbitkan. Kegagalan validasi fatal tidak mengganti snapshot aktif.
10. Page draft/untelah diterbitkan/deleted menghasilkan HTTP 404 (kecuali redirect slug eksplisit yang valid). Jika target Page item navigasi tidak tersedia, item disembunyikan dari publik, tetap ada di CMS dengan warning, dan tidak dihapus otomatis. Item invalid yang dapat diisolasi tidak membatalkan publish konten lain yang valid; kegagalan schema/media/concurrency/invariant snapshot fatal tetap menggagalkan seluruh publish.

## 9. Finance

Finance adalah modul di dalam satu Admin Dashboard, bukan aplikasi atau subdomain tersendiri. Finance V1 mencatat dan merekonsiliasi fakta transaksi, payout, biaya, dan penyesuaian; bukan ERP, general ledger, atau sistem akuntansi penuh. Finance tidak mengubah status Booking atau fakta transaksi provider. Kebijakan bisnisnya mengikuti §12.2.8; kontrak teknis dan runbook mengikuti [Kontrak API](../api/APIContracts.md) dan [Operasional Runtime](../runtime/RuntimeOperations.md).

## 10. Pengguna dan keamanan

Setiap instalasi memiliki satu Owner nyata yang di-bootstrap melalui provisioning aman. Role aplikasi manusia V1 hanya `OWNER` dan `ADMIN`; Owner mengundang staf, memberikan role `ADMIN`, lalu menetapkan permission granular per akun Admin. ADMIN default-deny sampai Owner memberi grant; Admin A dan Admin B dapat memiliki hak berbeda. Finance, Content Editor, dan Operations adalah area tanggung jawab, bukan role keamanan aktif V1. Tidak ada akun pelanggan, portal peserta, atau login publik V1. Seluruh kontrol autentikasi, MFA, session, CSRF, authorization, audit, dan pencabutan sesi mengikuti [Spesifikasi Keamanan](../security/SecuritySpecification.md).

## 11. Batas sumber kebenaran dan skenario pengecualian

Dokumen ini adalah sumber keputusan dan workflow bisnis. Makna aggregate, lifecycle, relasi, dan invariant dimiliki [Model Domain](../domain/DomainModel.md); field dan constraint fisik dimiliki [Database Schema](../database/DatabaseSchema.md); route/DTO/permission dimiliki [Kontrak API](../api/APIContracts.md); arsitektur dan batas modul dimiliki [Arsitektur Sistem](../architecture/SystemArchitecture.md); keamanan dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md); runtime dan runbook dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md); skenario penerimaan dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md). Status implementasi dan evidence aktual hanya dicatat pada [Implementation Progress](../implementation/ImplementationProgress.md).

## 12. Keputusan bisnis yang disetujui

### 12.1 Otoritas dan pembagian tanggung jawab

Dokumen ini menjadi indeks tunggal keputusan bisnis klien dan batas tanggung jawab. Jika dokumen lama bertentangan, gunakan register ini untuk klasifikasi keputusan; domain/API/implementation specification tetap menjadi sumber detail teknis. Setiap perubahan keputusan harus dicatat dengan tanggal, dampak, dan dokumen turunan yang diperbarui.

- ZiroCraft bertanggung jawab atas arsitektur Core, database, API, workflow teknis, state machine, RBAC/permission, keamanan, validasi, audit, integrasi, testing, deployment, dan mekanisme konfigurasi.
- NUN bertanggung jawab atas kebijakan yang mengubah hasil bisnis: harga/arti komersial, syarat pembatalan/refund, keputusan operasional, konten, dan penetapan staf yang akan diberi akses.
- Jangan meminta NUN merancang struktur database, API, permission matrix, atau mekanisme teknis yang sudah ditetapkan ZiroCraft.

### 12.2 Keputusan bisnis yang telah disetujui

#### 12.2.1 Produk dan ruang lingkup

- Produk adalah Adventure Tour Operator Platform; ZiroCraft memiliki dan memelihara Core yang reusable dan brand-neutral. NUN ADVENTURE adalah klien/reference implementation pertama.
- Open Trip dan Private Trip adalah dua model partisipasi. Camping dan One Day Trip adalah format/pengalaman perjalanan. Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan dalam produk, CMS, website, maupun dokumentasi NUN.
- V1 tidak mencakup merchandise, penyewaan alat mandiri, transportasi/armada mandiri, rental kendaraan, atau inventaris/reservasi penginapan mandiri.
- Transportasi dan penginapan hanya dapat menjadi inclusion paket atau Add-on perjalanan yang dikonfigurasi Admin bila relevan; V1 tidak menyediakan quotation khusus di dalam sistem untuk tujuan di luar katalog. Tidak ada sistem rental/fleet mandiri.
- Satu Booking berisi satu produk utama, satu Departure, banyak peserta, dan nol atau lebih Add-on opsional yang melekat pada perjalanan; tidak ada multi-trip cart V1.
- Harga paket adalah harga dasar pilihan paket, bukan harga yang diganti oleh pilihan Meeting Point. Harga mulai yang ditampilkan pada katalog adalah harga Paket A (`price_packages.base_amount`), bukan biaya Meeting Point atau Add-on. Subtotal standar per peserta adalah harga paket yang dipilih + biaya Meeting Point per peserta. Add-on hanya ditambahkan bila dipilih, mengikuti satuan dan kuantitas yang disahkan untuk Add-on tersebut; jangan menganggap semua Add-on otomatis per peserta. Total Booking dihitung dari subtotal peserta dan biaya Add-on terpilih sesuai unit masing-masing. Nominal seluruh komponen ditetapkan Admin/Owner; sistem hanya memvalidasi pilihan dan menghitung total dari konfigurasi server.
- Untuk produk Private Trip yang tersedia di katalog publik, Admin mengonfigurasi nominal harga per peserta berdasarkan jumlah peserta atau rentang jumlah peserta. Tier harus eksplisit, tidak tumpang tindih, dan mencakup jumlah peserta yang dapat dipesan; satu paket dapat memiliki beberapa tier. Sistem memilih tier yang cocok dengan participantCount, lalu mengalikan harga per peserta dengan jumlah peserta. Private Trip katalog dapat dipesan mulai satu peserta. Permintaan tujuan khusus di luar katalog ditangani langsung oleh NUN di luar sistem V1.
  Admin mengatur kapasitas maksimum setiap Departure sesuai keputusan operasional NUN. Kapasitas adalah batas alokasi slot dan informasi ketersediaan, bukan target/minimum peserta keberangkatan. Sistem menghitung peserta terdaftar dan slot tersedia, tetapi tidak menetapkan jumlah minimum, tidak menilai apakah jumlah peserta sudah cukup, dan tidak membatalkan atau mengubah keputusan keberangkatan. Owner/NUN sepenuhnya menentukan apakah Departure tetap berangkat dan berapa peserta yang dianggap cukup.
- Meeting Point wajib dipilih dari opsi yang tersedia untuk paket dan Departure. Biayanya merupakan komponen tambahan terhadap harga paket; biaya nol tetap sah bila Admin/Owner menetapkan tidak ada tambahan biaya untuk kombinasi tersebut.
- Add-on sepenuhnya opsional. Add-on yang tidak dipilih tidak dibuat sebagai BookingAddOn dan tidak boleh masuk ke total harga. Add-on yang dipilih harus tersedia untuk produk, aktif, dan memenuhi aturan kuantitas/harga. Add-on yang sudah termasuk dalam PackageInclusion tidak boleh ditagihkan lagi untuk manfaat yang sama.
- Setiap Add-on memiliki satuan penagihan sesuai jenis layanan/barangnya; satuan tidak dipaksakan sama untuk seluruh Add-on. Satuan V1 yang disetujui adalah `PER_PARTICIPANT`, `PER_BOOKING`, `PER_UNIT`, dan `PER_GUIDE`. Admin/Owner menetapkan satuan dan nominal harga; untuk Add-on per unit/per guide Admin juga menetapkan batas kuantitas yang dapat dipesan. Kuantitas per peserta berada pada rentang 0 sampai jumlah peserta Booking; customer memasukkan jumlah peserta yang membutuhkan layanan tanpa wajib memilih identitas peserta tertentu. Kuantitas per Booking tetap 1 ketika dipilih. Kuantitas per unit/per guide berada pada rentang minimum/maksimum konfigurasi Admin. Add-on yang tidak dipilih tidak menghasilkan biaya atau BookingAddOn. Add-on hanya dapat dipilih bila aktif dan tersedia untuk kombinasi produk/paket serta Departure yang dipesan; backend memvalidasi ulang ketersediaan dan kuantitas saat checkout. Ketersediaan bukan inventaris atau reservasi aset; V1 tidak membangun stock/fulfillment system. Booking snapshot menyimpan Add-on terpilih, satuan, kuantitas, harga satuan, dan subtotal.

#### 12.2.2 Arsitektur, CMS, dan website

- Instalasi klien berdiri sendiri dengan backend, database, deployment, domain, dan kredensial sendiri. Tidak ada shared operational database lintas klien untuk V1.
- Contoh domain deployment yang direncanakan: `nunadventure.com` (situs web publik), `admin.nunadventure.com` (satu Admin Dashboard), dan `api.nunadventure.com` (API). Domain resmi final dikonfirmasi saat onboarding deployment; Finance tetap modul di Admin Dashboard, bukan aplikasi/subdomain tersendiri.
- CMS adalah structured content management dengan template/field tetap, bukan page builder. Admin mengelola konten melalui workspace yang mengelompokkan informasi sesuai tugas, menampilkan detail lanjutan saat diperlukan, serta menyediakan draft, preview, dan publish. Owner/Admin tidak mengatur layout bebas, komponen, warna, tipografi, spacing, atau design system antarmuka pengguna. Produk perjalanan dan paket tetap dikelola pada Catalog/Pricing Admin workspace, bukan sebagai CMS Page.
- CMS mengelola halaman statis seperti Home, About, Services, Contact, Header/Footer, serta konfigurasi situs. Detail TravelProduct/Open Trip/Private Trip dimiliki Catalog, bukan diduplikasi sebagai CMS Page.
- NUN mengelola konten dan data katalog melalui CMS/Admin yang disediakan. ZiroCraft menyiapkan template, field, validasi, preview, publikasi, dan API.
- Draft tidak mengubah konten publik sampai dipublikasikan. Public API hanya mengembalikan snapshot yang telah diterbitkan yang aman.
- Isolasi tujuan media dan batas teknis penggunaan media merupakan tanggung jawab engineering ZiroCraft; NUN menetapkan staf nyata yang memerlukan akses, sedangkan ZiroCraft menyediakan permission dan penegakannya. Penetapan staf tidak mengubah batas tujuan media pada database.

#### 12.2.3 Akun awal dan akses

- Setiap instalasi NUN memiliki tepat satu akun bootstrap Owner yang nyata dan menjadi milik NUN.
- Tidak membuat akun dummy, akun contoh, atau akun tambahan palsu.
- Owner mengaktifkan akun melalui provisioning aman dengan kredensial unik/sekali pakai; tidak ada kata sandi bawaan yang sama untuk semua instalasi. Owner kemudian mengundang/membuat Admin dan staf.
- ZiroCraft merancang RBAC, permission, backend guards, default-deny, MFA/step-up, session security, dan audit. NUN hanya menetapkan orang/staf nyata yang perlu diberi akses sesuai tanggung jawab.

#### 12.2.4 Booking dan peserta

- Setiap peserta adalah record individual dengan stable opaque participant reference; peserta tidak digabung berdasarkan nama/NIK. Booker dan peserta adalah peran yang dapat berbeda.
- Data Pemesan wajib: nama lengkap sesuai KTP, nomor WhatsApp (format 08/62/+62 dinormalisasi), dan email.
- Data per peserta wajib: nama lengkap sesuai KTP, tanggal lahir, NIK 16 digit (untuk kebijakan WNI-only V1), gender, nomor WhatsApp peserta, serta nama, hubungan, dan nomor kontak darurat. Field alamat selalu tersedia pada formulir Booking; kewajibannya mengikuti pengaturan `participantRequirements.registeredAddressRequired` pada published Trip revision. `hikingBookingCode` tetap opsional saat checkout dan dapat dilengkapi Admin setelah kode resmi diterima NUN. Nomor WhatsApp/email pemesan juga wajib.
- Catatan kesehatan/alergi bersifat opsional.
- Satu Booker mengisi seluruh field wajib pada form peserta yang terpisah untuk setiap orang dalam satu checkout, termasuk anggota rombongan yang tidak hadir. Setiap orang memperoleh record individual. Tidak ada akun/login pelanggan, OTP, portal peserta, participant intake link, token undangan, atau integrasi lookup pihak ketiga. Prefill/copy dari Data Pemesan boleh disediakan sebagai kemudahan. Konfirmasi transaksi WhatsApp setelah Booking CONFIRMED bukan akun, autentikasi, atau akses portal peserta.
- Peserta wajib membawa KTP asli dan dokumen kesehatan saat keberangkatan, mengikuti SOP keselamatan, serta bertanggung jawab atas barang pribadi dan perlengkapan sewaan yang digunakan.
- Format tanggal untuk UI Indonesia adalah DD/MM/YYYY.
- Semua field peserta yang berstatus wajib dikumpulkan langsung pada checkout sebelum Booking dibuat. Setiap peserta memiliki bagian form dan record sendiri; satu persetujuan Booker pada checkout mencakup kebenaran dan tujuan penggunaan data seluruh peserta. Checkout juga menampilkan Privacy Notice NUN versi yang berlaku; `attestation_text_version` mengidentifikasi versi immutable gabungan teks attestation + Privacy Notice dan `data_attested_at` mencatat waktu acknowledgment oleh Booker. Ini adalah bukti versi pemberitahuan yang ditampilkan, bukan klaim bahwa consent merupakan satu-satunya dasar pemrosesan.
- Versi pernyataan checkout NUN V1 adalah `NUN_WNI_GROUP_DATA_V1`. Teks yang ditampilkan kepada Booker: “Saya menyatakan bahwa seluruh peserta yang saya daftarkan adalah Warga Negara Indonesia (WNI), bahwa data peserta yang saya masukkan telah diperoleh dan diisi secara benar untuk keperluan pemesanan dan pengurusan perizinan perjalanan, serta saya telah membaca Privacy Notice NUN ADVENTURE versi yang ditampilkan pada checkout.” Versi ini mengikat teks pernyataan tersebut dengan versi Privacy Notice yang ditampilkan; server menyimpan identifier versi dan timestamp. Pernyataan ini adalah deklarasi Booker, bukan bukti verifikasi kewarganegaraan.
- **Kebijakan identitas V1: WNI-only.** Checkout NUN V1 hanya menerima peserta WNI dan menggunakan input NIK 16 digit. Ini adalah policy/configuration pada level tenant dan alur checkout, bukan constraint permanen pada shared Core atau database yang mengunci semua tenant sebagai WNI. NIK/KTP tidak otomatis membuktikan kewarganegaraan. Booker wajib secara eksplisit menyatakan seluruh peserta WNI melalui `NUN_WNI_GROUP_DATA_V1`; NIK 16 digit tetap hanya format identitas dan tidak dianggap sebagai verifikasi kewarganegaraan.
- **Extensibility Core:** model identitas peserta harus tetap nationality-neutral dan tidak menjadikan NIK sebagai satu-satunya identitas yang secara struktural wajib untuk semua instalasi. Jalur identity-document abstraction (misalnya paspor + negara penerbit) adalah extensibility Core untuk instalasi masa depan, bukan scope NUN V1. NUN V1 tetap memakai policy WNI dan input NIK yang telah dikonfirmasi.
- **Usia peserta V1:** peserta harus sudah berusia minimal 17 tahun pada saat checkout. Usia dihitung server-side dari tanggal lahir dan waktu checkout; peserta di bawah 17 tahun dan parent/guardian attestation tidak didukung pada V1.
- **Gender:** controlled code `MALE`/`FEMALE`, label UI `Laki-laki`/`Perempuan`; referensi eRinjani TNGR yang ditinjau menggunakan `Male`/`Female`.
- **Persetujuan checkout:** satu pernyataan Booker untuk seluruh data peserta yang diserahkan; server mencatat waktu dan versi teks. Tidak ada klaim bahwa peserta mengonfirmasi sendiri.

#### 12.2.4.1 Kebijakan Privasi dan Hak Pelanggan

NUN menggunakan kebijakan privasi yang disampaikan Owner sebagai baseline publik V1 dengan rekonsiliasi identitas yang telah diputuskan: **foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan**. Kategori data yang diproses adalah identitas peserta sesuai field wajib §12.2.4, kontak Booker, kontak darurat dan catatan kesehatan/alergi opsional, serta metadata pembayaran Midtrans yang tervalidasi (metode, jumlah, tanggal, status, dan referensi transaksi). Provider secret dan raw webhook payload bukan customer payment history.

Tujuan penggunaan: memproses Booking/trip; mengirim notifikasi dan reminder melalui email/WhatsApp; serta membantu NUN melakukan verifikasi identitas peserta saat keberangkatan. Verifikasi dan koordinasi keberangkatan adalah tanggung jawab operasional NUN di luar Core; Core tidak menambahkan attendance/check-in workflow.

Penyimpanan menggunakan database internal instalasi NUN dengan enkripsi dan akses terbatas kepada Admin/staf yang memang berwenang. NIK disimpan sebagai string terenkripsi, ditampilkan tersamarkan secara default, aksesnya dibatasi menurut kebutuhan tugas dan scope Booking/peserta/Departure, seluruh akses sensitif diaudit, serta plaintext dilarang masuk log/analytics. Sebelum go-live, ZiroCraft harus memverifikasi enkripsi field sensitif, database/storage/backup at rest, TLS in transit, least-privilege access, masking, dan audit akses.

**Retensi data peserta transaksi valid:** PII peserta dipertahankan selama **12 bulan kalender** dengan tanggal mulai per peserta: peserta yang tetap terdaftar dihitung dari `Departure.ends_at` terjadwal pada Departure aktif; peserta CANCELLED/FORFEITED sebelum perjalanan selesai dihitung dari timestamp status terminal peserta; peserta yang reschedule dihitung dari `Departure.ends_at` Departure pengganti yang aktif. PII Booker mengikuti tanggal retensi paling akhir seluruh peserta dalam Booking yang sama. Setelah jatuh tempo, PII dibersihkan/dianonimkan otomatis hanya jika tidak ada kewajiban keuangan/audit, refund, rekonsiliasi, sengketa, atau dasar retensi hukum lain. Fakta transaksi, ledger, bukti pembayaran/refund, dan catatan audit/keuangan yang wajib dipertahankan tidak ikut dihapus dan tidak mengikuti TTL PII peserta.

Customer dapat meminta akses/melihat data pribadi dan meminta penghapusan setelah trip melalui email atau WhatsApp resmi NUN. NUN menerima dan memverifikasi permintaan melalui kanal tersebut; Admin yang berwenang memproses akses/export atau erasure/anonimisasi secara scoped dan tercatat. V1 tidak menambahkan akun pelanggan/portal baru. Permintaan tidak otomatis menghapus data sebelum verifikasi identitas, pemeriksaan kewajiban retensi/Legal Hold, dan audit selesai.

Kontak privasi menggunakan kanal resmi NUN pada §12.2.14. Kontak tersebut menjadi konfigurasi CMS/SiteConfiguration, bukan konstanta backend; nomor WhatsApp harus dinormalisasi ke E.164 dan diverifikasi sebelum dipublikasikan.

#### 12.2.4.2 Pengaturan alamat peserta per Trip

Alamat peserta merupakan data operasional yang selalu tersedia pada formulir Booking yang dikelola langsung oleh frontend dan backend; struktur serta validasinya bukan bagian dari CMS dan tidak dapat diedit melalui CMS. Pada setiap Trip, Admin dapat mengaktifkan atau menonaktifkan `Wajib isi alamat` ketika membuat atau mengedit Trip. Jika aktif, alamat wajib diisi oleh setiap peserta; jika nonaktif, alamat boleh dikosongkan. Default Trip baru adalah nonaktif. Pengaturan disimpan dalam revision Trip dan berlaku setelah revision tersebut dipublikasikan. NUN menjelaskan kebutuhan operasional seperti penjemputan melalui deskripsi Trip; sistem tidak memeriksa atau menegakkan peraturan destinasi.

#### 12.2.4.3 Referensi Booking/peserta dan konfirmasi WhatsApp

- Satu rombongan memiliki satu `booking_reference` utama. Setiap `BookingParticipant` memiliki satu `participant_reference` unik, stabil, dan opaque yang ditampilkan sebagai **Kode Peserta**. Implementasi yang sudah ada menghasilkan referensi acak berprefiks `PAX`; format tampilan final tetap mengikuti implementasi dan tidak boleh memakai urutan peserta yang mudah ditebak.
- Kode peserta melekat pada record peserta, bukan pada Departure. Kode tidak berubah saat peserta reschedule, dan bukan password, token akses, atau bukti otorisasi. Kode hanya membantu Admin menemukan peserta; sebelum mengubah data/jadwal, Admin wajib memverifikasi permintaan melalui nomor WhatsApp peserta yang tercatat atau proses verifikasi operasional yang setara.
- Setelah pembayaran awal Booking (DP 50% atau FULL 100%) diverifikasi dan Booking menjadi `CONFIRMED`, sistem mengirim pesan WhatsApp transaksional kepada setiap peserta melalui nomor WhatsApp yang diisi pada biodata peserta. Pesan individual berisi nama penerima, Kode Booking utama, Trip, Departure saat ini, dan hanya Kode Peserta penerima. Pesan tidak boleh mengungkap kode peserta lain.
- Booker menerima ringkasan Booking utama, Trip, Departure, jumlah peserta, dan status konfirmasi. Ringkasan Booker tidak memuat kode peserta lain. Setiap peserta menerima delivery personal terpisah meskipun nomor WhatsApp yang sama dipakai peserta lain; pesan hanya memuat kode milik peserta penerima. Ringkasan Booker tetap terpisah bila nomor Booker juga dipakai peserta.
- Pesan bersifat transaksional, bukan pemasaran. Template yang diizinkan V1: (a) konfirmasi setelah Booking CONFIRMED; (b) pengingat H-7 bagi peserta dengan sisa pembayaran; (c) pengingat H-3 bagi peserta yang masih memiliki sisa pembayaran; (d) pemberitahuan status FORFEITED setelah H-2 00.00 WIB dan rekonsiliasi pembayaran; serta (e) informasi keberangkatan yang disusun, ditinjau, dan disetujui Admin berdasarkan data Departure. Tidak ada promosi, blast, undangan grup otomatis, atau otomasi PRE_TRIP umum.
- Setiap pesan peserta ditargetkan ke nomor WhatsApp peserta masing-masing dan dicatat per peserta. Nomor identik tidak menggabungkan pesan peserta karena setiap pesan hanya boleh memuat data dan Kode Peserta penerimanya. Ringkasan Booker tidak memuat kode peserta dan dicatat sebagai pesan terpisah.
- Pengiriman menggunakan Outbox dan delivery idempotent per event/penerima/channel/template. Provider timeout/retry tidak boleh menggandakan pesan secara tidak terkendali atau mengubah fakta Booking/Payment. Kegagalan delivery dicatat dan terlihat bagi Admin untuk tindak lanjut manual.
- WhatsApp Automation adalah fitur opsional, OFF secara default, dan hanya dapat diaktifkan Owner setelah status koneksi Meta Cloud API siap dan template wajib disetujui Meta. Saat OFF, event WhatsApp yang timbul tidak ditahan untuk blast ketika ON kembali; konfirmasi/reminder yang terlewat ditindaklanjuti manual. Sumber transaksi tetap berhasil meskipun delivery gagal.
- Checkout dan Privacy Notice harus menjelaskan bahwa nomor WhatsApp peserta digunakan untuk konfirmasi dan komunikasi transaksional yang diperlukan. Nomor dinormalisasi E.164 dan koreksi nomor dilakukan melalui Admin dengan verifikasi serta audit. Jangan menambahkan checkbox opt-in terpisah atau preference/STOP workflow tanpa keputusan produk/legal tersendiri. Pesan pemasaran tetap tidak termasuk V1.
- H-7/H-3 hanya dikirim jika backend memastikan peserta ACTIVE, masih memiliki remainingAmount > 0, dan berada pada window kalender Asia/Jakarta yang benar. H-2 hanya mengirim pemberitahuan setelah status FORFEITED final; status tidak boleh ditentukan oleh keberhasilan/kegagalan pengiriman pesan.
- Tidak ada tautan akses Booking, portal peserta, login, OTP, atau endpoint publik untuk membaca/mengubah data peserta. Kode Booking/Kode Peserta tidak boleh dipakai sebagai kredensial akses. Jika peserta kehilangan pesan/kode, Admin dapat mencari Booking melalui data yang telah terdaftar dan melakukan verifikasi sebelum menyampaikan ulang kode yang sesuai.
- WhatsApp Automation hanya mengirim pesan transaksional yang tercantum pada daftar template V1 di atas: konfirmasi pembayaran per peserta, pengingat sisa pembayaran H-7/H-3, pemberitahuan FORFEITED setelah status final H-2, dan informasi keberangkatan yang disusun dan disetujui Admin. Koordinasi PRE_TRIP umum, undangan grup, perubahan jadwal/reschedule, konsultasi Private Trip, dan komunikasi kru tetap dilakukan Admin secara manual; tidak ada blast pemasaran atau workflow attendance.

#### 12.2.5 Pembayaran

- Seluruh proses pembayaran pelanggan berlangsung di website NUN dalam alur Booking/Checkout yang sama. Setelah Booking dibuat, pelanggan tetap berada di website untuk melihat instruksi pembayaran, memilih metode yang tersedia, dan memeriksa status pembayaran. NUN V1 menggunakan Midtrans; pelanggan tidak mengunggah bukti transfer/payment proof ke sistem. V1 tidak menggunakan tautan pembayaran terpisah atau mengharuskan pelanggan berpindah ke situs lain untuk menyelesaikan proses pembayaran.
- Halaman/instruksi pembayaran adalah halaman website NUN yang terhubung ke Booking, bukan URL pembayaran eksternal yang dikirim lewat WhatsApp/email. Integrasi provider harus mengikuti prinsip pengalaman tetap di website; jangan mengasumsikan halaman pembayaran terkelola/arah ulang eksternal.
- Rencana pembayaran V1 hanya `FULL` 100% atau `DEPOSIT_AND_BALANCE` dengan DP tepat **50%**, lalu satu kali pelunasan seluruh sisa collectibleBalance peserta ACTIVE. Tidak ada persentase DP lain, nominal bebas, atau cicilan tahap ketiga. Booker hanya memilih `paymentPlan`; backend menghitung DP 50% dari total Booking dan client tidak mengirim `depositPercentage`/ `depositAmount`. Jika peserta CANCELLED/FORFEITED, unpaid remainingAmount miliknya dikeluarkan dari collectibleBalance dan tidak dialihkan ke peserta ACTIVE lain; paid-share mengikuti kebijakan pembatalan/forfeiture masing-masing.
- **Kelayakan metode pembayaran berdasarkan waktu Booking:** bila Departure masih lebih dari H-7, Booking baru boleh memilih DP tepat 50% atau FULL 100%. Mulai H-7 sampai H-3 (inklusif), Booking baru wajib memilih FULL 100% dan opsi DP tidak tersedia. Mulai H-2 pukul 00.00 WIB, booking window normal ditutup; kapasitas yang kemudian dikembalikan oleh forfeiture tetap tercatat tersedia pada Departure tetapi tidak otomatis membuka kembali pendaftaran. Backend mengevaluasi tanggal kalender `Asia/Jakarta` dan waktu database; frontend hanya menyajikan opsi yang diizinkan server.
- Saat Booking dibuat, backend menyimpan BookingPriceSnapshot immutable yang memuat versi/sumber konfigurasi, seluruh komponen harga terpilih, unit, kuantitas, harga satuan, currency, subtotal setiap baris, dan grand total. Perubahan harga katalog setelah Booking dibuat tidak mengubah snapshot atau PaymentObligation yang sudah terbentuk. PaymentObligation.amount_due sama dengan grand total snapshot.
- PaymentAttempt adalah setiap upaya membuat transaksi Midtrans untuk satu tahap (FULL, DEPOSIT, atau BALANCE), dengan order_id unik, amount/currency yang dihitung backend, status provider, serta expiry provider bila tersedia. Retry hanya dibuat setelah attempt sebelumnya dipastikan terminal/expired/failed atau direkonsiliasi; attempt pending/unknown tidak boleh memunculkan attempt payable kedua untuk tahap yang sama.
- Webhook Midtrans wajib diverifikasi signature, merchant/environment, order reference, amount, currency, dan status. Event diproses idempoten dan tahan terhadap duplikasi/out-of-order. Jika webhook hilang/ambigu, backend memeriksa Get Status API. Hanya fakta provider yang terverifikasi membentuk PaymentTransaction; status reversal/chargeback/refund atau mismatch diarahkan ke rekonsiliasi/exception, bukan menghapus sejarah transaksi.
- Satu Booking memiliki satu PaymentObligation untuk total tagihan dan satu transaksi provider agregat per tahap pembayaran. Walaupun demikian, Core wajib menyimpan atribusi/alokasi nominal internal per peserta agar pembatalan, refund, pelunasan, dan forfeiture dapat dihitung per peserta. Alokasi bukan transaksi provider individual dan tidak menyatakan siapa yang secara pribadi mengirim uang. Rincian algoritme, pembulatan, rekonsiliasi, dan koreksi audit merupakan tanggung jawab engineering ZiroCraft.
- **Warning dan tenggat pelunasan:** mulai H-7, sistem menandai peserta DP yang masih memiliki sisa kewajiban untuk diperingatkan dan Admin mengomunikasikan batas pelunasan. Peserta boleh melunasi kapan saja sebelum tenggat. H-3 (tanggal kalender Jakarta) adalah hari terakhir pembayaran normal; penerimaan dana menurut timestamp provider terautentikasi (`settlement_time`, fallback `transaction_time`) harus paling lambat pukul 23.59; callback/Get Status dapat tiba kemudian selama timestamp penerimaan provider membuktikan dana diterima sebelum cutoff. Mulai H-2 pukul 00.00 WIB, pembayaran normal ditutup. Tenggat berlaku per peserta berdasarkan Departure assignment aktif.
- **Konfirmasi Booking:** pembayaran awal agregat pada tingkat Booking yang berhasil diverifikasi otomatis mengubah Booking menjadi `CONFIRMED`: DP 50% atau FULL 100%. Status Booking terpisah dari status PaymentObligation; Booking dapat `CONFIRMED` sementara PaymentObligation `PARTIALLY_PAID` sampai saldo dilunasi. Sistem menjalankan transisi Booking secara atomik. Peserta menjadi eligible untuk manifest melalui pembacaan Booking terkonfirmasi dan CapacityAllocation; tidak ada registrasi Operations atau attendance write. Sisa DP tetap jatuh tempo H-3.
- Midtrans dipilih sebagai provider pembayaran V1 untuk QRIS, Virtual Account, dan e-Wallet. Jika webhook terlambat atau Midtrans sedang mengalami gangguan, peserta menghubungi Admin melalui WhatsApp; screenshot/struk Midtrans boleh dikirim di WhatsApp sebagai petunjuk penelusuran, bukan bukti untuk mengubah status. Admin memeriksa transaksi melalui Get Status Midtrans. Status provider UNKNOWN/tidak tersedia tetap menunggu verifikasi dan tidak boleh ditandai lunas secara manual. Pembayaran yang telah berhasil sebelum cutoff H-3 tetap diakui berdasarkan timestamp provider terautentikasi walaupun webhook diterima kemudian.
- Tidak ada pembayaran langsung ke rekening Owner atau rekonsiliasi penerimaan dana di luar Midtrans untuk NUN V1. Admin tidak boleh membuat fakta pembayaran atau menandai lunas secara manual. Jika peserta melaporkan pembayaran melalui WhatsApp dan mengirim screenshot/struk Midtrans, materi itu hanya konteks untuk menemukan Booking/order reference dan menelusuri kasus; bukan sumber kebenaran atau dasar mengubah status. Admin memeriksa PaymentAttempt melalui Get Status Midtrans. Jika provider masih UNKNOWN/tidak tersedia, exception tetap terbuka dan pembayaran tidak diakui sampai provider dapat diverifikasi.
- NUN V1 tidak menyediakan customer unggah bukti pembayaran, PaymentSubmission, atau purpose `PAYMENT_PROOF`. Midtrans adalah satu-satunya sumber kebenaran pembayaran. Screenshot/struk yang dikirim peserta melalui WhatsApp hanya bahan penelusuran; tidak dapat membuat PaymentTransaction atau mengubah status menjadi lunas. Under/overpayment, duplikasi, status ambigu, atau mismatch tetap berada pada PaymentException sampai status provider diverifikasi. Callback/Get Status yang tiba setelah H-3 tetap dapat diakui sebagai pembayaran sebelum tenggat hanya jika timestamp transaksi provider terautentikasi (`settlement_time`, fallback `transaction_time`) membuktikan penerimaan paling lambat H-3 23.59 WIB; keterlambatan webhook saja tidak menyebabkan FORFEITED.
- **Visibilitas Booking operasional:** `PENDING_PAYMENT` adalah state internal checkout/pembayaran, bukan Booking operasional yang ditampilkan kepada Admin. Hanya Booking yang telah melewati konfirmasi pembayaran awal tervalidasi (DP 50% atau FULL 100%) yang masuk workspace Booking dan hitungan peserta Departure. Status pembayaran DP setelah konfirmasi ditampilkan sebagai `DP Terbayar · Sisa Belum Lunas`; FULL ditampilkan sebagai `Lunas`. Status PaymentObligation tetap terpisah dari status Booking. Booking yang pernah terkonfirmasi tetap dapat ditemukan pada riwayat walaupun kemudian dibatalkan atau selesai.
- **Retensi checkout gagal:** jika tidak ada transaksi pembayaran valid, Booking checkout gagal serta PII Booker/peserta dibersihkan otomatis setelah **3 hari** dari expiry/terminal provider terverifikasi yang terakhir. PaymentAttempt gagal/kedaluwarsa yang tidak terkait transaksi valid ikut dibersihkan bersama data checkout yang tidak lagi diperlukan. Sebelum cleanup, rekonsiliasi harus memastikan tidak ada pembayaran sukses tertunda, status UNKNOWN, atau exception yang belum selesai; kondisi ambigu menunda cleanup. Pertahankan hanya tombstone non-PII/referensi minimum yang diperlukan untuk idempotensi, rekonsiliasi, dan audit. PaymentAttempt atau data terkait transaksi valid, PaymentTransaction, bukti pembayaran/refund, dan catatan keuangan/audit tidak ikut cleanup.

#### 12.2.6 Pembatalan oleh NUN

- NUN dapat membatalkan Departure kapan saja karena alasan operasional, cuaca, keselamatan, atau alasan lain yang membuat keberangkatan tidak dapat diselenggarakan; tidak ada cutoff kalender. Pembatalan wajib mencatat alasan, aktor, waktu, AuditEvent, dan proses penyelesaian peserta yang memenuhi syarat.
- Eligibility dan remedy ditetapkan per peserta pada Departure yang dibatalkan. Peserta ACTIVE dan belum FORFEITED berhak memilih FULL_REFUND atau menerima/menolak jadwal pengganti yang ditentukan NUN. Peserta FORFEITED tidak eligible. Status CANCELLED tidak otomatis eligible; riwayat resolution diperiksa untuk mencegah hak ganda atau penyelesaian terlewat. Peserta yang sebelumnya reschedule mengikuti Departure aktifnya.
- FULL_REFUND mengembalikan 100% dana aktual yang diterima NUN dan dialokasikan ke peserta tersebut, tanpa memakai persentase refund pembatalan oleh peserta dan tanpa menghitung saldo belum dibayar. Refund dan penerimaan jadwal pengganti untuk cancellation yang sama bersifat mutually exclusive.
- Operator-assigned rescheduling dimulai oleh NUN: NUN menetapkan Departure pengganti dengan Trip/gunung, tipe, dan paket yang sama lalu menawarkan jadwal kepada peserta. Peserta hanya menerima atau menolak; penolakan memberi hak FULL_REFUND. Jalur ini terpisah dari reschedule normal, tidak memakai atau mengembalikan kuota normal maksimal satu kali per peserta. Riwayat kedua jalur dicatat terpisah.
- Pemindahan oleh NUN mempertahankan PaymentObligation, alokasi dan transaksi pembayaran, snapshot finansial, dan tenggat H-3 Departure pengganti. DP tetap wajib dilunasi dan ketentuan forfeiture tetap berlaku. Tidak ada mekanisme kredit/alokasi baru yang diasumsikan.
- Batas waktu jawaban peserta, batas waktu NUN menawarkan jadwal, dan perlakuan otomatis tanpa jawaban belum diputuskan. Sistem tidak boleh melakukan auto-accept atau auto-reject.
- Ini tidak menetapkan kebijakan pembatalan yang diminta peserta sendiri.

#### 12.2.7 Pembatalan yang diminta peserta

Keputusan refund peserta dikonfirmasi Owner pada 9 Desember 2026 dan mengikuti acuan Tigadewa Adventure.

- Dasar persentase refund adalah nominal yang benar-benar telah dibayarkan peserta yang membatalkan, bukan total harga Booking.
- H-14 atau lebih awal: refund 100% dari nominal yang telah dibayarkan.
- H-13 sampai H-7: refund 50% dari nominal yang telah dibayarkan.
- H-6 sampai hari keberangkatan (termasuk H-0): tidak ada refund; dana yang telah dibayarkan hangus.
- **Timezone kebijakan refund V1:** `Asia/Jakarta` (`UTC+7`) berlaku untuk seluruh Departure. `days_before_departure` dihitung sebagai selisih hari kalender Jakarta antara tanggal `Departure.starts_at` dan timestamp saat permintaan pembatalan diterima NUN (`requestReceivedAt`), setelah keduanya dikonversi ke `Asia/Jakarta`; bukan selisih durasi 24 jam. Timestamp Departure dan request tetap disimpan sebagai waktu absolut. Snapshot kalkulasi wajib menyimpan `policy_timezone=Asia/Jakarta` beserta tanggal/jumlah hari hasil evaluasi.
- Refund selalu dihitung berdasarkan jarak waktu antara tanggal pembatalan yang diterima NUN dan tanggal keberangkatan Departure yang dipilih, bukan berdasarkan tanggal peserta melakukan Booking. Dengan demikian peserta yang baru Booking pada H-3 tetap tunduk pada refund 0% jika membatalkan pada H-3.
- Jika satu peserta dari Booking rombongan membatalkan atas permintaan peserta, kebijakan refund dihitung hanya untuk pembayaran yang dapat diatribusikan kepada peserta tersebut. Slot peserta yang membatalkan atas permintaan peserta tidak dikembalikan otomatis; keputusan penjualan kembali tetap pada NUN. Aturan pengembalian kapasitas akibat FORFEITED pada H-3 berbeda dan diatur pada §12.2.9.

**Kebijakan reschedule peserta**

- Reschedule bukan pembatalan/refund dan tidak mengubah harga, kewajiban komersial awal, atau snapshot Booking. Tidak ada biaya reschedule dan tidak ada penagihan/pengembalian selisih harga katalog.
- Tersedia dua scope: (a) per peserta, untuk satu atau beberapa peserta terpilih dalam satu Booking; atau (b) per Booking/rombongan, untuk seluruh peserta dalam Booking yang masih memenuhi syarat. Backend mengevaluasi setiap peserta secara individual; peserta yang telah memakai jatah reschedule tidak ikut dipindahkan lagi melalui metode rombongan.
- Reschedule normal dimulai atas permintaan peserta, dengan peserta memilih Departure yang tersedia pada Trip/gunung, tipe, dan paket yang sama. Maksimal satu kali per peserta; trip lain memerlukan Booking baru. Hak dan riwayat normal melekat pada `BookingParticipant.participant_reference`, bukan Booking.
- Operator-assigned rescheduling adalah remedy terpisah setelah NUN membatalkan Departure: NUN memilih target dengan Trip/gunung, tipe, dan paket sama; peserta menerima atau menolak. Perpindahan ini tidak memakai maupun mengembalikan jatah reschedule normal. Catat kedua riwayat secara terpisah; tidak ada kuota yang dapat dipertukarkan.
- Semua permintaan disampaikan melalui WhatsApp resmi NUN dan diproses Admin melalui Admin Dashboard. Tidak ada self-service reschedule website, akun/login peserta, portal peserta, atau public mutation endpoint. Admin wajib memverifikasi pemohon melalui nomor WhatsApp peserta yang terdaftar atau prosedur operasional setara; Kode Peserta hanya identifier pencarian, bukan autentikasi.
- **Jalur normal:** permintaan diterima pada rentang H-14 sampai H-7 (inklusif) sebelum Departure aktif asal peserta, berdasarkan tanggal kalender `Asia/Jakarta`. Permintaan yang diterima lebih awal dari H-14 tidak termasuk jendela reschedule V1. Pelunasan sisa kewajiban tidak diwajibkan saat perpindahan. Sisa kewajiban mengikuti tenggat H-3 dari Departure pengganti.
- **Pengecualian Admin melalui WhatsApp:** permintaan yang diterima pada H-6 sampai H-0 (inklusif), berdasarkan tanggal kalender `Asia/Jakarta` dan sebelum Departure asal dimulai, hanya dapat diproses Admin dengan approval sesuai permission. Pengecualian bukan hak otomatis peserta. Peserta tidak boleh FORFEITED, belum pernah reschedule, target harus memenuhi seluruh syarat dan kapasitas, serta pembayaran relevan harus terverifikasi sebelum perpindahan. Sisa kewajiban wajib lunas sebelum execute hanya jika Departure target sudah H-3 atau lebih dekat. Jika target masih lebih dari H-3, saldo boleh tersisa dan deadline mengikuti H-3 Departure pengganti.
- **Pilihan Departure pengganti:** kedua jalur boleh memilih Departure mendatang mana pun tanpa batasan dekat/jauh, selama Departure tersebut untuk TravelProduct/Trip (gunung/tujuan), jenis/format perjalanan, dan PricePackage yang sama dengan pesanan awal; berstatus PUBLISHED, availability ON, masih dalam booking window, serta memiliki kapasitas cukup. Permintaan normal maupun khusus tetap tunduk pada pemeriksaan backend.
- Harga dan kewajiban komersial setiap peserta tetap mengikuti snapshot harga Booking awal saat pemesanan. Harga katalog Departure tujuan tidak mengganti snapshot tersebut; tidak ada biaya tambahan atau pengembalian selisih harga, baik target lebih mahal maupun lebih murah.
- Pembayaran yang telah diterima dan dialokasikan kepada peserta tetap diperhitungkan. Peserta FULL dan DP dapat reschedule selama belum FORFEITED. Peserta FORFEITED tidak dapat diaktifkan kembali melalui reschedule. Operator-assigned rescheduling mempertahankan PaymentObligation, transaction/allocation history, financial snapshot, dan tenggat H-3; tidak mengasumsikan mekanisme credit baru.
- Untuk semua perpindahan yang targetnya lebih dari H-3, deadline pelunasan mengikuti H-3 Departure pengganti. Jika target sudah H-3 atau lebih dekat, sisa kewajiban peserta harus lunas dan terverifikasi sebelum perpindahan.
- Perpindahan peserta, riwayat Departure asal/tujuan, penggunaan jatah reschedule, snapshot harga, alokasi pembayaran, deadline pelunasan, serta kapasitas asal/tujuan harus tercatat konsisten, atomik, dan idempoten. Jika reschedule rombongan diproses, backend hanya memindahkan peserta yang masih eligible; peserta yang tidak eligible tetap pada Departure asal.
- Model teknis wajib mempertahankan satu PaymentObligation agregat per Booking dan fakta transaksi provider agregat; jangan membuat child Booking atau transaksi provider individual secara ad hoc. Assignment aktif per peserta, membership capacity per cohort, dan BALANCE participant-scoped mengikuti kontrak D3–D5; keputusan desain tersebut telah ditetapkan.

#### 12.2.8 Kanal operasional refund

- V1 tidak menyediakan public refund request form. Pelanggan menghubungi kanal resmi NUN; Admin mencatat dan memproses permintaan di Dashboard.
- Persetujuan Refund, attempt pencairan, dan pencairan yang benar-benar berhasil merupakan fakta terpisah. Pencairan manual dicatat dengan referensi dan bukti transfer.
- Finance V1 merupakan pencatatan dan rekonsiliasi operasional, bukan ERP/buku besar umum/sistem akuntansi penuh.

#### 12.2.9 Kedaluwarsa Booking dan pelunasan H-3

- **Expiry transaksi Midtrans:** masa berlaku transaksi awal FULL/DEPOSIT adalah parameter integrasi provider yang harus mengikuti konfigurasi dan response Midtrans setelah merchant onboarding. TTL 15 menit berasal dari rancangan instruksi transfer manual lama dan tidak menjadi kebijakan bisnis V1 yang otomatis dibawa ke Midtrans. Backend hanya menetapkan expiry dari konfigurasi/response provider yang terverifikasi; jangan mengarang atau meng-hardcode 15 menit sebelum bukti sandbox/provider tersedia.
- Jika provider menyatakan transaksi expired, backend memeriksa status terkini melalui callback tervalidasi/Get Status, lalu merekonsiliasi Booking dan melepas CapacityAllocation tepat satu kali secara atomik/idempoten. Callback yang datang terlambat tidak otomatis berarti pembayaran terlambat; timestamp transaksi provider yang terautentikasi menjadi dasar keputusan. Deadline pelunasan H-3 adalah keputusan bisnis terpisah dan tetap berlaku.
- **Pembayaran terlambat:** pembayaran yang benar-benar terjadi setelah deadline tidak mengaktifkan kembali Booking secara otomatis. Sistem menandainya untuk rekonsiliasi; Admin memeriksa status transaksi dan ketersediaan kapasitas. Jika tidak dapat dipenuhi, dana ditangani melalui prosedur refund yang berlaku. Callback terlambat yang membuktikan transaksi provider berhasil sebelum deadline harus dibedakan dari pembayaran yang benar-benar dilakukan setelah deadline.
- **Warning, tenggat, dan FORFEITED:** mulai H-7, sistem memberi warning kepada peserta DP yang masih memiliki sisa kewajiban dan Admin mengomunikasikan batas pelunasan. Peserta masih boleh melunasi sampai H-3 pukul 23.59 WIB (Asia/Jakarta). Timestamp penerimaan provider yang terautentikasi menentukan apakah pembayaran terjadi sebelum cutoff, bukan waktu callback diterima. Jika pembayaran belum diterima provider sebelum batas tersebut, processor menjalankan forfeiture mulai H-2 pukul 00.00 WIB: hanya peserta terkait berubah menjadi `FORFEITED`, hak ikut Departure gugur, paid-share tidak menghasilkan refund sesuai kebijakan refund yang berlaku, dan unpaid remainingAmount tidak lagi ditagih. Peserta lain dalam Booking yang sama tetap ACTIVE bila kewajibannya terpenuhi. Status transaksi yang masih ambigu harus direkonsiliasi sebelum forfeiture; pembayaran yang benar-benar diterima provider setelah deadline menjadi `LATE_SUCCESS`/PaymentException dan tidak mengaktifkan peserta otomatis.
- **Kapasitas setelah FORFEITED:** slot dilepas otomatis per peserta, bukan menunggu seluruh Booking/kelompok menjadi terminal. Assignment dan capacity membership peserta sasaran dilepas melalui Scheduling dalam transaksi yang sama; counter Departure bertambah sesuai satu slot peserta yang dilepas. Peserta lain dalam Booking yang sama tetap memegang slotnya. Slot kembali ke kapasitas Departure semula dan ditampilkan sebagai tersedia, tetapi booking window tetap ditutup mulai H-2 pukul 00.00 WIB; pelepasan slot tidak membuka pendaftaran baru atau mengubah status/keputusan keberangkatan.
- Aturan ini berbeda dari expiry provider untuk Booking yang belum pernah dikonfirmasi: hold checkout/Booking yang belum terkonfirmasi hanya dilepas setelah expiry provider diverifikasi. H-3 forfeiture berlaku pada peserta Booking yang sudah CONFIRMED dan bukan expiry transaksi provider.
- Aturan H-3 berbeda dari expiry transaksi provider pada pembayaran awal FULL/DEPOSIT. H-3 forfeiture hanya dijalankan jika Departure masih `PUBLISHED` pada deadline; jika NUN membatalkan/menutup Departure, kebijakan pembatalan NUN pada §12.2.6 berlaku, sedangkan Departure ABORTED mengikuti batas operasional §12.2.13 dan tidak memicu forfeiture otomatis.

#### 12.2.10 Operasional PRE_TRIP dan roster kru

- operasional PRE_TRIP V1 hanya memakai konten editorial paket yang sudah ada untuk panduan peserta; koordinasi peserta/kru tetap offline. Tidak ada PRE_TRIP checklist, readiness, evidence center, approval, atau READY gate.
- Roster kru V1 menyediakan pencatatan sederhana per Departure di Admin: CrewProfile, label peran bebas, dan catatan operasional opsional. Konfirmasi/availability tetap offline; tidak ada role catalogue, multi-role/overlap/buffer engine, atau handoff otomatis.
- Tidak ada model, API, UI, atau workflow Departure History pada V1. Riwayat keberangkatan, kejadian perjalanan, dan dokumentasi kru/peserta dikelola NUN melalui pencatatan operasional offline; data tersebut tidak disalin ke sistem sebagai attendance atau history subsystem.

- Roster kru hanya menyimpan data administrasi Departure yang ditentukan schema aktif; tidak ada snapshot pascaperjalanan atau penyimpanan status kehadiran.
- Kedua arah ini sudah direkonsiliasi melalui keputusan penyederhanaan operasional V1. Jangan menanyakan kembali keputusan fitur yang telah dikeluarkan dari V1.

#### 12.2.11 Direktori Tim dan Pemandu

Keputusan penambahan direktori publik Tim/Pemandu disetujui Owner pada 10 Desember 2026 dan termasuk dalam nilai proyek Rp7.800.000 sebagai bagian CMS terstruktur.

- Website memiliki halaman daftar tim dengan filter kategori Guide, Asisten, Porter, Dokumenter, dan Admin; kartu profil; serta halaman detail profil.
- Profil dikelola Admin melalui CMS, termasuk foto, nama, jabatan, biografi, pengalaman, jumlah trip, statistik rating/review, spesialisasi, sertifikasi/kredensial, status publikasi, dan urutan tampilan.
- Statistik rating/review, pengalaman, dan trip count pada V1 merupakan nilai editorial yang diinput/diverifikasi Admin; tidak ada sistem review pelanggan atau agregasi otomatis.
- Detail profil menyediakan CTA WhatsApp dengan kosa kata milik NUN sendiri. Label CTA: **Konsultasi Private Trip**. Pesan menyebut nama profil anggota tim yang sedang dilihat saja (tanpa jabatan/peran), lalu meminta informasi tujuan/gunung, tanggal rencana, jumlah peserta, dan durasi perjalanan. Nomor tujuan adalah kontak WhatsApp resmi NUN dari SiteConfigurationRevision telah diterbitkan; antarmuka pengguna tidak boleh menyusun nomor atau pesan sendiri.
- CTA hanya membuka WhatsApp; tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, PaymentObligation, pembayaran, atau penugasan guide.
- Profil publik adalah aggregate CMS terpisah dari CrewProfile/DepartureCrewRosterEntry operasional dan tidak menciptakan User/Role Identity.
- Scope tidak mencakup sistem review pelanggan, kalender ketersediaan, HR, assignment guide, atau booking guide otomatis.
- ZiroCraft bertanggung jawab atas desain Core, schema, API, authorization, dan implementasi; NUN menyediakan serta memverifikasi data/foto/kredensial profil dan kontak resmi.

#### 12.2.12 Unpaid share saat peserta CANCELLED sebelum H-3

Keputusan Owner pada 10 Desember 2026: jika pembatalan peserta disetujui sebelum H-3, unpaid remainingAmount peserta tersebut langsung dikeluarkan dari collectibleBalance dan tidak dialihkan kepada peserta ACTIVE lain. Gross PaymentObligation.amount_due serta transaksi provider historis tetap menjadi snapshot/fakta agregat dan tidak ditulis ulang. Paid-share peserta CANCELLED mengikuti refund policy pada §12.2.7; slot peserta hangus dan tidak dialihkan otomatis. Engineering merevoke/supersede PaymentInstruction BALANCE yang stale secara atomik/idempoten. Aturan ini melengkapi H-3 unpaid-balance deadline pada §12.2.9.

#### 12.2.13 Departure ABORTED — batas operasional internal NUN

Jika perjalanan yang dikelola NUN dihentikan atau mengalami insiden, NUN menangani peserta, komunikasi, dan remedy komersial melalui SOP/internal mereka. Core V1 tidak memodelkan TripExecution/ABORTED execution, tidak membuat Departure History, dan tidak mengotomatisasi kompensasi, refund, reschedule, atau perubahan Booking/capacity akibat kejadian operasional. Setiap perubahan Booking atau keuangan tetap harus melalui workflow domain yang sah.

Penanganan operasional setelah keberangkatan, termasuk penghentian perjalanan, peserta, komunikasi, dan remedy komersial, dilakukan NUN melalui SOP/internal. Core V1 tidak memiliki workflow TripExecution, Departure History, kalkulasi kompensasi, refund otomatis, reschedule otomatis, atau perubahan Booking/capacity akibat penghentian perjalanan.

#### 12.2.14 Kontak resmi NUN untuk konfigurasi instalasi

Owner telah memberikan akun Instagram nunadventure, TikTok nunadventureindonesia, WhatsApp 085782002725, dan email nalurinegriadventureindonesia@gmail.com. Nilai ini merupakan data konten/konfigurasi instalasi NUN, bukan konstanta backend, credential autentikasi, atau keputusan schema. Simpan pada field SiteConfiguration yang sesuai dan tampilkan hanya dari revisi yang telah diterbitkan. Nomor WhatsApp perlu dinormalisasi ke E.164 (perkiraan format Indonesia +6285782002725) dan diverifikasi oleh Owner sebelum link wa.me produksi diaktifkan. Akun sosial ditautkan sebagai URL profil publik yang tervalidasi; email dipakai sebagai kontak publik hanya sesuai persetujuan Owner.

### 12.3 Informasi onboarding dan konfigurasi

Tidak ada keputusan bisnis V1 yang saat ini menahan desain Core. Butir berikut merupakan materi onboarding, konfigurasi, atau gerbang operasional; bukan alasan untuk membuka ulang keputusan yang telah disetujui.

#### 12.3.1 Onboarding merchant dan deployment

- Merchant identity dan settlement account Midtrans adalah milik Owner. Pendaftaran/verifikasi merchant menggunakan identitas dan dokumen usaha Owner; rekening settlement menggunakan rekening atas nama Owner.
- Integrasi Midtrans otomatis termasuk dalam harga pembangunan yang disepakati. Metode yang dapat digunakan mengikuti hasil aktivasi merchant dan ketersediaan pada akun NUN; biaya transaksi/provider ditanggung NUN. Metode tidak boleh ditampilkan sebagai aktif sebelum onboarding, konfigurasi, webhook, dan pengujian selesai.
- Domain dan hosting berada di luar harga pembangunan Rp7.800.000 dan dibayar terpisah oleh NUN. Domain resmi final dikonfirmasi pada onboarding deployment.
- Identitas brand final, logo, foto, dan aset brand dikumpulkan sebagai materi onboarding. Tiga Dewa Adventure menjadi referensi utama kesederhanaan dan kemudahan penggunaan; ISE Travel menjadi referensi pelengkap kualitas visual, storytelling, dan komposisi editorial. Keduanya bukan sumber konten atau identitas NUN dan tidak boleh disalin.
- Materi konten dan aset brand diserahkan NUN saat onboarding; pembagian tanggung jawab pengelolaan konten setelah handoff mengikuti §12.2.2.
- Alamat publik NUN belum dikonfirmasi dan tidak boleh ditampilkan sebagai alamat resmi sebelum Owner menyetujuinya.

#### 12.3.2 Informasi operasional yang tidak memblokir desain

- SLA pengembalian dana tidak dijanjikan sebagai komitmen publik sampai NUN menentukan target. Finance V1 tetap mencatat persetujuan dan payout aktual tanpa mengotomatisasi janji SLA.
- Admin/Owner NUN menetapkan nominal biaya tambahan Meeting Point untuk setiap kombinasi paket dan Meeting Point. Nilai nol berarti tidak ada biaya tambahan; biaya Meeting Point tidak menggantikan harga paket. Satuan biaya Meeting Point mengikuti harga per peserta pada kontrak harga V1.
- Persetujuan dasar hukum formal, kategori retensi finansial, dan pengecualian lain mengikuti kebijakan privasi §12.2.4.1 dan harus diperoleh sebelum policy terkait diaktifkan.
- Persyaratan dokumen khusus gunung/izin mengikuti §12.2.4.2 dan hanya ditambahkan bila ketentuan resmi tujuan telah diverifikasi.

### 12.4 Batas tanggung jawab bisnis dan engineering

Register ini hanya menjadi sumber keputusan klien, kebijakan bisnis, dan informasi onboarding NUN. Detail implementasi teknis tidak didefinisikan ulang di sini: arsitektur dan batas modul dimiliki [Arsitektur Sistem](../architecture/SystemArchitecture.md); route/DTO [Kontrak API](../api/APIContracts.md); schema/migration [Database Schema](../database/DatabaseSchema.md); model dan transaksi [Model Domain](../domain/DomainModel.md); antarmuka pengguna [Spesifikasi Antarmuka pengguna](../antarmuka pengguna/Antarmuka penggunaSpecification.md); permission/privacy [Spesifikasi Keamanan](../security/SecuritySpecification.md); runtime/operasi [Operasional Runtime](../runtime/RuntimeOperations.md); skenario pengujian, acceptance, dan release gate [Pengujian dan Rilis](../testing/TestingAndRelease.md). Engineering harus menerapkan keputusan yang telah disetujui tanpa mengubahnya secara sepihak. Status pekerjaan dan evidence aktual hanya dicatat pada `ImplementationProgress.md`.

## 13. Pengendalian perubahan keputusan

Keputusan bisnis yang tercantum dalam dokumen ini merupakan baseline yang telah disetujui. Keputusan tidak boleh diubah sepihak atau ditanyakan ulang tanpa alasan baru yang nyata. Perubahan hanya dilakukan setelah persetujuan Owner, kemudian diperbarui pada bagian yang menjadi pemilik aturan ini. Status implementasi dan bukti pengerjaan tidak dicatat di sini; seluruhnya hanya dicatat pada `ImplementationProgress.md`.

## Konsistensi Sumber Data dan Revision TravelProduct

1. Setiap mutasi data sumber yang mengubah tampilan editorial atau penawaran publik TravelProduct harus membuat TravelProductRevision DRAFT baru dalam transaksi yang sama. Tidak boleh ada commit perubahan sumber tanpa revision yang merepresentasikan hasil gabungannya.
2. Mutasi product-scoped (itinerary, paket/tier, inclusion/exclusion, fee/eligibility, ProductAddOn, dan asosiasi media) membuat revision baru untuk TravelProduct pemiliknya. Perubahan master MeetingPoint/AddOn bersama harus membuat revision baru untuk setiap TravelProduct yang menggunakan master tersebut.
3. Semua produk terdampak diproses atomik. Jika satu revision gagal dibangun, validasi gagal, konflik concurrency terjadi, atau audit gagal, seluruh perubahan sumber dan revision dalam transaksi tersebut harus rollback.
4. Revision draft sebelumnya tidak diedit. Jika masih aktif, revision tersebut menjadi DISCARDED sesuai lifecycle, kemudian revision baru menjadi current draft. Published revision dan Booking snapshot historis tidak berubah.
5. Review hanya sah untuk revision draft yang sama. Mutasi berikutnya menghasilkan revision ID baru sehingga Review lama tidak dapat digunakan untuk Publish revision baru.
6. Ketersediaan Departure, kapasitas, booking window, status scan media, dan delivery-revocation latch adalah state operasional/keamanan yang diperiksa terpisah; bukan perubahan konten produk yang otomatis membuat revision baru.

## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## 12.2.14 Lifecycle Trip, revisi, dan ketersediaan operasional

1. Trip baru dibuat sebagai Draft. Save hanya menyimpan Draft; Publish merupakan tindakan eksplisit Owner/Admin yang memiliki permission.
2. Owner/Admin dapat mengedit, Preview/Review, dan memilih tetap menyimpan Draft atau Publish. Publish hanya untuk revision tersimpan yang sudah direview; perubahan setelah review membatalkan review revision sebelumnya.
3. Perubahan menghasilkan TravelProductRevision baru. Revision sebelumnya immutable. Field/relasi yang tidak diubah dipertahankan; perubahan satu bagian tidak boleh menghapus konten bagian lain.
4. Status publikasi (Draft/Published) berbeda dari ketersediaan operasional (ON/OFF). Trip OFF tidak ditampilkan pada katalog, filter, pencarian, rekomendasi, sitemap, halaman detail publik, maupun akses URL langsung. Semua jalur backend Booking/checkout menolak Booking baru untuk Trip OFF.
5. Trip OFF tetap tersimpan di CMS beserta published revision, draft, media, dan riwayat. Workspace Trip Availability menyediakan pencarian/filter status, alasan, aktor/waktu perubahan terakhir, dan tautan langsung ke editor.
6. Saat OFF, Owner/Admin berizin boleh mengedit dan Preview/Review draft serta Publish revision baru tanpa mengubah status OFF. Setelah ON secara eksplisit, public read menggunakan published revision terbaru. Draft yang belum dipublish tidak pernah menjadi publik akibat ON.
7. OFF memerlukan alasan dan menghasilkan AuditEvent. ON/OFF tidak membatalkan atau mengubah Booking, pembayaran, atau keputusan keberangkatan yang sudah ada.
8. UI publik tidak menampilkan label ON/OFF atau istilah/status internal CMS. Notifikasi CMS bersifat kontekstual dan ringan; tidak ada auto-ON atau keputusan pembatalan otomatis.

## Trip operational availability ON/OFF

Status operasional Trip terpisah dari status publikasi revision. ON berarti Trip boleh ditampilkan kepada publik apabila revision berstatus PUBLISHED; tidak ada label ON/OFF yang ditampilkan pada website publik. OFF menyembunyikan Trip dari katalog, filter, pencarian, rekomendasi, halaman detail publik/URL lama, dan seluruh entry point Departure/checkout untuk Booking baru. OFF tidak mengubah status publikasi, published revision, draft revision, konten, media, Departure, maupun Booking yang sudah ada.

Owner/Admin dengan permission per akun dapat mengubah availability melalui workspace CMS. Alasan wajib diisi (8–240 karakter), tindakan memerlukan permission catalog.product.availability.manage dan fresh step-up, serta dicatat di Audit Log. Mengaktifkan kembali hanya mengubah availability menjadi ON; tidak memublikasikan draft atau mengubah revision. Draft yang belum dipublish tetap tidak terlihat meskipun availability ON. OFF tidak membatalkan Booking atau pembayaran yang sudah ada dan tidak membuat keputusan keberangkatan otomatis.

## 12.2.14 Kebijakan mata uang dan nominal Rupiah

- NUN ADVENTURE V1 hanya menggunakan Rupiah Indonesia (IDR). Tidak ada pilihan mata uang untuk Owner/Admin, tidak ada FX, dan tidak ada laporan multi-currency.
- Semua nominal harga, biaya, Booking, pembayaran, alokasi peserta, refund, payout, pengeluaran, penyesuaian, dan rekonsiliasi adalah bilangan Rupiah bulat tanpa desimal.
- Jika perhitungan menghasilkan pecahan Rupiah, gunakan pembulatan half-up ke Rupiah terdekat: nilai pecahan tepat 0,5 dibulatkan naik. DP 50% dibulatkan dengan aturan ini; sisa saldo selalu total dikurangi nominal DP yang sudah dibulatkan sehingga jumlahnya tetap sama dengan total.
- Refund eligible amount dibulatkan half-up ke Rupiah bulat setelah persentase policy diterapkan pada paid-share peserta. Admin tidak dapat mengubah hasil nominal policy.
- Input yang mengandung pecahan Rupiah ditolak. Data historis pecahan tidak boleh dikonversi diam-diam; migration harus gagal tertutup dan meminta rekonsiliasi eksplisit.
