# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit statis dan PostgreSQL migration/catalog CI terhadap `main` per 9 Desember 2026. Main memiliki 100 Prisma model/tabel, 876 scalar columns, delapan migration, dan CHECK scope SG-003. Migration SG-003 menambahkan satu CHECK constraint tanpa menambah tabel atau kolom. Tidak ada klaim database production telah dimigrasikan.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Prisma model / tabel aplikasi | 100 |
| Scalar columns pada Prisma schema | 876 |
| Foreign key | 187 (33 composite) |
| Unique index non-primary | 122 (25 partial/expression) |
| Operational index | 48 |
| CHECK constraint | 198 (197 baseline main + 1 constraint scope eksekusi SG-003) |
| Trigger buatan pengguna | 53 |
| Scope template PRE_TRIP SG-003 | Ditolak oleh CHECK; hanya ON_TRIP/POST_TRIP |
| Tabel roster Departure SG-004 | Belum dimigrasikan; kontrak roster sederhana sudah ditetapkan, migration persistence masih menunggu implementasi |

Logical Schema, Data Dictionary, DDL Design, Prisma Schema, dan migration chain merupakan kumpulan sumber untuk audit ini. [Rekonsiliasi Desain Schema](../implementation/schema-design-reconciliation-identity-and-roster.md) mencatat discrepancy yang diketahui dan migration target; dokumen tersebut tidak mengubah schema fisik saat ini. CI migration/catalog membuktikan database PostgreSQL 18.7 yang kosong dapat dimigrasikan dan constraint/index/trigger yang diperiksa tersedia. CI tidak membuktikan keamanan data production yang sudah terisi atau perilaku runtime.

## 2. Milestone schema yang sudah diimplementasikan

- Persistence checkout SG-001 telah digabung melalui PR #40: perluasan field peserta, Booker attestation, checkout context, participant slot, dan artefak unggahan sementara Restricted Evidence dari rancangan lama. Keputusan Owner 9 Desember menghapus upload KTP; artefak lama tidak boleh digunakan dan harus dibersihkan melalui migration additive sebelum runtime checkout.
- Isolasi purpose media SG-008 telah digabung melalui PR #46: purpose MediaAsset, MediaAssetUploadIntent, allowlist lima purpose, target finansial bertipe, association-purpose guard, publication guard, dan financial claim satu kali.
- Migration penutupan scope SG-003 `20261208100000_sg003_execution_checklist_scopes` menambahkan `operational_checklists_scope_v1_ck`. Migration gagal secara tertutup jika terdapat nilai scope legacy/tidak dikenal; migration tidak menghapus atau mengklasifikasikan ulang row secara diam-diam.
- DepartureCrewRosterEntry SG-004 tetap menjadi kemampuan schema yang didefinisikan secara terpisah, tetapi migration persistence belum dibuat. Manifest peserta V1 diturunkan dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat.

## 3. Batas schema utama

### Booking dan Restricted Evidence

- BookingParticipant bukan akun User.
- Record context/slot checkout SG-001 saat ini merupakan state intake sementara. NUN V1 hanya mengirim NIK sebagai teks; tidak ada upload KTP, KTP_FRONT, claim RestrictedEvidenceRecord, atau prasyarat scanner pada checkout.
- Baseline Prisma/main masih memiliki guard legacy NIK/KTP_FRONT/ktp_address dari desain sebelumnya. Ini bukan kontrak NUN V1 setelah keputusan 9 Desember: NUN hanya mengetik NIK dan alamat terdaftar, tanpa foto KTP. Guard KTP_FRONT harus dihapus dan field alamat diubah ke abstraksi generik melalui migration additive sebelum runtime checkout serta sebelum Core digunakan ulang.
- Desain target Core menggunakan jenis dokumen identitas generik, konteks penerbit bila diwajibkan, referensi identitas terenkripsi, alamat terdaftar generik, serta kebutuhan Restricted Evidence yang ditentukan policy.
- Restricted Evidence tetap terenkripsi/privat dan tidak pernah menjadi MediaAsset.

### CMS, Catalog, dan media keuangan

- Baseline `main` tetap memiliki 100 tabel/model dan 876 scalar columns; tiga tabel `team_member_profiles`, `team_member_profile_revisions`, dan `team_member_profile_revision_media` adalah target additive PR implementasi berikutnya dan tidak termasuk angka baseline tersebut.
- Team Directory tidak mengganti `CrewProfile`/`CrewAssignment`; profil publik CMS adalah aggregate terpisah. DDL target mensyaratkan composite owner/revision pointer, satu draft per owner, lifecycle status terpisah, revision immutable, media association revision-bound, dan gate CMS_CONTENT + CLEAN + PUBLIC.
- Migration Team Directory harus menambahkan unique slug/category/status/sort-order constraints, deferred owner/revision pointer validation, revision transition/immutability trigger, portrait partial unique index, owner/revision + purpose guard untuk asosiasi media, publication gate Team, dan coverage inventory/orphan cleanup asosiasi kesepuluh. Preflight tidak boleh mengklasifikasi ulang atau menghapus asset yang sudah ada.
- Migration Team Directory tidak memerlukan backfill profil karena tabel target baru; tetap jalankan preflight read-only terhadap integritas purpose/asosiasi MediaAsset baseline, cek konflik nama tabel/index/trigger, dan pastikan seluruh sembilan association/media-integrity guards SG-008 baseline terpasang sebelum menambahkan guard asosiasi kesepuluh.

- Allowlist purpose MediaAsset: CMS_CONTENT, CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT.
- Asset CMS dan Catalog berada pada domain purpose terpisah. Bukti keuangan bersifat privat/terbatas.
- OPERATIONAL_PRIVATE dikecualikan sampai terdapat asosiasi Operations/Crew yang nyata.

### Operations dan Crew

- `operational_checklists.scope` hanya ON_TRIP atau POST_TRIP; tidak ada model persiapan/readiness PRE_TRIP.
- ChecklistRecord tetap terikat pada TripExecution.
- CrewProfile dan CrewAssignment merupakan model yang sudah ada; CrewAssignment tetap terikat pada eksekusi.
- Roster kru Departure sederhana merupakan kontrak record terpisah, bukan perluasan CrewAssignment. Migration persistence-nya belum diimplementasikan. Target tabel/constraint dan perilaku snapshot history telah ditetapkan pada desain rekonsiliasi schema.

## 4. Batas verifikasi CI

Jalur CI `main` saat ini memvalidasi Prisma schema/client generation, penerapan migration pada PostgreSQL kosong, catalog assertion, behavior probe purpose media SG-008, assertion/probe scope checklist SG-003, lint, typecheck, test, dan build. Main push CI #47930574976 lulus; validasi baseline schema lengkap berikutnya CI #47932644722 juga lulus. CI PR #62, #63, dan #64 dengan run #48238102958, #48238600676, dan #48238938738 masing-masing lulus pipeline PostgreSQL migration/catalog, Prisma, lint, typecheck, test, dan build setelah penyelarasan dokumentasi API, schema, serta business/product; tidak satu pun PR tersebut mengubah Prisma atau file migration.

Belum diverifikasi:
- preflight database target yang sudah berisi data dan inventaris object storage;
- kemampuan staging provider/scanner/CDN/KMS;
- perilaku runtime API/controller/frontend;
- migration roster kru Departure;
- migration policy dokumen identitas generik dan kompatibilitas KTP NUN;
- migration CHECK nama Booker tidak kosong dan preflight data yang sudah terisi;
- pengujian concurrency/keamanan/E2E untuk runtime domain;
- backup/restore production, monitoring, incident response, rollout, atau rollback.

## 5. Keputusan

Schema pada `main` telah melewati validasi migration/catalog CI untuk baseline yang dinyatakan di atas. Hal tersebut **bukan** persetujuan untuk production atau bukti bahwa runtime domain telah tersedia. Schema gap yang tersisa, audit dokumen, migration target berisi data, adapter provider, dan bukti runtime harus ditutup secara terpisah sebelum setiap modul dinyatakan siap.
