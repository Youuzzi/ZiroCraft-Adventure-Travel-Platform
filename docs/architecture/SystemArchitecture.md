# Arsitektur Sistem ZiroCraft Adventure Travel Platform

> Dokumen induk arsitektur backend ZiroCraft V1. Dokumen ini menetapkan bentuk sistem, batas modul, arah dependency, pola implementasi, teknologi utama, dan batas application surface. Detail aggregate/state dimiliki [Model Domain](../domain/DomainModel.md); physical schema [Database Schema](../database/DatabaseSchema.md); route/DTO [Kontrak API](../api/APIContracts.md); security policy [Spesifikasi Keamanan](../security/SecuritySpecification.md); runtime/deployment [Operasional Runtime](../runtime/RuntimeOperations.md); acceptance/release evidence [Pengujian dan Rilis](../testing/TestingAndRelease.md).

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

Tabel ini adalah peta tanggung jawab logis, bukan kewajiban membuat satu package terpisah untuk setiap baris. Definisi aggregate/entity/state yang lengkap berada di [Model Domain](../domain/DomainModel.md).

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

Rincian application interfaces, command/query ports, dan orkestrasi lintas domain berada pada [Kontrak Integrasi Antar Modul Backend V1](./SystemArchitecture.md). Katalog use case stabil berada pada [Katalog Use Case Backend V1](./SystemArchitecture.md); transaction boundary/lock order dimiliki [Model Domain](../domain/DomainModel.md), runtime Outbox/worker [Operasional Runtime](../runtime/RuntimeOperations.md), dan acceptance/release evidence [Pengujian dan Rilis](../testing/TestingAndRelease.md).

## 5. Pola request dan transaksi

### 5.1 Alur request

1. HTTP adapter menerima request dan menerapkan parsing serta validasi transport.
2. Authentication mengidentifikasi aktor bila endpoint membutuhkan sesi/capability.
3. Authorization memeriksa permission, scope resource, dan context.
4. Application use case menjalankan orkestrasi lintas domain yang diizinkan.
5. Domain menerapkan invariant dan menghasilkan perubahan yang sah.
6. Repository/adapter menyimpan perubahan dalam transaksi yang sesuai.
7. Outbox mencatat side effect yang harus diproses setelah commit.
8. Response dipetakan ke kontrak API stabil pada [Kontrak API](../api/APIContracts.md).

### 5.2 Transaksi dan konsistensi

- Perubahan yang wajib berhasil/gagal bersama berada dalam satu transaksi PostgreSQL.
- Booking creation dan capacity allocation harus atomik serta aman terhadap request bersamaan.
- Operasi kritis yang dapat diulang harus idempoten.
- Unique constraint, conditional update/row lock, dan canonical lock order tetap menjadi lapisan integritas; idempotency key tidak menggantikannya.
- Efek eksternal seperti email/provider API tidak dijalankan sebelum transaksi utama commit.
- Transactional Outbox digunakan bila delivery setelah commit tidak boleh hilang.
- AuditEvent untuk tindakan sensitif ditulis atomik bersama perubahan yang diaudit.
- Detail urutan lock, isolation, concurrency scenario, rollback, dan transaction ownership kanonis berada pada [Transaction Specifications](../domain/DomainModel.md).

## 6. Application surfaces

### 6.1 Website publik

Website publik adalah kanal informasi dan pemesanan pelanggan. Konten bisnis NUN dikelola melalui CMS/Catalog/Pricing/Scheduling; frontend tidak menjadi source of truth dan tidak menghardcode data bisnis. API publik hanya menyajikan published content dan aksi publik yang diizinkan.

### 6.2 Satu Admin Dashboard

Satu Admin Dashboard internal memuat CMS/Media, Catalog/Pricing, Booking/Payment, Scheduling/Operations, Crew, Finance, Identity/Access, Audit, dan konfigurasi yang diizinkan. Modul memiliki permission dan domain boundary masing-masing walaupun berada dalam satu pengalaman aplikasi.

### 6.3 Finance

Finance adalah modul khusus di dalam Admin Dashboard. Hak CMS tidak otomatis memberi hak Finance; hak baca laporan Finance tidak otomatis memberi hak mengubah status Booking, mengakui pembayaran, atau membayar Refund. Finance bukan general ledger/ERP pada V1.

### 6.4 Public/Admin API dan origin

Website publik, Admin Dashboard, dan Backend API menggunakan origin terpisah sesuai konfigurasi instalasi. Public API dan Admin API memiliki kontrak akses berbeda. Operasi internal antarmodul tidak menggunakan HTTP loopback antar-subdomain; gunakan application interface atau event internal.

Detail URL/sitemap, UI navigation, CMS-managed content, public page acceptance, dan Admin interaction berada pada [Spesifikasi Frontend](../frontend/FrontendSpecification.md). Authentication, session, CSRF/Origin, authorization, PII, dan audit control kanonis berada pada [Spesifikasi Keamanan](../security/SecuritySpecification.md).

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

Konfigurasi provisioning, proxy, secrets, database identities, backup/recovery, observability, dan environment berada pada [Operasional Runtime](../runtime/RuntimeOperations.md).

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
- Definisi schema/migration berada pada [Database Schema](../database/DatabaseSchema.md). Database aktual berjalan sebagai service/container atau managed service; data aktual tidak di-commit ke Git.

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
- Tidak semua module target harus dibuat bersamaan; implementasi mengikuti dependency nyata dan gerbang [Pengujian dan Rilis](../testing/TestingAndRelease.md) setelah Docs-First disetujui.

## 9. Batas klaim implementasi dan release

Dokumen arsitektur ini menetapkan target sistem dan batas teknis. Keberadaan model/migration tidak membuktikan application use case, controller, API contract, authorization, frontend, atau production workflow telah terpenuhi. Status implementasi, exact SHA, CI/test, dan bukti environment hanya dicatat pada tracker T.

- Keberadaan Prisma model/migration tidak membuktikan application use case, controller, API contract, authorization, frontend, atau production workflow sudah tersedia.
- Subset runtime pada suatu domain tidak menjadikan seluruh domain implemented.
- Setiap capability harus memiliki acceptance dan jenis evidence yang diwajibkan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md); exact source/test/CI evidence dan hasil environment dicatat pada T.
- Runtime/deployment readiness, worker identities, storage/provider behavior, backup/restore, monitoring, dan incident runbook menjadi owner [Operasional Runtime](../runtime/RuntimeOperations.md).
- Test catalog, acceptance criteria, release gate, residual risk, dan sign-off evidence menjadi owner [Pengujian dan Rilis](../testing/TestingAndRelease.md).
- Status PR, commit SHA, CI run, module checkbox, dan verification date yang berubah disimpan hanya pada tracker T.

## 10. Referensi arsitektur

- [Model Domain dan Kepemilikan Data](../domain/DomainModel.md)
- [Transaction Specifications](../domain/DomainModel.md)
- [Data Dictionary PostgreSQL](../database/DatabaseSchema.md)
- [Kontrak API V1](../api/APIContracts.md)
- [Identity dan Security](../security/SecuritySpecification.md)
- [Media Runtime](../runtime/RuntimeOperations.md)
- [Kontrak Integrasi Antar Modul Backend](./SystemArchitecture.md)
- [Katalog Use Case Backend](./SystemArchitecture.md)

## Kontrak Arsitektur, Use Case, dan Kepemilikan Data

## Kontrak Integrasi Antar Modul

> Model Operasional V1: persiapan PRE_TRIP dan koordinasi kehadiran ditangani NUN di luar Core. Operations hanya mempertahankan roster kru Departure sederhana dan fakta TripExecution yang memang sudah ada.


> Kontrak arsitektur integrasi untuk modular monolith. Dokumen ini menetapkan batas komunikasi, orkestrasi lintas domain, transaction context, event/outbox, dan failure handling. Kontrak ini tidak mendefinisikan status implementasi application interface atau event worker.

### 1. Prinsip integrasi

1. Satu NestJS modular monolith dan satu PostgreSQL database per instalasi NUN ADVENTURE.
2. Modul berkomunikasi melalui application interface/query port yang dimiliki modul sumber; bukan melalui controller HTTP internal.
3. Modul hanya menulis tabel miliknya. Tidak ada cross-module Prisma update/delete.
4. Use case lintas modul boleh diorkestrasi oleh application service khusus. Orchestrator meminta operasi melalui interface pemilik data.
5. Bila konsistensi atomik lintas modul diwajibkan, seluruh operasi menggunakan satu transaction context dari Unit of Work. Transaction context bersifat opaque pada application boundary; jangan mengekspos Prisma Client ke domain layer.
6. Sinkronisasi dipakai untuk keputusan yang harus diketahui sebelum transaksi commit (validasi, quote, capacity allocation). Event/outbox dipakai untuk pekerjaan setelah commit (email, provider delivery, indexing, webhook follow-up).
7. External side effect tidak boleh dilakukan di dalam transaksi PostgreSQL.
8. Tidak ada distributed transaction/2PC pada V1. Jika kelak integrasi lintas deployment dibutuhkan, desain ulang menjadi explicit saga dengan compensating action dan idempotency.
9. Event adalah fakta yang sudah commit, bukan perintah untuk mengubah source state secara sewenang-wenang.
10. Public API dan Admin API adalah adapter presentation; keduanya memanggil application use case yang sama dengan policy/actor context berbeda.

### 2. Batas komunikasi dan ownership

| Modul pemanggil | Modul tujuan | Kontrak yang boleh dipakai | Larangan |
|---|---|---|---|
| Public Website API | CMS | PublishedContentQuery, PublishedTeamDirectoryQuery | Membaca draft/revision private secara langsung; membaca CrewProfile operasional sebagai profil publik |
| Public Website API | Catalog | PublishedCatalogQuery | Membaca mutable draft sebagai konten publik |
| Public Website API | Scheduling | PublicAvailabilityQuery | Memperlakukan availability read sebagai reservasi kapasitas |
| Booking Orchestrator | Catalog | ProductEligibilityQuery | Mengubah product/catalog tables |
| Booking Orchestrator | Pricing | QuoteAndSnapshotPort | Menghitung harga sendiri dari payload browser |
| Booking Orchestrator | Scheduling | Allocate/ReleaseCapacityPort | Mengubah counter/allocation langsung |
| Booking Orchestrator | Payment | CreateObligationPort | Menulis payment obligation/transaction secara langsung |
| Booking Orchestrator | CMS/Media | PrivateEvidenceReferencePort bila diperlukan | Menggunakan public media URL untuk bukti privat |
| Payment | Booking | BookingPaymentTransitionPort | Menulis Booking status melalui Prisma table update lintas modul |
| Payment | Media | RefundPayoutProofMediaPort | Mengelola bukti payout Refund/PaymentException RETURN_FUNDS melalui REFUND_PROOF intent yang terikat pada payout attempt; tidak membuat/membaca PAYMENT_PROOF untuk Midtrans pelanggan NUN V1 |
| Finance | Booking/Payment | Read-only source facts/query ports, termasuk PaymentTransaction provider audit, PaymentException queue, finalized PaymentExceptionResolution RETURN_FUNDS, RefundPayout dan RefundPayoutException VERIFIED | Mengubah Booking, PaymentTransaction, PaymentException, Refund atau payout; PaymentSubmission generic extension tidak digunakan NUN V1 |
| Operations | Booking | ManifestParticipantQuery | Mengubah data peserta/Booking |
| CMS Team Profile | Media | CmsTeamProfileMediaPort | Mengaitkan media tanpa purpose CMS_CONTENT, CLEAN/PUBLIC, revision ownership, atau cache/publication guard |
| CMS/Catalog Media Manager | Media | MediaPublicationApprovalPort (`MakeMediaPublic`, asset-wide same-purpose approval) | Mempromosikan asset PRIVATE→PUBLIC atau menghapus `public_delivery_blocked_at` tanpa permission domain, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN/purpose/owner-association checks, server-managed `updated_at`/expectedUpdatedAt, AuditEvent + OutboxMessage atomik, atau scanner/publish lock ordering |
| CMS Team Profile | Site Configuration | OfficialContactQuery | Menyalin nomor pribadi anggota tim atau menerima nomor tujuan dari query pengunjung |
| Public Website API | CMS Team Profile | PublishedTeamDirectoryQuery | Mengembalikan draft, PII, storage key, atau profil nonaktif |
| CMS Team Profile | Booking / Scheduling / Crew | Tidak ada command dependency pada V1 | Membuat Booking/PrivateTripRequest/Offer, capacity allocation, payment, atau CrewAssignment dari CTA WhatsApp |
| Operations | Crew | CrewProfileQuery | Mengakses field privat CrewProfile di luar scope atau membuat CrewAssignment/actual assignment workflow V1 |
| Domain modules | Audit | AuditRecordPort | Mengirim secret, token, full NIK, evidence binary ke metadata audit |
| Domain modules | Outbox | EnqueueOutboxPort | Mengirim notifikasi/provider call sebelum commit |
| Outbox worker | Notification/provider adapters | DeliveryPort | Mengubah source state domain karena delivery gagal |

Setiap interface memiliki owner, input/output typed, actor context, resource scope, transaction behavior, error taxonomy, dan test contract. Untuk TeamMemberProfile, CMS memiliki seluruh operasi draft/publish/archive/reorder dan asosiasi media; website publik hanya membaca published projection. CTA WhatsApp dibentuk server-side oleh PublishedTeamDirectoryQuery dari published profile revision dan `SiteConfigurationRevision` kontak resmi; frontend hanya merender URL yang dikembalikan. Tidak ada command ke Booking, Scheduling, Payment, atau Crew.

#### 2.1 Batas instalasi dan workload internal

- Setiap installation memiliki database, runtime secrets, satu principal worker in-process dari trusted bootstrap, provider credentials, dan callback ingress sendiri. Internal application interfaces tidak menjadi jalur lintas instalasi.
- Worker in-process V1 menerima satu principal `SYSTEM_WORKER` stabil per instalasi hanya dari trusted application bootstrap; setiap handler/job type tetap dibatasi capability dan resource scope. Media Runtime mempertahankan database capability roles sempit untuk scan/variant/delivery/public-read/cleanup dan cache invalidation provider-only karena SQL grants/triggers menegakkan batas mutasi tersebut; ini bukan service deployment terpisah. `media_retention_manager` hanya digunakan untuk provisioning assignment yang disetujui. Jangan menambah role per job generik tanpa kebutuhan privilege yang nyata.
- Jika worker kelak dipisah menjadi proses/service deployment independen, principal dan authenticated channel (mTLS atau signed short-lived audience-bound credential dengan expiry/revocation/rotation) dibuat per batas proses tersebut. Principal tidak pernah berasal dari HTTP/queue metadata.
- Semua internal command mengikat principal ke installation lokal dan memuat ulang target/resource dari database. Payload/`actor_reference` hanya metadata, bukan credential. Unknown/expired/revoked/wrong-audience principal atau resource scope mismatch ditolak fail-closed.

### 3. Pola application interface

Nama di bawah adalah target contract; nama class final boleh mengikuti konvensi repository selama ownership dan perilaku tetap sama.

- **Query port**: read-only, tidak menimbulkan side effect, mengembalikan projection minimal.
- **Command port**: mengubah state milik module owner; wajib actor/context, idempotency, dan transaction behavior eksplisit.
- **Orchestrator**: koordinasi beberapa module untuk satu use case; tidak memiliki tabel domain yang diorkestrasi.
- **TransactionRunner / UnitOfWork**: membuat satu transaksi PostgreSQL dan memberi transaction context opaque ke repository/application adapters.
- **Domain event**: fakta internal setelah perubahan berhasil; external delivery selalu melalui Outbox.
- **Provider adapter**: satu-satunya boundary untuk komunikasi eksternal; tidak dipanggil dari entity/domain policy.

Contoh bentuk kontrak konseptual:

```ts
interface TransactionRunner {
  run<T>(work: (context: TransactionContext) => Promise<T>): Promise<T>;
}

interface CapacityAllocationPort {
  allocateOpenTrip(
    context: TransactionContext,
    command: AllocateOpenTripCapacity,
  ): Promise<CapacityAllocationResult>;
}

interface BookingAccessGrantPort {
  issueOrRotateForBooking(
    bookingId: UUID,
    command: IssueBookingAccessGrant,
    tx: TransactionContext,
  ): Promise<BookingAccessGrantResult>;
}

interface PaymentObligationPort {
  createForBooking(
    context: TransactionContext,
    command: CreatePaymentObligation,
  ): Promise<PaymentObligationResult>;
}
```

`TransactionContext` tidak boleh memuat request/HTTP object, secret, atau business data bebas. Implementasi infrastructure boleh membungkus Prisma transaction client, tetapi tipe konkret Prisma tidak bocor ke domain/application contract.

### 4. Orkestrasi lintas modul

#### 4.1 Publikasi konten publik

Pembagian kepemilikan:
- CMS memublikasikan snapshot Page statis dan SiteConfiguration.
- Catalog memublikasikan snapshot TravelProduct dan halaman detail produk.
- CMS tidak boleh menulis tabel Catalog; kartu produk pada homepage menggunakan CatalogPublishedReadPort.
- Row sumber Navigation/FAQ bukan sumber publik; SiteConfigurationRevision adalah snapshot global yang dipublikasikan.
- Row sumber Gallery bukan publikasi mandiri; asosiasinya harus disalin ke revision Page/SiteConfiguration/TravelProduct yang dipublikasikan.

CMS Page publish:
1. CMS locks Page owner and current draft revision.
2. Validate expectedRevisionId, templateKey/templateVersion/schemaVersion, required fields, slug and media associations.
3. Verifikasi seluruh media berstatus CLEAN, visibility sesuai, dan terpasang pada revision ini dengan usage role yang diizinkan.
4. Atomically supersede prior published revision, promote draft, update owner pointers/status, and insert AuditEvent + OutboxMessage.
5. Setelah commit, consumer cache/index memproses `cms.content.published.v1`. Kegagalan consumer dicoba ulang secara idempoten; publikasi tetap berstatus berhasil.

Publikasi SiteConfiguration membuat snapshot Header/Footer/Navigation/FAQ/SEO global dan mengganti pointer publik secara atomik. Pengeditan row sumber saja tidak mengubah output publik.

Publikasi produk Catalog mengikuti pola revision-pointer yang sama dalam kepemilikan Catalog dan menerbitkan event catalog.product.published.v1. CMS tidak memublikasikan TravelProduct atas nama Catalog.

Pembacaan publik Page/SiteConfiguration mengambil owner berstatus PUBLISHED; TeamMemberProfile memakai status ACTIVE dan `published_revision_id` yang valid. Preview draft memerlukan autentikasi, permission preview terpisah, owner/revision scope, dan `no-store`. Pengiriman media publik juga mensyaratkan CLEAN + PUBLIC + asosiasi ke revision yang sedang dipublikasikan; untuk TeamMemberProfile owner harus ACTIVE dan pointer harus menunjuk revision pemilik media. Media payment/refund/expense/Restricted Evidence dikecualikan.


#### 4.2 Open Trip Booking

Satu Booking Orchestrator menjalankan alur berikut sesuai [Spesifikasi Transaksi §4](../domain/DomainModel.md):

1. Klaim idempotency key.
2. Kunci/conditional update Departure melalui Scheduling.
3. Validasi ulang status, booking window, kapasitas, product/package/Meeting Point.
4. Minta quote authoritative dan snapshot ke Pricing.
5. Buat/resolve Booker dan Booking beserta seluruh BookingParticipant. Setiap peserta berasal dari satu object `participants[]`; NIK divalidasi sebagai teks dan dienkripsi. Tidak ada upload KTP atau RestrictedEvidenceRecord KTP.
6. Buat BookingAddOn, price/terms/refund-policy/itinerary snapshots, dan PaymentObligation melalui owning module ports.
7. Buat CapacityAllocation melalui Scheduling dan perbarui counter kapasitas.
8. Buat `PublicBookingAccessGrant` dengan token acak 256-bit; simpan hash-nya bersama Booking. Token mentah hanya diterbitkan melalui header `Set-Cookie` setelah commit.
9. Tulis BookingStatusHistory, AuditEvent, OutboxMessage dan hasil idempotency.
10. Commit satu transaksi. Checkout membuat Booking PENDING_PAYMENT; peserta belum masuk manifest sampai Booking menjadi CONFIRMED.

Checkout mengirim `participants[]` dalam satu sesi website; backend memvalidasi satu object per peserta, jumlah sama dengan `participantCount`, seluruh field wajib dan satu `bookerAttestation: true`, serta NIK valid dikirim sebagai teks dan terikat pada record peserta yang benar. Tidak ada konfirmasi individual, participant intake token/invitation link untuk pelanggan, OTP, atau endpoint intake terpisah. Slot peserta sementara digunakan backend untuk menjaga konsistensi urutan dan identitas peserta selama checkout; tidak ada upload KTP. Booker tidak mendapat akses otomatis ke seluruh PII peserta hanya karena menjadi pemesan.

Urutan internal pembuatan Booking dan alokasi counter boleh mengikuti implementasi yang konsisten, tetapi seluruh perubahan harus berada dalam transaksi yang sama. Bila salah satu langkah gagal, seluruh perubahan termasuk counter/ledger, Booking/peserta, PaymentObligation, CapacityAllocation, access grant, AuditEvent, dan OutboxMessage harus di-rollback. Checkout identitas tidak membuat upload atau evidence claim. Jangan memanggil email/payment provider sebelum commit.

> Kontrak detail dan gerbang desain saat ini: [checkout dan identitas peserta Design V1](../runtime/RuntimeOperations.md). Context terikat pada satu target Departure atau PrivateTripOffer yang bertipe jelas, bukan hanya `participant_count`. Setelah checkout selesai, context tidak digunakan untuk akses Booking; akses pelanggan memakai `PublicBookingAccessGrant` yang terpisah.

#### 4.2.2 Konfirmasi Booking dan manifest Departure

Konfirmasi Booking tidak membuat row attendance dan tidak memanggil Operations attendance port. Setelah Booking menjadi `CONFIRMED`, row peserta menjadi eligible untuk manifest Departure selama CapacityAllocation terkait masih memenuhi syarat. Operations membaca data tersebut melalui manifest query/read interface; Operations tidak menyalin row peserta ke aggregate attendance.

Konfirmasi kehadiran personal, pengingat, penanganan keterlambatan, dan koordinasi peserta menjadi tanggung jawab NUN melalui kanal operasionalnya (misalnya WhatsApp). Core V1 tidak menyimpan check-in, status hadir/tidak hadir, atau hasil keberangkatan aktual.



#### 4.2.1 Identity dan PII checkout ownership

Checkout participant fields, NIK encryption/masking, no KTP photo, age/WNI policy, and sensitive-read controls are owned by dokumen domain terkait; request/response and field validation are owned by dokumen domain terkait. This integration contract only defines the Booking application orchestration and participant persistence boundary. No separate participant identity service, intake link, or evidence upload flow is introduced.
#### 4.3 Private Trip Offer acceptance

Satu Private Trip Acceptance Orchestrator menjalankan satu transaksi sesuai urutan khusus:

**IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant → PrivateTripOffer → Departure → PublicCheckoutContext → Booking → PaymentObligation.**

Orchestrator memvalidasi akses penerima, status/kedaluwarsa Offer, relasi Request, product/currency/participant count, harga yang diterima, Meeting Point, dan itinerary snapshot; mencabut PublicPrivateTripRequestAccessGrant setelah Request dikonversi; lalu membuat/menetapkan Departure, Booking, GROUP allocation, PaymentObligation, PublicBookingAccessGrant, audit, Outbox, dan hasil idempotency. Hanya satu Offer per Request yang dapat diterima dan satu Offer menghasilkan paling banyak satu Booking.

Jangan memanggil provider/notifikasi saat lock masih dipegang. Outbox baru dikirim setelah commit.

#### 4.4 Midtrans payment event dan Booking transition

1. Payment adapter memvalidasi callback Midtrans di luar transaksi bisnis: signature/authenticity, provider, order/reference, nominal, currency, status sukses yang diakui, dan timestamp transaksi. Callback tidak valid ditolak dan dicatat sebagai security event tanpa membuat PaymentTransaction/PaymentException.
2. Klaim IdempotencyRecord/provider-event key sebelum transaksi bisnis. Baca `departure_id` Booking tanpa lock, kunci Departure, lalu Booking dan validasi ulang relasinya. Setelah itu kunci PaymentObligation dan validasi stage/instruction/provider reference; jangan mengunci PaymentSubmission pada NUN V1.
3. Callback duplikat mengembalikan hasil pertama. Callback valid yang amount/currency/stage-nya cocok menghasilkan tepat satu PaymentTransaction agregat dengan unique provider transaction reference; tidak ada PaymentSubmission atau PaymentVerification manual.
4. Buat PaymentTransactionParticipantAllocation immutable untuk seluruh peserta berdasarkan price snapshot dan tahap pembayaran dengan stable largest-remainder allocation serta tie-break deterministik sesuai kontrak alokasi kanonis. Jumlah seluruh alokasi wajib sama persis dengan nominal PaymentTransaction; `PaymentObligation` dan transaksi provider tetap agregat per Booking, bukan per peserta.
5. Hitung ulang status/nominal PaymentObligation agregat dan paid-share/saldo peserta dari ledger alokasi.
6. Minta BookingPaymentTransitionPort menerapkan transisi Booking yang diizinkan berdasarkan fakta provider yang tervalidasi. Booking menjadi CONFIRMED setelah pembayaran awal DP/FULL yang dipilih berhasil diakui.
7. Simpan PaymentTransaction, alokasi peserta, perubahan PaymentObligation/Booking, idempotency result, AuditEvent, dan OutboxMessage dalam satu transaction boundary. Tidak ada Operations registration port atau attendance write.
8. Finance hanya membaca fakta Booking, PaymentTransaction, PaymentException/Application/Resolution, RefundPayout, RefundPayoutException, dan rekonsiliasi; Finance tidak memutuskan atau mengubah status Payment/Booking.

Jika implementasi tidak dapat mempertahankan satu transaksi lintas modul untuk transaksi yang wajib atomik, jangan diam-diam mengubahnya menjadi beberapa commit. Buat RFC konsistensi/compensation terlebih dahulu.

#### 4.4.1 Webhook Midtrans dan pengakuan pembayaran otomatis

1. Payment adapter menerima callback Midtrans di luar transaksi bisnis; validasi signature/authenticity, timestamp, order/reference, status, nominal, dan currency sebelum payload dianggap sebagai bukti provider.
2. Callback dengan signature tidak valid ditolak dan dicatat sebagai security event; callback tersebut tidak membuat PaymentTransaction maupun PaymentException.
3. Provider event/reference unik dan diproses idempoten. Callback duplikat mengembalikan hasil pemrosesan sebelumnya tanpa membuat transaksi atau alokasi kedua.
4. Untuk dana aktual dengan status provider yang sah dan nominal/tahap yang tepat, jalankan alur pengakuan Midtrans: klaim idempotensi provider, lock resource sesuai urutan kanonis, buat satu PaymentTransaction, ledger alokasi peserta, hitung ulang obligation, dan transisi Booking jika memenuhi syarat; tidak ada PaymentSubmission/PaymentVerification manual.
5. Dana aktual yang valid tetapi tidak dapat diakui—misalnya underpayment, overpayment, tahap/referensi tidak cocok, atau pembayaran yang benar-benar terjadi setelah `validUntil`—dicatat sebagai PaymentException. Waktu penerimaan callback tidak boleh dianggap sebagai waktu pembayaran; gunakan timestamp transaksi provider yang terautentikasi untuk membedakan callback terlambat atas transaksi sebelum deadline dari pembayaran yang benar-benar terjadi setelah deadline. Jika Booking sudah EXPIRED/CANCELLED atau kapasitas telah RELEASED, callback tidak mengaktifkan Booking/mengambil kapasitas kembali secara otomatis; kasus masuk rekonsiliasi dan pemulihan Admin terpisah. Jangan membuat PaymentTransaction, mengonfirmasi Booking, mengubah obligation menjadi PAID, atau mengalokasikan dana sebelum penyelesaian yang sah.
6. Pemanggilan API Midtrans, retry provider, dan pengiriman notifikasi tidak boleh dilakukan saat lock/transaksi PostgreSQL masih terbuka. Efek setelah commit dijalankan melalui adapter/Outbox sesuai kebutuhan.

#### 4.4.1.1 Installation-bound callback and provider actor

- Payment callback route, merchant ID/environment, Signature Secret Key, provider adapter identity, inbox, and idempotency namespace are provisioned per installation. The route resolves one local installation before parsing business resource references; no shared callback handler may search across client databases.
- `tenantId`, `installationId`, actor, Booking ID, PaymentObligation ID, amount, currency, status, or destination supplied by callback are not authoritative. The adapter first verifies the provider signature using the installation's secret, then resolves the server-issued `order_id` inside that installation and compares transaction ID, merchant/environment, stage, amount, currency, and provider status against the local PaymentInstruction.
- A signature-valid callback with unknown order, wrong merchant/environment, wrong stage/amount/currency, or resource mismatch is rejected or quarantined as an integrity/security event. It must never trigger lookup against another installation or create source facts. Provider IP allowlists are defense-in-depth only.
- `PROVIDER` actor reference is the configured, verified adapter identity for this installation; raw headers, callback fields, and user-supplied actor labels are never used. Provider callbacks have no Admin cookie/session and are not authenticated by browser Origin/CSRF policy. Provider callback wajib dipisahkan dari browser-cookie/capability routes. Hanya exact configured callback route/method yang dapat dikecualikan dari browser Origin middleware; callback tetap wajib memakai valid provider signature + merchant/environment/order binding sebelum durable inbox acceptance. No wildcard `/webhooks/*` or generic POST bypass is allowed.

#### 4.4.2 Rekonsiliasi PaymentException

- PaymentException hanya dapat berasal dari callback provider dengan signature valid atau rekonsiliasi mutasi bank/dashboard provider yang diverifikasi Admin. Klaim browser/pelanggan atau timestamp transfer yang diketik sendiri bukan bukti penerimaan dana.
- Admin dengan `payment.exception.resolve` dan fresh MFA step-up dapat menggabungkan satu atau beberapa receipt exception untuk memenuhi tepat satu tahap PaymentObligation. Total receipt yang diaplikasikan harus sama persis dengan nominal tahap; setiap receipt tidak boleh diaplikasikan melebihi nominal yang benar-benar diterima.
- Satu PaymentTransaction agregat dibuat untuk tahap yang tepat, lalu PaymentTransactionParticipantAllocation dihitung dari price snapshot/tahap. PaymentExceptionApplication menghubungkan setiap receipt ke transaksi tersebut. Pembuatan transaksi, alokasi, aplikasi receipt, perubahan obligation/Booking, audit, dan outbox harus atomik.
- Underpayment tetap exception sampai receipt tambahan membuat total tahap tepat. Overpayment hanya menerapkan nominal tahap yang sah; kelebihan wajib dikembalikan atau tetap menjadi dana unapplied yang tercatat.
- Booking EXPIRED/CANCELLED atau CapacityAllocation RELEASED tidak dapat diaktifkan kembali otomatis. Penerapan receipt memerlukan use case pemulihan Admin terpisah yang memeriksa ketersediaan dan mengalokasikan kapasitas secara atomik.
- RETURN_FUNDS memerlukan payout reference dan proof `REFUND_PROOF` yang diunggah melalui intent terikat pada `PaymentExceptionReturnPayoutAttempt` yang sama; payout attempt harus dimiliki PaymentException yang sedang diselesaikan. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent dilakukan atomik. CLOSE_DUPLICATE/CLOSE_INVALID memerlukan alasan dan referensi bukti sumber yang sudah tersimpan, bukan upload REFUND_PROOF baru. PaymentExceptionResolution bersifat append-only.

#### 4.4.3 Retention and worker boundary

Retention policy/authorization is owned by dokumen domain terkait; typed subject/assignment physical schema by dokumen domain terkait; Media/Finance retention workers, Legal Hold, lease/fencing, and destructive boundary by dokumen domain terkait. Payment recognition must not create a generic Booking/Participant retention assignment or trigger a worker side effect inside the payment transaction.
#### 4.5 Customer cancellation, operator cancellation, refund

- Customer cancellation: Booking menangani request dan review. Scheduling hanya menerima perintah release setelah keputusan/policy mengizinkan. Payment menangani Refund dan payout terpisah.
- Operator Departure cancellation: Scheduling memiliki Departure, cancellation event/resolution, dan CapacityAllocation. Scheduling mengambil affected Booking IDs melalui Booking query/lock port, lalu mengorkestrasi `Booking.CancelByOperator` atau `Booking.Reschedule` dan `Payment.CreateOperatorRefunds` melalui command ports dalam transaction context yang sama. Payment menjalankan payout setelah commit dan menerbitkan `refund.payout.succeeded.v1`; Scheduling mengonsumsi event tersebut untuk menutup resolution setelah seluruh payout yang diwajibkan sukses. Tidak ada direct write ke tabel Booking/Payment oleh Scheduling.
- Refund approval tidak sama dengan payout. Payment mencatat successful payout setelah transfer benar-benar berhasil dan bukti/reference ada.
- Kebijakan pembatalan peserta mengikuti immutable RefundPolicyCalculationSnapshot: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, H-6 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait. Backend menghitung nominal eligible; Admin hanya approve seluruh nominal tersebut atau reject, tidak ada discretionary partial approval. Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, gratis, harga sama. Refund dibuat per peserta; setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama dan source amount tidak boleh melebihi refundable share alokasi tersebut. Pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering. Satu Refund yang disetujui hanya memiliki satu payout sukses; payout attempt gagal dicatat terpisah.

#### 4.5.1 Reschedule atas permintaan pelanggan

- Pelanggan menghubungi Admin melalui kanal resmi; tidak ada formulir reschedule publik. Admin menjalankan `POST /admin/bookings/{bookingId}/reschedules` dengan permission `booking.reschedule.manage`, fresh MFA step-up, alasan, target Departure, dan Idempotency-Key.
- V1 memindahkan seluruh Booking beserta semua peserta; tidak ada reschedule sebagian peserta. Maksimal satu pemindahan per Booking. Permintaan pelanggan harus diterima paling lambat H-7 sebelum Departure awal.
- Target harus memiliki TravelProduct/participation type dan capacity unit yang kompatibel, masih bookable, memiliki kapasitas, dan menyediakan Meeting Point yang sama dengan snapshot Booking.
- Booking.Reschedule mengunci Departure asal/tujuan UUID menaik lalu Booking; Booking module menulis `Booking.departure_id` miliknya dan memanggil Scheduling `ReserveCapacityForReschedule`/`ReleaseCapacityForReschedule` command ports untuk counter dan CapacityAllocation. Reserve target → release source → update Booking pointer → insert sequence 2 ACTIVE berlangsung dalam satu TransactionRunner. Setiap module hanya menulis tabel miliknya; AuditEvent, Outbox, dan idempotency result commit atomik.
- Harga, price/terms/refund-policy snapshot, PaymentObligation, status Booking, dan data peserta tidak berubah. Tidak ada charge, refund selisih, atau repricing. Bila alokasi tujuan gagal, seluruh transaksi rollback dan alokasi asal tetap ACTIVE.
- Riwayat CapacityAllocation mencatat sequence 1 untuk alokasi awal dan sequence 2 untuk satu kali reschedule. Tidak boleh ada alokasi sequence ketiga. BookingStatusHistory tidak dibuat karena status Booking tidak berubah; AuditEvent mencatat aktor, alasan, Departure asal/tujuan, dan waktu.
- Pilihan RESCHEDULE pada resolution pembatalan Departure oleh NUN tetap melalui alur operator tersendiri dan tidak tunduk pada batas H-7 untuk permintaan pelanggan, tetapi menggunakan batas satu pemindahan total per Booking yang sama. Jika batas telah digunakan, resolution operator hanya dapat memilih FULL_REFUND.

#### 4.6 Operations dan Departure History



 > Kontrak roster kru saat ini: Operations memiliki roster kru sederhana yang dibatasi pada Departure sesuai [Spesifikasi Roster Kru Departure Sederhana](./SystemArchitecture.md). Tidak diperlukan Scheduling overlap port, katalog CrewRole, lifecycle rencana, atau handoff TripExecution. CrewProfile tetap terpisah dari identitas User; penulisan tabel lintas modul secara langsung tidak diizinkan.

 > Kontrak cakupan operasional PRE_TRIP saat ini: tidak ada persistence operasional PRE_TRIP atau gerbang readiness. Panduan peserta merupakan konten editorial CMS yang sudah tersedia; koordinasi offline tetap menjadi proses NUN.

Operations membaca BookingParticipant melalui ManifestParticipantQuery yang hanya mengembalikan Booking CONFIRMED, CapacityAllocation ACTIVE yang cocok dengan `Booking.departure_id`, dan BookingParticipant ACTIVE; Booking PENDING_PAYMENT/CANCELLED/EXPIRED, participant CANCELLED/FORFEITED, atau allocation RELEASED tidak masuk manifest aktif. Manifest adalah read model dari Booking dan Scheduling, bukan salinan attendance. NUN mengonfirmasi kehadiran dan mengoordinasikan peserta secara personal melalui kanal operasional seperti WhatsApp.

TripExecution completion adalah orchestrasi Operations: Operations menulis TripExecution, memanggil `Scheduling.CompleteDeparture` untuk status Departure, dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED yang memiliki allocation ACTIVE; Booking menulis BookingStatusHistory. Semua command ports berbagi transaction context. Abort memanggil `Scheduling.AbortDeparture` tetapi tidak mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar workflow Core; Core hanya mencatat lifecycle ABORTED dan Departure History. Operations tidak menulis tabel Booking atau Scheduling secara langsung.

Departure History dimiliki Operations dan difinalisasi melalui Admin use case terpisah setelah Departure terminal (dan operator-cancellation event CLOSED). Snapshot membaca data Booking, Scheduling, dan Crew melalui query ports; Operations hanya menulis tabel History miliknya. Snapshot bukan status kehadiran fisik.

#### 4.7 Pembacaan Finance dan rekonsiliasi

Finance membaca fakta Booking, PaymentTransaction, PaymentException queue/application/resolution, RefundPayout, RefundPayoutException VERIFIED, dan Outbox melalui query contract/read model yang eksplisit. `PaymentExceptionResolution RETURN_FUNDS` finalized adalah canonical exception-return cash-out source terpisah dari successful RefundPayout; `RefundPayoutException VERIFIED` adalah exceptional refund cash-out source terpisah. Finance menulis Expense, FinanceAdjustment, ReconciliationRecord, dan ReconciliationReversal. ReconciliationReversal hanya melakukan full unmatch append-only, memakai source/original-match lock, alasan/bukti/idempotency/AuditEvent, tidak membebaskan statement-line identity, dan menghitung ulang net source ceiling tanpa mengubah data sumber Payment/Booking. SYSTEM_IMPORT berjalan hanya melalui internal workload command dengan provenance batch/row/hash/workload dan idempotency wajib.


### 5. Batas transaksi dan kepemilikan urutan lock

Batas transaksi kanonis, urutan lock, isolation, concurrency, retry, dan rollback dimiliki [Spesifikasi Transaksi dokumen domain terkait](../domain/DomainModel.md). Lampiran ini hanya menetapkan application port dan orkestrasi lintas modul; tidak boleh menerbitkan daftar lock order kedua. Orkestrasi baru yang mengubah kepemilikan lock harus memperbarui dokumen domain terkait terlebih dahulu dan menambahkan acceptance pada D10.
### 6. Envelope event Outbox

Event name berikut adalah konvensi rancangan, bukan bukti event telah diproduksi:

| Jenis event | Pemilik | Diterbitkan setelah |
|---|---|---|
| `cms.content.published.v1` | CMS Page/SiteConfiguration | Commit revision Page atau SiteConfiguration yang dipublikasikan. |
| `cms.content.unpublished.v1` | CMS Page/SiteConfiguration | Owner berubah ke UNPUBLISHED sementara published revision dan histori tetap dipertahankan. |
| `cms.team_member.published.v1` | CMS Team Profile | Commit published pointer TeamMemberProfile. |
| `cms.team_member.unpublished.v1` | CMS Team Profile | Aggregate berubah menjadi INACTIVE. |
| `cms.team_member.archived.v1` | CMS Team Profile | Aggregate berubah menjadi ARCHIVED. |
| `cms.team_member.reordered.v1` | CMS Team Profile | Commit perubahan sortOrder/generasi direktori. |
| `media.asset.upload_authorized.v1` | Media | CMS/Catalog membuat upload intent privat yang diotorisasi server; MediaAsset, IdempotencyRecord, AuditEvent, dan Outbox di-commit atomik sebelum create-only upload capability diterbitkan. |
| `media.asset.cleanup_candidate.requested.v1` | Media | Penerbitan upload target gagal setelah intent di-commit; consumer memuat ulang intent yang telah dicabut dan memeriksa tidak adanya reference/Legal Hold sebelum reservasi cleanup. Event ini belum merupakan reservasi orphan-delete. |
| `media.asset.scan_requested.v1` | Media | Penyelesaian upload terverifikasi mengikat exact object version, mengubah UploadIntent AUTHORIZED→UPLOADED, dan memasukkan Outbox secara atomik; consumer memuat ulang metadata otoritatif dan hanya memindai versi yang telah dipin. |
| `media.asset.scan_state_changed.v1` | Media | Scanner terautentikasi meng-commit transisi terminal scan state beserta provenance. |
| `media.asset.public_delivery_approved.v1` | Media | Command MakeMediaPublic yang berizin meng-commit PRIVATE→PUBLIC atau mengosongkan `public_delivery_blocked_at` setelah pemeriksaan purpose/CLEAN/owner-association; AuditEvent dan Outbox di-commit atomik. |
| `finance.evidence.archive.requested.v1` | Finance/Retention — future target | Future target only; tidak diproduksi pada NUN V1. Jika scope disetujui kelak, reservasi Finance archive dan snapshot typed source-map lengkap di-commit sebelum tahap worker copy terpisah. |
| `finance.evidence.original_delete.requested.v1` | Finance/Retention — future target | Future target only; tidak diproduksi pada NUN V1. Jika scope disetujui kelak, event hanya diterbitkan setelah generasi FinanceEvidenceArchive immutable berstatus VERIFIED dan pemetaan source lengkap; penghapusan tetap tahap worker terpisah. |
| `media.asset.orphan_cleanup.requested.v1` | Media | Reservasi orphan-cleanup dan Outbox di-commit atomik untuk object EXPIRED/REVOKED tanpa reference dan tanpa Legal Hold. |
| `catalog.product.published.v1` | Catalog | Commit revision Product yang dipublikasikan. |
| `booking.created.v1` | Booking | Commit Booking, capacity, dan obligation. |
| `booking.cancelled.v1` | Booking | Commit keputusan cancellation. |
| `booking.rescheduled.v1` | Booking | Commit pemindahan Departure/CapacityAllocation. |
| `payment.transaction.recognized.v1` | Payment | Commit PaymentTransaction yang diakui. |
| `refund.payout.succeeded.v1` | Payment | Commit record payout yang berhasil. |
| `departure.cancelled.v1` | Scheduling | Commit pembatalan/resolusi oleh operator. |
| `trip.execution.completed.v1` | Operations | Commit penyelesaian TripExecution. |

Envelope minimum:

```json
{
  "eventId": "uuid",
  "eventType": "booking.created.v1",
  "schemaVersion": 1,
  "aggregateType": "BOOKING",
  "aggregateId": "uuid",
  "occurredAt": "2026-12-05T18:00:00.000Z",
  "correlationId": "opaque-request-id",
  "causationId": "optional-event-or-command-id",
  "payload": {
    "bookingReference": "BK-2027-000001"
  }
}
```

Payload wajib minimal dan versioned. Jangan memasukkan password, session token, MFA/recovery secret, full NIK, evidence binary, payment proof, atau participant PII yang tidak dibutuhkan consumer. Consumer mengambil detail melalui owner query contract dengan workload authorization.

### 7. Delivery, retry, dan kebijakan kegagalan

| Kondisi | Perilaku |
|---|---|
| Rollback transaksi sumber | Baris Outbox tidak dibuat; tidak ada delivery. |
| Commit transaksi sumber | Baris Outbox siap diproses. |
| Worker gagal setelah claim | Lease expiry memungkinkan claim ulang. |
| Provider timeout/5xx | Retry menggunakan exponential backoff berbatas dan jitter. |
| Provider 4xx permanen | Tandai gagal atau dead-letter sesuai taxonomy; kirim alert untuk pemeriksaan manual. |
| Delivery event duplikat | Consumer/provider harus idempotent berdasarkan eventId/deduplication key. |
| Versi schema consumer tidak dikenal | Tolak dengan aman, dead-letter/alert; jangan menafsirkan payload secara spekulatif. |
| Delivery gagal setelah Booking/payment commit | State sumber tetap commit; retry tidak mengubah sumber kebenaran. |
| Pesan poison | Dead-letter dan alert; replay hanya melalui operasi terkontrol. |

Semantik delivery adalah **at-least-once**, bukan exactly-once. NotificationDelivery dan NotificationDeliveryAttempt menyimpan state/attempt; setiap retry tidak menghapus histori.

### 8. Kontrak error dan retry

- Penolakan validasi/bisnis: tidak di-retry otomatis.
- Penolakan permission/resource scope: tidak di-retry.
- Idempotency key dan payload yang sama mengembalikan hasil awal; key yang sama dengan payload berbeda menghasilkan conflict.
- Unique violation: interpretasikan sesuai constraint bisnis; jangan retry tanpa analisis.
- Deadlock/serialization failure: retry seluruh use case secara terbatas dengan jitter bila operasi idempotent.
- Kegagalan provider: retry melalui Outbox worker, bukan pada request transaksi sumber.
- Kegagalan AuditEvent pada operasi fail-closed: rollback operasi sensitif.
- Kegagalan pemindaian Media: asset tetap tidak dapat dipublikasikan; tidak ada fallback ke public URL.


### 9. Kepemilikan observability

Korelasi lintas request/event, structured logging, metrics, tracing, redaction, alerting, dan incident response dimiliki dokumen domain terkait. Lampiran ini tidak menetapkan standar observability kedua; application interface hanya meneruskan correlation/request context yang diwajibkan kontrak dokumen domain terkait.

### 10. Kepemilikan acceptance integrasi

Pengujian rollback lintas modul, transaction context, concurrency, Outbox delivery, provider failure, authorization-negative, dan event redaction dimiliki D10. Lampiran ini hanya menunjukkan batas interaksi yang harus diuji; tidak memelihara katalog test kedua.

### 11. Kepemilikan dependency dan aktivasi

Kepemilikan modul dan arah dependency ditetapkan oleh [Arsitektur Sistem Backend dokumen domain terkait](./SystemArchitecture.md). Dependency workflow bisnis dimiliki dokumen domain terkait/dokumen domain terkait; capability/status API dimiliki dokumen domain terkait; security gate dimiliki dokumen domain terkait; aktivasi provider/worker/environment dimiliki dokumen domain terkait; acceptance dan release gate dimiliki D10. Lampiran ini hanya menetapkan application port dan perilaku orkestrasi, bukan daftar readiness atau tracker implementasi kedua.
### 12. Kepemilikan lifecycle MediaAsset

Purpose MediaAsset, upload/claim, scan, delivery, cleanup, retention, Legal Hold, Finance archive, lock order, dan lifecycle worker/Outbox ditetapkan oleh [Media Runtime dokumen domain terkait](../runtime/RuntimeOperations.md), sedangkan constraint physical purpose/association/DDL dimiliki dokumen domain terkait. Lampiran ini tidak menggandakan API atau tahapan worker Media; domain lintas modul menggunakan typed Media application port yang dijelaskan pada dokumen domain terkait.

## Katalog Use Case Backend

> Katalog use case backend V1. ID pada dokumen ini menjadi referensi stabil lintas API, authorization, traceability, dan test. Nama application service adalah tanggung jawab arsitektur target; kontrak use case tidak menjadi bukti implementasi. Keputusan bisnis NUN yang telah dikonfirmasi mengikuti Register Keputusan Bisnis.

### 1. Cara membaca

Setiap use case mencatat aktor, prasyarat, hasil, invariant/transaksi, permission, dan pengujian minimum. Detail payload mengikuti [Kontrak API V1](../api/APIContracts.md); urutan lock dan rollback mengikuti [Spesifikasi Transaksi](../domain/DomainModel.md); status mengikuti [Katalog Lifecycle](../domain/DomainModel.md).

- **Public**: pengunjung/pemesan tanpa akun pelanggan.
- **Admin**: staf dengan session aktif dan permission backend.
- **System**: worker terautentikasi melalui mekanisme workload/service identity.
- **Provider**: sistem eksternal, hanya bila integrasi provider benar-benar diaktifkan.
- Permission selalu diperiksa server-side. Role adalah konfigurasi pemetaan permission, bukan aturan domain.
- Nama service di kolom tanggung jawab adalah nama konseptual yang boleh disesuaikan saat implementasi; kontrak ownership dan perilaku tidak boleh hilang.
- IAM-012 (self-service password reset) serta invitation lifecycle terkait mensyaratkan encrypted outbox delivery, CSRF/session binding untuk mutasi Admin, dan PostgreSQL concurrency/rollback tests. IAM-011 First Owner bootstrap adalah deployment command terpisah dan bukan endpoint public/Admin; eksekusi production mengikuti prosedur deployment satu kali.

### 2. API bootstrap, Health, dan Database

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| CORE-001 | Bootstrap API | System; konfigurasi valid | Composition root memuat feature modules, config, request context, validation, exception mapping | Fail-fast untuk konfigurasi wajib; tidak membuka secret pada error | Missing config, invalid config, request ID, DTO whitelist, safe error |
| CORE-002 | Liveness | Public/monitor; proses hidup | Mengembalikan status proses tanpa dependency check | Tidak gagal hanya karena database down | Liveness tetap sukses saat DB unavailable |
| CORE-003 | Readiness | Monitor; API berjalan | Memeriksa dependency kritis yang diperlukan untuk melayani request | Tidak membocorkan host/credential/query | DB down menghasilkan not-ready; DB pulih menghasilkan ready |
| CORE-004 | Apply schema migration | Deployment identity | Migration runner menerapkan perubahan schema | Migration terurut; tidak ada drift Prisma/DDL/catalog | Clean deploy, upgrade dari baseline, catalog assertion |
| CORE-005 | Close database connection | System; shutdown | Menutup Prisma pool dengan graceful shutdown | Tidak menerima pekerjaan baru saat shutdown | Shutdown menutup koneksi dan tidak meninggalkan worker aktif |

### 3. Identitas dan Akses

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| IAM-001 | Login password | Admin; akun ACTIVE | Verifikasi credential, audit outcome, buat session atau MFA challenge | Session token hanya cookie; DB menyimpan hash; MFA-enabled tidak memperoleh full session sebelum challenge selesai | Valid/invalid password, disabled user, enumeration resistance, audit |
| IAM-002 | Complete MFA login | Admin; MFA_PENDING challenge valid | Verifikasi TOTP dan aktifkan session | Challenge expiry pendek; counter TOTP dikonsumsi atomik; replay/parallel replay ditolak | Expired challenge, valid/invalid code, replay, race |
| IAM-003 | Login recovery | Admin; MFA_PENDING challenge valid | Verifikasi dan konsumsi satu recovery code | Recovery code hash-only, single-use atomik, audit tanpa secret | Valid/invalid/reused code, concurrent consumption |
| IAM-004 | Logout | Admin; session aktif atau cookie opsional | Revoke session dan clear cookie | Idempoten; session revoked tidak dapat dipakai ulang | Logout dua kali, revoked session rejected |
| IAM-005 | Read current identity | Admin; session valid | Profil minimal, effective permissions, MFA status aman | Tidak mengembalikan token, hash, secret, atau PII yang tidak perlu | Permission list, revoked/expired session, response redaction |
| IAM-006 | Enroll MFA | Admin; authenticated full session; current-user self scope | Buat enrollment pending dan tampilkan secret/URI satu kali | Secret terenkripsi; belum aktif sebelum verifikasi | Secret tidak tersimpan plaintext, pending credential tidak aktif sebelum verifikasi dan diganti secara aman saat enrollment baru dimulai, audit |
| IAM-007 | Verify MFA enrollment | Admin; authenticated full session; current-user self scope; enrollment pending | Aktifkan credential dan keluarkan recovery codes sekali | TOTP replay protection; revoke session lain sesuai security policy | Valid/invalid code, repeated code, session revocation, recovery disclosure once |
| IAM-008 | Rotate recovery codes | Admin; authenticated full session; current-user self scope; fresh TOTP step-up | Buat set baru dan invalidasi semua code lama | Atomic replacement; hanya hash tersimpan | Old codes invalid, new codes single-use, race |
| IAM-009 | MFA credential revoke/replace (deferred policy gate) | ZiroCraft security policy owner; bukan operasi Admin V1 | Tidak ada endpoint V1; setiap workflow masa depan harus mengikuti policy IAM-019 | Current-user recovery-code rotation (IAM-008) bukan credential revoke/replace; Admin-assisted reset tetap diblokir sampai independent identity verification, dual control, notification, session revocation, dan forced re-enrollment disetujui | See D10 IAM acceptance; no unauthorized endpoint/bypass |
| IAM-010 | Revoke sessions | Admin/system; alasan sah | Revoke satu atau seluruh session user | Suspend/disable/credential compromise mencabut semua session termasuk MFA_PENDING; revoke-all atomik/idempoten | Revoke-all race, old cookie denied, pending challenge denied |
| IAM-011 | First Owner bootstrap | Authorized ZiroCraft deployment identity only | One-time deployment command creates INVITED User, fixed Owner grant, invitation, and BOOTSTRAP AuditEvent | No HTTP bootstrap endpoint/default credential; installation lock + operation reference; role from versioned catalog; acceptance sets password and activates account; privileged access blocked until TOTP enrollment verified | Empty/non-empty install, unauthorized actor, duplicate/concurrent bootstrap, idempotency conflict, invitation expiry/replay, audit rollback |
| IAM-012 | Password reset | ACTIVE User; verified email | Self-service reset request and token confirmation | Generic response; hash-only 15-minute single-use token; reset + revoke all sessions + AuditEvent atomic; MFA unchanged; no auto-login | Enumeration, token expiry/replay, wrong account, rate limit, concurrent confirm, session revoke, audit rollback |
| IAM-020 | Change own password | ACTIVE User; full session | Verify current password and set new password | Same-session TOTP step-up when MFA enabled; revoke all sessions and clear cookie; no Admin target-user password mutation | Wrong current password, missing/stale step-up, password policy, concurrent change, session revocation, audit |
| IAM-021 | Last privileged operator recovery | ZiroCraft break-glass deployment operators; two-person approval | Controlled recovery runbook only; no API endpoint | Independent installation-owner verification, time-bound scoped deployment identity, BOOTSTRAP audit, forced MFA re-enrollment, post-event review; denied if verification fails | Single-operator attempt denied, invalid approval, expired authorization, duplicate operation, audit integrity, no bypass |
| IAM-022 | Read staff directory | Admin; `identity.user.read` | Mengembalikan daftar staf dengan filter/pagination allowlist dan field minimum | Tidak menampilkan credential, session secret, MFA/recovery secret, invitation/reset token, atau PII yang tidak diperlukan; User status tetap terlihat sesuai permission | Missing permission, invalid filter, pagination bounds, response redaction, lifecycle status visibility |
| IAM-013 | Manage staff lifecycle | Admin; `identity.user.manage` | Suspend, reactivate SUSPENDED, disable terminal; activation hanya melalui invitation accept | Suspend/disable + revoke all sessions + AuditEvent satu transaksi; reactivation tidak memulihkan session; self-suspend/self-disable denied; histori dipertahankan | Transition matrix, stale session/MFA_PENDING, effective permission recomputation on next request, audit rollback, concurrency |
| IAM-019 | Admin-assisted MFA recovery policy gate | ZiroCraft security operator; independent identity verification required | Future workflow only; no V1 endpoint until security policy is approved | Separate from self-service recovery rotation; define identity verification, dual control decision, out-of-band notice, session revoke, one-time re-enrollment; no MFA bypass/default secret | Unauthorized reset denied; no secret disclosure; all sessions revoked; audit; re-enrollment expiry |
| IAM-014 | Manage role grants | Admin; `identity.role.manage` + fresh step-up | Grant/revoke role yang sudah ada untuk user lain melalui delegation allowlist | Role catalog/permission map deployment-managed; seluruh permission role target berada dalam delegation ceiling actor; self-target denied; reason + Idempotency-Key; `user_roles` current-state dan AuditEvent append-only atomik; revoke efektif pada request berikutnya | Delegation boundary, self-grant, indirect escalation, protected system role/catalog, duplicate/concurrent grant, revoke effectiveness on next request, audit rollback |
| IAM-015 | Authorize resource action | Admin; session valid | Guard/application policy mengevaluasi permission dan scope resource | Deny-by-default; UI visibility bukan kontrol keamanan | Negative permission, cross-resource, cross-domain access denied |

### 4. CMS dan Media

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| CMS-001 | Create content draft | Admin; cms create permission | Buat owner dan revision draft dengan template tetap | Slug unik; template/field allowlist; belum public | Duplicate slug, invalid template, public isolation |
| CMS-002 | Edit draft revision | Admin; cms update permission; expected revision | Buat/update draft revision | Optimistic concurrency; edit draft tidak mengubah published snapshot | Stale revision conflict, draft/public separation |
| CMS-003 | Preview content | Admin; preview permission | Render revision tertentu untuk preview terautentikasi | Preview tidak dapat diakses public/cached public | Unauthorized preview, no public leak |
| CMS-004 | Publish revision | Admin; publish permission; step-up bila policy mensyaratkan | Promote revision menjadi public revision | Atomic expected-revision check; audit; cache invalidation/outbox | Concurrent publish, wrong revision, audit failure |
| CMS-005 | Unpublish content | Admin; publish permission | Hentikan public exposure tanpa menghapus history | Published revision tetap historis; invalidasi cache | Unpublish visibility, history retained |
| CMS-006 | Manage site configuration/navigation/FAQ | Admin; resource permission | Kelola structured records dan revisions | Public API hanya membaca published state | Draft isolation, publish, ordering constraints |
| CMS-007 | Create media upload intent | Admin; media upload permission | Buat metadata upload dan target quarantine | Validasi size/type/checksum; private storage | Invalid type/size, unauthorized upload |
| CMS-008 | Complete and scan media | Admin/system scanner | Verifikasi upload dan catat scan result | Media PENDING_SCAN tidak dapat dipublikasikan; scanner callback terautentikasi | Spoofed callback, scan failure, malware rejection |
| CMS-009 | Attach/detach media | Admin; resource update permission | Kaitkan media ke revision/owner | Ownership check; historical revision tidak rusak | Cross-owner attach denied, historical reference retained |
| CMS-010 | Read published public content | Public | Ambil published snapshot untuk website | Draft, preview, private media dan PII tidak pernah keluar | Draft non-disclosure, slug redirect, cache invalidation |
| CMS-011 | Process media scan | System scanner worker | Set scan result dan emit event | Authenticated workload; error tidak pernah dianggap CLEAN | Spoofed callback, malware rejection, retry/idempotency |
| CMS-012 | Manage gallery source records | Admin; cms.gallery.manage | Kelola GalleryAlbum/GalleryItem source records | Gallery bukan standalone public owner; media harus di-attach ke published revision | Cross-owner attach denied, no standalone public gallery |
| CMS-013 | Rename static Page slug | Admin; cms.page.update | Update slug dan buat SlugRedirect atomik | Reject collision/cycle; edit content tidak otomatis rename | Redirect old slug, cycle prevention, concurrent rename |
| CMS-014 | Manage team member profile draft | Admin; cms.team_member.create/update | Membuat dan mengubah profil tim/pemandu terstruktur beserta revision draft | Slug unik; category allowlist; optimistic concurrency; bukan CrewProfile/User | Duplicate slug, stale revision, field validation, public isolation |
| CMS-015 | Publish/unpublish/archive team member profile | Admin; cms.team_member.publish/archive | Mempublikasikan atau menghentikan paparan profil dan mempertahankan histori | Expected revision; media CMS_CONTENT CLEAN/PUBLIC + latch NULL; audit/cache invalidation | Concurrent publish, draft leak, media rejection, unpublish visibility |
| CMS-016 | Reorder team member profiles | Admin; cms.team_member.reorder | Menyimpan urutan profil aktif/published | Scope instalasi; idempotent; tidak mengubah isi revision | Duplicate/missing IDs, stale version, order persistence |
| CMS-017 | Read public team directory/profile | Public | Menyajikan daftar, filter kategori, ringkasan editorial, dan detail profil published | No draft/PII; hanya published/active; rating/statistik editorial bukan agregasi otomatis | Category filter, slug lookup, hidden empty fields, cache invalidation |
| CMS-018 | Open WhatsApp Private Trip consultation | Public browser | Menggunakan `cta.whatsappUrl` dari API detail profil yang dibentuk server dengan kontak resmi dan template bahasa NUN; pesan menyebut nama anggota tim terpilih (tanpa jabatan) serta meminta tujuan/gunung, tanggal rencana, jumlah peserta, dan durasi | Tidak membuat Booking/PrivateTripRequest/Offer/payment/capacity/assignment; nomor resmi dari konfigurasi; nama diambil dari profil aktif | URL encoding, missing official contact, no booking side effect, correct profile identity, template copy |
| CMS-019 | Approve CMS media public delivery | Admin; `cms.media.manage` + fresh step-up | Explicitly promote CMS_CONTENT media PRIVATE→PUBLIC and clear `public_delivery_blocked_at` at asset level across valid same-purpose associations through `/admin/cms/media/{mediaAssetId}/make-public` | Reason, expectedUpdatedAt, Idempotency-Key, CLEAN, valid CMS owner association; update updated_at, AuditEvent + OutboxMessage atomik; public delivery still requires published revision/usage role; no upload visibility input | MEDIA-PUBLIC-001..006 |

### 5. Katalog Destinasi dan Pricing

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| CAT-001 | Create/edit destination | Admin; catalog destination permission | Kelola destination draft dan revision | Slug unik; public hanya published | Duplicate slug, draft isolation |
| CAT-002 | Create/edit travel product | Admin; product create/update | Kelola product, format/category, requirements, facilities, safety notices, media | One Day Trip adalah satu-satunya nama resmi format perjalanan satu hari; Open/Private adalah model partisipasi | Invalid relation, duplicate slug, scope validation |
| CAT-003 | Publish catalog revision | Admin; product publish | Publikasikan snapshot katalog | Expected revision, media CLEAN/PUBLIC + latch NULL + published association, immutable transaction snapshots, audit | Concurrent publish, old booking unchanged |
| CAT-004 | Manage package slots | Admin; pricing package permission | Kelola slot A/B/C per product | Maksimum tiga; A/B/C tidak menyiratkan tier/harga; inactive tidak dapat dipesan | Unique slot, max-three, inactive rejection |
| CAT-005 | Manage package inclusions | Admin; package permission | Kelola inclusion package-specific | Inclusion bukan add-on; snapshot saat Booking | Inclusion snapshot, package edit isolation |
| CAT-006 | Manage add-ons | Admin; pricing permission | Kelola add-on yang melekat pada trip | Tidak menjadi merchandise/rental standalone | Invalid add-on product link, inactive add-on rejection |
| CAT-007 | Mengonfigurasi harga Meeting Point | Admin; pricing permission | Menyimpan konfigurasi penyesuaian tanpa mengarang semantik bisnis | Jika penyesuaian non-nol digunakan, NUN menetapkan nilai serta dasar per peserta/per Booking; jika tidak, gunakan nol | Decimal precision, snapshot konfigurasi, tidak ada interpretasi hardcoded |
| CAT-008 | Calculate quotation/price snapshot | Public/Admin through authorized use case | Hitung total dari master published dan pilihan valid | Backend authoritative; decimal currency; snapshot immutable | Price tampering, currency precision, stale catalog |
| CAT-009 | Manage itinerary variants | Admin; catalog permission | Buat itinerary variant, days, items dan compatibility mapping | Explicit product/package/Meeting Point compatibility; tidak ada implicit wildcard | Incompatible mapping rejected, snapshot stability |
| CAT-010 | Read public catalog | Public | Return published destinations/products/packages/itinerary | Tidak membaca draft relations atau unpublished package | Public isolation, package visibility, media access |
| CAT-011 | Approve Catalog media public delivery | Admin; `catalog.product.media.manage` + fresh step-up | Explicitly promote CATALOG_CONTENT media PRIVATE→PUBLIC and clear `public_delivery_blocked_at` at asset level across valid same-purpose associations through `/admin/catalog/media/{mediaAssetId}/make-public` | Reason, expectedUpdatedAt, Idempotency-Key, CLEAN, valid Catalog owner association; update updated_at, AuditEvent + OutboxMessage atomik; public delivery still requires published TravelProductRevision/usage role; no upload visibility input | MEDIA-PUBLIC-001..006 |

### 6. Scheduling, Departure, dan Capacity

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| SCH-001 | Create/update Departure | Admin; scheduling permission | Kelola schedule, status, capacity configuration | Valid product/time/state; perubahan dibatasi saat allocation aktif | Invalid transition, protected fields |
| SCH-002 | Configure Departure Meeting Points | Admin; scheduling permission | Map Meeting Point ke Departure | Open Trip pilihan berasal dari mapping Departure; Private Trip dari accepted Offer snapshot | Unavailable Meeting Point rejected |
| SCH-003 | Query availability | Public | Hitung availability dari allocation ledger | Availability bukan sumber kebenaran untuk create; transaksi tetap revalidasi | Concurrent availability stale safely handled |
| SCH-004 | Allocate Open Trip capacity | Booking application service | Reserve participant units | Atomic, idempotent, no oversell | Last-seat race, duplicate key, rollback |
| SCH-005 | Allocate Private Trip capacity | Private Trip conversion | Reserve GROUP units | participant_count terpisah dari capacity unit | Concurrent acceptance, group limit |
| SCH-006 | Release capacity | Booking/Scheduling authorized workflow | Release allocation berdasarkan keputusan lifecycle/policy | Idempoten; tidak otomatis dipicu oleh refund/DP forfeiture | Double release, policy branch |
| SCH-007 | Reconcile capacity | System/Admin with operational permission | Bandingkan counter dan allocation ledger | Repair hanya lewat controlled reconciliation dengan audit | Drift detection, concurrent mutation |
| SCH-008 | Cancel Departure by operator | Admin; scheduling cancellation permission | Scheduling menulis Departure/cancellation event/resolution dan CapacityAllocation miliknya; memanggil Booking.CancelByOperator/Booking.Reschedule serta Payment.CreateOperatorRefunds melalui command ports | Booker choice dicatat Admin; no customer account/public endpoint; FULL_REFUND/RESCHEDULE sesuai policy; Payment payout async via Outbox/event; tidak ada cross-module table write | Race dengan checkout/payment/start, duplicate resolution, payout completion event, target capacity |
| SCH-009 | Complete/abort Departure after TripExecution | Internal command port; dipanggil Operations.CompleteExecution/AbortExecution | Scheduling mengubah Departure menjadi COMPLETED/ABORTED sesuai TripExecution terminal | Scheduling satu-satunya writer Departure; status command harus berbagi transaction context dan mengikuti lock order; abort tidak membuat Booking/payment remedy otomatis | Start-vs-cancel race, wrong execution state, duplicate terminal command, module boundary |
| SCH-010 | Complete operator-cancellation resolution after refunds | Internal event consumer; `refund.payout.succeeded.v1` | Scheduling membaca status seluruh Refund melalui Payment query port dan mengubah resolution menjadi COMPLETED hanya setelah semua Refund PAID | Idempoten; partial/failed payout mempertahankan PROCESSING; tidak ada direct read/write tabel Payment | Duplicate event, out-of-order delivery, refund lain masih PROCESSING |


### 7. Booking dan Private Trip

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| BKG-001 | Membuat Booking Open Trip | Publik; product/Departure/package valid | Membuat Booking, record BookingParticipant dari checkout `participants[]`, snapshot, alokasi kapasitas, dan payment obligation | Satu product + satu Departure + `participantCount` + add-on perjalanan; atomik/idempoten | Race kursi terakhir, request duplikat, rollback |
| BKG-002 | Memvalidasi dan menyimpan form checkout peserta | Checkout publik; pembuatan Booking | Memvalidasi `participants[]` dan membuat satu BookingParticipant per orang dalam transaksi Booking | Satu form per peserta; seluruh field wajib lengkap termasuk NIK 16 digit; satu attestation tingkat Booker; tidak ada konfirmasi individual/token/link/OTP atau upload KTP | Ketidakcocokan jumlah, field wajib hilang, submission/idempotency duplikat, redaksi/enkripsi PII |
| BKG-003 | Membaca ringkasan Booking | Publik; cookie akses Booker yang valid | Mengembalikan ringkasan Booking minimum | Reference saja bukan otorisasi; tidak ada PII peserta yang tidak diperlukan | Cookie tidak valid/kedaluwarsa, enumeration, scope |
| BKG-004 | Membuat Private Trip Request dan grant akses | Publik | Menyimpan Request dan menerbitkan cookie `PublicPrivateTripRequestAccessGrant` | Request bukan Booking; grant hash-only, scope satu Request, maksimum 180 hari, tidak ada akun/OTP/link pelanggan | Idempotency duplikat, grant tidak bocor ke JSON/URL/log, revoke dan expiry |
| BKG-015 | Membaca Request/Offer Private Trip | Publik; cookie request-scoped valid | Membaca ringkasan Request dan Offer SENT yang customer-facing | Locator bukan credential; cookie wajib; tidak ada enumeration atau internal notes | Cookie hilang/expired/revoked, akses lintas Request, enumeration, Offer revision salah |
| BKG-016 | Menutup atau membatalkan Private Trip Request | Admin; `booking.private_trip.close` + fresh MFA step-up | Mengubah Request ke `CANCELLED` atau `CLOSED` sesuai transisi lifecycle; mencabut seluruh grant aktif dan mengubah seluruh Offer DRAFT/SENT menjadi WITHDRAWN | Reason, `expectedUpdatedAt`, Idempotency-Key, parent Request → grant → Offer lock; AuditEvent atomik; tidak membuat/mengubah Booking, Departure, PaymentObligation, atau CapacityAllocation | Target status/transisi invalid, grant revoke rollback, acceptance-vs-close race, replay, audit failure |
| BKG-005 | Membuat/merevisi/mengirim/menarik Private Trip Offer | Admin; permission Private Trip Offer | Membuat snapshot/revision atau menarik Offer DRAFT/SENT menjadi WITHDRAWN | SENT bersifat immutable; penarikan hanya mengubah lifecycle, tidak mengedit snapshot; perubahan material membuat revision baru | Revision, withdraw-vs-accept race, pengiriman data usang, audit |
| BKG-006 | Menerima Private Trip Offer | Penerima; request-scoped access terverifikasi dan checkout context untuk Offer yang sama | Mengubah Offer yang diterima menjadi Departure, Booking, allocation GROUP, dan payment obligation secara atomik | Satu Offer diterima per Request; satu Booking per Offer; urutan lock kanonis | Penerimaan bersamaan, replay, rollback pada setiap tahap |
| BKG-007 | Menolak/mengakhiri Offer | Penerima/sistem | Memperbarui lifecycle dan mempertahankan riwayat | Expiry/penolakan tidak boleh membuat Booking atau kapasitas | Penerimaan bersamaan dengan expiry |
| BKG-008 | Mencatat permintaan pembatalan Booking dari pelanggan | Admin; booking cancellation permission | Admin mencatat permintaan yang diterima melalui kanal resmi NUN | Tidak ada formulir/endpoint pembatalan publik; pencatatan tidak otomatis membatalkan Booking/melepas kapasitas/membuat Refund | Duplicate active request, invalid Booking scope, audit actor/time |
| BKG-009 | Meninjau permintaan pembatalan | Admin; permission review | Menyetujui/menolak untuk peserta terkait dengan aktor, alasan, dan snapshot policy | Hanya peserta target berubah state; peserta lain tetap aktif; jika seluruh peserta menjadi terminal, Booking.status tidak berubah otomatis; keputusan kapasitas dan refund tetap terpisah | Review bersamaan, keputusan duplikat, audit |
| BKG-010 | Mengakhiri Booking yang tidak dibayar | System worker | Menerapkan expiry transaksi provider untuk tahap `FULL`/`DEPOSIT`/`BALANCE` dan forfeiture peserta H-3 | Expiry mengikuti konfigurasi/response provider yang terverifikasi; tidak ada TTL lokal 15 menit dan tidak mengarang expiry bila provider tidak memberikannya. Setelah provider expiry dikonfirmasi melalui Get Status/callback dan tidak ada transaksi sukses sebelum expiry, Booking menjadi EXPIRED serta CapacityAllocation dilepas satu kali secara atomik. H-3 adalah deadline pelunasan peserta yang terpisah: peserta yang tidak melunasi paid-share sampai H-3 menjadi FORFEITED; slot dan seluruh paid-share peserta tersebut hangus tanpa refund, unpaid share tidak lagi ditagih, peserta lain tetap aktif bila kewajibannya terpenuhi. Callback terlambat direkonsiliasi memakai timestamp provider terautentikasi dan tidak mengaktifkan ulang Booking otomatis | Worker duplikat, provider tidak memberi expiry, provider status belum final, callback terlambat, H-3/provider expiry tertukar, alokasi peserta salah, tidak ada reaktivasi otomatis |
| BKG-011 | Menjadwalkan ulang Booking | Admin; pelanggan menyampaikan permintaan melalui kanal resmi | Booking mengubah pointer Departure miliknya dan memanggil Scheduling reserve/release CapacityAllocation command ports dalam transaction context yang sama | Booking tidak menulis tabel Scheduling; allocation source dipertahankan jika target gagal; status peserta CANCELLED/FORFEITED tidak direaktivasi dan capacity snapshot dipertahankan; CUSTOMER_REQUEST wajib Departure PUBLISHED + H-7; OPERATOR_CANCELLATION hanya event/resolution sah; one-time limit berlaku bersama | Race kursi terakhir, source-mode guard, rollback, module ownership |
| BKG-012 | Memfinalisasi snapshot Booking | Booking application service | Menyimpan snapshot harga, terms, itinerary, Meeting Point, dan policy | Perubahan data master tidak mengubah Booking yang sudah ada | Immutability snapshot |
| BKG-013 | Menerbitkan dan memvalidasi akses Booker setelah checkout | Public; checkout context valid untuk create/replay idempotent | Membuat/merotasi `PublicBookingAccessGrant` dan mengirim cookie host-only pada response Booking/Offer acceptance | Token 256-bit hanya disimpan sebagai hash; scope satu Booking; tidak membuka PII peserta; kehilangan cookie ditangani melalui kanal resmi NUN, bukan OTP/link | Cookie hilang/tidak cocok/expired/revoked, replay idempotent, dua request bersamaan, akses lintas Booking ditolak, cookie tidak masuk log |
| BKG-014 | Membaca Request/Offer Private Trip dan memverifikasi akses penerima | Publik; request-scoped context/access grant yang valid | Menampilkan status Request dan Offer yang ditujukan kepada Booker serta menerima/menolak Offer melalui website | `offerCode` hanya locator, bukan credential; tidak ada akun pelanggan, OTP, magic link, atau participant-intake link; Request-scoped grant mengikat akses pada satu Request; runtime cookie/public read/accept/decline dan E2E mengikuti kontrak dokumen domain terkait/dokumen domain terkait/D10 | Cookie/context tidak valid atau expired, akses lintas Request ditolak, Offer tidak sesuai Request, replay, enumeration, kehilangan cookie |

| BKG-017 | Menyelesaikan Booking setelah TripExecution normal | Internal command port; dipanggil Operations.CompleteExecution | Booking mengubah Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED dan menulis BookingStatusHistory | Hanya setelah TripExecution/Departure normal COMPLETED; Booking module satu-satunya writer Booking/history; idempoten dalam transaction context bersama | Booking di luar Departure, status terminal, duplicate completion, module boundary |
| BKG-018 | Membatalkan Booking akibat operator Departure cancellation | Internal command port; dipanggil Scheduling.OperatorCancellation | Booking mengubah status menjadi CANCELLED dan menulis BookingStatusHistory | Hanya untuk DepartureCancellationResolution FULL_REFUND yang valid; Booking tidak membuat Refund atau melepas CapacityAllocation | Duplicate command, Booking sudah terminal, audit actor/reason, module boundary |

### 8. Pembayaran dan Refund

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| PAY-001 | Membuat kewajiban pembayaran | Booking/konversi Private Trip | Membuat satu PaymentObligation agregat untuk total Booking dan payment plan | FULL 100%; DEPOSIT_AND_BALANCE satu pembayaran DP agregat tepat 50%, lalu satu pelunasan sebesar collectibleBalance peserta ACTIVE; peserta CANCELLED/FORFEITED dikeluarkan dari collectibleBalance, unpaid share CANCELLED tidak dialihkan ke peserta lain, dan paid-share CANCELLED mengikuti refund policy snapshot; transaksi provider tetap agregat; alokasi nominal internal per peserta dibuat dari snapshot harga dan tahap pembayaran | Nominal setiap tahap, pembulatan, obligation duplikat, total agregat, derivasi status agregat, pemisahan status Booking/Payment, konsistensi ledger alokasi per peserta |
| PAY-002 | Menerbitkan instruksi pembayaran Midtrans | Booking/payment application service | Membuat provider order/instruction per PaymentObligation stage dan menyimpan provider order reference, payment method, expiry, serta allowlisted immutable display snapshot untuk Booker | Server menentukan amount/currency/order; provider order reference unik; snapshot tidak menyimpan credential/raw payload/PII; instruksi bukan bukti dana diterima | Duplicate order, invalid provider response, instruction expiry, stale/replaced instruction, secret/raw payload leakage |
| PAY-003 | Mengirim bukti pembayaran manual | Publik; cookie akses Booking valid | Generic manual-payment extension untuk instalasi yang mengaktifkannya; membuat PaymentSubmission/evidence privat | Tidak digunakan/diaktifkan pada NUN V1 Midtrans; tidak ada upload bukti pelanggan atau PAYMENT_PROOF MediaAsset untuk pembayaran Midtrans | NUN V1: endpoint tidak tersedia; cross-installation purpose isolation |
| PAY-004 | Verifikasi manual PaymentSubmission | Admin; permission khusus + step-up | Generic manual-payment extension untuk instalasi yang mengaktifkannya | Tidak digunakan/diaktifkan pada NUN V1 Midtrans; transaksi pelanggan diakui dari provider event tervalidasi | NUN V1: endpoint/permission tidak tersedia; no manual override |
| PAY-005 | Memproses webhook Midtrans dan mengakui transaksi otomatis | Verified Midtrans provider workload identity | Memvalidasi callback/status provider, mengakui PaymentTransaction, membuat alokasi peserta, dan menerapkan transisi Booking yang sah | Signature/authenticity, provider order/reference, amount/currency/stage, provider timestamp, idempotency dan unique provider transaction reference; provider tidak dapat mengatur status Booking secara bebas | Signature tidak valid, replay/event duplikat, nominal/stage mismatch, callback terlambat, Booking expired, provider status tidak final |
| PAY-006 | Membuat record refund | Admin; payment.refund.create, atau internal Payment.CreateOperatorRefunds command port dari Scheduling | Payment membuat Refund per peserta, mengikat BookingCancellationRequest atau DepartureCancellationResolution, dan mencatat source transactions; payout tetap terpisah | Customer cancellation mengikuti immutable policy calculation snapshot H-14+ 100%, H-13..H-7 50%, H-6..H-0 0%; operator Departure cancellation mengembalikan 100% dana yang benar-benar diterima; source hanya dari paid-share peserta yang sama; zero/0% entitlement tidak membuat Refund/Payout/source reservation sintetis | Over ceiling, source lintas peserta, duplicate, resolution mismatch, payout tidak sukses |
| PAY-007 | Menyetujui/menolak refund | Admin; permission approval + step-up | Mencatat approve/reject terhadap nominal eligible yang dihitung server dari immutable policy snapshot | Admin hanya dapat approve nominal eligible secara penuh atau reject; tidak ada nominal discretionary; persetujuan bukan payout; urutan lock kanonis; payout satu kali sebesar approved_amount | Batas approval bersamaan, keputusan tanpa otorisasi |
| PAY-008 | Menjalankan/mencatat payout refund | Admin; payout permission + step-up | Mencatat payout attempt dan bukti/referensi payout sukses | Hanya payout sukses yang dihitung; satu payout sukses untuk setiap Refund yang disetujui sebesar approved_amount yang sama dengan nominal eligible policy; nilai 50% adalah policy-derived partial paid-share, bukan discretionary Admin partial approval; multiple successful payout tidak diaktifkan | Failed attempt tidak dihitung, bukti wajib, ceiling |
| PAY-009 | Merekonsiliasi fakta Payment/refund/exception-return | Admin/sistem; finance.reconciliation.read/create dan source scope | Membuat immutable match antara statement line dan tepat satu PaymentTransaction committed (inflow), RefundPayout sukses (refund outflow), RefundPayoutException VERIFIED (exceptional refund cash-out), atau PaymentExceptionResolution RETURN_FUNDS finalized (exception-return outflow); Admin wajib menyertakan reason/evidence reference; menghasilkan discrepancy untuk unmatched/mismatch | ReconciliationRecord bukan fakta uang; statement-line tuple unik/idempoten; cumulative match <= nominal typed source; no mutation of source state; no duplicate recognition | Statement line replay/dupe, payload conflict, wrong currency/source, failed payout/non-return resolution selected, partial/cumulative ceiling for all four source types, unmatched/mismatch, concurrent claim, reversal/re-match, unauthorized scope |
| PAY-010 | Mencatat dan menyelesaikan dana yang belum dapat diakui | Provider tepercaya/Admin rekonsiliasi | Mencatat PaymentException, menggabungkan receipt untuk memenuhi tahap, membuat return payout attempt, menandai attempt UNKNOWN saat hasil eksternal belum pasti, memfinalisasi SUCCEEDED/FAILED setelah verifikasi, atau menutup exception tanpa cash-out | Dana exception tidak membuat PaymentTransaction otomatis; aplikasi harus tepat nominal tahap dan Booking/kapasitas eligible; RETURN_FUNDS hanya menjadi cash-out setelah attempt sukses + proof intent terikat di-claim atomik; PENDING/UNKNOWN/FAILED bukan cash-out; step-up, reason, idempotency, audit; exception lifecycle dan typed payout proof mengikuti dokumen domain terkait/dokumen domain terkait/dokumen domain terkait/dokumen domain terkait; adapter Midtrans dan upload completion/scanning Media Runtime memiliki acceptance terpisah | Nominal kurang/lebih, callback terlambat, duplikat, receipt gabungan, unknown timeout, proof intent salah/expired/reused, sukses/gagal/retry, replay, audit/idempotency |
| PAY-011 | Mengalokasikan transaksi agregat ke peserta | Payment application service | Membuat ledger alokasi immutable untuk setiap transaksi agregat yang diakui | Total alokasi sama dengan transaksi sumber; largest-remainder; tie-breaker peserta stabil; under/overpayment exception tidak dialokasikan | Pembulatan, alokasi duplikat, peserta tidak cocok, replay, jumlah tidak sama |
| PAY-012 | Mengoreksi alokasi peserta | Admin; payment.allocation.adjust + fresh step-up | Membuat batch adjustment append-only dan memperbarui proyeksi paid-share | Minimal dua peserta berbeda, total delta nol, satu transaksi/Booking, source reference dan alasan wajib; tidak mengubah ledger sumber; audit dan idempotency | Batch non-zero-sum, sumber lintas Booking/transaksi, saldo negatif, over-allocation, scope salah |
| PAY-014 | Mencatat transfer Refund eksternal tambahan | Admin; `payment.refund.payout.exception.manage` + fresh step-up | Payment mencatat RefundPayoutException dan memfinalisasi attempt sebagai EXTERNAL_DUPLICATE setelah bukti bank/provider diverifikasi | Hanya bila satu RefundPayout canonical sudah ada; satu exception VERIFIED per attempt/reference; tidak membuat payout kedua atau mengubah Refund PAID; Finance membaca typed cash-out source terpisah | Transfer belum terverifikasi, bukti hilang, reference duplikat, replay/race, nominal/currency mismatch, scope salah |
| PAY-013 | Read Midtrans transaction audit record | Admin; `payment.transaction.read` + Booking/obligation scope | Membaca PaymentTransaction yang diakui beserta provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan untuk Finance CMS | Read-only; tidak membuka raw webhook payload/secret/full PII dan tidak mengubah source facts; akses sensitif diaudit | PAY-TRANSACTION-READ-001..006 | Kontrak read model dan authorization mengikuti dokumen domain terkait/dokumen domain terkait; acceptance test mengikuti D10 |

### 9. Operations dan Kru

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| OPS-001 | Menyusun manifest Departure | Admin; permission baca manifest + PII sesuai kebutuhan | Membaca peserta Booking terkonfirmasi untuk Departure dengan CapacityAllocation eligible | Manifest hanya daftar peserta terdaftar; tidak mengumpulkan fakta attendance/check-in | Agregasi beberapa Booking, hanya allocation terkonfirmasi/eligible, tidak ada kebocoran lintas Departure, masking PII |
| OPS-004 | Manage TripExecution | Admin; execution manage | Operations menulis TripExecution; completion memanggil Scheduling.CompleteDeparture + Booking.CompleteForDeparture, abort memanggil Scheduling.AbortDeparture via command ports dalam satu transaction context | Operations tidak menulis tabel Booking/Scheduling; normal completion menghasilkan BookingStatusHistory; abort tidak membuat remedy komersial otomatis | Invalid transition, start-vs-cancel race, concurrent completion, module ownership |
| OPS-005 | Manage execution checklist | Admin; checklist permission | ON_TRIP/POST_TRIP templates and records tied to TripExecution; no PRE_TRIP template or preparation aggregate | Checklist scope/status allowlist; execution-bound only | Invalid item, duplicate completion, invalid transition |
| OPS-006 | Record incident/operational note | Admin; scoped permission | Record operational event/note | No unnecessary health/PII; access restricted | Scope, redaction, audit |
| OPS-007 | Manage crew profile and Departure roster | Admin; `crew.read/manage`, `crew.pii.read`, `operations.crew.roster.read/manage` | Manage CrewProfile and simple DepartureCrewRosterEntry only; existing CrewAssignment remains deferred and is not used/created/read/updated/exposed by NUN V1 runtime/API | Crew profile != staff account; free-text role label; no actual/planned assignment lifecycle, confirmation, source linkage, automated handoff, or overlap/buffer engine; deactivation blocked while active roster references exist | Unauthorized roster CRUD, duplicate row, inactive crew, private-phone redaction, CrewProfile CRUD idempotency/expectedVersion, idempotency conflict, stale version, deactivation/add race |
| OPS-008 | Finalize/correct Departure History | Admin; `operations.departure_history.finalize` + step-up | First call creates revision 1; later authorized correction creates revision N+1 through the same finalize endpoint | `expectedUpdatedAt` current revision, reason, Idempotency-Key, AuditEvent; revision and participant snapshots never mutate/delete | Terminal guard, immutable old revision, correction race, audit rollback, anonymized participant link, no private crew phone |

### 10. Finance

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| FIN-001 | Membaca ringkasan Finance | Admin; finance.read | Menampilkan Booking value, recognized inflow, outstanding obligation, successful refund outflow, verified exceptional refund cash-out, finalized PaymentException RETURN_FUNDS exception-return outflow, RECORDED expenses, FinanceAdjustment, PaymentException queue, dan reconciliation status sebagai metrik terpisah per currency | Date basis/source per metric; aggregate 1:N before joins; no cross-currency sum; no duplicate cash recognition; no participant allocation ledger exposure; not GL/revenue recognition | Formula/date basis, status scope, currency isolation, duplicate-join, source exclusion, authorization |
| FIN-002 | Record expense | Admin; finance.expense.create | Create RECORDED Expense with active category, amount/currency/occurredAt and optional exact-Expense restricted attachment | Positive amount; idempotent; core facts immutable; category must be active on creation | Invalid/inactive category, invalid currency/amount, replay/conflict, attachment target mismatch |
| FIN-003 | Void expense | Admin; finance.expense.void + step-up per policy | One-way RECORDED→VOIDED with voided_at/by/reason and AuditEvent | One-time/idempotent; no reactivation; immutable expense facts; voided amount excluded from recorded expense totals | Missing reason/step-up, repeated/concurrent void, altered facts, unauthorized void, audit rollback |
| FIN-004 | Create Finance adjustment | Admin; finance.adjustment.create + step-up per policy | Append signed non-zero reporting-only adjustment or exact reversal row | Never a cash/expense/Booking/refund fact; source pointer validated but non-FK; exact negative same-currency/reference reversal; one reversal only; idempotent | Zero amount, duplicate idempotency, duplicate reversal, wrong amount/currency/reference, source mutation attempt |
| FIN-005 | Reconcile and reverse canonical source match | Admin; `finance.reconciliation.read/create/reverse` + fresh step-up for create/reverse and source/account scope | Link one statement line to exactly one committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS; reverse one original match in full only through immutable ReconciliationReversal; SYSTEM_IMPORT is workload-only with provenance | Typed source/FK pair; statement-line uniqueness; idempotency; source/statement/original locks; net unreversed cumulative ceiling; full reversal exactly equals original; permanent line identity; ADMIN reason/evidence; system batch/row/hash/workload provenance; no source mutation or duplicate cash recognition | Concurrent ceiling/reversal race, duplicate/partial reversal, statement-line reuse, source/FK mismatch, failed payout/non-return resolution, replay/conflict, wrong currency, incomplete import provenance, unauthorized scope |
| FIN-006 | Generate/export report | Admin; finance.report.read/export/download | Return allowlisted report projection or persisted FinanceReportExportJob; separately authorize scoped download | Reuse metric/date/currency definitions; requester/source scope; private encrypted artifact; idempotency; expiry; PII minimization; no arbitrary query; audit creation/download | Date-basis boundary, filter allowlist, currency split, export replay/conflict, job state/expiry, private artifact, row multiplication, PII, unauthorized download |
| FIN-007 | Read source facts | Finance service | Read-only Booking/Payment interfaces for PaymentTransaction, PaymentException/Application/Resolution, RefundPayout, and VERIFIED RefundPayoutException facts | Finance cannot mutate source domains | Mutation denied, cross-domain contract, exception-return cash-out source isolation |

### 11. Outbox, Notifikasi, dan Audit

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Key verification boundary |
|---|---|---|---|---|---|
| INT-001 | Enqueue post-commit work | Source application service | Insert OutboxMessage in same source transaction | No external side effect before commit; source event payload minimal/versioned | `INT-OUTBOX-001,014`: rollback removes message; commit persists; no source mutation on delivery failure |
| INT-002 | Claim Outbox message | System worker | Acquire lease for eligible message | Multi-instance claim safe via lease/`SKIP LOCKED`; lease reclaim idempotent; stale lease owner cannot finalize reclaimed row | `INT-OUTBOX-002,003`: double claim, concurrent workers, expired lease, stale owner |
| INT-003 | Deliver notification | System worker/provider | Create NotificationDelivery/Attempt and call provider after commit | At-least-once; stable event/delivery idempotency; append-only attempt history; bounded retry; recipient/provider secrets redacted; only configured channels enabled | `INT-OUTBOX-004,005,011,012,013`: timeout-after-success, duplicate, backoff, append-only attempts, redaction, disabled channel |
| INT-004 | Dead-letter/alert | System worker | Mark terminal failure and alert operations | Permanent failure/poison event is redacted, dead-lettered and alerted; replay only by authorized Admin from DEAD_LETTER without changing event identity/payload | `INT-OUTBOX-006..009`: permanent 4xx, unknown schema, controlled idempotent replay, workload identity/redaction |
| INT-005 | Record AuditEvent | Application/system | Record actor, action, entity, outcome, request and sanitized metadata | Append-only; allowlist redaction; fail-closed for sensitive actions | Audit failure, tamper denial, redaction |
| INT-006 | Read AuditEvent | Admin; audit read | Query filtered event metadata | Restricted access; no secret/PII payload | Permission deny, pagination, redaction |
| INT-007 | Sensitive read/disclosure | Admin; explicit sensitive permission and verified legal basis where applicable | Record purpose, scope, actor, recipient/outcome | No automatic authority disclosure; audit before/with action | Unauthorized disclosure, missing basis, audit failure |
| SEC-001 | Open/close Legal Hold | Admin; `legal_hold.manage` + step-up | Membuka/menutup LegalHoldCase dan mengaitkan RetentionSubject melalui retention_subject_id FK | OPEN menahan deletion hanya untuk subject tertaut; CLOSED melepas hold setelah penutupan tercatat; reason/actor/AuditEvent wajib | Subject scope, duplicate/replay, close race dengan worker, audit rollback |
| SEC-002 | Manage Data Retention Policy | Admin; `retention_policy.manage` + step-up | Membuat DRAFT, menyetujui ACTIVE, dan retire versi policy | ACTIVE wajib memiliki basis, approver, effective period, action, dan duration; satu ACTIVE per category; tidak ada default universal duration | Missing basis/duration/approver, duplicate active policy, invalid period/action, stale version, audit rollback |
| SEC-003 | Generic retention dan deletion propagation (future target; bukan NUN V1) | Trusted internal workload identity; tidak ada HTTP actor/endpoint | Future target hanya: claim melalui queue/job consumer, validasi immutable policy/category/version, due timestamp, source dependency, dan Legal Hold | Tidak diaktifkan pada NUN V1. V1 hanya menjalankan cleanup MediaAsset yang dimiliki dokumen domain terkait; tidak ada generic Booking/Participant retention worker, Finance archive worker, atau propagation queue. | Acceptance future target: workload identity, hold race, partial propagation, retry, audit rollback, dan restore isolation; bukan release gate NUN V1 |
| SEC-004 | Fulfill verified participant access request | Admin; `participant.privacy.access.fulfill`; request received through official NUN email/WhatsApp and requester identity manually verified | Stream allowlisted Booking/Participant personal-data copy for the verified subject scope; no customer portal or persistent export artifact | One Booking scope; opaque requestReference; reason + AuditEvent without PII payload; no global search/bulk export; include NIK/full identity only with `participant.identity.read_full` + fresh MFA step-up; private authenticated response/no-store | PRIVACY-RIGHTS-001,003..004; wrong requester/Booking denied; no URL/log/cache leakage |
| SEC-005 | Review participant erasure request | Admin; `participant.privacy.erasure.review` + fresh MFA step-up | Record per-category RETAIN/ELIGIBLE/DEFERRED/REJECTED disposition for a verified after-trip request | Evaluate 12 MONTH minimum, approved category policy/basis, Legal Hold, financial/FK dependency and audit obligations; no direct deletion, no Admin-created/modified assignment; only trusted worker acts on due immutable assignment | PRIVACY-RIGHTS-002,005; active hold/dependency/missing policy/assignment fail closed; immutable financial facts preserved |
| INT-008 | Manage NotificationTemplate | Admin; `notification.template.read/manage` | Read, create, and update allowlisted channel templates | Create/update idempotent; `(code, channel)` unique; PUT uses `expectedUpdatedAt`; provider credentials are not stored/exposed; AuditEvent | `INT-OUTBOX-010`: invalid template/channel, duplicate code/channel, replay/conflict, stale update, unauthorized change, secret exposure |

### 12. Orkestrasi lintas domain

1. **Open Trip Booking**: Booking application service memvalidasi Catalog/Pricing yang telah dipublikasikan dan ketersediaan Departure, lalu mengoordinasikan alokasi Capacity, pembuatan Booking/peserta/snapshot, Payment obligation, AuditEvent, dan Outbox sesuai batas transaksi pada Spesifikasi Transaksi.
2. **Penerimaan Private Trip**: satu transaksi terorkestrasi mengubah Offer yang diterima menjadi Departure, Booking, allocation GROUP, snapshot, dan Payment obligation. Tidak boleh ada keberhasilan parsial.
3. **Pengakuan pembayaran**: pembayaran pelanggan NUN V1 diakui dari callback Midtrans yang tervalidasi atau rekonsiliasi Admin atas dana nyata. Tidak ada PaymentSubmission, verifikasi bukti pelanggan, atau upload PAYMENT_PROOF pada NUN V1. Status Booking hanya berubah melalui application contract yang disepakati; Finance membaca fakta hasilnya secara read-only.
4. **Pembatalan/refund**: cancellation request, keputusan, pelepasan kapasitas, dan payout refund merupakan use case terpisah serta diaudit secara independen.
5. **Reschedule Booking**: Admin memindahkan seluruh Booking ke Departure kompatibel yang tersedia, maksimal satu kali, dengan batas H-7 untuk permintaan pelanggan; kapasitas tujuan dialokasikan sebelum alokasi asal dilepas, tanpa biaya atau perubahan snapshot harga/payment. Status peserta CANCELLED/FORFEITED tidak direaktivasi.
6. **Pembatalan oleh operator**: pembatalan oleh NUN berbeda dari pembatalan yang diminta pelanggan dan menawarkan refund 100% dari dana diterima atau reschedule tanpa biaya, sesuai keputusan yang telah disepakati.
7. **Outbox**: pekerjaan email/provider eksternal diantrekan secara atomik bersama state sumber dan dijalankan hanya setelah commit.

### 13. Otoritas keputusan dan acceptance

Katalog ini memetakan capability, aktor, hasil, invariant, dan acceptance minimum; katalog ini bukan sumber keputusan bisnis, readiness matrix, backlog, atau tracker progres. Pemilik normatif keputusan dan kontrak lintas domain ditetapkan pada [D10 §17.2.1 — Pemilik keputusan dan kontrak lintas domain](../testing/TestingAndRelease.md). dokumen domain terkait–dokumen domain terkait tetap memiliki keputusan/kontrak pada domain masing-masing; D10 memiliki ID skenario pengujian, acceptance, release gate, dan residual risk; T memiliki satu-satunya status progres dan evidence aktual.

Tidak ada keputusan bisnis CONFIRMED yang dibuka kembali melalui katalog ini. Setiap acceptance minimum harus dapat ditelusuri ke ID skenario pengujian dan bukti penerimaan D10; hasil eksekusi aktual dicatat pada `ImplementationProgress.md`.

## Kepemilikan dan Keterlacakan Data

> Otoritas data V1: traceability mengikuti Business Rules, Domain Model, API Contracts, dan Backend Use Cases. PRE_TRIP dikoordinasikan secara offline; Core hanya merepresentasikan roster kru Departure sederhana.

> Appendix ini memetakan use case ke aggregate/model owner, application boundary, API/entry point, permission/scope, dan ID skenario pengujian. Nama service adalah target application boundary. Katalog use case merujuk [Katalog Use Case Backend](./SystemArchitecture.md), kontrak endpoint merujuk [Kontrak API](../api/APIContracts.md), dan acceptance merujuk D10. Status implementasi, source/PR/SHA, test run, serta evidence environment hanya dicatat pada `ImplementationProgress.md`.

### 1. Tujuan
Traceability menghubungkan kebutuhan ke owner data dan kontrak teknis. Setiap use case harus dapat ditelusuri melalui:
**Use case → aggregate/table owner → application service → endpoint/worker → permission/scope → transaction/invariant → ID skenario pengujian.**
Jangan menyimpulkan implementasi lengkap hanya karena tabel, endpoint, atau ID skenario pengujian tercantum. ID skenario pengujian adalah referensi acceptance; hasil eksekusi dicatat pada `ImplementationProgress.md`.

### 2. Aturan kepemilikan data

- Tabel hanya boleh ditulis oleh owning module.
- Modul lain membaca melalui application query/interface atau event contract; jangan melakukan cross-module Prisma write.
- Foreign key/constraint database adalah pertahanan integritas tambahan, bukan pengganti authorization.
- Service name di bawah adalah nama konseptual. Penamaan akhir harus konsisten dengan NestJS module boundaries.
- Endpoint bertanda **TBD** wajib dilengkapi pada API contract sebelum modul dinyatakan Ready.
- ID skenario pengujian pada matriks adalah referensi acceptance; skenario, test layer, dan release gate dimiliki D10. Hasil eksekusi, source path, exact SHA, dan tanggal verifikasi dicatat pada `ImplementationProgress.md`.

### 3. Traceability setiap domain

Design package references:
- checkout dan identitas peserta Booking/Checkout: [dokumen domain terkait Business Workflows](../business/BusinessRules.md), [dokumen domain terkait Domain Model](../domain/DomainModel.md), [dokumen domain terkait Booking/Payment API](../api/APIContracts.md), dan [dokumen domain terkait Frontend](../frontend/FrontendGuide.md).
- isolasi tujuan media Media: [dokumen domain terkait CMS Media Purpose Isolation](../security/SecuritySpecification.md) dan [dokumen domain terkait Media Runtime](../runtime/RuntimeOperations.md).
- Operational Model: [dokumen domain terkait Business Workflows](../business/BusinessRules.md).
- roster kru Crew Roster: [dokumen domain terkait Domain Model](../domain/DomainModel.md), [dokumen domain terkait Operations API](../api/APIContracts.md), [dokumen domain terkait Backend Use Cases](./SystemArchitecture.md), dan [dokumen domain terkait Frontend](../frontend/FrontendGuide.md).

| Use case ID | Aggregate / model owner (Prisma) | Target application boundary | API / entry point | Permission / scope | ID skenario pengujian references |
|---|---|---|---|---|---|
| IAM-001 | User, Session, AuditEvent | Identity.Login | POST /auth/login | Public login; account state | IAM-LOGIN-001..006 |
| IAM-002 | Session, MFACredential, AuditEvent | Identity.CompleteMfaLogin | POST /auth/mfa/verify | MFA_PENDING challenge-bound | IAM-MFA-LOGIN-001..008 |
| IAM-003 | Session, RecoveryCode, AuditEvent | Identity.RecoverMfaLogin | POST /auth/mfa/recovery | MFA_PENDING challenge-bound | IAM-MFA-RECOVERY-001..006 |
| IAM-004 | Session, AuditEvent | Identity.Logout | POST /auth/logout | Valid/optional session | IAM-SESSION-LOGOUT-001..003 |
| IAM-005 | User, UserRole, Role, RolePermission, Permission, Session | Identity.GetCurrentUser | GET /auth/me | Session active | IAM-ME-001..004 |
| IAM-006..008 | MFACredential, RecoveryCode, Session, AuditEvent | Identity.ManageMfa | /auth/mfa/* | Current-user self-management; full session ownership + fresh same-session TOTP step-up where required | IAM-MFA-LIFECYCLE-001..012; IAM-MFA-ROTATE-001..005 |
| IAM-010..015 | User, Role, Permission, UserRole, RolePermission, Session, AuditEvent | Identity.ManageAccess | GET /admin/roles; GET /admin/users/{userId}/roles; POST /admin/users/{userId}/roles/{roleCode}/grant; POST /admin/users/{userId}/roles/{roleCode}/revoke; staff lifecycle endpoints pada IAM-LIFE traceability | identity.role.read/manage + identity.user.*; explicit delegation ceiling; fresh step-up/reason/idempotency; role catalog deployment-managed | IAM-RBAC-001..012; SEC-AUDIT-001..006 |
| CMS-001..006, CMS-012..013 | Page, PageRevision, SiteConfiguration, SiteConfigurationRevision, FaqItem, NavigationMenu, NavigationItem, GalleryAlbum, GalleryItem, SlugRedirect | Cms.ContentManagement | GET /admin/cms/pages; POST /admin/cms/pages; GET /admin/cms/pages/{pageId}; PUT /admin/cms/pages/{pageId}/draft; POST /admin/cms/pages/{pageId}/preview; POST /admin/cms/pages/{pageId}/publish; POST /admin/cms/pages/{pageId}/unpublish; POST /admin/cms/pages/{pageId}/rename-slug; GET /admin/cms/site-configuration; PUT /admin/cms/site-configuration/draft; POST /admin/cms/site-configuration/preview; POST /admin/cms/site-configuration/publish; POST /admin/cms/site-configuration/unpublish; GET /admin/cms/navigation-menus; PUT /admin/cms/navigation-menus/{menuId}/items; GET /admin/cms/faqs; POST /admin/cms/faqs; PUT /admin/cms/faqs/{faqId}; POST /admin/cms/faqs/reorder; GET /public/site; GET /public/pages/{slug} | `cms.page.read`; `cms.page.create`; `cms.page.update`; `cms.page.preview`; `cms.page.publish`; `cms.site_configuration.read`; `cms.site_configuration.manage`; `cms.navigation.read`; `cms.navigation.manage`; `cms.faq.read`; `cms.faq.manage`; owner/revision scope | CMS-TPL-001..003, CMS-REV-001..003, CMS-PUB-001..006, CMS-SITE-001..006, CMS-NAV-001, CMS-SEO-001, CMS-TEAM-026; CMS-AUTH-001; CMS-AUTH-002 |
| CMS-007..009, CMS-011, CMS-019 | MediaAsset (CMS_CONTENT; lifecycle latches dan `updated_at`), MediaAssetUploadIntent, GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia, TeamMemberProfileRevisionMedia | Cms.MediaManagementAdapter + MediaModule (MediaAssetRepository, MediaIntentService, MediaStoragePort, MediaScanWorker, MediaDeliveryService, MediaPublicationApprovalPort) | GET /admin/cms/media; POST /admin/cms/media/upload-intents; POST /admin/cms/media/{mediaAssetId}/complete; POST /admin/cms/media/{mediaAssetId}/rescan; POST /admin/cms/media/{mediaAssetId}/make-public; GET /admin/cms/media/{mediaAssetId}; GET /admin/catalog/media; POST /admin/catalog/media/upload-intents; POST /admin/catalog/media/{mediaAssetId}/complete; GET /admin/catalog/media/{mediaAssetId}; GET /admin/cms/galleries; POST /admin/cms/galleries; PUT /admin/cms/galleries/{albumId}/items | `cms.media.read`; `cms.media.manage`; `cms.media.upload`; `cms.gallery.read`; `cms.gallery.manage`; `catalog.product.media.read`; `catalog.product.media.upload`; `catalog.product.media.manage`; CMS_CONTENT/CATALOG_CONTENT + quarantine/owner/revision scope; `media.asset.public_delivery_approved.v1` and `cms.content.published.v1` are Outbox event types, not permissions | CMS-MEDIA-001..008; MEDIA-PUBLIC-001..006; CMS-AUTH-003; CAT-AUTH-003 |
| CMS-010 | PageRevision, SiteConfigurationRevision, PageRevisionMedia, SiteConfigurationRevisionMedia, MediaAsset | Cms.PublicRead | GET /public/site, /public/pages/{slug} | Public published pointer only; media CLEAN+PUBLIC+`public_delivery_blocked_at IS NULL`+revision association | CMS-PUB-005, CMS-PUB-007, CMS-MEDIA-003..006 |
| CMS-014..018 | TeamMemberProfile, TeamMemberProfileRevision, TeamMemberProfileRevisionMedia, MediaAsset (CMS_CONTENT), SiteConfigurationRevision (published official WhatsApp/email/social contacts) | Cms.TeamMemberProfileManagement + Cms.PublicTeamDirectory | GET /admin/team-members; POST /admin/team-members; POST /admin/team-members/{id}/preview; PUT /admin/team-members/{id}/draft; POST /admin/team-members/{id}/publish; POST /admin/team-members/{id}/unpublish; POST /admin/team-members/{id}/archive; PUT /admin/team-members/order; GET /public/team-members; GET /public/team-members/{slug} | `cms.team_member.read`; `cms.team_member.preview`; `cms.team_member.create`; `cms.team_member.update`; `cms.team_member.publish`; `cms.team_member.archive`; `cms.team_member.reorder`; published snapshot only; media CLEAN+PUBLIC+`public_delivery_blocked_at IS NULL`+revision-bound | CMS-TEAM-001..025; CMS-AUTH-004 |
| CAT-001..003 | Destination, ExperienceCategory, TravelProduct, TravelProductRevision, ProductDestination, ProductExperience, ProductMedia, ProductFacility, ProductRequirement, ProductSafetyNotice, MediaAsset (CATALOG_CONTENT), MediaAssetUploadIntent, TravelProductRevisionMedia | Catalog.ProductManagement + CatalogMediaManagement + MediaStoragePort + MediaScanWorker | GET /admin/catalog/destinations; POST /admin/catalog/destinations; PUT /admin/catalog/destinations/{destinationId}; GET /admin/catalog/experience-categories; POST /admin/catalog/experience-categories; PUT /admin/catalog/experience-categories/{categoryId}; GET /admin/catalog/travel-products; POST /admin/catalog/travel-products; GET /admin/catalog/travel-products/{productId}; PUT /admin/catalog/travel-products/{productId}/draft; POST /admin/catalog/travel-products/{productId}/preview; POST /admin/catalog/travel-products/{productId}/publish; POST /admin/catalog/travel-products/{productId}/unpublish; PUT /admin/catalog/travel-products/{id}/destinations; PUT /admin/catalog/travel-products/{id}/experience-categories; PUT /admin/catalog/travel-products/{id}/facilities; PUT /admin/catalog/travel-products/{id}/requirements; PUT /admin/catalog/travel-products/{id}/safety-notices; PUT /admin/catalog/travel-products/{id}/media | `catalog.destination.read`; `catalog.destination.manage`; `catalog.experience_category.read`; `catalog.experience_category.manage`; `catalog.product.read`; `catalog.product.create`; `catalog.product.update`; `catalog.product.publish`; CATALOG_CONTENT + product/revision scope | CAT-PUBLISH-001..012, CAT-MEDIA-001..008; CAT-AUTH-001; CAT-AUTH-002 |
| CAT-004..008 | PricePackage, PackageInclusion, AddOn, ProductAddOn, MeetingPoint, PackageMeetingPointPrice | Pricing.PackageAndQuote | GET /admin/pricing/packages; POST /admin/pricing/packages; PUT /admin/pricing/packages/{packageId}; POST /admin/pricing/packages/{packageId}/deactivate; PUT /admin/pricing/packages/{packageId}/inclusions; GET /admin/meeting-points; POST /admin/meeting-points; PUT /admin/meeting-points/{id}; PUT /admin/pricing/packages/{packageId}/meeting-points; GET /admin/pricing/add-ons; POST /admin/pricing/add-ons; PUT /admin/pricing/add-ons/{id}; PUT /admin/catalog/travel-products/{productId}/add-ons | `pricing.package.read`; `pricing.package.manage`; `pricing.meeting_point.read`; `pricing.meeting_point.manage`; `pricing.add_on.read`; `pricing.add_on.manage`; `catalog.product.update`; product/package scope; backend-authoritative price and currency | PRICE-CALC-001..012; PRICE-AUTH-001; PRICE-AUTH-002; PRICE-AUTH-003 |
| CAT-009 | ItineraryVariant, ItineraryDay, ItineraryItem | Catalog.ItineraryManagement | GET /admin/catalog/travel-products/{productId}/itineraries; POST /admin/catalog/travel-products/{productId}/itineraries; PUT /admin/catalog/itineraries/{variantId}; POST /admin/catalog/itineraries/{variantId}/deactivate | `catalog.itinerary.read`; `catalog.itinerary.manage`; product/package resource scope; expectedUpdatedAt on update | CAT-ITINERARY-001..008; CAT-AUTH-004 |
| CAT-010 | Published catalog revisions and relations | Catalog.PublicRead | GET /public/destinations; GET /public/destinations/{slug}; GET /public/travel-products; GET /public/travel-products/{slug} | Public published revision only; no mutable draft joins; safe package/price/media/itinerary projection; media requires CLEAN+PUBLIC+latch NULL+published revision; no PII/private storage metadata | CAT-PUBLIC-001..008 |
| CAT-011 | MediaAsset (CATALOG_CONTENT; lifecycle latches dan `updated_at`), ProductMedia, TravelProductRevisionMedia | Catalog.MediaPublicationApproval | POST /admin/catalog/media/{mediaAssetId}/make-public | `catalog.product.media.manage` + fresh step-up/reason/expectedUpdatedAt/Idempotency-Key; CLEAN + CATALOG_CONTENT + owner association; `media.asset.public_delivery_approved.v1` is an Outbox event, not a permission | MEDIA-PUBLIC-001..006 |
| SCH-001..002 | Departure, DepartureMeetingPoint | Scheduling.DepartureManagement | GET /admin/scheduling/departures; POST /admin/scheduling/departures; GET /admin/scheduling/departures/{id}; PUT /admin/scheduling/departures/{id}; PUT /admin/scheduling/departures/{departureId}/meeting-points | `scheduling.departure.read`; `scheduling.departure.create`; `scheduling.departure.update`; `scheduling.departure.meeting_point.manage`; Open Trip only; product/package/MeetingPoint/itinerary compatibility | SCH-DEPARTURE-001..010; CAT-ITINERARY-005..006; SCH-AUTH-001; SCH-AUTH-002 |
| SCH-003 | Departure, CapacityAllocation | Scheduling.AvailabilityQuery | GET /public/departures; GET /public/departures/{departureId} | Public catalog scope | SCH-AVAILABILITY-001..005 |
| SCH-004..007 | Departure, CapacityAllocation | Scheduling.CapacityAllocation | Internal application interface / worker | Booking orchestration; system reconciliation; ACTIVE allocation must match Booking.departure_id while RELEASED history may reference prior Departure; counter and ledger atomic | SCH-CAPACITY-015..018; SCH-RESCHEDULE-001..010 |
| SCH-008 | Departure, DepartureCancellationEvent, DepartureCancellationResolution, CapacityAllocation, Booking, BookingStatusHistory, Refund, RefundPaymentTransactionSource, RefundPayout | Scheduling.OperatorCancellation + Booking.CancelByOperator + Payment.CreateOperatorRefunds | POST /admin/scheduling/departures/{id}/cancel; GET /admin/scheduling/departure-cancellation-events/{eventId}; POST /admin/scheduling/departure-cancellation-resolutions/{resolutionId}/decision | `scheduling.departure.cancel` + fresh MFA step-up; event/decision scope Departure | SCH-CANCEL-001..018; SCH-AUTH-003 |
| IDENTITY-001 | BookingParticipant dan policy identitas berversi per instalasi | Booking.ValidateIdentityPolicy | POST /public/checkout/contexts; POST /public/bookings | Policy dibaca server-side; NUN V1 mewajibkan NIK 16 digit + alamat; tidak ada upload KTP; Core tidak mengunci jenis dokumen | IDENTITY-POLICY-001..008 |
| BKG-001..003, BKG-013 | Booker, Booking, BookingParticipant, PublicCheckoutContext, CheckoutParticipantSlot, `PublicBookingAccessGrant`, BookingAddOn, BookingPriceSnapshot, BookingPriceSnapshotLine, BookingRefundPolicySnapshot, BookingStatusHistory, IdempotencyRecord | Booking.OpenTripBooking + Booking.ParticipantCheckout + Booking.BookerAccess | POST /public/checkout/contexts; POST /public/bookings (`participants[]` termasuk NIK sebagai teks); GET /public/bookings/{bookingReference}/summary; GET /admin/bookings; GET /admin/bookings/{bookingId}; GET /public/bookings/{bookingReference}/payment-instructions; penerimaan Private Trip menggunakan context yang terikat pada Offer yang tepat; halaman Booking/pembayaran pada website | Anonymous checkout context terikat pada slot peserta; PII field validation/encryption policy; public summary memerlukan cookie `PublicBookingAccessGrant`; Admin read memakai `booking.read` dan PII field policy; tidak ada akun pelanggan/OTP/intake link | BKG-OPEN-001..014, BKG-PAX-CHECKOUT-001..010, BKG-ACCESS-001..004, IDENTITY-NIK-CHECKOUT-001..008, PRIVACY-RIGHTS-003 |
| BKG-004, BKG-014..015 | PrivateTripRequest, PublicPrivateTripRequestAccessGrant, PrivateTripOffer | Booking.CreatePrivateTripRequest + Booking.PrivateTripRequestAccess + Booking.ReadPrivateTripOffer | POST /public/private-trip-requests; GET /public/private-trip-requests/current; GET /public/private-trip-requests/current/offers; GET /public/private-trip-requests/current/offers/{offerReference}; POST accept/decline | Cookie request-scoped hash-only; scope satu Request; rate limit; `offerReference` hanya locator | BKG-PRIVATE-REQUEST-001..006, BKG-PRIVATE-ACCESS-001..010 |
| BKG-005..007 | PrivateTripRequest, PrivateTripOffer, PrivateTripOfferLine, Departure, Booking, CapacityAllocation, PaymentObligation | Booking.PrivateTripOffer | GET /admin/private-trip-requests; GET /admin/private-trip-requests/{requestId}; POST /admin/private-trip-requests/{requestId}/offers; PUT /admin/private-trip-offers/{offerId}; POST /admin/private-trip-offers/{offerId}/send; POST /admin/private-trip-offers/{offerId}/withdraw; POST /public/private-trip-offers/{offerReference}/accept; POST /public/private-trip-offers/{offerReference}/decline | `booking.private_trip.read` / `booking.private_trip.offer`; DRAFT/SENT withdrawal only changes lifecycle; cookie `PublicPrivateTripRequestAccessGrant` + checkout context terikat Offer; database-time expiry; parent Request lock; GROUP capacity conditional allocation; conversion atomic | BKG-PRIVATE-OFFER-001..024 |
| BKG-016 | PrivateTripRequest, PublicPrivateTripRequestAccessGrant, PrivateTripOffer | Booking.ClosePrivateTripRequest | POST /admin/private-trip-requests/{requestId}/close | `booking.private_trip.close` + fresh MFA step-up; `targetStatus` hanya CANCELLED/CLOSED sesuai status transition, reason, expectedUpdatedAt, Idempotency-Key; lock Request → active grants → Offer revisions; revoke grant, transition seluruh Offer DRAFT/SENT ke WITHDRAWN, dan AuditEvent atomik; tidak ada Booking/Departure/Payment/Capacity side effect | BKG-PRIVATE-REQUEST-007..010; BKG-PRIVATE-OFFER-022 |
| BKG-008..009 | BookingCancellationRequest, Booking, BookingParticipant, BookingStatusHistory, Departure, CapacityAllocation | Booking.Cancellation | POST `/admin/bookings/{bookingId}/cancellation-requests`; GET `/admin/bookings/{bookingId}/cancellation-requests`; POST `/admin/bookings/{bookingId}/cancellation-requests/{requestId}/review` | `booking.cancellation.create` untuk pencatatan + `Idempotency-Key`; `booking.cancellation.review` untuk read/review + fresh MFA step-up saat keputusan; verified Booking scope; BOOKING/PARTICIPANT exclusivity dan participant ownership | BKG-CANCEL-001..018 |
| BKG-010 | Booking, PaymentInstruction, PaymentObligation, BookingParticipant, PaymentTransactionParticipantAllocation, CapacityAllocation, BookingStatusHistory, AuditEvent, OutboxMessage | Booking.ExpireInitialPayment + Booking.ForfeitUnpaidParticipants; Scheduling.ReleaseCapacity command port | Scheduled system worker: expiry transaksi mengikuti expiry Midtrans terverifikasi untuk `FULL`/`DEPOSIT`/`BALANCE`; tidak ada TTL lokal 15 menit. Worker H-3 melakukan forfeiture peserta secara terpisah. Tidak ada public/Admin endpoint. | principal in-process `SYSTEM_WORKER` per instalasi dengan capability BKG-010 per handler; expiry berasal dari provider response/configuration terverifikasi, database/server time untuk lifecycle H-3; serialisasi dengan payment verification dan lifecycle participant; Booking hanya menulis Booking/history, Scheduling hanya melepas allocation melalui command port | BKG-LIFECYCLE-001..007; PAY-BALANCE-002..003; SCH-CAPACITY-016 |
| BKG-011 | Booking, Departure, CapacityAllocation, BookingParticipant, BookingPriceSnapshot, PaymentObligation, IdempotencyRecord, AuditEvent, OutboxMessage | Booking.Reschedule → Scheduling.CapacityAllocation command ports | POST /admin/bookings/{bookingId}/reschedules | `booking.reschedule.manage` + fresh MFA step-up, reason, Idempotency-Key; seluruh Booking/peserta dipindahkan; peserta CANCELLED/FORFEITED tetap terminal; Departure source/target UUID lock order; target reserve → source release → Booking departure update → sequence 2 ACTIVE allocation atomik; snapshot harga/PaymentObligation tidak berubah; maksimal satu pemindahan; permintaan pelanggan paling lambat H-7 | BKG-RESCHEDULE-001..006; SCH-RESCHEDULE-001..010 |
| BKG-012 | Booking, BookingPriceSnapshot, BookingPriceSnapshotLine, BookingRefundPolicySnapshot, BookingAddOn, PrivateTripOffer, Departure, PricePackage, MeetingPoint, ItineraryVariant | Booking.CaptureCommercialSnapshot | Internal side effect pada POST /public/bookings dan POST /public/private-trip-offers/{offerReference}/accept; tidak ada endpoint snapshot mandiri | Snapshot dibentuk dari sumber Open Trip atau Offer yang sah pada commit; harga, currency, add-on, itinerary, Meeting Point, terms, dan refund policy tidak berubah mengikuti master setelah Booking dibuat; immutable dan atomik bersama Booking | BKG-SNAPSHOT-001..005; BKG-PRIVATE-OFFER-018, BKG-PRIVATE-OFFER-021 |
| PAY-001..002 | PaymentObligation, PaymentInstruction | Payment.Obligation | Internal Booking orchestration; GET `/public/bookings/{bookingReference}/payment-instructions`; GET `/admin/payments/obligations/{obligationId}` | Satu PaymentObligation per Booking dengan gross amount_due snapshot; transaksi provider agregat; ledger alokasi peserta immutable untuk paid-share/refund/forfeiture; collectibleBalance dihitung dari remainingAmount peserta ACTIVE; Admin read memakai `payment.obligation.read` dan tidak mengubah source state | PAY-OBLIGATION-001..008; PAY-BALANCE-001..007 |
| PAY-003..004 | PaymentSubmission, PaymentVerification, MediaAsset (PAYMENT_PROOF), MediaAssetUploadIntent | Payment.ManualSubmission (generic extension) | No NUN V1 endpoint | `payment.submission.*` tidak diberikan; capability hanya untuk instalasi lain yang memilih pembayaran manual | PAY-SUBMISSION-001..010; PAY-VERIFY-001..014 |
| PAY-010 | PaymentException, PaymentExceptionApplication, PaymentExceptionResolution, PaymentExceptionReturnPayoutAttempt, PaymentTransaction, PaymentTransactionParticipantAllocation, PaymentObligation, MediaAsset (REFUND_PROOF), MediaAssetUploadIntent | Payment.ExceptionReconciliation | GET /admin/payment-exceptions; GET /admin/payment-exceptions/{exceptionId}; POST /admin/payment-exception-return-payout-attempts/{attemptId}/proof-upload-intents; GET /admin/payment-exception-return-payout-attempts/{attemptId}/proof; POST /admin/payment-exceptions/applications; POST /admin/payment-exceptions/{exceptionId}/return-payout-attempts; POST /admin/payment-exception-return-payout-attempts/{attemptId}/unknown; POST /admin/payment-exception-return-payout-attempts/{attemptId}/succeed; POST /admin/payment-exception-return-payout-attempts/{attemptId}/fail; POST /admin/payment-exceptions/{exceptionId}/resolutions | `payment.exception.read`, `payment.exception.resolve`, `payment.exception.proof.read` + step-up; receipt tepercaya; proof terikat pada payout attempt | PAY-EXCEPTION-001..019 |
| PAY-005 | PaymentInstruction, PaymentObligation, PaymentTransaction, PaymentTransactionParticipantAllocation, PaymentException, Booking, IdempotencyRecord, AuditEvent, OutboxMessage | Payment.MidtransWebhookRecognition | Provider callback adapter; GET `/admin/payments/transactions`; GET `/admin/payments/transactions/{transactionId}` | Provider-authenticated identity/signature bound to one installation + merchant/environment; `payment.transaction.read` untuk Admin read-only; no client-supplied tenant/resource selector, no public proof upload or manual submission verification | PAY-MIDTRANS-001..014; PAY-MIDTRANS-023..026; TENANT-ISOLATION-004 |
| PAY-013 | PaymentTransaction, PaymentObligation, PaymentInstruction, PaymentException, AuditEvent | Payment.TransactionAuditRead | GET `/admin/payments/transactions`; GET `/admin/payments/transactions/{transactionId}` | `payment.transaction.read`; Booking/obligation scope; read-only metadata; no raw provider payload, secret, or unnecessary PII | PAY-TRANSACTION-READ-001..006 |
| PAY-014 | Refund, RefundPayout, RefundPayoutAttempt, RefundPayoutException, MediaAsset (REFUND_PROOF), MediaAssetUploadIntent | Payment.RefundPayoutException | POST `/admin/refunds/{refundId}/payout-exceptions`; POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents`; POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof-upload-intents/{uploadIntentId}/complete`; POST `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/verify`; GET `/admin/refunds/{refundId}/payout-exceptions`; GET `/admin/refunds/{refundId}/payout-exceptions/{exceptionId}/proof` | `payment.refund.payout.exception.manage/read/proof.read`; fresh step-up, verified bank/provider reference, proof, reason, idempotency | PAY-REFUND-020..022; FIN-RECON-013 |
| PAY-006..008 | Refund, RefundPolicyCalculationSnapshot, RefundPaymentTransactionSource, RefundPayout, RefundPayoutAttempt, RefundPayoutException, PaymentTransactionParticipantAllocation, DepartureCancellationResolution, BookingParticipant, PaymentObligation, MediaAsset (REFUND_PROOF), MediaAssetUploadIntent | Payment.Refund | GET `/admin/refunds`; POST `/admin/bookings/{bookingId}/refunds`; POST `/admin/refunds/{refundId}/decision`; POST `/admin/refunds/{refundId}/payout-attempts`; POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents`; POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/mark-unknown`; POST `/admin/refunds/{refundId}/payout-attempts/{attemptId}/complete`; GET `/admin/refunds/{refundId}/payouts/{payoutId}/proof` | payment.refund.*; source-payment scope; payout proof separately permissioned; internal Payment.CreateOperatorRefunds command port binds departure_cancellation_resolution_id | PAY-REFUND-001..026; PAY-ALLOC-007..012; SCH-CANCEL-016 |
| PAY-009 | PaymentTransaction, RefundPayout, RefundPayoutException, PaymentExceptionResolution, ReconciliationRecord, ReconciliationReversal | Payment.ReconciliationRead + Finance.Reconciliation | GET/POST `/admin/finance/reconciliations`; POST `/admin/finance/reconciliations/{reconciliationId}/reverse`; internal SYSTEM_IMPORT application command | `finance.reconciliation.read/create/reverse`; source + settlement-account scope; fresh step-up for create/reverse; trusted SYSTEM_IMPORT command with dedicated `finance_reconciliation_importer` PostgreSQL login and SQL `session_user` enforcement | PAY-RECON-001..014; FIN-RECON-001..016; FIN-AUTH-009 |
| PAY-011 | PaymentTransactionParticipantAllocation, BookingParticipant, PaymentObligation | Payment.ParticipantAllocationRead | GET /admin/bookings/{bookingId}/payment-allocations | `payment.allocation.read`; scope Booking/peserta/transaksi sumber; tanpa NIK | PAY-ALLOCATION-001..006 |
| PAY-012 | PaymentTransaction, PaymentTransactionParticipantAllocation, PaymentAllocationAdjustment, BookingParticipant, PaymentObligation | Payment.ParticipantAllocationAdjustment | POST /admin/bookings/{bookingId}/payment-allocation-adjustments | `payment.allocation.adjust` + fresh step-up; batch reallocation zero-sum, source reference wajib, scope Booking/peserta/transaksi | PAY-ALLOC-007..012 |
| OPS-001 | Departure, Booking, BookingParticipant, CapacityAllocation | Operations.ParticipantManifest | GET `/admin/operations/departures/{departureId}/manifest` | operations.manifest.read + participant.pii.read; full identity hanya use case terpisah dengan participant.identity.read_full + fresh step-up | OPS-MANIFEST-001..017 |
| OPS-004..006 | TripExecution, Departure, CapacityAllocation, Booking, BookingStatusHistory, OperationalChecklist, ChecklistRecord, OperationalNote | Operations.TripExecution + Scheduling.CompleteDeparture/AbortDeparture + Booking.CompleteForDeparture | POST `/admin/operations/departures/{departureId}/execution/start`; GET `/admin/operations/departures/{departureId}/execution`; POST `/admin/operations/departures/{departureId}/execution/complete`; POST `/admin/operations/departures/{departureId}/execution/abort`; GET `/admin/operations/checklist-templates`; POST `/admin/operations/checklist-templates`; PUT `/admin/operations/checklist-templates/{id}`; GET `/admin/operations/departures/{departureId}/execution/checklists`; PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}`; GET `/admin/operations/departures/{departureId}/notes`; POST `/admin/operations/departures/{departureId}/notes` | operations.execution.manage, operations.checklist.* (hanya ON_TRIP/POST_TRIP) | -OPS-001..004; OPS-EXEC-001..006 |
| OPS-007 | CrewProfile, DepartureCrewRosterEntry | Operations.DepartureCrewRoster | GET `/admin/crew`; GET `/admin/crew/{crewProfileId}/private-contact`; POST `/admin/crew`; PUT `/admin/crew/{crewProfileId}`; POST `/admin/crew/{crewProfileId}/deactivate`; GET `/admin/operations/departures/{departureId}/crew-roster`; POST `/admin/operations/departures/{departureId}/crew-roster`; PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}`; DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `crew.read/manage`, `crew.pii.read`, `operations.crew.roster.read/manage` | -ROSTER-001..011; CREW-PROFILE-001..002 |
| OPS-008 | DepartureHistoryRecord, DepartureHistoryParticipant | Operations.DepartureHistory | GET `/admin/operations/departures/{departureId}/history`; GET `/admin/operations/departure-history/{historyId}`; POST `/admin/operations/departures/{departureId}/history/finalize` (initial revision and append-only correction) | operations.departure_history.read/finalize + step-up, expectedUpdatedAt, reason, Idempotency-Key | OPS-HISTORY-001..017 |
| FIN-001 | Booking, PaymentObligation, PaymentTransaction, RefundPayout, PaymentException, PaymentExceptionResolution, RefundPayoutException, Expense, FinanceAdjustment, ReconciliationRecord | Finance.OverviewQuery | GET `/admin/finance/overview` | finance.read; finance data scope; currency/date-basis disclosure | FIN-OVERVIEW-001..008; FIN-AUTH-007..008 |
| FIN-002..003 | Expense, ExpenseCategory, MediaAsset (EXPENSE_ATTACHMENT), MediaAssetUploadIntent, AuditEvent, IdempotencyRecord | Finance.ExpenseManagement + FinanceMediaManagement | POST `/admin/finance/expenses/{expenseId}/attachment-upload-intents`; PUT `/admin/finance/expenses/{expenseId}/attachment`; GET `/admin/finance/expenses/{expenseId}/attachment`; GET `/admin/finance/expense-categories`; POST `/admin/finance/expense-categories`; PUT `/admin/finance/expense-categories/{id}`; GET `/admin/finance/expenses`; POST `/admin/finance/expenses`; POST `/admin/finance/expenses/{id}/void` | finance.expense.*; attachment metadata/read/upload are separate; binary read requires finance.expense.attachment.read + exact Expense scope + fresh MFA step-up + purpose/reason + AuditEvent; Expense void also requires step-up | FIN-EXPENSE-001..011; FIN-AUTH-008; RETENTION-MEDIA-003..009 |
| FIN-004 | FinanceAdjustment, IdempotencyRecord, AuditEvent | Finance.Adjustment | POST `/admin/finance/adjustments` | `finance.adjustment.create`; source-context scope; step-up 300s; mandatory Idempotency-Key | FIN-ADJUSTMENT-001..010 |
| FIN-005 | ReconciliationRecord, ReconciliationReversal, PaymentTransaction, RefundPayout, RefundPayoutException, PaymentExceptionResolution, IdempotencyRecord, AuditEvent | Finance.Reconciliation | GET/POST `/admin/finance/reconciliations`; POST `/admin/finance/reconciliations/{reconciliationId}/reverse`; internal SYSTEM_IMPORT command | `finance.reconciliation.read/create/reverse`; source + settlement-account scope; fresh step-up for create/reverse | FIN-RECON-001..016; FIN-AUTH-009 |
| FIN-006 | Read models from source domains + FinanceReportExportJob, IdempotencyRecord, AuditEvent | Finance.Reporting | GET `/admin/finance/reports/{reportKey}`; POST `/admin/finance/reports/{reportKey}/exports`; GET `/admin/finance/reports/exports/{exportId}`; GET `/admin/finance/reports/exports/{exportId}/download` | finance.report.read/export/download; source/requester scope; step-up/approval per policy | FIN-REPORT-001..018; FIN-AUTH-001..010 |
| INT-001..004 | OutboxMessage, NotificationDelivery, NotificationDeliveryAttempt, IdempotencyRecord, AuditEvent | Integration.OutboxAndNotification | Source transaction Outbox insert; worker claim/process/retry; GET `/admin/integrations/outbox`; GET `/admin/integrations/outbox/{messageId}`; POST `/admin/integrations/outbox/{messageId}/replay`; GET `/admin/notifications/deliveries` | Principal in-process `SYSTEM_WORKER` stabil per instalasi dari trusted bootstrap dengan capability per handler/job type dan resource scope; database capability roles Media Runtime yang sempit hanya untuk operasi yang ditegakkan SQL grants/triggers; `outbox.read/replay`, `notification.delivery.read` hanya untuk Admin monitoring/replay; replay step-up/reason/idempotency; worker tidak memakai Admin session | INT-OUTBOX-001..018; SEC-WORKLOAD-001..003; TENANT-ISOLATION-005 |
| INT-005..007, SEC-001..005 | AuditEvent, LegalHoldCase, LegalHoldSubject, DataRetentionPolicy, MediaAsset-only RetentionSubject/Assignment, RestrictedEvidenceRecord | Security.AuditAndDisclosure + Evidence.RestrictedAccess + Security.LegalHoldAndRetention | GET `/admin/audit-events`; restricted-evidence and privacy-review endpoints; GET/POST `/admin/legal-holds`; GET/POST/approve/retire `/admin/data-retention-policies`; MediaAsset cleanup worker only. Tidak ada generic Booking/Participant retention queue/worker atau Finance archive pada NUN V1. | audit.read, evidence.intake, evidence.restricted.search/metadata.read/file.read, evidence.disclose, participant.pii.read, participant.identity.read_full, participant.privacy.access.fulfill, participant.privacy.erasure.review, legal_hold.*, retention_policy.*; MediaAsset cleanup memakai database capability role sempit yang SQL-enforced | SEC-AUDIT-001..016, EVD-ACCESS-001..012, LEGAL-HOLD-001..003, RETENTION-POLICY-001..005, RETENTION-WORKER-001..015 (future generic target), RETENTION-AUTH-011..014, RETENTION-MEDIA-003..009 (scope-specific; Finance archive future), RETENTION-BACKUP-001..010 (future restore target), IAM-RESTORE-001..005, PRIVACY-RIGHTS-001..006 |

**Batas generic retention:** dokumen domain terkait memiliki physical schema dan target additive; dokumen domain terkait Media Runtime memiliki lifecycle cleanup MediaAsset. NUN V1 hanya menggunakan RetentionSubject/Assignment untuk MediaAsset dan Legal Hold pada scope yang disetujui. Generic Booking/Participant typed FK, assignment lifecycle/propagation worker, serta Finance evidence archive adalah target masa depan dan tidak diaktifkan pada V1. Detail skema berada di dokumen domain terkait; detail runtime di dokumen domain terkait.
| INT-008 | NotificationTemplate, IdempotencyRecord, AuditEvent | Integration.NotificationTemplateManagement | GET `/admin/notifications/templates`; POST `/admin/notifications/templates`; PUT `/admin/notifications/templates/{id}` | `notification.template.read/manage`; Idempotency-Key; PUT expectedUpdatedAt | INT-OUTBOX-010..012 |
| API-EDGE-PLATFORM | Runtime configuration, request-origin middleware, session/public capability context, workload principal registry, Midtrans callback boundary; no shared tenant table in V1 | Security.ApiEdgeAndInstallationBoundary | Application bootstrap + reverse-proxy ingress; cookie-authenticated browser mutation; in-process worker command consumer; Midtrans callback endpoint | `TRUST_PROXY` + per-installation host/origin allowlist; current `X-CSRF-Token` HMAC binding is session-cookie-only; public capability-cookie CSRF binding remains target contract; verified workload/provider principal; installation + resource ownership scope |

### 4. Aturan kelengkapan traceability

Setiap use case yang akan diimplementasikan harus memiliki model owner, application boundary, endpoint/entry point, permission/resource scope, transaction invariant, dan ID skenario pengujian. Endpoint yang belum memiliki kontrak harus diselesaikan pada dokumen domain terkait sebelum implementasi; jangan menambah route hanya untuk mengisi matriks.

### 5. Kontrak akses data

- Nama repository method harus mengikuti tujuan domain (misalnya `findPublishedBySlug`, `allocateCapacity`, `consumeRecoveryCode`), bukan passthrough tabel generik.
- Read model boleh menggabungkan beberapa sumber yang dimiliki domain berbeda hanya melalui query contract yang didefinisikan secara eksplisit. Write use case boleh mengoordinasikan beberapa modul, tetapi setiap modul tetap memiliki hak tulis atas datanya.
- Tidak boleh ada Prisma update langsung lintas modul. Jika workflow melibatkan beberapa modul, definisikan orchestrator dan kontrak konsistensi transaksi sebelum implementasi.
- Setiap field yang diklasifikasikan sebagai PII, credential, evidence, bukti pembayaran, record keuangan, atau konten publik wajib memiliki kebijakan read/write eksplisit.
- Baris traceability hanya dapat dinyatakan memenuhi acceptance bila code, test, permission, dan CI evidence yang diwajibkan tersedia; evidence aktual dicatat pada `ImplementationProgress.md`.


### 6. Traceability lintas domain dan lifecycle media

Bagian ini hanya memetakan interaksi lintas owner. Invariant transaksi/lock, route/DTO, permission, worker lifecycle, event envelope, dan test scenario terperinci tetap dimiliki dokumen domain terkait–D10 sesuai domainnya; rincian tidak disalin di appendix ini.

| Use case / capability | Aggregate dan application owner | Kontrak kanonis / entry point | Permission dan invariant ringkas | Acceptance D10 |
|---|---|---|---|---|
| BKG-017..018 — complete/abort Departure execution | Booking owns Booking/status history; Scheduling owns Departure; Operations owns TripExecution | Internal command ports dari Operations.CompleteExecution/AbortExecution dan Scheduling.OperatorCancellation | Booking terkonfirmasi/eligible; hanya command terminal yang cocok; transaksi mengikuti owner; tidak ada direct cross-module write | OPS-EXEC-001..006; SCH-CANCEL-009,016 |
| SCH-009 — complete/abort Departure | Scheduling.Departure; Operations.TripExecution | Internal command port | Departure status dan TripExecution dipisah; command scope harus cocok; satu transaction context | OPS-EXEC-001..006 |
| SCH-010 — consume successful refund payout | Scheduling.DepartureCancellationResolution; Payment.Refund/RefundPayout | Consumer event refund.payout.succeeded.v1 | Resolution COMPLETED hanya setelah seluruh Refund terkait PAID; event delivery idempotent | SCH-CANCEL-017 |
| PAY-BALANCE-004..006 — participant collectible balance | PaymentObligation; BookingParticipant; PaymentTransactionParticipantAllocation; PaymentInstruction; Refund | Booking cancellation decision + Payment collectible-balance recalculation | Peserta CANCELLED dikeluarkan dari collectibleBalance; unpaid remainder tidak dialihkan; paid-share mengikuti refund snapshot; H-3/lebih dekat tidak menghasilkan refund; stale BALANCE instruction direvoke/supersede atomik | PAY-BALANCE-004..006 |
| SEC-003 — retention dan Legal Hold | Security owns DataRetentionPolicy, LegalHoldCase/Subject, RetentionSubject/Assignment; Media owns MediaAsset lifecycle | Trusted lifecycle worker; tidak ada endpoint HTTP/Admin untuk destructive processing | NUN V1 hanya mengaktifkan MediaAsset-only cleanup sesuai policy/provenance; generic Booking/Participant retention dan Finance archive adalah target masa depan, bukan release gate V1 | RETENTION-POLICY-001..005; RETENTION-WORKER-001..015; RETENTION-AUTH-011..014; RETENTION-MEDIA-003..009 bila scope terkait disetujui |
| Finance evidence archive — future target | Finance source records; MediaAsset; FinanceEvidenceArchive + typed FinanceEvidenceArchiveSource target schema | dokumen domain terkait target DDL; dokumen domain terkait Media Runtime future activation gate; tidak ada V1 producer/consumer | Empat typed Finance source tetap immutable; archive private/encrypted; source-map lengkap; MediaAsset tombstone/source FK dipertahankan; tidak ada original-object delete sebelum VERIFIED archive dan Legal Hold recheck | RETENTION-MEDIA-003..009; RETENTION-BACKUP-001..010 — hanya bila scope masa depan disetujui |
| Finance archive-backed read/restore — future target | Finance source-specific read owner; FinanceEvidenceArchive; MediaAsset tombstone; Legal Hold | Source API tetap pada dokumen domain terkait; restore procedure dokumen domain terkait Backup/Recovery; archive lookup tidak menjadi endpoint generik | Permission/scope sumber tetap berlaku; fresh MFA/reason/audit; archive locator tidak diekspos; restore quarantine sampai object, source map, tombstone, dan Legal Hold cocok | RETENTION-MEDIA-004..005; RETENTION-BACKUP-001..010 — hanya bila scope masa depan disetujui |
| MediaAsset upload/association/public delivery | Media owns MediaAsset/UploadIntent/Outbox; CMS/Catalog/Finance owns association sumber | dokumen domain terkait domain API; dokumen domain terkait Media Runtime §§8–10; event envelope dokumen domain terkait ModuleContracts §6 | Owner module menulis association sendiri; Media mengelola exact object version, purpose, scan, latch, delivery; tidak ada cross-module Prisma write atau direct storage call | MEDIA-CLEANUP-006..007; MEDIA-PUBLIC-001..006; CMS-MEDIA-001..008; CAT-MEDIA-001..008 |
| MediaAsset orphan cleanup | MediaAssetUploadIntent + MediaAsset; MediaCleanupWorker | dokumen domain terkait Media Runtime §11; event media.asset.orphan_cleanup.requested.v1 | Hanya orphan EXPIRED/REVOKED tanpa reference/Legal Hold; reservation + Outbox atomik; hapus exact pinned version; tombstone setelah exact-version absence | MEDIA-CLEANUP-001..007; RETENTION-MEDIA-009 |
| Finance archive copy/original deletion | Finance/Retention future target; MediaAsset tombstone; Finance source FKs | dokumen domain terkait DatabaseDesign future schema; dokumen domain terkait Media Runtime §13.1; event registry dokumen domain terkait ModuleContracts §6 | Future target only; archive copy dan original deletion terpisah; verified generation/source map/Legal Hold wajib; tidak ada worker atau migration Finance archive pada NUN V1 | RETENTION-MEDIA-003..009; RETENTION-BACKUP-001..010 — bukan gate NUN V1 |

Nama event, payload envelope, delivery semantics, retry, dan dead-letter dimiliki [Kontrak Integrasi Modul](./SystemArchitecture.md) §6–8. State machine, lock order, transaction boundary, dan rollback dimiliki [Transaction Rules dokumen domain terkait](../domain/DomainModel.md). Physical fields/migrations dimiliki dokumen domain terkait; routes/DTO dimiliki dokumen domain terkait; permissions/privacy dimiliki dokumen domain terkait; runtime/worker/runbook dimiliki dokumen domain terkait; skenario test/release dimiliki D10. `ImplementationProgress.md` hanya menyimpan hasil eksekusi aktual.
