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

## Status Docs-First

| Area | Status saat ini |
|---|---|
| Docs-First sign-off | **PASS WITH ACCEPTED GAPS** per 16 Desember 2026. Ini sign-off dokumentasi, bukan implementation readiness atau production readiness. Inventory historis 66 content documents dan status audit bertanggal tetap tercatat di [Register Audit](./docs/documentation-audit-register.md). |
| Keputusan bisnis NUN V1 | Keputusan final tercatat; DP tepat 50% atau FULL 100%, One Day Trip, refund/reschedule, H-3, privasi, dan batas operasi dipertahankan. Materi onboarding/legal dan konfigurasi deployment tetap gerbang tersendiri. |
| Konsolidasi dokumentasi | Mengikuti [Target Documentation Architecture](./docs/implementation/target-documentation-architecture.md); sumber dan snapshot historis dipertahankan selama migrasi serta penghapusan tertentu menunggu approval. |
| Baseline `origin/main` | SHA `0845c0eb2359f99bc289b1cbee798f85748bb57d`. Status implementasi tiap domain mengikuti bukti baseline tersebut; lihat readiness dan schema status, bukan daftar nama model saja. |
| PR #137 | `feat/sg008-media-runtime-rush-main` pada SHA `1e3beda2e99f022da22f2becea964529cd656029`; **belum dihitung sebagai bagian `origin/main`** dan integrasinya keputusan terpisah. |
| Working tree lokal | Memuat perubahan dokumentasi lokal yang belum di-commit. Perubahan tersebut bukan bukti bahwa perubahan sudah berada di `main`. |
| Frontend dan production | Frontend repository/implementasi tetap **NOT VERIFIED**. Production deployment, provider aktif, monitoring, backup/restore, key recovery, dan operational drill belum terbukti lengkap. |

**Batas status:** root README ini hanya dashboard. Keputusan bisnis, kontrak API/schema/architecture, bukti implementasi, dan prosedur operasional tetap dimiliki dokumen canonical terkait. Angka atau hasil CI historis tidak membuktikan status commit/environment saat ini.

**Gate saat ini:** Docs-First memperoleh sign-off **PASS WITH ACCEPTED GAPS** per 16 Desember 2026. Accepted gaps runtime, frontend, security/privacy, dan operational readiness tetap harus ditangani sesuai matriks kesiapan dan bukti tiap domain; sign-off dokumentasi ini tidak menyatakan implementation readiness atau production readiness. README ini hanya ringkasan; sumber keputusan adalah spesifikasi dan register keputusan bisnis.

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



Keputusan bisnis NUN yang sudah dikonfirmasi dan yang masih menunggu NUN dipisahkan dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md). Dokumen tersebut adalah indeks keputusan klien canonical.
