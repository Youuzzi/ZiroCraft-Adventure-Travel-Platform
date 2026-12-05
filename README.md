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
- Database: PostgreSQL 18.7.
- ORM: Prisma ORM 7 dengan driver adapter PostgreSQL (`@prisma/adapter-pg`).
- Pengujian: Vitest dan integration test menggunakan PostgreSQL.

Rincian evaluasi, keputusan, dan referensi tersedia pada [dokumen pemilihan teknologi](./docs/architecture/technology-selection.md). PostgreSQL 18.7 menjadi baseline; penyedia deployment, object storage, queue, dan observability akan dipilih terpisah.

## Rencana rekayasa

Logical Schema, Data Dictionary, dan DDL Design telah direkonsiliasi pada 95 tabel dan 789 kolom eksplisit. Fondasi workspace NestJS dan Prisma Schema first pass sudah dibuat; validasi CI sedang berjalan setelah audit CMS dan identity/access. Migration baseline, domain modules, dan integration tests tetap menunggu audit constraint. Keputusan bisnis NUN yang belum final tetap berupa policy/configuration dan tidak dipaksakan menjadi default schema.

## Local development

1. Install Node.js 26 dan aktifkan Corepack/PNPM sesuai `packageManager`.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies: `pnpm install`.
5. Generate Prisma Client: `pnpm --filter @zirocraft/database prisma:generate`.
6. Jalankan API: `pnpm --filter @zirocraft/travel-api start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

Prisma Schema saat ini memuat 95 model dan 794 kolom, 86 unique constraints yang dapat direpresentasikan, 143 relasi FK satu kolom, serta 6 relasi FK komposit untuk kepemilikan revisi CMS. Constraint komposit domain lain, partial/functional unique index, CHECK lintas domain, serta migration SQL masih dalam audit. Composite FK, partial/functional unique index, CHECK lintas domain, serta migration SQL masih dalam audit; jangan menjalankan `migrate deploy` sebelum migration baseline dinyatakan siap.

