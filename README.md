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
| Dokumentasi V1 | Inventaris 61 dokumen isi: 24 audit penuh, 37 cross-audit parsial, dan 0 belum diaudit penuh; rekonsiliasi lintas dokumen masih berlangsung, belum ada sign-off global. |
| Keputusan bisnis NUN V1 | Tidak ada keputusan bisnis terbuka yang saat ini memblokir desain sistem. Materi onboarding/legal dan konfigurasi deployment tetap ditangani terpisah. |
| Keputusan engineering | Gap schema, migration, API, integrasi, dan acceptance masih harus ditutup sesuai [Matriks Kesiapan](./docs/implementation/implementation-readiness-matrix.md). Data Traceability kini memetakan route/permission/error code lebih eksplisit; 776 referensi test pada 88 baris dan 673 explicit acceptance IDs telah direkonsiliasi untuk keberadaan ID. Rentang/grouped IDs dan kelengkapan semantik response, negative authorization, serta bukti eksekusi tetap perlu ditinjau; referensi bukan bukti test runtime. |
| Backend / frontend runtime | Fondasi backend M1, M2, dan M3A/M3B/M3E/M3F tersedia pada branch integrasi PR #128; runtime API yang tercakup sudah diregistrasikan. Ini belum berarti seluruh modul bisnis atau frontend selesai. |
| Onboarding / deployment | Pending sampai konfigurasi provider, storage, operasional, backup, dan release gates diselesaikan. |
| Implementation Master Checklist | Belum dibuat; dibuat satu kali setelah seluruh dokumen matang dan Docs-First disetujui. |

**Main baseline:** 100 Prisma models/tables, 876 scalar columns, delapan migrations; Main CI #2250 SUCCESS pada exact commit `10d92eec1d6a1637a4472699954ba8a3064ea97c`. **Implementation branch PR #112:** 99 Prisma models/tables, 852 scalar fields, 12 migrations; CI #2269 SUCCESS pada exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`.

**Gate saat ini:** Docs-First belum mendapat sign-off global, tetapi owner telah mengotorisasi perbaikan gap dan implementasi. PR #112 tetap Draft/Open/Unmerged; CI hijau hanya membuktikan clean migration/test path, bukan kesiapan populated production DB atau runtime. README ini hanya dashboard status; sumber aturan tetap dokumen spesifikasi dan register keputusan.

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa dan framework: TypeScript, NestJS 12, dan ESM.
- Monorepo/workspace: Microsoft Rush 5.182.1 + PNPM 10.27.0. Instalasi dan task orchestration wajib melalui Rush.
- Database: PostgreSQL 18.7.
- ORM: Prisma ORM 7 dengan driver adapter PostgreSQL (`@prisma/adapter-pg`).
- Pengujian: Vitest dan integration test menggunakan PostgreSQL.

Rincian evaluasi, keputusan, dan referensi tersedia pada [dokumen pemilihan teknologi](./docs/architecture/technology-selection.md). PostgreSQL 18.7 menjadi baseline; penyedia deployment, object storage, queue, dan observability akan dipilih terpisah.

## Rencana rekayasa

Baseline `main` tetap 100 Prisma models/tables dan delapan migration. Branch integrasi PR #128 memuat 110 Prisma models/tables dan 14 migration: M1A–M1D, M2G, M2A, M2D, M2E (roster + Crew Profile Admin), M3A, M3B + state guards, M3E, dan M3F. PR #128 exact head `c2cc1a0c978fcce5e17966440c5c099a9a43d465` lulus CI #48966882470; validasi mencakup Rush install, Prisma validate/generate, seluruh migrasi PostgreSQL, catalog/behavior checks, lint, build, typecheck, dan test. PR #128 masih Draft/Open/Unmerged; `main` belum berubah. Ini membuktikan clean migration/test path, bukan populated production DB, provider integration, atau kesiapan deployment. Core hanya memodelkan kebutuhan bisnis yang memerlukan dukungan sistem. Konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN; manifest dibaca dari Booking CONFIRMED dan CapacityAllocation. Keputusan bisnis yang belum final tetap berupa policy/configuration.

## Local development

1. Install Node.js 26 dan Microsoft Rush 5.182.1; PNPM 10.27.0 dikelola oleh Rush.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies dari root: `rush install`.
5. Generate Prisma Client melalui project command database: `cd packages/database && rushx prisma:generate`.
6. Jalankan API melalui project command: `cd apps/api && rushx start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

`main` masih berada pada baseline 100 model/876 scalar fields dan delapan migration. Branch PR #128 memiliki 110 model dan 14 migration; angka katalog branch mengikuti pemeriksaan CI #48966882470. Belum ada production deployment. Jangan deploy sebelum populated DB preflight, provider-side object inventory, seed, backup, dan release plan disetujui.



Keputusan bisnis NUN yang sudah dikonfirmasi dan yang masih menunggu NUN dipisahkan dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md). Dokumen tersebut adalah indeks keputusan klien canonical.


## Status implementasi branch integrasi

PR #128 menggabungkan fondasi M1/M2/M3 yang sudah dikerjakan dalam batch ini. M2E menyediakan CrewProfile Admin dan Departure Crew Roster; M3E menyediakan lifecycle Expense `RECORDED → VOIDED` dengan provenance serta AuditEvent atomik; M3F menyediakan FinanceAdjustment append-only dengan reversal penuh satu kali dan idempotency. Seluruhnya telah masuk `AppModule` dan diperiksa oleh CI Rush pada exact head PR #128. Dokumentasi domain dan readiness direkonsiliasi pada branch ini; PR tetap belum di-merge.
