# Visi Produk dan Kebutuhan

> Status: Dokumen fondasi produk  
> Produk: ZiroCraft Adventure Travel Platform  
> Jenis produk: Platform operasional bisnis operator wisata petualangan  
> Pemilik Core: ZiroCraft  
> Implementasi referensi pertama: NUN ADVENTURE

## 1. Ringkasan

ZiroCraft Adventure Travel Platform adalah platform untuk mendukung operasional menyeluruh bisnis operator wisata petualangan. Platform tidak berhenti pada website profil perusahaan. Website publik merupakan salah satu kanal dari sistem yang juga mengelola katalog perjalanan, jadwal dan kapasitas, pemesanan, peserta, pembayaran, pelaksanaan perjalanan, kru, keuangan, konten, dan pelaporan.

ZiroCraft membangun serta memelihara Core yang netral terhadap merek. Setiap klien memperoleh instalasi aplikasi dan basis data yang berdiri sendiri. NUN ADVENTURE menjadi implementasi klien pertama sekaligus referensi penerapan Core.

## 2. Tujuan produk

1. Menyatukan data dan alur kerja utama operator wisata dalam satu sistem.
2. Menyediakan pengalaman pemesanan publik yang jelas, mudah dipahami, dan dapat diakses melalui perangkat bergerak.
3. Mengurangi pencatatan manual dan duplikasi data antara pemesanan, pembayaran, operasional, dan keuangan.
4. Menjaga konsistensi kapasitas keberangkatan dan pencatatan peserta.
5. Menyediakan pengelolaan konten tanpa mengharuskan perubahan kode untuk setiap pembaruan konten rutin.
6. Menyediakan kontrol akses berbasis peran, jejak audit, dan perlindungan data.
7. Memungkinkan Core yang sama dipasang untuk klien berbeda tanpa membuat cabang kode khusus merek.

## 3. Kepemilikan dan model instalasi

- ZiroCraft memiliki dan memelihara kode Core yang dapat digunakan ulang.
- Identitas merek, logo, warna, media, konten, domain, dan konfigurasi bisnis klien merupakan konfigurasi atau data instalasi klien.
- Setiap klien mempunyai deployment backend, basis data, kredensial basis data, rahasia aplikasi, riwayat migrasi, cadangan, dan proses pemulihan tersendiri.
- Skema dan migrasi dapat berasal dari templat yang sama. Data bisnis, akun, kata sandi, sesi, dan rahasia antarklien tidak boleh dibagikan.
- Tidak ada control plane SaaS multi-tenant, membership lintas klien, platform admin, support grant, atau entitlement plan di setiap instalasi klien pada ruang lingkup awal.
- Pemisahan instalasi tidak menghilangkan kebutuhan autentikasi, RBAC, MFA untuk tindakan sensitif, audit, dan prinsip hak akses minimum.

### 3.1 Bootstrap Owner

Setiap instalasi baru dimulai dengan tepat satu akun awal berperan Owner. Ini adalah pola bootstrap, bukan satu identitas Owner bersama.

- Identitas Owner ditentukan untuk instalasi klien terkait.
- Kata sandi awal tidak boleh berupa kata sandi bawaan bersama atau kredensial yang tersimpan dalam templat basis data.
- Provisioning menggunakan kata sandi acak unik atau tautan/token aktivasi sekali pakai dengan masa berlaku.
- Owner wajib menyelesaikan aktivasi atau mengganti kata sandi sebelum menggunakan akun secara normal.
- Owner mengelola pembuatan akun Admin, Finance, Content Editor, Operations, dan pengguna lain sesuai kebutuhan.
- Akun, kredensial, sesi, dan data bisnis setiap instalasi harus terisolasi.

## 3.2 Tanggung jawab konten dan pengalaman pengguna

- ZiroCraft merancang UI/UX website publik dan Admin dengan Tiga Dewa Adventure sebagai referensi pengalaman/navigasi; NUN tidak diminta menentukan sitemap, layout, komponen, atau desain sistem.
- ZiroCraft menyediakan template CMS, field, validasi, preview, revision, publication, dan API. NUN mengisi serta mengelola konten bisnis melalui CMS setelah handoff.
- NUN menyediakan identitas merek final (nama/logo/brand asset) dan informasi kontak resmi. Konten seperti profil perusahaan, visi/misi, deskripsi paket, destinasi, itinerary, inclusions/exclusions, foto/video, dan portofolio merupakan tanggung jawab NUN untuk diisi melalui CMS/Catalog, bukan pertanyaan desain sistem.
- CMS V1 adalah structured content management dengan template tetap, bukan page builder. Artikel/blog publik tidak termasuk V1.

### 3.3 Identitas merek dan arah pengalaman publik

- Identitas produk publik adalah **NUN ADVENTURE**. ZiroCraft hanya ditampilkan secara halus sebagai watermark/identitas teknologi dan tidak mengambil alih brand NUN.
- Arah visual yang disetujui adalah **Premium Adventure Editorial**: charcoal/black-white, forest green, gold, dan warm neutral; serif untuk heading dan sans-serif untuk UI.
- Hindari terracotta/clay, gradient dekoratif, serta layout yang didominasi rounded card generik.
- Website publik harus terasa editorial, terpercaya, dan berorientasi perjalanan: navigasi yang jelas, katalog dan detail perjalanan yang mudah dipahami, profil tim/pemandu, FAQ, galeri, kebijakan, dan kontak.
- NUN memiliki dan mengelola konten bisnis: visi/misi, profil perusahaan, destinasi, paket, itinerary, inclusion/exclusion, foto/video, profil tim, FAQ, dan kebijakan. Seluruhnya harus bersumber dari CMS/Catalog, bukan hardcoded sebagai sumber kebenaran.
- Tidak ada tombol Login pada navigasi website publik. Akses Admin menggunakan entry point/subdomain internal yang terpisah; website publik bukan portal pelanggan.
- Tigadewa Adventure hanya referensi pola UX/navigation/content discovery. Dilarang menyalin nama, copywriting, logo, warna/brand assets, harga, destinasi, paket, foto, kebijakan, atau konten milik referensi.
- Artikel/blog publik, rental, merchandise, dan lini bisnis lain yang tidak disetujui tetap di luar V1 meskipun tersedia pada situs referensi.

## 4. Pengguna dan aktor

| Aktor | Tanggung jawab utama |
|---|---|
| Pengunjung publik | Menjelajahi konten dan produk perjalanan serta mengirim pemesanan sebagai tamu |
| Owner | Pemilik kendali instalasi dan pengelola pengguna serta konfigurasi utama |
| Admin | Mengelola kegiatan operasional sesuai izin |
| Content Editor | Mengelola halaman statis, SiteConfiguration, FAQ, navigasi, galeri/portofolio, media, dan field konten publik sesuai template CMS |
| Finance | Memeriksa transaksi, pencatatan keuangan, dan laporan sesuai izin |
| Operations | Menangani jadwal, manifest peserta terdaftar, roster kru sederhana, checklist ON_TRIP/POST_TRIP, dan catatan perjalanan; koordinasi peserta PRE_TRIP dan konfirmasi kehadiran tetap offline |
| Kru lapangan | Menjalankan tugas perjalanan sesuai penugasan; bukan otomatis pengguna aplikasi |
| Petugas rekonsiliasi pembayaran | Memeriksa transaksi aktual melalui dashboard/API provider, menangani exception, dan mencatat rekonsiliasi Admin atas dana nyata; bukan memverifikasi bukti pembayaran pelanggan |

Peran aplikasi, izin tindakan, jabatan organisasi, dan peran operasional perjalanan adalah konsep berbeda. Contoh: Guide atau Porter adalah penugasan operasional, bukan otomatis peran keamanan aplikasi.

## 5. Area kemampuan produk

1. **Website publik dan konten:** halaman statis Home, About, Services, Contact, Header/Footer, navigasi, galeri/portofolio, FAQ, SEO, dan media. Article/blog publik bukan bagian CMS V1.
2. **Destinasi:** taksonomi dan katalog destinasi.
3. **Produk perjalanan:** deskripsi, tipe partisipasi, kategori pengalaman, fasilitas, persyaratan, dan informasi keselamatan.
4. **Harga:** paket, komponen harga, biaya tambahan, titik kumpul, serta snapshot harga pada transaksi.
5. **Jadwal dan kapasitas:** keberangkatan, kuota, ketersediaan, dan status jadwal.
6. **Pemesanan:** data pemesan, peserta, referensi pemesanan, status, pembatalan, dan kedaluwarsa.
7. **Pembayaran:** tagihan dan instruksi Midtrans, pembaruan status otomatis melalui callback/Get Status, penanganan exception, rekonsiliasi Admin atas transaksi nyata, pengembalian dana, dan pencatatan transaksi. NUN V1 tidak menyediakan unggah bukti pembayaran pelanggan atau verifikasi rutin atas bukti transfer manual.
8. **Operasional perjalanan:** daftar peserta dan manifest dari Booking CONFIRMED dengan CapacityAllocation yang memenuhi syarat, checklist ON_TRIP/POST_TRIP, roster kru sederhana per Departure, dan catatan pelaksanaan. Panduan peserta adalah konten paket CMS; koordinasi PRE_TRIP dilakukan offline.
9. **Tim dan kru:** CrewProfile dan pencatatan roster per Departure dengan role label bebas; konfirmasi/availability offline. Tidak ada role catalogue, multi-role/overlap automation, atau planned-to-actual handoff V1.
10. **Keuangan:** pencatatan fakta keuangan, biaya, rekonsiliasi, dan laporan.
11. **Administrasi dan keamanan:** identitas, RBAC, MFA, audit, notifikasi, dan pengaturan instalasi.

## 6. Prinsip domain yang wajib dijaga

- Open Trip dan Private Trip adalah model partisipasi/penjualan.
- Camping dan One Day Trip merupakan klasifikasi format/pengalaman yang berbeda dari model partisipasi Open Trip/Private Trip. One Day Trip adalah satu-satunya nama resmi untuk format perjalanan satu hari; tidak ada nama alternatif untuk kategori ini.
- Status pemesanan dan status pembayaran tidak boleh digabung.
- Domain harga memiliki aturan harga dan menyimpan snapshot harga saat transaksi dibuat.
- Domain jadwal memiliki kapasitas keberangkatan. Alokasi kapasitas oleh pemesanan harus atomik agar tidak terjadi kelebihan kuota.
- Finance mengonsumsi fakta transaksi dan pencatatan keuangan; Finance tidak boleh mengubah status pemesanan atau pembayaran secara langsung di luar alur yang berwenang.
- Izin menjelaskan tindakan yang boleh dilakukan aktor. Hak fitur/entitlement menjelaskan kemampuan produk yang diaktifkan. Kebijakan status bisnis menentukan transisi data yang sah.
- API wajib memeriksa otorisasi di sisi backend. Menyembunyikan menu di frontend bukan kontrol keamanan.
- Konten yang belum dipublikasikan tidak boleh muncul pada API publik.
- Semua perubahan penting harus dapat ditelusuri melalui audit.

## 7. Batasan arsitektur dan integrasi

- Repository ini berisi backend dan artefak pendukung backend.
- Website publik dan portal administrasi/keuangan merupakan aplikasi frontend terpisah yang mengonsumsi API backend.
- Portal internal menggunakan satu aplikasi admin; area Finance berada di dalam portal tersebut, misalnya `/finance`, dengan akses berdasarkan izin.
- Website publik tidak diwajibkan menampilkan tombol login admin. Staf mengakses alamat portal internal secara langsung.
- Pemesanan V1 mendukung tamu tanpa mewajibkan akun pelanggan.
- Backend menjadi sumber kebenaran untuk validasi, otorisasi, status, kapasitas, dan pencatatan transaksi.

## 8. Kebutuhan nonfungsional

- Keamanan: validasi input, autentikasi aman, otorisasi per tindakan, pembatasan percobaan, pengelolaan rahasia, proteksi unggahan, dan audit.
- Integritas: transaksi basis data untuk operasi kritis, idempotensi pada operasi yang dapat diulang, dan pencegahan alokasi kapasitas ganda.
- Keandalan: backup dan restore teruji per instalasi serta migrasi yang dapat dilacak.
- Kinerja: paginasi, filter, indeks sesuai pola akses, dan batas ukuran unggahan.
- Kemudahan integrasi: kontrak API berversi, format kesalahan konsisten, dokumentasi request/response, dan contoh alur.
- Aksesibilitas dan SEO: API publik menyediakan metadata dan konten yang dibutuhkan frontend untuk membangun halaman yang dapat dibagikan dan diindeks.
- Observabilitas: log terstruktur, correlation/request ID, metrik operasional, dan pencatatan kejadian penting tanpa membocorkan rahasia.

## 9. Bukan sasaran V1 dan batas lini bisnis NUN ADVENTURE

Berdasarkan konfirmasi kebutuhan NUN ADVENTURE pada 4 Desember 2026, tiga lini bisnis berikut **secara eksplisit di luar V1** dan tidak akan dibangun sebagai modul, tabel, API, UI, atau alur transaksi:

1. **Merchandise:** katalog barang, stok/inventaris, keranjang, dan penjualan barang.
2. **Penyewaan alat mandiri:** inventaris alat, ketersediaan unit, tarif sewa, reservasi, serah-terima, pengembalian, dan transaksi rental.
3. **Transportasi mandiri:** pengelolaan armada/kendaraan, jadwal armada, pengemudi, rental kendaraan, dan transaksi transportasi mandiri seperti lini usaha operator referensi.

Transportasi boleh menjadi fasilitas atau komponen biaya/layanan dalam paket atau quotation untuk semua format perjalanan jika sesuai itinerary. Penginapan dapat dicatat sebagai komponen quotation Private Trip Camping bila diperlukan. Hal tersebut bukan modul transportasi mandiri, bukan pengelolaan armada, dan bukan produk rental/penginapan mandiri. Add-on V1 hanya untuk layanan pelengkap perjalanan yang melekat pada Booking; bukan kanal untuk menyamarkan penjualan merchandise atau rental alat.

Batas lain yang tetap di luar V1: marketplace multi-operator, aplikasi seluler native, control plane SaaS lintas klien, sistem payroll penuh, akuntansi umum setara ERP, dan integrasi otomatis ke semua kanal pesan. Penambahan salah satu lini yang dikecualikan memerlukan keputusan scope baru dari klien dan evaluasi dampak domain, skema, API, UI, keamanan, serta operasional.

## 10. Kriteria penerimaan dokumen fondasi produk

- Tujuan, aktor, batasan instalasi, dan prinsip domain telah terdokumentasi.
- Fitur V1 dan fitur yang ditunda dapat dibedakan.
- Alur bisnis utama dan transisi status memiliki definisi awal.
- Kebutuhan integrasi frontend-backend dan API telah ditetapkan.
- Referensi eksternal dipisahkan antara fakta yang diamati dan hal yang belum diverifikasi.
- Sitemap dan pola URL publik tersedia sebagai kontrak kebutuhan frontend.
- Keputusan yang belum final dicatat sebagai pertanyaan terbuka, bukan diasumsikan sebagai fakta.

## 11. Dokumen terkait

- `./v1-feature-scope.md`
- `../business/business-workflows.md`
- `../api/api-and-integration-requirements.md`
- `../reference-research/tiga-dewa-adventure-analysis.md`
- `../website/public-website-information-architecture.md`

## Cakupan fitur V1 dan kriteria rilis

<!-- consolidated-source: docs/product/v1-feature-scope.md -->

> Dipindahkan dari `docs/product/v1-feature-scope.md`. Detail yang sudah identik dengan bagian target dilewati; sumber dipertahankan sementara untuk crosswalk dan pemeriksaan AC-MAP.

## Cakupan V1 dan Matriks Fitur

> Status: Cakupan V1 dikonfirmasi dan diperbarui per 14 Desember 2026, termasuk nama resmi One Day Trip serta direktori profil Tim/Pemandu sebagai capability CMS terstruktur. Detail teknis final mengikuti arsitektur, domain, API, dan spesifikasi implementasi; dokumen ini tidak menyatakan runtime sudah tersedia.

### 1. Tujuan dan batas

V1 berfokus pada kebutuhan inti operator wisata petualangan: publikasi informasi, katalog perjalanan, jadwal dan kapasitas, pemesanan, pembayaran, operasional perjalanan, kru, dan pencatatan keuangan dasar. Fitur tambahan tidak otomatis masuk hanya karena tersedia pada produk referensi.

Label **V1** berarti wajib tersedia untuk rilis awal; **V1 terbatas** berarti alur dasar tersedia dengan batasan; **Di luar V1** berarti tidak dibangun, tidak dimodelkan sebagai modul, dan tidak menjadi kriteria rilis. Penambahan kembali harus melalui keputusan scope baru.

### 2. Matriks fitur

| Domain | Kemampuan | Prioritas | Kriteria ringkas |
|---|---|---|---|
| Website publik | Beranda, tentang, kontak, navigasi | V1 | Konten terkelola dan terbit |
| CMS | Halaman terstruktur, FAQ, galeri, navigasi, header/footer, media, profil tim/pemandu | V1 | Draf/terbit, fixed template, snapshot publikasi; profil terstruktur dengan halaman daftar/detail dan CTA WhatsApp |
| Destinasi | Taksonomi dan detail destinasi | V1 | Terhubung ke produk perjalanan |
| Produk perjalanan | Katalog, detail, Open Trip, Private Trip | V1 | Tipe partisipasi terpisah dari kategori pengalaman |
| Format/pengalaman perjalanan | Camping, One Day Trip, kategori lain | V1 | Nama resmi format perjalanan satu hari adalah One Day Trip; istilah atau label alternatif lain tidak digunakan sebagai nama produk |
| Harga | Paket, titik kumpul, biaya tambahan | V1 | Snapshot harga pada transaksi |
| Jadwal | Keberangkatan, status, kapasitas | V1 | Alokasi kuota aman dan atomik |
| Pemesanan | Pemesan tamu, peserta, referensi, status | V1 | Tidak mewajibkan akun pelanggan |
| Pembayaran | Tagihan, Midtrans, callback/Get Status, exception/reconciliation | V1 | FULL/DP 50%; tidak ada customer payment-proof upload atau PaymentSubmission pada NUN V1 |
| Notifikasi | Portal dan email | V1 terbatas | Integrasi/notifikasi otomatis WhatsApp ditunda; koordinasi NUN melalui WhatsApp dilakukan manual/offline |
| Portal admin | Login, dashboard, menu berbasis izin | V1 | Otorisasi backend |
| Finance | Pemasukan, biaya dasar, rekap | V1 terbatas | Bukan akuntansi penuh |
| Operasional | Daftar peserta/manifest dari Booking terkonfirmasi, TripExecution, checklist ON_TRIP/POST_TRIP, catatan pelaksanaan | V1 (bounded) | Tidak ada PRE_TRIP readiness/checklist/evidence workflow; panduan peserta ada di konten paket CMS |
| Profil tim/pemandu publik | Direktori anggota tim, filter kategori, detail profil, kredensial, statistik editorial, CTA WhatsApp | V1 | Dikelola Admin melalui CMS; bukan akun kru, HR, booking guide, atau roster Departure |
| Kru operasional | Profil dan roster sederhana per Departure | V1 terbatas | Admin mencatat CrewProfile + role label bebas; konfirmasi dan availability offline; tanpa role catalogue, overlap/buffer engine, atau automatic handoff |
| Audit | Jejak tindakan sensitif | V1 | Aktor, waktu, tindakan, objek |
| Keamanan | Owner bootstrap, RBAC, sesi, MFA sensitif | V1 | Kebijakan rinci di perancangan keamanan |
| Integrasi provider pembayaran | Integrasi Midtrans untuk QRIS, Virtual Account, dan e-Wallet | Termasuk pembangunan V1; runtime bergantung onboarding merchant, konfigurasi, webhook, dan pengujian | Midtrans telah dipilih. Akun merchant didaftarkan Owner dengan rekening settlement atas nama Owner; metode tidak boleh diklaim aktif sebelum integrasi teruji |
| Akun pelanggan | Registrasi dan riwayat mandiri | Ditunda | Guest booking cukup |
| Aplikasi native | Android/iOS | Ditunda | Website responsif dahulu |
| Marketplace | Banyak operator dalam satu instalasi | Ditunda | Tidak sesuai model instalasi |
| Penyewaan alat mandiri | Inventaris alat, ketersediaan unit, tarif durasi, serah-terima, pengembalian, dan transaksi rental | Di luar V1 | NUN ADVENTURE belum siap menjalankan lini rental alat |
| Merchandise | Katalog barang, stok, keranjang, dan penjualan barang | Di luar V1 | NUN ADVENTURE belum siap menjual merchandise |
| Transportasi mandiri | Data armada/kendaraan, jadwal armada, pengemudi, penyewaan, dan transaksi transportasi mandiri | Di luar V1 | NUN ADVENTURE belum siap menjalankan lini transportasi mandiri seperti operator referensi |
| Payroll/akuntansi penuh | Buku besar, pajak, penggajian | Ditunda | Di luar Finance V1 |

### 3. Rincian batas V1

#### 3.1 CMS dan publikasi
- Halaman Home/About/Services/Contact, kebijakan, FAQ, galeri/portofolio, navigasi, Header/Footer, media, dan metadata SEO.
- Artikel tidak termasuk CMS V1; model Article pada schema tidak menjadi endpoint publik/admin sampai revisioning dan scope-nya disetujui.
- Konten memiliki status draf dan terbit.
- Profil tim/pemandu merupakan konten terstruktur dengan aggregate/revision khusus, filter kategori, urutan, dan halaman detail; tidak digabung ke CrewProfile operasional.
- Rating, jumlah review, pengalaman, trip count, spesialisasi, dan sertifikasi merupakan data editorial yang diverifikasi Admin; V1 tidak memiliki review pelanggan atau agregasi statistik otomatis.
- CTA profil membuka WhatsApp ke kontak resmi instalasi dengan pesan khas NUN yang menyebut nama anggota tim; CTA tidak membuat Booking/PrivateTripRequest, capacity hold, payment, atau assignment.
- API publik hanya mengembalikan konten terbit.
- Perubahan slug harus menjaga tautan lama melalui pengalihan atau pemetaan slug terdahulu.

#### 3.2 Katalog, produk, dan harga
- Destinasi, produk perjalanan, tipe partisipasi, dan kategori pengalaman merupakan dimensi berbeda.
- Detail perjalanan memuat deskripsi, itinerary, fasilitas, persyaratan, informasi keselamatan, paket, jadwal, dan harga.
- Harga dapat berbeda menurut paket, titik kumpul, dan opsi tambahan yang merupakan pelengkap perjalanan, bukan penjualan barang atau penyewaan aset mandiri. Transportasi boleh termasuk sebagai fasilitas/komponen paket atau quotation untuk semua format perjalanan jika sesuai itinerary; penginapan dapat menjadi komponen quotation Private Trip Camping. Rental kendaraan, armada, dan inventaris penginapan mandiri tetap di luar V1.
- V1 tidak menyediakan inventaris/stok merchandise, inventaris dan siklus sewa alat, maupun manajemen armada/rental kendaraan.
- Private Trip mendukung harga standar yang tampil publik dan penawaran khusus untuk kebutuhan di luar paket publik.
- Open Trip menggunakan kapasitas per peserta; Private Trip dapat memakai unit kapasitas rombongan yang dikonfigurasi.
- Perubahan harga tidak boleh mengubah snapshot harga transaksi yang sudah dibuat.

#### 3.3 Pemesanan dan pembayaran
- Pemesanan tamu tanpa akun pelanggan wajib.
- Data pemesan dan setiap peserta disimpan sesuai kebutuhan operasional.
- Backend memvalidasi jadwal, kapasitas, harga, dan aturan sebelum transaksi dibuat.
- Satu Booking V1 memiliki satu produk perjalanan utama, satu jadwal, dan dapat memiliki beberapa add-on layanan yang melekat pada perjalanan. Add-on bukan mekanisme untuk menjual barang, menyewakan alat, atau membuat transaksi transportasi mandiri.
- Sistem membuat referensi unik dan satu kewajiban pembayaran total.
- Pembayaran mendukung bayar penuh atau DP lalu satu kali pelunasan; cicilan bertahap tidak didukung.
- FULL adalah pembayaran 100% dalam satu tahap. DEPOSIT_AND_BALANCE menggunakan satu PaymentObligation agregat per Booking, satu pembayaran DP tepat 50% dari grand total; tidak ada rentang minimum atau pilihan DP 60%, 70%, atau persentase lain, lalu satu kali pelunasan seluruh sisa kewajiban. Pembayaran provider tetap agregat pada tingkat Booking, tetapi setiap transaksi yang terverifikasi dialokasikan secara internal kepada peserta melalui ledger immutable berdasarkan snapshot harga dan tahap pembayaran. Ledger bukan transaksi provider individual. Refund, saldo, dan forfeiture dihitung per peserta. Tidak ada cicilan tahap ketiga. Pelunasan paling lambat H-3 sebelum keberangkatan telah ditetapkan. Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan; Booking menjadi EXPIRED, kapasitas dilepas tepat satu kali, dan instruksi direvoke secara atomik bila deadline terlewati. Late payment/callback terlambat masuk rekonsiliasi Admin dengan timestamp transaksi provider terautentikasi; tidak ada auto-reactivation atau reacquisition kapasitas. Masa berlaku instruksi BALANCE ditetapkan sebagai parameter engineering; tidak mewarisi expiry 15 menit. Peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang sudah dibayar hangus tanpa refund.
- Metode pembayaran target adalah QRIS, Virtual Account, dan e-Wallet melalui integrasi Midtrans. Integrasi otomatis termasuk harga pembangunan; biaya transaksi Midtrans ditanggung NUN. Akun merchant menggunakan identitas dan dokumen Owner serta rekening settlement atas nama Owner. NUN V1 tidak menyediakan customer payment-proof upload, PaymentSubmission, atau PAYMENT_PROOF. Jika transaksi nyata belum tercermin di sistem, Admin dapat melakukan rekonsiliasi manual berdasarkan mutasi rekening/dashboard provider dan mencatat fakta, referensi, alasan, actor, serta audit.
- Kebijakan pembatalan peserta mengikuti acuan Tigadewa: refund 100% dari nominal yang sudah dibayar pada H-14 atau lebih awal; 50% pada H-13 sampai H-7; dan 0% di bawah H-7 termasuk H-0. Reschedule maksimal satu kali, minimal H-7 sebelum keberangkatan awal, tanpa biaya tambahan, sesuai ketersediaan, dan harga sama. Slot peserta yang membatalkan hangus.
- Semua keputusan pembayaran dicatat dan hanya dapat dilakukan aktor berizin.

#### 3.4 Operasional dan Finance

- Website publik, Admin Dashboard, dan API merupakan tiga origin sesuai konfigurasi deployment NUN ADVENTURE: `nunadventure.com`, `admin.nunadventure.com`, dan `api.nunadventure.com`.
- Admin Dashboard adalah satu aplikasi internal dengan modul peer: CMS, Booking, Payments, Operations, Crew, dan Finance.
- Finance berada di dalam Admin Dashboard, bukan di dalam CMS dan bukan subdomain/aplikasi tersendiri pada V1. Hak akses Finance ditetapkan melalui permission khusus dan ditegakkan backend; CMS Editor tidak otomatis dapat membaca laporan keuangan.
- Struktur rute Finance dapat mencakup dashboard, transaksi, pemasukan, biaya, refund, laporan, dan rekonsiliasi. Rute UI bukan pengganti otorisasi API.
- Daftar keberangkatan, manifest peserta, checklist pelaksanaan ON_TRIP/POST_TRIP, roster kru sederhana per Departure, dan catatan penyelesaian. Panduan perlengkapan peserta tetap menjadi konten editorial pada paket CMS; koordinasi operasional PRE_TRIP dilakukan offline.
- Finance membaca fakta transaksi/pembayaran, mencatat biaya, dan menyajikan rekap periode.
- Koreksi keuangan dilakukan melalui penyesuaian yang memiliki alasan dan audit, bukan mengubah diam-diam transaksi sumber.

### 4. Kepemilikan data

| Data | Pemilik domain | Batas domain lain |
|---|---|---|
| Konten dan media | CMS | Membaca konten publik melalui kontrak |
| Destinasi dan produk | Katalog | Membaca sesuai kebutuhan |
| Harga dan snapshot | Harga | Meminta kalkulasi; tidak mengubah aturan harga |
| Jadwal dan kapasitas | Jadwal | Alokasi melalui operasi resmi |
| Pemesanan dan peserta | Pemesanan | Membaca sesuai izin |
| Status pembayaran | Pembayaran | Finance membaca fakta transaksi |
| Manifest dan penugasan | Operasional | Memakai data pemesanan yang relevan |
| Biaya dan laporan | Finance | Mengonsumsi fakta transaksi otoritatif |
| Identitas, izin, audit | Keamanan | Menyediakan autentikasi dan otorisasi |

### 5. Kriteria rilis V1
- Pengunjung dapat menemukan perjalanan, melihat detail, memilih jadwal, dan membuat pemesanan.
- Alokasi kuota aman terhadap permintaan bersamaan.
- Kode pemesanan dapat digunakan untuk pemeriksaan dengan verifikasi yang tidak membocorkan data pribadi.
- Pembayaran pelanggan diproses melalui Midtrans; status provider diverifikasi melalui webhook dan rekonsiliasi Get Status. Tidak ada unggah bukti transfer pelanggan pada NUN V1. Receipt tidak cocok ditangani sebagai PaymentException.
- Status pemesanan dan pembayaran tetap terpisah.
- Pemesanan dikelola pada modul Pemesanan, bukan CMS.
- Finance tidak mengambil alih status domain pemesanan/pembayaran.
- Konten draf tidak muncul pada API publik.
- Tiap instalasi memiliki satu Owner awal dengan kredensial unik dan aman.
- Backup, pemulihan, migrasi, audit, dan pengujian keamanan dasar terdokumentasi.

### 6. Keputusan bisnis terkonfirmasi dan materi onboarding

Keputusan yang sudah disepakati untuk V1:
- Kapasitas Open Trip dihitung per peserta.
- Private Trip menggunakan konfigurasi kapasitas tersendiri dan dapat dihitung per rombongan.
- Private Trip memiliki harga standar publik dan penawaran khusus untuk permintaan di luar paket publik.
- Satu Booking memiliki satu produk perjalanan utama dan dapat memiliki beberapa add-on.
- Pembayaran berupa FULL 100% atau satu DP agregat tepat 50% + satu kali pelunasan seluruh sisa; tidak ada cicilan bertahap atau status pembayaran per peserta.

Tidak ada keputusan bisnis wajib tambahan yang masih menghalangi desain V1. Item onboarding yang masih menyusul adalah identitas brand final, logo, brand asset, serta alamat publik bila NUN ingin menampilkannya:
- Dokumen legalitas untuk pendaftaran akun merchant Midtrans; akun belum tersedia dan rekening settlement atas nama Owner.
- Domain dan hosting tahun pertama dibeli/dibayar terpisah oleh NUN, di luar harga pembangunan Rp7.800.000.
- SLA refund publik hanya ditetapkan jika NUN ingin menjanjikan tenggat tertentu; Finance tetap mencatat refund dan payout aktual.
- Nilai penyesuaian harga Meeting Point diisi saat konfigurasi jika NUN menetapkan biaya non-nol; default nol.

Sisa pekerjaan engineering ZiroCraft adalah implementasi dan verifikasi runtime: core Booking/Checkout dan akses Booker/Private Trip; kalkulasi serta orkestrasi Refund per peserta dan payout end-to-end; masa berlaku instruksi BALANCE sebagai parameter konfigurasi; adapter Midtrans, callback/Get Status, dan rekonsiliasi provider; upload bukti payout RefundPayoutException serta lampiran Finance melalui Media Runtime lokal pada PR #137; lifecycle publikasi/media serta integrasi CMS. PaymentSubmission/PAYMENT_PROOF tetap ekstensi generik pembayaran manual dan bukan alur pelanggan NUN; dan pengujian keamanan, concurrency, E2E, serta deployment. Persistence schema untuk refund calculation snapshot, participant allocation/adjustment ledger, PaymentException/RefundPayoutException, access grants, dan typed reconciliation sudah tersedia pada `main` melalui M1–M3 terkait. PR #137 memuat Media Runtime dan Team Directory, tetapi belum merge; pekerjaan ini bukan keputusan bisnis tambahan yang harus diajukan ke NUN.

Keputusan yang sudah ditutup: DP 50%, FULL 100%; Booking CONFIRMED setelah pembayaran awal diverifikasi; instruksi awal FULL/DEPOSIT expiry 15 menit dan late-payment reconciliation; pelunasan H-3 menyebabkan peserta, slot, dan dana hangus; refund Tigadewa dan reschedule; tidak ada upload foto KTP, hanya input NIK; pembatalan satu peserta tidak otomatis membatalkan peserta lain dalam Booking yang sama.

Keputusan scope NUN ADVENTURE per 4 Desember 2026: merchandise, penyewaan alat mandiri, dan transportasi/armada mandiri dikeluarkan dari V1. Ketiganya tidak boleh masuk backlog implementasi, tabel, API, atau UI V1 tanpa persetujuan scope baru.

Konsekuensi H-3 telah ditetapkan: tidak melunasi sampai H-3 menyebabkan peserta/slot dan seluruh dana yang sudah dibayarkan hangus. Keputusan yang belum dikonfirmasi tidak boleh diasumsikan sebagai aturan final.

### 7. Rekonsiliasi keputusan klien

DP agregat Booking tepat 50%, satu kali pelunasan seluruh sisa, FULL 100% tetap tersedia, semua produk Open Trip/Private Trip mendukung DP, dan balance deadline H-3 sudah CONFIRMED. Data peserta wajib per orang dan satu bootstrap Owner tanpa dummy account juga CONFIRMED. Pembatalan oleh NUN memberi pilihan 100% refund dana diterima tanpa potongan atau reschedule tanpa biaya tambahan. Keputusan bisnis yang telah dikonfirmasi dan materi onboarding yang masih menyusul tercatat pada [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md). Materi onboarding tidak menjadi penghambat desain sistem.
