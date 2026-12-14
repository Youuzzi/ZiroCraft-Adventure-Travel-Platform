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
