# ZiroCraft Adventure Travel Platform

Platform backend reusable untuk operator wisata petualangan, dibangun sebagai Core netral merek oleh ZiroCraft.

## Prinsip proyek

- **Modular monolith** dengan batas modul dan domain ownership yang eksplisit.
- Setiap klien memiliki deployment backend dan database terisolasi; proyek ini bukan multi-tenant SaaS/control plane.
- NUN ADVENTURE merupakan implementasi klien pertama dan referensi penerapan Core.
- Website publik dan Admin Dashboard berada di workspace monorepo ini pada `apps/web`; API berada pada `apps/api`.
- Kontrak API dan dokumentasi integrasi menjadi penghubung backend dengan frontend.
- Konten, paket, destinasi, itinerary, dan halaman publik NUN dikelola melalui CMS/Catalog, bukan di-hardcode pada frontend.

## Dokumentasi

Mulai dari [Peta Dokumentasi](./docs/README.md) untuk menemukan 10 dokumen induk dan satu tracker progres.

Dokumen penting:
- [Persyaratan Produk](./docs/product/ProductRequirements.md)
- [Aturan Bisnis](./docs/business/BusinessRules.md)
- [Model Domain](./docs/domain/DomainModel.md)
- [Database Schema](./docs/database/DatabaseSchema.md)
- [Kontrak API](./docs/api/APIContracts.md)
- [Arsitektur Sistem](./docs/architecture/SystemArchitecture.md)
- [Spesifikasi Frontend](./docs/frontend/FrontendSpecification.md)
- [Spesifikasi Keamanan](./docs/security/SecuritySpecification.md)
- [Operasional Runtime](./docs/runtime/RuntimeOperations.md)
- [Pengujian dan Rilis](./docs/testing/TestingAndRelease.md)
- [Progress Implementasi](./docs/implementation/ImplementationProgress.md)

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa/framework: TypeScript, NestJS 12, ESM.
- Workspace: Microsoft Rush 5.182.1 + PNPM 10.27.0.
- Database: PostgreSQL 18.
- ORM: Prisma ORM 7 dengan PostgreSQL driver adapter.
- Testing: Vitest dan integration test menggunakan PostgreSQL.

Rationale, versi toolchain, dan batas kompatibilitas berada pada [Arsitektur Sistem](./docs/architecture/SystemArchitecture.md). Provisioning dan deployment berada pada [Operasional Runtime](./docs/runtime/RuntimeOperations.md).

## Local development

1. Install Node.js 26 dan Microsoft Rush 5.182.1; PNPM 10.27.0 dikelola oleh Rush.
2. Jalankan `./scripts/setup-local-env.ps1` dari PowerShell. Script membuat `.env` bila belum ada, mengisi/memperbaiki key Base64 32-byte yang invalid, membuat password PostgreSQL lokal bila masih placeholder, dan mempertahankan secret valid yang sudah ada. Nilai secret tidak ditampilkan.
3. Jangan gunakan key hex untuk variabel yang meminta Base64. Script menyiapkan key untuk CSRF, rate limit, public access token, MFA, dan identity delivery.
4. Jalankan PostgreSQL: `docker compose up -d postgres`.
5. Install dependencies dari root: `rush install`.
6. Generate Prisma Client dan terapkan migration:
   - `cd packages/database`
   - `rushx prisma:generate`
   - `rushx prisma:migrate:deploy`
7. Jalankan API:
   - `cd apps/api`
   - `rushx start:dev`

API dan Prisma config memuat `.env` dari root repository, jadi tidak perlu menyalin file rahasia ke folder aplikasi atau package.

- API liveness: `GET /api/v1/health/live`
- Database readiness: `GET /api/v1/health/ready`

### Media runtime lokal

Media runtime sengaja **paused secara default** agar API dan database dapat dijalankan tanpa mengaktifkan worker yang belum diprovisikan. Jangan mengubah adapter ke `local` hanya untuk membuat API boot.

Untuk mengaktifkan alur media lokal, siapkan terlebih dahulu persistent storage di luar repository, HTTPS public base URL, ClamAV daemon, serta dedicated database identities untuk scanner, variant, cleanup, delivery, dan public-read sesuai [Operasional Runtime](./docs/runtime/RuntimeOperations.md). Jangan memakai `DATABASE_URL` aplikasi sebagai pengganti role least-privilege pada environment selain development lokal yang terisolasi.

Konfigurasi lengkap, backup/recovery, deployment, dan go-live procedure berada pada [Operasional Runtime](./docs/runtime/RuntimeOperations.md).

## Batas kesiapan produk

CI yang lulus membuktikan pemeriksaan source dan test yang dijalankan workflow, bukan kesiapan seluruh alur produk. Catalog/Pricing, Departure, Booking/checkout, Midtrans, Private Trip, CMS Admin UI, dan Admin workflows tetap mengikuti status serta blocker pada [Progress Implementasi](./docs/implementation/ImplementationProgress.md). Jangan menganggap halaman frontend atau data demo sebagai workflow operasional.
