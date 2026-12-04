# 05 — Audit Produk Referensi: Tiga Dewa Adventure

> Status: Audit awal dari halaman publik yang pernah ditinjau dan hasil penelusuran yang tersedia. Bukan audit menyeluruh seluruh transaksi atau dashboard internal.  
> Situs: https://tigadewaadventure.id/

## 1. Tujuan
Tiga Dewa Adventure digunakan sebagai referensi struktur informasi, katalog, detail perjalanan, navigasi, dan pola pemesanan. NUN ADVENTURE tidak menyalin identitas merek, visual, konten, atau fitur yang tidak dibutuhkan.

## 2. Cakupan publik yang teramati
Kelompok navigasi/halaman yang ditemukan pada penelusuran sebelumnya:
- Trip
- Rental
- Merchandise
- Transportasi
- Blog
- Our Team
- About
- Gallery
- Collaboration
- Contact
- FAQ
- Terms, Privacy, dan Refund

Katalog perjalanan memperlihatkan pola filter seperti kategori, destinasi, hari kerja/akhir pekan, bulan, dan tingkat kesulitan.

Contoh halaman detail yang pernah ditinjau:
- /trip/ungaran — beberapa paket, harga berdasarkan titik kumpul, itinerary, dan kebutuhan perlengkapan.
- /trip/cikuray-via-pemancar — pilihan paket, titik kumpul, opsi tambahan, porter, dan penyewaan.
- /trip/raung-via-kalibaru — informasi pendakian teknis serta pilihan layanan.
- /trip/merbabu-multi-jalur — beberapa jalur, paket, dan titik kumpul.

Pola lain yang teramati dari penelusuran:
- Rental memiliki tanggal pengambilan/pengembalian, durasi, ketersediaan inventaris, keranjang, dan checkout.
- Merchandise memiliki katalog produk dan keranjang.
- Transportasi menawarkan armada dengan pengemudi dan pilihan tarif.
- Pemeriksaan pesanan menggunakan kode pemesanan dan nomor telepon.
- Profil tim menampilkan fungsi seperti Guide, Assistant, Porter, dokumentasi, dan Admin.
- Artikel blog membahas perbedaan Open Trip dan Private Trip serta perbandingan jenis perjalanan.

## 3. Pola yang relevan bagi ZiroCraft Core

| Pola referensi | Nilai | Penerapan yang disarankan |
|---|---|---|
| Navigasi dengan kategori jelas | Pengunjung memahami pilihan | Navigasi sesuai layanan klien |
| Katalog dan filter trip | Mempercepat pencarian | Filter destinasi, tipe, pengalaman, tanggal, kesulitan |
| Detail perjalanan informatif | Membantu keputusan | Struktur detail konsisten |
| Paket dan titik kumpul | Harga/layanan bervariasi | Model harga terstruktur |
| Itinerary dan persyaratan | Mengurangi ketidakjelasan | Blok itinerary, fasilitas, perlengkapan, keselamatan |
| Opsi tambahan | Menampung kebutuhan tambahan | Add-on dengan harga dan ketersediaan jelas |
| Pemeriksaan pesanan | Membantu pelanggan | Pencarian aman dengan verifikasi tambahan |
| Profil kru | Membangun kepercayaan | Pisahkan profil publik dari data penugasan |
| FAQ dan kebijakan | Mengurangi pertanyaan berulang | CMS mendukung FAQ, refund, dan syarat |

## 4. Fitur yang tidak boleh disalin otomatis
Rental, merchandise, dan transportasi mandiri adalah lini bisnis terpisah. Keberadaannya di situs referensi tidak membuktikan NUN ADVENTURE memerlukannya. Fitur tersebut tetap di luar V1 sampai kebutuhan, pemilik domain, inventaris, pembayaran, dan operasional dikonfirmasi.

Nama menu, teks, foto, desain, identitas, dan materi situs referensi tidak boleh disalin. Yang dipelajari adalah pola dan prinsip pengalaman pengguna.

## 5. Batas verifikasi
- Halaman login admin yang diketahui: https://tigadewaadventure.id/admin/login?next=%2Fadmin
- Keberadaan halaman login tidak berarti dashboard internal telah diakses. Tidak ada klaim audit area admin terautentikasi.
- Sebagian halaman JavaScript dapat menampilkan placeholder pada alat penelusuran.
- Checkout, pembayaran, notifikasi email/WhatsApp, refund, dan pembaruan status belum seluruhnya diuji dari awal hingga akhir.
- Temuan ini merupakan observasi publik dari penelusuran sebelumnya, bukan pengujian penetrasi atau verifikasi backend.

## 6. Rencana audit lanjutan
Jika akses dan lingkungan pengujian yang sah tersedia:
1. Periksa seluruh item navigasi dan halaman publik.
2. Bandingkan variasi halaman detail dan paket.
3. Uji filter, pencarian, paginasi, dan perilaku URL.
4. Telusuri pemesanan dari pemilihan jadwal hingga konfirmasi.
5. Uji kondisi kuota habis dan perubahan jadwal.
6. Periksa pencarian status dan perlindungan data.
7. Tinjau responsivitas dan aksesibilitas.
8. Audit dashboard internal hanya dengan akun dan izin yang diberikan secara sah.

## 7. Kesimpulan
Pola paling bernilai untuk V1 adalah katalog perjalanan terstruktur, detail produk informatif, paket/titik kumpul, itinerary, persyaratan, opsi tambahan, FAQ, profil tim, dan pemeriksaan status pemesanan. Fitur lini bisnis lain dipilih berdasarkan kebutuhan klien, bukan karena tersedia pada situs referensi.