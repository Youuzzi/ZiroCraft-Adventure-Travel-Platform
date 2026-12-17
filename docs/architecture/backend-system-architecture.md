# Arsitektur Sistem Backend

> Dokumen induk arsitektur backend ZiroCraft V1. Dokumen ini menetapkan bentuk sistem, batas modul, arah dependency, pola implementasi, teknologi utama, dan batas application surface. Detail aggregate/state dimiliki D3; physical schema D4; route/DTO D5; security policy D8; runtime/deployment D9; acceptance/release evidence D10.

## 1. Gaya arsitektur dan model deployment

Gunakan **modular monolith** sebagai bentuk awal: satu aplikasi backend per instalasi klien, satu database PostgreSQL terisolasi per instalasi, dengan domain modules yang memiliki ownership, application interface, dependency rules, dan persistence boundary yang eksplisit.

- Setiap klien memiliki backend, database, secrets, provider credentials, media namespace, dan backup/recovery domain sendiri.
- Core tidak menggunakan shared-database multi-tenant partitioning atau SaaS control plane. Tabel tidak membutuhkan `tenant_id` untuk isolasi antarinstalasi.
- Website publik dan Admin Dashboard dapat menjadi frontend terpisah yang menggunakan API instalasi yang sama dengan kontrak akses berbeda.
- Finance merupakan modul domain di dalam satu Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1.
- Microservices bukan target awal. Pemisahan proses/service hanya dipertimbangkan bila ada kebutuhan nyata pada skala, isolasi operasional, karakteristik beban, atau kepemilikan tim yang tidak dapat ditangani modular monolith.
- Domain klien, origin, konfigurasi merchant, dan identitas instalasi adalah konfigurasi deployment; jangan hardcode merek NUN ADVENTURE ke Core.


### 1.1 Installation boundary dan workload deployment

- Worker in-process V1 memakai principal internal stabil per instalasi dari trusted bootstrap dan capability/action allowlist per handler; tidak memakai Admin session atau identitas dari caller-supplied header. Internal queue/outbox payload bukan bukti autentikasi. Principal/credential terpisah per service, audience-bound, rotatable, dan revocable baru diwajibkan bila worker benar-benar dipisah ke proses/service deployment independen. Database grants dan secret access tetap least-privilege sesuai kebutuhan runtime.
- Tenant isolation V1 adalah deployment boundary: satu klien = satu backend, database, secret set, provider credentials, storage namespace, dan backup/recovery domain. Installation context berasal dari konfigurasi/deployment binding yang tervalidasi, bukan tenantId, installationId, Host, atau header yang dikirim client. Di dalam instalasi, setiap query/command tetap melakukan resource/aggregate ownership scope check; UUID bukan authorization. Shared-database multi-tenant hosting bukan bagian V1 dan memerlukan threat model + desain terpisah.

## 2. Prinsip batas modul

1. Setiap modul memiliki satu tanggung jawab domain dan satu pemilik data.
2. Modul lain tidak boleh membaca atau mengubah tabel milik modul tersebut secara langsung.
3. Komunikasi antarmodul memakai public application interface/port atau domain event internal yang terdokumentasi.
4. Hindari circular dependency dan global provider yang tidak diperlukan.
5. Controller hanya menangani transport HTTP, parsing, validasi request, dan response mapping.
6. Application use case mengorkestrasi alur; domain menerapkan invariant; repository/provider adapter berada pada infrastructure boundary.
7. Integrasi eksternal tidak boleh tersebar di domain atau controller.
8. Operasi lintas domain memiliki transaction boundary, lock order, idempotency, dan strategi konsistensi yang eksplisit.
9. Satu application use case dapat mengorkestrasi beberapa domain dalam transaction context yang sama bila perubahan harus atomik; tiap modul tetap hanya menulis data yang menjadi ownership-nya.
10. Package bersama hanya dibuat ketika ada kebutuhan penggunaan ulang yang nyata. Jangan membuat satu package, service, worker, role, atau abstraction untuk setiap utilitas kecil.

## 3. Peta modul dan ownership tingkat arsitektur

Tabel ini adalah peta tanggung jawab logis, bukan kewajiban membuat satu package terpisah untuk setiap baris. Definisi aggregate/entity/state yang lengkap berada di D3.

| Modul | Tanggung jawab arsitektural |
|---|---|
| API Bootstrap / Health | Composition root, request pipeline, configuration, error mapping, liveness/readiness. |
| Identity and Access | Akun staf, credential, session, role/permission, MFA, step-up, dan keputusan authorization. |
| CMS | Structured content, page/revision, SiteConfiguration, navigation/FAQ/gallery, publikasi, dan TeamMemberProfile. CMS memiliki content/revision association, bukan lifecycle MediaAsset. |
| Media | MediaAsset/upload intent, storage/object-version lifecycle, scan provenance, delivery/revocation, approval, dan cleanup; digunakan domain lain melalui typed ports. |
| Destination Catalog | Destination, TravelProduct, kategori pengalaman, itinerary, fasilitas, dan persyaratan. |
| Pricing | Paket, inclusions, Meeting Point, add-on, quotation, kalkulasi, dan price snapshot. |
| Scheduling | Departure, availability, capacity, allocation/release, dan cancellation event/resolution. |
| Booking | Booker, participant, Booking, Private Trip Request/Offer, customer cancellation request, dan Booking lifecycle. |
| Payment | PaymentObligation, PaymentInstruction, provider adapter, recognized transaction, participant allocation ledger, exception, refund, dan payout. |
| Operations | Manifest, TripExecution, execution checklist, dan Departure History. |
| Crew | CrewProfile dan relasi roster administratif Departure; terpisah dari TeamMemberProfile CMS. |
| Finance | Expense, adjustment, reconciliation, reporting, dan Finance evidence association sesuai scope V1. |
| Notification / Outbox | Durable post-commit work, delivery attempt, notification template/provider adapter sesuai tahap implementasi. |
| Audit | AuditEvent, sensitive-read/disclosure trace, dan redaction boundary. |

CMS TeamMemberProfile, CrewProfile/CrewRoster, dan Identity User adalah tiga konsep berbeda: profil publik/editorial, kru operasional, dan akun staf. Tidak boleh digabung menjadi satu entity atau lifecycle.

## 4. Aturan dependency dan komunikasi lintas domain

- Destination Catalog dan Pricing menyediakan data katalog/quotation yang dibutuhkan Scheduling dan Booking melalui interface yang ditetapkan.
- Scheduling menjadi pemilik kapasitas Departure. Booking meminta reserve/release melalui operasi resmi Scheduling; Booking tidak mengubah capacity counter atau allocation milik Scheduling secara langsung.
- Booking memiliki participant dan lifecycle Booking. Payment memiliki PaymentObligation, recognized transaction, dan alokasi nominal peserta; Booking tidak menulis fakta pembayaran.
- Payment memanggil Booking transition port hanya setelah fakta pembayaran provider atau exception resolution yang sah divalidasi.
- Operations membaca Booking/participant dan Scheduling/Departure melalui query/command ports; Operations tidak menjadi source of truth untuk Booking, Payment, atau capacity.
- Crew menyediakan profil kru; Operations memiliki roster pada Departure. CMS TeamMemberProfile tidak digunakan untuk penugasan kru.
- Finance mengonsumsi fakta sumber Booking/Payment dan menulis expense/adjustment/reconciliation dalam ownership Finance; Finance tidak mengubah Booking, Payment, atau Refund.
- CMS mengelola publikasi konten; Media mengelola asset lifecycle. CMS/Catalog/Payment/Finance menggunakan Media melalui typed association/upload/read ports, bukan akses storage langsung.
- Identity and Access memutuskan autentikasi/otorisasi; domain business tetap memiliki aturan bisnisnya sendiri.
- Notification/Outbox menangani side effect setelah commit. Provider call/email tidak dijalankan saat transaction lock utama masih terbuka.

Rincian application interfaces, command/query ports, dan orkestrasi lintas domain berada pada [Kontrak Integrasi Antar Modul Backend V1](../implementation/backend-module-integration-contracts.md). Katalog use case stabil berada pada [Katalog Use Case Backend V1](../implementation/backend-use-case-catalog.md); transaction boundary/lock order dimiliki D3, runtime Outbox/worker D9, dan acceptance/release evidence D10.

## 5. Pola request dan transaksi

### 5.1 Alur request

1. HTTP adapter menerima request dan menerapkan parsing serta validasi transport.
2. Authentication mengidentifikasi aktor bila endpoint membutuhkan sesi/capability.
3. Authorization memeriksa permission, scope resource, dan context.
4. Application use case menjalankan orkestrasi lintas domain yang diizinkan.
5. Domain menerapkan invariant dan menghasilkan perubahan yang sah.
6. Repository/adapter menyimpan perubahan dalam transaksi yang sesuai.
7. Outbox mencatat side effect yang harus diproses setelah commit.
8. Response dipetakan ke kontrak API stabil pada D5.

### 5.2 Transaksi dan konsistensi

- Perubahan yang wajib berhasil/gagal bersama berada dalam satu transaksi PostgreSQL.
- Booking creation dan capacity allocation harus atomik serta aman terhadap request bersamaan.
- Operasi kritis yang dapat diulang harus idempoten.
- Unique constraint, conditional update/row lock, dan canonical lock order tetap menjadi lapisan integritas; idempotency key tidak menggantikannya.
- Efek eksternal seperti email/provider API tidak dijalankan sebelum transaksi utama commit.
- Transactional Outbox digunakan bila delivery setelah commit tidak boleh hilang.
- AuditEvent untuk tindakan sensitif ditulis atomik bersama perubahan yang diaudit.
- Detail urutan lock, isolation, concurrency scenario, rollback, dan transaction ownership kanonis berada pada [Transaction Specifications](../domain/transaction-specifications.md).

## 6. Application surfaces

### 6.1 Website publik

Website publik adalah kanal informasi dan pemesanan pelanggan. Konten bisnis NUN dikelola melalui CMS/Catalog/Pricing/Scheduling; frontend tidak menjadi source of truth dan tidak menghardcode data bisnis. API publik hanya menyajikan published content dan aksi publik yang diizinkan.

### 6.2 Satu Admin Dashboard

Satu Admin Dashboard internal memuat CMS/Media, Catalog/Pricing, Booking/Payment, Scheduling/Operations, Crew, Finance, Identity/Access, Audit, dan konfigurasi yang diizinkan. Modul memiliki permission dan domain boundary masing-masing walaupun berada dalam satu pengalaman aplikasi.

### 6.3 Finance

Finance adalah modul khusus di dalam Admin Dashboard. Hak CMS tidak otomatis memberi hak Finance; hak baca laporan Finance tidak otomatis memberi hak mengubah status Booking, mengakui pembayaran, atau membayar Refund. Finance bukan general ledger/ERP pada V1.

### 6.4 Public/Admin API dan origin

Website publik, Admin Dashboard, dan Backend API menggunakan origin terpisah sesuai konfigurasi instalasi. Public API dan Admin API memiliki kontrak akses berbeda. Operasi internal antarmodul tidak menggunakan HTTP loopback antar-subdomain; gunakan application interface atau event internal.

Detail URL/sitemap, UI navigation, CMS-managed content, public page acceptance, dan Admin interaction berada pada D7. Authentication, session, CSRF/Origin, authorization, PII, dan audit control kanonis berada pada D8.

## 7. Teknologi utama

Keputusan teknologi berikut menjadi baseline implementasi; versi toolchain dan konfigurasi harus dipin pada repository/CI dan diperbarui melalui perubahan terdokumentasi.

| Area | Keputusan baseline | Batas/ketentuan |
|---|---|---|
| Runtime | Node.js 26 LTS | Major version dipin `>=26.0.0 <27.0.0`; patch diperbarui terkontrol. |
| Bahasa/backend | TypeScript + NestJS 12, ESM | Satu major NestJS yang selaras untuk seluruh paket aplikasi. |
| Arsitektur | Modular monolith | Tidak memecah domain menjadi microservices tanpa kebutuhan yang terbukti. |
| Workspace/package manager | Microsoft Rush 5.182.1 + PNPM 10.27.0 | Rush orchestrator tunggal; gunakan `rush install`, `rush build`, `rushx`, dan `rush-pnpm` sesuai konteks. |
| ORM/database access | Prisma ORM 7 + `pg` + `@prisma/adapter-pg` | SQL PostgreSQL terparameterisasi boleh digunakan untuk locking/atomic operation bila dibutuhkan; tetap dalam repository boundary dan diuji. |
| Database | PostgreSQL 18 | Baseline validasi awal 18.7; patch dapat dinaikkan terkontrol setelah regression checks. |
| API | REST API berversi + OpenAPI | Machine-readable OpenAPI wajib diverifikasi sebelum frontend contract-complete. |
| Testing | Vitest + PostgreSQL-backed integration tests | SQLite bukan pengganti PostgreSQL untuk integration/concurrency tests. |
| Formatting | Prettier | Format check lokal tersedia; jangan menyatakan CI format gate aktif bila workflow exact head belum menjalankannya. |
| Build cache | Rush project graph/incremental execution | Remote build cache tetap nonaktif sampai provider/kredensial/kebutuhannya disetujui. |

Konfigurasi provisioning, proxy, secrets, database identities, backup/recovery, observability, dan environment berada pada D9.

### 7.1 Runtime dan framework

- **Node.js 26 LTS** dengan major version dipatok `>=26.0.0 <27.0.0`; patch dinaikkan terkontrol setelah compatibility/regression checks. Node.js 24 memiliki sisa masa dukungan lebih pendek, sedangkan Node.js 27 bukan jalur produksi V1.
- **TypeScript + NestJS 12, ESM** menjadi framework/backend standard. NestJS dipilih karena module/provider, dependency injection, testing integration, dan struktur aplikasi yang sesuai modular monolith. Semua package NestJS harus menggunakan major version selaras.
- Framework HTTP minimal seperti Fastify/Hono tidak dipilih sebagai framework aplikasi utama karena lebih banyak keputusan dan infrastruktur domain harus dirakit sendiri.

### 7.2 Workspace dan package manager

- **Microsoft Rush 5.182.1 + PNPM 10.27.0** adalah toolchain workspace V1.
- Rush menjadi orchestrator tunggal untuk install, project graph, dependency policy, task execution, lint, typecheck, test, format, dan build. PNPM tetap package manager yang dipin/dikelola Rush.
- Aktifkan PNPM workspaces melalui `common/config/rush/pnpm-config.json` (`useWorkspaces: true`), lockfile berada pada `common/config/rush/pnpm-lock.yaml`.
- Gunakan `rush install`, `rush build`, custom bulk commands, `rushx` untuk script package-specific, dan `rush-pnpm` untuk operasi PNPM yang didukung. Jangan menjalankan PNPM langsung untuk workflow yang harus dikelola Rush.
- Evaluasi awal PNPM Workspace tanpa Rush digantikan keputusan Rush agar project graph, dependency policy, dan build ordering dikelola eksplisit. Remote build cache tetap nonaktif sampai kebutuhan/provider/kredensial disetujui.

### 7.3 ORM dan akses database

- **Prisma ORM 7** versi stabil dengan `pg` dan `@prisma/adapter-pg`; package Prisma harus selaras pada versi mayor yang sama. Prisma ORM 8 Release Candidate tidak dipilih untuk fondasi produksi V1 karena API RC dapat berubah.
- Prisma ORM 7 menggunakan konfigurasi datasource URL melalui Prisma config dan output generator client yang ditentukan; repository memakai `packages/database/prisma7.config.ts`.
- SQL PostgreSQL terparameterisasi dapat digunakan untuk locking, atomic update, capacity allocation, dan query khusus bila dibutuhkan. Semua SQL tetap berada di repository/infrastructure boundary, memiliki ownership jelas, dan diuji pada PostgreSQL.
- Prisma tidak boleh menjadi alasan mengabaikan constraint, FK, unique index, transaction, atau kemampuan PostgreSQL.

### 7.4 PostgreSQL

- **PostgreSQL major 18** adalah baseline V1 untuk development, CI, dan deployment. Patch 18.7 adalah baseline validasi awal; patch minor dapat dinaikkan terkontrol setelah regression checks.
- Jangan menggunakan tag `latest`. Semua lingkungan menggunakan major yang sama; major upgrade memerlukan compatibility review untuk Prisma adapter, migration, backup/restore, dan provider hosting.
- PostgreSQL dipilih karena dukungan transaksi, constraint, index, JSONB, serta kebutuhan relasional katalog, scheduling, capacity, booking, payment, operations, dan finance. MySQL dapat dijalankan secara lokal, tetapi PostgreSQL adalah standar proyek.
- Definisi schema/migration berada pada D4. Database aktual berjalan sebagai service/container atau managed service; data aktual tidak di-commit ke Git.

### 7.5 API, testing, dan quality toolchain

- API menggunakan REST berversi dengan OpenAPI sebagai kontrak machine-readable. Contract changes harus direview agar tidak merusak frontend repository terpisah.
- **Vitest** menjadi runner unit/integration test awal. Integration/concurrency test wajib memakai PostgreSQL sungguhan dengan major yang sama seperti deployment; SQLite bukan pengganti.
- **Prettier** digunakan untuk formatting. Lint, typecheck, unit/integration test, migration/catalog assertion, build, dan format check mengikuti workflow repository. Format check hanya disebut required CI gate bila workflow menjalankannya secara eksplisit.
- Rush project graph/incremental execution dapat digunakan tanpa remote build cache. Remote cache baru diaktifkan setelah kebutuhan, provider, dan kredensialnya disetujui.

Sumber keputusan vendor dan kompatibilitas: [Node.js release schedule](https://nodejs.org/en/about/previous-releases), [NestJS versions](https://docs.nestjs.com/faq/versions), [NestJS migration guide](https://docs.nestjs.com/migration-guide), [Rush package managers](https://rushjs.io/pages/maintainer/package_managers/), [Rush PNPM integration](https://rushjs.io/pages/commands/rush-pnpm/), [PNPM workspaces](https://pnpm.io/workspaces/), [Prisma ORM release status](https://www.prisma.io/docs/orm/release-status), [Prisma ORM 7 system requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/).

## 8. Struktur kode target

Peta berikut menjelaskan ownership dan arah struktur, bukan instruksi membuat seluruh folder kosong sekaligus:

```text
apps/
  api/
    src/
      modules/
        identity-access/
        media/
        cms/
        catalog/
        pricing/
        scheduling/
        booking/
        payment/
        operations/
        crew/
        finance/
        notification/
        audit/
packages/
  configuration/
  contracts/
  database/
  testing/
```

- `apps/api` adalah composition root aplikasi NestJS.
- Domain modules berada di dalam aplikasi API pada fase modular monolith.
- `packages/database` memuat Prisma schema, migrations, client, dan akses database yang disetujui.
- Shared packages hanya dibuat untuk kontrak/komponen yang benar-benar digunakan lintas modul.
- Prisma hanya diakses melalui infrastructure/repository boundary; application/domain code tidak bergantung pada HTTP request atau detail Prisma.
- Tidak semua module target harus dibuat bersamaan; implementasi mengikuti dependency nyata dan gerbang D10 setelah Docs-First disetujui.

## 9. Batas klaim implementasi dan release

Dokumen arsitektur ini menetapkan target sistem dan batas teknis. Keberadaan model/migration tidak membuktikan application use case, controller, API contract, authorization, frontend, atau production workflow telah terpenuhi. Status implementasi, exact SHA, CI/test, dan bukti environment hanya dicatat pada tracker T.

- Keberadaan Prisma model/migration tidak membuktikan application use case, controller, API contract, authorization, frontend, atau production workflow sudah tersedia.
- Subset runtime pada suatu domain tidak menjadikan seluruh domain implemented.
- Setiap capability harus menyebut exact source/test/CI evidence dan environment limitation pada appendix teknis atau D10.
- Runtime/deployment readiness, worker identities, storage/provider behavior, backup/restore, monitoring, dan incident runbook menjadi owner D9.
- Test catalog, acceptance criteria, release gate, residual risk, dan sign-off evidence menjadi owner D10.
- Status PR, commit SHA, CI run, module checkbox, dan verification date yang berubah disimpan hanya pada tracker T.

## 10. Referensi arsitektur

- [Model Domain dan Kepemilikan Data](../domain/domain-model-and-data-ownership.md)
- [Transaction Specifications](../domain/transaction-specifications.md)
- [Data Dictionary PostgreSQL](../domain/postgresql-data-dictionary.md)
- [Kontrak API V1](../api/api-contracts-v1.md)
- [Identity dan Security](../implementation/identity-security-implementation-specification.md)
- [Media Runtime](../implementation/media-runtime-implementation-specification.md)
- [Kontrak Integrasi Antar Modul Backend](../implementation/backend-module-integration-contracts.md)
- [Katalog Use Case Backend](../implementation/backend-use-case-catalog.md)
