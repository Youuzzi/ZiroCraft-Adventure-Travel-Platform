# Kesiapan DDL dan Keputusan Terbuka

> Status: main per 9 Desember 2026 memuat 100 Prisma tables / 876 scalar columns dan delapan migration, termasuk persistence checkout SG-001 (PR #40), isolasi purpose media SG-008 (PR #46), serta penutupan scope checklist SG-003 (PR #61). Pelacakan kehadiran fisik bukan bagian V1; manifest peserta diturunkan dari Booking terkonfirmasi dan CapacityAllocation yang eligible. PostgreSQL 18.7 clean migration/catalog assertion, preflight/perilaku SG-008, lint, typecheck, test, dan build lulus pada main CI #47932644722. Belum ada deployment production. Dokumen ini memisahkan fondasi teknis dari keputusan bisnis NUN dan gerbang runtime/provider.

## 1. Kondisi desain saat ini

- Logical Schema, Data Dictionary, DDL, dan Prisma pada main selaras pada **100 tabel dan 876 scalar columns** setelah SG-001 (tiga tabel checkout) dan SG-008 (MediaAssetUploadIntent).
- DDL Design memetakan seluruh 100 tabel yang telah diterapkan pada main. Main memiliki delapan migration; migration penutupan scope SG-003 tidak menambah tabel/kolom dan hanya menambahkan CHECK scope ON_TRIP/POST_TRIP yang fail-closed.
- Baseline katalog main memiliki 187 foreign key (33 komposit), 122 unique index non-primary (25 partial/expression), 48 indeks operasional, 198 CHECK constraint, dan 53 trigger. Jumlah ini diverifikasi oleh catalog assertion PostgreSQL 18.7 pada CI main.
- Workflow CI menjalankan Prisma validation/client generation, migration deploy, PostgreSQL catalog assertions, lint, typecheck, tests, dan build. Status setiap perubahan harus mengacu pada run CI yang spesifik
- Tidak ada production deployment. Lulus CI membuktikan migration dapat diterapkan pada database kosong dan katalog yang diharapkan tersedia, bukan bahwa seluruh perilaku runtime/concurrency atau kesiapan produksi sudah tervalidasi.
- Scope NUN ADVENTURE V1 tetap mengecualikan merchandise, penyewaan alat mandiri, dan transportasi/armada mandiri.
- Add-on hanya layanan pelengkap perjalanan. Transportasi boleh menjadi fasilitas/komponen paket atau quotation untuk semua format perjalanan jika sesuai itinerary; penginapan boleh menjadi komponen quotation Private Trip Camping. Tidak ada rental/transportasi mandiri.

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
| Payment plan | FULL 100% atau DEPOSIT_AND_BALANCE dengan satu DP agregat per Booking yang dipilih pada 50%, 60%, atau 70%; balance adalah seluruh sisa kewajiban | Semua Open Trip dan Private Trip mendukung DP; FULL juga tersedia. Pelunasan wajib H-3 sebelum keberangkatan |
| Tenggat DP/pelunasan | Timestamp deadline nullable pada kewajiban/tahap yang relevan | Pelunasan H-3 dan expiry 15 menit untuk instruksi pembayaran awal FULL/DEPOSIT sudah ditetapkan; late-payment mengikuti rekonsiliasi tanpa auto-reactivation. Tidak melunasi sampai H-3 menyebabkan peserta, slot, dan dana yang sudah dibayar hangus tanpa refund. |
| Kebijakan refund | Policy berversi dan snapshot Booking; jangan seed angka contoh | Kebijakan resmi harus disetujui dan ditampilkan sebelum checkout sesuai keputusan go-live |
| Biaya pembatalan | Rule policy/configuration, bukan konstanta aplikasi | Tentukan per jenis pembatalan dan pengecualian |
| Pilihan FULL/DP | Payment plan tersimpan pada kewajiban | CONFIRMED: semua produk Open Trip dan Private Trip mendukung DP; FULL tetap tersedia |
| Booking/payment-instruction expiry | Deadline instruksi awal FULL/DEPOSIT ditetapkan 15 menit sejak instruksi berhasil diterbitkan; `validUntil` dari server adalah otoritas | Implementasikan expiry atomik, pelepasan kapasitas sekali, revoke instruksi, dan rekonsiliasi pembayaran terlambat tanpa auto-reactivation; kebijakan H-3 tetap dipisahkan |
| Private Trip temporary hold | Tidak ada hold default; request/offer tidak menahan kapasitas | Jika ingin hold, tentukan durasi, trigger, pelepasan, dan expiry sebelum fitur diaktifkan |
| Laporan Finance | Catatan biaya, penyesuaian, rekonsiliasi, dan sumber transaksi dipisahkan | Definisikan kas/akrual, pengakuan pendapatan, periode, pajak, dan format laporan sebelum menyebutnya laporan akuntansi formal |

## 4. Keputusan bisnis yang masih harus ditutup sebelum go-live

### 4.1 Model Departure Private Trip
- [x] Model mendukung satu atau beberapa rombongan per Departure tanpa kardinalitas hardcoded.
- `capacity_unit=GROUP`; `capacity_total=1` untuk jadwal khusus satu rombongan, atau lebih besar bila beberapa rombongan boleh berbagi jadwal. Satu Booking mengalokasikan satu unit GROUP dan participant_count menyimpan jumlah orang.
- [x] PrivateTripOffer menyimpan snapshot jadwal yang ditawarkan, Meeting Point (referensi + snapshot bila dipilih), itinerary khusus, line, harga, dan terms. Detail dapat disusun NUN; perubahan setelah SENT membuat revisi baru.

### 4.2 Komponen transportasi dan penginapan dalam paket/quotation
- [x] Transportasi sebagai fasilitas/komponen paket atau quotation dapat digunakan untuk semua format perjalanan jika sesuai itinerary.
- [x] Penginapan dapat dicatat sebagai komponen quotation Private Trip Camping.
- Konten rincian komponen paket/quotation disediakan NUN melalui CMS/Catalog; pengelompokan laporan Finance menggunakan kategori generik yang dirancang ZiroCraft.
- [x] Kategori baris quotation sudah terstruktur sebagai `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`; baris menyimpan deskripsi, kuantitas, dan harga.
- NUN mengisi rincian biaya/komponen Camping melalui CMS/Catalog atau quotation; tidak memerlukan perubahan schema khusus untuk setiap jenis biaya.
- [x] Pastikan transportasi dalam paket tidak berubah menjadi rental kendaraan mandiri; tidak ada armada, sopir, rental, atau inventaris penginapan mandiri.
- Batas tetap: tidak ada modul armada, kendaraan, pengemudi, rental kendaraan, inventaris penginapan, atau transaksi sewa mandiri.

### 4.3 Penyesuaian harga titik kumpul
- [x] Kolom `price_adjustment` memakai numeric bertanda agar dapat menyimpan nilai positif, nol, atau negatif tanpa mengunci arti bisnis.
- Default V1 adalah nol; tidak ada biaya tambahan yang diasumsikan. Jika NUN kelak mengonfigurasi penyesuaian, nilai dan cakupan per peserta/Booking disimpan pada snapshot harga saat checkout. Ini tidak menghambat desain V1.

### 4.4 Peserta dan PII
- [x] Field peserta dan emergency contact ditetapkan: nama sesuai KTP, tanggal lahir, NIK 16 digit, gender, WhatsApp peserta, alamat sesuai KTP untuk SIMAKSI, kode booking pendakian/SIMAKSI, tanpa upload foto KTP, emergency contact name/relationship/phone. WNI-only adalah eligibility policy V1 dan tidak dikirim sebagai field nationality/region. Health/allergy notes optional.
- [x] Setiap peserta memiliki record individual; Data Pemesan terpisah dari data peserta. Satu Booker dapat mengisi seluruh form peserta dalam satu sesi checkout website; tidak ada konfirmasi individual, participant intake link, delivery channel, atau OTP.
- [x] Participant Reference stabil terpisah dari Booking/Payment/Departure Reference; identitas sensitif terenkripsi dan tidak menjadi primary key.
- [x] Akses participant PII dibatasi melalui backend permission; manifest/history tidak menyalin NIK penuh atau dokumen.
- [x] Retention policy versioned dan Legal Hold sudah dimodelkan; durasi per kategori tetap menunggu dasar hukum/operasional.
- [x] Field peserta baseline telah ditetapkan berdasarkan referensi Tiga Dewa Adventure dan keputusan user; kebutuhan dokumen tambahan spesifik gunung/izin tetap hanya ditambahkan bila ada persyaratan resmi baru.

### 4.5 Pembayaran, pembatalan kapasitas, dan refund

- [x] FULL = 100%; DEPOSIT_AND_BALANCE = DP 50%, 60%, atau 70% (nominal dihitung server-side dan dibulatkan ke dua desimal) dan balance adalah seluruh sisa kewajiban.
- [x] Migration SG-001 pada main (PR #40) mengganti CHECK DP tepat 50% menjadi batas minimal 50% dan di bawah 100%; kalkulasi payment service serta integration test batas pada level service masih harus diimplementasikan; validasi batas CHECK PostgreSQL lulus di CI.
- [x] Nominal tahap divalidasi server-side; DP 50%, 60%, atau 70%, balance adalah seluruh sisa kewajiban.
- [Engineering gap PAY-EXCEPTION-001] Under/overpayment atau nominal/tahap yang tidak cocok harus masuk exception/review dan tidak otomatis dianggap lunas. Schema belum memiliki aggregate untuk dana aktual yang belum dapat diakui sebagai PaymentTransaction; desain persistence dan rekonsiliasi merupakan pekerjaan engineering.
- [x] Setiap payout sukses wajib memiliki payout_reference dan proof_media_asset_id; Refund PAID hanya setelah payout sukses memenuhi approved_amount.
- [x] Payout sebagian/multiple payout dinonaktifkan pada baseline V1. Satu Refund yang disetujui memiliki satu payout sukses; percobaan gagal tetap dicatat.
- [x] Kebijakan pembatalan peserta mengikuti Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
- Mekanisme pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering ZiroCraft; tidak perlu meminta NUN menentukan urutan lock atau mekanisme database.
- [x] Pembatalan oleh NUN dipisahkan dari pembatalan peserta. Pilihan pelanggan adalah refund 100% dari dana yang telah diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan.
- [x] Refund V1 dikelola Admin melalui Dashboard setelah pelanggan menghubungi kanal resmi; tidak ada public refund request form. Refund payout dicatat manual dengan bukti transfer dan reference.
- [x] Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, tanpa biaya tambahan, harga sama, mengikuti ketersediaan.
- [x] Forfeiture H-3: peserta yang tidak melunasi sampai tenggat, slot, dan seluruh paid-share peserta hangus tanpa refund; tidak ada toleransi otomatis karena masih berkomunikasi.
- [x] Pembatalan H-0 termasuk rentang di bawah H-7 dan menghasilkan refund 0% serta slot peserta hangus.
- SLA refund publik tidak dijanjikan pada V1; proses pengembalian dana dicatat Admin dan dapat ditangani manual sesuai kemampuan metode pembayaran.
- [ ] NUN menetapkan durasi retensi data per kategori dan dasar hukum/operasional khusus yang wajib dipenuhi.
- [x] Gerbang paid checkout adalah tanggung jawab engineering: checkout berbayar production wajib diblokir sampai kebijakan refund resmi tersedia, dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot versi. Isi kebijakan tetap disediakan dan disetujui NUN.
- Aktor/permission untuk menyetujui pembatalan dan refund ditetapkan melalui desain RBAC dan separation of duties oleh ZiroCraft; tidak menjadi pertanyaan desain untuk NUN.
- Aturan uang dan aturan kapasitas tetap terpisah. Status DP hangus tidak otomatis menentukan status CapacityAllocation.

## 5. Verifikasi teknis setelah baseline migration

| Area | Kondisi aktual | Pekerjaan tersisa |
|---|---|---|
| PostgreSQL | PostgreSQL 18.7 dipakai pada CI | Pastikan provider produksi mendukung major 18 dan tetapkan patch upgrade |
| Migration | Delapan migration main (Prisma baseline, SQL integrity, security, SG-001, SG-008, SG-003 scope closure) berhasil diterapkan pada database kosong di CI | Uji upgrade path dari versi schema sebelumnya dan populated-target preflight sebelum deployment klien |
| Schema catalog | Main CI catalog assertions memverifikasi 100 tables, PK/FK, 187 FK (33 composite), 122 non-primary unique indexes (25 partial/expression), 48 operational indexes, 198 CHECK constraints, dan 53 triggers | Selaraskan assertion dengan setiap migration baru |
| Prisma | Validate dan generate lulus di CI | Pertahankan schema/client sinkron pada setiap perubahan |
| Locking kapasitas | Desain memakai conditional update/row-level lock pada Departure | Tambahkan integration/concurrency tests pada kuota terakhir dan reconciliation counter |
| Locking pembayaran/refund | Urutan lock kanonis terdokumentasi | Tambahkan parallel submission, verification, refund-ceiling, dan payout tests |
| Immutable | Migration menambahkan trigger untuk snapshot/fakta historis dan one-time attempt finalization | Uji privilege runtime role tanpa UPDATE/DELETE untuk tabel append-only |
| Status allowlist | CHECK teknis dibuat dari katalog status/lifecycle | Uji transisi, aktor, permission, deadline, dan terminal-state behavior di application layer |
| Query/index | Partial/functional dan operational indexes sudah dibuat | Jalankan EXPLAIN ANALYZE pada query kritis dengan data representatif |
| Deployment | Belum ada production deployment | Seed/reference data, backup/restore, rollout, monitoring, rollback, dan incident runbook |

## 6. Keputusan bisnis yang masih memerlukan NUN

Butir berikut hanya memerlukan keputusan NUN bila policy/fitur terkait benar-benar akan digunakan pada V1. Tidak semuanya merupakan pertanyaan meeting dan tidak ada yang boleh membuka kembali keputusan yang sudah CONFIRMED.

1. **Penyesuaian harga Meeting Point:** hanya jika NUN menggunakan nilai penyesuaian non-nol. NUN menetapkan nilai komersial dan apakah berlaku per peserta atau per Booking. Jika seluruh Meeting Point berharga sama, gunakan nilai nol dan tidak perlu keputusan tambahan.
2. **Pembatalan yang diminta peserta:** kelayakan, batas waktu, perlakuan DP, nominal refund/potongan, alasan yang diterima, penggantian peserta, dan reschedule. Ini berbeda dari pembatalan oleh NUN yang sudah CONFIRMED.
3. **SLA refund:** titik awal penghitungan dan tenggat yang boleh dijanjikan kepada pelanggan. Jangan menampilkan target tujuh hari atau tenggat lain sebelum ditetapkan.
4. **Konsekuensi pelunasan H-3:** sudah CONFIRMED; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang sudah dibayar hangus tanpa refund.
5. **Retensi data:** durasi per kategori dan dasar hukum/operasional khusus yang wajib dipenuhi NUN. ZiroCraft menentukan mekanisme retensi, Legal Hold, penghapusan, dan propagasi ke backup.
6. **Isi dan versi kebijakan refund resmi:** konten yang akan ditampilkan kepada pelanggan sebelum checkout berbayar production diaktifkan.
7. **Dokumen tambahan per tujuan/izin:** hanya ditinjau jika NUN menunjukkan persyaratan resmi yang spesifik dan menjelaskan kapan persyaratan tersebut berlaku.

Pelepasan CapacityAllocation setelah pembatalan yang sah, urutan transaksi/locking, model exception under/overpayment, penonaktifan partial/multiple payout pada baseline, kategori audit teknis, dan integrasi provider merupakan tanggung jawab engineering ZiroCraft. Tidak perlu menanyakan mekanisme tersebut kepada NUN.

Pilihan DP 50%, 60%, atau 70% dan deadline pelunasan H-3 sudah CONFIRMED. Expiry instruksi pembayaran awal 15 menit dan rekonsiliasi pembayaran terlambat juga CONFIRMED; aturan tersebut tidak berlaku untuk instruksi BALANCE. Konfirmasi Booking setelah pembayaran awal agregat tingkat Booking sebesar 50%, 60%, atau 70% yang terverifikasi, atau pembayaran FULL 100% yang terverifikasi, sudah CONFIRMED. Pembayaran tidak dialokasikan per peserta. Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md).

## 7. Gerbang kesiapan database

- [x] Scope merchandise, rental alat, dan transportasi mandiri dikeluarkan.
- [x] Topologi Public Website, Admin Dashboard, API, dan posisi Finance didokumentasikan.
- [x] Logical Schema, Data Dictionary, DDL, dan Prisma selaras: 100 tabel / 876 kolom dan delapan migration pada main, termasuk CHECK scope SG-003.
- [x] Seluruh 100 tabel Data Dictionary yang diimplementasikan tercakup dalam DDL Design dan Prisma Schema pada main; persistence roster SG-004 tetap menjadi kemampuan implementasi terpisah; pelacakan kehadiran fisik bukan bagian V1.
- [x] Baseline tipe data, FK, delete policy, composite FK, CHECK, partial index, dan locking konseptual terdokumentasi.
- [x] Keputusan bisnis yang belum final dipisahkan sebagai konfigurasi/policy dan tidak dipaksakan menjadi default schema.
- [x] Katalog status/lifecycle teknis dikonsolidasikan.
- [x] Prisma baseline migration 0001 dibuat dan berhasil diterapkan.
- [x] SQL integrity migration 0002 dibuat dan berhasil diterapkan.
- [x] CI menjalankan PostgreSQL 18.7 clean migration deploy dan schema catalog assertions.
- [x] Prisma validation/client generation, lint, typecheck, tests, dan build lulus di CI.
- [ ] Integration/concurrency tests khusus kapasitas, konversi Offer, pembayaran, refund, expiry, Outbox, dan retention worker.
- [ ] Uji privilege runtime role untuk tabel append-only dan akses data sensitif.
- [ ] Upgrade-path test, seed/reference-data strategy, EXPLAIN ANALYZE, backup/restore, serta rollout/rollback production.

## 8. Urutan kerja berikutnya

1. Implementasikan backend modules berdasarkan ownership, API contracts, transaction boundaries, authorization, and acceptance tests yang sudah ditetapkan.
2. Prioritaskan Booking/Payment runtime, Restricted Evidence lifecycle, manifest read model, CMS/Catalog, dan Scheduling sesuai dependency.
3. Implementasikan roster kru sederhana setelah schema/API contract dan migration disetujui.
4. Lengkapi integration/concurrency/security tests, provider/storage adapters, observability, backup/restore, dan deployment gates.
5. Jangan membangun attendance/check-in workflow; konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN.

## Batas implementasi schema

- Persistence checkout SG-001 dan unggahan Restricted Evidence tersedia pada schema main; `PublicBookingAccessGrant` masih menjadi target additive API-ACCESS-001.
- Persistence purpose MediaAsset dan upload intent SG-008 tersedia pada schema main.
- Persistence kesiapan PRE_TRIP bukan bagian dari V1.
- Manifest peserta diturunkan dari peserta Booking yang telah dikonfirmasi dan record CapacityAllocation yang eligible; tidak diperlukan tabel attendance atau API attendance.
- Persistence roster kru Departure sederhana SG-004 tetap menjadi kemampuan implementasi terpisah.

## 9. Rekonsiliasi keputusan klien (6 Desember 2026)

- Pilihan DP ditetapkan 50%, 60%, atau 70%; FULL 100% tetap tersedia. Semua Open Trip dan Private Trip mendukung DP.
- Pelunasan paling lambat H-3 sebelum Departure.
- Data Pemesan dan data peserta dipisahkan; satu Booker dapat mengisi seluruh data peserta dalam satu sesi checkout, tanpa konfirmasi individual peserta. Field wajib dan perlindungan NIK/KTP dijelaskan pada register keputusan.
- Satu bootstrap Owner nyata per instalasi; tidak ada dummy accounts.
- Pembatalan oleh NUN: 100% refund dana yang telah diterima tanpa potongan atau reschedule tanpa biaya tambahan.
- Status keputusan yang belum selesai hanya mengikuti daftar pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Jangan menganggap item engineering sebagai PENDING NUN atau mengubah keputusan CONFIRMED menjadi default baru.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) sebagai indeks keputusan canonical.
