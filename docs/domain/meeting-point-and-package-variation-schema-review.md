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


## Klarifikasi keputusan produk: slot Paket A/B/C

Paket dalam platform V1 bukan daftar paket tanpa batas. Setiap TravelProduct menyediakan tepat tiga slot identitas paket yang telah ditentukan platform: `A`, `B`, dan `C`. Ketiganya opsional untuk diisi/diaktifkan; satu produk boleh hanya memakai A, A+B, atau A+B+C. Paket yang tidak digunakan tidak ditampilkan untuk publik dan tidak dapat dipilih pada Booking baru.

- `code` adalah identitas slot tetap dan dibatasi ke A/B/C, unik per `travel_product_id`.
- NUN mengisi nama tampilan, deskripsi, harga, inclusion, syarat, dan status aktif/publikasi setiap slot melalui dashboard.
- Platform tidak menetapkan arti bisnis A/B/C. A tidak otomatis paling murah, B tidak otomatis menengah, dan C tidak otomatis paling lengkap.
- NUN bebas mengisi isi paket sesuai jenis trip. Contoh One Day Trip Papandayan dapat hanya mengaktifkan Paket A; trip lain dapat memakai A, B, dan C.
- Tidak ada slot D atau mekanisme membuat paket keempat pada V1. Penambahan jumlah slot di masa depan memerlukan perubahan scope/keputusan produk.
- Paket yang sudah pernah digunakan Booking tidak dihapus secara fisik; nonaktifkan/arsipkan dan pertahankan snapshot historis.

Dengan batas ini, `price_packages` tetap dapat digunakan, tetapi validasi code harus berupa allowlist A/B/C, bukan kode teks bebas. UI CMS hanya menyediakan tiga slot tetap dan memungkinkan NUN membiarkan slot yang tidak dipakai kosong/nonaktif.

## Klarifikasi desain inclusion per paket

Gunakan relasi `package_inclusions` untuk inclusion yang berlaku khusus pada slot paket. Setiap baris menyimpan label, deskripsi/ketentuan, urutan tampilan, dan status/visibilitas; kategori dan kuantitas opsional hanya ditambahkan bila diperlukan katalog/operasional. Jangan memaksa inclusion menjadi katalog produk terpisah jika hanya berupa teks fasilitas paket.

- `product_facilities` boleh tetap dipakai untuk fasilitas umum yang berlaku pada keseluruhan produk.
- `package_inclusions` menyatakan apa yang benar-benar termasuk pada Paket A/B/C tertentu.
- `add_ons` tetap berbeda: pilihan tambahan yang tidak otomatis termasuk dalam harga paket.
- Booking menyimpan snapshot inclusion yang ditawarkan ketika transaksi dibuat.

## Desain Itinerary Variant

Itinerary harus mendukung beberapa rute/durasi untuk produk yang sama, tanpa meminta pelanggan memilih itinerary sebagai langkah checkout tersendiri.

Model yang direkomendasikan:
- Tambahkan `itinerary_variants` sebagai parent itinerary dengan `travel_product_id`, `price_package_id`, `meeting_point_id`, nama internal/judul tampilan, ringkasan, `duration_days`, dan status aktif.
- Satu variant mewakili itinerary untuk kombinasi satu produk, satu slot paket, dan satu Meeting Point. Kombinasi ini mencegah satu itinerary lima hari dari Jakarta salah digunakan untuk peserta yang memilih Meeting Point Basecamp.
- Pindahkan relasi hari dari `itinerary_days.travel_product_id` menjadi `itinerary_days.itinerary_variant_id`; `itinerary_items` tetap menjadi anak dari itinerary day.
- Departure memilih satu `itinerary_variant_id` yang berlaku. Validasi transaksi memastikan variant tersebut cocok dengan produk, paket, dan salah satu Meeting Point yang tersedia pada Departure.
- Untuk setiap kombinasi yang ditawarkan, NUN dapat membuat variant sendiri. Kombinasi yang tidak digunakan tidak perlu dibuat.
- Variant dapat digunakan ulang oleh beberapa Departure selama rute dan itinerary-nya sama.
- Booking menyimpan snapshot judul, durasi, hari, dan item itinerary yang ditampilkan saat pelanggan memesan; perubahan CMS tidak mengubah perjalanan yang telah dibeli.
- Jika itinerary belum berbeda antar Meeting Point, NUN dapat menghubungkan beberapa Departure ke variant yang sama. Hindari duplikasi variant hanya karena tanggal keberangkatan berbeda.
- Private Trip quotation khusus yang itinerary-nya disusun per permintaan harus menyimpan itinerary/layanan yang disepakati pada snapshot offer/Booking; jangan memaksanya memakai itinerary publik yang tidak sesuai.

Relasi package dan Meeting Point pada variant adalah scope yang disengaja untuk V1. Bila suatu produk memang memiliki itinerary identik untuk beberapa Meeting Point, variant dapat direferensikan ulang melalui Departure yang berbeda; kita tidak perlu menambahkan wildcard atau inheritance otomatis yang membuat pemilihan itinerary ambigu.

## Alur CMS dan Booking yang menjadi acuan

1. NUN membuat TravelProduct dan mengisi konten umum.
2. NUN mengisi slot Paket A, B, dan/atau C yang dibutuhkan; tiap slot punya harga, deskripsi, dan inclusion sendiri.
3. NUN memilih master Meeting Point yang tersedia untuk tiap paket.
4. NUN membuat Itinerary Variant untuk kombinasi paket dan Meeting Point yang memang berbeda rute/durasinya.
5. NUN membuat Departure, menetapkan paket, tanggal, kapasitas, Meeting Point yang tersedia, penyesuaian harga bila berlaku, dan Itinerary Variant.
6. API publik hanya menampilkan kombinasi produk/paket/Departure/Meeting Point yang aktif, valid, dan dapat dipesan.
7. Pelanggan memilih Departure dan Meeting Point. Sistem memperoleh itinerary variant dari konfigurasi Departure, menghitung harga, lalu membuat Booking.
8. Booking menyimpan referensi pilihan dan snapshot immutable untuk paket, harga, Meeting Point, inclusion, add-on, serta itinerary.

## Test cases tambahan untuk Paket A/B/C dan Itinerary Variant

1. Produk dapat mengaktifkan hanya Paket A tanpa mewajibkan B/C.
2. Produk dapat mengaktifkan A+B atau A+B+C.
3. Backend menolak package code selain A, B, atau C dan menolak duplikasi slot dalam satu produk.
4. Paket nonaktif/tidak dipublikasikan tidak dapat dipesan, tetapi Booking historis tetap dapat dibaca.
5. Inclusion Paket A tidak otomatis muncul di Paket B/C dan sebaliknya.
6. Add-on tidak tercampur dengan inclusion yang sudah termasuk.
7. Produk yang sama dapat memiliki itinerary 5 hari untuk Meeting Point Jakarta dan 3 hari untuk Meeting Point Malang.
8. Departure tidak dapat memilih itinerary variant dari produk, paket, atau Meeting Point yang tidak cocok.
9. Beberapa Departure dapat memakai variant yang sama bila itinerary-nya memang sama.
10. Perubahan itinerary di CMS tidak mengubah snapshot Booking yang sudah dibuat.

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
