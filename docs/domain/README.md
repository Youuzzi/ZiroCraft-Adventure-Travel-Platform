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
- [Audit silang skema dan DDL](./schema-ddl-audit.md) — verifikasi cakupan 90 tabel/750 kolom serta daftar temuan dan koreksi konsistensi.
- [Kesiapan DDL dan keputusan terbuka](./ddl-readiness-and-open-decisions.md) — pemisahan keputusan bisnis, baseline teknis, blocker DDL, dan gerbang migration.
- [Katalog status dan lifecycle domain](./status-lifecycle-catalog.md) — konsolidasi state yang telah ditetapkan, kandidat, dan allowlist yang masih terbuka.
- [Batas transaksi dan konsistensi](./transaction-and-state-boundaries.md) — ringkasan batas transaksi, status, idempotensi, dan efek lanjutan.
- [Spesifikasi transaksi dan konsistensi](./transaction-specifications.md) — urutan operasi atomik untuk Booking, kapasitas, pembayaran, refund, reschedule, expiry, dan Outbox.

## Cara membaca

Model domain menjadi landasan konseptual; rancangan skema logis menerjemahkannya menjadi struktur tabel awal. Hasil review integritas dan spesifikasi transaksi memperjelas invariant lintas tabel dan konkurensi. Dokumen-dokumen ini belum merupakan migration SQL. Kolom, indeks, constraint, serta transisi status final harus melalui rekonsiliasi dan pengujian sebelum implementasi.
