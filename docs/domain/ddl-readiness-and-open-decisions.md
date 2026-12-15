# Kesiapan DDL dan Keputusan Terbuka

> Status: verifikasi source `main` setelah PR #138 menunjukkan 114 Prisma models/tables dan 28 migration directories pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Perbandingan source pada branch dokumentasi PR #98 hanya menunjukkan perubahan dokumentasi dan tidak mengubah Prisma/schema/migration pada PR tersebut. Ini adalah catatan historis dan tidak menggambarkan migration M1–M3 yang kemudian digabung ke `main` melalui PR #128–#138. PostgreSQL 18.7 clean migration/catalog assertion, SG-008/SG-003 behavior probes, Prisma validation/generation, lint, typecheck, tests, dan build lulus pada CI tersebut. Belum ada deployment production. Dokumen ini memisahkan fondasi teknis dari keputusan bisnis NUN dan gerbang runtime/provider.

## 1. Kondisi desain saat ini

- Prisma `main` memiliki **114 models dan 28 migration directories** pada baseline terbaru. Logical Schema dan Data Dictionary telah direkonsiliasi terhadap banyak perubahan M1–M3; pemetaan DDL 100 tabel adalah snapshot historis dan cakupan seluruh 114 model belum boleh dinyatakan lengkap sebelum cross-audit DDL selesai.
- DDL Design masih membawa pemetaan historis 100 tabel; cakupan terhadap 114 Prisma models/tables pada `main` terkini harus direkonsiliasi ulang sebelum dianggap lengkap. Main memiliki 28 migration directories; migration penutupan scope SG-003 tidak menambah tabel/kolom dan hanya menambahkan CHECK scope ON_TRIP/POST_TRIP yang fail-closed.
- Angka katalog 187 foreign key, 122 unique index non-primary, 48 indeks operasional, 198 CHECK, dan 53 trigger berasal dari snapshot historis 100 tabel. Setelah migration M1–M3 pada `main`, hitungan katalog rinci belum diverifikasi ulang; jangan gunakan angka historis tersebut sebagai baseline saat ini.
- Workflow CI menjalankan Prisma validation/client generation, migration deploy, PostgreSQL catalog assertions, lint, typecheck, tests, dan build. Status setiap perubahan harus mengacu pada run CI yang spesifik.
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
| Payment plan | FULL 100% atau DEPOSIT_AND_BALANCE dengan satu DP agregat per Booking tepat 50%; balance adalah seluruh sisa kewajiban | Semua Open Trip dan Private Trip mendukung DP; FULL juga tersedia. Pelunasan wajib H-3 sebelum keberangkatan |
| Tenggat DP/pelunasan | Timestamp deadline nullable pada kewajiban/tahap yang relevan | Pelunasan H-3 dan expiry 15 menit untuk instruksi pembayaran awal FULL/DEPOSIT sudah ditetapkan; late-payment mengikuti rekonsiliasi tanpa auto-reactivation. Tidak melunasi sampai H-3 menyebabkan peserta, slot, dan dana yang sudah dibayar hangus tanpa refund. |
| Kebijakan refund | Persentase/policy pembatalan peserta yang telah dikonfirmasi disimpan sebagai policy berversi dan snapshot Booking; jangan seed angka contoh | NUN menyediakan/menyetujui redaksi konten final untuk dipublikasikan dan ditampilkan sebelum checkout; persentase bisnis tidak menunggu keputusan ulang |
| Pembatalan dan forfeiture | Pembatalan peserta mengikuti jadwal refund/forfeiture yang telah dikonfirmasi; pembatalan Departure oleh NUN mengikuti 100% refund atau reschedule tanpa biaya; remedy setelah TripExecution ABORTED adalah SOP offline | Pertahankan policy/snapshot dan lifecycle terpisah; tidak ada persentase biaya pembatalan baru yang menunggu keputusan NUN untuk V1 |
| Pilihan FULL/DP | Payment plan tersimpan pada kewajiban | CONFIRMED: semua produk Open Trip dan Private Trip mendukung DP; FULL tetap tersedia |
| Booking/payment-instruction expiry | Deadline instruksi awal FULL/DEPOSIT ditetapkan 15 menit sejak instruksi berhasil diterbitkan; `validUntil` dari server adalah otoritas | Implementasikan expiry atomik, pelepasan kapasitas sekali, revoke instruksi, dan rekonsiliasi pembayaran terlambat tanpa auto-reactivation; kebijakan H-3 tetap dipisahkan |
| Private Trip temporary hold | Tidak ada hold default; request/offer tidak menahan kapasitas | Jika ingin hold, tentukan durasi, trigger, pelepasan, dan expiry sebelum fitur diaktifkan |
| Laporan Finance | Finance V1 adalah finance-lite: catatan biaya, penyesuaian, rekonsiliasi, dan sumber transaksi dipisahkan; bukan general ledger atau mesin akuntansi/pajak | Jangan menyebut output V1 sebagai laporan akuntansi formal; kas/akrual, pengakuan pendapatan, pajak, dan format akuntansi formal berada di luar scope V1 |

## 4. Rekonsiliasi baseline dan gerbang engineering sebelum go-live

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
- [x] Baseline DataRetentionPolicy versioned dan LegalHoldCase/subject sudah dimodelkan pada main. Generic RetentionSubject + RetentionAssignment, typed FK, policy-version provenance, per-target propagation, dan Legal Hold race contract merupakan target desain yang terdokumentasi pada branch dokumentasi; schema `main` belum memiliki model generik tersebut. PR #137 hanya menambah RetentionSubject/Assignment polymorphic untuk MediaAsset cleanup, bukan generic Booking/Participant retention. Durasi dan dasar hukum per kategori tetap menunggu NUN/legal owner.
- [x] Field peserta baseline telah ditetapkan berdasarkan referensi Tiga Dewa Adventure dan keputusan user; kebutuhan dokumen tambahan spesifik gunung/izin tetap hanya ditambahkan bila ada persyaratan resmi baru.

### 4.5 Pembayaran, pembatalan kapasitas, dan refund

- [x] FULL = 100%; DEPOSIT_AND_BALANCE = DP tepat 50% (nominal dihitung server-side dan dibulatkan ke dua desimal) dan balance adalah seluruh sisa kewajiban.
- [x] M1B pada main sudah menegakkan CHECK DP tepat 50%. Guard legacy rentang 50% sampai kurang dari 100% telah disupersede; tidak diperlukan migration tambahan untuk batas DP.
- [x] Nominal tahap divalidasi server-side; DP tepat 50%, balance adalah seluruh sisa kewajiban.
- [x] Policy bisnis hanya DP tepat 50%; CHECK M1B pada main sudah membatasi DP tepat 50%; tidak ada migration tambahan untuk memperketat batas DP. Migration wajib preflight kewajiban lama dan berhenti bila menemukan DP bukan 50%; jangan mengubah riwayat nominal secara otomatis. Client hanya memilih payment plan dan application service menghitung DP otomatis.
- [x] Ledger alokasi immutable per peserta, adjustment append-only, relasi Refund ke peserta, dan sumber multi-transaksi DP/BALANCE telah tersedia pada schema/migration `main` melalui M3A. Runtime orchestration, adjustment operations, locking, dan acceptance evidence tetap harus dinilai terpisah.
- [x] PaymentException, PaymentExceptionApplication, PaymentExceptionResolution, dan return-payout attempt telah tersedia pada schema/migration `main` melalui M3B. Ketersediaan persistence tidak otomatis menyatakan seluruh alur API/provider runtime selesai.
- [x] Setiap payout sukses wajib memiliki payout_reference dan proof_media_asset_id; M1D pada `main` menegakkan satu payout sukses per Refund dengan UNIQUE (`refund_id`) dan amount tepat sama dengan approved_amount.
- [x] Payout parsial terhadap approved_amount dan multiple successful payout dinonaktifkan pada baseline V1. Nilai Refund boleh parsial terhadap paid-share peserta sesuai policy; satu payout sukses harus sama dengan approved_amount. M1D telah menegakkan UNIQUE (`refund_id`) pada `main`; percobaan gagal tetap dicatat terpisah.
- [x] Kebijakan pembatalan peserta mengikuti Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
- Mekanisme pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering ZiroCraft; tidak perlu meminta NUN menentukan urutan lock atau mekanisme database.
- [x] Dampak pembatalan per peserta telah ditetapkan dan persistence lifecycle peserta serta scope BOOKING/PARTICIPANT tersedia pada `main` melalui M2D. Runtime transaction/locking dan populated-database preflight tetap merupakan gerbang terpisah.
- [x] Pembatalan oleh NUN dipisahkan dari pembatalan peserta. Pilihan pelanggan adalah refund 100% dari dana yang telah diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan.
- [x] Refund V1 dikelola Admin melalui Dashboard setelah pelanggan menghubungi kanal resmi; tidak ada public refund request form. Refund payout dilakukan melalui API Midtrans hanya bila metode mendukung; jika tidak, Admin mencatat pengembalian manual dengan bukti transfer dan reference.
- [x] Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, tanpa biaya tambahan, harga sama, mengikuti ketersediaan.
- [x] Forfeiture H-3: peserta yang tidak melunasi sampai tenggat, slot, dan seluruh paid-share peserta hangus tanpa refund; tidak ada toleransi otomatis karena masih berkomunikasi.
- [x] Pembatalan H-0 termasuk rentang di bawah H-7 dan menghasilkan refund 0% serta slot peserta hangus.
- SLA refund publik tidak dijanjikan pada V1; proses pengembalian dana dicatat Admin dan dapat ditangani manual sesuai kemampuan metode pembayaran.
- [ ] NUN menetapkan durasi retensi data per kategori dan dasar hukum/operasional khusus yang wajib dipenuhi.
- [x] Gerbang paid checkout adalah tanggung jawab engineering: checkout berbayar production wajib diblokir sampai kebijakan refund resmi tersedia, dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot versi. Isi kebijakan tetap disediakan dan disetujui NUN.
- Aktor/permission untuk menyetujui pembatalan dan refund ditetapkan melalui desain RBAC dan separation of duties oleh ZiroCraft; tidak menjadi pertanyaan desain untuk NUN.
- Aturan uang dan aturan kapasitas tetap terpisah. Status DP hangus tidak otomatis menentukan status CapacityAllocation.

### 4.6 Profil Tim dan Pemandu — tambahan scope 10 Desember 2026

- [x] Keputusan scope V1 disetujui Owner dan termasuk nilai proyek Rp7.800.000; profil dikelola Admin sebagai konten CMS terstruktur.
- [x] Bentuk aggregate konseptual ditetapkan: `TeamMemberProfile`, `TeamMemberProfileRevision`, dan `TeamMemberProfileRevisionMedia`; terpisah dari `CrewProfile` dan `DepartureCrewRosterEntry`.
- [x] Field editorial, kategori, slug, status aktif/arsip, draft/published pointer, revision immutable, dan asosiasi media `CMS_CONTENT` terdokumentasi pada Logical Schema, Data Dictionary, dan DDL Design.
- [x] Kontrak target Admin/public API, permission, audit, WhatsApp CTA, dan acceptance test tersedia pada dokumen terkait.
- [x] Schema/migration, FK komposit owner-revision, status/constraint publikasi, indeks, relasi media, serta TeamMemberProfile Admin/Public backend tersedia pada branch PR #137; belum tersedia pada `main` sebelum merge.
- [ ] Sebelum merge/deployment, lakukan diff review, populated-database/storage preflight, verifikasi role mapping, dan bukti staging.
- [ ] Integrasi Admin UI dan public directory/detail UI pada repository frontend, serta browser E2E lintas backend/frontend, tetap pekerjaan terpisah.
- [ ] CTA hanya membuka WhatsApp dengan nomor resmi SiteConfiguration dan template NUN; tidak membuat Booking, PrivateTripRequest, Offer, kapasitas, pembayaran, atau assignment.

## 5. Verifikasi teknis setelah baseline migration

| Area | Kondisi aktual | Pekerjaan tersisa |
|---|---|---|
| PostgreSQL | PostgreSQL 18.7 dipakai pada CI | Pastikan provider produksi mendukung major 18 dan tetapkan patch upgrade |
| Migration | 28 migration directories pada `main` berhasil divalidasi melalui clean PostgreSQL migration/catalog CI | Uji upgrade path dari versi schema sebelumnya dan populated-target preflight sebelum deployment klien |
| Schema catalog | Main CI catalog assertions menegakkan minimum pasca-M3B2: 113 application tables/PK, 232 FK (49 composite), 151 non-primary unique indexes (29 partial/expression), 66 operational indexes, 234 CHECK constraints, dan 84 user triggers | Audit ulang hitungan katalog aktual setelah migration tambahan; jangan gunakan snapshot historis 100 tabel sebagai angka terkini |
| Prisma | Validate dan generate lulus di CI | Pertahankan schema/client sinkron pada setiap perubahan |
| Locking kapasitas | Desain memakai conditional update/row-level lock pada Departure | Tambahkan integration/concurrency tests pada kuota terakhir dan reconciliation counter |
| Locking pembayaran/refund | Urutan lock kanonis terdokumentasi | Tambahkan parallel submission, verification, refund-ceiling, satu payout sukses per Refund (UNIQUE refund_id), dan payout-attempt retry tests |
| Immutable | Migration menambahkan trigger untuk snapshot/fakta historis dan one-time attempt finalization | Uji privilege runtime role tanpa UPDATE/DELETE untuk tabel append-only |
| Status allowlist | CHECK teknis dibuat dari katalog status/lifecycle | Uji transisi, aktor, permission, deadline, dan terminal-state behavior di application layer |
| Query/index | Partial/functional dan operational indexes sudah dibuat | Jalankan EXPLAIN ANALYZE pada query kritis dengan data representatif |
| Deployment | Belum ada production deployment | Seed/reference data, backup/restore, rollout, monitoring, rollback, dan incident runbook |

## 6. Informasi NUN yang masih diperlukan sebelum aktivasi tertentu

Tidak ada keputusan bisnis yang saat ini menunggu konfirmasi untuk desain sistem Core V1. Penanganan peserta dan remedy komersial bila TripExecution ABORTED setelah perjalanan dimulai merupakan SOP/internal NUN di luar workflow Core; Core hanya mencatat lifecycle ABORTED dan Departure History, tanpa refund/kompensasi/reschedule otomatis atau perubahan Booking, Payment, Refund, maupun CapacityAllocation. Perlakuan unpaid remainingAmount peserta CANCELLED sebelum H-3 telah dikonfirmasi pada 10 Desember 2026: unpaid remainder dikeluarkan dari collectibleBalance, tidak dialihkan ke peserta lain, dan paid-share mengikuti refund policy snapshot. Hal lain di bawah ini merupakan materi onboarding atau gerbang operasional sebelum aktivasi, bukan alasan untuk mengulang discovery:

1. **Retensi data:** NUN perlu memasok durasi dan dasar hukum/operasional per kategori sebelum production retention policy diaktifkan. ZiroCraft tetap menentukan mekanisme konfigurasi, Legal Hold, penghapusan, dan propagasi ke backup.
2. **Persyaratan dokumen per tujuan/izin:** hanya ditambahkan bila NUN menunjukkan ketentuan resmi spesifik dari otoritas tujuan. Tidak ada upload foto KTP pada NUN V1; checkout cukup meminta NIK.
3. **Kebijakan refund yang ditampilkan:** aturan bisnis sudah ditetapkan mengikuti Tigadewa dan disimpan sebagai snapshot saat Booking. NUN menyediakan/menyetujui redaksi konten final untuk ditampilkan melalui CMS; ini bukan keputusan ulang atas persentase refund.
4. **Materi onboarding:** kontak resmi, identitas visual/logo final, dan dokumen pendaftaran merchant Midtrans. Domain dan hosting dibeli terpisah oleh NUN.

SLA refund publik tidak dijanjikan pada V1. Penyesuaian harga Meeting Point default nol; bila kelak NUN mengonfigurasi nilai non-nol, perubahan dilakukan melalui konfigurasi dan snapshot harga, bukan pertanyaan yang menghalangi rancangan saat ini.

Pelepasan CapacityAllocation, urutan transaksi/locking, model exception under/overpayment, alokasi pembayaran internal per peserta, provider integration, serta kontrol audit merupakan tanggung jawab engineering ZiroCraft. Tidak perlu menanyakan mekanisme tersebut kepada NUN.

DP tepat 50%, FULL 100%, deadline pelunasan H-3, expiry instruksi awal 15 menit, rekonsiliasi pembayaran terlambat, konfirmasi Booking setelah pembayaran awal terverifikasi, refund Tigadewa, reschedule, forfeiture H-3/H-0, dan input NIK tanpa upload KTP sudah CONFIRMED. Penanganan peserta/remedy setelah TripExecution ABORTED adalah SOP internal NUN di luar Core; unpaid share peserta CANCELLED sebelum H-3 telah CLOSED pada 10 Desember 2026. Pembayaran provider tetap agregat per Booking dan ledger alokasi internal per peserta menjadi dasar paid-share/refund/forfeiture. Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md).

## 7. Gerbang kesiapan database

- [x] Scope merchandise, rental alat, dan transportasi mandiri dikeluarkan.
- [x] Topologi Public Website, Admin Dashboard, API, dan posisi Finance didokumentasikan.
- [x] Baseline Logical Schema, Data Dictionary, DDL, dan Prisma pada main selaras pada snapshot historis sebelum PR #128–#136: 100 tabel / 876 kolom dan delapan migration; baseline `main` terkini memiliki 114 model dan 28 direktori migration, termasuk CHECK scope SG-003. Angka ini hanya baseline main; target design baru (termasuk RetentionSubject/RetentionAssignment) belum termasuk hitungan dan belum diimplementasikan.
- [x] Klaim cakupan seluruh tabel pada DDL/Data Dictionary perlu diverifikasi ulang terhadap baseline `main` terkini yang memiliki 114 model dan 28 direktori migration; jangan menganggap seluruh target design tambahan telah menjadi persistence hanya karena tercantum pada dokumen. Persistence roster SG-004 tetap menjadi kemampuan implementasi terpisah; pelacakan kehadiran fisik bukan bagian V1.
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
2. Setelah gerbang Docs-First dan otorisasi implementasi, prioritaskan alur Booking/Payment, CMS/Catalog termasuk TeamMemberProfile, manifest read model, dan Scheduling sesuai dependency. Restricted Evidence bukan kebutuhan aktif NUN V1; lifecycle hanya dibangun bila instalasi lain mengaktifkannya berdasarkan policy yang sah.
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

- DP ditetapkan tepat 50%; FULL 100% tetap tersedia. Semua Open Trip dan Private Trip mendukung DP.
- Pelunasan paling lambat H-3 sebelum Departure.
- Data Pemesan dan data peserta dipisahkan; satu Booker dapat mengisi seluruh data peserta dalam satu sesi checkout, tanpa konfirmasi individual peserta. Field wajib dan perlindungan NIK/KTP dijelaskan pada register keputusan.
- Satu bootstrap Owner nyata per instalasi; tidak ada dummy accounts.
- Pembatalan oleh NUN: 100% refund dana yang telah diterima tanpa potongan atau reschedule tanpa biaya tambahan.
- Status keputusan yang belum selesai hanya mengikuti daftar pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Jangan menganggap item engineering sebagai PENDING NUN atau mengubah keputusan CONFIRMED menjadi default baru.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) sebagai indeks keputusan canonical.


## 10. MediaAsset lifecycle migration readiness — OPEN — ENGINEERING

The target schema is not migration-ready merely because the clean baseline migration succeeds. Before implementation/activation, the following gates must be completed in order:

1. **Read-only inventory:** enumerate every MediaAsset/UploadIntent row, every CMS/Catalog/Finance reference, all four typed Finance source consumers, all Outbox pending/leased/dead-letter rows, Retention/Legal Hold subjects, provider object versions, and backup/version metadata. Produce stable disposition counts and quarantine identifiers.
2. **Expand-only migration:** add nullable MediaAsset version/latch/tombstone fields and UploadIntent deletion timestamps/state values; reuse existing `outbox_messages`. Keep all API/worker feature flags OFF. No default version or fabricated deletion timestamp.
3. **Retention/Legal Hold mapping:** create typed RetentionSubject/Assignment target and direct LegalHoldSubject FK only after deterministic legacy subject mapping. Unresolved legacy holds block affected targets; retain legacy columns until full verification. Legacy `retention_days` positive values alone backfill to canonical value + DAY; NULL/0/invalid on ACTIVE policies are quarantined and block worker activation until explicitly corrected or retired. Preflight reports migrated-positive, retained legacy, quarantined, and manually resolved counts.
4. **Finance source dependency:** verify that RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, and Expense attachment relations exist before creating archive-source FKs. If any source relation depends on a separate PaymentException/Finance schema migration, this lifecycle migration must depend on it rather than invent a stub relation.
5. **Archive/source-map constraints:** enforce archive generation uniqueness, immutable exact source version, required archive metadata, same-MediaAsset composite identity, exactly one typed source, complete mapping of every live Finance FK consumer, and ON DELETE RESTRICT. An exactly-one CHECK by itself is insufficient.
6. **Guard/trigger sequencing:** preflight old references; add nullable fields/indexes; install new source/association guards only after referenced relations exist; replace dependent functions before dropping obsolete triggers; validate FK/CHECK after deterministic data disposition; assert both new guards and removal of obsolete KTP/upload-only guards when relevant.
7. **Version proof:** populate `storage_object_version` only from verified provider version metadata. Null/unverifiable legacy objects remain quarantined/no-action; never derive a provider version from key, checksum, timestamp, or current object listing alone.
8. **Worker gates:** Outbox producers first; orphan cleanup and Finance archive copy separately allowlisted; original-object deletion remains OFF until archive VERIFIED, source map complete, Legal Hold rechecked, exact-version restore reconciliation and all race/security tests pass.
9. **Upgrade/restore proof:** CI must cover clean deploy and supported populated upgrade; catalog assertions include types/nullability/defaults/FK delete actions/partial indexes/trigger dependencies. Restore drill must cover DB/object-store split points and resurrected object versions before traffic.
10. **No rollback by clearing state:** committed deletion reservation/start latches are irreversible. Disable workers and recover forward; never clear latches or delete archive/tombstone data as rollback.

This is an engineering gate, not a NUN client decision. No production activation until provider/versioning/encryption/key recovery, legal basis and category retention policy, source inventory, and restore evidence are approved.


### Cross-audit Retention/Finance readiness confirmation — 12 Desember 2026

- Logical Schema, Data Dictionary, DDL Design, and Transaction Specifications agree on the target RetentionAssignment/Legal Hold and Finance archive/source-map contracts within the reviewed scope. No new client business decision was introduced; legal basis and category retention durations remain NUN/legal-owner inputs before policy activation.
- Clean migration CI is not populated-client preflight, provider object-version proof, encryption/key-recovery validation, runtime behavior, or split-point restore evidence. M4A–M4D and M3B–M3D remain gated target work; no production deletion/archive worker may be enabled from documentation/CI alone.
