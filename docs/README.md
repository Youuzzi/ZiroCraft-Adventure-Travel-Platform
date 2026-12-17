# Dokumentasi ZiroCraft Adventure Travel Platform

> Status Docs-First: **PASS WITH ACCEPTED GAPS** per 16 Desember 2026. Status ini adalah sign-off kesiapan dokumentasi, bukan implementation readiness atau production readiness.

Dokumen normatif memiliki satu canonical owner. Index ini hanya navigasi; keputusan dan kontrak berada pada dokumen yang ditautkan. Progress lintas modul dan evidence aktual ditrack hanya pada [Implementation Progress Checklist](implementation/implementation-progress-checklist.md). Dokumen schema/architecture tetap menjadi sumber fakta teknis untuk `origin/main`, PR #137, target desain, dan bukti environment; kelas bukti tersebut tidak boleh dicampur atau dipromosikan tanpa verifikasi.

## Product & Requirements

- [Visi Produk dan Kebutuhan](product/product-vision-and-requirements.md) — visi, kebutuhan dan scope V1.

## Business Rules & Workflows

- [Register Keputusan Bisnis NUN ADVENTURE V1](business/client-decisions-and-open-items.md) — keputusan CONFIRMED, rationale dan item onboarding.
- [Spesifikasi Alur Bisnis](business/business-workflows.md) — alur Open/Private Trip, payment/refund, CMS, serta operating boundary manual/Core.

## Domain & Database

- [Model Domain dan Kepemilikan Data](domain/domain-model-and-data-ownership.md) — ownership, aggregate dan lifecycle.
- [Spesifikasi Transaksi dan Konsistensi](domain/transaction-specifications.md) — transaction boundary, concurrency, idempotency dan rollback.
- [PostgreSQL Logical Schema](domain/postgresql-logical-schema.md) — relasi dan invariant logis.
- [PostgreSQL Data Dictionary](domain/postgresql-data-dictionary.md) — definisi field dan semantik.
- [PostgreSQL DDL Design](domain/postgresql-ddl-design.md) — target physical schema, constraint, index dan migration design.
- [Schema Implementation Status and Readiness](domain/schema-implementation-status-and-readiness.md) — bukti source/migration dan status kesiapan; bukan klaim penerapan environment.

## API Contracts

- [Kontrak API V1](api/api-contracts-v1.md) — konvensi, error dan index endpoint.
- [Booking, Payment dan Refund API](api/api-contracts-booking-payment-v1.md).
- [CMS, Catalog dan Scheduling API](api/api-contracts-cms-catalog-scheduling-v1.md).
- [Operations, Finance dan Outbox API](api/api-contracts-operations-finance-outbox-v1.md).
- [Authentication and Authorization API](api/authentication-and-authorization.md).

## Architecture

- [Arsitektur Sistem Backend](architecture/backend-system-architecture.md) — modular monolith dan batas modul.
- [Deployment dan Data Isolation](architecture/deployment-and-data-isolation.md) — instalasi dan database terisolasi per client.
- [Engineering Quality Strategy](architecture/engineering-quality-strategy.md).
- [Technology Selection](architecture/technology-selection.md).

## Backend, Frontend & Security

- [Backend Module Implementation Blueprint](implementation/backend-module-implementation-blueprint.md).
- [Backend Module Integration Contracts](implementation/backend-module-integration-contracts.md).
- [Backend Use Case Catalog](implementation/backend-use-case-catalog.md).
- [Backend Authorization Matrix](implementation/backend-authorization-matrix.md).
- [Backend Data Traceability](implementation/backend-data-traceability.md).
- [Backend Testing Specification](implementation/backend-testing-specification.md).
- [CMS Runtime Specification](implementation/cms-runtime-implementation-specification.md).
- [Identity and Security Specification](implementation/identity-security-implementation-specification.md).
- [Frontend Integration Specification](implementation/frontend-integration-specification.md). Ketersediaan repository dan implementasi frontend tetap **NOT VERIFIED** sampai diperiksa.
- [Booking Public Checkout Design](implementation/booking-public-checkout-design.md) dan [Booking Runtime Specification](implementation/booking-runtime-implementation-specification.md).
- [Departure Crew Roster Specification](implementation/departure-crew-roster-specification.md).
- [CMS Media Purpose Isolation Design](implementation/cms-media-purpose-isolation-design.md) dan [Media Runtime Specification](implementation/media-runtime-implementation-specification.md).
- [RefundPayoutException Runtime Specification](implementation/refund-payout-exception-runtime-specification.md).
- [Implementation Readiness Planning](implementation/implementation-readiness-planning.md) — assessment kesiapan dan dependency, bukan task progress.
- [Implementation Module Breakdown & Progress Checklist](implementation/implementation-progress-checklist.md) — pusat status/evidence implementasi; status awal mengikuti baseline audit dan checklist ini bukan otorisasi coding.

## Operations & Deployment

- [Operational Readiness](implementation/operational-readiness-specification.md).
- [Backup and Recovery](operations/backup-and-recovery-v1.md).
- [Finance Reconciliation Importer](operations/finance-reconciliation-importer.md).
- [Media Runtime Provisioning](operations/media-runtime-provisioning.md).

## Audits & References

- [Documentation Audit Register](documentation-audit-register.md) — historical baseline dan current inventory; status audit bukan status implementasi.
- Audit reports: [CMS/Media](audits/cms-publication-versioning-media-audit.md), [Departure](audits/departure-trip-execution-lifecycle-audit.md), [Finance/Outbox](audits/finance-outbox-reconciliation-audit.md), [Identity/Access](audits/identity-access-audit-trail.md), dan [Private Trip](audits/private-trip-request-offer-lifecycle-audit.md).
- [Documentation Consolidation Assessment](implementation/documentation-consolidation-assessment.md) dan [Target Documentation Architecture](implementation/target-documentation-architecture.md) — provenance keputusan struktur dokumentasi.
- [Tiga Dewa Adventure Research](reference-research/tiga-dewa-adventure-analysis.md) — referensi eksternal, bukan requirement NUN.

Audit lintas domain membahas Departure/Trip Execution, Private Trip Request/Offer, CMS/Media, Identity/Access, dan Finance/Outbox. Kelima laporan di atas adalah evidence/historical findings; keputusan CONFIRMED tetap dimiliki Client Decisions, kontrak transport tetap dimiliki API, dan audit tidak menggantikan acceptance test atau production security review.

Audit reports juga menegaskan bahwa keputusan bisnis NUN yang belum dibuka tidak boleh ditebak atau di-hardcode. SLA refund publik dan harga Meeting Point non-nol hanya memerlukan keputusan jika NUN mengaktifkan komitmen/konfigurasi tersebut; keduanya tidak membuka kembali refund schedule yang telah dikonfirmasi. Detail temuan dan batas audit tetap berada pada kelima laporan audit.

Dokumen domain dibaca berurutan dari ownership dan lifecycle pada Domain Model, ke Transaction Specifications, Logical Schema, Data Dictionary, DDL Design, lalu Schema Implementation Status and Readiness. Target DDL tidak membuktikan migration telah diterapkan ke environment. Backend implementation documents mendefinisikan module ownership, use cases, authorization, data/test traceability, acceptance dan operational gates; readiness planning memetakan gap/dependency, bukan progress tracker.

Urutan baca domain ini membedakan model konseptual, kontrak tabel/kolom, DDL target, bukti migration, dan runtime. CI/catalog evidence bertanggal lama tetap historis; status source `main` mengikuti SHA pada schema status, sedangkan runtime/concurrency, privilege, dan production readiness membutuhkan bukti tersendiri. Kriteria modul dan release terdapat pada [Backend Module Implementation Blueprint](implementation/backend-module-implementation-blueprint.md), [Backend Testing Specification](implementation/backend-testing-specification.md), dan [Implementation Readiness Planning](implementation/implementation-readiness-planning.md). Setiap perubahan kontrak perlu memperbarui canonical owner dan cross-reference yang terdampak; keputusan bisnis terbuka tidak boleh di-hardcode.

## Hierarki sumber dan batas audit

- Keputusan bisnis NUN berada pada [Client Decisions](business/client-decisions-and-open-items.md); alur lintas aktor berada pada [Business Workflows](business/business-workflows.md).
- Ownership dan lifecycle domain berada pada [Domain Model](domain/domain-model-and-data-ownership.md); transaksi pada [Transaction Specifications](domain/transaction-specifications.md); logical schema, field semantics, DDL target, dan bukti implementasi masing-masing berada pada dokumen schema di atas.
- Kontrak wire berada pada API documents; application/module behavior dan acceptance berada pada implementation specifications. Audit reports adalah catatan temuan dan provenance, bukan pengganti keputusan atau kontrak canonical.
- Audit dapat mencatat accepted gaps. `PASS WITH ACCEPTED GAPS` tidak berarti seluruh runtime, security/privacy, frontend, deployment, atau production recovery telah diverifikasi.

Checklist progres implementasi belum tersedia dan tidak menjadi prasyarat navigasi dokumentasi saat ini. Checklist baru direncanakan setelah Documentation Integrity Audit dan Module Breakdown/Checklist Design.

PR #137 (`feat/sg008-media-runtime-rush-main`) tetap terpisah dari `origin/main` sampai integrasi diverifikasi. Tidak ada klaim bahwa PR tersebut sudah merged. Status production memerlukan bukti deployment, provider, monitoring, backup/restore dan recovery tersendiri.
