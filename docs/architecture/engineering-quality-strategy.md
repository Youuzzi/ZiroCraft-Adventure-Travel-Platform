# Strategi Kualitas dan Rekayasa

> Status: Standar rekayasa aktif. Workflow GitHub Actions CI sudah tersedia pada `.github/workflows/ci.yml` dan berjalan pada Pull Request ke `main` serta push ke `main`. CI saat ini memvalidasi instalasi dependency, Prisma schema/client, migration PostgreSQL 18.7, katalog schema, lint, typecheck, test, dan build. Pemeriksaan keamanan tambahan, contract test, E2E, performance, serta deployment security scan masih merupakan gerbang lanjutan; jangan menyebutnya aktif sebelum workflow benar-benar tersedia.

## Prinsip

Kualitas tidak diukur dari jumlah alat yang dipasang. Setiap pemeriksaan harus memiliki tujuan, hasil yang dapat ditindaklanjuti, dan tempat dalam workflow lokal atau CI.

## Lapisan pengujian

| Lapisan | Fokus |
|---|---|
| Unit | Aturan domain, kalkulasi harga, transisi status, policy |
| Integration | Repository, database, transaksi, adapter, queue |
| Contract | Kesesuaian request/response dengan OpenAPI dan consumer |
| End-to-end | Alur kritis dari API hingga database dan integrasi terkontrol |
| Security | Dependency, secret, static analysis, konfigurasi, API security |
| Performance | Kapasitas, katalog, query, dan operasi konkurensi |

## Skenario yang wajib diuji

- Dua atau lebih request mencoba mengambil sisa kapasitas yang sama.
- Request booking diulang karena timeout atau retry.
- Webhook pembayaran diterima lebih dari satu kali.
- Callback provider atau hasil rekonsiliasi melaporkan dana untuk Booking yang sudah tidak valid; event tersebut harus masuk exception/reconciliation dan tidak mengaktifkan ulang Booking secara otomatis.
- Perubahan harga setelah booking dibuat tidak mengubah snapshot transaksi.
- Finance tidak dapat mengubah status domain Payment atau Booking tanpa alur resmi.
- User tanpa permission tidak dapat mengakses endpoint walaupun mengetahui URL.
- Konten draf tidak muncul pada API publik.
- Akun dan sesi dari satu instalasi tidak berlaku pada instalasi lain.
- Migrasi dan restore dapat dijalankan pada lingkungan bersih.

## Pemeriksaan otomatis

### Pemeriksaan yang sudah aktif di CI

Workflow `.github/workflows/ci.yml` menjalankan pemeriksaan berikut secara berurutan:

1. Instalasi dependency melalui `rush install` menggunakan lockfile Rush/PNPM yang dipin.
2. Validasi Prisma schema.
3. Generate Prisma Client.
4. Deploy seluruh migration ke PostgreSQL 18.7 kosong.
5. Assertion katalog PostgreSQL untuk jumlah tabel, relasi, index, CHECK, dan trigger.
6. Lint, typecheck, test, dan build.

Pemeriksaan yang bergantung pada langkah sebelumnya akan dilewati jika langkah tersebut gagal. Status setiap run harus dibaca dari commit dan workflow run yang tepat; hasil hijau pada commit lama tidak membuktikan commit terbaru.

### Pemeriksaan lanjutan yang direncanakan

Fondasi teknologi yang dipilih:
- Node.js 26 LTS, Microsoft Rush 5.182.1 sebagai orchestrator, dan PNPM 10.27.0 sebagai package manager.
- TypeScript dengan NestJS 12.
- Vitest untuk unit dan integration test awal.
- PostgreSQL sebagai database pengujian integrasi dan target deployment.
- Prisma ORM 7 sebagai ORM awal.

Pemeriksaan CI meliputi:
- Lint, type checking, test, build, serta schema/migration catalog assertion sudah ada di CI. Tidak ada step format terpisah pada workflow saat ini.
- Contract tests, E2E, performance tests, dependency vulnerability scanning, secret scanning, SAST, container/image scanning, DAST API, serta validasi workflow/action perlu ditambahkan sebagai workflow/job terukur sebelum dianggap aktif.

Pengujian integrasi wajib menggunakan PostgreSQL yang sama dengan database target, bukan menggantinya dengan SQLite. Versi database harus dipatok agar hasil lokal, CI, dan deployment konsisten.

## Kebijakan pull request

- Perubahan harus memiliki tujuan dan cakupan jelas.
- Perubahan domain memperbarui dokumentasi dan kontrak terkait.
- Pemeriksaan wajib harus lulus sebelum merge.
- Test yang dinonaktifkan harus memiliki alasan dan tindak lanjut.
- Dependency baru harus memiliki alasan dan lisensi yang dapat diterima.
- Secret dan data pelanggan tidak boleh masuk repository atau log.
- Perubahan database harus disertai migrasi dan pengujian upgrade.
- Perubahan endpoint harus mempertimbangkan kompatibilitas frontend.

## Observabilitas

- Log terstruktur dengan request/correlation ID.
- Metrik untuk error, latency, throughput, job, dan database.
- Audit bisnis terpisah dari log teknis.
- Rahasia, password, token, bukti pembayaran, dan data pribadi sensitif tidak boleh dicatat mentah.
- Alert harus mengarah ke tindakan operasional yang jelas.

## Kriteria siap implementasi

Fondasi repository baru boleh digunakan untuk implementasi domain setelah:
- Konfigurasi Node.js, Rush, PNPM, NestJS, TypeScript, dan Prisma tervalidasi.
- Struktur package dan batas modul disepakati.
- Strategi API dan kontrak ditentukan.
- Strategi deployment dan isolasi data dapat dijalankan.
- CI dasar berjalan pada commit yang sedang dinilai, termasuk seluruh pemeriksaan yang diwajibkan untuk perubahan tersebut.
- Konfigurasi keamanan dasar dan pengelolaan secret didefinisikan.
