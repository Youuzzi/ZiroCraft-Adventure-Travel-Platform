# Ringkasan Keputusan NUN ADVENTURE untuk Rekonsiliasi Kesenjangan Skema

> Tujuan: ringkasan referensi agar keputusan bisnis yang memang menjadi kewenangan NUN tidak tercampur dengan keputusan teknis ZiroCraft.
>
> Register utama keputusan bisnis adalah [Register Keputusan Bisnis NUN ADVENTURE V1](./client-decisions-and-open-items.md). Dokumen ini tidak membuat keputusan baru dan tidak menggantikan register tersebut. Arsitektur teknis, desain database, kontrak API, kontrol keamanan, batas transaksi, serta pilihan implementasi merupakan tanggung jawab ZiroCraft. Pelacakan kehadiran fisik berada di luar Core V1; manifest peserta diturunkan dari Booking terkonfirmasi dan alokasi kapasitas yang memenuhi syarat.

## 1. SG-001 — Booking dan Checkout Publik

### 1.1 Kebijakan kewarganegaraan V1 dan kemungkinan dukungan WNA di masa depan

- **Keputusan V1 yang sudah ditetapkan:** checkout NUN V1 hanya menerima WNI. Jangan menambahkan field `region`, pemilih kewarganegaraan, unggahan paspor, atau alur validasi WNA pada V1.
- **Arah engineering:** kebijakan WNI-only adalah aturan kelayakan untuk instalasi NUN V1, bukan batas permanen database Core. Representasi identitas peserta harus dipisahkan dari representasi dokumen identitas agar dukungan WNA dapat ditambahkan melalui perubahan terencana di masa depan, misalnya jenis dokumen dan negara penerbit. NIK tidak boleh menjadi kunci identitas universal.
- **Status:** keputusan WNI-only sudah CONFIRMED dalam Register Keputusan Bisnis. Jangan meminta konfirmasi ulang kepada NUN dan jangan meminta NUN memilih struktur database.

### 1.2 Usia peserta dan checkout rombongan yang diisi Booker — sudah diputuskan

- **Baseline V1:** peserta harus sudah berusia minimal 17 tahun pada saat checkout dan memiliki KTP. Peserta di bawah 17 tahun serta persetujuan orang tua/wali berada di luar cakupan V1. Usia dihitung di server berdasarkan tanggal lahir pada waktu checkout.
- **Keputusan:** satu Booker dapat mengisi dan mengirim seluruh data wajib setiap peserta dalam checkout yang sama, termasuk peserta yang tidak hadir secara fisik saat pemesanan. Setiap peserta tetap memiliki record individual dengan data lengkap. Peserta tidak perlu membuka website, login, atau melakukan konfirmasi sendiri.
- **Tanggung jawab sistem:** menyediakan formulir peserta yang dapat diulang, memvalidasi field wajib setiap peserta, dan mencatat satu pernyataan Booker untuk seluruh data rombongan. Jangan membuat OTP peserta, akun pelanggan, undangan, atau alur konfirmasi mandiri peserta.

### 1.3 Pilihan gender — sudah diputuskan

- **Keputusan:** gunakan kode terkontrol `MALE` dan `FEMALE`, dengan label UI Bahasa Indonesia **Laki-laki** dan **Perempuan**.
- **Referensi:** panduan eRinjani TNGR yang ditinjau menggunakan pilihan `Male` dan `Female`. Persyaratan izin tujuan tertentu hanya ditinjau jika NUN menunjukkan ketentuan resmi yang benar-benar berlaku.

### 1.4 Foto KTP — tidak dikumpulkan pada V1

- **Keputusan Owner 9 Desember 2026:** tidak ada upload foto/scan KTP depan maupun belakang. Peserta cukup mengetik NIK 16 digit dan mengisi data identitas lainnya.

## 2. SG-008 — Media CMS

Tidak ada keputusan kebijakan bisnis NUN yang diperlukan untuk desain isolasi tujuan media. ZiroCraft bertanggung jawab menetapkan klasifikasi teknis, batas domain, dan penegakannya.

NUN nantinya menetapkan staf nyata yang perlu memperoleh akses sesuai tanggung jawabnya. ZiroCraft menyediakan permission dan mekanisme pembatasannya. Penetapan staf tidak mengubah batas tujuan media pada database.

## 3. Manifest peserta Departure

Core menyediakan manifest baca-saja yang diturunkan dari Booking terkonfirmasi dan record `CapacityAllocation` yang memenuhi syarat. Core tidak menyediakan attendance/check-in, status hadir/tidak hadir, pelacakan keberangkatan aktual, atau koreksi kehadiran.

NUN bertanggung jawab mengonfirmasi kehadiran peserta, mengirim pengingat, menangani keterlambatan, dan mengoordinasikan peserta melalui kanal operasionalnya sendiri, misalnya WhatsApp. Aktivitas tersebut bukan kebutuhan skema/API Core dan tidak membuka keputusan SG-002 baru.

## 4. Model operasional PRE_TRIP

Model operasional V1 yang sudah disepakati:

- Panduan perlengkapan dan persiapan peserta merupakan konten biasa pada kemampuan pengelolaan konten paket di CMS.
- NUN mengoordinasikan peserta dan kru internal secara offline melalui proses WhatsApp/telepon yang sudah digunakan.
- V1 tidak memiliki `DeparturePreparation`, template/record checklist PRE_TRIP, status readiness, pusat pengumpulan bukti, alur approval, atau gerbang `TripExecution READY`.
- NIK, alamat terdaftar, dan catatan kesehatan/alergi yang dikumpulkan disimpan sebagai PII pada data Booking dengan enkripsi, masking, permission, dan audit yang sesuai; tidak dikirim melalui WhatsApp atau Media CMS. Foto/scan KTP tidak dikumpulkan atau diunggah pada NUN V1. Restricted Evidence generik bukan bagian dari alur checkout/identitas NUN V1 dan hanya dapat diaktifkan untuk use case instalasi lain yang sah.

Jangan meminta NUN menentukan penerapan template, status READY wajib, atau bukti per item untuk fitur yang sudah dikeluarkan dari V1.

## 5. Roster kru sederhana per Departure

Arah V1 yang sudah disepakati adalah roster kru sederhana yang dikelola Admin untuk setiap Departure:

- Admin memilih `CrewProfile` yang sudah ada, lalu mencatat label peran berupa teks bebas yang dapat diedit dan catatan operasional opsional.
- Ketersediaan, konfirmasi, dan penggantian kru tetap dikoordinasikan Admin secara offline.
- V1 tidak memiliki katalog `CrewRole`, penerimaan mandiri oleh kru, status konfirmasi, validasi multi-peran, mesin overlap/buffer, lifecycle planned/actual, atau handoff otomatis ke `TripExecution`.
- Departure History menyimpan snapshot nama tampilan dan label peran, bukan nomor telepon pribadi.

Kosakata peran NUN bukan penghambat karena label peran berupa teks bebas yang dapat diedit. Jangan menanyakan validasi multi-peran, semantik konfirmasi, atau buffer jadwal untuk otomasi yang sudah dikeluarkan dari V1.

## 6. Keputusan teknis yang menjadi tanggung jawab ZiroCraft

ZiroCraft menetapkan, merancang, dan mendokumentasikan:

- Skema Prisma/SQL, foreign key, CHECK constraint, trigger, index, serta strategi migration/rollback.
- Bentuk API, kepemilikan modul, application port, batas transaksi, urutan locking, idempotency, dan penanganan concurrency.
- Otorisasi unggahan, penyimpanan privat, pemindaian, pengikatan versi/checksum objek, pembersihan, dan pemulihan kegagalan.
- Penegakan RBAC/permission, redaksi audit, enkripsi, minimisasi data, dan observability operasional.
- Strategi pengujian, migration preflight, release gate, dan prosedur rollback.

NUN menetapkan makna bisnis, kebijakan operasional yang memang memengaruhi hasil bisnis, informasi peserta yang diwajibkan, serta orang yang perlu memperoleh akses. Jawaban yang benar-benar diperlukan harus dicatat dalam Register Keputusan Bisnis sebelum kontrak terkait difinalisasi. Jangan meminta NUN mengambil keputusan teknis atau mengulang keputusan yang sudah CONFIRMED.
