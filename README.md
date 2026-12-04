# ZiroCraft Adventure Travel Platform

Platform backend untuk operator wisata petualangan yang dibangun di atas Core netral merek milik ZiroCraft.

## Prinsip proyek

- Core dapat digunakan ulang untuk klien berbeda tanpa fork khusus merek.
- Setiap klien memiliki deployment backend dan basis data terpisah.
- NUN ADVENTURE merupakan implementasi klien pertama dan referensi penerapan.
- Repository ini khusus backend. Website publik dan portal admin dibangun pada repository frontend terpisah.
- Kontrak API dan dokumentasi integrasi menjadi penghubung backend dengan frontend.

## Dokumentasi

Dokumentasi proyek tersedia pada [direktori docs](./docs/README.md), dikelompokkan berdasarkan bidang produk, bisnis, API, riset referensi, website, dan arsitektur.

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa dan framework: TypeScript, NestJS 12, dan ESM.
- Workspace: PNPM Workspace.
- Database: PostgreSQL.
- ORM: Prisma ORM 7 dengan driver adapter PostgreSQL.
- Pengujian: Vitest dan integration test menggunakan PostgreSQL.

Rincian evaluasi, keputusan, dan referensi tersedia pada [dokumen pemilihan teknologi](./docs/architecture/technology-selection.md). Versi mayor PostgreSQL, penyedia deployment, object storage, queue, dan observability masih perlu ditetapkan.

## Rencana rekayasa

Pekerjaan dilanjutkan berdasarkan dependensi: pemodelan domain dan data, keamanan dan kontrol akses, fondasi repository, implementasi backend, lalu integrasi dan rilis. Fondasi teknologi dipilih lebih dahulu; implementasi domain dimulai setelah konfigurasi repository, CI, dan pemeriksaan kompatibilitas terbukti.
