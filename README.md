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
| Backend / frontend runtime | Backend M2E Crew Directory/Roster, M3E Expense Void, dan M3F Finance Adjustment sudah 100% selesai dalam scope backend modul dan merged melalui PR #129. Frontend/Admin UI dan modul Finance/Operations lain tetap terpisah. |
| Onboarding / deployment | Pending sampai konfigurasi provider, storage, operasional, backup, dan release gates diselesaikan. |
| Implementation Master Checklist | Belum dibuat; dibuat satu kali setelah seluruh dokumen matang dan Docs-First disetujui. |

**Baseline `main` setelah PR #129:** 110 Prisma models/tables dan 17 migrations pada merge commit `e5c54cb7d47b97282095d742d95d73d23635a704`; CI PR exact-head #48974477328 SUCCESS. M2E, M3E, dan M3F telah menyelesaikan seluruh acceptance criteria backend yang disepakati. Ini tidak berarti seluruh frontend/Finance/Operations runtime atau deployment selesai.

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

`main` setelah PR #128 memuat 110 Prisma models/tables dan 14 migrations. M1A–M1D, M2G, M2A, M2D, M2E, M3A, M3B, M3E, dan M3F sudah terintegrasi. CI pasca-merge #48969493535 SUCCESS pada merge commit `63139ce0a7529a1be945a15730ef9a77070b140b`. PR #129 berisi perbaikan hasil completion audit M2E/M3E/M3F. CI clean migration/catalog/behavior tidak membuktikan populated production DB, provider integration, atau kesiapan deployment. Core hanya memodelkan kebutuhan bisnis yang memerlukan dukungan sistem. Konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN; manifest dibaca dari Booking CONFIRMED dan CapacityAllocation. Keputusan bisnis yang belum final tetap berupa policy/configuration.

## Local development

1. Install Node.js 26 dan Microsoft Rush 5.182.1; PNPM 10.27.0 dikelola oleh Rush.
2. Salin `.env.example` menjadi `.env`, lalu ubah password lokal.
3. Jalankan PostgreSQL: `docker compose up -d postgres`.
4. Install dependencies dari root: `rush install`.
5. Generate Prisma Client melalui project command database: `cd packages/database && rushx prisma:generate`.
6. Jalankan API melalui project command: `cd apps/api && rushx start:dev`.

API liveness: `GET /api/v1/health/live`; database readiness: `GET /api/v1/health/ready`.

`main` berada pada baseline pasca-PR #128: 110 Prisma models dan 14 migrations. Belum ada production deployment. Jangan deploy sebelum populated DB preflight, provider-side object inventory, seed, backup, dan release plan disetujui.



Keputusan bisnis NUN yang sudah dikonfirmasi dan yang masih menunggu NUN dipisahkan dalam [Register Keputusan Bisnis NUN ADVENTURE V1](docs/business/client-decisions-and-open-items.md). Dokumen tersebut adalah indeks keputusan klien canonical.


## Status implementasi branch integrasi

PR #128 sudah merged ke `main`. M2E menyediakan CrewProfile Admin dan Departure Crew Roster; M3E menyediakan Expense `RECORDED → VOIDED`; M3F menyediakan FinanceAdjustment append-only dengan reversal penuh satu kali. PR #129 menambahkan private-contact access, privacy-safe Departure History roster snapshot, penguatan audit provenance, dan PostgreSQL multi-connection tests. M2E menggunakan installation-scoped permissions dan exact Departure/entry binding sesuai database terisolasi per client; M3F memakai allowlist source context yang diambil dari sumber operasional FIN-ADJUSTMENT-003 dan validasi source existence di service/DB; status 100% menunggu CI exact-head dan merge.
