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

Logical Schema, Data Dictionary, DDL Design, dan Prisma Schema telah direkonsiliasi pada 99 tabel/model dan 862 kolom skalar eksplisit di `main` setelah SG-001 (PR #40). Enam migration telah berhasil dijalankan pada database PostgreSQL 18.7 yang bersih di CI. SG-001 persistence/API schema sudah merged, tetapi runtime domain, workflow integration/concurrency tests, seed strategy, dan production rollout plan tetap merupakan pekerjaan terpisah. Keputusan bisnis NUN yang belum final tetap berupa policy/configuration dan tidak dipaksakan menjadi default schema.

## Local development

1. Install Node.js 26 dan aktifkan Corepack/PNPM sesuai `packageManager`.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies: `pnpm install`.
5. Generate Prisma Client: `pnpm --filter @zirocraft/database prisma:generate`.
6. Jalankan API: `pnpm --filter @zirocraft/travel-api start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

Prisma Schema saat ini memuat 99 model dan 862 kolom skalar. PostgreSQL catalog setelah seluruh enam migration memuat 182 foreign keys (32 composite FKs), 116 non-primary unique indexes, 23 partial/expression unique indexes, 41 operational indexes, 192 CHECK constraints, dan 40 triggers. Clean migration/catalog validation SG-001 lulus pada PR CI #47816998631 dan main push CI #47817463800; main CI setelah rekonsiliasi dokumentasi PR #41 juga lulus pada run #47820820579. Jangan deploy ke production sebelum seed, backup, dan release plan disetujui.



Keputusan bisnis NUN yang sudah dikonfirmasi dan yang masih menunggu NUN dipisahkan dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md). Dokumen tersebut adalah indeks keputusan klien canonical.
