# Spesifikasi Implementasi Backend

> Status: blueprint implementasi V1. Dokumen ini menerjemahkan arsitektur, model domain, schema, API contract, lifecycle, dan audit menjadi batas kerja implementasi. Keberadaan dokumen bukan bukti bahwa runtime module sudah tersedia.

## Dokumen

- [Cetak Biru Implementasi Modul Backend](./backend-module-implementation-blueprint.md) — tanggung jawab, ownership, use case, dependensi, transaksi, security, acceptance tests, dan Definition of Done setiap area.

## Spesifikasi implementasi

- [Katalog Use Case Backend V1](./backend-use-case-catalog.md) — aktor, prasyarat, hasil, invariant, transaksi, dan acceptance tests per use case.
- [Matriks Authorization Backend V1](./backend-authorization-matrix.md) — permission, resource scope, step-up, pemisahan fungsi, dan negative authorization tests.
- [Data Traceability Backend V1](./backend-data-traceability.md) — use case ke Prisma model, application boundary, endpoint/worker, permission, dan test evidence.
- [Spesifikasi Implementasi Runtime CMS V1](./cms-runtime-implementation-specification.md) — fixed templates, ownership CMS vs Catalog, revision transaction, media adapter, public-read, authorization, dan acceptance tests.
- [Spesifikasi Implementasi Runtime SG-001](./booking-runtime-implementation-specification.md) — checkout anonim, pengisian data peserta, Restricted Evidence, transaksi Booking, batas Payment, kelayakan manifest Departure, dan gerbang operasional.
- [Spesifikasi Implementasi Runtime Media SG-008](./media-runtime-implementation-specification.md) — runtime storage/scanner/delivery yang netral vendor, alur media berbatas domain, cleanup, keamanan, dan bukti rilis.
- [Spesifikasi Integrasi Frontend SG-001 / SG-008](./frontend-integration-specification.md) — UI checkout/pembayaran publik tanpa upload KTP, UI media CMS/Catalog, lampiran terbatas, aksesibilitas, dan privasi.
- [Traceability Dokumentasi dan Pengujian SG-001 / SG-008](backend-testing-specification.md) — peta dokumen kanonis, baseline saat ini, ID skenario, lapisan pengujian, dan gerbang penyelesaian dokumentasi/implementasi yang terpisah.
- [Model Operasional V1](../business/business-workflows.md) — otoritas operasional V1 saat ini.
- [Spesifikasi Roster Kru Departure Sederhana SG-004](./departure-crew-roster-specification.md) — kontrak persistence/API/UI roster yang telah ditetapkan.
- [Kontrak API Detail V1 — CMS, Catalog, Pricing, dan Scheduling](../api/api-contracts-cms-catalog-scheduling-v1.md) — request/response, permission, error dan aturan publication/pricing untuk domain awal.
- [Kontrak API Detail V1 — Booking, Payment, Cancellation, dan Refund](../api/api-contracts-booking-payment-v1.md) — booking composition, Private Trip offer, direct participant checkout tanpa upload KTP, payment stage, verification, cancellation, dan refund.
- [Kontrak API Detail V1 — Operations, Crew, Finance, Outbox, dan Audit](../api/api-contracts-operations-finance-outbox-v1.md) — manifest peserta, TripExecution, checklist, crew, finance-lite, outbox, notification, audit, Legal Hold dan retention.
- [Spesifikasi Implementasi Identity dan Security V1](./identity-security-implementation-specification.md)
- [Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1](frontend-integration-specification.md) — alur login/MFA, password recovery, invitation, lifecycle staf, RBAC, dan batas bootstrap/recovery.
- [Spesifikasi Operational Readiness dan Deployment V1](./operational-readiness-specification.md) — topology, configuration/secrets, database roles, migrations, workers, storage, observability, backup/restore, incident response dan production gates.
- [Spesifikasi Backup dan Recovery V1](../operations/backup-and-recovery-v1.md) — target production backup otomatis PostgreSQL/media, off-site copy, verification, CMS manual export/history, controlled restore, dan post-restore quarantine; `main` kini menyediakan create/verify backup lokal manual terenkripsi melalui PR #137 yang sudah merged; scheduler/off-site/restore drill tetap belum tersedia.
- [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md) — ringkasan gap schema dan keputusan desain aktif untuk checkout persistence, minimal Departure crew roster, media-purpose isolation, durable rate limit, dan MFA challenge-index.
- [Restricted Evidence dan Checkout Upload Contract V1](identity-security-implementation-specification.md) — keputusan NIK-only tanpa unggah KTP, penghapusan artefak upload KTP legacy, batas Restricted Evidence generik, kontrol PII, audit, dan pengujian keamanan.
- [Matriks Kesiapan Implementasi V1](./implementation-readiness-matrix.md) — baseline runtime, kesiapan tiap modul, penghambat, urutan implementasi, kriteria kesiapan, dan pengecualian V1.

- [Kontrak Integrasi Antar Modul Backend V1](./backend-module-integration-contracts.md) — batas komunikasi, application ports, transaction context, orkestrasi, Outbox, dan failure handling.
- [Spesifikasi Pengujian Backend V1](./backend-testing-specification.md) — test layers, PostgreSQL concurrency, security, privacy, CI gates, dan release criteria.

## Sumber kanonis

- [Arsitektur sistem backend](../architecture/backend-system-architecture.md)
- [Model domain dan kepemilikan data](../domain/domain-model-and-data-ownership.md)
- [Logical Schema PostgreSQL](../domain/postgresql-logical-schema.md)
- [Data Dictionary](../domain/postgresql-data-dictionary.md)
- [Katalog Status dan Lifecycle](../domain/domain-model-and-data-ownership.md)
- [Spesifikasi Transaksi](../domain/transaction-specifications.md)
- [Kontrak API V1](../api/api-contracts-v1.md)
- [Audit lintas domain](../README.md#audits--references)

Jika ada konflik, jangan memilih asumsi secara diam-diam. Rekonsiliasi keputusan produk yang disetujui, ownership domain, schema/migration aktual, dan kontrak yang lebih spesifik.

## Kriteria Kesiapan Implementasi

Modul bisnis baru belum siap diimplementasikan sebelum seluruh dokumentasi Product/Business, Domain, Database, API, Application/Integration, Security, dan Testing/Acceptance matang serta konsisten. Ownership tabel/invariant, use case, actor/permission, kontrak API, transaksi/locking/idempotency, lifecycle, dependensi antarmodul, dan acceptance tests harus terdefinisi. Keputusan bisnis NUN yang masih terbuka tidak boleh di-hardcode. PR #137 merupakan jalur fondasi terbatas yang telah diotorisasi (CMS, Media, Backup, dan Identity) dan tetap Draft/tidak merge; jalur ini bukan persetujuan untuk memulai modul bisnis Booking, Payment, atau Operations yang lebih luas sebelum gerbang Docs-First ditutup.

## Kriteria Penyelesaian

Setiap PR implementasi wajib memperbarui dokumen modul, API, lifecycle, schema, dan status implementasi yang terdampak. CI harus lulus lint, typecheck, unit/integration test, migration/catalog assertion, dan build. Operasi kritis harus memiliki pengujian otorisasi negatif, failure/retry, idempotency, dan concurrency sesuai risikonya.
