# Kebutuhan API dan Integrasi

> Status: Kebutuhan API tingkat produk. Daftar operasi, kontrak request/response, permission, idempotency, dan error lintas domain dirinci pada [Kontrak API V1](./api-contracts-v1.md). Dokumen ini tetap menjadi sumber kebutuhan dan prinsip; endpoint yang berstatus rancangan tidak boleh dianggap telah diimplementasikan.

## 1. Tujuan
Backend adalah sumber kebenaran data, aturan bisnis, otorisasi, status, dan kapasitas. Website publik serta portal admin merupakan aplikasi frontend terpisah yang mengonsumsi API. Kontrak harus memungkinkan frontend dibangun tanpa menebak struktur data.

## 2. Konsumen API

Untuk deployment NUN ADVENTURE, origin target adalah website publik `https://nunadventure.com`, Admin Dashboard `https://admin.nunadventure.com`, dan API `https://api.nunadventure.com`. Domain/origin merupakan konfigurasi per instalasi klien, bukan nilai hardcode pada ZiroCraft Core. Website publik dan Admin Dashboard adalah frontend terpisah yang menggunakan API dengan kontrak akses berbeda. Finance merupakan modul domain di dalam Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1 dan bukan bagian dari CMS. Detail topologi dan batas akses ada pada [arsitektur website publik, admin, dan Finance](../architecture/public-admin-finance-architecture.md).
| Konsumen | Kebutuhan |
|---|---|
| Website publik | Konten terbit, katalog, detail, jadwal, ketersediaan, pemesanan tamu, unggah bukti, pemeriksaan status |
| Portal admin | Autentikasi, dashboard, katalog, jadwal, pemesanan, pembayaran, operasional, kru, Finance, CMS |
| Layanan email | Pemberitahuan berdasarkan kejadian |
| Penyimpanan media | Berkas publik dan privat dengan kontrol akses |
| Penyedia pembayaran | Integrasi opsional setelah penyedia dan alurnya disepakati |

## 3. Prinsip API
1. Versi awal menggunakan prefix /api/v1.
2. Format utama JSON UTF-8.
3. Tanggal/waktu memakai ISO 8601 dan zona waktu bisnis ditetapkan eksplisit.
4. Uang memakai representasi desimal aman dan kode mata uang; hindari floating point.
5. Daftar data mendukung paginasi dan batas ukuran halaman.
6. Filter dan pengurutan hanya menerima parameter yang diizinkan.
7. Kesalahan memiliki bentuk konsisten dan tidak membocorkan detail internal.
8. Setiap permintaan memiliki request/correlation ID.
9. Mutasi kritis mendukung idempotensi atau perlindungan terhadap permintaan berulang.
10. Kontrak didokumentasikan dengan OpenAPI dan contoh request/response.
11. Perubahan kompatibel ditambahkan terkendali; perubahan pemutus kompatibilitas memerlukan strategi versi/migrasi.
12. API publik tidak mengekspos data pribadi peserta, data internal, konten draf, atau rahasia.

## 4. Kelompok kemampuan endpoint

Nama kelompok di bawah bukan janji bahwa seluruh path sudah final.

### Publik dan CMS
- Membaca navigasi, halaman statis, FAQ, galeri, dan metadata SEO yang telah terbit. Konten profil/tim, bila diperlukan, dikelola melalui field pada template Page; Article bukan bagian CMS V1.
- Membaca daftar/detail destinasi dan perjalanan berdasarkan slug.
- Membaca kategori pengalaman dan jadwal tersedia.
- Mengirim formulir kontak bila diaktifkan.
- Mengunggah bukti pembayaran melalui mekanisme aman.

### Katalog, harga, dan jadwal
- Mengelola destinasi, produk, kategori pengalaman, fasilitas, persyaratan, dan itinerary.
- Mengelola paket dan aturan harga.
- Mengelola jadwal, kapasitas, status keberangkatan, dan titik kumpul.
- Memeriksa ketersediaan tanpa menganggap pemeriksaan awal sebagai reservasi permanen.

### Pemesanan
- Membuat pemesanan tamu.
- Membaca ringkasan pemesanan melalui verifikasi aman.
- Mengelola peserta, pembatalan, dan pengecualian.
- Mengakses daftar pemesanan melalui portal admin sesuai izin.
- Mengalokasikan/melepas kapasitas hanya melalui operasi resmi.

### Pembayaran
- Membaca tagihan dan instruksi pembayaran.
- Mengirim bukti pembayaran.
- Memeriksa bukti dan mencatat keputusan verifikasi.
- Mencatat pembayaran sebagian, pelunasan, penolakan, dan refund sesuai kebijakan.
- Menyediakan fakta pembayaran untuk dikonsumsi Finance.

### Operasional dan kru
- Membaca Departure dan manifest peserta sesuai izin. Kehadiran fisik dan koordinasi peserta tetap proses operasional NUN di luar Core.
- Mengelola TripExecution, checklist ON_TRIP/POST_TRIP, catatan operasional, CrewProfile, dan roster kru sederhana per Departure. Panduan packing peserta tetap konten editorial CMS; tidak ada PRE_TRIP readiness workflow atau planned-crew confirmation/handoff.

### Finance
- Membaca ringkasan transaksi/pembayaran yang diakui.
- Membuat dan mengubah entri biaya sesuai izin.
- Membaca laporan per periode/kategori.
- Membuat penyesuaian dengan alasan dan audit.
- Melakukan rekonsiliasi sesuai permission.
- Tidak mengubah status pemesanan, keputusan verifikasi, atau fakta pembayaran secara langsung.
- Permission Finance terpisah dari permission CMS; hak mengelola konten tidak memberikan akses Finance secara implisit.

### Identitas, administrasi, dan audit
- Login, logout, pengelolaan sesi, dan identitas pengguna.
- Pengelolaan pengguna, peran, dan izin.
- Aktivasi awal Owner.
- MFA untuk tindakan sensitif.
- Membaca audit dan mengelola konfigurasi sesuai kewenangan.

## 5. Spesifikasi minimum setiap operasi
Setiap endpoint harus mendokumentasikan:
- Metode dan path.
- Tujuan serta aktor yang diizinkan.
- Path, query, dan header.
- Skema body serta field wajib/opsional.
- Validasi dan kebijakan bisnis.
- Prasyarat status.
- Contoh respons berhasil dan kesalahan.
- Efek samping dan batas transaksi.
- Idempotensi dan perilaku konkurensi.
- Keamanan, data pribadi, dan audit.

Contoh request dan response Booking yang bersifat otoritatif berada pada [Kontrak API Detail Booking, Private Trip, Payment, Cancellation, dan Refund](./api-contracts-booking-payment-v1.md). Gunakan nama resource dan field dari kontrak tersebut; jangan mempertahankan contoh konseptual lama sebagai kontrak alternatif.

## 6. Standar kesalahan
Kategori minimum:
- Validasi tidak sah.
- Tidak terautentikasi.
- Tidak memiliki izin.
- Sumber daya tidak ditemukan/tidak dipublikasikan.
- Konflik status.
- Kapasitas tidak mencukupi.
- Idempotency key dipakai ulang dengan isi berbeda.
- Batas permintaan terlampaui.
- Berkas tidak didukung atau terlalu besar.
- Kegagalan internal.

Respons memuat kode mesin stabil, pesan aman, detail field bila relevan, dan request ID. Jangan mengembalikan stack trace, query, rahasia, atau data pribadi yang tidak perlu.

## 7. Keamanan API
- Semua endpoint admin memerlukan autentikasi dan pemeriksaan izin backend.
- Endpoint publik menerapkan validasi, pembatasan laju, dan proteksi penyalahgunaan.
- Pemeriksaan status pesanan tidak boleh mengandalkan kode yang mudah ditebak sebagai satu-satunya rahasia.
- Bukti pembayaran disimpan privat, diperiksa tipe/ukuran, diberi nama aman, dan tidak disajikan sebagai berkas publik.
- Kebijakan cookie/sesi, CORS, CSRF, token, rotasi rahasia, dan MFA ditetapkan pada desain keamanan.
- Audit tidak menyimpan kata sandi, token, atau rahasia.
- Data peserta dibatasi sesuai kebutuhan dan kebijakan retensi.

## 8. Integrasi
- Frontend hanya mengakses API, bukan basis data.
- Notifikasi dipicu setelah kejadian domain berhasil dikomit.
- Gangguan email tidak membatalkan pemesanan yang sudah tersimpan.
- Webhook pembayaran harus memverifikasi tanda tangan, memeriksa sumber, menerapkan idempotensi, dan mencatat referensi penyedia.
- Finance mengonsumsi fakta pembayaran otoritatif.
- Integrasi eksternal memiliki timeout, retry aman, pencatatan kegagalan, dan pengelolaan rahasia.

## 9. Artefak kontrak dan implementasi
1. [Kontrak API V1](./api-contracts-v1.md) menetapkan katalog endpoint, aktor/permission, request/response inti, error, dan idempotency lintas domain.
2. OpenAPI machine-readable harus dibuat dari kontrak tersebut dan dijaga sinkron dengan controller/DTO aktual.
3. Matriks endpoint terhadap role/permission harus diverifikasi terhadap permission catalog dan authorization tests.
4. Contoh payload sukses/gagal, kamus data, aturan validasi, event/outbox, autentikasi frontend, unggah/akses media, versi, dan contract tests harus dilengkapi pada implementasi masing-masing domain.
5. [Kontrak autentikasi dan otorisasi Admin API](./authentication-and-authorization.md) menjadi kontrak khusus identity/session; status implementasinya tetap mengikuti branch `main`, bukan PR terbuka.

## 10. Kriteria penerimaan
Frontend tidak menebak field, status, error, atau izin. Setiap endpoint yang diserahkan memiliki kontrak, contoh, aturan otorisasi, dan pengujian yang dapat dijalankan.

## Keselarasan kebijakan peserta dan pembayaran

Checkout Booking diselesaikan melalui website publik NUN. Form checkout mengumpulkan Data Pemesan dan satu form untuk setiap peserta dalam sesi yang sama; request Booking membawa `participantCount` dan `participants[]`, dengan satu object peserta yang divalidasi secara independen untuk setiap orang. Website tidak menerbitkan tautan participant intake, token, OTP, atau undangan untuk diterbitkan ulang secara terpisah. Field wajib tercatat pada [Daftar Keputusan Klien](../business/client-decisions-and-open-items.md).

Pembayaran mendukung FULL 100% atau satu pembayaran DP awal dengan pilihan tetap 50%, 60%, atau 70% dari total Booking, lalu satu pembayaran akhir untuk seluruh sisa tagihan; seluruh produk Open Trip dan Private Trip mendukung DP. Pembayaran diagregasi pada tingkat Booking melalui satu PaymentObligation untuk setiap Booking: sistem mencatat total tagihan, total dana yang diakui telah diterima, dan sisa tagihan, tanpa menetapkan pembayaran atau status pembayaran kepada masing-masing peserta. Pengaturan pengumpulan atau pembagian pembayaran rombongan berada di luar cakupan sistem. Tenggat pelunasan adalah H-3. Metode yang ditargetkan adalah QRIS, Virtual Account, dan e-Wallet, bergantung pada integrasi provider yang benar-benar dipilih. Rekonsiliasi manual oleh Admin diperbolehkan setelah verifikasi independen pada catatan bank/provider. Booking menjadi CONFIRMED setelah pembayaran DP awal agregat sebesar 50%, 60%, atau 70%, atau FULL 100%, berhasil diverifikasi; pemicu ini dikendalikan sistem. Masa berlaku instruksi pembayaran awal FULL/DEPOSIT (15 menit sejak berhasil diterbitkan) dan rekonsiliasi pembayaran terlambat telah dikonfirmasi serta ditetapkan pada kontrak API Booking/Payment kanonis. Kebijakan peserta yang masih terbuka mencakup pembatalan/refund peserta, konsekuensi akhir H-3 bagi peserta yang masih dapat dihubungi, dan gate kebijakan refund yang ditampilkan saat checkout; masa berlaku instruksi BALANCE berikutnya tidak boleh disimpulkan dari aturan awal 15 menit.


> **Deprecation/contract correction:** contoh request lama yang hanya mengirim `participantCount` lalu membuat token-intake slots sudah tidak berlaku. Gunakan `participants[]` pada checkout website, satu object per peserta. Satu Booker boleh mengisi seluruh object dan memberikan satu Booker-level attestation pada checkout; tidak ada konfirmasi individual peserta. Jangan mengimplementasikan participant invitation link, token, OTP, atau endpoint intake terpisah.
