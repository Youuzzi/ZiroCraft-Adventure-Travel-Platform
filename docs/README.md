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

## Kendali kematangan dokumentasi

- [Register Audit dan Kematangan Dokumentasi](./documentation-audit-register.md) — inventaris dokumen, hierarki sumber kebenaran, kriteria audit, dan status program Docs-First.

## Acuan utama

- [Visi produk dan kebutuhan](product/product-vision-and-requirements.md)
- [Cakupan fitur V1](product/v1-feature-scope.md)
- [Register keputusan bisnis NUN ADVENTURE](business/client-decisions-and-open-items.md)
- [Ringkasan Keputusan NUN untuk Rekonsiliasi Kesenjangan Schema](business/nun-schema-gap-decision-brief.md)
- [Model domain dan kepemilikan data](domain/domain-model-and-data-ownership.md)
- [Data dictionary PostgreSQL V1](domain/postgresql-data-dictionary.md)
- [Status implementasi Prisma Schema dan migration](architecture/prisma-schema-implementation-status.md)
- [Spesifikasi transaksi dan konsistensi](domain/transaction-specifications.md)
- [Kebutuhan API dan integrasi](api/api-and-integration-requirements.md)
- [Kontrak API V1](api/api-contracts-v1.md)
- [Spesifikasi Implementasi Runtime CMS V1](implementation/cms-runtime-implementation-specification.md)
- [Spesifikasi Direktori Profil Tim dan Pemandu](implementation/team-guide-profile-specification.md) — profil publik, CMS Admin, publikasi, media, dan CTA WhatsApp.
- [Kontrak API detail CMS, Catalog, Pricing, dan Scheduling](api/api-contracts-cms-catalog-scheduling-v1.md)
- [Kontrak API detail Booking, Payment, Cancellation, dan Refund](api/api-contracts-booking-payment-v1.md)
- [Kontrak API detail Operations, Crew, Finance, Outbox, dan Audit](api/api-contracts-operations-finance-outbox-v1.md)
- [Spesifikasi Implementasi Identity dan Security V1](implementation/identity-security-implementation-specification.md)
- [Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1](implementation/admin-identity-frontend-integration-specification.md)
- [Spesifikasi Operational Readiness dan Deployment V1](implementation/operational-readiness-specification.md)
- [Spesifikasi Backup dan Recovery V1](operations/backup-and-recovery-v1.md) — target production untuk backup otomatis PostgreSQL/media, salinan off-site, verifikasi, export CMS, controlled restore, dan post-restore quarantine; PR #137 saat ini baru menyediakan backup lokal manual terenkripsi dan verify.
- [Provisioning Media Runtime](operations/media-runtime-provisioning.md) — identitas database worker, konfigurasi scanner, delivery, cleanup, dan batas adapter provider.
- [Penyimpanan Media Lokal](operations/local-filesystem-media-storage.md) — filesystem persisten V1, upload capability, private read, ClamAV, variants, dan public delivery backend.
- [Importer Rekonsiliasi Finance](operations/finance-reconciliation-importer.md) — import statement ternormalisasi dengan workload identity, typed source, idempotency, dan AuditEvent.
- [Spesifikasi Runtime RefundPayoutException](implementation/refund-payout-exception-runtime-specification.md) — alur exception payout, proof privat, verifikasi/reject, dan integrasi Media Runtime.
- [Blueprint Resolusi Schema Gaps V1](implementation/schema-gap-resolution-blueprint.md)
- [Rencana Kerja Implementasi V1 — Schema dan Runtime](implementation/v1-implementation-workplan.md)
- [SG-001 — Booking dan Public Checkout Design V1](implementation/booking-public-checkout-design.md)
- [SG-001 — Spesifikasi Implementasi Runtime](implementation/booking-runtime-implementation-specification.md)
- [SG-008 — CMS Media Purpose and Domain Isolation Design V1](implementation/cms-media-purpose-isolation-design.md)
- [SG-008 — Spesifikasi Implementasi Runtime Media](implementation/media-runtime-implementation-specification.md)
- [SG-008 — Rencana Implementasi Runtime](implementation/media-runtime-implementation-plan.md)
- [SG-001 / SG-008 — Spesifikasi Integrasi Frontend](implementation/frontend-integration-specification.md)
- [SG-001 / SG-008 — Traceability Dokumentasi dan Pengujian](implementation/documentation-and-test-traceability.md)
- [Model Operasional V1](implementation/operational-model-v1.md) — model operasional V1 untuk panduan peserta dan koordinasi kru.
- [SG-004 Roster Kru Departure Sederhana](implementation/departure-crew-roster-specification.md) — kontrak persistence/API/UI roster V1.
- [Matriks Kesiapan Implementasi V1](implementation/implementation-readiness-matrix.md)
- [Blueprint implementasi backend](implementation/README.md)
- [Katalog use case backend V1](implementation/backend-use-case-catalog.md)
- [Matriks otorisasi backend V1](implementation/backend-authorization-matrix.md)
- [Traceability data backend V1](implementation/backend-data-traceability.md)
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
