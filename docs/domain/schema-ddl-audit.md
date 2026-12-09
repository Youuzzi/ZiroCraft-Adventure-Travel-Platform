# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit statis terhadap `main` dan kandidat implementasi pada branch `core/schema-completion-identity-roster-booker` per 9 Desember 2026. Angka katalog di bawah merupakan ekspektasi setelah migration kesembilan SG-004 diterapkan dan wajib dikonfirmasi CI. `main` belum menerima perubahan dari branch tersebut. Tidak ada migrasi atau deployment ke database produksi yang diklaim.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Prisma model / tabel aplikasi | 101 (setelah migration persistensi SG-004) |
| Kolom scalar pada Prisma schema | 885 |
| Foreign key | 191 (33 composite) |
| Unique index non-primary | 123 (26 partial/expression) |
| Index operasional | 49 |
| CHECK constraint | 200 (termasuk penjagaan SG-003, nama Booker, dan label peran roster) |
| Trigger buatan pengguna | 53 |
| Cakupan template SG-003 PRE_TRIP | Ditolak oleh CHECK; hanya ON_TRIP/POST_TRIP |
| Tabel roster Departure SG-004 | Model/schema dan migration tersedia pada branch kandidat; runtime API dan Admin UI belum tersedia |

Sumber audit ini mencakup Logical Schema, Data Dictionary, rancangan DDL, Prisma schema, dan rangkaian migration. [Rekonsiliasi Rancangan Skema](../implementation/schema-design-reconciliation-identity-and-roster.md) menjelaskan gap identitas generik yang masih tersisa dan batas implementasinya. Branch kandidat menambahkan perubahan schema untuk roster SG-004 dan penjagaan Booker; CI branch harus membuktikan migration/catalog berjalan bersih pada PostgreSQL 18.7 sebelum perubahan dapat digabungkan. Hasil tersebut tetap bukan bukti keamanan migrasi pada database produksi yang sudah berisi data atau bukti perilaku runtime.

## 2. Tonggak schema yang sudah tersedia

- Persistensi checkout SG-001 telah digabungkan melalui PR #40: perluasan field peserta, Booker attestation, checkout context, participant slot, dan unggahan sementara Restricted Evidence.
- Isolasi purpose media SG-008 telah digabungkan melalui PR #46: purpose MediaAsset, MediaAssetUploadIntent, allowlist lima purpose, target finansial bertipe, penjagaan asosiasi-purpose, penjagaan publikasi, dan klaim finansial satu kali.
- Migration penutupan cakupan SG-003 `20261208100000_sg003_execution_checklist_scopes` menambahkan `operational_checklists_scope_v1_ck`. Migration berhenti jika menemukan nilai scope legacy atau tidak dikenal; migration tidak menghapus atau mengklasifikasikan ulang baris secara diam-diam.
- Persistensi `DepartureCrewRosterEntry` SG-004 ditambahkan sebagai tabel roster administratif terpisah pada branch kandidat; `CrewAssignment` yang terikat pada eksekusi tidak berubah. `bookers.full_name` juga memperoleh CHECK non-blank dengan preflight migration yang menerapkan fail-closed.

## 3. Batas utama schema

### Booking dan Restricted Evidence

- Identitas `BookingParticipant` bukan akun `User`.
- Record checkout context/slot untuk unggahan SG-001 saat ini merupakan state intake sementara; KTP_FRONT NUN V1 di-claim menjadi `RestrictedEvidenceRecord`.
- Constraint KTP/NIK/`ktp_address` saat ini merupakan perilaku fisik khusus NUN V1 dan tetap menjadi discrepancy yang perlu diselesaikan sebelum Core digunakan ulang untuk kebijakan identitas klien lain.
- Target desain Core menggunakan jenis dokumen identitas generik, konteks negara penerbit jika diperlukan, referensi identitas terenkripsi, alamat terdaftar generik, dan persyaratan Restricted Evidence yang ditentukan policy.
- Restricted Evidence tetap terenkripsi/privat dan tidak pernah menjadi MediaAsset.

### CMS, Catalog, dan media finansial

- Allowlist purpose MediaAsset: `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, dan `EXPENSE_ATTACHMENT`.
- Asset CMS dan Catalog merupakan domain purpose yang terpisah. Bukti finansial bersifat privat/terbatas.
- `OPERATIONAL_PRIVATE` tidak disertakan sampai ada asosiasi Operations/Crew yang benar-benar diperlukan.

### Operations dan Crew

- `operational_checklists.scope` hanya menerima `ON_TRIP` atau `POST_TRIP`; tidak ada model persiapan/readiness PRE_TRIP.
- `ChecklistRecord` tetap terikat pada `TripExecution`.
- `CrewProfile` dan `CrewAssignment` merupakan model yang sudah ada; `CrewAssignment` tetap terikat pada eksekusi.
- Roster kru Departure minimal ditambahkan sebagai record schema terpisah pada branch kandidat, bukan perluasan `CrewAssignment`. Runtime API, validasi CrewProfile dengan row locking, integrasi audit event, dan integrasi snapshot Departure History masih menjadi pekerjaan implementasi.

## 4. Batas verifikasi CI

Alur CI `main` saat ini memvalidasi Prisma schema/client generation, penerapan migration PostgreSQL bersih, catalog assertions, behavior probes purpose media SG-008, assertion/probe cakupan checklist SG-003, lint, typecheck, tests, dan build. CI push `main` #47930574976 berhasil; validasi baseline schema lengkap berikutnya adalah CI #47932644722. CI PR #62, #63, dan #64 dengan run #48238102958, #48238600676, dan #48238938738 masing-masing berhasil menjalankan pipeline PostgreSQL migration/catalog, Prisma, lint, typecheck, test, dan build setelah penyelarasan dokumentasi API, schema, serta bisnis/produk. Ketiga PR tersebut tidak mengubah file Prisma atau migration.

Hal-hal berikut **belum diverifikasi**:

- Preflight database/storage target yang sudah berisi data serta inventaris object.
- Kapabilitas staging provider/scanner/CDN/KMS.
- Perilaku runtime API/controller/frontend.
- API/UI roster kru Departure, transaksi penugasan CrewProfile `ACTIVE` dengan penguncian, integrasi audit, dan snapshot History.
- Migration policy dokumen identitas generik serta perilaku kompatibilitas KTP NUN.
- Concurrency/security/E2E tests untuk runtime domain.
- Backup/restore produksi, monitoring, incident response, rollout, atau rollback.
