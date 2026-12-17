# Evaluasi dan Keputusan Teknologi

> Status baseline: fondasi teknologi berikut digunakan pada `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` per 18 Desember 2026. Rush configuration/CI diperkenalkan melalui PR #120; CI #2383 pada exact head `4c242472ab9398a5a5e0e4fa38e51c46c9337a3a` adalah bukti historis saat integrasi tooling, bukan bukti CI pada baseline terkini. Keputusan Rush 5.182.1 + PNPM 10.27.0 menggantikan rekomendasi PNPM Workspace tanpa Rush pada evaluasi awal.

## Tujuan

Menetapkan fondasi teknologi backend yang stabil, mudah dipelihara, aman, dapat diuji, dan sesuai dengan model Core ZiroCraft yang dipasang secara independen untuk setiap klien.

## Runtime JavaScript

### Kandidat

- Node.js 26 LTS
- Node.js 24 LTS

### Penilaian

Pada tanggal evaluasi, Node.js 26 berada pada status Active LTS dengan jadwal akhir dukungan April 2029. Node.js 24 telah memasuki Maintenance LTS dengan jadwal akhir dukungan April 2028. Node.js 27 masih berada pada jalur Alpha sehingga tidak digunakan untuk produksi.

Node.js 26 memberikan masa dukungan aktif yang lebih panjang. NestJS 12 CLI mendukung Node.js 26, dan Prisma ORM 7 menyatakan dukungan serta pengujian terhadap rilis Node.js yang berada pada status Active LTS maupun Maintenance LTS.

**Keputusan:** gunakan Node.js 26 LTS. Patok versi major dan versi package manager pada konfigurasi repository, mesin pengembang, CI, dan image deployment. Versi patch dapat diperbarui secara terkontrol setelah pemeriksaan kompatibilitas.

## Bahasa dan framework backend

### Kandidat

- TypeScript
- NestJS
- Framework HTTP minimal seperti Fastify atau Hono

### Penilaian

Platform membutuhkan banyak domain dengan aturan bisnis, validasi, autentikasi, otorisasi, transaksi, integrasi, dan pengujian yang jelas. NestJS menyediakan pola module/provider untuk mengelompokkan kemampuan, dependency injection, integrasi testing, dan struktur aplikasi yang konsisten. Framework minimal memberi kontrol lebih besar tetapi mengharuskan lebih banyak keputusan dan infrastruktur dirakit sendiri.

NestJS 12 telah dirilis pada Agustus 2026. Paket inti NestJS 12 menggunakan ESM. CLI dan generator NestJS 12 memerlukan Node.js yang lebih baru daripada batas minimum untuk menjalankan aplikasi; Node.js 26 memenuhi persyaratan tersebut. Untuk proyek ESM baru, dokumentasi NestJS menggunakan Vitest sebagai default testing stack.

**Keputusan:** gunakan TypeScript dengan NestJS 12. Gunakan modular monolith; jangan memecah domain menjadi microservices hanya karena framework mendukungnya. Gunakan ESM untuk aplikasi baru dan Vitest sebagai runner pengujian awal. Seluruh paket NestJS harus menggunakan major version yang selaras.

## Pengelola workspace dan monorepo

### Kandidat

| Kriteria | Rush dengan PNPM | PNPM Workspace |
|---|---|---|
| Pengelolaan banyak package | Sangat terstruktur | Terstruktur dan lebih sederhana |
| Dependency graph | Dikelola dan digunakan Rush | Selektor dependensi tersedia melalui filter |
| Build incremental | Fitur bawaan Rush | Perlu orkestrasi tambahan jika dibutuhkan |
| Kebijakan repository | Konfigurasi dan kebijakan lebih ketat | Ditetapkan melalui konfigurasi dan CI |
| Kompleksitas awal | Lebih tinggi | Lebih rendah |
| Alur package manager | Mengikuti perintah Rush | PNPM langsung |

Rush memberikan pengelolaan project graph, build incremental, build cache, kebijakan versi dependency, serta workflow repository yang lebih opinionated. Ketika PNPM digunakan bersama Rush, instalasi dan pengelolaan dependency harus mengikuti konteks Rush; gunakan `rush-pnpm` untuk perintah PNPM yang didukung.

PNPM Workspace menyediakan workspace monorepo melalui `pnpm-workspace.yaml`, workspace protocol, serta filter untuk menjalankan perintah pada package tertentu dan dependensinya. Kebutuhan saat ini adalah satu aplikasi backend dengan sejumlah package internal yang jumlah dan batasnya akan tumbuh berdasarkan kebutuhan nyata.

### Penilaian untuk repository ini

Evaluasi awal 4 Desember 2026 memilih PNPM Workspace karena repository masih memiliki satu aplikasi API dan satu package database. Setelah Docs-First dan pemetaan dependency selesai, pengguna mengonfirmasi bahwa repository akan menggunakan Rush agar project graph, dependency policy, task execution, dan build ordering dikelola secara eksplisit sejak fase implementasi.

**Keputusan terkini (12 Desember 2026):** gunakan Microsoft Rush 5.182.1 bersama PNPM 10.27.0. Rush menjadi orchestrator tunggal untuk install, project graph, lint, typecheck, test, formatting, dan build. PNPM tetap menjadi package manager; Rush mem-pin dan mengelola instalasinya. Aktifkan PNPM workspaces melalui `common/config/rush/pnpm-config.json` (`useWorkspaces: true`), simpan lockfile di `common/config/rush/pnpm-lock.yaml`, dan gunakan `rush install`, `rush build`, serta custom bulk commands. Untuk command package-specific gunakan `rushx` dari folder project; untuk operasi PNPM yang memang diperlukan gunakan `rush-pnpm`, bukan `pnpm` langsung. Node.js dibatasi `>=26.0.0 <27.0.0`. PR #120 telah menjadi fondasi tooling `main`; clean install, Rush project graph, lint, typecheck, test, build, serta PostgreSQL migration/catalog telah dibuktikan oleh CI #2383 pada exact head tersebut.

## ORM dan akses data

### Kandidat

- Prisma ORM 7
- Prisma ORM 8
- Akses SQL melalui driver atau query builder

### Penilaian

Prisma ORM 7 merupakan rilis stabil dan masih mendapat dukungan. Prisma ORM 7 mendukung PostgreSQL serta menggunakan driver adapter untuk koneksi langsung melalui driver seperti `pg` dan `@prisma/adapter-pg`. Prisma ORM 7 mengharuskan konfigurasi datasource URL melalui file konfigurasi Prisma dan output generator client yang ditentukan. Repository ini menggunakan `packages/database/prisma7.config.ts` dan script package secara eksplisit menunjuk file tersebut.

Pada tanggal evaluasi, Prisma ORM 8 masih berstatus Release Candidate. Dokumentasi Prisma menyatakan API release candidate dapat berubah dan kompatibilitas antar-release candidate tidak dijamin. Karena platform ini memerlukan fondasi produksi yang dapat direproduksi, release candidate tidak dipilih untuk implementasi awal.

**Keputusan:** gunakan Prisma ORM 7 versi stabil dengan PostgreSQL, `pg`, dan `@prisma/adapter-pg`. Selaraskan versi mayor package Prisma. Sebelum implementasi domain, buktikan pada CI bahwa generate, migrate, seed, transaksi, query PostgreSQL, dan pengujian integrasi berjalan dengan Node.js 26 serta konfigurasi ESM yang dipilih.

Prisma tidak boleh menjadi alasan untuk mengabaikan kemampuan SQL PostgreSQL. Query khusus dapat menggunakan SQL terparameterisasi jika dibutuhkan, terutama untuk locking, alokasi kapasitas, pelaporan, dan operasi yang harus atomik. Semua query khusus wajib diuji dan tetap berada di dalam batas kepemilikan modul.

## Basis data relasional

<badge color="success">Diputuskan: PostgreSQL</badge>

PostgreSQL menjadi basis data relasional utama proyek. Keputusan ini berlaku untuk pengembangan lokal, CI, dan instalasi klien, kecuali ada keputusan arsitektur baru yang terdokumentasi.

Alasan pemilihan:
- Dapat dijalankan sebagai layanan lokal melalui Docker Compose sehingga pengembang tidak perlu memasang server database secara manual.
- Struktur database dan perubahan skema disimpan sebagai migration files di repository; database aktual tetap berjalan sebagai service/container atau layanan terkelola.
- Mendukung transaksi, constraint, indeks, JSONB, dan kebutuhan relasional untuk katalog, jadwal, kapasitas, booking, payment, operations, serta finance.
- Dapat dijalankan secara self-hosted atau menggunakan penyedia PostgreSQL terkelola.

MySQL juga dapat dijalankan melalui Docker Compose; jadi perbedaan kemudahan lokal bukan karena MySQL harus diekspor. PostgreSQL dipilih sebagai keputusan standar proyek, bukan karena ekspor database merupakan kebutuhan MySQL.

Untuk Prisma ORM 7, gunakan provider PostgreSQL dan driver adapter `@prisma/adapter-pg` dengan driver `pg`. Prisma ORM 7 mewajibkan driver adapter untuk koneksi langsung. Versi Prisma dan adapter harus disejajarkan pada versi mayor yang sama.

### Versi PostgreSQL target

**Baseline V1: PostgreSQL 18, mulai dari patch 18.7.** PostgreSQL 19.0 dirilis pada 19 November 2026 dan dukungannya dijadwalkan sampai 19 November 2031; PostgreSQL 18.7 dirilis pada 12 November 2026 dan dukungan major 18 berakhir 14 November 2030. Walaupun PostgreSQL 19 sudah didukung, versi tersebut masih sangat baru. Karena V1 belum memiliki migration produksi, PostgreSQL 18.7 dipilih sebagai baseline konservatif. Jangan menggunakan PostgreSQL 19 hanya karena merupakan versi terbaru; evaluasi major upgrade setelah CI, Prisma adapter, backup/restore, migration, dan provider hosting terbukti kompatibel.

Semua lingkungan harus menggunakan major 18. Patch minor boleh dinaikkan secara terkontrol setelah regression test; jangan memakai tag `latest` untuk database. CI dan development harus menguji image PostgreSQL 18.7 atau patch 18 terbaru yang secara eksplisit disetujui.

Sumber resmi: [kebijakan versi PostgreSQL](https://www.postgresql.org/support/versioning/), [rilis PostgreSQL 19.0](https://www.postgresql.org/docs/release/19.0/), dan [rilis PostgreSQL 18.7](https://www.postgresql.org/docs/18/release-18-7.html).

## Pengelolaan database dalam repository

Repository menyimpan definisi dan cara menjalankan database, bukan salinan data database aktif:
- Docker Compose untuk service PostgreSQL lokal.
- File environment contoh tanpa secret.
- Prisma schema dan migration files sebagai sumber kebenaran struktur.
- Seed data development yang aman dan deterministik.
- Perintah terdokumentasi untuk start, migrate, seed, reset lokal, backup, dan restore.

Data aktual disimpan pada Docker volume atau layanan database, bukan di-commit ke Git. File dump hanya digunakan untuk backup, pemindahan data, atau pemulihan yang memang diperlukan.

## Kontrak API

**Keputusan:** gunakan REST API berversi dengan spesifikasi OpenAPI sebagai kontrak yang dapat dibaca mesin. Skema request/response, validasi, format error, autentikasi, otorisasi, paginasi, idempotensi, dan contoh integrasi harus menjadi bagian dari kontrak.

Kontrak API harus dapat digunakan oleh repository frontend yang terpisah tanpa bergantung pada implementasi internal backend. Perubahan kontrak harus ditinjau dan diuji untuk mencegah perubahan yang merusak integrasi.

## Strategi build, kualitas, dan pengujian

- PNPM 10.27.0 menjadi package manager tunggal, dikelola oleh Rush 5.182.1; versi Rush, PNPM, dan Node.js dipin dalam konfigurasi repository.
- Rush menjadi satu-satunya orchestrator untuk install, dependency graph, lint, typecheck, test, format, dan build. Gunakan `rushx` untuk script package-specific dan `rush-pnpm` untuk operasi PNPM yang didukung.
- Gunakan Vitest untuk unit test dan integration test awal.
- Integration test menggunakan PostgreSQL sungguhan dengan versi yang sama seperti target deployment, bukan SQLite sebagai pengganti.
- Gunakan Prettier dan sediakan `format:check` untuk pemeriksaan lokal. Workflow CI saat ini belum memiliki step format terpisah; CI aktif menjalankan lint, typecheck, unit/integration test yang tersedia, migration/catalog assertion, dan build. Jika format check diputuskan sebagai required CI gate, tambahkan step eksplisit dan verifikasi pada exact head sebelum menyebutnya aktif.
- Build cache remote tetap nonaktif sampai kebutuhan, provider, dan kredensialnya disetujui; Rush build graph/incremental execution dapat digunakan tanpa mengaktifkan cache remote.
- Versi Node.js, PNPM, NestJS, Prisma, adapter, dan toolchain harus dipatok dan diperbarui secara terkontrol.

## Status keputusan infrastruktur

- [x] PostgreSQL major 18 untuk development, CI, dan deployment; patch 18.7 adalah baseline CI yang dipin dan patch dapat dinaikkan terkontrol.
- [x] Media Runtime V1 menggunakan persistent local filesystem privat, ClamAV lokal, safe variants, dan PostgreSQL-guarded public delivery; tidak menggunakan public bucket atau CDN eksternal. Pilihan managed/object storage provider hanya diperlukan bila ada keputusan pindah dari baseline lokal.
- [x] Pekerjaan asinkron V1 menggunakan transactional PostgreSQL Outbox dan worker in-process per instalasi; external queue/scheduler bukan prasyarat dan tidak boleh ditambahkan tanpa kebutuhan terukur.
- [ ] Penyedia hosting/container runtime dan model managed/self-hosted database untuk production.
- [ ] Provider observability, log/metrics/tracing/alerting, dan incident ownership.
- [ ] Backup off-site, key custody, RPO/RTO, retensi backup, serta restore drill per instalasi klien.
- [ ] Otomasi provisioning deployment per klien setelah provider dan prosedur operasional dipilih.

## Referensi resmi

- Node.js release schedule: https://nodejs.org/en/about/previous-releases
- NestJS version compatibility: https://docs.nestjs.com/faq/versions
- NestJS 12 migration guide: https://docs.nestjs.com/migration-guide
- NestJS modules: https://docs.nestjs.com/modules
- Rush incremental builds: https://rushjs.io/pages/advanced/incremental_builds/
- Rush package managers: https://rushjs.io/pages/maintainer/package_managers/
- Rush PNPM integration: https://rushjs.io/pages/commands/rush-pnpm/
- PNPM workspaces: https://pnpm.io/workspaces/
- PNPM filtering: https://pnpm.io/filtering
- Prisma ORM release status: https://www.prisma.io/docs/orm/release-status
- Prisma ORM 7 system requirements: https://www.prisma.io/docs/orm/v7/reference/system-requirements
- Prisma ORM 7 PostgreSQL connector: https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql
