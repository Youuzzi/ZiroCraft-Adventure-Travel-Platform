# Persyaratan Produk ZiroCraft Adventure Travel Platform

> Dokumen fondasi produk dan kebutuhan produk V1.  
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
- Kata sandi awal tidak boleh berupa kata sandi bawaan yang sama untuk semua instalasi atau kredensial yang tersimpan dalam templat basis data.
- Provisioning menggunakan kata sandi acak unik atau tautan/token aktivasi sekali pakai dengan masa berlaku.
- Owner wajib menyelesaikan aktivasi atau mengganti kata sandi sebelum menggunakan akun secara normal.
- Role aplikasi manusia aktif V1 hanya `OWNER` dan `ADMIN`. Owner mengelola akun staf dan menetapkan role `ADMIN` bagi staf yang membutuhkan akses aplikasi; akun `OWNER` hanya dibuat melalui bootstrap deployment satu kali.
- Finance, Content Editor, dan Operations adalah area tanggung jawab/aktor fungsional, bukan role keamanan. Role manusia V1 tetap OWNER dan ADMIN; setiap akun ADMIN memperoleh permission granular secara individual dari Owner. Tidak ada mapping ADMIN seragam yang otomatis memberi semua Admin hak yang sama.
- Akun, kredensial, sesi, dan data bisnis setiap instalasi harus terisolasi.

### 3.2 Tanggung jawab konten dan pengalaman pengguna

- ZiroCraft merancang UI/UX website publik dan Admin. Tiga Dewa Adventure menjadi referensi utama kesederhanaan, kemudahan penggunaan, dan navigasi; ISE Travel menjadi referensi pelengkap kualitas visual, storytelling, dan komposisi editorial. NUN tidak diminta menentukan sitemap, layout, komponen, atau desain sistem.
- ZiroCraft menyediakan template konten terstruktur, field, validasi, preview, revision, publication, dan API. Owner NUN mengisi serta mengelola nilai konten dan konfigurasi bisnis melalui CMS/Catalog Admin workspace yang disediakan; perubahan rutin seperti deskripsi produk/paket, harga, inclusions, exclusions, itinerary, media, dan informasi bisnis tidak memerlukan perubahan kode. CMS/Catalog Admin hanya mengelola data pada field dan relasi yang telah ditentukan; Owner tidak mengubah layout, struktur komponen, posisi elemen, warna, tipografi, spacing, responsive behavior, atau design system website melalui CMS.
- NUN menyediakan identitas merek final (nama/logo/brand asset) dan informasi kontak resmi. Konten seperti profil perusahaan, visi/misi, deskripsi paket, destinasi, itinerary, inclusions/exclusions, foto/video, dan portofolio merupakan tanggung jawab NUN untuk diisi melalui CMS/Catalog, bukan pertanyaan desain sistem.
- CMS V1 adalah structured content management dengan template tetap, bukan pembuat halaman. Artikel/blog publik tidak termasuk V1.

### 3.3 Identitas merek dan arah pengalaman publik

- Identitas produk publik adalah **NUN ADVENTURE**. ZiroCraft hanya ditampilkan secara halus sebagai watermark/identitas teknologi dan tidak mengambil alih brand NUN.
- Arah visual yang disetujui adalah **Premium Adventure Editorial**: charcoal/black-white, forest green, gold, dan warm neutral; serif untuk heading dan sans-serif untuk UI.
- Hindari terracotta/clay, gradient dekoratif, serta layout yang didominasi rounded card generik.
- Website publik harus terasa editorial, terpercaya, dan berorientasi perjalanan: navigasi yang jelas, katalog dan detail perjalanan yang mudah dipahami, profil tim/pemandu, FAQ, galeri, kebijakan, dan kontak.
- Kepemilikan dan pengelolaan konten bisnis mengikuti §3.2; website publik hanya menampilkan konten CMS/Catalog yang telah dipublikasikan.
- Tidak ada tombol Login pada navigasi website publik. Akses Admin menggunakan entry point/subdomain internal yang terpisah; website publik bukan portal pelanggan.
- Tiga Dewa Adventure menjadi referensi utama untuk kesederhanaan, kemudahan penggunaan, dan pola navigasi. ISE Travel menjadi referensi pelengkap untuk kualitas visual, storytelling, dan komposisi editorial. Keduanya hanya referensi arah desain; dilarang menyalin nama, copywriting, logo, warna/brand assets, harga, destinasi, paket, foto, kebijakan, atau konten milik referensi.
- Artikel/blog publik, rental, merchandise, dan lini bisnis lain yang tidak disetujui tetap di luar V1 meskipun tersedia pada situs referensi.

### 3.3.1 Pengalaman eksplorasi Beranda dan Destinasi

- Beranda V1 menjadi pintu masuk eksplorasi, bukan sekadar halaman promosi atau katalog produk berulang. Urutan konten utama: (1) Hero/identitas dan ajakan menjelajah, (2) Destinasi Pilihan, (3) Pilih Petualanganmu, (4) Momen Petualangan, (5) alasan memilih NUN ADVENTURE, dan (6) CTA/Footer.
- Destinasi Pilihan menampilkan beberapa gunung/tempat petualangan dengan foto dan deskripsi ringkas. Pengunjung dapat membuka katalog Destinasi melalui tautan Lihat Semua. Beranda tidak mengulang section Trip Pilihan/produk unggulan setelah Destinasi; penawaran perjalanan ditemukan melalui detail Destinasi, shortcut kategori, dan katalog Paket Trip.
- Mengklik kartu Destinasi membawa pengunjung ke halaman detail Destination. Halaman detail menjelaskan tempat tersebut dan menampilkan TravelProduct terkait yang benar-benar tersedia; pengunjung tidak diwajibkan memilih jenis trip sebelum membaca informasi Destinasi.
- Pilih Petualanganmu merupakan shortcut opsional berdasarkan model partisipasi (Open Trip/Private Trip) atau kategori pengalaman (Camping/One Day Trip). Shortcut mengarahkan ke halaman eksplorasi yang telah difilter sesuai dimensi yang dipilih dan menampilkan Destination serta TravelProduct relevan. Ini bukan tahap wajib dan bukan satu enum gabungan.
- Momen Petualangan adalah satu section editorial untuk foto/dokumentasi perjalanan dan peserta. Media hanya ditampilkan bila telah dikelola dan dipublikasikan melalui sumber CMS/media yang berwenang; jangan membuat section dokumentasi dan galeri terpisah yang menduplikasi tujuan.
- Destination dan TravelProduct tetap berbeda: Destination menjelaskan tempat; TravelProduct adalah penawaran perjalanan yang dapat dipilih/dipesan. Detail harga, paket A/B/C, tier, itinerary, Meeting Point, Add-on, fasilitas, persyaratan, dan keselamatan bersumber dari published TravelProductRevision, bukan disalin menjadi data komersial Destination.
- Destination publik hanya ditampilkan bila aktif dan memiliki sekurang-kurangnya satu TravelProduct dengan published revision valid serta availability ON. Produk terkait yang dikembalikan pada halaman Destinasi juga wajib memenuhi kondisi publik tersebut. Draft, unpublished, dan OFF tidak boleh ditampilkan atau dapat diakses melalui rute publik.
- Setiap Destination memiliki satu foto cover editorial sendiri melalui DestinationMedia yang menunjuk MediaAsset purpose CATALOG_CONTENT. Cover tidak mengambil gambar produk terkait, tidak menjadi bagian snapshot komersial TravelProduct, dan hanya ditampilkan setelah media CLEAN serta public delivery disetujui.
- Struktur dan alur ini menjadi kerangka UX V1; detail visual (grid, ukuran kartu, spacing, tipografi, animasi, dan responsive layout) tetap keputusan implementasi frontend dan tidak dikunci oleh PRD ini.
### 3.4 Bagian Atas, Bagian Bawah, Navigasi, dan SEO Situs Web

- Header NUN ADVENTURE memuat logo, identitas/nama brand, navigasi Header, dan CTA utama opsional yang dapat dikelola Owner. Header website publik tidak menampilkan tombol login.
- Footer dapat memuat identitas brand, deskripsi singkat, kontak, media sosial, navigasi Footer, tautan Kebijakan Privasi, Syarat & Ketentuan, dan Kebijakan Refund. Alamat fisik opsional dan hanya ditampilkan bila Owner memilih mempublikasikannya.
- Navigation V1 terdiri dari dua kelompok terpisah (Header dan Footer), masing-masing berupa daftar item datar. Tidak ada parent-child, submenu, dropdown, accordion navigasi bertingkat, atau Mega Menu. Navbar Header horizontal dan sticky. Item Paket Trip menuju katalog; kategori perjalanan ditemukan melalui filter/pencarian di katalog.
- Pengisian konten awal: Header — Beranda, Tentang Kami, Paket Trip, FAQ, Kontak; Footer — Kebijakan Privasi, Syarat & Ketentuan, Kebijakan Refund, Kontak. Ini nilai awal yang dapat diedit, bukan daftar wajib/final. Tautan yang sama boleh tampil pada kedua kelompok.
- Owner dapat mengubah label, target, urutan, menambah item, menyembunyikan/menonaktifkan, dan menghapus item pada masing-masing kelompok. Label tidak harus sama dengan judul Page tujuan. Target dapat berupa halaman internal yang telah diterbitkan (`PAGE`), URL absolut HTTP/HTTPS (`URL`), atau rute sistem yang di-allowlist (`SYSTEM_ROUTE`). System route V1 pertama adalah `TRIP_CATALOG` untuk katalog perjalanan; CMS menyimpan key stabil, bukan path frontend. Target eksternal hanya HTTP/HTTPS.
- CTA pada Header terpisah dari daftar navigasi, nullable/opsional, dan Owner dapat mengatur label serta tujuan PAGE (slug halaman yang telah diterbitkan) atau URL absolut HTTP/HTTPS. CTA hanya tautan navigasi, bukan tindakan transaksi/Booking; tidak ada fallback CTA otomatis saat nilainya null.
- Provisioning awal berjalan satu kali hanya ketika SiteConfiguration PRIMARY belum ada: konfigurasi, dua menu, dan seluruh item awal dibuat dalam satu transaksi. Jika SiteConfiguration sudah ada, provisioning menjadi no-op; tidak menambal item yang hilang, tidak membuat ulang item yang dihapus Owner, tidak membuat duplikat, dan tidak mengubah/menghapus nilai Owner. Setelah inisialisasi, CMS menjadi sumber kebenaran.
- Perubahan mengikuti Draf → Pratinjau → validasi → Terbitkan atomik melalui SiteConfiguration snapshot. Public website hanya membaca snapshot published. Kegagalan validasi fatal mempertahankan snapshot published sebelumnya.
- Halaman berstatus draf, belum diterbitkan, atau dihapus menghasilkan HTTP 404 pada pencarian publik, kecuali slug lama memiliki SlugRedirect eksplisit yang valid. Jika target Page suatu item navigasi menjadi tidak tersedia, item disembunyikan dari tampilan publik, tetap dipertahankan di CMS dengan warning kepada Owner, dan tidak dihapus otomatis. Item invalid yang dapat diisolasi tidak membatalkan publikasi konten lain yang valid; kegagalan schema, media, concurrency, atau invariant snapshot fatal tetap menggagalkan publish.
- Seluruh konten operasional Header/Footer (logo/media, identitas, CTA, deskripsi, kontak, media sosial, navigasi, tautan kebijakan, alamat fisik opsional) dikelola melalui field CMS terstruktur tanpa perubahan source code/deployment. CMS bukan pembuat halaman, drag-and-drop layout editor, design-system editor, atau sarana mengubah struktur komponen frontend.
- Struktur komponen, layout, responsive behavior, typography, spacing, design system, dan presentasi desktop/tablet/mobile tetap dimiliki frontend. Penyesuaian visual responsif tidak boleh mengubah struktur navigasi flat.
- Website menyediakan SEO global sebagai default dan metadata khusus untuk halaman/resource yang didukung. Metadata khusus sumber daya yang telah diterbitkan mengungguli default global; bila tidak tersedia, gunakan global. SEO Catalog/Destination tetap mengikuti schema dan kontrak API domain pemiliknya.

## 4. Pengguna dan aktor

Tabel berikut memetakan aktor dan area tanggung jawab produk, bukan katalog role keamanan aplikasi. Pada V1, role manusia yang aktif hanya `OWNER` dan `ADMIN`; setiap akun ADMIN memperoleh permission granular secara individual dari Owner (default-deny), sehingga dua akun Admin dapat memiliki hak berbeda.

| Aktor | Tanggung jawab utama |
| Pengunjung publik | Menjelajahi konten dan produk perjalanan serta mengirim pemesanan sebagai tamu |
| Owner | Pemilik kendali instalasi dan pengelola pengguna serta konfigurasi utama |
| Admin | Mengelola kegiatan operasional sesuai izin |
| Content Editor | Mengelola halaman statis, SiteConfiguration, FAQ, navigasi, galeri/portofolio, media, dan field konten publik sesuai template CMS |
| Finance | Memeriksa transaksi, pencatatan keuangan, dan laporan sesuai izin |
| Operations | Menangani jadwal, manifest peserta terdaftar, roster kru sederhana, checklist ON_TRIP/POST_TRIP, dan catatan perjalanan; koordinasi peserta PRE_TRIP dan konfirmasi kehadiran tetap offline |
| Kru lapangan | Menjalankan tugas perjalanan sesuai penugasan; bukan otomatis pengguna aplikasi |
| Admin pemeriksa pembayaran (sesuai permission) | Menelusuri Booking/PaymentAttempt dan meminta Get Status Midtrans; menangani exception sesuai permission; tidak mencatat penerimaan dana manual atau memverifikasi screenshot pelanggan sebagai sumber pembayaran |

Peran aplikasi, izin tindakan, jabatan organisasi, dan peran operasional perjalanan adalah konsep berbeda. Contoh: Guide atau Porter adalah penugasan operasional, bukan otomatis peran keamanan aplikasi.

## 5. Cakupan kemampuan dan matriks fitur V1

Label **V1** berarti wajib tersedia untuk rilis awal; **V1 terbatas** berarti alur dasar tersedia dengan batasan yang dinyatakan; **Di luar V1** berarti tidak dibangun, tidak dimodelkan sebagai modul, dan tidak menjadi kriteria rilis. Penambahan kembali fitur di luar V1 memerlukan keputusan scope baru.

| Domain | Kemampuan produk | Prioritas | Batas dan hasil yang diharapkan |
|---|---|---|---|
| Website publik | Beranda, Tentang, Layanan, Kontak, navigasi, Header/Footer, kebijakan, FAQ, galeri/portofolio, media, metadata SEO | V1 | Konten terstruktur dikelola melalui CMS; hanya konten terbit yang ditampilkan. |
| CMS | Halaman terstruktur, SiteConfiguration, FAQ, galeri, navigasi, Header/Footer, media, profil tim/pemandu | V1 | Template tetap; draf/terbit, preview, revision, dan snapshot publikasi. Bukan pembuat halaman. |
| Destinasi | Taksonomi dan detail destinasi | V1 | Terhubung ke produk perjalanan. |
| Produk perjalanan | Katalog dan detail Open Trip/Private Trip | V1 | Private Trip katalog publik dapat dipesan langsung mulai satu peserta dengan tier harga per peserta yang dikonfigurasi Admin; permintaan tujuan khusus di luar katalog ditangani langsung oleh NUN di luar sistem. Tidak ada Request/Offer workflow V1. |
| Format/pengalaman | Camping dan One Day Trip | V1 | One Day Trip adalah satu-satunya nama resmi format perjalanan satu hari. |
| Harga | Paket, biaya tambahan Meeting Point, Add-on opsional, dan snapshot harga | V1 | Harga paket + biaya Meeting Point + Add-on yang dipilih; Add-on boleh tidak dipilih. Satuan Add-on: per peserta, per Booking, per unit, atau per guide; kuantitas divalidasi sesuai satuan dan batas Admin. Add-on harus tersedia untuk paket/Departure. Snapshot membekukan unit, kuantitas, harga satuan, dan subtotal. Harga transaksi tidak berubah ketika konfigurasi katalog diperbarui. |
| Jadwal | Departure, status, kuota, ketersediaan | V1 | Alokasi kapasitas aman dan atomik. |
| Pemesanan | Booker tamu, peserta individual, referensi, status, pembatalan, kedaluwarsa | V1 | Tidak mewajibkan akun pelanggan; setiap peserta memiliki record sendiri. |
| Pembayaran | Booking Financial Snapshot immutable, PaymentObligation, PaymentAttempt, Midtrans Snap, callback/Get Status, PaymentTransaction, exception, rekonsiliasi, refund | V1 | Pilihan FULL 100% atau DP tepat 50% dan satu pelunasan; PaymentAttempt terpisah dari fakta PaymentTransaction; tidak ada unggah bukti pembayaran pelanggan NUN. |
| Notifikasi | Email dan WhatsApp transaksional opsional | V1 terbatas | WhatsApp Automation bersifat opsional dan OFF secara default. Saat Owner mengaktifkan dan konfigurasi Meta Cloud API tersedia, sistem mengirim konfirmasi pembayaran per peserta, pengingat sisa pembayaran H-7/H-3, pemberitahuan FORFEITED setelah status final H-2, serta informasi keberangkatan yang telah disetujui. Booker menerima ringkasan tanpa kode peserta lain. Tidak ada akun/portal peserta, OTP, atau pesan pemasaran. Kegagalan delivery tidak membatalkan Booking; Admin tetap dapat menindaklanjuti secara manual. |
| Portal Admin | Login, dashboard, dan menu berbasis izin | V1 | Satu aplikasi internal; otorisasi selalu ditegakkan backend. |
| Finance | Pemasukan, biaya dasar, rekonsiliasi, dan rekap | V1 terbatas | Pencatatan operasional; bukan ERP, general ledger, atau akuntansi penuh. |
| Operasional perjalanan | Manifest peserta terdaftar, TripExecution, checklist ON_TRIP/POST_TRIP, catatan pelaksanaan | V1 terbatas | Tidak ada PRE_TRIP readiness/checklist/evidence workflow atau attendance/check-in. |
| Direktori Tim/Pemandu | Daftar, filter kategori Guide/Asisten/Porter/Dokumenter/Admin, detail profil, kredensial editorial, statistik editorial, CTA WhatsApp | V1 | Dikelola melalui CMS; bukan HR, akun kru, review pelanggan, availability, atau assignment guide. |
| Kru operasional | CrewProfile dan roster sederhana per Departure | V1 terbatas | Admin memilih profil aktif dan mengisi role label bebas; konfirmasi/availability offline; tanpa role catalogue, overlap engine, atau automatic handoff. |
| Audit dan keamanan | Owner bootstrap, RBAC, sesi, MFA tindakan sensitif, audit | V1 | Detail kontrol dan acceptance berada pada dokumen Security. |
| Integrasi provider pembayaran | Midtrans untuk QRIS, Virtual Account, dan e-Wallet | Bagian pembangunan V1 | Aktivasi metode bergantung onboarding merchant, konfigurasi, callback, dan pengujian; jangan mengklaim aktif sebelum diverifikasi. |
| Akun pelanggan | Registrasi, login, dan riwayat mandiri | Ditunda | Guest booking mencukupi untuk V1. |
| Aplikasi native | Android/iOS | Ditunda | Website responsif menjadi kanal V1. |
| Marketplace | Banyak operator dalam satu instalasi | Di luar V1 | Tidak sesuai model instalasi terisolasi per klien. |
| Penyewaan alat mandiri | Inventaris, ketersediaan unit, tarif durasi, serah-terima, pengembalian, transaksi rental | Di luar V1 | Rincian batas dan alasan pengecualian mengikuti §9. |
| Merchandise | Katalog barang, stok, keranjang, penjualan | Di luar V1 | Rincian batas dan alasan pengecualian mengikuti §9. |
| Transportasi/armada mandiri | Armada, kendaraan, jadwal, pengemudi, rental, transaksi transportasi mandiri | Di luar V1 | Rincian batas dan penggunaan transportasi sebagai komponen paket mengikuti §9. |
| Rental/penginapan mandiri | Inventaris, ketersediaan, reservasi, dan transaksi penginapan | Di luar V1 | Rincian batas dan penggunaan penginapan sebagai komponen quotation mengikuti §9. |
| Payroll dan akuntansi penuh | Buku besar, pajak, penggajian | Ditunda | Di luar Finance V1. |
| Artikel/blog publik | Artikel, editorial blog, dan workflow penerbitan artikel | Di luar V1 | Model schema yang ada tidak otomatis menjadi endpoint CMS publik/admin tanpa scope dan revisioning yang disetujui. |

## 6. Prinsip domain yang wajib dijaga

- Open Trip dan Private Trip adalah model partisipasi/penjualan.
- Camping dan One Day Trip merupakan klasifikasi format/pengalaman yang berbeda dari model partisipasi Open Trip/Private Trip. One Day Trip adalah satu-satunya nama resmi untuk format perjalanan satu hari; tidak ada nama alternatif untuk kategori ini.
- Status pemesanan dan status pembayaran tidak boleh digabung.
- Domain harga memiliki aturan harga dan menyimpan snapshot harga saat transaksi dibuat.
- Pelanggan wajib memilih satu paket dan satu Meeting Point yang eligible. Biaya Meeting Point ditambahkan ke harga paket, bukan menggantikan harga paket. Harga mulai yang ditampilkan pada katalog publik berasal dari harga Paket A; biaya Meeting Point dan Add-on tidak menggantikan angka harga mulai tersebut.
- Add-on bersifat opsional: nol, satu, atau beberapa dapat dipilih; hanya pilihan aktual yang dihitung dan disimpan pada snapshot Booking. Setiap Add-on menggunakan satuan penagihan sesuai jenisnya (misalnya per peserta, per Booking, atau per unit), bukan satu satuan universal. Admin/Owner menetapkan harga dan satuan; sistem memvalidasi kuantitas dan menyimpan pilihan, kuantitas, harga satuan, serta subtotal pada snapshot Booking. Tidak memilih Add-on tidak menimbulkan biaya.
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

## 10. Kriteria penerimaan produk V1

- Pengunjung dapat menjelajahi halaman publik, destinasi, produk perjalanan, detail paket, jadwal, dan informasi harga yang telah dipublikasikan.
- Konten bisnis NUN—termasuk profil perusahaan, visi/misi, paket, destinasi, itinerary, inclusions/exclusions, foto/video, profil tim, FAQ, galeri, dan kebijakan—dapat dikelola melalui CMS/Catalog tanpa hardcoding sebagai sumber kebenaran.
- CMS menggunakan template terstruktur; konten draf tidak muncul pada API/website publik.
- Pengunjung dapat membuat Booking sebagai tamu tanpa akun pelanggan; Booker mengisi data dirinya dan seluruh peserta dalam satu checkout, dengan record individual per peserta. Booking internal yang masih menunggu pembayaran tidak ditampilkan pada workspace Booking operasional Admin; Booking baru masuk setelah pembayaran awal DP 50% atau FULL 100% berhasil diverifikasi backend.
- Satu Booking rombongan memiliki satu kode Booking utama dan setiap BookingParticipant memiliki kode peserta unik yang stabil (`participant_reference`); kode peserta adalah referensi administrasi, bukan kredensial autentikasi. Kode peserta tidak membuat Booking/transaksi terpisah dan tetap sama setelah reschedule.
- Setelah pembayaran awal DP 50% atau FULL 100% terverifikasi dan Booking menjadi CONFIRMED, sistem membuat notifikasi konfirmasi untuk setiap peserta berdasarkan nomor WhatsApp masing-masing. Pesan peserta hanya memuat kode Booking utama serta nama dan kode peserta penerima; tidak mengungkap kode peserta lain. Booker menerima ringkasan Booking, bukan daftar kode peserta lain. Jika satu nomor digunakan beberapa peserta, delivery ke nomor yang sama digabung dan hanya memuat kode peserta yang terdaftar pada nomor tersebut. Pengiriman idempoten. Jika WhatsApp Automation OFF/tidak siap, tidak ada pengiriman dan Admin memakai tindak lanjut manual; kegagalan provider tidak membatalkan Booking.
- Jika WhatsApp Automation aktif, sistem dapat mengirim template Utility yang disetujui untuk peserta dengan sisa pembayaran: pengingat H-7 dan H-3. Pemberitahuan H-2 hanya dikirim setelah peserta benar-benar berstatus FORFEITED setelah rekonsiliasi pembayaran; bukan pengingat pembayaran atau pemicu perubahan status. Informasi keberangkatan dapat dikirim hanya dari data Departure terkonfirmasi dan template yang disetujui Owner. Seluruh pesan dikirim ke nomor masing-masing peserta; nomor yang sama dideduplikasi dan isi pesan tidak membocorkan data peserta lain.
- Owner dapat mengaktifkan/menonaktifkan WhatsApp Automation dari CMS. Default OFF; saat OFF, event baru tidak dikirim melalui WhatsApp dan tidak dikumpulkan untuk pengiriman massal saat fitur diaktifkan kembali. Booking, pembayaran, refund, dan reschedule tidak bergantung pada ketersediaan WhatsApp. Admin memiliki jalur tindak lanjut manual.
- Semua permintaan reschedule peserta disampaikan melalui WhatsApp resmi NUN dan diproses Admin melalui Dashboard; tidak ada portal, login, public participant link, atau endpoint mutasi pelanggan. Hak reschedule, status pernah digunakan, dan riwayat perpindahan divalidasi per `participant_reference` (Kode Peserta), bukan per Booking. Setiap peserta maksimal satu kali reschedule; peserta yang tidak dipindahkan tidak menghabiskan haknya. Jalur normal adalah permintaan yang diterima paling lambat H-7 sebelum Departure aktif asal peserta; tidak ada batas awal H-14. Pelunasan tidak diwajibkan saat perpindahan dan sisa pembayaran mengikuti tenggat H-3 Departure pengganti. Admin dapat mencatat pengecualian melalui WhatsApp resmi untuk melewati cutoff normal H-7. Pengecualian memerlukan persetujuan Admin; sisa kewajiban wajib lunas dan terverifikasi sebelum perpindahan hanya bila Departure target sudah H-3 atau lebih dekat. Jika target masih lebih dari H-3, saldo boleh tersisa dan deadline berpindah ke H-3 Departure target. Target harus Departure mendatang yang memenuhi seluruh syarat; tidak ada perpindahan ke Trip/format/package lain. Harga Booking awal tetap, tanpa biaya reschedule/selisih harga. Peserta FORFEITED tidak dapat dipindahkan.
- Pilihan pembayaran NUN V1 hanya FULL 100% atau DP tepat 50% dan satu kali pelunasan; pembayaran pelanggan diproses melalui Midtrans setelah merchant dan metode terkait siap.
- Status Booking dan PaymentObligation tetap terpisah; kapasitas tidak dapat dialokasikan melebihi kuota. Daftar Booking operasional dan hitungan peserta Departure hanya memasukkan Booking yang pernah dikonfirmasi berdasarkan pembayaran awal yang berhasil diverifikasi; checkout tanpa pembayaran berhasil tidak dihitung atau ditampilkan sebagai Booking operasional.
- Data personal Booker dan detail peserta dari checkout/Booking yang tidak pernah menghasilkan pembayaran berhasil dibersihkan setelah 7 hari sejak checkout atau PaymentAttempt terakhir dinyatakan kedaluwarsa secara otoritatif, dengan mempertahankan tombstone teknis/finansial minimum, audit yang diwajibkan, serta seluruh bukti transaksi yang harus disimpan.
- Kebijakan pembatalan, refund, reschedule, expiry instruksi pembayaran awal, dan pelunasan H-3 diterapkan sesuai keputusan bisnis yang tercatat pada Aturan Bisnis.
- Admin dapat melihat manifest peserta terdaftar yang memenuhi syarat; sistem tidak menyatakan manifest sebagai bukti kehadiran dan tidak menyediakan pencatatan kehadiran/check-in.
- Panduan peserta dan koordinasi PRE_TRIP tetap menggunakan konten paket serta SOP/komunikasi manual; roster kru hanya pencatatan sederhana per Departure.
- Finance menyediakan pencatatan operasional dan rekonsiliasi dasar tanpa mengambil alih status domain Booking/Payment atau menjadi sistem akuntansi penuh.
- Setiap instalasi klien memiliki deployment dan basis data terisolasi serta satu akun bootstrap Owner yang aman.
- Kontrol akses, perlindungan PII, audit, backup/pemulihan, migrasi, dan pengujian dasar terdokumentasi serta dapat diverifikasi sebelum rilis.
- Fitur yang dinyatakan di luar V1 tidak masuk backlog implementasi, skema, API, atau UI tanpa keputusan scope baru.

## 11. Dokumen terkait
- [Keputusan Bisnis](../business/BusinessRules.md) dan [Aturan Bisnis](../business/BusinessRules.md)
- [Kontrak API](../api/APIContracts.md)
- [Panduan Frontend](../frontend/FrontendSpecification.md)
- [Model Domain](../domain/DomainModel.md)
- [Arsitektur Sistem](../architecture/SystemArchitecture.md)
- [Strategi Testing dan Acceptance](../testing/TestingAndRelease.md)
- [Kesiapan Operasional dan Deployment](../runtime/RuntimeOperations.md)
- [Progress Implementasi](../implementation/ImplementationProgress.md) — satu-satunya sumber status progres dan evidence aktual.

## Ketentuan Konsistensi Revisi Produk

Setiap perubahan data sumber yang memengaruhi konten atau penawaran TravelProduct yang terlihat pelanggan wajib menghasilkan TravelProductRevision DRAFT baru dalam transaksi database yang sama dengan perubahan sumber tersebut. Cakupannya meliputi editorial produk, destinasi/kategori yang diproyeksikan, itinerary, PricePackage dan tier, inclusion/exclusion, biaya dan pilihan Meeting Point, Add-on dan eligibility, serta asosiasi media produk. Perubahan data master Meeting Point atau Add-on yang dipakai beberapa produk harus memperbarui revision draft untuk seluruh produk terdampak secara atomik; tidak boleh ada sebagian produk yang tertinggal. Perubahan teknis asset yang tidak mengubah konten/asosiasi produk (misalnya status scan atau delivery revocation) mengikuti lifecycle Media dan tidak dengan sendirinya membuat revision konten baru.


## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## Keputusan Owner — lifecycle Trip, visibilitas operasional, dan starter content (2026-12-22)

- Setiap Trip baru dimulai sebagai Draft. Create/Save tidak otomatis Publish. Owner atau Admin dengan permission terkait dapat membuat, mengedit, Preview/Review, lalu memilih menyimpan sebagai Draft atau melakukan Publish secara eksplisit.
- Lifecycle yang sama berlaku untuk Trip yang sudah Published: perubahan membuat revision Draft baru; Preview/Review mengikat satu revision; Publish hanya untuk revision yang telah direview. Revisi lama tetap immutable dan menjadi histori.
- Field yang tidak diubah harus dipertahankan pada revision berikutnya. Perubahan parsial tidak boleh mengosongkan atau mengganti konten lain secara tidak sengaja.
- Publication state/revision terpisah dari operational availability ON/OFF. OFF berarti Trip sama sekali tidak terlihat pada website publik: katalog, filter, pencarian, rekomendasi, sitemap, halaman detail termasuk URL lama, dan entry point Booking/checkout. Backend wajib menolak Booking baru untuk Trip OFF. Tidak ada badge/status ON/OFF atau metadata CMS pada UI peserta.
- OFF tidak menghapus Trip, Draft, published revision, media, histori, atau Booking lama. CMS menyediakan Trip Availability workspace dan akses langsung ke editor Trip OFF. Admin/Owner berizin dapat mengedit, Preview/Review, dan Publish revision baru ketika Trip tetap OFF. Publish tidak otomatis mengubah OFF menjadi ON.
- ON menampilkan published revision terbaru saja. Draft yang belum dipublish tidak pernah menjadi publik hanya karena Trip diaktifkan. Pengaktifan kembali adalah tindakan operasional eksplisit dan diaudit.
- OFF wajib disertai alasan; histori mencatat aktor, timestamp, alasan, target Trip, dan hasil. Notifikasi internal cukup ringan dan kontekstual; tidak ada notifikasi eksternal berisik atau auto-ON.
- Website pertama kali go-live harus sudah memiliki seluruh starter pages dan konten awal yang disepakati, lengkap, valid, dan siap publik. Release gate memeriksa kelengkapan serta publikasi konten awal; tidak boleh ada placeholder legal/kontak yang belum dikonfirmasi. Setelah provisioning awal, CMS menjadi sumber kebenaran dan provisioning ulang no-op tanpa menimpa perubahan.
- Tampilan publik tidak pernah menampilkan label ON/OFF, status Draft/Published internal, revision ID, atau tindakan CMS. Pengunjung hanya melihat pengalaman website normal dan konten publik yang tersedia.

## Operational availability Trip

Setiap TravelProduct memiliki status operasional ON/OFF yang terpisah dari status publikasi revision. Trip OFF tidak boleh terlihat atau dapat dimasuki melalui website publik maupun jalur Booking baru. CMS tetap mempertahankan konten dan revision; Owner/Admin berizin dapat mengedit, Preview, Review, dan Publish revision baru saat Trip OFF. ON mengaktifkan visibilitas published revision terbaru tanpa auto-publish draft. Website publik tidak menampilkan label status CMS.



## Keputusan Owner — Pembayaran H-3 dan kapasitas FORFEITED (2026-12-24)
- Refund peserta mengikuti tanggal keberangkatan yang dipilih: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, H-6 sampai H-0 0%, terlepas dari kapan Booking dibuat.
- DP 50% hanya tersedia untuk Booking yang dibuat sebelum tenggat pelunasan H-3; Booking pada H-3 atau lebih dekat hanya menerima FULL 100% selama pendaftaran Departure masih dibuka.
- Peserta DP yang gagal melunasi sampai H-3 menjadi FORFEITED; paid-share tidak direfund dan unpaid remainder tidak ditagih. Kapasitasnya dikembalikan sesuai unit Departure tanpa mengubah booking window atau membuka pendaftaran otomatis.


## Kebijakan harga dan nominal NUN V1 (keputusan Owner 2026-12-27)

NUN ADVENTURE V1 menggunakan satu mata uang, Rupiah Indonesia (IDR). Seluruh harga dan nominal operasional ditetapkan sebagai bilangan Rupiah bulat tanpa desimal agar mudah dibaca dan dilacak Owner/Admin. Hasil pembagian atau persentase dibulatkan half-up ke Rupiah terdekat (pecahan tepat 0,5 dibulatkan naik); DP 50% dibulatkan terlebih dahulu dan saldo merupakan total dikurangi DP rounded. Tidak ada konversi FX atau tampilan/pengelompokan multi-currency.
