# ZiroCraft Adventure Travel Platform

Platform backend reusable untuk operator wisata petualangan, dibangun sebagai Core netral merek oleh ZiroCraft.

## Prinsip proyek

- **Modular monolith** dengan batas modul dan domain ownership yang eksplisit.
- Setiap klien memiliki deployment backend dan database terisolasi; proyek ini bukan multi-tenant SaaS/control plane.
- NUN ADVENTURE merupakan implementasi klien pertama dan referensi penerapan Core.
- Website publik dan Admin Dashboard berada di workspace monorepo ini pada `apps/frontend`; API berada pada `apps/backend`.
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

## Struktur repository

Backend dan frontend berada dalam satu monorepo di bawah `apps/`, dengan package bersama dan tooling workspace di root. Struktur target, aturan penamaan, batas source, dan lokasi testing dijelaskan pada [Arsitektur Sistem §8 — Struktur repository dan kode](./docs/architecture/SystemArchitecture.md#8-struktur-repository-dan-kode-target).

```text
docs/
apps/
  backend/
  frontend/
packages/
  database/
  shared/       # hanya bila diperlukan
common/         # tooling/config Rush
scripts/        # otomasi proyek
.github/
```

Struktur aplikasi saat ini telah menggunakan `apps/backend` dan `apps/frontend`, dengan package bersama di `packages/`, konfigurasi workspace di `common/`, serta otomasi di `scripts/`. Pemindahan struktur dan relokasi test ke folder `testing/` sudah diterapkan pada branch remediasi; status lint, typecheck, build, test, dan CI tetap mengikuti bukti exact-head yang dicatat pada tracker.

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
4. Jalankan PostgreSQL: `docker compose up -d postgres`. Compose override lokal memetakan host port `5433` ke container port `5432`; `DATABASE_URL` lokal harus memakai host port `5433`.
5. Install dependencies dari root: `rush install`.
6. Generate Prisma Client dan terapkan migration:
   - `cd packages/database`
   - `rushx prisma:generate`
   - `rushx prisma:migrate:deploy`
7. Jalankan API:
   - `cd apps/backend`
   - `rushx start:dev`

API dan Prisma config memuat `.env` dari root repository, jadi tidak perlu menyalin file rahasia ke folder aplikasi atau package.

- API liveness: `GET /api/v1/health/live`
- Database readiness: `GET /api/v1/health/ready`

### PostgreSQL integration tests

Jangan gunakan database development berisi data kerja untuk integration test. Buat `.env.test` dari `.env.test.example`, lalu isi `DATABASE_URL` untuk database lokal terpisah dengan nama yang berakhiran `_test` dan host port `5433`. File `.env.test` diabaikan Git. Perintah `rushx test:postgres` memuat file itu secara eksplisit dan menolak URL yang tidak menunjuk database `_test`; suite juga gagal jika PostgreSQL tidak dapat dihubungi, alih-alih menganggap test yang dilewati sebagai bukti lulus.

Database test perlu menerima migration sebelum suite dijalankan. Dari PowerShell di root repository, URL dapat diberikan ke proses Prisma tanpa mencetak nilainya:

```powershell
$databaseUser = 'zirocraft' # Sesuaikan dengan POSTGRES_USER pada .env jika berbeda.
docker compose exec -T postgres createdb -U $databaseUser zirocraft_travel_test

$databaseLine = Get-Content .env.test | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
if (-not $databaseLine) { throw 'DATABASE_URL tidak ada di .env.test' }
$env:DATABASE_URL = $databaseLine.Substring('DATABASE_URL='.Length)
$testDatabaseUrl = [Uri]$env:DATABASE_URL
if ($testDatabaseUrl.Scheme -notin @('postgres', 'postgresql') -or -not $testDatabaseUrl.AbsolutePath.TrimStart('/').EndsWith('_test', [StringComparison]::OrdinalIgnoreCase)) { throw 'DATABASE_URL wajib menunjuk database PostgreSQL dengan nama berakhiran _test' }
Push-Location packages/database
try { rushx prisma:migrate:deploy } finally { Pop-Location; Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue }
```

Sesudah migration, jalankan juga permission assertion Permit pada database test yang sama. Assertion ini membaca katalog permission/role dan tidak menghapus data:

```powershell
Get-Content -Raw packages/database/prisma/tests/participant_permit_permission_behavior.sql |
  docker compose exec -T postgres psql -U $databaseUser -d zirocraft_travel_test -v ON_ERROR_STOP=1
```

Lalu jalankan seluruh API suite dengan PostgreSQL wajib:

```powershell
Push-Location apps/backend
try { rushx test:postgres } finally { Pop-Location }
```

Untuk workflow peserta yang menulis nomor secara terenkripsi, provision `PARTICIPANT_PII_ENCRYPTION_KEY_V1` dan `WHATSAPP_RECIPIENT_LOOKUP_HMAC_KEY` secara terpisah sebagai Base64 dari masing-masing 32 byte acak. Keduanya bukan key yang sama: yang pertama dipakai service enkripsi PII, yang kedua dipakai HMAC lookup WhatsApp. Simpan hanya di `.env` lokal yang diabaikan Git atau secret store; jangan menaruh nilai di command history, log, frontend, atau laporan. Script setup lokal tidak membuat dua key ini. Jangan mengaktifkan key baru pada database berisi ciphertext lama tanpa prosedur rotasi/backfill yang disetujui.

### Media runtime lokal

Media runtime sengaja **paused secara default** agar API dan database dapat dijalankan tanpa mengaktifkan worker yang belum diprovisikan. Jangan mengubah adapter ke `local` hanya untuk membuat API boot.

Untuk mengaktifkan alur media lokal, siapkan terlebih dahulu persistent storage di luar repository, HTTPS public base URL, ClamAV daemon, serta dedicated database identities untuk scanner, variant, cleanup, delivery, dan public-read sesuai [Operasional Runtime](./docs/runtime/RuntimeOperations.md). Jangan memakai `DATABASE_URL` aplikasi sebagai pengganti role least-privilege pada environment selain development lokal yang terisolasi.

Konfigurasi lengkap, backup/recovery, deployment, dan go-live procedure berada pada [Operasional Runtime](./docs/runtime/RuntimeOperations.md).

## Batas kesiapan produk

CI yang lulus membuktikan pemeriksaan source dan test yang dijalankan workflow, bukan kesiapan seluruh alur produk. Catalog/Pricing, Departure, Booking/checkout, Midtrans, Private Trip, CMS Admin UI, dan Admin workflows tetap mengikuti status serta blocker pada [Progress Implementasi](./docs/implementation/ImplementationProgress.md). Jangan menganggap halaman frontend atau data demo sebagai workflow operasional.
