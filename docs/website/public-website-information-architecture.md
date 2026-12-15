# Sitemap dan Spesifikasi URL Website

> Status: rancangan arsitektur informasi V1 untuk frontend terpisah. Dokumen ini bukan implementasi frontend atau kontrak endpoint kanonis.
>
> **Batas V1:** UI/UX dirancang ZiroCraft dengan Tiga Dewa Adventure sebagai referensi. NUN tidak diminta menentukan sitemap, layout, atau komponen. Konten halaman dan katalog dikelola NUN melalui CMS/Catalog. CMS V1 menggunakan template/field tetap, bukan page builder. Blog/artikel publik, rental mandiri, merchandise, dan transportasi/armada mandiri bukan fitur V1. Halaman kontak menampilkan informasi dan kanal resmi NUN; formulir kontak tidak diasumsikan tersedia tanpa keputusan produk.

## 1. Pembagian aplikasi dan domain
Contoh domain untuk implementasi NUN ADVENTURE:
- Website publik: https://nunadventure.com
- Portal internal: https://admin.nunadventure.com
- Area Finance berada di dalam portal yang sama, misalnya /finance.
- API backend: https://api.nunadventure.com.

Finance adalah modul peer di dalam Admin Dashboard, bukan submenu CMS dan bukan aplikasi/subdomain terpisah pada V1. Origin di atas merupakan konfigurasi deployment NUN ADVENTURE, bukan domain yang diasumsikan sudah aktif. Rincian batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/public-admin-finance-architecture.md).

Alamat tersebut adalah contoh rancangan, bukan klaim domain sudah dimiliki atau dikonfigurasi. Website publik tidak perlu menampilkan tombol login admin. Staf mengakses portal internal secara langsung. Menu portal mengikuti izin, tetapi backend tetap memeriksa izin pada setiap endpoint. Checklist Operations hanya ON_TRIP/POST_TRIP; tidak ada PRE_TRIP readiness atau attendance/check-in.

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
| /experience/:slug | Kategori pengalaman seperti Camping/One Day Trip | Taksonomi pengalaman |
| /about | Tentang perusahaan | CMS |
| /team | Direktori Tim dan Pemandu | TeamMemberProfile published; filter kategori dan urutan CMS |
| /team/:slug | Detail profil anggota tim/pemandu | TeamMemberProfileRevision published + media publik + metadata CTA WhatsApp |
| /gallery | Galeri | Page CMS yang dipublikasikan dengan snapshot/relasi galeri tertanam; bukan endpoint Gallery mandiri |
| /contact | Kontak | Informasi dan kanal kontak resmi NUN dari CMS |
| /faq | Pertanyaan umum | CMS |
| /terms | Syarat dan ketentuan | CMS |
| /privacy | Kebijakan privasi | CMS |
| /refund | Kebijakan pembatalan/refund | CMS |
| /booking | Ringkasan atau langkah pemesanan | Pemesanan |
| /booking/success | Hasil pembuatan Booking (belum otomatis berarti CONFIRMED) | Pemesanan |
| /booking/check | Pemeriksaan status pemesanan | Pemesanan dan verifikasi |
| /booking/:reference | Ringkasan Booking dan pembayaran | `PublicBookingAccessGrant` cookie; reference hanya locator |
| /private-trip/request | Pengajuan Private Trip | PrivateTripRequest; akses browser context dibuat sebelum pengiriman |
| /private-trip/request/:requestReference | Status Request dan penawaran | Request-scoped access grant; reference hanya locator |
| /private-trip/offer/:offerCode | Detail Offer, terima atau tolak | Offer access grant; `offerCode` hanya locator, bukan credential |

Rute /booking/:reference dirancang memakai `PublicBookingAccessGrant` cookie yang terikat pada satu Booking; persistence grant tersedia pada `main` melalui M2A, tetapi cookie issuance/rotation, public read/payment routes, expiry/revocation, security, dan E2E belum lengkap. Reference hanya locator dan bukan credential. Halaman pemeriksaan status menampilkan Booking lifecycle dan status pembayaran agregat secara terpisah; pembayaran tidak dirinci per peserta. Rute Private Trip di atas merupakan target UI; persistence `PublicPrivateTripRequestAccessGrant` juga tersedia pada `main` melalui M2A, tetapi cookie/route runtime untuk public Request/Offer read, accept/decline, expiry/revocation, security, dan E2E masih harus diselesaikan sebelum UI diaktifkan. Cookie/context hanya berlaku pada browser yang mengajukan Request; kehilangan akses ditangani melalui kanal resmi NUN, bukan OTP atau magic link.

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
| /cms/media | CMS | Media |
| /cms/navigation | CMS | Navigasi |
| /cms/team-members | CMS | Direktori profil Tim/Pemandu: draft, media, detail, preview terotorisasi, publikasi, arsip, kategori, dan urutan |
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
API publik menyediakan data untuk frontend membangun judul, deskripsi meta, URL kanonis, Open Graph, data terstruktur yang relevan, slug, status publikasi, gambar utama, teks alternatif, breadcrumb, dan relasi halaman. Fitur artikel/blog publik tidak termasuk V1.

## 7. Hubungan URL dengan API
Frontend mengelola rendering rute; backend menyediakan data berdasarkan slug dan filter. Contoh rancangan:
Gunakan endpoint kanonis yang sudah ditetapkan pada [Kontrak API CMS/Catalog/Scheduling](../api/api-contracts-cms-catalog-scheduling-v1.md) dan [Kontrak API Booking/Payment](../api/api-contracts-booking-payment-v1.md). Contoh kelompok endpoint meliputi `GET /public/site`, `GET /public/pages/{slug}`, `GET /public/destinations`, `GET /public/travel-products`, `GET /public/departures`, `POST /public/checkout/contexts`, `POST /public/bookings`, dan route payment yang terikat pada Booking. Jangan menggunakan route artikel/blog atau route lama yang tidak tercantum dalam kontrak kanonis.

Path yang tercantum dalam kontrak API merupakan rancangan; keberadaan dokumen tidak membuktikan endpoint runtime sudah diimplementasikan.

## 8. Kriteria penerimaan
- Semua URL publik memiliki definisi halaman dan sumber data.
- Halaman detail menggunakan slug stabil, termasuk detail profil Tim/Pemandu.
- Direktori Tim/Pemandu hanya menyajikan profil ACTIVE + PUBLISHED; halaman detail tidak membocorkan draft atau data pribadi.
- CTA profil hanya merender URL `cta` hasil komputasi server dari published profile dan published SiteConfiguration; jika kontak resmi tidak tersedia, CTA disembunyikan. CTA tidak membuat Booking atau penugasan kru.
- Preview Admin profil menggunakan permission `cms.team_member.preview`, pemeriksaan scope revision, dan `Cache-Control: no-store`; tidak ada preview publik/shareable.
- Filter dan paginasi memiliki kontrak query terdokumentasi.
- Status publikasi dihormati API.
- Portal internal dan Finance berada pada satu aplikasi admin dengan kontrol izin.
- Tidak ada data privat yang bocor melalui URL atau API publik.
- Semua tindakan memiliki hasil API yang didefinisikan.
- Sitemap dan kontrak API diperbarui bersama saat rute/fitur berubah.