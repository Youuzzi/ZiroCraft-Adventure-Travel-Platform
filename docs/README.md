# Dokumentasi ZiroCraft Adventure Travel Platform

> **Status konsolidasi:** crosswalk section-level D1–D10 selesai; isi parent dan appendix masih dalam rekonsiliasi. Final Docs-First sign-off baru diberikan setelah seluruh konflik/duplikasi ditutup dan source lama dibersihkan.

## Baseline repository

| Item | Status |
|---|---|
| Backend `main` | `65e13f52b537bfb7b213f3952837963a36d6e938` |
| Schema | 120 Prisma models, 37 migration directories |
| CI | #3428 SUCCESS pada exact main SHA |
| PR #137 | Merged; CMS Page, Team Directory, Media Runtime, IAM-014, First Owner bootstrap, dan backup lokal manual tersedia di main |
| Frontend | Repository terpisah ditemukan; scaffold/placeholder, belum integrated dan belum browser E2E |
| Dokumentasi | 48 file Markdown di bawah `docs/` pada branch ini; source composite masih menjalani crosswalk dan disposition |
| Tracker progres | Satu-satunya tracker hidup: [Implementation Progress Checklist](implementation/implementation-progress-checklist.md) |

CI SUCCESS bukan bukti production readiness. Populated-client DB preflight, staging/production, off-site backup, restore drill, monitoring/on-call, key recovery, dan seluruh V1 workflow belum dibuktikan.

## D1 — Product Vision dan Scope V1

- [Visi Produk dan Kebutuhan](product/product-vision-and-requirements.md) — tujuan, scope/non-goals, deployment model per client, ownership konten, brand dan arah UX.

## D2 — Business Workflows dan Decision Register

- [Alur Bisnis](business/business-workflows.md) — Open Trip/Private Trip, Booking, Payment, Refund, Reschedule, H-3, manifest, roster, dan batas operasi manual.
- [Register Keputusan NUN](business/client-decisions-and-open-items.md) — keputusan CONFIRMED, batas scope, policy bisnis, dan input onboarding.

## D3 — Domain Model dan Transaction Boundaries

- [Model Domain dan Kepemilikan Data](domain/domain-model-and-data-ownership.md) — aggregate, entity, ownership, lifecycle, dan state machine.
- [PostgreSQL Logical Schema](domain/postgresql-logical-schema.md) — logical relationship/ERD dan hubungan antar aggregate.
- [Spesifikasi Transaksi](domain/transaction-specifications.md) — atomicity, lock order, idempotency, concurrency, dan rollback.

## D4 — Database, Schema, dan Integrity

- [PostgreSQL Data Dictionary](domain/postgresql-data-dictionary.md) — physical schema, field, enum, FK, index, unique, dan check.
- [PostgreSQL DDL Design](domain/postgresql-ddl-design.md) — migration, trigger/function, dan SQL integrity.

## D5 — API Contracts dan Integrations

- [Kontrak API V1](api/api-contracts-v1.md) — convention, response/error, dan API overview.
- [Booking, Payment, dan Refund API](api/api-contracts-booking-payment-v1.md).
- [CMS, Catalog, dan Scheduling API](api/api-contracts-cms-catalog-scheduling-v1.md).
- [Operations, Finance, dan Outbox API](api/api-contracts-operations-finance-outbox-v1.md).
- [Authentication dan Authorization API](api/authentication-and-authorization.md).

## D6 — Arsitektur Sistem dan Backend

- [Arsitektur Backend](architecture/backend-system-architecture.md) — Modular Monolith, module ownership, dependency boundaries.
- [Technology Selection](architecture/technology-selection.md).
- [Backend Module Integration Contracts](implementation/backend-module-integration-contracts.md).
- [Backend Use Case Catalog](implementation/backend-use-case-catalog.md).

## D7 — Frontend Experience dan Integrasi

- [Frontend Integration Specification](implementation/frontend-integration-specification.md) — public/admin routes, checkout, Team Directory, CMS/Media UI, accessibility, SEO, API integration.

## D8 — Security, Privacy, Identity, dan Authorization

- [Identity and Security Specification](implementation/identity-security-implementation-specification.md).
- [Backend Authorization Matrix](implementation/backend-authorization-matrix.md).
- [CMS Media Purpose Isolation Design](implementation/cms-media-purpose-isolation-design.md).

## D9 — Runtime, Operations, Deployment, dan Recovery

- [Media Runtime Specification](implementation/media-runtime-implementation-specification.md) — parent contract MediaAsset lifecycle, upload/scan/variant/delivery/cleanup.
- [CMS Runtime Specification](implementation/cms-runtime-implementation-specification.md).
- [Media Runtime Provisioning](operations/media-runtime-provisioning.md).
- [Backup and Recovery](operations/backup-and-recovery-v1.md).
- [Finance Reconciliation Importer](operations/finance-reconciliation-importer.md).
- [Operational Readiness](implementation/operational-readiness-specification.md).
- [RefundPayoutException Runtime](implementation/refund-payout-exception-runtime-specification.md).
- [Media Runtime Implementation Plan](implementation/media-runtime-implementation-plan.md) — implementation sequence dan per-environment activation gates; D9 parent owns runtime contract, T owns progress.

## D10 — Testing, Acceptance, dan Release Readiness

- [Backend Testing Specification](implementation/backend-testing-specification.md) — test catalog, current readiness snapshot, dependency sequence, risk register, dan release gates.
- [Backend Data Traceability](implementation/backend-data-traceability.md) — appendix mapping use case, model owner, API, permission/scope, invariant, dan test evidence.

## T — Satu-satunya Tracker Progres

- [Implementation Progress Checklist](implementation/implementation-progress-checklist.md) — checklist module-by-module, dependency, PR/commit/CI/test evidence, blocker, dan sisa pekerjaan. Dokumen desain lain tidak menjadi tracker progres.

## Audit dan bahan rekonsiliasi sementara

Dokumen berikut adalah sumber transisi/provenance yang belum menjadi parent/appendix canonical. Sebagian konten sudah sepenuhnya diserap dan tersisa hanya untuk provenance/disposition; sebagian masih dalam crosswalk. Jangan gunakan sebagai tracker progres atau sumber keputusan kedua.

- [Schema Implementation Status dan Readiness](domain/schema-implementation-status-and-readiness.md) — composite migration/provenance source; current main facts sudah diselaraskan, tetapi migration DAG, preflight evidence, dan historical snapshot masih menjalani crosswalk ke D4/D10/T.
- [Schema Gap Resolution Blueprint](implementation/schema-gap-resolution-blueprint.md) — migration dependency dan SG provenance sudah diserap ke D2/D3/D4/D5/D6/D7/D8/D9/D10/T; file tersisa hanya provenance/disposition cleanup.
- [Identity dan Roster Schema Reconciliation](implementation/schema-design-reconciliation-identity-and-roster.md) — generic identity-document policy target sudah diserap ke D4 Data Dictionary/DDL dan privacy boundary D8; bukan blocker NUN V1. Roster/Booker/status content juga sudah diserap ke D3/D4/D5/D6/D7/D8/D10/T; file tersisa hanya provenance.
- [NUN Schema Gap Decision Brief](business/nun-schema-gap-decision-brief.md) — keputusan bisnisnya sudah diserap ke D2 Business Workflows/Decision Register; file tersisa hanya provenance.
- [Booking Public Checkout Design](implementation/booking-public-checkout-design.md) — sumber detail checkout yang kontennya sudah diserap ke D2/D5/D7/D8/D10; tinggal provenance/disposition cleanup.
- [Departure Crew Roster Specification](implementation/departure-crew-roster-specification.md) — konten roster sudah diserap ke D3/D4/D5/D6/D7/D8/D10/T; route-level CSRF remediation untuk CrewProfile/CrewRoster/ExpenseVoid/FinanceAdjustment/PaymentExceptions tetap blocker di T; file tersisa hanya provenance/disposition cleanup.
- [Media Runtime Implementation Plan](implementation/media-runtime-implementation-plan.md) — urutan implementasi dan activation gates; kontrak runtime ada pada D9 parent dan progres ada pada T.

- [Matriks Rekonsiliasi Sumber](implementation/documentation-consolidation-assessment.md) — crosswalk section-level D1–D10; bahan sementara yang dihapus setelah konsolidasi dan final verification selesai.
- [Target Arsitektur Dokumentasi](implementation/target-documentation-architecture.md) — struktur 10 keluarga domain dan appendix teknis.
- Audit evidence: [CMS/Media](audits/cms-publication-versioning-media-audit.md), [Departure](audits/departure-trip-execution-lifecycle-audit.md), [Finance/Outbox](audits/finance-outbox-reconciliation-audit.md), [Identity/Access](audits/identity-access-audit-trail.md), [Private Trip](audits/private-trip-request-offer-lifecycle-audit.md).
- [Tigadewa Adventure UX Research](reference-research/tiga-dewa-adventure-analysis.md) — hanya pola UX, bukan requirement atau sumber konten NUN.

## Batas penting

- Keputusan bisnis NUN yang sudah CONFIRMED tidak boleh dibuka ulang atau ditanyakan ulang.
- Status schema, backend runtime, frontend integration, test evidence, dan production readiness adalah kelas bukti yang berbeda.
- Tidak ada implementasi runtime baru sebelum final Docs-First sign-off.
- README/dashboard final dan cleanup dokumen sumber dilakukan setelah seluruh parent/appendix stabil.
- CI dijalankan satu kali pada penutupan dokumentasi setelah final diff/link/heading review.
