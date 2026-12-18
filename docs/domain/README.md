# Indeks Domain dan Database

Folder ini memuat dokumen pemilik D3 dan D4. Peta lengkap D1–D10 dan tracker T berada di [Peta Dokumentasi](../README.md).

## D3 — Domain

- [Domain Model](./DomainModel.md) — aggregate, entity, ownership, relasi, lifecycle, state machine, dan invariant.
- [Transaction Rules](./TransactionRules.md) — batas transaksi, lock order, idempotency, concurrency, rollback, dan efek lanjutan.

## D4 — Database

- [Data Dictionary](../database/DataDictionary.md) — definisi field, tipe, nullability, default, enum, FK, index, dan makna fisik.
- [Database Design](../database/DatabaseDesign.md) — DDL, constraint, trigger/function, migration dependency, preflight, backfill, dan rollback.

## Aturan kepemilikan

D3 memiliki model konseptual dan transaksi. D4 memiliki struktur fisik PostgreSQL dan migration. Jangan menyalin status progres ke dokumen ini; status implementasi dan evidence aktual hanya dicatat pada [T — Implementation Progress](../implementation/ImplementationProgress.md).
