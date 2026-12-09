# Dokumentasi Produk dan Backend

Dokumentasi proyek dikelompokkan berdasarkan bidang tanggung jawab agar mudah ditemukan dan dipelihara.

## Direktori

| Direktori | Isi |
|---|---|
| [product](./product/) | Visi produk, kebutuhan, dan cakupan fitur |
| [business](./business/) | Alur bisnis dan aturan operasional |
| [domain](./domain/) | Pemodelan domain, kepemilikan data, relasi, skema PostgreSQL, transaksi, dan konsistensi |
| [api](./api/) | Kebutuhan API, kontrak endpoint, dan integrasi frontend |
| [implementation](./implementation/) | Blueprint implementasi NestJS per area backend, dependency, security, transaksi, dan acceptance tests |
| [reference-research](./reference-research/) | Analisis produk referensi |
| [website](./website/) | Arsitektur informasi dan URL website sebagai acuan integrasi |
| [architecture](./architecture/) | Evaluasi teknologi, arsitektur backend, isolasi deployment, dan strategi kualitas |
| [audits](./audits/) | Audit lifecycle, keamanan, CMS, Finance, Outbox, dan integritas schema |

## Prinsip dokumentasi

- Narasi, penjelasan, tabel, dan judul dokumentasi menggunakan bahasa Indonesia.
- Istilah domain/engineering yang menjadi nama resmi, identifier kode, nama tabel/field, enum, endpoint, permission code, standar protokol, dan nama teknologi dipertahankan dalam bentuk aslinya agar tidak mengubah makna teknis.
- Nama direktori dan berkas menggunakan istilah teknis yang jelas, konsisten, dan profesional.
- Penomoran hanya digunakan jika memiliki makna teknis atau kebutuhan referensi yang nyata.
- Dokumen menjelaskan kondisi dan keputusan aktual; hal yang belum diputuskan harus ditandai sebagai terbuka.
- Status rancangan, implementasi, pengujian, dan production readiness harus dibedakan secara eksplisit.
- Perubahan kontrak API, domain, keamanan, dan alur bisnis harus diikuti pembaruan dokumentasi terkait.

## Acuan utama

- [Visi produk dan kebutuhan](product/product-vision-and-requirements.md)
- [Cakupan fitur V1](product/v1-feature-scope.md)
- [Register keputusan bisnis NUN ADVENTURE](business/client-decisions-and-open-items.md)
- [NUN Schema Gap Design Decision Brief](business/nun-schema-gap-decision-brief.md)
- [Model domain dan kepemilikan data](domain/domain-model-and-data-ownership.md)
- [Data dictionary PostgreSQL V1](domain/postgresql-data-dictionary.md)
- [Status implementasi Prisma Schema dan migration](architecture/prisma-schema-implementation-status.md)
- [Spesifikasi transaksi dan konsistensi](domain/transaction-specifications.md)
- [Kebutuhan API dan integrasi](api/api-and-integration-requirements.md)
- [Kontrak API V1](api/api-contracts-v1.md)
- [Spesifikasi Implementasi Runtime CMS V1](implementation/cms-runtime-implementation-specification.md)
- [Kontrak API detail CMS, Catalog, Pricing, dan Scheduling](api/api-contracts-cms-catalog-scheduling-v1.md)
- [Kontrak API detail Booking, Payment, Cancellation, dan Refund](api/api-contracts-booking-payment-v1.md)
- [Kontrak API detail Operations, Crew, Finance, Outbox, dan Audit](api/api-contracts-operations-finance-outbox-v1.md)
- [Spesifikasi Implementasi Identity dan Security V1](implementation/identity-security-implementation-specification.md)
- [Spesifikasi Operational Readiness dan Deployment V1](implementation/operational-readiness-specification.md)
- [Blueprint Resolusi Schema Gaps V1](implementation/schema-gap-resolution-blueprint.md)
- [Schema Gap Design Closure — Master Workplan V1](implementation/schema-gap-design-closure-workplan.md)
- [SG-001 — Booking dan Public Checkout Design V1](implementation/sg-001-booking-public-checkout-design.md)
- [SG-001 — Runtime Implementation Specification](implementation/sg-001-runtime-implementation-specification.md)
- [SG-008 — CMS Media Purpose and Domain Isolation Design V1](implementation/sg-008-cms-media-purpose-isolation-design.md)
- [SG-008 — Media Runtime Implementation Specification](implementation/sg-008-media-runtime-implementation-specification.md)
- [SG-008 — Runtime Implementation Plan](implementation/sg-008-runtime-implementation-plan.md)
- [SG-001 / SG-008 — Frontend Integration Specification](implementation/sg-001-sg-008-frontend-integration-specification.md)
- [SG-001 / SG-008 — Documentation and Test Traceability](implementation/sg-001-sg-008-documentation-and-test-traceability.md)
- [SG-001 / SG-008 — Documentation Closure Plan](implementation/sg-001-sg-008-documentation-closure-plan.md)
- [SG-001 / SG-008 — Documentation Closure Review](implementation/sg-001-sg-008-documentation-closure-review.md) — HISTORICAL REVIEW SNAPSHOT; controlled expiry discrepancy later closed by PR #55 and repository-wide reconciliation PR #61.
- [SG-003 — PRE_TRIP Frontend Integration Specification](implementation/sg-003-frontend-integration-specification.md) — HISTORICAL/SUPERSEDED; do not build this workflow.
- [SG-003 — Documentation Closure Review](implementation/sg-003-documentation-closure-review.md) — HISTORICAL/SUPERSEDED by PR #60.
- [SG-004 — Planned Crew Frontend Integration Specification](implementation/sg-004-frontend-integration-specification.md) — HISTORICAL/SUPERSEDED; use the minimal roster specification instead.
- [SG-004 — Documentation Closure Review](implementation/sg-004-documentation-closure-review.md) — HISTORICAL/SUPERSEDED by PR #60.
- [SG-003/SG-004 Controlled Operational Simplification](implementation/sg-003-sg-004-operational-simplification-amendment.md) — current V1 authority for simplified operations.
- [SG-004 Minimal Departure Crew Roster](implementation/sg-004-minimal-departure-crew-roster-specification.md) — current proposed roster persistence/API/UI contract.
- [SG-001 — 15-Minute Payment Expiry API Amendment Record](implementation/sg-001-15-minute-payment-expiry-contract-change-proposal.md) — controlled amendment record; canonical semantics are in the Booking/Payment API contract.
- [SG-003 — Departure PRE_TRIP Preparation Design V1](implementation/sg-003-departure-preparation-design.md) — HISTORICAL/SUPERSEDED; PRE_TRIP readiness subsystem is excluded from V1.
- [SG-004 — Planned Crew Assignment Design V1](implementation/sg-004-planned-crew-assignment-design.md) — HISTORICAL/SUPERSEDED; use the minimal Departure roster specification.
- [SG-002 — Departure Participant Attendance Design V1](implementation/sg-002-departure-participant-attendance-design.md) — design reference for the participant attendance and Operations registration contract.
- [Implementation Readiness Matrix V1](implementation/implementation-readiness-matrix.md)
- [Blueprint implementasi backend](implementation/README.md)
- [Katalog use case backend V1](implementation/backend-use-case-catalog.md)
- [Matriks authorization backend V1](implementation/backend-authorization-matrix.md)
- [Data traceability backend V1](implementation/backend-data-traceability.md)
- [Kontrak integrasi antar modul backend V1](implementation/backend-module-integration-contracts.md)
- [Spesifikasi pengujian backend V1](implementation/backend-testing-specification.md)
- [Strategi kualitas dan rekayasa](architecture/engineering-quality-strategy.md)
- [Arsitektur website publik, Admin Dashboard, dan Finance](architecture/public-admin-finance-architecture.md)

## Audit lintas domain

- [Audit Departure dan Trip Execution](audits/departure-trip-execution-lifecycle-audit.md)
- [Audit Private Trip Request dan Offer](audits/private-trip-request-offer-lifecycle-audit.md)
- [Audit CMS, publikasi, versi konten, dan media](audits/cms-publication-versioning-media-audit.md)
- [Audit Identity, Access, Audit Trail, dan perlindungan data](audits/identity-access-audit-trail.md)
- [Audit Finance, batas Payment, rekonsiliasi, dan Outbox](audits/finance-outbox-reconciliation-audit.md)
- [Audit dokumentasi seluruh repository — 9 Desember 2026](audits/repository-wide-documentation-audit-2026-12-09.md)
