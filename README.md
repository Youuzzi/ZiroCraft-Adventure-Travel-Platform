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
| Backend / frontend runtime | Modul bisnis belum tersedia sebagai runtime. Fondasi schema M1A–M1D (PR #112), AuditEvent provenance M2G (PR #113), dan public access grants M2A (PR #114) sudah lolos exact-head CI. M2D participant lifecycle schema/constraints PR #115 and M2E Departure crew roster schema PR #116 have passed exact-head CI. M3A participant allocation/refund-source schema PR #117 has passed exact-head CI; allocation/refund runtime remains pending. Public Booking/Request controllers dan runtime business flows masih dikerjakan berdasarkan dependency graph tanpa menunggu sign-off Docs-First global. |
| Onboarding / deployment | Pending sampai konfigurasi provider, storage, operasional, backup, dan release gates diselesaikan. |
| Implementation Master Checklist | Belum dibuat; dibuat satu kali setelah seluruh dokumen matang dan Docs-First disetujui. |

**Main baseline:** 100 Prisma models/tables, 876 scalar columns, delapan migrations; Main CI #2250 SUCCESS pada exact commit `10d92eec1d6a1637a4472699954ba8a3064ea97c`. **Implementation branches:** PR #112 M1A–M1D = 99 models/852 fields/12 migrations (CI #2269); PR #113 adds M2G; stacked PR #114 adds M2A = 101 models/870 fields/14 migrations (CI #2282 SUCCESS exact head `0c54a603fb9c1f6af8d599483311900942474508`).

**Gate saat ini:** Docs-First belum mendapat sign-off global, tetapi owner telah mengotorisasi perbaikan gap dan implementasi. PR #112 tetap Draft/Open/Unmerged; CI hijau hanya membuktikan clean migration/test path, bukan kesiapan populated production DB atau runtime. README ini hanya dashboard status; sumber aturan tetap dokumen spesifikasi dan register keputusan.

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa dan framework: TypeScript, NestJS 12, dan ESM.
- Workspace: PNPM Workspace.
- Database: PostgreSQL 18.7.
- ORM: Prisma ORM 7 dengan driver adapter PostgreSQL (`@prisma/adapter-pg`).
- Pengujian: Vitest dan integration test menggunakan PostgreSQL.

Rincian evaluasi, keputusan, dan referensi tersedia pada [dokumen pemilihan teknologi](./docs/architecture/technology-selection.md). PostgreSQL 18.7 menjadi baseline; penyedia deployment, object storage, queue, dan observability akan dipilih terpisah.

## Rencana rekayasa

Prisma Schema `main` masih menjadi baseline 100 model/tabel dan 876 kolom skalar dengan delapan migration, termasuk SG-001 checkout persistence, SG-008 media-purpose isolation, dan SG-003 checklist-scope constraint. PR #112 mengimplementasikan empat migration berikutnya (M1A KTP cleanup, M1B exact 50% DP + Booker name, M1C CapacityAllocation history, M1D single successful RefundPayout) dan menghasilkan target branch 99 model/tabel, 852 scalar fields, serta 12 migration. PostgreSQL 18.7 clean migration/catalog assertions, M1/SG-008 probes, Prisma validation/generation, lint, typecheck, tests, dan build lulus pada CI #2269 exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`. PR #112 belum merged; main baseline belum berubah. SG-001/SG-008 persistence serta SG-003 scope constraint telah digabung ke `main`; itu bukan klaim production database telah dimigrasikan. Runtime workflow bisnis, provider/storage/scanner adapters, integrasi, seed strategy, dan production rollout tetap pekerjaan terpisah. Core hanya memodelkan kebutuhan bisnis yang benar-benar memerlukan dukungan sistem. Konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN; manifest peserta dibaca dari Booking CONFIRMED dan CapacityAllocation. Pilihan Meeting Point tersedia pada alur Booking berdasarkan opsi yang dikonfigurasi NUN. Keputusan bisnis yang belum final tetap berupa policy/configuration dan tidak dipaksakan menjadi default schema.

## Local development

1. Install Node.js 26 dan aktifkan Corepack/PNPM sesuai `packageManager`.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies: `pnpm install`.
5. Generate Prisma Client: `pnpm --filter @zirocraft/database prisma:generate`.
6. Jalankan API: `pnpm --filter @zirocraft/travel-api start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

Main baseline tetap 100 model/876 scalar fields dengan catalog 187 FK (33 composite), 122 non-primary unique indexes (25 partial/expression), 48 operational indexes, 198 CHECK, dan 53 triggers. Target stacked PR #114 setelah M1A–M1D + M2G + M2A adalah 101 model/870 scalar fields dengan 185 FK (31 composite), 121 non-primary unique indexes (23 partial/expression), 50 operational indexes, 195 CHECK, dan 54 triggers. Tidak ada production deployment. Jangan deploy sebelum populated DB preflight, provider-side object inventory, seed, backup, dan release plan disetujui.



Keputusan bisnis NUN yang sudah dikonfirmasi dan yang masih menunggu NUN dipisahkan dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md). Dokumen tersebut adalah indeks keputusan klien canonical.
