# ZiroCraft Adventure Travel Platform

Platform backend untuk operator wisata petualangan yang dibangun di atas Core netral merek milik ZiroCraft.

## Prinsip proyek

- Core dapat digunakan ulang untuk klien berbeda tanpa fork khusus merek.
- Setiap klien memiliki deployment backend dan basis data terpisah.
- NUN ADVENTURE merupakan implementasi klien pertama dan referensi penerapan.
- Repository ini khusus backend. Website publik dan portal admin dibangun pada repository frontend terpisah.
- Kontrak API dan dokumentasi integrasi menjadi penghubung backend dengan frontend.

## Dokumentasi

Dokumentasi proyek tersedia pada [indeks dokumentasi](./docs/README.md), yang memetakan dokumen induk, appendix teknis, audit evidence, dan tracker.

## Status Docs-First

| Area | Status saat ini |
|---|---|
| Docs-First sign-off | **Belum final untuk struktur konsolidasi saat ini.** Audit per kelompok dan crosswalk telah dilakukan, tetapi isi dokumen induk, appendix, serta penghapusan sumber belum seluruhnya direkonsiliasi. |
| Keputusan bisnis NUN V1 | Keputusan final tercatat; DP tepat 50% atau FULL 100%, One Day Trip, refund/reschedule, H-3, privasi, dan batas operasi dipertahankan. Materi onboarding/legal dan konfigurasi deployment tetap gerbang tersendiri. |
| Konsolidasi dokumentasi | Sedang direkonsiliasi pada branch `docs/domain-documentation-reconciliation`; `main` tidak diubah. Crosswalk bukan bukti bahwa konten sumber sudah dipindahkan ke dokumen induk. |
| Baseline `main` | SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; 120 Prisma models dan 37 migration directories. PR #137 sudah merged. |
| PR #137 | Sudah merged ke `main`. Runtime yang masuk melalui PR tersebut dinilai dari source `main`; merge tidak membuktikan staging atau production readiness. |
| Frontend dan production | Repository frontend terpisah telah diverifikasi; implementasinya masih scaffold/placeholder dan belum terintegrasi. Production deployment, provider aktif, monitoring, backup/restore, key recovery, dan operational drill belum terbukti lengkap. |

**Batas status:** root README ini hanya dashboard. Keputusan bisnis, kontrak API/schema/architecture, bukti implementasi, dan prosedur operasional tetap dimiliki dokumen canonical terkait. Angka atau hasil CI historis tidak membuktikan status commit/environment saat ini.

**Gate saat ini:** final Docs-First sign-off belum diberikan untuk hasil konsolidasi branch ini. Audit dan crosswalk sudah tersedia, tetapi seluruh isi parent/appendix masih harus diverifikasi dan dipindahkan sebelum sign-off. Ini terpisah dari implementation readiness dan production readiness.

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa dan framework: TypeScript, NestJS 12, dan ESM.
- Monorepo/workspace: Microsoft Rush 5.182.1 + PNPM 10.27.0. Instalasi dan task orchestration wajib melalui Rush.
- Database: PostgreSQL 18.7.
- ORM: Prisma ORM 7 dengan driver adapter PostgreSQL (`@prisma/adapter-pg`).
- Pengujian: Vitest dan integration test menggunakan PostgreSQL.

Rincian evaluasi, keputusan, dan referensi tersedia pada [dokumen pemilihan teknologi](./docs/architecture/technology-selection.md). PostgreSQL 18.7 menjadi baseline; penyedia deployment, object storage, queue, dan observability akan dipilih terpisah.

## Rencana rekayasa

Baseline schema `origin/main` dan batas PR #137 dirinci dalam dokumentasi schema. Keberadaan schema, test source, atau workflow CI tidak membuktikan seluruh alur runtime, populated production database, provider integration, backup/restore, atau deployment siap. Konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN; sistem tidak menambahkan attendance/check-in state.

## Local development

1. Install Node.js 26 dan Microsoft Rush 5.182.1; PNPM 10.27.0 dikelola oleh Rush.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies dari root: `rush install`.
5. Generate Prisma Client melalui project command database: `cd packages/database && rushx prisma:generate`.
6. Jalankan API melalui project command: `cd apps/api && rushx start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

Production deployment dan kesiapan restore belum dibuktikan dalam audit ini. Deployment memerlukan populated-database preflight, inventaris object provider bila relevan, konfigurasi dan penguasaan kunci, backup yang dapat diverifikasi, serta release plan yang disetujui.

Keputusan bisnis NUN yang sudah dikonfirmasi dicatat dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md).
