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
| Backend / frontend runtime | Modul bisnis belum tersedia sebagai runtime; pengembangan terkoordinasi dimulai setelah Docs-First sign-off. |
| Onboarding / deployment | Pending sampai konfigurasi provider, storage, operasional, backup, dan release gates diselesaikan. |
| Implementation Master Checklist | Belum dibuat; dibuat satu kali setelah seluruh dokumen matang dan Docs-First disetujui. |

**Baseline source:** 100 Prisma models/tables, 876 scalar columns, delapan migrations; Main CI #2242 SUCCESS pada exact commit `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`. Sembilan commit setelah baseline PR #98 hanya mengubah dokumentasi (diff source), tanpa perubahan Prisma/schema/migration/runtime.

**Gate saat ini:** Docs-First belum ditutup. README ini hanya dashboard status; sumber aturan tetap dokumen spesifikasi dan register keputusan. Perubahan dokumentasi atau CI hijau tidak dengan sendirinya menjadi bukti implementasi/runtime siap.

## Fondasi teknologi

- Runtime: Node.js 26 LTS.
- Bahasa dan framework: TypeScript, NestJS 12, dan ESM.
- Monorepo/workspace: Microsoft Rush 5.182.1 + PNPM 10.27.0. Rush mengelola project graph, instalasi terisolasi, dependency ordering, dan task execution.
- Database: PostgreSQL 18.7.
- ORM: Prisma ORM 7 dengan driver adapter PostgreSQL (`@prisma/adapter-pg`).
- Pengujian: Vitest dan integration test menggunakan PostgreSQL.

Rincian evaluasi, keputusan, dan referensi tersedia pada [dokumen pemilihan teknologi](./docs/architecture/technology-selection.md). PostgreSQL 18.7 menjadi baseline; penyedia deployment, object storage, queue, dan observability akan dipilih terpisah.

## Rencana rekayasa

Prisma Schema `main` memuat 100 model/tabel dan 876 kolom skalar dengan delapan migration, termasuk SG-001 checkout persistence (PR #40), SG-008 media-purpose isolation (PR #46), dan SG-003 checklist-scope constraint (PR #61). PostgreSQL 18.7 clean migration/catalog assertions, Prisma validation/generation, lint, typecheck, tests, dan build lulus pada Main CI #2240 pada exact commit `78094254c96bc9a40593b22b7cb99e6c3c773d22`. PR #98, #100–#105, #107, dan #108 merupakan perubahan dokumentasi-only dan tidak mengubah Prisma/schema/migration/runtime. SG-001/SG-008 persistence serta SG-003 scope constraint telah digabung ke `main`; itu bukan klaim production database telah dimigrasikan. Runtime workflow bisnis, provider/storage/scanner adapters, integrasi, seed strategy, dan production rollout tetap pekerjaan terpisah. Core hanya memodelkan kebutuhan bisnis yang benar-benar memerlukan dukungan sistem. Konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN; manifest peserta dibaca dari Booking CONFIRMED dan CapacityAllocation. Pilihan Meeting Point tersedia pada alur Booking berdasarkan opsi yang dikonfigurasi NUN. Keputusan bisnis yang belum final tetap berupa policy/configuration dan tidak dipaksakan menjadi default schema.

## Local development

Rush commands dijalankan dari root repository (`rush build`, `rush lint`, `rush typecheck`, `rush test`). Perintah package-specific dijalankan dari folder project dengan `rushx`.

1. Install Node.js 26 dan Microsoft Rush 5.182.1 (`npm install --global @microsoft/rush@5.182.1`). PNPM 10.27.0 dikelola dan dipin oleh Rush; jangan menjalankan `pnpm install` langsung.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies: `rush install`.
5. Generate Prisma Client: `cd packages/database && rushx prisma:generate`.
6. Jalankan API: `cd apps/api && rushx start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

Prisma Schema saat ini memuat 100 model dan 876 kolom skalar. PostgreSQL catalog setelah delapan migration memuat 187 foreign keys (33 composite FKs), 122 non-primary unique indexes (25 partial/expression unique indexes), 48 operational indexes, 198 CHECK constraints, dan 53 triggers. Clean migration/catalog validation, SG-008/SG-003 preflight/behavior, Prisma validation/generation, lint, typecheck, tests, dan build lulus pada Main CI #2242 pada exact commit `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`. Tidak ada production deployment. Jangan deploy ke production sebelum target DB/storage preflight, seed, backup, dan release plan disetujui.



Keputusan bisnis NUN yang sudah dikonfirmasi dan yang masih menunggu NUN dipisahkan dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md). Dokumen tersebut adalah indeks keputusan klien canonical.
