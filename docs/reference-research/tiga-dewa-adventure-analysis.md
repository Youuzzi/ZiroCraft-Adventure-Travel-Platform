# Audit Produk Referensi: Tiga Dewa Adventure

> Tanggal peninjauan: 4 Desember 2026  
> Situs: https://tigadewaadventure.id/  
> Status: Peninjauan halaman publik dan struktur navigasi. Bukan audit backend, pengujian transaksi menyeluruh, atau audit dashboard internal.

## 1. Tujuan dan metode
Tiga Dewa Adventure digunakan sebagai referensi kematangan struktur informasi, katalog, detail perjalanan, navigasi, dan alur layanan operator wisata. Peninjauan dilakukan melalui beranda, tautan navigasi publik, halaman kategori, beberapa detail trip, keranjang rental/merchandise, halaman cek pesanan, tim, tentang/FAQ, dan halaman kebijakan.

NUN ADVENTURE tidak menyalin identitas merek, desain, foto, teks, atau fitur yang tidak dibutuhkan. Yang diambil adalah pola produk dan pelajaran arsitektur.

**Batas penggunaan referensi:** Tiga Dewa Adventure merupakan acuan UI/UX, kualitas struktur informasi, pola navigasi, dan presentasi katalog/detail perjalanan. ZiroCraft bertanggung jawab merancang tampilan dan pengalaman pengguna NUN berdasarkan acuan tersebut serta identitas merek NUN. NUN tidak diminta menentukan sitemap, layout, komponen, atau desain sistem. Fitur yang terlihat pada situs referensi (misalnya rental, merchandise, atau layanan lain) bukan otomatis bagian produk NUN; cakupan V1 tetap mengikuti [Cakupan Fitur V1](../product/product-vision-and-requirements.md) dan keputusan bisnis yang sudah ditetapkan.

## 2. Peta navigasi publik yang ditemukan
Navigasi utama yang terlihat:
- Trip — /trip
- Rental — /rental
- Merchandise — /merchandise
- Transportasi — /transportasi
- Blog — /blog
- Our Team — /our-team
- About — /about
- Cek Pesanan — /cek-booking
- Gallery — /gallery
- Kolaborasi — /kolaborasi
- Kontak — tautan footer
- Syarat & Ketentuan — /terms
- Kebijakan Privasi — /privacy
- Kebijakan Refund — /refund

Beranda juga memuat area trip pilihan, kategori trip, keunggulan layanan, testimoni, layanan tambahan, jurnal, kolaborasi, dan ajakan menghubungi WhatsApp.

## 3. Katalog dan detail perjalanan
Halaman katalog /trip menampilkan pencarian nama/lokasi dan filter. Hasil penelusuran halaman publik mengindikasikan 17 trip aktif dengan paginasi dua halaman. Filter yang ditampilkan pada hasil penelusuran meliputi kategori, destinasi, weekday/weekend, bulan, dan tingkat kesulitan.

Contoh halaman detail yang ditinjau:
- /trip/ungaran — beberapa pilihan paket, harga per titik kumpul, itinerary, perlengkapan, dan pilihan add-on.
- /trip/cikuray-via-pemancar — paket Hemat/Full Inclusive, daftar fasilitas per paket, harga per meeting point, itinerary, add-on asuransi/kaos, serta opsi porter dan rental alat.
- /trip/raung-via-kalibaru — harga dan itinerary berbeda berdasarkan titik awal, termasuk variasi perjalanan dari Jakarta, stasiun, atau basecamp.
- /trip/argopuro-lintas-baderan-bremi — perjalanan multi-hari, tingkat kesulitan, deskripsi rute, dan pilihan paket.
- /trip/sumbing-via-garung dan /trip/sindoro-via-kledung — beberapa paket dan beberapa meeting point.

Pola detail yang penting:
1. Tipe trip dan durasi ditampilkan di bagian awal.
2. Informasi lokasi, tingkat kesulitan, dan deskripsi pengalaman mendahului keputusan pembelian.
3. Paket memiliki nama, ringkasan, harga awal, dan daftar fasilitas.
4. Harga dapat berubah menurut meeting point dan paket.
5. Itinerary dapat berbeda menurut titik keberangkatan.
6. Ada perlengkapan wajib dan catatan keselamatan.
7. Add-on dapat berupa asuransi, merchandise, atau layanan tambahan.
8. Pemesan memilih paket, meeting point, tanggal, jumlah peserta, dan add-on sebelum melihat total.

**Implikasi Core:** harga tidak cukup disimpan sebagai satu angka pada produk. Perlu struktur paket, titik kumpul, variasi itinerary, add-on, aturan kuantitas, dan snapshot harga pada transaksi. Jadwal yang belum dibuka juga harus dibedakan dari jadwal yang penuh atau tidak tersedia.

## 4. Lini bisnis lain
### Rental — /rental
Halaman menampilkan pemilihan tanggal pickup dan return, durasi sewa, pengecekan stok, lokasi pickup yang dipilih saat checkout, serta tautan keranjang. Keranjang kosong memiliki halaman tersendiri di /rental/cart.

### Merchandise — /merchandise
Halaman menampilkan katalog merchandise, kategori, dan keranjang. Keranjang berada di /merchandise/cart.

### Transportasi — /transportasi
Halaman menjelaskan penyewaan armada dengan pengemudi, pemilihan kendaraan dan tujuan, tarif pulang-pergi, serta opsi DP atau pembayaran lunas.

Ketiga lini tersebut memperlihatkan bahwa satu operator dapat memiliki beberapa jenis transaksi. Namun, fitur ini **tidak otomatis masuk V1 NUN ADVENTURE**. Rental, barang, dan transportasi memiliki domain inventaris, harga, ketersediaan, pemenuhan, dan refund tersendiri. Masukkan hanya jika kebutuhan klien dikonfirmasi.

## 5. Cek pesanan dan pengalaman pelanggan
Halaman /cek-booking menerima kode dan nomor HP pemesan. Kode memiliki awalan berbeda untuk:
- TDA — trip booking
- MRC — merchandise
- RNT — rental
- TRP — transportasi

Situs menjelaskan bahwa sistem mendeteksi jenis pesanan dari kode. Halaman juga menyediakan tautan bantuan WhatsApp dan FAQ.

**Pelajaran:** satu portal pemeriksaan pesanan dapat menjadi pintu masuk pelanggan, tetapi domain transaksi harus tetap terpisah. Untuk Core NUN ADVENTURE V1, pemeriksaan kode harus menggunakan verifikasi tambahan, pembatasan percobaan, dan respons yang tidak membocorkan data pribadi. Jangan menjadikan nomor referensi yang mudah ditebak sebagai satu-satunya rahasia.

## 6. Tim, konten, dan kepercayaan
- /our-team menampilkan kategori Guide, Asisten, Porter, Dokumenter, dan Admin, disertai area statistik tim/perjalanan.
- /blog memiliki pengelompokan jurnal, pencarian artikel, dan kategori.
- /gallery menampilkan dokumentasi perjalanan.
- /kolaborasi menampilkan partner, klien, dan figur publik.
- /about memuat cerita perusahaan, FAQ, dan formulir pesan dengan nama, nomor HP/WhatsApp, email, topik, dan pesan.
- Beranda menonjolkan sertifikasi guide, pengalaman, ulasan, asuransi opsional, serta ajakan WhatsApp.

**Pelajaran:** profil kru publik, kru yang ditugaskan ke perjalanan, dan akun staf internal adalah tiga kebutuhan berbeda. CMS perlu mendukung konten kepercayaan seperti cerita perusahaan, FAQ, galeri, testimoni, kolaborasi, dan profil tim tanpa membuka data operasional sensitif.

## 7. Kebijakan dan legal
Tautan publik tersedia untuk /terms, /privacy, dan /refund. Pada peninjauan, halaman-halaman tersebut berhasil dibuka tetapi konten utamanya tidak terbaca secara memadai pada hasil halaman yang tersedia. Karena itu audit ini hanya mencatat keberadaan rute, bukan isi atau aturan kebijakan mereka.

## 8. Batas verifikasi dan hal yang belum diuji
- Halaman login admin yang diketahui: https://tigadewaadventure.id/admin/login?next=%2Fadmin. Dashboard internal tidak diakses; tidak ada klaim bahwa area terautentikasi telah diaudit.
- Beberapa halaman yang memuat data dinamis menampilkan status seperti “Memuat katalog...” atau “Loading trip detail...” pada pembacaan halaman. Hasil indeks halaman lain memberi detail konten, tetapi interaksi dinamis tidak dapat dianggap sudah diuji.
- Keranjang rental dan merchandise dapat dibuka, tetapi hanya keadaan keranjang kosong yang diamati. Checkout penuh belum diuji.
- Pengiriman formulir kontak, pembayaran, notifikasi email/WhatsApp, refund, dan pembaruan status transaksi belum diuji dari awal hingga akhir.
- Peninjauan ini bukan pengujian penetrasi, audit keamanan, atau verifikasi backend.

## 9. Rekomendasi yang diterapkan pada rancangan NUN ADVENTURE
1. Prioritaskan katalog trip, detail trip kaya informasi, paket, meeting point, itinerary, persyaratan, add-on, jadwal, dan pemesanan.
2. Pisahkan model Open Trip/Private Trip dari kategori pengalaman seperti Camping dan format perjalanan satu hari.
3. Jadikan harga, jadwal, kapasitas, pemesanan, dan pembayaran domain yang berbeda dengan kontrak jelas.
4. Sediakan halaman cek pemesanan yang aman dan tidak mengungkap data pribadi.
5. Sediakan CMS untuk FAQ, galeri, profil tim, kebijakan, dan konten kepercayaan; artikel/blog publik tetap di luar scope V1 NUN meskipun tersedia pada situs referensi.
6. Pisahkan data profil kru publik dari data kru operasional dan akun staf.
7. Jangan memasukkan rental, merchandise, atau transportasi mandiri ke V1 tanpa konfirmasi kebutuhan klien.
8. Jadikan setiap tombol pemilihan jadwal, pemesanan, unggah bukti, dan pemeriksaan status memiliki aksi nyata dan hasil API terdefinisi.

## 10. Referensi halaman yang ditinjau
- Beranda: https://tigadewaadventure.id/
- Katalog trip: https://tigadewaadventure.id/trip
- Detail trip: https://tigadewaadventure.id/trip/ungaran
- Detail trip: https://tigadewaadventure.id/trip/cikuray-via-pemancar
- Detail trip: https://tigadewaadventure.id/trip/raung-via-kalibaru
- Detail trip: https://tigadewaadventure.id/trip/argopuro-lintas-baderan-bremi
- Rental: https://tigadewaadventure.id/rental
- Keranjang rental: https://tigadewaadventure.id/rental/cart
- Merchandise: https://tigadewaadventure.id/merchandise
- Keranjang merchandise: https://tigadewaadventure.id/merchandise/cart
- Transportasi: https://tigadewaadventure.id/transportasi
- Cek pesanan: https://tigadewaadventure.id/cek-booking
- Tim: https://tigadewaadventure.id/our-team
- Blog: https://tigadewaadventure.id/blog
- Tentang/FAQ/kontak: https://tigadewaadventure.id/about
- Galeri: https://tigadewaadventure.id/gallery
- Kolaborasi: https://tigadewaadventure.id/kolaborasi
- Syarat: https://tigadewaadventure.id/terms
- Privasi: https://tigadewaadventure.id/privacy
- Refund: https://tigadewaadventure.id/refund

## 11. Kesimpulan
Referensi paling bernilai untuk V1 adalah katalog perjalanan terstruktur, detail produk yang lengkap, paket dan titik kumpul, itinerary, persyaratan, add-on, jadwal, pemeriksaan status, FAQ, profil tim, dan konten kepercayaan. Referensi ini memberi pola yang dapat dipelajari, bukan spesifikasi yang harus disalin.
