# Pemodelan Domain dan Data

Dokumen pada direktori ini menjelaskan batas domain, kepemilikan data, entitas konseptual, relasi, serta konsistensi transaksi untuk backend ZiroCraft Adventure Travel Platform.

## Dokumen

- [Model domain dan kepemilikan data](./domain-model-and-data-ownership.md) — batas modul, katalog entitas, relasi utama, dan aturan kepemilikan.
- [Rancangan skema logis PostgreSQL](./postgresql-logical-schema.md) — tabel, kolom, relasi, constraint, indeks, dan batas transaksi V1.
- [Hasil review integritas skema PostgreSQL](./schema-integrity-review.md) — penguatan FK komposit, kapasitas, konversi penawaran, pembayaran, refund, dan skenario pengujian.
- [Batas transaksi dan konsistensi](./transaction-and-state-boundaries.md) — transaksi atomik, konkurensi kapasitas, idempotensi, status, dan efek lanjutan.

## Cara membaca

Model domain menjadi landasan konseptual; rancangan skema logis menerjemahkannya menjadi struktur tabel awal. Keduanya belum merupakan migration SQL. Kolom, indeks, constraint, dan transisi status final harus melalui review teknis serta pengujian sebelum implementasi.

- [Hasil review teknis skema PostgreSQL](schema-review.md) — temuan integritas, invariant transaksi, dan kriteria sebelum DDL.
