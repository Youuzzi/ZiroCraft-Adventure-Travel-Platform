# Spesifikasi Implementasi Backend

> Status: blueprint implementasi V1. Dokumen ini menerjemahkan arsitektur, model domain, schema, API contract, lifecycle, dan audit menjadi batas kerja implementasi. Keberadaan dokumen bukan bukti bahwa runtime module sudah tersedia.

## Dokumen

- [Backend Module Implementation Blueprint](./backend-module-implementation-blueprint.md) — tanggung jawab, ownership, use case, dependensi, transaksi, security, acceptance tests, dan Definition of Done setiap area.

## Spesifikasi implementasi

- [Katalog Use Case Backend V1](./backend-use-case-catalog.md) — aktor, prasyarat, hasil, invariant, transaksi, dan acceptance tests per use case.
- [Matriks Authorization Backend V1](./backend-authorization-matrix.md) — permission, resource scope, step-up, pemisahan fungsi, dan negative authorization tests.
- [Data Traceability Backend V1](./backend-data-traceability.md) — use case ke Prisma model, application boundary, endpoint/worker, permission, dan test evidence.
- [Spesifikasi Implementasi Runtime CMS V1](./cms-runtime-implementation-specification.md) — fixed templates, ownership CMS vs Catalog, revision transaction, media adapter, public-read, authorization, dan acceptance tests.
- [SG-001 Runtime Implementation Specification](./sg-001-runtime-implementation-specification.md) — anonymous checkout, participant intake, Restricted Evidence, Booking transaction, payment boundary, SG-002 hand-off, and operational gates.
- [SG-008 Media Runtime Implementation Specification](./sg-008-media-runtime-implementation-specification.md) — provider-neutral storage/scanner/delivery runtime, domain-scoped media flows, cleanup, security, and release evidence.
- [SG-001 / SG-008 Frontend Integration Specification](./sg-001-sg-008-frontend-integration-specification.md) — public checkout/payment UI, KTP upload, CMS/Catalog media UI, restricted attachments, accessibility, and privacy.
- [SG-001 / SG-008 Documentation and Test Traceability](./sg-001-sg-008-documentation-and-test-traceability.md) — canonical document map, current baseline, scenario IDs, test layers, and separate documentation/implementation completion gates.
- [SG-001 / SG-008 Documentation Closure Plan](./sg-001-sg-008-documentation-closure-plan.md) — consolidated NUN decisions, ZiroCraft engineering gates, environment gates, ownership, and SG-specific closure verdicts.
- [SG-001 / SG-008 Documentation Closure Review](./sg-001-sg-008-documentation-closure-review.md) — final cross-document link audit and SG-001/SG-008 documentation sign-off.
- [SG-003 PRE_TRIP Frontend Integration Specification](./sg-003-frontend-integration-specification.md) — HISTORICAL/SUPERSEDED; do not build the Preparation UI.
- [SG-003 Documentation Closure Review](./sg-003-documentation-closure-review.md) — HISTORICAL/SUPERSEDED by controlled amendment PR #60.
- [SG-004 Planned Crew Frontend Integration Specification](./sg-004-frontend-integration-specification.md) — HISTORICAL/SUPERSEDED; use the minimal roster specification.
- [SG-004 Documentation Closure Review](./sg-004-documentation-closure-review.md) — HISTORICAL/SUPERSEDED by controlled amendment PR #60.
- [SG-003/SG-004 Controlled Operational Simplification](./sg-003-sg-004-operational-simplification-amendment.md) — current V1 authority.
- [SG-004 Minimal Departure Crew Roster Specification](./sg-004-minimal-departure-crew-roster-specification.md) — current proposed roster persistence/API/UI contract.
- [SG-001 15-Minute Payment Expiry API Amendment Record](./sg-001-15-minute-payment-expiry-contract-change-proposal.md) — controlled amendment record; canonical API semantics are in Booking/Payment API §4.1–4.2.
- [Kontrak API Detail V1 — CMS, Catalog, Pricing, dan Scheduling](../api/api-contracts-cms-catalog-scheduling-v1.md) — request/response, permission, error dan aturan publication/pricing untuk domain awal.
- [Kontrak API Detail V1 — Booking, Payment, Cancellation, dan Refund](../api/api-contracts-booking-payment-v1.md) — booking composition, Private Trip offer, direct participant checkout, temporary KTP upload, payment stage, verification, cancellation, dan refund.
- [Kontrak API Detail V1 — Operations, Crew, Finance, Outbox, dan Audit](../api/api-contracts-operations-finance-outbox-v1.md) — manifest, attendance, TripExecution, checklist, crew, finance-lite, outbox, notification, audit, Legal Hold dan retention.
- [Spesifikasi Implementasi Identity dan Security V1](./identity-security-implementation-specification.md) — session, MFA_PENDING, TOTP replay, recovery rotation, step-up, Origin/CSRF, durable rate limit, key management dan security test gates.
- [Spesifikasi Operational Readiness dan Deployment V1](./operational-readiness-specification.md) — topology, configuration/secrets, database roles, migrations, workers, storage, observability, backup/restore, incident response dan production gates.
- [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md) — schema gap audit untuk checkout persistence, proposed live attendance (SG-002, ON HOLD), minimal Departure crew roster (SG-004), media-purpose isolation, durable rate limit, dan MFA challenge-index decision; historical PRE_TRIP/planned-crew proposals are superseded.
- [Restricted Evidence dan Checkout Upload Contract V1](./restricted-evidence-and-checkout-upload-contract.md) — temporary private KTP upload, participant-slot binding, scanner/claim lifecycle, failure handling, granular RBAC, Admin search, file access, audit, dan security tests.
- [Implementation Readiness Matrix V1](./implementation-readiness-matrix.md) — baseline runtime, kesiapan tiap modul, blocker, urutan implementasi, Definition of Ready dan V1 exclusions.

- [Kontrak Integrasi Antar Modul Backend V1](./backend-module-integration-contracts.md) — batas komunikasi, application ports, transaction context, orkestrasi, Outbox, dan failure handling.
- [Spesifikasi Pengujian Backend V1](./backend-testing-specification.md) — test layers, PostgreSQL concurrency, security, privacy, CI gates, dan release criteria.

## Sumber kanonis

- [Arsitektur sistem backend](../architecture/backend-system-architecture.md)
- [Model domain dan kepemilikan data](../domain/domain-model-and-data-ownership.md)
- [Logical Schema PostgreSQL](../domain/postgresql-logical-schema.md)
- [Data Dictionary](../domain/postgresql-data-dictionary.md)
- [Status Lifecycle Catalog](../domain/status-lifecycle-catalog.md)
- [Transaction Specifications](../domain/transaction-specifications.md)
- [Kontrak API V1](../api/api-contracts-v1.md)
- [Audit lintas domain](../audits/README.md)

Jika ada konflik, jangan memilih asumsi secara diam-diam. Rekonsiliasi keputusan produk yang disetujui, ownership domain, schema/migration aktual, dan kontrak yang lebih spesifik.

## Definition of Ready

Modul belum siap diimplementasikan sebelum ownership tabel/invariant, use case, actor/permission, API contract, transaksi/locking/idempotency, lifecycle, dependensi antarmodul, serta acceptance tests terdefinisi. Keputusan bisnis NUN yang masih terbuka tidak boleh di-hardcode.

## Definition of Done

Setiap PR implementasi wajib memperbarui dokumen modul, API, lifecycle, schema, dan status implementasi yang terdampak. CI harus lulus lint, typecheck, unit/integration tests, migration/catalog assertions, dan build. Operasi kritis harus memiliki negative authorization, failure/retry, idempotency, dan concurrency tests sesuai risiko.
