# Sitemap dan Spesifikasi URL Website

> Status: Kontrak kebutuhan navigasi untuk frontend terpisah. Dokumen ini bukan implementasi frontend.

## 1. Pembagian aplikasi dan domain
Contoh domain untuk implementasi NUN ADVENTURE:
- Website publik: https://nunadventure.com
- Portal internal: https://admin.nunadventure.com
- Area Finance berada di dalam portal yang sama, misalnya /finance.
- API backend: https://api.nunadventure.com.

Finance adalah modul peer di dalam Admin Dashboard, bukan submenu CMS dan bukan aplikasi/subdomain terpisah pada V1. Origin di atas merupakan konfigurasi deployment NUN ADVENTURE, bukan domain yang diasumsikan sudah aktif. Rincian batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/public-admin-finance-architecture.md).

Alamat tersebut adalah contoh rancangan, bukan klaim domain sudah dimiliki atau dikonfigurasi. Website publik tidak perlu menampilkan tombol login admin. Staf mengakses portal internal secara langsung. Menu portal mengikuti izin, tetapi backend tetap memeriksa izin pada setiap endpoint.

## 2. Sitemap website publik

| URL | Halaman | Sumber data |
|---|---|---|
| / | Beranda | CMS, destinasi unggulan, perjalanan unggulan |
| /destinations | Daftar destinasi | Katalog destinasi |
| /destination/:slug | Detail destinasi | Destinasi dan perjalanan terkait |
| /trips | Katalog perjalanan | Produk, kategori, jadwal, filter |
| /trip/:slug | Detail perjalanan | Produk, paket, harga, jadwal, fasilitas |
| /trip/open-trip | Penjelasan Open Trip | CMS dan katalog |
| /trip/private-trip | Penjelasan Private Trip | CMS dan katalog |
| /experience/:slug | Kategori pengalaman seperti Camping/Tektok | Taksonomi pengalaman |
| /about | Tentang perusahaan | CMS |
| /our-team | Tim | CMS/profil publik |
| /gallery | Galeri | CMS/media |
| /blog | Daftar artikel | CMS |
| /blog/:slug | Detail artikel | CMS |
| /contact | Kontak | CMS/formulir kontak |
| /faq | Pertanyaan umum | CMS |
| /terms | Syarat dan ketentuan | CMS |
| /privacy | Kebijakan privasi | CMS |
| /refund | Kebijakan pembatalan/refund | CMS |
| /booking | Ringkasan atau langkah pemesanan | Pemesanan |
| /booking/success | Hasil pembuatan Booking (belum otomatis berarti CONFIRMED) | Pemesanan |
| /booking/check | Pemeriksaan status pemesanan | Pemesanan dan verifikasi |

Rute /booking/:reference hanya boleh digunakan jika mekanisme akses aman. Kode referensi yang mudah ditebak tidak boleh menjadi satu-satunya rahasia untuk melihat data pribadi. Halaman pemeriksaan status menampilkan Booking lifecycle dan status pembayaran agregat secara terpisah; pembayaran tidak dirinci per peserta.

## 3. Sitemap portal internal

| URL | Area | Cakupan |
|---|---|---|
| /login | Autentikasi | Login dan aktivasi/pemulihan yang diizinkan |
| / | Dashboard | Ringkasan sesuai izin |
| /bookings | Pemesanan | Daftar, detail, peserta, pembatalan, ringkasan total pembayaran/saldo pada tingkat Booking |
| /payments | Pembayaran | Kewajiban agregat per Booking, total diterima, saldo, bukti, verifikasi, refund; tanpa status pembayaran per peserta |
| /destinations | Destinasi | Pengelolaan destinasi |
| /trips | Produk perjalanan | Produk, tipe, kategori pengalaman |
| /schedules | Jadwal | Keberangkatan dan kapasitas |
| /operations | Operasional | Manifest, checklist, pelaksanaan |
| /crew | Kru | CrewProfile dan roster sederhana per Departure; konfirmasi/availability offline, tanpa lifecycle planned-to-actual |
| /cms/pages | CMS | Halaman |
| /cms/posts | CMS | Artikel |
| /cms/media | CMS | Media |
| /cms/navigation | CMS | Navigasi |
| /finance/dashboard | Finance | Ringkasan keuangan |
| /finance/transactions | Finance | Referensi transaksi dan pembayaran yang diakui |
| /finance/income | Finance | Pemasukan dan klasifikasi laporan |
| /finance/expenses | Finance | Biaya |
| /finance/refunds | Finance | Pemantauan refund dan payout |
| /finance/reports | Finance | Laporan periode/kategori |
| /finance/reconciliation | Finance | Rekonsiliasi transaksi dan kas/bank |
| /team/users | Pengguna | Akun pengguna |
| /team/roles | Akses | Peran dan izin |
| /settings | Pengaturan | Konfigurasi instalasi |
| /security | Keamanan | MFA dan sesi |
| /audit-logs | Audit | Jejak aktivitas |

Rute portal bukan kontrak otorisasi. Semua operasi tetap diperiksa backend.

## 4. Aturan URL
- Gunakan slug mudah dibaca, konsisten, dan unik dalam ruang lingkup entitas.
- URL dapat dibagikan, dimuat ulang, dan dibuka langsung.
- Perubahan slug harus mempertahankan tautan lama melalui pengalihan atau pemetaan slug.
- Filter dapat direproduksi melalui query string, misalnya /trips?type=open-trip&destination=bromo.
- Jangan menaruh data pribadi, nomor telepon, token rahasia, atau kredensial pada URL.
- Normalisasi huruf, garis miring, karakter khusus, dan URL kanonis harus konsisten.
- URL tidak dikenal menghasilkan status yang sesuai; jangan mengalihkan semuanya ke beranda.
- Halaman privat dan portal internal tidak boleh diindeks mesin pencari.
- API publik hanya menyediakan data terbit dan aman untuk publik.

## 5. Perilaku navigasi dan tindakan
Setiap menu, kartu, tombol, dan ajakan bertindak harus memiliki tujuan:
- Navigasi menuju rute valid.
- Kartu perjalanan menuju detail berdasarkan slug.
- Pilihan jadwal menuju langkah pemesanan dengan konteks jadwal.
- Pengiriman pemesanan memanggil API dan menampilkan hasil nyata.
- Unggah bukti memanggil API unggahan aman.
- Pemeriksaan status menjalankan verifikasi yang disyaratkan.
- Menu admin ditampilkan sesuai izin; endpoint tetap memeriksa izin.

Tidak boleh ada tombol dekoratif yang tampak aktif tetapi tidak memiliki aksi.

## 6. Kebutuhan SEO dan berbagi
API publik menyediakan data untuk frontend membangun judul, deskripsi meta, URL kanonis, Open Graph, data terstruktur yang relevan, slug, status publikasi, gambar utama, teks alternatif, breadcrumb, dan relasi halaman.

## 7. Hubungan URL dengan API
Frontend mengelola rendering rute; backend menyediakan data berdasarkan slug dan filter. Contoh rancangan:
- GET /api/v1/public/pages/home
- GET /api/v1/public/destinations
- GET /api/v1/public/destinations/:slug
- GET /api/v1/public/trips
- GET /api/v1/public/trips/:slug
- GET /api/v1/public/experiences/:slug
- GET /api/v1/public/posts
- GET /api/v1/public/posts/:slug
- POST /api/v1/bookings
- POST /api/v1/bookings/:reference/payment-proofs

Path tersebut belum merupakan endpoint yang diimplementasikan. Bentuk final mengikuti keputusan arsitektur dan domain.

## 8. Kriteria penerimaan
- Semua URL publik memiliki definisi halaman dan sumber data.
- Halaman detail menggunakan slug stabil.
- Filter dan paginasi memiliki kontrak query terdokumentasi.
- Status publikasi dihormati API.
- Portal internal dan Finance berada pada satu aplikasi admin dengan kontrol izin.
- Tidak ada data privat yang bocor melalui URL atau API publik.
- Semua tindakan memiliki hasil API yang didefinisikan.
- Sitemap dan kontrak API diperbarui bersama saat rute/fitur berubah.