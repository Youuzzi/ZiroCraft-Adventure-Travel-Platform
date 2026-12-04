# Kesiapan DDL dan Keputusan Terbuka

> Status: Gerbang review sebelum migration, 4 Desember 2026. Dokumen ini memisahkan keputusan yang dapat dimodelkan secara konfigurabel dari keputusan bisnis/teknis yang benar-benar harus ditutup sebelum DDL atau sebelum go-live. Belum ada migration SQL.

## 1. Kondisi desain saat ini

- Skema logis dan data dictionary mencakup 81 tabel setelah penambahan `product_media`, `package_inclusions`, `itinerary_variants`, `booking_cancellation_requests`, `refund_payouts`, dan `refund_payout_attempts`.
- Data dictionary mendefinisikan 596 kolom eksplisit setelah rekonsiliasi media katalog, paket, Meeting Point, Cancellation, Refund, dan product-bound Private Trip Offer.
- Rancangan DDL mencakup 81 tabel; cakupan nama tabel sudah cocok, tetapi audit komposit dan konsistensi kolom tetap dilanjutkan.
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
| Nominal/persentase DP | Kolom nominal/persentase pada konfigurasi paket/penawaran dan PaymentObligation | NUN ADVENTURE menetapkan nilai, tahap, dan produk yang mengizinkan DP |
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
- [ ] Apakah PrivateTripOffer harus mengunci tanggal/jam, Meeting Point, dan itinerary final sebelum pelanggan menerima offer, atau boleh disepakati setelah acceptance?
- [ ] Jika satu Departure dapat dipakai beberapa rombongan, apa batas dan unit kapasitasnya?
- Rekomendasi awal: pertahankan konfigurasi `capacity_unit` dan jangan menambahkan UNIQUE satu Departure per Booking sampai model operasi dikonfirmasi.

### 4.2 Komponen transportasi dan penginapan dalam paket/quotation
- [x] Transportasi sebagai fasilitas/komponen paket atau quotation dapat digunakan untuk semua format perjalanan jika sesuai itinerary.
- [x] Penginapan dapat dicatat sebagai komponen quotation Private Trip Camping.
- [ ] Konfirmasi rincian komponen dan kebutuhan pengelompokan laporan Finance.
- [x] Kategori baris quotation sudah terstruktur sebagai `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`; baris menyimpan deskripsi, kuantitas, dan harga.
- [ ] Konfirmasi rincian jenis biaya Camping yang benar-benar akan digunakan serta kebutuhan pengelompokan laporan Finance.
- [x] Pastikan transportasi dalam paket tidak berubah menjadi rental kendaraan mandiri; tidak ada armada, sopir, rental, atau inventaris penginapan mandiri.
- Batas tetap: tidak ada modul armada, kendaraan, pengemudi, rental kendaraan, inventaris penginapan, atau transaksi sewa mandiri.

### 4.3 Penyesuaian harga titik kumpul
- [ ] Apakah `departure_meeting_points.price_adjustment` boleh negatif (diskon), atau hanya nol/positif (biaya tambahan)?
- Keputusan ini memengaruhi CHECK constraint DDL dan kalkulasi harga.

### 4.4 Peserta dan PII
- [ ] Tetapkan field wajib peserta untuk operasional dan keselamatan.
- [ ] Tetapkan apakah emergency contact wajib untuk semua peserta atau hanya peserta tertentu.
- [ ] Tetapkan data sensitif yang benar-benar diperlukan, siapa yang boleh melihat, serta retensi/penghapusannya.
- Rekomendasi: minimalkan PII; jangan menambahkan identitas sensitif hanya untuk kemungkinan penggunaan di masa depan.

### 4.5 Pembayaran, pembatalan kapasitas, dan refund
- [ ] Apakah pembayaran DP harus tepat sesuai nominal, atau kurang/lebih boleh masuk proses review/penyesuaian?
- [ ] Apakah bukti payout refund berupa reference string cukup atau wajib lampiran bukti?
- [ ] Apakah payout sebagian/beberapa transfer diizinkan atau wajib satu transfer penuh?
- [ ] Taksonomi actor dan kategori alasan cancellation yang dipakai NUN; kode dapat dikelola konfigurabel tanpa seed asumsi.
- [ ] Apakah checkout boleh dibuka sebelum kebijakan refund resmi tersedia dan ditampilkan untuk persetujuan?
- [ ] Saat pembatalan pelanggan diterima, apakah alokasi kapasitas langsung dilepas untuk dijual kembali, termasuk ketika DP/biaya pembatalan hangus, atau ada kondisi slot tetap ditahan?
- Aturan uang (hangus/refund) dan aturan kapasitas (tetap ditahan/dilepas) adalah keputusan terpisah. Status DP hangus tidak otomatis menentukan status CapacityAllocation.
- Angka kebijakan tidak boleh diisi dengan contoh atau asumsi.

## 5. Keputusan teknis yang perlu diverifikasi sebelum migration

| Area | Rekomendasi | Syarat penutupan |
|---|---|---|
| Versi PostgreSQL | Baseline V1 PostgreSQL 18; mulai validasi dengan patch 18.7 | Pin image PostgreSQL 18.7 pada CI/dev; cek dukungan provider dan update patch sebelum produksi |
| Locking kapasitas | READ COMMITTED dengan conditional UPDATE atau row-level lock pada Departure | Uji dua request bersamaan pada kuota terakhir dan reconciliation counter |
| Locking pembayaran/refund | Ikuti urutan lock kanonis pada spesifikasi transaksi | Uji submission/verifikasi/refund paralel dan ceiling refund |
| Immutable | Runtime role tidak memiliki UPDATE/DELETE pada tabel append-only; operasi administratif terpisah dan diaudit | Uji privilege dengan role runtime nyata; trigger tambahan hanya jika diperlukan sebagai defense-in-depth |
| `updated_at` | Aplikasi memperbarui kolom pada setiap mutasi | Uji semua repository/use case yang melakukan update |
| Status allowlist | Susun daftar status final per tabel dari state machine dan API contract | Tidak boleh menebak status untuk mengisi CHECK |
| Urutan migration | Buat tabel berdasarkan urutan topologis; FK siklik/komposit ditambahkan setelah target tersedia | Jalankan migration dari database kosong dan upgrade path |
| Prisma | Prisma schema/migrations menjadi sumber kebenaran repository; SQL khusus untuk constraint/locking hanya bila diperlukan dan diuji | Validasi schema, migrate deploy, generate, dan integration tests |

## 6. Hal yang tidak boleh ditunda sampai setelah DDL

Hal berikut harus jelas agar constraint dan relasi tidak salah:
1. Kapan jadwal/Meeting Point/itinerary final dibekukan pada Offer; struktur mendukung jadwal dibuat saat Offer diterima dan dikonversi.
2. Aturan tanda `price_adjustment` titik kumpul.
3. Allowlist status final untuk seluruh tabel yang diberi CHECK.
4. Kolom dan relasi yang benar-benar dibutuhkan untuk data peserta/PII.
5. Apakah bukti payout refund perlu media attachment atau referensi saja.
6. Kapan alokasi kapasitas dilepas setelah pembatalan pelanggan, terpisah dari perhitungan DP hangus/refund.
7. Apakah satu Refund dapat memiliki payout sebagian/beberapa transfer; struktur attempt/payout sudah dipisahkan, tetapi aturan operasionalnya tetap menunggu owner.
8. Taksonomi kategori alasan cancellation, serta siapa yang boleh memutus pembatalan oleh operator/force majeure.

Keputusan DP/refund dan laporan Finance dapat tetap berupa konfigurasi/policy, tetapi tidak boleh diaktifkan tanpa keputusan bisnis tertulis.

## 7. Gerbang kesiapan DDL

- [x] Scope merchandise, rental alat, dan transportasi mandiri dikeluarkan.
- [x] Topologi Public Website, Admin Dashboard, API, dan posisi Finance didokumentasikan.
- [x] 81 tabel logical schema tercakup pada DDL design.
- [x] Audit silang jumlah 81 tabel dan 596 kolom eksplisit telah diperbarui; pemeriksaan FK komposit masih berjalan.
- [x] Baseline tipe data, FK, delete policy, dan locking konseptual terdokumentasi.
- [ ] Keputusan bisnis penghambat DDL pada bagian 4 ditutup atau dimodelkan secara eksplisit.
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

1. Tutup keputusan kardinalitas Departure Private Trip dan tanda penyesuaian titik kumpul.
2. Finalisasi model cancellation request, refund decision, payout attempt, field peserta/PII minimal, kebutuhan bukti payout, dan aturan pelepasan kapasitas saat pembatalan.
3. Finalisasi state machine dan allowlist per aggregate; gunakan [katalog status dan lifecycle domain](./status-lifecycle-catalog.md) sebagai satu sumber review.
4. Jalankan PostgreSQL 18.7 pada CI/dev, verifikasi kompatibilitas Prisma/provider, dan uji privilege database runtime.
5. Rekonsiliasi data dictionary, API contract, serta DDL terhadap keputusan yang sudah ditutup.
6. Baru buat migration SQL/Prisma pertama, jalankan pada database kosong, lalu lakukan integration dan concurrency tests.

Tidak ada migration SQL yang dibuat oleh dokumen ini. Keputusan bisnis yang belum disetujui tidak boleh diubah menjadi default aktif.
