# ZiroCraft Adventure Travel Platform

Platform backend reusable untuk operator wisata petualangan, dibangun sebagai Core netral merek oleh ZiroCraft.

## Prinsip proyek

- **Modular monolith** dengan batas modul dan domain ownership yang eksplisit.
- Setiap klien memiliki deployment backend dan database terisolasi; proyek ini bukan multi-tenant SaaS/control plane.
- NUN ADVENTURE merupakan implementasi klien pertama dan referensi penerapan Core.
- Website publik dan Admin Dashboard berada pada repository frontend terpisah.
- Kontrak API dan dokumentasi integrasi menjadi penghubung backend dengan frontend.
- Konten, paket, destinasi, itinerary, dan halaman publik NUN dikelola melalui CMS, bukan di-hardcode pada frontend.

## Dokumentasi

Mulai dari [Peta Dokumentasi](./docs/README.md) untuk menemukan sumber kebenaran D1–D10 dan tracker implementasi.

Dokumen penting:
- [Arsitektur Sistem](./docs/architecture/SystemArchitecture.md)
- [Keputusan Bisnis NUN](./docs/business/BusinessDecisions.md)
- [Kontrak API](./docs/api/APIContracts.md)
- [Progress Implementasi](./docs/implementation/ImplementationProgress.md)

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa/framework: TypeScript, NestJS 12, ESM.
- Workspace: Microsoft Rush 5.182.1 + PNPM 10.27.0.
- Database: PostgreSQL 18.
- ORM: Prisma ORM 7 dengan PostgreSQL driver adapter.
- Testing: Vitest dan integration test menggunakan PostgreSQL.

Rationale, versi toolchain, dan batas kompatibilitas berada pada [System Architecture](./docs/architecture/SystemArchitecture.md). Provisioning dan deployment requirements berada pada dokumen D9.

## Local development

1. Install Node.js 26 dan Microsoft Rush 5.182.1; PNPM 10.27.0 dikelola oleh Rush.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies dari root: `rush install`.
5. Generate Prisma Client: `cd packages/database && rushx prisma:generate`.
6. Jalankan API: `cd apps/api && rushx start:dev`.

- API liveness: `GET /api/v1/health/live`
- Database readiness: `GET /api/v1/health/ready`

Untuk konfigurasi environment, backup/recovery, deployment, dan go-live procedure, ikuti dokumen D9 pada [Peta Dokumentasi](./docs/README.md).
