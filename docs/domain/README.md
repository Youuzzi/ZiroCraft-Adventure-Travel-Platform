# Pemodelan Domain dan Data

Dokumen pada direktori ini menjelaskan batas domain, kepemilikan data, entitas konseptual, relasi, serta konsistensi transaksi untuk backend ZiroCraft Adventure Travel Platform.

## Dokumen

- [Model domain dan kepemilikan data](./domain-model-and-data-ownership.md) — batas modul, katalog entitas, relasi utama, dan aturan kepemilikan.
- [Rancangan skema logis PostgreSQL](./postgresql-logical-schema.md) — tabel, kolom, relasi, constraint, indeks, dan batas transaksi V1.
- [Hasil review teknis skema PostgreSQL](./schema-review.md) — ringkasan temuan, invariant utama, dan kriteria lanjut ke DDL.
- [Review integritas skema PostgreSQL](./schema-integrity-review.md) — analisis rinci FK, kapasitas, konversi penawaran, pembayaran, refund, dan matriks pengujian.
- [Audit skema Cancellation dan Refund](./refund-cancellation-schema-review.md) — review historis; kontrak aktif berada pada logical schema, data dictionary, DDL design, dan schema-integrity-review.
- [Audit Meeting Point dan variasi paket](./meeting-point-and-package-variation-schema-review.md) — review historis; kontrak aktif berada pada logical schema, data dictionary, dan DDL design.
- [Data dictionary PostgreSQL V1](./postgresql-data-dictionary.md) — tipe data, nullability, default, kunci, dan batas validasi setiap tabel.
- [Rancangan DDL fisik PostgreSQL](./postgresql-ddl-design.md) — tipe final, relasi FK, CHECK/UNIQUE, partial index, kebijakan delete, indeks akses, dan urutan pembuatan tabel.
- [Audit silang skema dan DDL](./schema-ddl-audit.md) — verifikasi cakupan 100 tabel/876 kolom pada main setelah SG-008 PR #46 dan migration SG-003 scope pada audit branch, migration chain, dan PostgreSQL catalog assertions.
- [Kesiapan DDL dan keputusan terbuka](./ddl-readiness-and-open-decisions.md) — pemisahan baseline database yang sudah diterapkan dari keputusan bisnis dan gerbang go-live.
- [Katalog status dan lifecycle domain](./status-lifecycle-catalog.md) — baseline teknis status, allowlist CHECK, dan transisi state machine.
- [Batas transaksi dan konsistensi](./transaction-and-state-boundaries.md) — ringkasan batas transaksi, status, idempotensi, dan efek lanjutan.
- [Spesifikasi transaksi dan konsistensi](./transaction-specifications.md) — urutan operasi atomik untuk Booking, kapasitas, pembayaran, refund, reschedule, expiry, dan Outbox.

## Blueprint implementasi

- [Backend Module Implementation Blueprint](../implementation/backend-module-implementation-blueprint.md) — menerjemahkan ownership, lifecycle, API, transaksi, security, dan acceptance tests menjadi rencana implementasi per modul.

## Audit lintas domain

- [Departure & Trip Execution Lifecycle](../audits/departure-trip-execution-lifecycle-audit.md)
- [Private Trip Request & Offer Lifecycle](../audits/private-trip-request-offer-lifecycle-audit.md)
- [CMS Publication, Versioning & Media](../audits/cms-publication-versioning-media-audit.md)
- [Identity, Access, Audit Trail & Data Protection](../audits/identity-access-audit-trail.md)
- [Finance, Payment Boundary, Reconciliation & Outbox](../audits/finance-outbox-reconciliation-audit.md)

## Cara membaca

Model domain menjadi landasan konseptual; Logical Schema dan Data Dictionary menjadi kontrak tabel/kolom. DDL Design diwujudkan melalui Prisma baseline migration 0001 dan SQL integrity migration 0002. Migration chain telah diverifikasi melalui pipeline CI yang lebih baru; kegagalan catalog assertion run #135 adalah temuan historis dan bukan status CI terkini. Selalu gunakan hasil run CI terbaru pada commit yang sedang direview. Jumlah model/kolom dan catalog assertions harus diperbarui bersama setiap perubahan migration. Audit lifecycle tersedia pada direktori audits; perilaku runtime/concurrency, privilege, dan kesiapan production tetap harus diuji sebelum deployment.
