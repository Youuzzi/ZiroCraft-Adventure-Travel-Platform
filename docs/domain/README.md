# Pemodelan Domain dan Data

Dokumen pada direktori ini menjelaskan batas domain, kepemilikan data, entitas konseptual, relasi, serta konsistensi transaksi untuk backend ZiroCraft Adventure Travel Platform.

## Dokumen

- [Model domain dan kepemilikan data](./domain-model-and-data-ownership.md) — batas modul, katalog entitas, relasi utama, dan aturan kepemilikan.
- [Batas transaksi dan konsistensi](./transaction-and-state-boundaries.md) — transaksi atomik, konkurensi kapasitas, idempotensi, status, dan efek lanjutan.

## Cara membaca

Dokumen ini merupakan rancangan konseptual untuk memandu desain skema PostgreSQL dan implementasi modular monolith. Nama entitas belum otomatis menjadi nama tabel final. Kolom, indeks, constraint, enum, dan migration ditetapkan setelah aturan bisnis terkait dikonfirmasi dan skema ditinjau.
