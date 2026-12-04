# Evaluasi dan Keputusan Teknologi

> Status: Evaluasi awal. Belum menjadi keputusan final sampai kebutuhan operasional dan deployment dikonfirmasi.
> Tanggal evaluasi: 4 Desember 2026.

## Tujuan

Menetapkan fondasi teknologi backend yang stabil, mudah dipelihara, aman, dapat diuji, dan sesuai dengan model Core ZiroCraft yang dipasang secara independen untuk setiap klien.

## Runtime JavaScript

### Kandidat

- Node.js 26 LTS
- Node.js 24 LTS

### Penilaian

Node.js 26 telah memasuki Active LTS pada Oktober 2026 dan memiliki jadwal dukungan hingga 2029. Node.js 24 berada pada Maintenance LTS dan memiliki jadwal akhir dukungan lebih awal. Node.js 27 masih berada pada jalur Alpha pada tanggal evaluasi sehingga tidak layak menjadi runtime produksi.

**Rekomendasi:** gunakan Node.js 26 LTS untuk proyek baru, selama seluruh framework, ORM, driver, dan alat build yang dipilih telah kompatibel. Versi runtime harus dipatok konsisten pada mesin pengembang, CI, dan image deployment.

## Bahasa dan framework backend

### Kandidat

- TypeScript
- NestJS
- Framework HTTP minimal seperti Fastify atau Hono

### Penilaian

Platform membutuhkan banyak domain dengan aturan bisnis, validasi, autentikasi, otorisasi, transaksi, integrasi, dan pengujian yang jelas. NestJS menyediakan pola module/provider untuk mengelompokkan kemampuan, serta ekosistem integrasi backend yang luas. Framework minimal memberi kontrol lebih besar tetapi mengharuskan lebih banyak keputusan dan infrastruktur dirakit sendiri.

**Rekomendasi:** TypeScript dengan NestJS sebagai kandidat utama. Gunakan arsitektur modular monolith; jangan memecah domain menjadi microservices hanya karena framework mendukungnya.

## Pengelola workspace dan monorepo

### Kandidat

| Kriteria | Rush dengan PNPM | PNPM Workspace |
|---|---|---|
| Pengelolaan banyak package | Sangat terstruktur | Terstruktur, lebih sederhana |
| Dependency graph | Dikelola eksplisit oleh Rush | Dikelola workspace dan tooling |
| Incremental build | Fitur bawaan Rush | Memerlukan orkestrasi tambahan bila dibutuhkan |
| Kebijakan repository | Konfigurasi Rush lebih ketat | Lebih fleksibel, perlu aturan tambahan |
| Kompleksitas awal | Lebih tinggi | Lebih rendah |
| Penggunaan package manager | Mengikuti workflow Rush | PNPM langsung |

Rush mendukung PNPM, dependency graph, build incremental, dan build cache. Namun, pada repository Rush, perintah instalasi dan pengelolaan dependency harus mengikuti workflow Rush. Untuk PNPM yang dikelola Rush, gunakan `rush-pnpm` alih-alih menjalankan PNPM secara langsung pada konteks yang tidak didukung.

PNPM Workspace sendiri sudah menyediakan mekanisme monorepo melalui `pnpm-workspace.yaml` dan workspace protocol.

### Rekomendasi awal

Pertahankan Rush sebagai kandidat serius karena Core direncanakan berkembang menjadi kumpulan package backend yang dipakai lintas domain. Namun, jangan mengadopsinya hanya demi terlihat ketat. Rush harus dibuktikan manfaatnya melalui struktur package, dependency graph, build, test, dan pengalaman pengembang.

Sebelum keputusan final, buat prototipe kecil yang membandingkan:
- Satu aplikasi API dan beberapa package internal.
- Instalasi bersih dan reproduksibilitas lockfile.
- Build dan test package berdasarkan dependency.
- Perubahan satu package dan dampaknya terhadap aplikasi.
- Pengalaman onboarding pada Windows dan Linux CI.
- Dokumentasi perintah yang harus dipatuhi pengembang.

Jika manfaat Rush tidak sebanding dengan overhead, pilih PNPM Workspace.

## ORM dan akses data

### Kandidat

Prisma ORM dan akses SQL terkelola melalui query builder atau driver langsung.

Prisma ORM 7 merupakan jalur stabil untuk kebutuhan MySQL/MariaDB pada tanggal evaluasi. Prisma ORM 8 masih Release Candidate; dokumentasi rilisnya menyatakan PostgreSQL Generally Available, sedangkan MySQL dan MariaDB masih Early Access. Karena itu, jangan mengadopsi Prisma ORM 8 untuk produksi MySQL sebelum status dukungannya matang dan seluruh kebutuhan proyek terverifikasi.

**Rekomendasi:** Prisma ORM 7 menjadi kandidat utama jika MySQL dipilih. Gunakan driver adapter sesuai database dan uji transaksi, locking, migrasi, indeks, serta query kritis. Jangan memilih versi mayor hanya karena lebih baru.

## Basis data relasional

<badge color="success">Diputuskan: PostgreSQL</badge>

PostgreSQL menjadi basis data relasional utama proyek. Keputusan ini berlaku untuk pengembangan lokal, CI, dan instalasi klien, kecuali ada keputusan arsitektur baru yang terdokumentasi.

Alasan pemilihan:
- Dapat dijalankan sebagai layanan lokal melalui Docker Compose sehingga pengembang tidak perlu memasang server database secara manual.
- Struktur database dan perubahan skema disimpan sebagai migration files di repository; database aktual tetap berjalan sebagai service/container atau layanan terkelola.
- Mendukung transaksi, constraint, indeks, JSONB, dan kebutuhan relasional untuk katalog, jadwal, kapasitas, booking, payment, operations, serta finance.
- Dapat dijalankan secara self-hosted atau menggunakan penyedia PostgreSQL terkelola.

MySQL juga dapat dijalankan melalui Docker Compose; jadi perbedaan kemudahan lokal bukan karena MySQL harus diekspor. PostgreSQL dipilih sebagai keputusan standar proyek, bukan karena ekspor database merupakan kebutuhan MySQL.

Untuk Prisma ORM 7, gunakan provider PostgreSQL dan driver adapter resmi `@prisma/adapter-pg` dengan driver `pg`. Prisma ORM 7 mewajibkan driver adapter untuk koneksi langsung. Versi Prisma dan adapter harus disejajarkan pada versi mayor yang sama.

Referensi konektor dan adapter PostgreSQL: https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql

## Pengelolaan database dalam repository

Repository menyimpan definisi dan cara menjalankan database, bukan salinan data database aktif:
- Docker Compose untuk service PostgreSQL lokal.
- File environment contoh tanpa secret.
- Prisma schema dan migration files sebagai sumber kebenaran struktur.
- Seed data development yang aman dan deterministik.
- Perintah terdokumentasi untuk start, migrate, seed, reset lokal, backup, dan restore.

Data aktual disimpan pada Docker volume atau layanan database, bukan di-commit ke Git. File dump hanya digunakan untuk backup, pemindahan data, atau pemulihan yang memang diperlukan.

## Kontrak API

**Rekomendasi:** REST API berversi dengan spesifikasi OpenAPI sebagai kontrak yang dapat dibaca mesin. Skema request/response, validasi, format error, autentikasi, otorisasi, paginasi, idempotensi, dan contoh integrasi harus menjadi bagian dari kontrak.

## Keputusan yang harus ditutup sebelum implementasi

- [ ] Runtime Node.js dan rentang versi yang didukung.
- [ ] NestJS atau framework alternatif.
- [ ] Rush atau PNPM Workspace.
- [ ] MySQL atau PostgreSQL.
- [ ] Prisma ORM dan versi mayor yang stabil untuk database terpilih.
- [ ] Strategi OpenAPI dan validasi kontrak.
- [ ] Strategi build, test, lint, dan dependency management.
- [ ] Target deployment dan batasan hosting.

## Referensi resmi

- Node.js release schedule: https://nodejs.org/en/about/previous-releases
- NestJS modules: https://docs.nestjs.com/modules
- NestJS workspace modes: https://docs.nestjs.com/v11/cli/monorepo
- Rush setup: https://rushjs.io/pages/maintainer/setup_new_repo/
- Rush package managers: https://rushjs.io/pages/maintainer/package_managers/
- Rush PNPM integration: https://rushjs.io/pages/commands/rush-pnpm/
- PNPM workspaces: https://pnpm.io/workspaces/
- Prisma ORM release and support status: https://www.prisma.io/docs/orm
- Prisma ORM 7 MySQL connector: https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/mysql
