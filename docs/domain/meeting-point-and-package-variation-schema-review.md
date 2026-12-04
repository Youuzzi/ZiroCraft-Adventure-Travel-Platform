# Audit Meeting Point, Paket, dan Variasi Keberangkatan

> Status: Audit desain konseptual berdasarkan referensi katalog perjalanan. Dokumen ini bukan persetujuan DDL dan tidak menambah migration. Tujuannya memastikan schema dapat mendukung katalog fleksibel yang dikelola NUN melalui CMS.

## Konteks dan keputusan baseline

NUN mengelola sendiri paket perjalanan, harga, inclusion, add-on, Meeting Point, dan pilihan keberangkatan melalui dashboard/CMS. ZiroCraft menyediakan struktur data dan mekanisme validasinya. Sistem tidak boleh mengunci daftar paket, lokasi, atau status aktif tertentu.

Meeting Point adalah master lokasi berkumpul yang dapat digunakan ulang pada banyak produk dan keberangkatan. Setiap Departure menentukan Meeting Point mana yang tersedia. Pelanggan memilih satu Meeting Point untuk satu Booking. Detail pilihan dan harga yang berlaku dibekukan ke snapshot Booking.

Transportasi dari kota asal pelanggan menuju Meeting Point tidak otomatis menjadi tanggung jawab NUN. Transportasi yang disediakan/dikoordinasikan NUN dapat menjadi inclusion atau add-on paket sesuai konfigurasi bisnis. Ini adalah layanan perjalanan, bukan rental kendaraan, fleet management, atau rental peralatan. Ketiganya tetap di luar V1.

Referensi katalog menunjukkan beberapa kebutuhan yang perlu didukung secara data-driven:
- Satu produk perjalanan dapat memiliki beberapa paket/tingkatan dengan inclusion dan harga berbeda.
- Satu paket dapat memiliki beberapa Meeting Point dengan harga berbeda.
- Tidak semua Meeting Point harus tersedia pada setiap tanggal keberangkatan.
- Meeting Point dapat memengaruhi layanan transportasi, titik mulai itinerary, durasi, dan rangkaian itinerary.
- Add-on dapat dihitung per peserta, per item, atau per trip sesuai unit harga yang didukung.
- Admin NUN dapat mengaktifkan/nonaktifkan paket dan pilihan Meeting Point tanpa perubahan kode.

## Temuan pada schema saat ini

### 1. Master Meeting Point sudah ada, tetapi detail lokasi belum cukup

Tabel `meeting_points` sudah menjadi master reusable dan memiliki code, name, description, address, serta is_active. Ini sesuai keputusan bahwa lokasi tidak diketik ulang sebagai teks bebas pada setiap paket.

Gap: rancangan belum memuat koordinat, tautan peta, landmark/petunjuk berkumpul, dan instruksi peserta. Alamat teks saja berisiko ambigu untuk lokasi berkumpul yang spesifik.

Rekomendasi:
- Tambahkan field opsional `latitude`, `longitude`, `map_url`, `meeting_instructions` (nama field final diselaraskan dengan konvensi).
- Validasi latitude/longitude berpasangan dan berada dalam rentang yang valid.
- Simpan informasi kontak koordinator pada data operasional Departure atau instruksi keberangkatan bila sifatnya berubah per jadwal; jangan menjadikan nomor pribadi sebagai atribut wajib master lokasi.
- Master yang pernah dipakai Booking tidak dihapus; nonaktifkan/arsipkan. Booking lama tetap menampilkan snapshot nama dan lokasi saat transaksi.

### 2. Sumber harga Meeting Point memiliki tiga lapisan yang belum didefinisikan jelas

Saat ini tersedia:
- `price_packages.base_amount`
- `package_meeting_point_prices.amount`
- `departure_meeting_points.price_adjustment`

Dokumen belum menjelaskan apakah `amount` merupakan harga penuh atau tambahan, kapan `base_amount` dipakai, dan bagaimana penyesuaian Departure diterapkan. Tanpa definisi, backend dapat menghitung harga ganda atau menampilkan harga berbeda antara katalog dan checkout.

Rekomendasi baseline untuk diuji:
1. `price_packages.base_amount` menjadi harga dasar/fallback paket.
2. Bila ada baris `package_meeting_point_prices` untuk Meeting Point, `amount` menjadi harga penuh paket pada Meeting Point tersebut (bukan tambahan).
3. `departure_meeting_points.price_adjustment` menjadi penyesuaian khusus jadwal, ditambahkan satu kali ke harga paket-Meeting Point.
4. Harga efektif = harga penuh Meeting Point (atau fallback base_amount bila tidak ada override) + penyesuaian Departure.
5. Currency harus sama pada ketiga sumber. Jangan menggabungkan mata uang berbeda.
6. Definisi apakah adjustment boleh negatif masih menjadi open decision; jangan menetapkan CHECK tanda sebelum diputuskan.

Alternatif yang lebih sederhana adalah menjadikan `package_meeting_point_prices.amount` satu-satunya harga penuh dan menghapus `base_amount`/penyesuaian jika tidak diperlukan. Pilihan final perlu dipastikan melalui rekonsiliasi model pricing, bukan diasumsikan.

### 3. Booking belum menjamin Meeting Point yang dipilih tersedia pada Departure

Booking memiliki `departure_id` dan `meeting_point_id`, tetapi dokumen hanya menyebut FK Meeting Point secara terpisah. Ini belum membuktikan bahwa pasangan Departure–Meeting Point terdaftar pada `departure_meeting_points`.

Risiko: API atau bug aplikasi dapat membuat Booking dengan Meeting Point yang valid secara master, tetapi tidak tersedia untuk jadwal tersebut.

Rekomendasi:
- Tambahkan FK komposit `bookings(departure_id, meeting_point_id)` ke pasangan UNIQUE `departure_meeting_points(departure_id, meeting_point_id)`, dengan perilaku NULL yang sesuai ketika Meeting Point memang opsional.
- Validasi status aktif master, status Departure, paket yang sesuai, dan ketersediaan harga di dalam use case transaksi.
- Jika Private Trip memakai Meeting Point khusus, relasi pasangan tetap harus dibuat secara eksplisit sebelum Booking.

### 4. Kesesuaian paket dan Meeting Point pada Departure perlu dijaga

Saat ini `departure_meeting_points` menghubungkan Departure dengan Meeting Point, sedangkan `package_meeting_point_prices` menghubungkan paket dengan Meeting Point. Belum ada invariant eksplisit bahwa Meeting Point yang ditawarkan Departure untuk paket tertentu juga valid bagi paket tersebut.

Rekomendasi:
- Aturan aplikasi wajib memeriksa konsistensi Departure → Package → PackageMeetingPointPrice/allowed Meeting Point.
- Jika perlu integritas database penuh, evaluasi FK komposit/relasi eksplisit setelah model pricing final. Hindari menduplikasi package_id di tabel child tanpa alasan integritas yang jelas.
- Uji kasus Meeting Point di master tetapi tidak diizinkan untuk paket, dan Meeting Point diizinkan paket tetapi tidak dibuka pada Departure.

### 5. Inclusion saat ini berada di tingkat produk, padahal paket dapat berbeda

Schema memiliki `product_facilities` yang terikat ke `travel_products`. Namun referensi menunjukkan Paket A, B, dan C dalam satu produk dapat memiliki daftar inclusion yang berbeda atau bertambah (misalnya transportasi Explore Lombok, kapal, atau ojek).

Jika seluruh inclusion hanya disimpan pada `product_facilities`, sistem tidak dapat menyatakan dengan benar bahwa inclusion tertentu hanya berlaku untuk Paket B/C.

Rekomendasi:
- Pertahankan fasilitas umum produk sebagai informasi umum bila memang berlaku untuk seluruh paket.
- Tambahkan relasi inclusion per paket, misalnya `package_inclusions`, berisi label/deskripsi, kategori opsional, kuantitas/ketentuan, urutan tampilan, dan status.
- Inclusion yang menjadi janji transaksi harus disalin ke `booking_price_snapshot_lines`/snapshot data saat Booking dibuat; perubahan CMS tidak boleh mengubah booking lama.
- Jangan memaksa semua inclusion menjadi add-on. Inclusion adalah hal yang sudah termasuk; add-on adalah pilihan tambahan berbayar/opsional.

### 6. Itinerary dapat berbeda menurut Meeting Point atau pilihan keberangkatan

Saat ini `itinerary_days` terhubung langsung ke `travel_products`. Referensi menunjukkan durasi/urutan hari dapat berbeda berdasarkan Meeting Point (contoh keberangkatan Jakarta lima hari, sedangkan Stasiun Malang/Basecamp tiga hari).

Rekomendasi:
- Pertahankan itinerary produk sebagai itinerary default/inti bila berlaku untuk semua.
- Tambahkan konsep itinerary variant yang dapat dikaitkan dengan paket dan/atau opsi Meeting Point/Departure sesuai kebutuhan nyata.
- Departure harus dapat memilih itinerary variant yang berlaku; Booking menyimpan referensi dan snapshot ringkasan itinerary yang dibeli.
- Jangan menyalin itinerary yang sama ke setiap Departure jika tidak ada perbedaan.
- Kardinalitas final (variant per product, package, atau package+meeting point) perlu diputuskan saat rekonsiliasi schema. Model harus menghindari duplikasi dan tetap mendukung durasi/rute berbeda.

### 7. Katalog dan jadwal memerlukan status publikasi/aktivasi yang tidak saling tertukar

Paket memiliki `is_public` dan `is_active`; Meeting Point memiliki `is_active`; Departure memiliki `status`; DepartureMeetingPoint saat ini belum memiliki status/visibility.

Rekomendasi:
- Paket aktif tidak otomatis berarti setiap jadwal/pilihan Meeting Point dapat dipesan.
- Kombinasi yang tampil publik harus lolos pemeriksaan status produk, paket, Departure, dan relasi Meeting Point.
- Pertimbangkan status/availability pada relasi DepartureMeetingPoint hanya jika ada kebutuhan menutup satu titik kumpul tanpa menutup seluruh Departure; jika tidak, penghapusan relasi hanya sebelum dipakai transaksi atau status yang eksplisit lebih aman.
- Status tidak aktif tidak menghapus referensi historis Booking.

### 8. Snapshot Booking harus menjelaskan pilihan yang dibeli

Booking sudah menyimpan `meeting_point_id`; snapshot harga memiliki JSONB dan baris line item yang dapat memuat titik kumpul. Pastikan snapshot menyimpan setidaknya:
- Nama Meeting Point saat booking.
- Alamat dan koordinat/map URL yang ditampilkan saat booking.
- Instruksi berkumpul yang relevan.
- Harga paket pada Meeting Point, adjustment Departure, currency, dan harga final.
- Inclusion paket dan add-on yang dibeli.
- Itinerary variant/durasi yang ditawarkan saat booking, jika itinerary berbeda menurut pilihan.

Snapshot harus immutable setelah Booking resmi dibuat. Referensi master tetap dipertahankan untuk audit, tetapi tidak boleh menjadi satu-satunya sumber tampilan historis.

## Rekomendasi model konseptual

Model konseptual yang perlu direkonsiliasi sebelum DDL:

`TravelProduct → PricePackage → PackageInclusions`

`MeetingPoint` adalah master reusable.

`PricePackage ↔ MeetingPoint` melalui konfigurasi harga/eligibility.

`Departure → DepartureMeetingPoints` menentukan titik yang tersedia pada jadwal.

`Departure → ItineraryVariant` (atau relasi varian yang diputuskan) menentukan itinerary yang berlaku.

`Booking → Departure + PricePackage + MeetingPoint` menyimpan pilihan aktual; snapshot membekukan seluruh informasi komersial dan operasional yang dijanjikan.

Tidak ada entitas rental kendaraan, armada, pengemudi, rental peralatan, atau inventaris sewa dalam model ini.

## Test cases wajib sebelum migration dianggap siap

1. Satu master Meeting Point dapat digunakan pada banyak produk/Departure tanpa duplikasi master.
2. Satu produk dapat memiliki Paket A/B/C dengan inclusion berbeda.
3. Satu paket dapat memiliki harga berbeda pada Meeting Point berbeda.
4. Satu Departure hanya menampilkan Meeting Point yang memang diaktifkan untuk jadwal itu.
5. Booking ditolak jika Meeting Point tidak terhubung ke Departure.
6. Booking ditolak jika paket tidak cocok dengan Departure atau Meeting Point.
7. Harga efektif konsisten antara katalog, detail produk, checkout, dan snapshot.
8. Perubahan harga atau inclusion CMS setelah Booking tidak mengubah snapshot lama.
9. Perubahan alamat/instruksi Meeting Point setelah Booking tidak mengubah bukti transaksi historis.
10. Itinerary variant yang berbeda dapat dipilih untuk Meeting Point/jadwal yang sesuai tanpa menduplikasi seluruh produk.
11. Meeting Point/paket yang dinonaktifkan tidak dapat dipilih untuk Booking baru, tetapi tetap dapat dibaca pada Booking lama.
12. Tidak ada alur rental kendaraan/peralatan yang muncul akibat dukungan transportasi sebagai inclusion atau add-on.

## Status

- Master Meeting Point reusable: **sudah terwakili secara konseptual**.
- Harga paket per Meeting Point: **sudah ada, tetapi semantik harga belum jelas**.
- Ketersediaan Meeting Point per Departure: **sudah ada, tetapi integritas Booking perlu diperkuat**.
- Inclusion per paket: **gap schema yang perlu dimodelkan**.
- Itinerary berbeda menurut titik keberangkatan: **gap/keputusan model yang perlu ditutup**.
- Snapshot Meeting Point, inclusion, dan itinerary: **perlu spesifikasi eksplisit**.
- Migration/Prisma implementation: **belum dibuat; audit ini bukan migration**.
