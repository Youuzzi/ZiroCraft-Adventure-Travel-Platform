# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status audit 15 Desember 2026. `main` pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memiliki 114 Prisma models/tables dan 28 migration directories; CI post-merge #2659 SUCCESS. Branch PR #137 memiliki 120 models dan 37 migration directories, tetapi PR masih Draft/Open dan belum digabung. Perubahan PR #137 tidak boleh dianggap sebagai bagian dari `main`.

## 1. Tujuan dan sumber kebenaran

Dokumen ini memeriksa konsistensi Logical Schema, Data Dictionary, DDL Design, Prisma Schema, dan migration SQL. Dokumen ini tidak menggantikan keputusan bisnis, kontrak API, atau bukti runtime.

- Keputusan bisnis NUN: [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md) dan [Alur Bisnis](../business/business-workflows.md).
- Relasi dan invariant domain: [Logical Schema](./postgresql-logical-schema.md) dan [Spesifikasi Transaksi](./transaction-specifications.md).
- Tipe, nullability, dan objek fisik: [Data Dictionary](./postgresql-data-dictionary.md), [DDL Design](./postgresql-ddl-design.md), Prisma Schema, dan migration SQL.
- Allowlist status/transisi: [Katalog Status dan Lifecycle](./status-lifecycle-catalog.md).

Jika ada perbedaan, status schema harus ditentukan dari Prisma dan migration `main` yang benar-benar tersedia; desain target atau dokumen PR yang belum digabung tidak boleh disebut sebagai implementasi `main`.

## 2. Baseline schema dan status paket

| Paket | Status pada `main` | Batas yang masih perlu dibuktikan |
|---|---|---|
| M1A — SG-001 cleanup | Menghapus `TemporaryRestrictedUpload`, upload KTP, guard `KTP_FRONT`, dan dependency deferred checkout terhadap evidence. Nama alamat menjadi `registered_address_ciphertext` dengan ciphertext dipertahankan. | Populated-database dan inventaris object historis sebelum deployment klien; runtime checkout tetap terpisah. |
| M1B — DP/Booker integrity | DP `DEPOSIT_AND_BALANCE` tepat 50%; Booker `full_name` wajib nonblank. | Preflight kewajiban historis; tidak boleh mengubah nominal uang lama secara otomatis. |
| M1C — CapacityAllocation | FK komposit historis yang menghalangi reschedule telah dihapus; FK Booking dan Departure independen dipertahankan. | Runtime wajib memastikan allocation ACTIVE cocok dengan `Booking.departure_id`; allocation RELEASED boleh menunjuk Departure historis. |
| M1D — Refund payout | Satu payout sukses per Refund ditegakkan oleh unique constraint. | Preflight data lama untuk duplikasi payout sukses. |
| M2A — Public access grants | Persistence grant akses Booker dan Private Trip Request tersedia pada `main`. | Cookie issuance, public read/accept/decline, revocation runtime, dan E2E harus dinilai terpisah. |
| M2D — Participant lifecycle | Status `ACTIVE/CANCELLED/FORFEITED`, scope cancellation `BOOKING/PARTICIPANT`, relasi peserta, dan constraint aktif tersedia pada `main`. | Runtime transaction, locking, idempotency, dan E2E pembatalan/forfeiture. |
| M2E — Departure crew roster | `CrewProfile` dan `DepartureCrewRosterEntry` tersedia pada `main`; roster administratif sederhana tidak memiliki workflow konfirmasi kru. | Bukti UI Admin dan E2E; tidak ada handoff ke `CrewAssignment`. |
| M2G — Audit provenance | Perubahan actor provenance AuditEvent tersedia pada `main`. | Konsistensi pemakaian actor provenance pada setiap use case runtime. |
| M3A — Participant allocation | Ledger alokasi immutable per peserta, adjustment append-only, Refund peserta, dan sumber transaksi DP/BALANCE tersedia pada `main`. | Orchestration runtime, locking, adjustment operations, attribution preflight, dan E2E. |
| M3B — PaymentException | Persistence dan lifecycle receipt, application, resolution, serta return-payout attempt tersedia pada `main`. | Adapter Midtrans, alur Admin exception, proof upload, dan E2E. |
| M3B2 — RefundPayoutException | Persistence/lifecycle exceptional payout cash-out tersedia pada `main` dan tetap Payment-owned. | Integrasi provider, proof runtime, dan E2E. |
| M3C — Typed reconciliation | Typed source refinement dan lifecycle rekonsiliasi tersedia pada `main`. | Importer/exporter, rekonsiliasi statement nyata, dan E2E deployment. |
| M3E/M3F | Expense void dan FinanceAdjustment reversal/idempotency tersedia pada `main`. | Integrasi UI/operasional dan bukti E2E sesuai readiness. |

## 3. Invariant bisnis yang harus tercermin pada schema

- Satu Booking memiliki satu `PaymentObligation` agregat. Pilihan pembayaran pelanggan NUN V1 hanya FULL 100% atau DP tepat 50% lalu satu pelunasan seluruh sisa.
- Transaksi provider tetap agregat per Booking. `PaymentTransactionParticipantAllocation` adalah ledger internal untuk paid-share, remaining amount, refund, dan forfeiture; bukan transaksi provider atau status pembayaran publik per peserta.
- `PaymentSubmission` dan `PaymentVerification` adalah ekstensi generik pembayaran manual untuk instalasi lain; keduanya bukan alur pembayaran NUN V1 Midtrans. NUN V1 tidak memiliki upload bukti pembayaran pelanggan atau `PAYMENT_PROOF` pada checkout.
- Peserta memiliki lifecycle `ACTIVE`, `CANCELLED`, dan `FORFEITED`. Peserta terminal dikeluarkan dari manifest dan collectible balance; pembatalan satu peserta tidak otomatis membatalkan peserta lain atau melepas CapacityAllocation.
- Refund peserta memakai policy snapshot H-14+ 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari paid-share peserta. Satu Refund memiliki satu payout sukses; attempt gagal tetap dicatat.
- Pelunasan yang belum selesai sampai H-3 menyebabkan peserta terkait `FORFEITED`; paid-share hangus tanpa refund dan unpaid remainder tidak lagi ditagih. Status Booking dan gross PaymentObligation tidak ditulis ulang untuk menyamarkan fakta historis.
- NUN V1 tidak memiliki attendance/check-in, present/absent, actual-departure, atau PRE_TRIP readiness persistence. Kolom nullable attendance historis pada Departure History dipertahankan hanya untuk kompatibilitas schema dan tidak diisi.
- Foto/scan KTP tidak dikumpulkan. NIK diketik sebagai teks dan dienkripsi sebelum persistence; `registered_address_ciphertext` adalah alamat terdaftar yang diketik, bukan file KTP.

## 4. Batas `main` dan PR #137

### Sudah tersedia pada `main`

- Baseline 114 Prisma models/tables dan 28 migration directories.
- M1A–M1D, M2A, M2D, M2E, M2G, M3A, M3B, M3B2, M3C, M3E, dan M3F sesuai cakupan paket masing-masing.
- SG-008 purpose isolation baseline: purpose MediaAsset, association-purpose guard, publication guard, dan financial claim guard yang sudah ada pada `main`.
- M3D Finance export, typed RetentionSubject/Assignment dan direct Legal Hold subject linkage, Finance evidence archive/source map, serta archive/worker lifecycle bukan bagian dari paket yang dinyatakan tersedia pada `main` dalam audit ini.

### Hanya pada branch PR #137 sampai PR digabung

- Penambahan Media Runtime termasuk lifecycle/latch/tombstone dan runtime filesystem lokal dengan ClamAV.
- Team Directory: schema, migration, API backend, CMS/public read backend, dan media association profil.
- Branch memiliki 120 Prisma models dan 37 migration directories. Angka ini bukan baseline `main`.
- CI clean migration pada PR tidak menggantikan populated-database preflight, provider/object inventory, staging E2E, atau deployment evidence.

## 5. Temuan rekonsiliasi lintas dokumen

1. DDL Design masih memuat beberapa inventaris historis 100 tabel. Inventaris tersebut tidak boleh dipakai sebagai cakupan terkini; pemetaan DDL harus direkonsiliasi terhadap 114 model `main` dan perubahan branch PR #137 secara terpisah.
2. Data Dictionary dan Logical Schema harus mempertahankan status M2A/M2D/M2E/M3A/M3B/M3B2/M3C/M3E/M3F yang tersedia pada `main`; jangan menghidupkan kembali klaim bahwa migration tersebut belum ada.
3. Referensi KTP legacy hanya boleh menjelaskan nama/artefak historis. Tidak boleh ada instruksi migration cleanup KTP tambahan pada `main`; M1A sudah menyelesaikannya.
4. FK komposit CapacityAllocation yang lama tidak lagi menjadi blocker reschedule setelah M1C. Jangan menambahkan kembali unique/FK komposit yang menghalangi allocation RELEASED menyimpan Departure historis.
5. `PAYMENT_PROOF` dan `PaymentSubmission` hanya boleh dijelaskan sebagai capability generik instalasi manual-payment; jangan memetakannya sebagai jalur pembayaran pelanggan NUN V1.
6. Kolom `was_present`, `actually_departed`, dan `attendance_recorded_at` pada snapshot historis adalah kolom kompatibilitas nullable; bukan kontrak attendance V1.

## 6. Gap schema dan bukti yang masih diperlukan

- Rekonsiliasi cakupan seluruh 114 model `main` pada Logical Schema, Data Dictionary, dan DDL Design; pastikan tidak ada inventaris historis yang dipakai sebagai status terkini.
- Rekonsiliasi final schema/migration Media Runtime dan Team Directory pada branch PR #137; jalankan clean migration/catalog assertion dan populated-database preflight sebelum deployment.
- Runtime Booking/checkout dan Private Trip belum dapat dinyatakan siap hanya karena persistence M1/M2 tersedia. Perlu validasi NIK/usia, grant cookie, transaksi kapasitas, PaymentObligation, dan E2E.
- Integrasi Midtrans, callback/Get Status, exception handling, refund orchestration, dan rekonsiliasi provider tetap merupakan gerbang runtime/provider terpisah.
- Finance export M3D, generic typed RetentionSubject/Assignment untuk Booking/Participant, direct typed Legal Hold linkage, Finance evidence archive/source map, serta generic Booking/Participant worker/archive/delete lifecycle memerlukan paket schema/runtime terpisah dan preflight yang sesuai. PR #137 hanya menambahkan RetentionSubject/Assignment polymorphic serta cleanup worker untuk `MEDIA_ASSET`.
- Populated database, storage provider, KMS/key recovery, staging, production deployment, backup/restore drill, dan monitoring belum dibuktikan oleh clean CI migration.

## 7. Batas bukti

CI #2659 SUCCESS pada baseline `main` membuktikan jalur migration/catalog yang diuji pada database kosong dan task CI terkait. CI tidak membuktikan populated production upgrade, data lama, object storage provider, browser E2E, Midtrans merchant/webhook, backup/restore production, atau deployment.

Status PR #137 harus selalu dibaca dari head dan CI run yang sama. Pada saat audit ini, PR masih Draft/Open/Unmerged dan CI untuk head terbaru belum dinyatakan SUCCESS.

## 8. Keputusan audit

Schema `main` telah memiliki fondasi M1–M3 yang disebutkan di atas, tetapi hal tersebut bukan persetujuan production atau klaim seluruh runtime Booking/Payment siap. PR #137 tetap terpisah sampai review diff, CI exact-head, populated-database preflight, dan bukti runtime/deployment yang relevan selesai. Tidak ada migration production yang diklaim telah dijalankan.