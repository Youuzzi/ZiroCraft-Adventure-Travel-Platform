# Kesiapan DDL dan Keputusan Terbuka

> Status: Gerbang review sebelum migration, 4 Desember 2026. Dokumen ini memisahkan keputusan yang dapat dimodelkan secara konfigurabel dari keputusan bisnis/teknis yang benar-benar harus ditutup sebelum DDL atau sebelum go-live. Belum ada migration SQL.

## 1. Kondisi desain saat ini

- Logical Schema dan Data Dictionary saat ini konsisten pada 90 tabel.
- Data Dictionary mendefinisikan 692 kolom eksplisit.
- DDL Design mencakup seluruh 90 tabel Data Dictionary; audit statis lintas nama tabel telah lulus. Validasi SQL/Prisma dan migration execution belum dilakukan.
- Audit statis tidak sama dengan eksekusi SQL, validasi Prisma, atau pengujian integrasi PostgreSQL.
- Scope NUN ADVENTURE V1 tidak mencakup merchandise, penyewaan alat mandiri, maupun transportasi/armada mandiri.
- Add-on hanya untuk layanan pelengkap perjalanan. Transportasi boleh menjadi fasilitas/komponen paket atau quotation untuk semua format perjalanan jika sesuai itinerary; penginapan dapat menjadi komponen quotation Private Trip Camping. Tidak ada rental/transportasi mandiri.

## 2. Keputusan yang sudah cukup untuk menjadi baseline desain

| Area | Baseline yang dipakai | Catatan |
|---|---|---|
| Arsitektur aplikasi | Modular monolith, satu backend API per instalasi klien | Public website dan Admin Dashboard adalah frontend/origin berbeda |
| Admin dan Finance | Satu Admin Dashboard; Finance modul tersendiri dengan permission independen | Tidak ada subdomain Finance pada V1 |
| Database | PostgreSQL 18.7 sebagai baseline V1; satu database per instalasi klien | Pin image mayor 18 dan patch yang diuji; evaluasi upgrade patch terjadwal |
| PK | UUID dengan `gen_random_uuid()` bila tersedia pada versi target | Tidak menambah extension hanya untuk UUID pada versi yang mendukung fungsi bawaan |
| Waktu | `timestamptz` untuk waktu absolut, `date` untuk tanggal kalender | Simpan dan bandingkan waktu secara konsisten |
| Uang | `numeric(14,2)` dan kode mata uang eksplisit | Hindari floating point |
| Persentase | `numeric(7,4)` | Batas nilai tetap diperiksa domain/constraint |
| Status | `varchar` dengan CHECK allowlist | Tidak menggunakan PostgreSQL ENUM pada V1 |
| FK/delete | RESTRICT sebagai default; tidak ada CASCADE global | Penghapusan hanya melalui use case dan relasi yang aman |
| Transaksi | READ COMMITTED + conditional UPDATE/row-level lock | SERIALIZABLE bukan default; retry hanya untuk kasus yang dirancang |
| Kapasitas | Alokasi dan Booking atomik; operasi idempoten | Open Trip per peserta; Private Trip mengikuti capacity unit Departure |
| Immutable | Snapshot, payment facts, history, audit, dan finance adjustment append-only | Runtime DB role tidak diberi UPDATE/DELETE pada tabel append-only |
| Integrasi eksternal | Transactional outbox setelah commit | Jangan panggil email/webhook saat transaksi utama belum commit |

## 3. Keputusan bisnis yang dapat dikonfigurasi dan tidak memblokir bentuk dasar DDL

Nilai berikut tidak boleh di-hardcode atau dibuat sebagai default aktif. Struktur dapat menyimpannya sebagai konfigurasi/policy dan snapshot.

| Keputusan | Perlakuan skema | Gerbang sebelum produksi |
|---|---|---|
| Payment plan | FULL 100% atau DEPOSIT_AND_BALANCE dengan DP 50% dan balance sisa; nominal DP dihitung backend | NUN menentukan produk mana yang mengizinkan pilihan FULL/DP dan tenggat pembayaran |
| Tenggat DP/pelunasan | Timestamp deadline nullable pada kewajiban/tahap yang relevan | Tetapkan tenggat dan aturan pembayaran terlambat |
| Kebijakan refund | Policy berversi dan snapshot Booking; jangan seed angka contoh | Kebijakan resmi harus disetujui dan ditampilkan sebelum checkout sesuai keputusan go-live |
| Biaya pembatalan | Rule policy/configuration, bukan konstanta aplikasi | Tentukan per jenis pembatalan dan pengecualian |
| Pilihan FULL/DP | Payment plan tersimpan pada kewajiban | Tetapkan apakah kedua pilihan tersedia untuk semua produk |
| Booking expiry | `expires_at`/deadline nullable dan status terpisah | Tetapkan kapan Booking unpaid/DP kedaluwarsa dan efek pembayaran terlambat |
| Private Trip temporary hold | Tidak ada hold default; request/offer tidak menahan kapasitas | Jika ingin hold, tentukan durasi, trigger, pelepasan, dan expiry sebelum fitur diaktifkan |
| Laporan Finance | Catatan biaya, penyesuaian, rekonsiliasi, dan sumber transaksi dipisahkan | Definisikan kas/akrual, pengakuan pendapatan, periode, pajak, dan format laporan sebelum menyebutnya laporan akuntansi formal |

## 4. Keputusan bisnis yang masih harus ditutup sebelum DDL final

### 4.1 Model Departure Private Trip
- [x] Model mendukung satu atau beberapa rombongan per Departure tanpa kardinalitas hardcoded.
- `capacity_unit=GROUP`; `capacity_total=1` untuk jadwal khusus satu rombongan, atau lebih besar bila beberapa rombongan boleh berbagi jadwal. Satu Booking mengalokasikan satu unit GROUP dan participant_count menyimpan jumlah orang.
- [x] PrivateTripOffer menyimpan snapshot jadwal yang ditawarkan, Meeting Point (referensi + snapshot bila dipilih), itinerary khusus, line, harga, dan terms. Detail dapat disusun NUN; perubahan setelah SENT membuat revisi baru.

### 4.2 Komponen transportasi dan penginapan dalam paket/quotation
- [x] Transportasi sebagai fasilitas/komponen paket atau quotation dapat digunakan untuk semua format perjalanan jika sesuai itinerary.
- [x] Penginapan dapat dicatat sebagai komponen quotation Private Trip Camping.
- [ ] Konfirmasi rincian komponen dan kebutuhan pengelompokan laporan Finance.
- [x] Kategori baris quotation sudah terstruktur sebagai `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`; baris menyimpan deskripsi, kuantitas, dan harga.
- [ ] Konfirmasi rincian jenis biaya Camping yang benar-benar akan digunakan serta kebutuhan pengelompokan laporan Finance.
- [x] Pastikan transportasi dalam paket tidak berubah menjadi rental kendaraan mandiri; tidak ada armada, sopir, rental, atau inventaris penginapan mandiri.
- Batas tetap: tidak ada modul armada, kendaraan, pengemudi, rental kendaraan, inventaris penginapan, atau transaksi sewa mandiri.

### 4.3 Penyesuaian harga titik kumpul
- [x] Kolom `price_adjustment` memakai numeric bertanda agar dapat menyimpan nilai positif, nol, atau negatif tanpa mengunci arti bisnis.
- Arti nilai dan apakah penyesuaian berlaku per peserta atau per Booking ditetapkan NUN; tidak menjadi CHECK sign di database.

### 4.4 Peserta dan PII
- [ ] Tetapkan field wajib peserta untuk operasional dan keselamatan.
- [ ] Tetapkan apakah emergency contact wajib untuk semua peserta atau hanya peserta tertentu.
- [x] Participant Reference stabil terpisah dari Booking/Payment/Departure Reference; identitas sensitif terenkripsi dan tidak menjadi primary key.
- [x] Akses participant PII dibatasi melalui backend permission; manifest/history tidak menyalin NIK penuh atau dokumen.
- [x] Retention policy versioned dan Legal Hold sudah dimodelkan; durasi per kategori tetap menunggu dasar hukum/operasional.
- [ ] Field wajib peserta, emergency contact, dan dokumen khusus perjalanan ditetapkan NUN; schema baseline mendukung field opsional/minimal.

### 4.5 Pembayaran, pembatalan kapasitas, dan refund

- [x] FULL = 100%; DEPOSIT_AND_BALANCE = DP tepat 50% (ROUND ke dua desimal) dan balance adalah sisa kewajiban.
- [x] Nominal tahap dihitung backend; pelanggan tidak dapat mengirim nominal DP arbitrer.
- [ ] Penanganan bisnis pembayaran kurang/lebih dari nominal tahap; secara teknis masuk exception/review dan tidak otomatis dianggap lunas.
- [x] Setiap payout sukses wajib memiliki payout_reference dan proof_media_asset_id; Refund PAID hanya setelah payout sukses memenuhi approved_amount.
- [ ] Payout sebagian/beberapa transfer tidak diaktifkan sampai NUN menyetujuinya. Model attempt dan payout tetap mendukung pencatatan percobaan gagal serta payout sukses.
- [ ] Kebijakan pembatalan peserta: kelayakan, nominal refund/DP, alasan, tenggat, dan pengecualian.
- [ ] Saat pembatalan peserta diterima, kapan capacity allocation dilepas; keputusan kapasitas terpisah dari uang yang hangus/refund.
- [x] Pembatalan oleh NUN dipisahkan dari pembatalan peserta. Pilihan pelanggan adalah refund 100% dari dana yang telah diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan.
- [x] Refund V1 dikelola Admin melalui Dashboard setelah pelanggan menghubungi kanal resmi; tidak ada public refund request form. Refund payout dicatat manual dengan bukti transfer dan reference.
- [ ] Kategori alasan pembatalan operasional, aktor yang boleh memutus, dan SLA 7 hari (termasuk titik mulai perhitungan) ditetapkan NUN bila ingin menjadi kebijakan formal.
- [ ] Apakah checkout boleh dibuka sebelum kebijakan refund peserta resmi tersedia dan ditampilkan untuk persetujuan.
- Aturan uang dan aturan kapasitas tetap terpisah. Status DP hangus tidak otomatis menentukan status CapacityAllocation.

## 5. Keputusan teknis yang perlu diverifikasi sebelum migration

| Area | Rekomendasi | Syarat penutupan |
|---|---|---|
| Versi PostgreSQL | Baseline V1 PostgreSQL 18; mulai validasi dengan patch 18.7 | Pin image PostgreSQL 18.7 pada CI/dev; cek dukungan provider dan update patch sebelum produksi |
| Locking kapasitas | READ COMMITTED dengan conditional UPDATE atau row-level lock pada Departure | Uji dua request bersamaan pada kuota terakhir dan reconciliation counter |
| Locking pembayaran/refund | Ikuti urutan lock kanonis pada spesifikasi transaksi | Uji submission/verifikasi/refund paralel dan ceiling refund |
| Immutable | Runtime role tidak memiliki UPDATE/DELETE pada tabel append-only; operasi administratif terpisah dan diaudit | Uji privilege dengan role runtime nyata; trigger tambahan hanya jika diperlukan sebagai defense-in-depth |
| `updated_at` | Aplikasi memperbarui kolom pada setiap mutasi | Uji semua repository/use case yang melakukan update |
| Status allowlist | Susun daftar status final per tabel dari state machine dan API contract | Tidak boleh menebak status untuk mengisi CHECK |

Untuk PaymentObligation, baseline desain yang dipakai adalah `UNPAID`, `PARTIALLY_PAID`, dan `PAID` sebagai kandidat state tersimpan; `OVERDUE` diturunkan dari deadline + saldo, bukan status tersimpan, dan `CANCELLED` tidak termasuk state PaymentObligation. Allowlist final tetap harus disetujui sebelum CHECK dibuat.
| Urutan migration | Buat tabel berdasarkan urutan topologis; FK siklik/komposit ditambahkan setelah target tersedia | Jalankan migration dari database kosong dan upgrade path |
| Prisma | Prisma schema/migrations menjadi sumber kebenaran repository; SQL khusus untuk constraint/locking hanya bila diperlukan dan diuji | Validasi schema, migrate deploy, generate, dan integration tests |

## 6. Hal yang tidak boleh ditunda sampai setelah DDL

Hal berikut tetap perlu diputuskan sebelum go-live atau sebelum mengaktifkan policy terkait, tetapi tidak memblokir baseline Prisma:
1. Makna bisnis penyesuaian harga Meeting Point dan cakupan per peserta/per Booking; database menerima numeric bertanda.
2. Field peserta wajib, emergency contact, dan dokumen khusus perjalanan.
3. Kelayakan/nominal refund peserta, deadline, force majeure, serta pelepasan kapasitas setelah pembatalan peserta.
4. Apakah payout sebagian diaktifkan; sampai disetujui, fitur partial payout tetap disabled.
5. Kategori alasan cancellation dan SLA proses refund jika ingin dijadikan kebijakan formal.
6. Durasi retensi per kategori data dan dasar hukum/operasional; policy dapat tetap DRAFT tanpa auto-delete.

Keputusan DP/refund dan laporan Finance dapat tetap berupa konfigurasi/policy, tetapi tidak boleh diaktifkan tanpa keputusan bisnis tertulis.

## 7. Gerbang kesiapan DDL

- [x] Scope merchandise, rental alat, dan transportasi mandiri dikeluarkan.
- [x] Topologi Public Website, Admin Dashboard, API, dan posisi Finance didokumentasikan.
- [x] 90 tabel Logical Schema tercakup pada DDL Design.
- [x] Audit silang 90 tabel dan 692 kolom eksplisit telah diperbarui; seluruh tabel Data Dictionary memiliki pemetaan DDL.
- [x] Baseline tipe data, FK, delete policy, dan locking konseptual terdokumentasi.
- [x] Keputusan bisnis yang belum final dipisahkan sebagai konfigurasi/policy dan tidak dipaksakan menjadi default schema.
- [x] Katalog status/lifecycle lintas domain dikonsolidasikan; sebagian allowlist masih menunggu keputusan.
- [x] Inventaris awal kolom status dan nilai eksplisit dibuat.
- [ ] Daftar status final seluruh tabel disetujui.
- [x] Baseline mayor PostgreSQL 18 dan patch awal 18.7 dipilih berdasarkan versi stabil yang didukung.
- [ ] Image PostgreSQL 18.7 dijalankan pada CI/dev dan kompatibilitas Prisma/provider diverifikasi.
- [ ] Model immutable/privilege diuji pada role database runtime.
- [ ] DDL dieksekusi pada database PostgreSQL kosong.
- [ ] Prisma schema/migration tervalidasi dan integration tests lulus.
- [ ] Uji konkurensi kapasitas, pembayaran, konversi offer, expiry, dan refund lulus.

## 8. Urutan kerja berikutnya

1. Finalisasi state machine teknis dan allowlist yang menjadi tanggung jawab engineering; gunakan [katalog status dan lifecycle domain](./status-lifecycle-catalog.md).
2. Siapkan fondasi repository Node.js 26, NestJS 12, PNPM Workspace, Prisma ORM 7, dan PostgreSQL 18.7.
3. Turunkan Prisma Schema dari Data Dictionary 90 tabel; pertahankan composite FK/partial index/CHECK yang belum didukung langsung melalui migration SQL teruji.
4. Jalankan PostgreSQL 18.7 pada CI/dev, verifikasi Prisma adapter, dan uji privilege database runtime.
5. Buat migration awal, jalankan pada database kosong, lalu lakukan integration dan concurrency tests.
6. Implementasikan modul backend berdasarkan dependensi domain; keputusan bisnis NUN yang masih terbuka tetap berupa policy/configuration dan dibawa ke pertemuan klien.

Tidak ada migration SQL yang dibuat oleh dokumen ini. Keputusan bisnis yang belum disetujui tidak boleh diubah menjadi default aktif.
