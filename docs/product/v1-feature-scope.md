# Cakupan V1 dan Matriks Fitur

> Status: Baseline ruang lingkup awal. Rincian teknis final ditetapkan pada perancangan arsitektur dan domain.

## 1. Tujuan dan batas

V1 berfokus pada kebutuhan inti operator wisata petualangan: publikasi informasi, katalog perjalanan, jadwal dan kapasitas, pemesanan, pembayaran, operasional perjalanan, kru, dan pencatatan keuangan dasar. Fitur tambahan tidak otomatis masuk hanya karena tersedia pada produk referensi.

Label **V1** berarti wajib tersedia untuk rilis awal; **V1 terbatas** berarti alur dasar tersedia dengan batasan; **Ditunda** berarti bukan syarat rilis awal.

## 2. Matriks fitur

| Domain | Kemampuan | Prioritas | Kriteria ringkas |
|---|---|---|---|
| Website publik | Beranda, tentang, kontak, navigasi | V1 | Konten terkelola dan terbit |
| CMS | Halaman, artikel, FAQ, galeri, tim, media | V1 | Draf/terbit, slug, metadata |
| Destinasi | Taksonomi dan detail destinasi | V1 | Terhubung ke produk perjalanan |
| Produk perjalanan | Katalog, detail, Open Trip, Private Trip | V1 | Tipe partisipasi terpisah dari kategori pengalaman |
| Pengalaman | Camping, Tektok, kategori lain | V1 | Taksonomi dapat berkembang |
| Harga | Paket, titik kumpul, biaya tambahan | V1 | Snapshot harga pada transaksi |
| Jadwal | Keberangkatan, status, kapasitas | V1 | Alokasi kuota aman dan atomik |
| Pemesanan | Pemesan tamu, peserta, referensi, status | V1 | Tidak mewajibkan akun pelanggan |
| Pembayaran | Tagihan, transfer manual, bukti, verifikasi | V1 | Status terpisah dari pemesanan |
| Notifikasi | Portal dan email | V1 terbatas | WhatsApp ditunda |
| Portal admin | Login, dashboard, menu berbasis izin | V1 | Otorisasi backend |
| Finance | Pemasukan, biaya dasar, rekap | V1 terbatas | Bukan akuntansi penuh |
| Operasional | Manifest, checklist, penyelesaian | V1 | Berdasarkan data pemesanan |
| Kru | Profil dan penugasan | V1 terbatas | Jabatan kru bukan peran aplikasi |
| Audit | Jejak tindakan sensitif | V1 | Aktor, waktu, tindakan, objek |
| Keamanan | Owner bootstrap, RBAC, sesi, MFA sensitif | V1 | Kebijakan rinci di perancangan keamanan |
| Gateway pembayaran | Pembayaran otomatis | Ditunda/opsional | Setelah penyedia dan biaya disepakati |
| Akun pelanggan | Registrasi dan riwayat mandiri | Ditunda | Guest booking cukup |
| Aplikasi native | Android/iOS | Ditunda | Website responsif dahulu |
| Marketplace | Banyak operator dalam satu instalasi | Ditunda | Tidak sesuai model instalasi |
| Rental mandiri | Inventaris dan transaksi rental | Ditunda | Perlu konfirmasi klien |
| Merchandise | Katalog dan penjualan barang | Ditunda | Bukan kebutuhan inti |
| Transportasi mandiri | Armada dan rental transportasi | Ditunda | Perlu konfirmasi klien |
| Payroll/akuntansi penuh | Buku besar, pajak, penggajian | Ditunda | Di luar Finance V1 |

## 3. Rincian batas V1

### 3.1 CMS dan publikasi
- Halaman perusahaan, kebijakan, artikel, FAQ, galeri, profil tim, navigasi, media, dan metadata SEO.
- Konten memiliki status draf dan terbit.
- API publik hanya mengembalikan konten terbit.
- Perubahan slug harus menjaga tautan lama melalui pengalihan atau pemetaan slug terdahulu.

### 3.2 Katalog, produk, dan harga
- Destinasi, produk perjalanan, tipe partisipasi, dan kategori pengalaman merupakan dimensi berbeda.
- Detail perjalanan memuat deskripsi, itinerary, fasilitas, persyaratan, informasi keselamatan, paket, jadwal, dan harga.
- Harga dapat berbeda menurut paket, titik kumpul, dan opsi tambahan.
- Perubahan harga tidak boleh mengubah snapshot harga transaksi yang sudah dibuat.

### 3.3 Pemesanan dan pembayaran
- Pemesanan tamu tanpa akun pelanggan wajib.
- Data pemesan dan setiap peserta disimpan sesuai kebutuhan operasional.
- Backend memvalidasi jadwal, kapasitas, harga, dan aturan sebelum transaksi dibuat.
- Sistem membuat referensi unik dan tagihan/instruksi pembayaran.
- Transfer manual, unggah bukti, verifikasi, penolakan, dan pencatatan refund menjadi alur awal.
- Semua keputusan pembayaran dicatat dan hanya dapat dilakukan aktor berizin.

### 3.4 Operasional dan Finance
- Daftar keberangkatan, manifest peserta, checklist persiapan, penugasan kru, dan catatan penyelesaian.
- Finance membaca fakta transaksi/pembayaran, mencatat biaya, dan menyajikan rekap periode.
- Koreksi keuangan dilakukan melalui penyesuaian yang memiliki alasan dan audit, bukan mengubah diam-diam transaksi sumber.

## 4. Kepemilikan data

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

## 5. Kriteria rilis V1
- Pengunjung dapat menemukan perjalanan, melihat detail, memilih jadwal, dan membuat pemesanan.
- Alokasi kuota aman terhadap permintaan bersamaan.
- Kode pemesanan dapat digunakan untuk pemeriksaan dengan verifikasi yang tidak membocorkan data pribadi.
- Bukti pembayaran dapat diunggah, diverifikasi, ditolak, dan ditelusuri.
- Status pemesanan dan pembayaran tetap terpisah.
- Pemesanan dikelola pada modul Pemesanan, bukan CMS.
- Finance tidak mengambil alih status domain pemesanan/pembayaran.
- Konten draf tidak muncul pada API publik.
- Tiap instalasi memiliki satu Owner awal dengan kredensial unik dan aman.
- Backup, pemulihan, migrasi, audit, dan pengujian keamanan dasar terdokumentasi.

## 6. Keputusan bisnis yang masih perlu dikonfirmasi
1. Aturan DP, pelunasan, tenggat pembayaran, dan pembatalan.
2. Private Trip memakai harga tetap atau penawaran khusus.
3. Kapasitas dihitung per peserta, per rombongan, atau kombinasi.
4. Kebijakan refund dan biaya pembatalan.
5. Kebutuhan Finance untuk kas/bank, kategori biaya, lampiran, dan ekspor.
6. Data peserta wajib dan informasi darurat yang relevan untuk keselamatan.
7. Apakah kru akan login atau hanya dicatat sebagai data penugasan.
8. Kanal notifikasi dan penyedia email.

Keputusan yang belum dikonfirmasi tidak boleh diasumsikan sebagai aturan final.