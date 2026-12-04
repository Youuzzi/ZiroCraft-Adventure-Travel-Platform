# Spesifikasi Alur Bisnis

> Status: Spesifikasi bisnis awal. State machine dan rincian domain final diselesaikan pada perancangan domain.

## 1. Prinsip alur
- Setiap proses memiliki aktor, prasyarat, hasil, dan kondisi gagal.
- Status pemesanan berbeda dari status pembayaran.
- Jadwal memiliki kapasitas; pemesanan mengalokasikan kapasitas melalui operasi atomik.
- Tindakan penting dicatat pada audit.
- Frontend mengatur pengalaman pengguna, tetapi backend memvalidasi aturan dan izin.

## 2. Penjelajahan katalog publik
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
3. Pemesan mengisi kontak dan data seluruh peserta.
4. Backend memvalidasi produk, jadwal, harga, jumlah peserta, dan kapasitas.
5. Dalam satu transaksi basis data, backend mengalokasikan kuota secara atomik, membuat pemesanan, menyimpan peserta, dan menyimpan snapshot harga.
6. Sistem membuat kode pemesanan unik dan tagihan/instruksi pembayaran.
7. Tenggat pembayaran diterapkan bila kebijakan bisnis mengaturnya.
8. Pemesan menerima ringkasan dan instruksi pembayaran.
9. Pemesanan terlihat pada modul Pemesanan portal admin.

Jika transaksi gagal, semua perubahan harus dibatalkan. Jika kuota sudah berubah sebelum komit, permintaan ditolak dan pemesan diminta memilih ulang. Tidak boleh terjadi kelebihan kapasitas.

## 4. Pemesanan Private Trip
1. Pengunjung memilih Private Trip dan tujuan/produk.
2. Pengunjung mengirim tanggal/rentang tanggal, jumlah rombongan, kebutuhan, dan kontak.
3. Backend memvalidasi dan mencatat permintaan.
4. Petugas berwenang meninjau kebutuhan.
5. Jika diperlukan, petugas membuat penawaran harga dengan masa berlaku dan ketentuan.
6. Pemesan menyetujui atau menolak penawaran.
7. Setelah disetujui, sistem membuat pemesanan resmi dengan jadwal, kapasitas, dan snapshot harga.
8. Pembayaran mengikuti ketentuan penawaran.

Keputusan harga tetap atau penawaran khusus harus dikonfirmasi sebelum desain domain final.

## 5. Pembayaran transfer manual
1. Pemesan membuka instruksi pembayaran.
2. Pemesan melakukan transfer di luar sistem.
3. Pemesan mengirim referensi dan bukti pembayaran.
4. Backend memvalidasi format, ukuran, kepemilikan pemesanan, dan status yang masih dapat menerima bukti.
5. Sistem mencatat pembayaran menunggu verifikasi.
6. Petugas berizin memeriksa nominal, tanggal, rekening tujuan, dan bukti.
7. Petugas menyetujui atau menolak dengan alasan.
8. Sistem memperbarui fakta pembayaran dan menjalankan transisi pemesanan yang sah sesuai kebijakan.
9. Pemesan menerima pemberitahuan.
10. Finance membaca fakta pembayaran untuk rekonsiliasi.

Verifikasi tidak boleh dilakukan melalui perubahan basis data manual. Keputusan mencatat aktor, waktu, nominal, referensi, dan alasan.

## 6. Pembatalan dan kedaluwarsa
- Pembatalan mengikuti kebijakan produk atau penawaran.
- Sistem memeriksa pembayaran yang telah diterima serta kewajiban refund/biaya pembatalan.
- Pelepasan kuota hanya melalui transisi resmi dan tercatat.
- Pemesanan dapat kedaluwarsa setelah tenggat bila kebijakan mengaktifkannya.
- Proses kedaluwarsa harus idempoten agar pengulangan tidak menggandakan pelepasan kapasitas.
- Pembayaran yang masuk setelah kedaluwarsa harus masuk proses pengecualian/review, bukan otomatis mengonfirmasi pemesanan.

## 7. Operasional perjalanan
1. Jadwal yang memenuhi syarat ditampilkan dalam daftar keberangkatan.
2. Operations meninjau peserta dan status pembayaran sesuai kebijakan.
3. Operations menyiapkan manifest dan checklist.
4. Petugas menugaskan kru, misalnya Guide, Assistant, Porter, atau dokumentasi.
5. Kru menerima informasi yang relevan dengan tugasnya.
6. Perubahan jadwal, peserta, dan penugasan dicatat.
7. Setelah perjalanan, petugas mencatat penyelesaian dan catatan operasional relevan.
8. Penyelesaian perjalanan tidak mengubah fakta pembayaran secara implisit.

## 8. Pengelolaan konten
1. Content Editor membuat atau mengubah halaman, artikel, FAQ, galeri, profil tim, atau media.
2. Backend memvalidasi format, slug, relasi, dan izin.
3. Konten disimpan sebagai draf.
4. Pengguna dengan izin publikasi menerbitkan konten.
5. API publik hanya menampilkan versi terbit.
6. Perubahan slug mengikuti kebijakan pengalihan.
7. Publikasi, penghapusan, dan perubahan penting dicatat pada audit.

## 9. Finance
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

## 11. Kandidat status awal

Status berikut adalah kandidat konseptual, bukan enum final.

### Pemesanan
- PENDING_PAYMENT — menunggu pembayaran.
- CONFIRMED — memenuhi syarat konfirmasi.
- CANCELLED — dibatalkan melalui proses resmi.
- EXPIRED — melewati masa berlaku.
- COMPLETED — perjalanan selesai.

### Pembayaran
- UNPAID — belum ada pembayaran yang diakui.
- PENDING_VERIFICATION — bukti menunggu pemeriksaan.
- PARTIALLY_PAID — pembayaran sebagian diakui.
- PAID — kewajiban pembayaran terpenuhi.
- REJECTED — bukti/klaim ditolak.
- REFUNDED — dana dikembalikan melalui proses resmi.

Status final, transisi, DP/pelunasan, refund, dan pembayaran terlambat diputuskan pada desain domain.

## 12. Skenario pengecualian wajib diuji
- Dua pengunjung memesan kuota terakhir secara bersamaan.
- Permintaan pemesanan dikirim berulang kali.
- Bukti diunggah setelah pemesanan kedaluwarsa.
- Bukti ditolak lalu diunggah ulang.
- Nominal kurang atau lebih dari tagihan.
- Admin mencoba verifikasi tanpa izin.
- Harga berubah setelah pemesanan dibuat.
- Jadwal dibatalkan ketika sudah memiliki peserta.
- Pengguna dinonaktifkan saat sesi masih aktif.
- Konten draf diminta melalui API publik.
- Proses kedaluwarsa/notifikasi berjalan berulang.

Setiap alur akan memiliki diagram transisi dan pengujian jalur berhasil, validasi gagal, konflik bersamaan, otorisasi, dan pengulangan permintaan.