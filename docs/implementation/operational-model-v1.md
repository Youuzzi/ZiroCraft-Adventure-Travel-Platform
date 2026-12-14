# Model Operasional V1 — Konten Peserta dan Roster Kru

Dokumen ini menetapkan batas operasional V1 ZiroCraft Core untuk panduan peserta sebelum perjalanan, koordinasi NUN, dan pencatatan roster kru per Departure.

## 1. Prinsip

- Core menyediakan kemampuan yang benar-benar membutuhkan dukungan sistem.
- Aktivitas operasional yang dapat ditangani NUN melalui komunikasi dan SOP tidak perlu diubah menjadi workflow aplikasi.
- Konten yang ditulis NUN tetap menjadi tanggung jawab NUN; Core menyediakan struktur, validasi, penyimpanan, dan penyajian.
- Core tetap brand-neutral. Kebijakan dan konten khusus NUN tidak boleh menjadi asumsi permanen dalam shared domain model.

## 2. Panduan peserta dan persiapan PRE_TRIP

### 2.1 Konten paket

- NUN mengelola nama paket, deskripsi, harga, inclusions, fasilitas, dan informasi peserta melalui kemampuan CMS/Catalog yang sudah tersedia.
- Gunakan konten paket yang sudah ada. Jangan membuat modul CMS kedua untuk paket, inclusion, perlengkapan, atau instruksi peserta.
- Panduan packing/perlengkapan merupakan konten editorial yang dapat ditampilkan pada halaman paket atau halaman informasi perjalanan.
- Frontend bertanggung jawab menyajikan konten tersebut dengan bahasa dan layout yang mudah dipahami. Backend menyimpan dan menyajikan konten sesuai kontrak CMS/Catalog.
- Core tidak mengelola inventaris perlengkapan, kepemilikan barang, assignment per item, pengadaan, fulfillment, atau kalkulasi surcharge perlengkapan.

### 2.2 Koordinasi peserta

NUN mengelola komunikasi dan persiapan peserta secara langsung, misalnya melalui WhatsApp atau telepon. Core tidak menyediakan:
- PRE_TRIP checklist atau readiness state.
- Tombol wajib konfirmasi kesiapan.
- Upload center untuk bukti persiapan biasa.
- Approval/reopen workflow persiapan.
- Otomatisasi pengingat atau koordinasi WhatsApp.
- Attendance/check-in, status hadir/tidak hadir, atau status benar-benar berangkat.

NUN bertanggung jawab menghubungi peserta, mengirim pengingat, menyampaikan titik kumpul dan jadwal, mengonfirmasi rencana kedatangan, serta menangani peserta yang terlambat atau tidak hadir.

Data sensitif seperti dokumen identitas fisik, NIK, alamat, dan informasi kesehatan tidak boleh dibagikan ke grup komunikasi biasa. NUN V1 hanya mengumpulkan NIK sebagai teks pada form Booking dan melindunginya sebagai PII; foto/scan KTP tidak dikumpulkan, tidak diunggah, dan tidak disimpan melalui Restricted Evidence.

## 3. Manifest peserta dan Departure

- Manifest Departure merupakan read model dari Booking yang berstatus `CONFIRMED` dan CapacityAllocation yang masih eligible.
- Manifest menampilkan peserta terdaftar untuk Departure, bukan bukti kehadiran fisik.
- Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, dan allocation yang sudah `RELEASED` tidak masuk manifest aktif.
- Booking confirmation tidak membuat attendance row dan tidak memanggil Operations attendance port.
- Core V1 tidak menyimpan hasil konfirmasi kehadiran, check-in, present/absent, atau actual-departure.
- NUN menangani semua konfirmasi dan koordinasi kehadiran secara personal melalui kanal operasionalnya.
- Departure History dapat menyimpan snapshot referensi Booking/peserta terdaftar dan informasi Departure yang relevan. Snapshot tersebut tidak menyatakan peserta hadir atau benar-benar berangkat.

## 4. Roster kru per Departure

V1 menyediakan pencatatan administratif sederhana untuk menunjukkan kru yang direncanakan NUN pada suatu Departure.

### 4.1 Data roster

- Admin memilih `CrewProfile` yang sudah tersedia.
- Admin mengisi role label sebagai teks bebas yang dapat diedit.
- Catatan tambahan bersifat opsional dan tidak boleh menjadi tempat menyimpan data sensitif yang tidak diperlukan.
- Admin dapat melihat, menambahkan, mengubah, dan menghapus entri roster sesuai permission dan audit yang berlaku.
- Roster dibatasi pada Departure yang menjadi scope akses Admin.

### 4.2 Batas roster

Roster bukan workflow konfirmasi atau availability kru. V1 tidak membutuhkan:
- Crew self-service account atau acceptance.
- Status PLANNED/CONFIRMED/ACTUALIZED/WITHDRAWN/CANCELLED.
- Katalog role wajib yang ditentukan Core.
- Validasi multi-role otomatis.
- Pemeriksaan overlap, buffer, atau ketersediaan otomatis.
- Notifikasi atau komunikasi kru otomatis.
- Handoff roster ke TripExecution.

Konfirmasi, penggantian, ketersediaan, dan komunikasi kru tetap ditangani Admin NUN secara offline.

### 4.3 TripExecution dan riwayat

- `departure_crew_roster_entries` telah tersedia pada schema/migration dan backend `main` melalui M2E untuk roster administratif: satu row per Departure, CrewProfile, dan normalized role label; creator/updater actor dan timestamps disimpan untuk audit. CrewProfile harus ACTIVE saat dipilih.
- `CrewAssignment` yang terikat pada `TripExecution` merupakan model fakta kru aktual yang sudah ada pada schema `main`, tetapi deferred dan tidak digunakan/dibuat/diekspose pada NUN V1.
- Tidak ada actual/planned crew assignment lifecycle, permission/API, automatic handoff, atau source link dari Departure roster ke CrewAssignment.
- Departure History menyimpan snapshot display name dan role label yang diperlukan untuk rekam Departure; private phone tidak disalin.
- Snapshot peserta menyimpan referensi peserta/Booking, bukan attendance atau bukti keberangkatan.

## 5. Kontrak lintas domain

- CMS/Catalog memiliki konten paket dan panduan peserta.
- Booking memiliki data pemesan, peserta, pilihan paket, Departure, dan Meeting Point yang dipilih.
- Scheduling memiliki Departure, jadwal, kapasitas, dan opsi Meeting Point yang dikonfigurasi.
- Operations menyediakan manifest peserta dan fitur pelaksanaan perjalanan yang memang diperlukan, termasuk TripExecution, checklist ON_TRIP/POST_TRIP, catatan operasional, serta roster kru sederhana.
- Payment hanya mengelola kewajiban dan fakta pembayaran. Payment tidak menulis data Operations.
- NUN mengelola komunikasi peserta dan kru, konfirmasi kehadiran, keterlambatan, dan SOP lapangan.

## 6. Kriteria penerimaan V1

1. Konten paket dan panduan peserta dapat dikelola melalui CMS/Catalog yang sudah tersedia tanpa fitur duplikat.
2. Tidak ada PRE_TRIP readiness/checklist persistence atau workflow persiapan.
3. Manifest hanya memuat peserta dari Booking CONFIRMED dengan allocation eligible.
4. Tidak ada attendance/check-in/present-absent/actual-departure API, tabel, permission, atau workflow.
5. Booking confirmation tidak membuat attendance row dan tidak memerlukan Operations attendance port.
6. Admin dapat mengelola roster kru sederhana per Departure sesuai permission.
7. TripExecution tidak bergantung pada konfirmasi roster atau handoff otomatis.
8. NIK, alamat, dan informasi identitas sensitif dilindungi sebagai PII pada data Booking dengan enkripsi, masking, kontrol akses, dan audit. Foto/scan KTP tidak dikumpulkan pada NUN V1; Restricted Evidence generik bukan bagian dari alur checkout identitas NUN.
