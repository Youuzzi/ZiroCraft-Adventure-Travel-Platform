# Peta Dokumentasi ZiroCraft Adventure Travel Platform

Dokumentasi dibagi menjadi sepuluh domain (D1–D10). Setiap domain memiliki pemilik informasi yang jelas. Dokumen appendix dipertahankan hanya bila menyimpan detail teknis yang tidak tepat digabungkan ke dokumen induk.

## D1 — Product

- [Product Overview](product/ProductOverview.md) — visi, kebutuhan, ruang lingkup, non-goals, model deployment per klien, dan arah produk.

## D2 — Business

- [Business Rules](business/BusinessRules.md) — alur Open Trip/Private Trip, Booking, Payment, Refund, Reschedule, H-3, manifest, roster, dan operasi manual.
- [Business Decisions](business/BusinessDecisions.md) — keputusan Owner yang telah dikonfirmasi, kebijakan NUN V1, batas Core, dan input onboarding.

## D3 — Domain

- [Domain Model](domain/DomainModel.md) — aggregate, entity, lifecycle, ownership, relasi, dan state machine.
- [Transaction Rules](domain/TransactionRules.md) — atomicity, lock order, idempotency, concurrency, rollback, dan transaction boundaries.

## D4 — Database

- [Data Dictionary](database/DataDictionary.md) — makna field, tipe data, nullability, relasi, enum, dan physical schema.
- [Database Design](database/DatabaseDesign.md) — PostgreSQL DDL, FK, index, CHECK, trigger/function, migration dependency, preflight, dan rollback.

## D5 — API

- [API Contracts](api/APIContracts.md) — standar transport, envelope, error, idempotency, dan aturan lintas domain.
- [Booking Payment API](api/BookingPaymentAPI.md) — Booking, Private Trip, checkout, payment, cancellation, refund, dan reschedule.
- [CMS Catalog API](api/CMSCatalogAPI.md) — CMS Page, Catalog, Pricing, Scheduling, Team Directory, dan Media consumer contract.
- [Operations Finance API](api/OperationsFinanceAPI.md) — Crew, manifest, Finance, reconciliation, Outbox, dan audit API.
- [Authentication API](api/AuthenticationAPI.md) — endpoint login/session, MFA, invitation, password recovery, dan IAM.

## D6 — Architecture & Backend

- [System Architecture](architecture/SystemArchitecture.md) — modular monolith, module ownership, dependency boundaries, deployment model, dan technology decisions.
- [Backend Use Cases](architecture/BackendUseCases.md) — katalog use case dan application-service boundaries.
- [Module Contracts](architecture/ModuleContracts.md) — komunikasi antarmodul, orchestration, transaction context, event/outbox, dan failure handling.
- [Data Traceability](architecture/DataTraceability.md) — appendix audit use case → model owner → API → permission/scope → test ID.

## D7 — Frontend

- [Frontend Guide](frontend/FrontendGuide.md) — public/admin routes, checkout, Team Directory, CMS/Media UI, accessibility, SEO, dan API integration.

## D8 — Security

- [Security Rules](security/SecurityRules.md) — Identity, session, MFA, Origin/CSRF, secrets, audit, privacy, dan PII/NIK.
- [Access Control](security/AccessControl.md) — permission catalog, role delegation, resource scope, dan authorization matrix.
- [Media Access Rules](security/MediaAccessRules.md) — Media purpose, association guards, visibility, publication, dan delivery isolation.

## D9 — Runtime & Operations

- [Booking Runtime](runtime/BookingRuntime.md) — public Booking/Private Trip grants, checkout runtime, dan transaction orchestration.
- [CMS Runtime](runtime/CMSRuntime.md) — CMS Page, Team Directory, publication, revision, dan content delivery.
- [Media Runtime](runtime/MediaRuntime.md) — MediaAsset lifecycle, upload, scan, variant, delivery, dan cleanup.
- [Payout Exceptions](runtime/PayoutExceptions.md) — RefundPayoutException, proof lifecycle, dan Finance resolution boundary.
- [Runtime Setup](operations/RuntimeSetup.md) — provisioning storage, scanner, worker, database identity, dan runtime configuration.
- [Backup Recovery](operations/BackupRecovery.md) — backup, verify, restore, recovery boundary, dan drill.
- [Finance Importer](operations/FinanceImporter.md) — reconciliation import, normalization, idempotency, dan source evidence.
- [Operational Readiness](operations/OperationalReadiness.md) — deployment prerequisites, secrets, network/proxy, environment, monitoring, dan go-live procedure.

## D10 — Testing & Quality

- [Testing Strategy](testing/TestingStrategy.md) — test catalog, test IDs, test layers, acceptance, dependency, dan release gates.

## T — Progress Implementasi

- [Progress Implementasi](implementation/ImplementationProgress.md) — satu-satunya tracker progres implementasi: checkbox, dependency, PR/commit, test/CI evidence, blocker, dan tanggal verifikasi.

## Sumber historis dan rekonsiliasi

Sumber berikut dipertahankan untuk provenance atau crosswalk; sumber ini bukan dokumen kanonis dan tidak menggantikan D1–D10/T:

- [Documentation Audit Register](documentation-audit-register.md) — inventaris dan riwayat audit dokumentasi.
- [Documentation Consolidation Assessment](implementation/documentation-consolidation-assessment.md) — temuan audit historis atas overlap dan disposition sumber; bukan status progres terkini.
- [Target Documentation Architecture](implementation/target-documentation-architecture.md) — provenance struktur D1–D10/T dan crosswalk sumber; indeks navigasi terkini tetap dokumen ini.
- [Audit reports](audits/README.md) — lima laporan audit lintas domain sebagai evidence historis.
- [Tiga Dewa Adventure Research](reference-research/tiga-dewa-adventure-analysis.md) — referensi pendukung, bukan requirement produk.
- [NUN Schema Gap Decision Brief](business/nun-schema-gap-decision-brief.md) — konteks historis gap schema, keputusan aktif tetap dimiliki D2/D3/D4.
- Sumber PARTIAL yang dipulihkan untuk crosswalk:

| Sumber | Pemilik konten setelah konsolidasi | Disposition |
|---|---|---|
| [Implementation Readiness Matrix](implementation/implementation-readiness-matrix.md) | D10 untuk kriteria readiness/release; T untuk status, blocker, dependency progres, dan evidence aktual | Snapshot readiness historis; bukan tracker aktif. |
| [Media Runtime Implementation Plan](implementation/media-runtime-implementation-plan.md) | D9 untuk runtime/provisioning; D10 untuk acceptance; T untuk PR/SHA/test/environment evidence | Detail teknis unik harus dipastikan terserap sebelum sumber dihapus. |
| [Identity and Roster Schema Reconciliation](implementation/schema-design-reconciliation-identity-and-roster.md) | D3/D4 untuk model dan field; D5 untuk route; D8 untuk policy identity; D10 untuk acceptance | Generic identity-document policy adalah target future; roster M2E adalah fakta implementasi main, bukan gap schema. |
| [Schema Gap Resolution Blueprint](implementation/schema-gap-resolution-blueprint.md) | D3/D4 untuk gap dan migration; D5 untuk API; D6 untuk dependency; D8/D9 untuk security/runtime; D10 untuk acceptance; T untuk progres | Riwayat gap dan dependency perlu diverifikasi per item terhadap baseline main terkini. |
| [V1 Implementation Workplan](implementation/v1-implementation-workplan.md) | D6 untuk dependency/sequence arsitektur; D10 untuk release gates; T untuk status workstream | Rencana sequencing historis, bukan tracker kedua. |

Snapshot status di kelima sumber bersifat historis. Belum boleh dihapus dari branch sampai crosswalk konten unik selesai diverifikasi dan disposition final disetujui; status implementasi terkini hanya dicatat pada T.

Folder README domain/implementation/audits dipertahankan sebagai indeks lokal dan harus menunjuk ke dokumen yang masih ada. Penghapusannya memerlukan disposition tersendiri; jangan menghapusnya otomatis saat konsolidasi.

## Aturan penamaan dan struktur dokumen

- Nama file menggunakan PascalCase, umumnya 1–3 kata; maksimal 4 kata bila perlu agar makna tidak ambigu.
- Nama file harus langsung menjelaskan isi; hindari prefix angka/stage, nama generik, dan singkatan yang tidak lazim.
- Nama folder menggunakan lowercase berdasarkan domain; ekstensi file tetap .md.
- Pertahankan ejaan acronym/istilah teknis yang lazim, misalnya API, CMS, PostgreSQL.
- Setiap dokumen memiliki satu owner D1–D10; appendix hanya dipertahankan bila menyimpan detail teknis unik.
- Perubahan nama/path wajib memperbarui indeks dan seluruh tautan internal.

## Aturan sumber kebenaran

1. Satu informasi memiliki satu pemilik utama; dokumen lain merujuk ke pemilik tersebut.
2. D1–D10 mendefinisikan kebutuhan, keputusan, model, kontrak, aturan, dan acceptance. Dokumen domain bukan tracker progres.
3. Hanya T yang menyimpan status pekerjaan, checkbox implementasi, dependency progres, PR/commit, hasil test/CI, blocker, dan tanggal verifikasi.
4. Test ID dan acceptance criteria dimiliki D10; hasil eksekusi dan bukti aktual dicatat pada T.
5. Appendix hanya dipertahankan jika memiliki detail teknis yang unik dan dibutuhkan.
6. Root [README](../README.md) adalah pengantar proyek; indeks ini adalah peta dokumentasi canonical.
