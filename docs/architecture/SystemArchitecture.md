# Arsitektur Sistem ZiroCraft Adventure Travel Platform

> Dokumen induk arsitektur backend ZiroCraft V1. Dokumen ini menetapkan bentuk sistem, batas modul, arah ketergantungan, pola implementasi, teknologi utama, dan batas area aplikasi. Detail aggregate/status dimiliki [Model Domain](../domain/DomainModel.md); skema fisik [Database Schema](../database/DatabaseSchema.md); route/DTO [Kontrak API](../api/APIContracts.md); kebijakan keamanan [Spesifikasi Keamanan](../security/SecuritySpecification.md); runtime/pemasangan [Operasional Runtime](../runtime/RuntimeOperations.md); kriteria penerimaan/bukti rilis [Pengujian dan Rilis](../testing/TestingAndRelease.md).

## 1. Gaya arsitektur dan model pemasangan

Gunakan **modular monolith** sebagai bentuk awal: satu aplikasi backend per instalasi klien, satu database PostgreSQL terisolasi per instalasi, dengan modul domain yang memiliki kepemilikan, antarmuka aplikasi, aturan ketergantungan, dan batas penyimpanan yang eksplisit.

- Setiap klien memiliki backend, database, rahasia aplikasi, kredensial penyedia, ruang nama media, dan pencadangan/pemulihan domain sendiri.
- Core tidak menggunakan partisi multi-tenant dengan basis data bersama atau bidang kendali SaaS. Tabel tidak membutuhkan `tenant_id` untuk isolasi antarinstalasi.
- Situs web publik dan Admin Dashboard dapat menjadi antarmuka pengguna terpisah yang menggunakan API instalasi yang sama dengan kontrak akses berbeda.
- Finance merupakan modul domain di dalam satu Admin Dashboard, bukan subdomain/aplikasi terpisah pada V1.
- Microservices bukan target awal. Pemisahan proses/service hanya dipertimbangkan bila ada kebutuhan nyata pada skala, isolasi operasional, karakteristik beban, atau kepemilikan tim yang tidak dapat ditangani modular monolith.
- Domain klien, origin, konfigurasi merchant, dan identitas instalasi adalah konfigurasi pemasangan; jangan menanam tetap merek NUN ADVENTURE ke Core.


### 1.1 Batas instalasi dan pemasangan beban kerja

- Worker di dalam proses aplikasi V1 memakai principal internal yang stabil untuk setiap instalasi dari proses bootstrap tepercaya dan daftar izin kapabilitas/tindakan untuk setiap handler; tidak memakai Admin session atau identitas dari header yang dikirim pemanggil. muatan queue/outbox internal bukan bukti autentikasi. Principal/kredensial terpisah untuk setiap service, terikat pada audience, dapat dirotasi, dan dapat dicabut baru diwajibkan bila worker benar-benar dipisah ke proses/service pemasangan independen. Izin basis data dan akses rahasia tetap mengikuti prinsip hak minimum sesuai kebutuhan runtime.
- Isolasi klien V1 adalah batas pemasangan: satu klien = satu backend, database, kumpulan rahasia, kredensial penyedia, ruang nama penyimpanan, dan pencadangan/pemulihan domain. Konteks instalasi berasal dari konfigurasi/pengikatan konfigurasi pemasangan yang tervalidasi, bukan tenantId, installationId, Host, atau header yang dikirim client. Di dalam instalasi, setiap query/command tetap melakukan pemeriksaan cakupan kepemilikan resource/aggregate; UUID bukan authorization. Hosting multi-tenant dengan basis data bersama bukan bagian V1 dan memerlukan threat model + desain terpisah.

## 2. Prinsip batas antarmodul

1. Setiap modul memiliki satu tanggung jawab domain dan satu pemilik data.
2. Modul lain tidak boleh membaca atau mengubah tabel milik modul tersebut secara langsung.
3. Komunikasi antarmodul memakai antarmuka aplikasi publik/port atau peristiwa domain internal yang terdokumentasi.
4. Hindari circular dependency dan provider global yang tidak diperlukan.
5. Controller hanya menangani transport HTTP, parsing, validasi permintaan, dan pemetaan respons.
6. Application use case mengorkestrasi alur; domain menerapkan invariant; repository/provider adapter berada pada infrastructure boundary.
7. Integrasi eksternal tidak boleh tersebar di domain atau controller.
8. Operasi lintas domain memiliki batas transaksi, lock order, idempotency, dan strategi konsistensi yang eksplisit.
9. Satu use case aplikasi dapat mengorkestrasi beberapa domain dalam konteks transaksi yang sama bila perubahan harus atomik; tiap modul tetap hanya menulis data yang menjadi kepemilikan-nya.
10. Package bersama hanya dibuat ketika ada kebutuhan penggunaan ulang yang nyata. Jangan membuat satu package, service, worker, role, atau abstraction untuk setiap utilitas kecil.

## 3. Peta modul dan kepemilikan tingkat arsitektur

Tabel ini adalah peta tanggung jawab logis, bukan kewajiban membuat satu package terpisah untuk setiap baris. Definisi aggregate/entity/state yang lengkap berada di [Model Domain](../domain/DomainModel.md).

| Modul | Tanggung jawab arsitektural |
|---|---|
| API Bootstrap / Health | Composition root, pipeline permintaan, configuration, pemetaan kesalahan, status hidup/siap. |
| Identity and Access | Akun staf, credential, session, role/permission, MFA, step-up, dan keputusan authorization. |
| CMS | Konten terstruktur, page/revision, SiteConfiguration, navigation/FAQ/gallery, publikasi, dan TeamMemberProfile. CMS memiliki relasi konten/revisi, bukan lifecycle MediaAsset. |
| Media | MediaAsset/upload intent, siklus hidup penyimpanan/versi objek, asal-usul hasil pemindaian, penyajian/pencabutan, approval, dan cleanup; digunakan domain lain melalui port bertipe. |
| Destination Catalog | Destination, TravelProduct, kategori pengalaman, itinerary, fasilitas, dan persyaratan. |
| Pricing | Paket, tier harga, inclusions dan exclusions per paket, Meeting Point, add-on, kalkulasi, dan price snapshot. |
| Scheduling | Departure, availability, capacity, allocation/release, dan cancellation event/resolution. |
| Booking | Booker, participant (termasuk kode izin peserta yang disediakan Admin), Booking, permintaan pembatalan pelanggan, dan Booking lifecycle. Workspace Permit membaca/menulis field BookingParticipant yang sudah ada melalui scope Departure; tidak membuat model izin/legal rules baru. PrivateTripRequest/Offer hanya legacy/deferred persistence, bukan alur kerja V1. |
| Payment | BookingPriceSnapshot, PaymentObligation, PaymentAttempt, PaymentTransaction yang telah diverifikasi, buku besar alokasi peserta, exception, refund, dan payout. PaymentInstruction hanya legacy persistence. |
| Operations | Manifest, TripExecution, execution checklist, dan Departure History. |
| Crew | CrewProfile dan relasi roster administratif Departure; terpisah dari TeamMemberProfile CMS. |
| Finance | Expense, adjustment, reconciliation, reporting, dan Finance evidence association sesuai scope V1. |
| Notification / Outbox | pekerjaan pascakomit yang tersimpan secara andal, percobaan pengiriman, notification template/provider adapter sesuai tahap implementasi. |
| Audit | AuditEvent, jejak pembacaan/pengungkapan data sensitif, dan redaction boundary. |

CMS TeamMemberProfile, CrewProfile/CrewRoster, dan Identity User adalah tiga konsep berbeda: profil publik/editorial, kru operasional, dan akun staf. Tidak boleh digabung menjadi satu entity atau lifecycle.

## 4. Aturan dependency dan komunikasi lintas domain

- Destination Catalog dan Pricing menyediakan data katalog/quotation yang dibutuhkan Scheduling dan Booking melalui interface yang ditetapkan.
- Scheduling menjadi pemilik kapasitas Departure. Booking meminta reserve/release melalui operasi resmi Scheduling; Booking tidak mengubah capacity counter atau allocation milik Scheduling secara langsung.
- Booking memiliki peserta dan siklus hidup Booking. Payment memiliki PaymentObligation, transaksi pembayaran yang telah diakui, dan alokasi nominal peserta; Booking tidak menulis fakta pembayaran.
- Payment memanggil port transisi Booking hanya setelah fakta pembayaran dari penyedia atau penyelesaian exception yang sah divalidasi.
- Operations membaca Booking/participant dan Scheduling/Departure melalui query/command ports; Operations tidak menjadi sumber kebenaran untuk Booking, Payment, atau capacity.
- Crew menyediakan profil kru; Operations memiliki roster pada Departure. CMS TeamMemberProfile tidak digunakan untuk penugasan kru.
- Finance membaca fakta sumber Booking/Payment dan menulis Expense/Adjustment/Reconciliation dalam kepemilikan Finance; Finance tidak mengubah Booking, Payment, atau Refund.
- CMS mengelola publikasi konten; Media mengelola asset lifecycle. CMS/Catalog/Payment/Finance menggunakan Media melalui port relasi/unggah/baca bertipe, bukan akses storage langsung.
- Identity & Access memutuskan autentikasi/otorisasi; setiap domain tetap memiliki aturan bisnisnya sendiri.
- Notification/Outbox menangani efek samping setelah commit. Provider call/email/WhatsApp tidak dijalankan saat penguncian transaksi utama masih terbuka. WhatsApp adapter menggunakan Meta Cloud API langsung; credential diambil dari secret store/environment per instalasi, bukan dari browser atau database. CMS tidak mengumpulkan token; Owner hanya mengelola status ON/OFF dan operasi yang aman.

Untuk satu instalasi NUN yang hanya mengirim atas nama bisnis NUN sendiri, onboarding V1 bukan Embedded Signup. Pengembang membuat/configure Meta App dan System User access token milik bisnis NUN, lalu menyimpan credential di secret store/environment deployment. Embedded Signup adalah jalur untuk Tech Provider/Solution Partner yang meng-onboard bisnis pelanggan; ia membawa persyaratan App Review/Advanced Access dan endpoint onboarding tambahan. Owner NUN tidak diminta membuat/menyalin token di CMS. CMS hanya membaca status aman dari backend, menampilkan nomor termasking, menyediakan test send dan kontrol ON/OFF. Jika kelak NUN menjadi platform untuk bisnis lain, arsitektur onboarding harus dievaluasi sebagai perubahan produk terpisah.

Rincian antarmuka aplikasi, port perintah/kueri, dan orkestrasi lintas domain berada pada [Kontrak Integrasi Antar Modul Backend V1](./SystemArchitecture.md). Katalog use case stabil berada pada [Katalog Use Case Backend V1](./SystemArchitecture.md); batas transaksi/lock order dimiliki [Model Domain](../domain/DomainModel.md), runtime Outbox/worker [Operasional Runtime](../runtime/RuntimeOperations.md), dan kriteria penerimaan/bukti rilis [Pengujian dan Rilis](../testing/TestingAndRelease.md).

## 5. Pola permintaan dan transaksi

### 5.1 Alur permintaan

1. adapter HTTP menerima permintaan dan menerapkan parsing serta validasi transport.
2. Authentication mengidentifikasi aktor bila endpoint membutuhkan sesi/capability.
3. Authorization memeriksa permission, scope resource, dan context.
4. Application use case menjalankan orkestrasi lintas domain yang diizinkan.
5. Domain menerapkan invariant dan menghasilkan perubahan yang sah.
6. Repository/adapter menyimpan perubahan dalam transaksi yang sesuai.
7. Outbox mencatat efek samping yang harus diproses setelah commit.
8. Response dipetakan ke kontrak API stabil pada [Kontrak API](../api/APIContracts.md).

### 5.2 Transaksi dan konsistensi

- Perubahan yang wajib berhasil/gagal bersama berada dalam satu transaksi PostgreSQL.
- Pembuatan Booking dan alokasi kapasitas harus atomik serta aman terhadap permintaan bersamaan.
- Operasi kritis yang dapat diulang harus idempoten.
- Unique constraint, conditional update/row lock, dan canonical lock order tetap menjadi lapisan integritas; idempotency key tidak menggantikannya.
- Efek eksternal seperti email/provider API tidak dijalankan sebelum transaksi utama commit.
- Transactional Outbox digunakan bila delivery setelah commit tidak boleh hilang.
- AuditEvent untuk tindakan sensitif ditulis atomik bersama perubahan yang diaudit.
- Detail urutan lock, isolation, concurrency scenario, rollback, dan kepemilikan transaksi kanonis berada pada [Aturan Transaksi](../domain/DomainModel.md).

## 6. Area aplikasi

### 6.1 Situs web publik

Situs web publik adalah kanal informasi dan pemesanan pelanggan. Konten bisnis NUN dikelola melalui CMS/Catalog/Pricing/Scheduling; frontend tidak menjadi sumber kebenaran dan tidak menghardcode data bisnis. API publik hanya menyajikan konten yang telah diterbitkan dan aksi publik yang diizinkan.

### 6.2 Satu Admin Dashboard

Satu Admin Dashboard internal memuat CMS/Media, Catalog/Pricing, Booking/Payment, Scheduling/Operations, Crew, Finance, Identity/Access, Audit, dan konfigurasi yang diizinkan. Modul memiliki permission dan batas domain masing-masing walaupun berada dalam satu pengalaman aplikasi.

### 6.3 Finance

Finance adalah modul khusus di dalam Admin Dashboard. Hak CMS tidak otomatis memberi hak Finance; hak baca laporan Finance tidak otomatis memberi hak mengubah status Booking, mengakui pembayaran, atau membayar Refund. Finance bukan buku besar umum/ERP pada V1.

### 6.4 Public/Admin API dan origin

Situs web publik, Admin Dashboard, dan Backend API menggunakan origin yang terpisah sesuai konfigurasi instalasi. Public API dan Admin API memiliki kontrak akses berbeda. Operasi internal antarmodul tidak menggunakan HTTP loopback antar-subdomain; gunakan antarmuka aplikasi atau event internal.

Detail URL/sitemap, UI navigation, konten yang dikelola CMS, kriteria penerimaan halaman publik, dan interaksi Admin berada pada [Spesifikasi Frontend](../frontend/FrontendSpecification.md). Authentication, session, CSRF/Origin, authorization, PII, dan audit control kanonis berada pada [Spesifikasi Keamanan](../security/SecuritySpecification.md).

## 7. Teknologi utama

Keputusan teknologi berikut menjadi baseline implementasi; versi toolchain dan konfigurasi harus dipin pada repository/CI dan diperbarui melalui perubahan terdokumentasi.

| Area | Keputusan baseline | Batas/ketentuan |
|---|---|---|
| Runtime | Node.js 26 LTS | Versi mayor dipin `>=26.0.0 <27.0.0`; patch diperbarui secara terkendali. |
| Bahasa/backend | TypeScript + NestJS 12, ESM | Satu major NestJS yang selaras untuk seluruh paket aplikasi. |
| Arsitektur | Modular monolith | Tidak memecah domain menjadi microservices tanpa kebutuhan yang terbukti. |
| Workspace/pengelola paket | Microsoft Rush 5.182.1 + PNPM 10.27.0 | Rush pengatur proses tunggal; gunakan `rush install`, `rush build`, `rushx`, dan `rush-pnpm` sesuai konteks. |
| ORM/akses basis data | Prisma ORM 7 + `pg` + `@prisma/adapter-pg` | SQL PostgreSQL terparameterisasi boleh digunakan untuk penguncian/operasi atomik bila dibutuhkan; tetap dalam repository boundary dan diuji. |
| Database | PostgreSQL 18 | Baseline validasi awal 18.7; patch dapat dinaikkan terkontrol setelah pemeriksaan regresi. |
| API | REST API berversi + OpenAPI | OpenAPI yang dapat dibaca mesin wajib diverifikasi sebelum frontend kontrak lengkap. |
| Testing | Vitest + PostgreSQL-backed integration tests | SQLite bukan pengganti PostgreSQL untuk integration/concurrency tests. |
| Formatting | Prettier | Format check lokal tersedia; jangan menyatakan CI format gate aktif bila alur kerja exact head belum menjalankannya. |
| Build cache | graf proyek/eksekusi bertahap Rush | Cache build jarak jauh tetap nonaktif sampai penyedia/kredensial/kebutuhannya disetujui. |

Konfigurasi provisioning, proxy, rahasia aplikasi, identitas basis data, pencadangan/pemulihan, observability, dan environment berada pada [Operasional Runtime](../runtime/RuntimeOperations.md).

### 7.1 Runtime dan framework

- **Node.js 26 LTS** dengan versi mayor dipatok `>=26.0.0 <27.0.0`; patch dinaikkan terkontrol setelah pemeriksaan kompatibilitas/regresi. Node.js 24 memiliki sisa masa dukungan lebih pendek, sedangkan Node.js 27 bukan jalur produksi V1.
- **TypeScript + NestJS 12, ESM** menjadi standar framework/backend. NestJS dipilih karena module/provider, injeksi dependensi, integrasi pengujian, dan struktur aplikasi yang sesuai modular monolith. Semua paket NestJS harus menggunakan versi mayor selaras.
- Framework HTTP minimal seperti Fastify/Hono tidak dipilih sebagai framework aplikasi utama karena lebih banyak keputusan dan infrastruktur domain harus dirakit sendiri.

### 7.2 Workspace dan pengelola paket

- **Microsoft Rush 5.182.1 + PNPM 10.27.0** adalah toolchain workspace V1.
- Rush menjadi pengatur proses tunggal untuk install, graf proyek, kebijakan dependensi, pelaksanaan tugas, lint, typecheck, test, format, dan build. PNPM tetap pengelola paket yang dipin/dikelola Rush.
- Aktifkan PNPM workspaces melalui `common/config/rush/pnpm-config.json` (`useWorkspaces: true`), lockfile berada pada `common/config/rush/pnpm-lock.yaml`.
- Gunakan `rush install`, `rush build`, perintah massal khusus, `rushx` untuk skrip khusus paket, dan `rush-pnpm` untuk operasi PNPM yang didukung. Jangan menjalankan PNPM langsung untuk alur kerja yang harus dikelola Rush.
- Evaluasi awal PNPM Workspace tanpa Rush digantikan keputusan Rush agar graf proyek, kebijakan dependensi, dan build ordering dikelola eksplisit. Cache build jarak jauh tetap nonaktif sampai kebutuhan/penyedia/kredensial disetujui.

### 7.3 ORM dan akses database

- **Prisma ORM 7** versi stabil dengan `pg` dan `@prisma/adapter-pg`; paket Prisma harus selaras pada versi mayor yang sama. Prisma ORM 8 Kandidat Rilis tidak dipilih untuk fondasi produksi V1 karena API Kandidat Rilis dapat berubah.
- Prisma ORM 7 menggunakan konfigurasi URL sumber data melalui Prisma config dan keluaran generator client yang ditentukan; repository memakai `packages/database/prisma7.config.ts`.
- SQL PostgreSQL terparameterisasi dapat digunakan untuk locking, atomic update, capacity allocation, dan query khusus bila dibutuhkan. Semua SQL tetap berada di batas repository/infrastruktur, memiliki kepemilikan jelas, dan diuji pada PostgreSQL.
- Prisma tidak boleh menjadi alasan mengabaikan constraint, FK, unique index, transaction, atau kemampuan PostgreSQL.

### 7.4 PostgreSQL

- **PostgreSQL major 18** adalah baseline V1 untuk pengembangan, CI, dan pemasangan. Patch 18.7 adalah baseline validasi awal; patch minor dapat dinaikkan terkontrol setelah pemeriksaan regresi.
- Jangan menggunakan tag `latest`. Semua lingkungan menggunakan versi mayor yang sama; peningkatan versi mayor memerlukan pemeriksaan kompatibilitas untuk Prisma adapter, migrasi, backup/restore, dan provider hosting.
- PostgreSQL dipilih karena dukungan transaksi, constraint, index, JSONB, serta kebutuhan relasional katalog, scheduling, capacity, booking, payment, operations, dan finance. MySQL dapat dijalankan secara lokal, tetapi PostgreSQL adalah standar proyek.
- Definisi schema/migrasi berada pada [Database Schema](../database/DatabaseSchema.md). Database aktual berjalan sebagai layanan/kontainer atau layanan terkelola; data aktual tidak di-commit ke Git.

### 7.5 API, pengujian, dan perangkat kerja untuk menjaga mutu

- API menggunakan REST berversi dengan OpenAPI sebagai kontrak yang dapat dibaca mesin. Contract changes harus direview agar tidak merusak frontend repositori terpisah.
- **Vitest** menjadi runner pengujian unit/integrasi awal. Integration/concurrency test wajib memakai PostgreSQL sungguhan dengan versi mayor yang sama seperti pemasangan; SQLite bukan pengganti.
- **Prettier** digunakan untuk pemformatan. Lint, typecheck, unit/integration test, migrasi/catalog assertion, build, dan pemeriksaan format mengikuti alur kerja repositori. Format check hanya disebut gerbang wajib CI bila alur kerja menjalankannya secara eksplisit.
- graf proyek/eksekusi bertahap Rush dapat digunakan tanpa cache build jarak jauh. Cache jarak jauh baru diaktifkan setelah kebutuhan, provider, dan kredensialnya disetujui.

Sumber keputusan penyedia teknologi dan kompatibilitas: [Node.js jadwal rilis](https://nodejs.org/en/about/previous-releases), [NestJS versions](https://docs.nestjs.com/faq/versions), [NestJS migrasi guide](https://docs.nestjs.com/migrasi-guide), [Rush pengelola paket](https://rushjs.io/pages/maintainer/package_managers/), [Rush PNPM integration](https://rushjs.io/pages/commands/rush-pnpm/), [PNPM workspaces](https://pnpm.io/workspaces/), [Prisma ORM release status](https://www.prisma.io/docs/orm/release-status), [Prisma ORM 7 persyaratan sistem](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [PostgreSQL kebijakan versi](https://www.postgresql.org/support/versioning/).

## 8. Struktur repository dan kode target

Struktur repository menyatukan backend dan frontend dalam satu monorepo, tetapi setiap aplikasi tetap memiliki batas source, dependency, konfigurasi, dan pengujian yang jelas. Struktur ini merupakan keputusan arsitektur yang disetujui Owner; penerapannya dilakukan bertahap dengan menjaga perilaku aplikasi, kontrak API, dan aturan bisnis tetap sama.

### 8.1 Struktur root

```text
repository/
├── docs/
│   ├── architecture/
│   ├── audit/
│   ├── guides/
│   └── implementation/
│       └── ImplementationProgress.md
│
├── apps/
│   ├── backend/
│   │   ├── src/
│   │   └── testing/
│   │
│   └── frontend/
│       ├── src/
│       ├── testing/
│       └── public/
│
├── packages/
│   ├── database/
│   └── shared/                 # hanya jika ada kode lintas aplikasi yang nyata
│
├── common/
│   ├── config/
│   │   └── rush/
│   └── scripts/                # launcher/tooling yang dikelola Rush
│
├── scripts/                    # otomasi khusus repository/proyek
├── .github/
│   └── workflows/
├── package.json
├── rush.json
├── tsconfig.base.json
└── konfigurasi root lainnya
```

- `docs/` menjadi pintu masuk dokumentasi. Peta dokumen berada di [Peta Dokumentasi](../README.md); satu-satunya tracker progres adalah `docs/implementation/ImplementationProgress.md`.
- `apps/backend/` adalah aplikasi NestJS; `apps/frontend/` adalah aplikasi Next.js untuk website publik dan Admin Dashboard. Keduanya berada dalam satu workspace dan berkomunikasi melalui kontrak API.
- `packages/database/` tetap menjadi package database tersendiri untuk Prisma schema, migrations, client, dan adapter database. Package ini tidak dipindahkan ke dalam aplikasi.
- `packages/shared/` hanya dibuat bila ditemukan kode netral yang benar-benar dipakai backend dan frontend. Package `contracts/` terpisah hanya dibuat bila kontrak lintas aplikasi memang membutuhkan lifecycle/versioning mandiri; jangan membuat package kosong atau menduplikasi DTO backend.
- `common/` dipertahankan untuk konfigurasi dan launcher workspace yang dikelola Rush. Pada repository ini, `common/config/rush/` dan `common/scripts/` adalah bagian tooling Rush; bukan tempat menampung kode bisnis atau semua file yang dianggap umum.
- `scripts/` di root berisi otomasi khusus proyek seperti setup lokal, pemeriksaan environment test, maintenance, dan provisioning. Subfolder dibuat berdasarkan kelompok script yang benar-benar tumbuh, bukan disediakan kosong.
- `.github/` berisi workflow CI dan script yang memang hanya digunakan oleh workflow GitHub. Konfigurasi root tetap di root bila tool mengharuskan lokasinya di sana.

Urutan folder root yang digunakan: dokumentasi, aplikasi, package, tooling bersama, script proyek, lalu konfigurasi integrasi repository.

### 8.2 Backend — `apps/backend/src/`

Backend menggunakan pengelompokan domain/module-first. Setiap modul memiliki batas domain yang jelas; lapisan dibuat sesuai kebutuhan nyata, bukan diwajibkan hadir pada setiap modul.

```text
src/
├── modules/
│   └── <domain>/
│       ├── application/        # use case dan orkestrasi
│       ├── domain/             # invariant, entity, policy, port
│       ├── http/               # controller dan DTO transport
│       └── infrastructure/    # adapter database/provider
│
├── platform/
│   ├── database/
│   ├── security/
│   ├── authorization/
│   ├── storage/
│   ├── audit/
│   └── support/
│
├── commands/                   # entry point CLI/operasional bila diperlukan
├── config/
└── main.ts
```

- Modul mengikuti kepemilikan domain dan lifecycle. Tidak setiap nama domain harus menjadi modul mandiri; penggabungan atau pemisahan ditentukan oleh ownership, transaction boundary, permission, dan lifecycle.
- Lapisan `application/`, `domain/`, `http/`, dan `infrastructure/` dipakai saat memang ada tanggung jawab tersebut. Modul kecil tidak perlu membuat folder kosong.
- Integrasi eksternal dan detail Prisma berada di adapter/infrastructure yang sesuai; aturan bisnis tidak dipindahkan ke frontend atau package shared.
- `platform/` menampung kapabilitas teknis lintas modul, bukan tempat memindahkan business logic domain.
- Nama file memakai konteks folder. Hindari pengulangan nama domain/folder, prefix proyek yang tidak perlu, dan pemecahan satu operasi menjadi banyak file tanpa alasan lifecycle.

### 8.3 Frontend — `apps/frontend/src/`

Frontend menggunakan feature/module-first. Folder `app/` khusus untuk routing dan konvensi Next.js; implementasi fitur ditempatkan pada `modules/`.

```text
src/
├── app/                        # route, layout, loading, error
├── modules/
│   └── <feature>/
│       ├── components/
│       ├── hooks/
│       ├── services/
│       └── types/
├── components/
│   ├── ui/
│   ├── layout/
│   └── shared/
├── hooks/                      # hook lintas fitur
├── lib/                        # utilitas teknis frontend
├── services/                   # integrasi umum ke backend
├── config/
└── types/                      # tipe umum frontend
```

- Tidak setiap feature harus memiliki seluruh subfolder. Buat hanya bagian yang digunakan.
- Komponen spesifik fitur tetap berada di modulnya; `components/ui`, `components/layout`, dan `components/shared` hanya untuk komponen yang memang digunakan lintas fitur.
- `app/` mengatur route dan composition halaman, bukan menjadi tempat seluruh implementasi bisnis fitur.
- Frontend menangani presentasi dan interaksi. Validasi otoritatif, permission, transaksi, dan aturan bisnis tetap berada di backend.

### 8.4 Pengujian di luar `src/`

Semua test aplikasi ditempatkan di `testing/`, terpisah dari source produksi. Struktur pengujian mengikuti domain/fitur agar subject dan cakupan mudah ditemukan.

```text
apps/
├── backend/
│   ├── src/
│   └── testing/
│       ├── unit/
│       ├── integration/
│       ├── http/
│       └── boundary/
│
└── frontend/
    ├── src/
    └── testing/
        ├── unit/
        ├── integration/
        └── e2e/
```

- Kategori test dipilih berdasarkan sifat pengujiannya; tidak perlu menggandakan test yang sama ke beberapa kategori.
- Pemindahan test harus mempertahankan seluruh skenario, assertion, fixture, dan tingkat integrasi. Tidak boleh menghapus test hanya untuk mempermudah migrasi.
- Konfigurasi Vitest/Node test, TypeScript, ESLint, Prettier, Next.js, NestJS, Rush, CI, dan Docker harus mengikuti lokasi baru. Perubahan path belum dianggap selesai sebelum seluruh import dan runner terverifikasi.
- File konfigurasi test yang dibutuhkan tool boleh tetap di root aplikasi, sedangkan file test dan fixture milik aplikasi berada di `testing/`.

### 8.5 Aturan penerapan struktur

1. Struktur ini adalah target repository, bukan instruksi membuat semua direktori kosong.
2. Audit isi dan dependency file sebelum rename/move; konsolidasikan file yang redundan dan pertahankan batas transaction, security, permission, serta lifecycle.
3. Perubahan lokasi tidak boleh mengubah route, API contract, schema/migration, business rule, permission, atau runtime behavior.
4. Setiap batch pemindahan harus memperbarui import, path alias, build/test/lint/format configuration, Rush project references, Docker/Compose, workflow CI, dan dokumentasi yang terdampak.
5. Validasi minimal mencakup pemeriksaan path/import, lint, build, typecheck, seluruh test yang relevan, dan CI exact-head. Jangan menyatakan migrasi selesai hanya karena Git rename berhasil.
6. `main` tetap tidak disentuh langsung; seluruh pekerjaan dilakukan pada branch remediasi dan PR #177 tetap Draft sampai Owner menyetujui langkah integrasi berikutnya.

## 9. Batas klaim implementasi dan release

Dokumen arsitektur ini menetapkan target sistem dan batas teknis. Keberadaan model/migrasi tidak membuktikan use case aplikasi, controller, API contract, authorization, frontend, atau production alur kerja telah terpenuhi. Status implementasi, exact SHA, CI/test, dan bukti environment hanya dicatat pada tracker `ImplementationProgress.md`.

- Keberadaan Prisma model/migrasi tidak membuktikan use case aplikasi, controller, API contract, authorization, frontend, atau production alur kerja sudah tersedia.
- Subset runtime pada suatu domain tidak menjadikan seluruh domain implemented.
- Setiap capability harus memiliki acceptance dan jenis evidence yang diwajibkan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md); exact source/test/CI evidence dan hasil environment dicatat pada `ImplementationProgress.md`.
- Runtime/deployment readiness, worker identities, storage/provider behavior, backup/restore, monitoring, dan incident runbook menjadi owner [Operasional Runtime](../runtime/RuntimeOperations.md).
- Katalog pengujian, kriteria penerimaan, gerbang rilis, risiko tersisa, dan bukti sign-off menjadi milik [Pengujian dan Rilis](../testing/TestingAndRelease.md).
- Status PR, commit SHA, CI run, module checkbox, dan verification date yang berubah disimpan hanya pada tracker `ImplementationProgress.md`.

## 10. Dokumen induk terkait

- [Model Domain](../domain/DomainModel.md) — aggregate, lifecycle, invariant, dan kepemilikan data.
- [Aturan Transaksi](../domain/DomainModel.md)
- [Database Schema](../database/DatabaseSchema.md) — field dan struktur fisik.
- [Kontrak API](../api/APIContracts.md) — endpoint, DTO, permission, dan error.
- [Spesifikasi Keamanan](../security/SecuritySpecification.md) — session, otorisasi, privasi, dan audit.
- [Operasional Runtime](../runtime/RuntimeOperations.md) — runtime, worker, provisioning, dan runbook.
- [Kontrak Integrasi Antar Modul](./SystemArchitecture.md#kontrak-integrasi-antar-modul) — port dan batas komunikasi.
- [Katalog Use Case](./SystemArchitecture.md#katalog-use-case-backend) — daftar kemampuan aplikasi.

### Kontrak Arsitektur, Use Case, dan Kepemilikan Data

## Kontrak Integrasi Antar Modul

> Model Operasional V1: persiapan PRE_TRIP dan koordinasi kehadiran ditangani NUN di luar Core. Operations hanya mempertahankan roster kru Departure sederhana dan fakta TripExecution yang memang sudah ada.


> Kontrak arsitektur integrasi untuk modular monolith. Dokumen ini menetapkan batas komunikasi, orkestrasi lintas domain, konteks transaksi, event/outbox, dan failure handling. Kontrak ini tidak mendefinisikan status implementasi antarmuka aplikasi atau event worker.

### 1. Prinsip integrasi

1. Satu NestJS modular monolith dan satu PostgreSQL database per instalasi NUN ADVENTURE.
2. Modul berkomunikasi melalui antarmuka aplikasi/query port yang dimiliki modul sumber; bukan melalui controller HTTP internal.
3. Modul hanya menulis tabel miliknya. Tidak ada cross-module Prisma update/delete.
4. Use case lintas modul boleh diorkestrasi oleh application service khusus. Orchestrator meminta operasi melalui interface pemilik data.
5. Bila konsistensi atomik lintas modul diwajibkan, seluruh operasi menggunakan satu konteks transaksi dari Unit of Work. Transaction context bersifat opaque pada application boundary; jangan mengekspos Prisma Client ke domain layer.
6. Sinkronisasi dipakai untuk keputusan yang harus diketahui sebelum transaksi commit (validasi, quote, capacity allocation). Event/outbox dipakai untuk pekerjaan setelah commit (email, provider delivery, indexing, webhook follow-up).
7. External efek samping tidak boleh dilakukan di dalam transaksi PostgreSQL.
8. Tidak ada distributed transaction/2PC pada V1. Jika kelak integrasi lintas deployment dibutuhkan, desain ulang menjadi explicit saga dengan compensating action dan idempotency.
9. Event adalah fakta yang sudah commit, bukan perintah untuk mengubah source state secara sewenang-wenang.
10. Public API dan Admin API adalah adapter presentation; keduanya memanggil use case aplikasi yang sama dengan policy/actor context berbeda.

### 2. Batas komunikasi dan kepemilikan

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
| CMS Team Profile | Media | CmsTeamProfileMediaPort | Mengaitkan media tanpa purpose CMS_CONTENT, CLEAN/PUBLIC, revision kepemilikan, atau cache/publication guard |
| CMS/Catalog Media Manager | Media | MediaPublicationApprovalPort (`MakeMediaPublic`, asset-wide same-purpose approval) | Mempromosikan asset PRIVATE→PUBLIC atau menghapus `public_delivery_blocked_at` tanpa permission domain, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN/purpose/owner-association checks, server-managed `updated_at`/expectedUpdatedAt, AuditEvent + OutboxMessage atomik, atau scanner/publish lock ordering |
| CMS Team Profile | Site Configuration | OfficialContactQuery | Menyalin nomor pribadi anggota tim atau menerima nomor tujuan dari query pengunjung |
| Public Website API | CMS Team Profile | PublishedTeamDirectoryQuery | Mengembalikan draft, PII, storage key, atau profil nonaktif |
| CMS Team Profile | Booking / Scheduling / Crew | Tidak ada command dependency pada V1 | Membuat Booking/PrivateTripRequest/Offer, capacity allocation, payment, atau CrewAssignment dari CTA WhatsApp |
| Operations | Crew | CrewProfileQuery | Mengakses field privat CrewProfile di luar scope atau membuat CrewAssignment/actual assignment alur kerja V1 |
| Domain modules | Audit | AuditRecordPort | Mengirim secret, token, full NIK, evidence binary ke metadata audit |
| Domain modules | Outbox | EnqueueOutboxPort | Mengirim notifikasi/pemanggilan penyedia sebelum commit |
| Outbox worker | Notification/provider adapters | DeliveryPort | Mengubah source state domain karena delivery gagal |

Setiap interface memiliki owner, input/output typed, actor context, resource scope, transaction behavior, error taxonomy, dan test contract. Untuk TeamMemberProfile, CMS memiliki seluruh operasi draft/publish/archive/reorder dan asosiasi media; website publik hanya membaca published projection. CTA WhatsApp dibentuk server-side oleh PublishedTeamDirectoryQuery dari published profile revision dan `SiteConfigurationRevision` kontak resmi; frontend hanya merender URL yang dikembalikan. Tidak ada command ke Booking, Scheduling, Payment, atau Crew.

#### 2.1 Batas instalasi dan workload internal

- Setiap installation memiliki database, runtime rahasia aplikasi, satu principal worker in-process dari trusted bootstrap, kredensial penyedia, dan callback ingress sendiri. Internal antarmuka aplikasi tidak menjadi jalur lintas instalasi.
- Worker di dalam proses aplikasi V1 menerima satu principal `SYSTEM_WORKER` stabil per instalasi hanya dari trusted application bootstrap; setiap handler/job type tetap dibatasi capability dan resource scope. Operasional Runtime mempertahankan database capability roles sempit untuk scan/variant/delivery/public-read/cleanup dan cache invalidation provider-only karena SQL grants/triggers menegakkan batas mutasi tersebut; ini bukan service deployment terpisah. `media_retention_manager` hanya digunakan untuk provisioning assignment yang disetujui. Jangan menambah role per job generik tanpa kebutuhan privilege yang nyata.
- Jika worker kelak dipisah menjadi proses/service pemasangan independen, principal dan authenticated channel (mTLS atau signed short-lived audience-bound credential dengan expiry/revocation/rotation) dibuat per batas proses tersebut. Principal tidak pernah berasal dari HTTP/queue metadata.
- Semua internal command mengikat principal ke installation lokal dan memuat ulang target/resource dari database. Payload/`actor_reference` hanya metadata, bukan credential. Unknown/expired/revoked/wrong-audience principal atau resource scope mismatch ditolak fail-closed.

### 3. Pola antarmuka aplikasi

Nama di bawah adalah target contract; nama class final boleh mengikuti konvensi repository selama kepemilikan dan perilaku tetap sama.

- **Query port**: read-only, tidak menimbulkan efek samping, mengembalikan projection minimal.
- **Command port**: mengubah state milik module owner; wajib actor/context, idempotency, dan transaction behavior eksplisit.
- **Orchestrator**: koordinasi beberapa module untuk satu use case; tidak memiliki tabel domain yang diorkestrasi.
- **TransactionRunner / UnitOfWork**: membuat satu transaksi PostgreSQL dan memberi konteks transaksi opaque ke repository/application adapters.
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

`TransactionContext` tidak boleh memuat permintaan/HTTP object, secret, atau business data bebas. Implementasi infrastructure boleh membungkus Prisma transaction client, tetapi tipe konkret Prisma tidak bocor ke domain/application contract.

### 4. Orkestrasi lintas modul

#### 4.1 Publikasi konten publik

Pembagian kepemilikan:
- CMS memublikasikan snapshot Page statis dan SiteConfiguration.
- Catalog memublikasikan snapshot TravelProduct dan halaman detail produk. Bukti Review TravelProduct dicatat sebagai append-only evidence per revision; command Review dan AuditEvent berada dalam transaksi yang sama, dan publish gate hanya menerima bukti untuk revisi draf yang sedang aktif yang persis sama.
- CMS tidak boleh menulis tabel Catalog; kartu produk pada homepage menggunakan CatalogPublishedReadPort.
- Row sumber Navigation/FAQ bukan sumber publik; SiteConfigurationRevision adalah snapshot global yang dipublikasikan.
- Row sumber Gallery bukan publikasi mandiri; asosiasinya harus disalin ke revision Page/SiteConfiguration/TravelProduct yang dipublikasikan.

Publikasi CMS Page:
1. CMS mengunci Page dan revisi draf yang sedang aktif.
2. Validasi expectedRevisionId, templateKey/templateVersion/schemaVersion, field wajib, slug, dan asosiasi media.
3. Verifikasi seluruh media berstatus CLEAN, visibility sesuai, dan terpasang pada revision ini dengan usage role yang diizinkan.
4. Dalam satu transaksi atomik, ubah revisi terbit sebelumnya menjadi SUPERSEDED, terbitkan draf, perbarui penunjuk/status pemilik, lalu simpan AuditEvent dan OutboxMessage.
5. Setelah commit, consumer cache/index memproses `cms.content.published.v1`. Kegagalan consumer dicoba ulang secara idempoten; publikasi tetap berstatus berhasil.

Publikasi SiteConfiguration membuat snapshot Header/Footer/Navigation/FAQ/SEO global dan mengganti pointer publik secara atomik. Pengeditan row sumber saja tidak mengubah output publik.

Keputusan produk memisahkan Header Menu dan Footer Menu untuk pengelolaan Owner serta menyediakan CTA utama Header yang dapat dikonfigurasi. Pada batas modul, CMS memiliki konten konfigurasi situs dan source Navigation; CMS tidak mengambil alih kepemilikan Page dari CMS atau metadata khusus resource perjalanan dari Catalog. Kontrak V1 menetapkan tepat dua grup menu (`HEADER` dan `FOOTER`) dengan item flat, diproyeksikan sebagai `headerNavigation` dan `footerNavigation`; `headerCta` adalah konfigurasi terpisah yang nullable. Target Navigation dapat berupa slug Page published (`PAGE`), URL absolut HTTP/HTTPS (`URL`), atau key route sistem yang tetap yang di-allowlist (`SYSTEM_ROUTE`; V1: `TRIP_CATALOG`). CMS menyimpan key, bukan path frontend; frontend memetakan key ke route aktual. `headerCta` tetap PAGE/URL. Proyeksi publik hanya membaca satu SiteConfiguration snapshot yang telah diterbitkan.

SEO global SiteConfiguration adalah default; metadata khusus tetap dimiliki resource owner (Page oleh CMS, TravelProduct/destinasi Catalog oleh Catalog) dan mengungguli default saat tersedia. Fallback ke default berlaku saat metadata khusus tidak tersedia. Dukungan teknis tiap resource harus ditutup dalam kontrak owner sebelum perubahan application port atau snapshot diterapkan.

Provisioning awal membuat SiteConfiguration PRIMARY, satu menu HEADER, satu menu FOOTER, dan item awal dalam satu transaksi hanya ketika SiteConfiguration PRIMARY belum ada. Jika konfigurasi sudah ada, provisioning menjadi tanpa perubahan: tidak menambal item yang hilang, membuat ulang item yang dihapus, menduplikasi menu, atau menimpa perubahan Owner. Setelah inisialisasi, CMS menjadi sumber kebenaran dan Owner mengelola data sumber menu; perubahan publik hanya berlaku setelah Draft → Preview → validasi → Publish atomik. Perilaku runtime dan starter content dirinci pada [Operasional Runtime](../runtime/RuntimeOperations.md). Tidak diperlukan layanan atau worker baru.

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
10. Commit satu transaksi. Checkout membuat Booking internal `PENDING_PAYMENT`; record ini belum ditampilkan pada workspace Booking operasional Admin dan pesertanya belum dihitung sebagai peserta terdaftar/manifest Departure. CapacityAllocation tetap menjadi hold kapasitas sementara selama jendela pembayaran dan dilepas tepat satu kali setelah expiry provider diverifikasi. Setelah Payment memverifikasi pembayaran awal DP 50% atau FULL 100% dan meminta transisi Booking menjadi `CONFIRMED`, Booking beserta seluruh peserta masuk workspace operasional. Booking yang pernah dikonfirmasi tetap tersedia sebagai riwayat sesuai lifecycle berikutnya.

Checkout mengirim `participants[]` dalam satu sesi website; backend memvalidasi satu object per peserta, jumlah sama dengan `participantCount`, seluruh field wajib dan satu `bookerAttestationVersion: NUN_WNI_GROUP_DATA_V1`, serta NIK valid dikirim sebagai teks dan terikat pada record peserta yang benar. Attestation ini adalah deklarasi WNI Booker, bukan verifikasi kewarganegaraan. Kebutuhan `registeredAddress` dihitung server dari `participantRequirements.registeredAddressRequired` pada published Trip snapshot: jika true, alamat wajib untuk semua peserta; jika false, alamat boleh NULL. Pengaturan ini merupakan konfigurasi operasional per Trip, bukan aturan Destination. CMS tidak dapat mengubah struktur formulir Booking. Tidak ada konfirmasi individual, participant intake token/invitation link untuk pelanggan, OTP, atau endpoint intake terpisah. Slot peserta sementara digunakan backend untuk menjaga konsistensi urutan dan identitas peserta selama checkout; tidak ada upload KTP. Booker tidak mendapat akses otomatis ke seluruh PII peserta hanya karena menjadi pemesan.

Urutan internal pembuatan Booking dan alokasi counter boleh mengikuti implementasi yang konsisten, tetapi seluruh perubahan harus berada dalam transaksi yang sama. Bila salah satu langkah gagal, seluruh perubahan termasuk counter/ledger, Booking/peserta, PaymentObligation, CapacityAllocation, access grant, AuditEvent, dan OutboxMessage harus di-rollback. Checkout identitas tidak membuat upload atau evidence claim. Jangan memanggil email/payment provider sebelum commit.

> Kontrak detail dan gerbang desain saat ini: [checkout dan identitas peserta Design V1](../runtime/RuntimeOperations.md). Context checkout publik V1 terikat pada satu Departure (Open Trip maupun Private Trip katalog) dan participant_count; PrivateTripOffer bukan target checkout V1. Setelah checkout selesai, context tidak digunakan untuk akses Booking; akses pelanggan memakai `PublicBookingAccessGrant` yang terpisah.

#### 4.2.2 Konfirmasi Booking dan manifest Departure

Konfirmasi Booking tidak membuat row attendance dan tidak memanggil Operations attendance port. Setelah Booking menjadi `CONFIRMED`, row peserta menjadi eligible untuk manifest Departure selama CapacityAllocation terkait masih memenuhi syarat. Operations membaca data tersebut melalui manifest query/read interface; Operations tidak menyalin row peserta ke aggregate attendance.

Konfirmasi kehadiran personal, penanganan keterlambatan, dan koordinasi PRE_TRIP bebas tetap menjadi tanggung jawab NUN; Core V1 tidak menyimpan check-in, status hadir/tidak hadir, atau hasil keberangkatan aktual. Namun Notification/Outbox dapat mengirim template transaksi yang disetujui: konfirmasi pembayaran per peserta, pengingat H-7/H-3 untuk saldo belum lunas, pemberitahuan FORFEITED final H-2, dan informasi keberangkatan yang disetujui Owner. WhatsApp Automation bersifat opsional dan OFF secara default.



#### 4.2.1 Kepemilikan Identity dan PII checkout

Field peserta checkout, enkripsi/masking NIK, larangan foto KTP, kebijakan usia/WNI, dan kontrol pembacaan data sensitif dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md) serta [Aturan Bisnis](../business/BusinessRules.md). Request/response dan validasi field dimiliki [Kontrak API](../api/APIContracts.md). Kontrak integrasi ini hanya menetapkan orkestrasi aplikasi Booking dan batas persistence peserta. Tidak ada identity service peserta, intake link, atau alur unggah bukti baru.
#### 4.3 Penerimaan Private Trip Offer (warisan/ditunda)

> Legacy/deferred; tidak diimplementasikan untuk NUN V1. Private Trip publik tidak membuat PrivateTripRequest/Offer dan tidak dikonversi dari Offer menjadi Booking. Seluruh urutan/orchestrator di bawah adalah referensi historis untuk persistence legacy saja; jangan dipakai sebagai V1 implementation path.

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
7. Simpan PaymentTransaction, alokasi peserta, perubahan PaymentObligation/Booking, idempotency result, AuditEvent, dan OutboxMessage dalam satu batas transaksi. Tidak ada Operations registration port atau attendance write.
8. Finance hanya membaca fakta Booking, PaymentTransaction, PaymentException/Application/Resolution, RefundPayout, RefundPayoutException, dan rekonsiliasi; Finance tidak memutuskan atau mengubah status Payment/Booking.

Jika implementasi tidak dapat mempertahankan satu transaksi lintas modul untuk transaksi yang wajib atomik, jangan diam-diam mengubahnya menjadi beberapa commit. Buat RFC konsistensi/compensation terlebih dahulu.

#### 4.4.1 Webhook Midtrans dan pengakuan pembayaran otomatis

1. Payment adapter menerima callback Midtrans di luar transaksi bisnis; validasi signature/authenticity, timestamp, order/reference, status, nominal, dan currency sebelum payload dianggap sebagai bukti provider.
2. Callback dengan signature tidak valid ditolak dan dicatat sebagai security event; callback tersebut tidak membuat PaymentTransaction maupun PaymentException.
3. Provider event/reference unik dan diproses idempoten. Callback duplikat mengembalikan hasil pemrosesan sebelumnya tanpa membuat transaksi atau alokasi kedua.
4. Untuk dana aktual dengan status provider yang sah dan nominal/tahap yang tepat, jalankan alur pengakuan Midtrans: klaim idempotensi provider, lock resource sesuai urutan kanonis, buat satu PaymentTransaction, ledger alokasi peserta, hitung ulang obligation, dan transisi Booking jika memenuhi syarat; tidak ada PaymentSubmission/PaymentVerification manual.
5. Dana aktual yang valid tetapi tidak dapat diakui—misalnya underpayment, overpayment, tahap/referensi tidak cocok, atau pembayaran yang benar-benar terjadi setelah `validUntil`—dicatat sebagai PaymentException. Waktu penerimaan callback tidak boleh dianggap sebagai waktu pembayaran; gunakan timestamp transaksi provider yang terautentikasi untuk membedakan callback terlambat atas transaksi sebelum deadline dari pembayaran yang benar-benar terjadi setelah deadline. Jika Booking sudah EXPIRED/CANCELLED atau kapasitas telah RELEASED, callback tidak mengaktifkan Booking/mengambil kapasitas kembali secara otomatis; kasus masuk rekonsiliasi dan pemulihan Admin terpisah. Jangan membuat PaymentTransaction, mengonfirmasi Booking, mengubah obligation menjadi PAID, atau mengalokasikan dana sebelum penyelesaian yang sah.
6. Pemanggilan API Midtrans, retry provider, dan pengiriman notifikasi tidak boleh dilakukan saat lock/transaksi PostgreSQL masih terbuka. Efek setelah commit dijalankan melalui adapter/Outbox sesuai kebutuhan.

#### 4.4.1.1 Callback dan aktor penyedia yang terikat pada instalasi

- Rute callback pembayaran, merchant ID/environment, Signature Secret Key, identitas adapter provider, inbox, dan namespace idempotency disediakan untuk setiap instalasi. Rute harus menentukan satu instalasi lokal sebelum membaca referensi resource bisnis; handler callback bersama tidak boleh mencari ke database klien lain.
- Nilai `tenantId`, `installationId`, actor, Booking ID, PaymentObligation ID, amount, currency, status, atau destination yang dikirim callback bukan sumber kebenaran. Adapter terlebih dahulu memverifikasi signature provider menggunakan secret milik instalasi, lalu mencari `order_id` yang diterbitkan server di dalam instalasi tersebut dan membandingkan transaction ID, merchant/environment, stage, amount, currency, serta status provider dengan `PaymentInstruction` lokal.
- Callback dengan signature valid tetapi order tidak dikenal, merchant/environment salah, stage/amount/currency tidak cocok, atau resource tidak sesuai harus ditolak atau dikarantina sebagai peristiwa integritas/keamanan. Callback tersebut tidak boleh memicu pencarian ke instalasi lain atau membuat fakta sumber. Allowlist IP provider hanya menjadi pertahanan tambahan.
- Referensi aktor `PROVIDER` adalah identitas adapter yang telah dikonfigurasi dan diverifikasi untuk instalasi tersebut; raw header, field callback, dan label aktor dari pengguna tidak pernah digunakan. Callback provider tidak memiliki cookie/session Admin dan tidak diautentikasi dengan kebijakan Origin/CSRF browser. Callback provider wajib dipisahkan dari rute browser-cookie/capability. Hanya rute dan method callback yang dikonfigurasi secara persis yang boleh dikecualikan dari middleware Origin browser; callback tetap wajib melewati verifikasi signature provider serta pengikatan merchant/environment/order sebelum diterima secara durable ke inbox. Tidak boleh ada wildcard `/webhooks/*` atau bypass POST generik.

#### 4.4.2 Rekonsiliasi PaymentException

- PaymentException pada NUN V1 hanya berasal dari event/callback Midtrans yang signature-nya valid atau hasil Get Status Midtrans yang diverifikasi server. Pesan/screenshot pelanggan melalui WhatsApp tidak membentuk receipt dan tidak boleh menjadi sumber fakta pembayaran.
- Admin dapat menelusuri exception dan meminta Get Status Midtrans melalui jalur rekonsiliasi PaymentAttempt yang sudah tersedia. Admin tidak menggabungkan receipt, tidak membuat PaymentTransaction, dan tidak menandai lunas secara manual. Jika status provider masih UNKNOWN/tidak tersedia, exception tetap terbuka untuk pemeriksaan berikutnya.
- Hanya status Midtrans yang terverifikasi, dengan merchant/environment, order reference, amount, currency, stage, dan provider transaction timestamp yang cocok, dapat membentuk PaymentTransaction serta alokasi peserta secara atomik/idempoten. Pembayaran yang provider timestamp-nya sebelum cutoff H-3 tetap dapat diakui walaupun webhook terlambat; timestamp callback bukan pengganti timestamp transaksi provider.
- Under/overpayment, duplikasi, transaksi yang tidak dapat diterapkan, dan mismatch tetap dicatat sebagai exception. Pengembalian kelebihan dana hanya melalui RETURN_FUNDS setelah transfer benar-benar dilakukan dan diverifikasi; tidak ada pengakuan pembayaran manual.
- Booking EXPIRED/CANCELLED atau CapacityAllocation RELEASED tidak dapat diaktifkan kembali otomatis. Exception tidak memberi jalur pemulihan kapasitas atau penerapan receipt secara manual.
- RETURN_FUNDS memerlukan payout reference dan proof `REFUND_PROOF` yang diunggah melalui intent terikat pada `PaymentExceptionReturnPayoutAttempt` yang sama; payout attempt harus dimiliki PaymentException yang sedang diselesaikan. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent dilakukan atomik. CLOSE_DUPLICATE/CLOSE_INVALID memerlukan alasan dan referensi bukti sumber yang sudah tersimpan, bukan upload REFUND_PROOF baru. PaymentExceptionResolution bersifat append-only.

#### 4.4.3 Batas retensi dan worker

Kebijakan retensi dan otorisasi dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md); struktur fisik typed subject/assignment dimiliki [Database Schema](../database/DatabaseSchema.md); worker retensi Media/Finance, Legal Hold, lease/fencing, dan batas tindakan destruktif dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md). Pengakuan pembayaran tidak boleh membuat assignment retensi generik Booking/Participant atau memicu efek samping worker di dalam transaksi pembayaran. Cleanup 7 hari untuk abandoned checkout merupakan job terbatas yang terpisah: hanya menghapus/anonymize PII pada checkout yang tidak pernah menghasilkan pembayaran sukses dan telah direkonsiliasi terminal; ia tidak memakai generic RetentionAssignment V1 atau menghapus fakta finansial/audit.
#### 4.5 Customer cancellation, operator cancellation, refund

- Customer cancellation: Booking menangani permintaan dan review. Scheduling hanya menerima perintah release setelah keputusan/policy mengizinkan. Payment menangani Refund dan payout terpisah.
- Operator Departure cancellation: Scheduling memiliki Departure, cancellation event/resolution, dan CapacityAllocation. Scheduling mengambil affected Booking IDs melalui Booking query/lock port, lalu mengorkestrasi `Booking.CancelByOperator` atau `Booking.Reschedule` dan `Payment.CreateOperatorRefunds` melalui command ports dalam konteks transaksi yang sama. Payment menjalankan payout setelah commit dan menerbitkan `refund.payout.succeeded.v1`; Scheduling mengonsumsi event tersebut untuk menutup resolution setelah seluruh payout yang diwajibkan sukses. Tidak ada direct write ke tabel Booking/Payment oleh Scheduling.
- Persetujuan Refund tidak sama dengan pencairan dana. Payment mencatat pencairan berhasil setelah transfer benar-benar berhasil dan bukti/referensi tersedia.
- Kebijakan pembatalan peserta mengikuti immutable RefundPolicyCalculationSnapshot: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, H-6 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait. Backend menghitung nominal eligible; Admin hanya approve seluruh nominal tersebut atau reject, tidak ada discretionary partial approval. Reschedule maksimal satu kali per peserta; cutoff normal paling lambat H-7 dari Departure aktif asal, dengan Admin-assisted WhatsApp exception setelah cutoff. Sisa kewajiban hanya wajib lunas sebelum perpindahan bila Departure target H-3 atau lebih dekat; target lebih jauh mengikuti deadline H-3 target. Refund dibuat per peserta; setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama dan source amount tidak boleh melebihi refundable share alokasi tersebut. Pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering. Satu Refund yang disetujui hanya memiliki satu payout sukses; payout attempt gagal dicatat terpisah.

#### 4.5.1 Reschedule atas permintaan pelanggan

- Pelanggan menghubungi Admin melalui WhatsApp resmi; tidak ada formulir/public endpoint reschedule. Admin mencatat `POST /admin/bookings/{bookingId}/reschedules` dengan participantReferences[], target Departure, requestReceivedAt, reason, Idempotency-Key, dan approval khusus bila request melewati cutoff H-7.
- Satu Booking dapat memiliki peserta pada beberapa Departure. `bookings.departure_id` tetap Departure asal checkout; Booking module memiliki `BookingParticipantDepartureAssignment` per peserta. Hak satu kali reschedule dan riwayat melekat pada `participant_reference`; peserta yang tidak dipindahkan tidak menggunakan haknya.
- Cutoff normal paling lambat H-7 dari assignment aktif asal; Admin-assisted WhatsApp exception dapat melewati cutoff dengan approval. Jika target H-3 atau lebih dekat, remainingAmount wajib lunas/terverifikasi sebelum execute; jika target lebih dari H-3, saldo boleh tersisa dengan deadline H-3 target.
- Booking module memiliki assignment dan request history; Scheduling memiliki CapacityAllocation per cohort Booking+Departure dan membership peserta. Booking module memanggil Scheduling reserve/join/release command ports. Semua Departure sumber/tujuan dikunci UUID menaik, lalu Booking, participants/assignments, PaymentObligation, dan allocations/memberships dalam satu TransactionRunner.
- Payment tetap satu PaymentObligation per Booking. FULL/DEPOSIT aggregate; BALANCE dapat aggregate hanya selama Booking masih satu active Departure cohort atau participant-scoped menggunakan booking_participant_id pada PaymentAttempt/PaymentTransaction. Setelah peserta split ke beberapa Departure, BALANCE wajib participant-scoped. PaymentAllocation ledger tetap membuktikan pembagian dana. Satu attempt BALANCE non-terminal pada obligation memblokir attempt BALANCE lain untuk mencegah overlap.
- Target cohort di-reserve/join sebelum source membership dilepas. Kapasitas Departure V1 dihitung per peserta; GROUP adalah legacy/deferred dan tidak digunakan untuk Departure baru. Assignment lama RELEASED dan assignment sequence 2 ACTIVE dibuat hanya untuk peserta yang dipindahkan. Harga/snapshot/grand_total/participant_count/Booking reference tidak berubah.
- H-3 processor memakai assignment Departure/deadline per peserta, bukan bookings.departure_id tunggal. Forfeiture peserta melepas tepat satu membership/slot melalui Scheduling command port; kapasitas V1 dihitung per peserta, bukan per kelompok.
- Admin UI menampilkan per peserta current Departure, hak reschedule, jalur request, saldo, dan status pelunasan; Booker payment page dapat memulai BALANCE untuk satu participantReference atau aggregate. Kode peserta bukan autentikasi; verifikasi pemohon tetap dilakukan melalui WhatsApp terdaftar.
- Setiap mutasi assignment, capacity membership/counter, payment state, AuditEvent, Outbox, dan idempotency result atomik. Tidak ada direct cross-module table write.

#### 4.6 Operations dan Departure History



 > Kontrak roster kru saat ini: Operations memiliki roster kru sederhana yang dibatasi pada Departure sesuai [Spesifikasi Roster Kru Departure Sederhana](./SystemArchitecture.md). Tidak diperlukan Scheduling overlap port, katalog CrewRole, lifecycle rencana, atau handoff TripExecution. CrewProfile tetap terpisah dari identitas User; penulisan tabel lintas modul secara langsung tidak diizinkan.

 > Kontrak cakupan operasional PRE_TRIP saat ini: tidak ada persistence operasional PRE_TRIP atau gerbang readiness. Panduan peserta merupakan konten editorial CMS yang sudah tersedia; koordinasi offline tetap menjadi proses NUN.

Operations membaca BookingParticipant melalui ManifestParticipantQuery yang hanya mengembalikan Booking CONFIRMED, BookingParticipant ACTIVE dengan BookingParticipantDepartureAssignment ACTIVE dan CapacityAllocationParticipant ACTIVE pada Departure yang diminta. `bookings.departure_id` hanya Departure asal checkout dan bukan filter manifest setelah reschedule parsial. Booking PENDING_PAYMENT/CANCELLED/EXPIRED, participant CANCELLED/FORFEITED, assignment/membership RELEASED tidak masuk manifest aktif. Manifest adalah read model dari Booking dan Scheduling, bukan salinan attendance. NUN mengonfirmasi kehadiran dan mengoordinasikan peserta secara personal melalui kanal operasional seperti WhatsApp.

TripExecution completion adalah orchestrasi Operations: Operations menulis TripExecution, memanggil `Scheduling.CompleteDeparture` untuk status Departure, dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED yang memiliki allocation ACTIVE; Booking menulis BookingStatusHistory. Semua command ports berbagi konteks transaksi. Abort memanggil `Scheduling.AbortDeparture` tetapi tidak mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar alur kerja Core; Core hanya mencatat lifecycle ABORTED dan Departure History. Operations tidak menulis tabel Booking atau Scheduling secara langsung.

Departure History dimiliki Operations dan difinalisasi melalui Admin use case terpisah setelah Departure terminal (dan operator-cancellation event CLOSED). Snapshot membaca data Booking, Scheduling, dan Crew melalui query ports; Operations hanya menulis tabel History miliknya. Snapshot bukan status kehadiran fisik.

#### 4.7 Pembacaan Finance dan rekonsiliasi

Finance membaca fakta Booking, PaymentTransaction, antrean/penerapan/penyelesaian PaymentException, RefundPayout, RefundPayoutException VERIFIED, dan Outbox melalui kontrak kueri/model baca yang eksplisit. `PaymentExceptionResolution RETURN_FUNDS` finalized adalah canonical exception-return cash-out source terpisah dari successful RefundPayout; `RefundPayoutException VERIFIED` adalah exceptional refund cash-out source terpisah. Finance menulis Expense, FinanceAdjustment, ReconciliationRecord, dan ReconciliationReversal. ReconciliationReversal hanya melakukan full unmatch append-only, memakai source/original-match lock, alasan/bukti/idempotency/AuditEvent, tidak membebaskan statement-line identity, dan menghitung ulang net source ceiling tanpa mengubah data sumber Payment/Booking. SYSTEM_IMPORT berjalan hanya melalui internal workload command dengan provenance batch/row/hash/workload dan idempotency wajib.


### 5. Batas transaksi dan kepemilikan urutan lock

Batas transaksi kanonis, urutan lock, isolation, concurrency, retry, dan rollback dimiliki [Model Domain](../domain/DomainModel.md). Bagian ini hanya menetapkan application port dan orkestrasi lintas modul; tidak boleh menerbitkan daftar lock order kedua. Orkestrasi baru yang mengubah kepemilikan lock harus lebih dahulu ditinjau pada [Model Domain](../domain/DomainModel.md) dan ditambahkan ke kriteria penerimaan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md).
### 6. Envelope event Outbox

Event name berikut adalah konvensi rancangan, bukan bukti event telah diproduksi:

| Jenis event | Pemilik | Diterbitkan setelah |
|---|---|---|
| `cms.content.published.v1` | CMS Page/SiteConfiguration | Commit revision Page atau SiteConfiguration yang dipublikasikan. |
| `cms.content.unpublished.v1` | CMS Page/SiteConfiguration | Owner berubah ke UNPUBLISHED sementara revisi yang telah diterbitkan dan histori tetap dipertahankan. |
| `cms.team_member.published.v1` | CMS Team Profile | Commit penunjuk revisi terbit TeamMemberProfile. |
| `cms.team_member.unpublished.v1` | CMS Team Profile | Aggregate berubah menjadi INACTIVE. |
| `cms.team_member.archived.v1` | CMS Team Profile | Aggregate berubah menjadi ARCHIVED. |
| `cms.team_member.reordered.v1` | CMS Team Profile | Commit perubahan sortOrder/generasi direktori. |
| `media.asset.upload_authorized.v1` | Media | CMS/Catalog membuat upload intent privat yang diotorisasi server; MediaAsset, IdempotencyRecord, AuditEvent, dan Outbox di-commit atomik sebelum create-only upload capability diterbitkan. |
| `media.asset.cleanup_candidate.permintaaned.v1` | Media | Penerbitan upload target gagal setelah intent di-commit; consumer memuat ulang intent yang telah dicabut dan memeriksa tidak adanya reference/Legal Hold sebelum reservasi cleanup. Event ini belum merupakan reservasi orphan-delete. |
| `media.asset.scan_permintaaned.v1` | Media | Penyelesaian upload terverifikasi mengikat exact object version, mengubah UploadIntent AUTHORIZED→UPLOADED, dan memasukkan Outbox secara atomik; consumer memuat ulang metadata otoritatif dan hanya memindai versi yang telah dipin. |
| `media.asset.scan_state_changed.v1` | Media | Scanner terautentikasi meng-commit transisi terminal scan state beserta provenance. |
| `media.asset.public_delivery_approved.v1` | Media | Command MakeMediaPublic yang berizin meng-commit PRIVATE→PUBLIC atau mengosongkan `public_delivery_blocked_at` setelah pemeriksaan purpose/CLEAN/owner-association; AuditEvent dan Outbox di-commit atomik. |
| `finance.evidence.archive.permintaaned.v1` | Finance/Retention — future target | Future target only; tidak diproduksi pada NUN V1. Jika scope disetujui kelak, reservasi Finance archive dan snapshot typed source-map lengkap di-commit sebelum tahap worker copy terpisah. |
| `finance.evidence.original_delete.permintaaned.v1` | Finance/Retention — future target | Future target only; tidak diproduksi pada NUN V1. Jika scope disetujui kelak, event hanya diterbitkan setelah generasi FinanceEvidenceArchive immutable berstatus VERIFIED dan pemetaan source lengkap; penghapusan tetap tahap worker terpisah. |
| `media.asset.orphan_cleanup.permintaaned.v1` | Media | Reservasi orphan-cleanup dan Outbox di-commit atomik untuk object EXPIRED/REVOKED tanpa reference dan tanpa Legal Hold. |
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
 "correlationId": "opaque-permintaan-id",
 "causationId": "optional-event-or-command-id",
 "payload": {
 "bookingReference": "BK-2027-000001"
 }
}
```

Payload wajib minimal dan versioned. Jangan memasukkan password, session token, MFA/recovery secret, full NIK, evidence binary, payment proof, atau participant PII yang tidak dibutuhkan consumer. Consumer mengambil detail melalui owner query contract dengan workload authorization.

### 7. Penyajian, percobaan ulang, dan kebijakan kegagalan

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
- Operasi yang response-nya dapat berubah setelah commit menyimpan DTO snapshot tersanitasi sebagai nullable `IdempotencyRecord.response_snapshot` dalam transaksi yang sama; `response_reference` tetap tidak berubah. Snapshot lama yang tidak tersedia menghasilkan `IDEMPOTENCY_RESULT_UNAVAILABLE` tanpa membaca latest state atau mengulang mutasi; operasi dengan response deterministik boleh merekonstruksi hanya dari payload kanonis.
- Unique violation: interpretasikan sesuai constraint bisnis; jangan retry tanpa analisis.
- Deadlock/serialization failure: retry seluruh use case secara terbatas dengan jitter bila operasi idempotent.
- Kegagalan provider: retry melalui Outbox worker, bukan pada permintaan transaksi sumber.
- Kegagalan AuditEvent pada operasi fail-closed: rollback operasi sensitif.
- Kegagalan pemindaian Media: asset tetap tidak dapat dipublikasikan; tidak ada fallback ke public URL.


### 9. Kepemilikan observability

Korelasi lintas permintaan/event, structured logging, metrics, tracing, redaction, alerting, dan incident response dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md). Bagian ini tidak menetapkan standar observability kedua; antarmuka aplikasi hanya meneruskan correlation/permintaan context yang diwajibkan kontrak tersebut.

### 10. Kepemilikan penerimaan integrasi

Pengujian rollback lintas modul, konteks transaksi, concurrency, Outbox delivery, provider failure, authorization-negative, dan event redaction dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md). Lampiran ini hanya menunjukkan batas interaksi yang harus diuji; tidak memelihara katalog test kedua.

### 11. Kepemilikan ketergantungan dan aktivasi

Kepemilikan modul dan arah ketergantungan ditetapkan oleh [Arsitektur Sistem](./SystemArchitecture.md). Workflow bisnis dimiliki [Aturan Bisnis](../business/BusinessRules.md); capability/status API dimiliki [Kontrak API](../api/APIContracts.md); security gate dimiliki [Spesifikasi Keamanan](../security/SecuritySpecification.md); aktivasi provider/worker/environment dimiliki [Operasional Runtime](../runtime/RuntimeOperations.md); acceptance dan release gate dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md). Bagian ini hanya menetapkan application port dan perilaku orkestrasi, bukan daftar readiness atau tracker implementasi kedua.
### 12. Kepemilikan siklus hidup MediaAsset

Purpose MediaAsset, upload/claim, scan, delivery, cleanup, retention, Legal Hold, Finance archive, lock order, dan lifecycle worker/Outbox ditetapkan oleh [Operasional Runtime](../runtime/RuntimeOperations.md), sedangkan constraint purpose/association/DDL dimiliki [Database Schema](../database/DatabaseSchema.md). Bagian ini tidak menggandakan API atau tahapan worker Media; domain lintas modul menggunakan typed Media application port yang dijelaskan pada [Kontrak Integrasi Antar Modul](./SystemArchitecture.md#kontrak-integrasi-antar-modul).

## Katalog Use Case Backend

> Katalog use case backend V1. Nama use case pada katalog ini menjelaskan capability dan menjadi acuan lintas API, authorization, keterlacakan, serta pengujian. Nama application service adalah tanggung jawab arsitektur target; kontrak use case tidak menjadi bukti implementasi. Keputusan bisnis NUN yang telah disetujui mengikuti [Aturan Bisnis](../business/BusinessRules.md).

### 1. Cara membaca

Setiap use case mencatat aktor, prasyarat, hasil, invariant/transaksi, permission, dan skenario pengujian minimum. Detail payload mengikuti [Kontrak API V1](../api/APIContracts.md); urutan lock dan rollback mengikuti [Spesifikasi Transaksi](../domain/DomainModel.md); status mengikuti [Katalog Lifecycle](../domain/DomainModel.md).

- **Public**: pengunjung/pemesan tanpa akun pelanggan.
- **Admin**: staf dengan session aktif dan permission backend.
- **System**: worker terautentikasi melalui mekanisme workload/service identity.
- **Provider**: sistem eksternal, hanya bila integrasi provider benar-benar diaktifkan.
- Permission selalu diperiksa server-side. Role adalah konfigurasi pemetaan permission, bukan aturan domain.
- Nama service di kolom tanggung jawab adalah nama konseptual yang boleh disesuaikan saat implementasi; kontrak kepemilikan dan perilaku tidak boleh hilang.
- (self-service password reset) serta invitation lifecycle terkait mensyaratkan encrypted outbox delivery, CSRF/session binding untuk mutasi Admin, dan PostgreSQL concurrency/rollback tests. First Owner bootstrap adalah deployment command terpisah dan bukan endpoint public/Admin; eksekusi production mengikuti prosedur deployment satu kali.

### 2. API bootstrap, Health, dan Database

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Bootstrap API | System; konfigurasi valid | Composition root memuat feature modules, config, permintaan context, validation, exception mapping | Fail-fast untuk konfigurasi wajib; tidak membuka secret pada error | Missing config, invalid config, permintaan ID, DTO whitelist, safe error |
| Liveness | Public/monitor; proses hidup | Mengembalikan status proses tanpa dependency check | Tidak gagal hanya karena database down | Liveness tetap sukses saat DB unavailable |
| Readiness | Monitor; API berjalan | Memeriksa dependency kritis yang diperlukan untuk melayani permintaan | Tidak membocorkan host/credential/query | DB down menghasilkan not-ready; DB pulih menghasilkan ready |
| Apply schema migrasi | Deployment identity | Migration runner menerapkan perubahan schema | Migration terurut; tidak ada drift Prisma/DDL/catalog | Clean deploy, upgrade dari baseline, catalog assertion |
| Close database connection | System; shutdown | Menutup Prisma pool dengan graceful shutdown | Tidak menerima pekerjaan baru saat shutdown | Shutdown menutup koneksi dan tidak meninggalkan worker aktif |

### 3. Identitas dan Akses

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Login password | Admin; akun ACTIVE | Verifikasi credential, audit outcome, buat session atau MFA challenge | Session token hanya cookie; DB menyimpan hash; MFA-enabled tidak memperoleh full session sebelum challenge selesai | Valid/invalid password, disabled user, enumeration resistance, audit |
| Complete MFA login | Admin; MFA_PENDING challenge valid | Verifikasi TOTP dan aktifkan session | Challenge expiry pendek; counter TOTP dikonsumsi atomik; replay/parallel replay ditolak | Expired challenge, valid/invalid code, replay, race |
| Login recovery | Admin; MFA_PENDING challenge valid | Verifikasi dan konsumsi satu recovery code | Recovery code hash-only, single-use atomik, audit tanpa secret | Valid/invalid/reused code, concurrent consumption |
| Logout | Admin; session aktif atau cookie opsional | Revoke session dan clear cookie | Idempoten; session revoked tidak dapat dipakai ulang | Logout dua kali, revoked session rejected |
| Read current identity | Admin; session valid | Profil minimal, effective permissions, MFA status aman | Tidak mengembalikan token, hash, secret, atau PII yang tidak perlu | Permission list, revoked/expired session, response redaction |
| Enroll MFA | Admin; authenticated full session; current-user self scope | Buat enrollment pending dan tampilkan secret/URI satu kali | Secret terenkripsi; belum aktif sebelum verifikasi | Secret tidak tersimpan plaintext, pending credential tidak aktif sebelum verifikasi dan diganti secara aman saat enrollment baru dimulai, audit |
| Verify MFA enrollment | Admin; authenticated full session; current-user self scope; enrollment pending | Aktifkan credential dan keluarkan recovery codes sekali | TOTP replay protection; revoke session lain sesuai kebijakan keamanan | Valid/invalid code, repeated code, session revocation, recovery disclosure once |
| Rotate recovery codes | Admin; authenticated full session; current-user self scope; fresh TOTP step-up | Buat set baru dan invalidasi semua code lama | Atomic replacement; hanya hash tersimpan | Old codes invalid, new codes single-use, race |
| MFA credential revoke/replace (deferred policy gate) | ZiroCraft kebijakan keamanan owner; bukan operasi Admin V1 | Tidak ada endpoint V1; setiap alur kerja masa depan harus mengikuti policy | Current-user recovery-code rotation bukan credential revoke/replace; Admin-assisted reset tetap diblokir sampai independent identity verification, dual control, notification, session revocation, dan forced re-enrollment disetujui | Lihat skenario autentikasi pada Pengujian dan Rilis; no unauthorized endpoint/bypass |
| Revoke sessions | Admin/system; alasan sah | Revoke satu atau seluruh session user | Suspend/disable/credential compromise mencabut semua session termasuk MFA_PENDING; revoke-all atomik/idempoten | Revoke-all race, old cookie denied, pending challenge denied |
| First Owner bootstrap | Authorized ZiroCraft deployment identity only | One-time deployment command creates INVITED User, fixed Owner grant, invitation, and BOOTSTRAP AuditEvent | No HTTP bootstrap endpoint/default credential; installation lock + operation reference; role from versioned catalog; acceptance sets password and activates account; privileged access blocked until TOTP enrollment verified | Empty/non-empty install, unauthorized actor, duplicate/concurrent bootstrap, idempotency conflict, invitation expiry/replay, audit rollback |
| Password reset | ACTIVE User; verified email | Self-service reset permintaan and token confirmation | Generic response; hash-only 15-minute single-use token; reset + revoke all sessions + AuditEvent atomic; MFA unchanged; no auto-login | Enumeration, token expiry/replay, wrong account, rate limit, concurrent confirm, session revoke, audit rollback |
| Change own password | ACTIVE User; full session | Verify current password and set new password | Same-session TOTP step-up when MFA enabled; revoke all sessions and clear cookie; no Admin target-user password mutation | Wrong current password, missing/stale step-up, password policy, concurrent change, session revocation, audit |
| Last privileged operator recovery | ZiroCraft break-glass deployment operators; two-person approval | Controlled recovery runbook only; no API endpoint | Independent installation-owner verification, time-bound scoped deployment identity, BOOTSTRAP audit, forced MFA re-enrollment, post-event review; denied if verification fails | Single-operator attempt denied, invalid approval, expired authorization, duplicate operation, audit integrity, no bypass |
| Read staff directory | Admin; `identity.user.read` | Mengembalikan daftar staf dengan filter/pagination allowlist dan field minimum | Tidak menampilkan credential, session secret, MFA/recovery secret, invitation/reset token, atau PII yang tidak diperlukan; User status tetap terlihat sesuai permission | Missing permission, invalid filter, pagination bounds, response redaction, lifecycle status visibility |
| Manage staff lifecycle | Admin; `identity.user.manage` | Suspend, reactivate SUSPENDED, disable terminal; activation hanya melalui invitation accept | Suspend/disable + revoke all sessions + AuditEvent satu transaksi; reactivation tidak memulihkan session; self-suspend/self-disable denied; histori dipertahankan | Transition matrix, stale session/MFA_PENDING, effective permission recomputation on next permintaan, audit rollback, concurrency |
| Admin-assisted MFA recovery policy gate | ZiroCraft security operator; independent identity verification required | Future alur kerja only; no V1 endpoint until kebijakan keamanan is approved | Separate from self-service recovery rotation; define identity verification, dual control decision, out-of-band notice, session revoke, one-time re-enrollment; no MFA bypass/default secret | Unauthorized reset denied; no secret disclosure; all sessions revoked; audit; re-enrollment expiry |
| Manage role grants | Admin; `identity.role.manage` + fresh step-up | Grant/revoke role yang sudah ada untuk user lain melalui delegation allowlist | Role catalog/permission map deployment-managed; seluruh permission role target berada dalam delegation ceiling actor; self-target denied; reason + Idempotency-Key; `user_roles` current-state dan AuditEvent append-only atomik; revoke efektif pada permintaan berikutnya | Delegation boundary, self-grant, indirect escalation, protected system role/catalog, duplicate/concurrent grant, revoke effectiveness on next permintaan, audit rollback |
| Authorize resource action | Admin; session valid | Guard/application policy mengevaluasi permission dan scope resource | Deny-by-default; UI visibility bukan kontrol keamanan | Negative permission, cross-resource, cross-domain access denied |

### 4. CMS dan Media

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Create content draft | Admin; cms create permission | Buat owner dan revision draft dengan template tetap | Slug unik; template/field allowlist; belum public | Duplicate slug, invalid template, public isolation |
| Edit draft revision | Admin; cms update permission; expected revision | Buat/update draft revision | Optimistic concurrency; edit draft tidak mengubah snapshot yang telah diterbitkan | Stale revision conflict, draft/public separation |
| Preview content | Admin; preview permission | Render revision tertentu untuk preview terautentikasi | Preview tidak dapat diakses public/cached public | Unauthorized preview, no public leak |
| Publish revision | Admin; publish permission; step-up bila policy mensyaratkan | Promote revision menjadi public revision | Atomic expected-revision check; audit; cache invalidation/outbox | Concurrent publish, wrong revision, audit failure |
| Unpublish content | Admin; publish permission | Hentikan public exposure tanpa menghapus history | Published revision tetap historis; invalidasi cache | Unpublish visibility, history retained |
| Manage site configuration/navigation/FAQ | Admin; resource permission | Kelola structured records dan revisions | Public API hanya membaca published state | Draft isolation, publish, ordering constraints |
| Create media upload intent | Admin; media upload permission | Buat metadata upload dan target quarantine | Validasi size/type/checksum; private storage | Invalid type/size, unauthorized upload |
| Complete and scan media | Admin/system scanner | Verifikasi upload dan catat scan result | Media PENDING_SCAN tidak dapat dipublikasikan; scanner callback terautentikasi | Spoofed callback, scan failure, malware rejection |
| Attach/detach media | Admin; resource update permission | Kaitkan media ke revision/owner | Ownership check; historical revision tidak rusak | Cross-owner attach denied, historical reference retained |
| Read published public content | Public | Ambil snapshot yang telah diterbitkan untuk website | Draft, preview, private media dan PII tidak pernah keluar | Draft non-disclosure, slug redirect, cache invalidation |
| Process media scan | System scanner worker | Set scan result dan emit event | Authenticated workload; error tidak pernah dianggap CLEAN | Spoofed callback, malware rejection, retry/idempotency |
| Manage gallery source records | Admin; cms.gallery.manage | Kelola GalleryAlbum/GalleryItem source records | Gallery bukan standalone public owner; media harus di-attach ke revisi yang telah diterbitkan | Cross-owner attach denied, no standalone public gallery |
| Rename static Page slug | Admin; cms.page.update | Update slug dan buat SlugRedirect atomik | Reject collision/cycle; edit content tidak otomatis rename | Redirect old slug, cycle prevention, concurrent rename |
| Manage team member profile draft | Admin; cms.team_member.create/update | Membuat dan mengubah profil tim/pemandu terstruktur beserta revision draft | Slug unik; category allowlist; optimistic concurrency; bukan CrewProfile/User | Duplicate slug, stale revision, field validation, public isolation |
| Publish/unpublish/archive team member profile | Admin; cms.team_member.publish/archive | Mempublikasikan atau menghentikan paparan profil dan mempertahankan histori | Expected revision; media CMS_CONTENT CLEAN/PUBLIC + latch NULL; audit/cache invalidation | Concurrent publish, draft leak, media rejection, unpublish visibility |
| Reorder team member profiles | Admin; cms.team_member.reorder | Menyimpan urutan profil aktif/published | Scope instalasi; idempotent; tidak mengubah isi revision | Duplicate/missing IDs, stale version, order persistence |
| Read public team directory/profile | Public | Menyajikan daftar, filter kategori, ringkasan editorial, dan detail profil published | No draft/PII; hanya published/active; rating/statistik editorial bukan agregasi otomatis | Category filter, slug lookup, hidden empty fields, cache invalidation |
| Open WhatsApp Private Trip consultation | Public browser | Menggunakan `cta.whatsappUrl` dari API detail profil yang dibentuk server dengan kontak resmi dan template bahasa NUN; pesan menyebut nama anggota tim terpilih (tanpa jabatan) serta meminta tujuan/gunung, tanggal rencana, jumlah peserta, dan durasi | Tidak membuat Booking/PrivateTripRequest/Offer/payment/capacity/assignment; nomor resmi dari konfigurasi; nama diambil dari profil aktif | URL encoding, missing official contact, no booking efek samping, correct profile identity, template copy |
| Approve CMS media public delivery | Admin; `cms.media.manage` + fresh step-up | Explicitly promote CMS_CONTENT media PRIVATE→PUBLIC and clear `public_delivery_blocked_at` at asset level across valid same-purpose associations through `/admin/cms/media/{mediaAssetId}/make-public` | Reason, expectedUpdatedAt, Idempotency-Key, CLEAN, valid CMS owner association; update updated_at, AuditEvent + OutboxMessage atomik; public delivery still requires revisi yang telah diterbitkan/usage role; no upload visibility input | Tolak purpose/association salah, asset belum CLEAN, versi stale, reason/step-up tidak ada; replay idempoten |

### 5. Katalog Destinasi dan Pricing

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Create/edit destination | Admin; catalog destination permission | Kelola destination draft dan revision | Slug unik; public hanya published | Duplicate slug, draft isolation |
| Create/edit travel product | Admin; product create/update | Kelola product, format/category, requirements, facilities, safety notices, media | One Day Trip adalah satu-satunya nama resmi format perjalanan satu hari; Open/Private adalah model partisipasi | Invalid relation, duplicate slug, scope validation |
| Publish catalog revision | Admin; product publish | Publikasikan snapshot katalog | Expected revision, media CLEAN/PUBLIC + latch NULL + published association, immutable transaction snapshots, audit | Concurrent publish, old booking unchanged |
| Manage package slots | Admin; pricing package permission | Kelola slot A/B/C per product | Maksimum tiga; A/B/C tidak menyiratkan tier/harga; inactive tidak dapat dipesan | Unique slot, max-three, inactive rejection |
| Manage package inclusions | Admin; package permission | Kelola inclusion package-specific | Inclusion bukan add-on; snapshot saat Booking | Inclusion snapshot, package edit isolation |
| Manage add-ons | Admin; pricing permission | Kelola add-on yang melekat pada trip | Tidak menjadi merchandise/rental standalone | Invalid add-on product link, inactive add-on rejection |
| Mengonfigurasi harga Meeting Point | Admin; pricing permission | Menyimpan konfigurasi penyesuaian tanpa mengarang semantik bisnis | Jika penyesuaian non-nol digunakan, NUN menetapkan nilai serta dasar per peserta/per Booking; jika tidak, gunakan nol | Whole Rupiah only, snapshot konfigurasi, tidak ada interpretasi hardcoded |
| Calculate quotation/price snapshot | Public/Admin through authorized use case | Hitung total dari master published dan pilihan valid | Backend authoritative; whole-IDR integer amounts; half-up rounding; snapshot immutable | Price tampering, currency precision, stale catalog |
| Manage itinerary variants | Admin; catalog permission | Buat itinerary variant, days, items dan compatibility mapping | Explicit product/package/Meeting Point compatibility; tidak ada implicit wildcard | Incompatible mapping rejected, snapshot stability |
| Read public catalog | Public | Return published destinations/products/packages/itinerary | Tidak membaca draft relations atau unpublished package | Public isolation, package visibility, media access |
| Approve Catalog media public delivery | Admin; `catalog.product.media.manage` + fresh step-up | Explicitly promote CATALOG_CONTENT media PRIVATE→PUBLIC and clear `public_delivery_blocked_at` at asset level across valid same-purpose associations through `/admin/catalog/media/{mediaAssetId}/make-public` | Reason, expectedUpdatedAt, Idempotency-Key, CLEAN, valid Catalog owner association; update updated_at, AuditEvent + OutboxMessage atomik; public delivery still requires published TravelProductRevision/usage role; no upload visibility input | Tolak purpose/association salah, asset belum CLEAN, versi stale, reason/step-up tidak ada; replay idempoten |

### 6. Scheduling, Departure, dan Capacity

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Create/update Departure | Admin; scheduling permission | Kelola schedule, status, capacity configuration | Valid product/time/state; perubahan dibatasi saat allocation aktif | Invalid transition, protected fields |
| Configure Departure Meeting Points | Admin; scheduling permission | Map Meeting Point ke Departure | Open Trip dan Private Trip katalog menggunakan mapping Departure yang sesuai dengan PricePackage; accepted Offer hanya legacy/deferred | Unavailable Meeting Point rejected |
| Query availability | Public | Hitung availability dari allocation ledger | Availability bukan sumber kebenaran untuk create; transaksi tetap revalidasi | Concurrent availability stale safely handled |
| Allocate Open Trip capacity | Booking application service | Reserve participant units | Atomic, idempotent, no oversell | Last-seat race, duplicate key, rollback |
| Allocate Departure capacity | Public Booking | Reserve satu unit per peserta | capacity_total, allocation counter, dan membership dihitung per peserta untuk Open Trip maupun Private Trip V1 | Concurrent checkout, last-slot race, capacity release |
| Release capacity | Booking/Scheduling authorized lifecycle | H-3 forfeiture melepas satu slot untuk setiap peserta FORFEITED | Idempoten; perubahan assignment, membership, counter, ledger, audit, dan outbox atomik | Double release, duplicate worker, payment race |
| Reconcile capacity | System/Admin with operational permission | Bandingkan counter dan allocation ledger | Repair hanya lewat controlled reconciliation dengan audit | Drift detection, concurrent mutation |
| Cancel Departure by operator | Admin; scheduling cancellation permission | Scheduling menulis Departure/cancellation event/resolution dan CapacityAllocation miliknya; memanggil Booking.CancelByOperator/Booking.Reschedule serta Payment.CreateOperatorRefunds melalui command ports | Booker choice dicatat Admin; no customer account/public endpoint; FULL_REFUND/RESCHEDULE sesuai policy; Payment payout async via Outbox/event; tidak ada cross-module table write | Race dengan checkout/payment/start, duplicate resolution, payout completion event, target capacity |
| Complete/abort Departure after TripExecution | Internal command port; dipanggil Operations.CompleteExecution/AbortExecution | Scheduling mengubah Departure menjadi COMPLETED/ABORTED sesuai TripExecution terminal | Scheduling satu-satunya writer Departure; status command harus berbagi konteks transaksi dan mengikuti lock order; abort tidak membuat Booking/payment remedy otomatis | Start-vs-cancel race, wrong execution state, duplicate terminal command, module boundary |
| Complete operator-cancellation resolution after refunds | Internal event consumer; `refund.payout.succeeded.v1` | Scheduling membaca status seluruh Refund melalui Payment query port dan mengubah resolution menjadi COMPLETED hanya setelah semua Refund PAID | Idempoten; partial/failed payout mempertahankan PROCESSING; tidak ada direct read/write tabel Payment | Duplicate event, out-of-order delivery, refund lain masih PROCESSING |


### 7. Booking dan Private Trip

> **Scope correction NUN V1:** Private Trip publik adalah produk katalog yang dipesan langsung melalui Booking standar, memakai Departure dan PricePackage dengan tier harga per peserta. Request/Offer flow yang dijelaskan pada bagian historis di bawah adalah legacy/deferred dan bukan dependency runtime V1. Permintaan tujuan khusus ditangani di luar sistem.

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Membuat Booking Open Trip | Publik; product/Departure/package valid | Membuat Booking, record BookingParticipant dari checkout `participants[]`, snapshot, alokasi kapasitas, dan payment obligation | Satu product + satu Departure + `participantCount` + add-on perjalanan; atomik/idempoten | Race kursi terakhir, permintaan duplikat, rollback |
| Memvalidasi dan menyimpan form checkout peserta | Checkout publik; pembuatan Booking | Memvalidasi `participants[]` dan membuat satu BookingParticipant per orang dalam transaksi Booking | Satu form per peserta; seluruh field wajib lengkap termasuk NIK 16 digit; satu attestation tingkat Booker; tidak ada konfirmasi individual/token/link/OTP atau upload KTP | Ketidakcocokan jumlah, field wajib hilang, submission/idempotency duplikat, redaksi/enkripsi PII |
| Membaca ringkasan Booking | Publik; cookie akses Booker yang valid | Mengembalikan ringkasan Booking minimum | Reference saja bukan otorisasi; tidak ada PII peserta yang tidak diperlukan | Cookie tidak valid/kedaluwarsa, enumeration, scope |
| Membuat Private Trip Request dan grant akses | Legacy/deferred — tidak digunakan pada NUN V1 | — | — | — |
| Membaca Request/Offer Private Trip | Legacy/deferred — tidak digunakan pada NUN V1 | — | — | — |
| Menutup atau membatalkan Private Trip Request | Legacy/deferred — tidak digunakan pada NUN V1 | — | — | — |
| Membuat/merevisi/mengirim/menarik Private Trip Offer | Legacy/deferred — tidak digunakan pada NUN V1 | — | — | — |
| Menerima Private Trip Offer | Legacy/deferred — tidak digunakan pada NUN V1 | — | — | — |
| Menolak/mengakhiri Offer | Legacy/deferred — tidak digunakan pada NUN V1 | — | — | — |
| Mencatat permintaan pembatalan Booking dari pelanggan | Admin; booking cancellation permission | Admin mencatat permintaan yang diterima melalui kanal resmi NUN | Tidak ada formulir/endpoint pembatalan publik; pencatatan tidak otomatis membatalkan Booking/melepas kapasitas/membuat Refund | Duplicate active permintaan, invalid Booking scope, audit actor/time |
| Meninjau permintaan pembatalan | Admin; permission review | Menyetujui/menolak untuk peserta terkait dengan aktor, alasan, dan snapshot policy | Hanya peserta target berubah state; peserta lain tetap aktif; jika seluruh peserta menjadi terminal, Booking.status tidak berubah otomatis; keputusan kapasitas dan refund tetap terpisah | Review bersamaan, keputusan duplikat, audit |
| Mengakhiri Booking yang tidak dibayar | System worker | Menerapkan expiry transaksi provider untuk tahap `FULL`/`DEPOSIT`/`BALANCE` dan forfeiture peserta H-3 | Expiry mengikuti konfigurasi/response provider yang terverifikasi; tidak ada TTL lokal 15 menit dan tidak mengarang expiry bila provider tidak memberikannya. Setelah provider expiry dikonfirmasi melalui Get Status/callback dan tidak ada transaksi sukses sebelum expiry, Booking menjadi EXPIRED serta CapacityAllocation dilepas satu kali secara atomik. H-3 adalah deadline pelunasan peserta yang terpisah: peserta yang tidak melunasi sampai H-3 23.59 WIB (Asia/Jakarta) menjadi FORFEITED mulai H-2 00.00; tepat satu slot peserta dilepas, unpaid share tidak lagi ditagih, dan refund tetap mengikuti kebijakan yang berlaku, peserta lain tetap aktif bila kewajibannya terpenuhi. Callback terlambat direkonsiliasi memakai timestamp provider terautentikasi dan tidak mengaktifkan ulang Booking otomatis | Worker duplikat, provider tidak memberi expiry, provider status belum final, callback terlambat, H-3/provider expiry tertukar, alokasi peserta salah, tidak ada reaktivasi otomatis |
| Menjadwalkan ulang Booking | Admin; pelanggan menyampaikan permintaan melalui kanal resmi | Booking mengubah pointer Departure miliknya dan memanggil Scheduling reserve/release CapacityAllocation command ports dalam konteks transaksi yang sama | Booking tidak menulis tabel Scheduling; allocation source dipertahankan jika target gagal; status peserta CANCELLED/FORFEITED tidak direaktivasi dan capacity snapshot dipertahankan; CUSTOMER_REQUEST wajib Departure PUBLISHED + H-7; OPERATOR_CANCELLATION hanya event/resolution sah; one-time limit berlaku bersama | Race kursi terakhir, source-mode guard, rollback, module kepemilikan |
| Memfinalisasi snapshot Booking | Booking application service | Menyimpan snapshot harga, terms, itinerary, Meeting Point, dan policy | Perubahan data master tidak mengubah Booking yang sudah ada | Immutability snapshot |
| Menerbitkan dan memvalidasi akses Booker setelah checkout | Public; checkout context valid untuk create/replay idempotent | Membuat/merotasi `PublicBookingAccessGrant` dan mengirim cookie host-only setelah Booking standar berhasil commit (Offer acceptance adalah legacy/deferred) | Token 256-bit hanya disimpan sebagai hash; scope satu Booking; tidak membuka PII peserta; kehilangan cookie ditangani melalui kanal resmi NUN, bukan OTP/link | Cookie hilang/tidak cocok/expired/revoked, replay idempotent, dua permintaan bersamaan, akses lintas Booking ditolak, cookie tidak masuk log |
| Membaca Request/Offer Private Trip dan memverifikasi akses penerima (legacy/deferred) | Tidak aktif pada NUN V1 | Tidak ada route/customer UI; hanya referensi persistence historis | `offerCode` hanya locator, bukan credential; tidak ada akun pelanggan, OTP, magic link, atau participant-intake link; Request-scoped grant mengikat akses pada satu Request; runtime cookie/public read/accept/decline mengikuti [Kontrak API](../api/APIContracts.md), [Spesifikasi Keamanan](../security/SecuritySpecification.md), dan [Spesifikasi Frontend](../frontend/FrontendSpecification.md); E2E mengikuti [Pengujian dan Rilis](../testing/TestingAndRelease.md) | Cookie/context tidak valid atau expired, akses lintas Request ditolak, Offer tidak sesuai Request, replay, enumeration, kehilangan cookie |
| Menyelesaikan Booking setelah TripExecution normal | Internal command port; dipanggil Operations.CompleteExecution | Booking mengubah Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED dan menulis BookingStatusHistory | Hanya setelah TripExecution/Departure normal COMPLETED; Booking module satu-satunya writer Booking/history; idempoten dalam konteks transaksi bersama | Booking di luar Departure, status terminal, duplicate completion, module boundary |
| Membatalkan Booking akibat operator Departure cancellation | Internal command port; dipanggil Scheduling.OperatorCancellation | Booking mengubah status menjadi CANCELLED dan menulis BookingStatusHistory | Hanya untuk DepartureCancellationResolution FULL_REFUND yang valid; Booking tidak membuat Refund atau melepas CapacityAllocation | Duplicate command, Booking sudah terminal, audit actor/reason, module boundary |

### 8. Pembayaran dan Refund

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Membuat kewajiban pembayaran | Booking/konversi Private Trip | Membuat satu PaymentObligation agregat untuk total Booking dan payment plan | FULL 100%; DEPOSIT_AND_BALANCE satu pembayaran DP agregat tepat 50%, lalu satu pelunasan sebesar collectibleBalance peserta ACTIVE; peserta CANCELLED/FORFEITED dikeluarkan dari collectibleBalance, unpaid share CANCELLED tidak dialihkan ke peserta lain, dan paid-share CANCELLED mengikuti refund policy snapshot; transaksi provider tetap agregat; alokasi nominal internal per peserta dibuat dari snapshot harga dan tahap pembayaran | Nominal setiap tahap, pembulatan, obligation duplikat, total agregat, derivasi status agregat, pemisahan status Booking/Payment, konsistensi ledger alokasi per peserta |
| Menerbitkan instruksi pembayaran Midtrans | Booking/payment application service | Membuat provider order/instruction per PaymentObligation stage dan menyimpan provider order reference, payment method, expiry, serta allowlisted immutable display snapshot untuk Booker | Server menentukan amount/currency/order; provider order reference unik; snapshot tidak menyimpan credential/raw payload/PII; instruksi bukan bukti dana diterima | Duplicate order, invalid provider response, instruction expiry, stale/replaced instruction, secret/raw payload leakage |
| Mengirim bukti pembayaran manual | Publik; cookie akses Booking valid | Generic manual-payment extension untuk instalasi yang mengaktifkannya; membuat PaymentSubmission/evidence privat | Tidak digunakan/diaktifkan pada NUN V1 Midtrans; tidak ada upload bukti pelanggan atau PAYMENT_PROOF MediaAsset untuk pembayaran Midtrans | NUN V1: endpoint tidak tersedia; cross-installation purpose isolation |
| Verifikasi manual PaymentSubmission | Admin; permission khusus + step-up | Generic manual-payment extension untuk instalasi yang mengaktifkannya | Tidak digunakan/diaktifkan pada NUN V1 Midtrans; transaksi pelanggan diakui dari provider event tervalidasi | NUN V1: endpoint/permission tidak tersedia; no manual override |
| Memproses webhook Midtrans dan mengakui transaksi otomatis | Verified Midtrans provider workload identity | Memvalidasi callback/status provider, mengakui PaymentTransaction, membuat alokasi peserta, dan menerapkan transisi Booking yang sah | Signature/authenticity, provider order/reference, amount/currency/stage, provider timestamp, idempotency dan unique provider transaction reference; provider tidak dapat mengatur status Booking secara bebas | Signature tidak valid, replay/event duplikat, nominal/stage mismatch, callback terlambat, Booking expired, provider status tidak final |
| Membuat record refund | Admin; payment.refund.create, atau internal Payment.CreateOperatorRefunds command port dari Scheduling | Payment membuat Refund per peserta, mengikat BookingCancellationRequest atau DepartureCancellationResolution, dan mencatat source transactions; payout tetap terpisah | Customer cancellation mengikuti immutable policy calculation snapshot H-14+ 100%, H-13..H-7 50%, H-6..H-0 0%; operator Departure cancellation mengembalikan 100% dana yang benar-benar diterima; source hanya dari paid-share peserta yang sama; zero/0% entitlement tidak membuat Refund/Payout/source reservation sintetis | Over ceiling, source lintas peserta, duplicate, resolution mismatch, payout tidak sukses |
| Menyetujui/menolak refund | Admin; permission approval + step-up | Mencatat approve/reject terhadap nominal eligible yang dihitung server dari immutable policy snapshot | Admin hanya dapat approve nominal eligible secara penuh atau reject; tidak ada nominal discretionary; persetujuan bukan payout; urutan lock kanonis; payout satu kali sebesar approved_amount | Batas approval bersamaan, keputusan tanpa otorisasi |
| Menjalankan/mencatat payout refund | Admin; payout permission + step-up | Mencatat payout attempt dan bukti/referensi payout sukses | Hanya payout sukses yang dihitung; satu payout sukses untuk setiap Refund yang disetujui sebesar approved_amount yang sama dengan nominal eligible policy; nilai 50% adalah policy-derived partial paid-share, bukan discretionary Admin partial approval; multiple successful payout tidak diaktifkan | Failed attempt tidak dihitung, bukti wajib, ceiling |
| Merekonsiliasi fakta Payment/refund/exception-return | Admin/sistem; finance.reconciliation.read/create dan source scope | Membuat immutable match antara statement line dan tepat satu PaymentTransaction committed (inflow), RefundPayout sukses (refund outflow), RefundPayoutException VERIFIED (exceptional refund cash-out), atau PaymentExceptionResolution RETURN_FUNDS finalized (exception-return outflow); Admin wajib menyertakan reason/evidence reference; menghasilkan discrepancy untuk unmatched/mismatch | ReconciliationRecord bukan fakta uang; statement-line tuple unik/idempoten; cumulative match <= nominal typed source; no mutation of source state; no duplicate recognition | Statement line replay/dupe, payload conflict, wrong currency/source, failed payout/non-return resolution selected, partial/cumulative ceiling for all four source types, unmatched/mismatch, concurrent claim, reversal/re-match, unauthorized scope |
| Mencatat dan menyelesaikan dana yang belum dapat diakui | Provider tepercaya/Admin rekonsiliasi | Mencatat PaymentException, menggabungkan receipt untuk memenuhi tahap, membuat return payout attempt, menandai attempt UNKNOWN saat hasil eksternal belum pasti, memfinalisasi SUCCEEDED/FAILED setelah verifikasi, atau menutup exception tanpa cash-out | Dana exception tidak membuat PaymentTransaction otomatis; aplikasi harus tepat nominal tahap dan Booking/kapasitas eligible; RETURN_FUNDS hanya menjadi cash-out setelah attempt sukses + proof intent terikat di-claim atomik; PENDING/UNKNOWN/FAILED bukan cash-out; step-up, reason, idempotency, audit; exception lifecycle dan typed payout proof mengikuti [Model Domain](../domain/DomainModel.md), [Kontrak API](../api/APIContracts.md), [Spesifikasi Keamanan](../security/SecuritySpecification.md), dan [Operasional Runtime](../runtime/RuntimeOperations.md); adapter Midtrans dan upload completion/scanning Media Runtime memiliki acceptance terpisah | Nominal kurang/lebih, callback terlambat, duplikat, receipt gabungan, unknown timeout, proof intent salah/expired/reused, sukses/gagal/retry, replay, audit/idempotency |
| Mengalokasikan transaksi agregat ke peserta | Payment application service | Membuat ledger alokasi immutable untuk setiap transaksi agregat yang diakui | Total alokasi sama dengan transaksi sumber; largest-remainder; tie-breaker peserta stabil; under/overpayment exception tidak dialokasikan | Pembulatan, alokasi duplikat, peserta tidak cocok, replay, jumlah tidak sama |
| Mengoreksi alokasi peserta | Admin; payment.allocation.adjust + fresh step-up | Membuat batch adjustment append-only dan memperbarui proyeksi paid-share | Minimal dua peserta berbeda, total delta nol, satu transaksi/Booking, source reference dan alasan wajib; tidak mengubah ledger sumber; audit dan idempotency | Batch non-zero-sum, sumber lintas Booking/transaksi, saldo negatif, over-allocation, scope salah |
| Mencatat transfer Refund eksternal tambahan | Admin; `payment.refund.payout.exception.manage` + fresh step-up | Payment mencatat RefundPayoutException dan memfinalisasi attempt sebagai EXTERNAL_DUPLICATE setelah bukti bank/provider diverifikasi | Hanya bila satu RefundPayout canonical sudah ada; satu exception VERIFIED per attempt/reference; tidak membuat payout kedua atau mengubah Refund PAID; Finance membaca typed cash-out source terpisah | Transfer belum terverifikasi, bukti hilang, reference duplikat, replay/race, nominal/currency mismatch, scope salah |
| Read Midtrans transaction audit record | Admin; `payment.transaction.read` + Booking/obligation scope | Membaca PaymentTransaction yang diakui beserta provider/order reference, stage, amount, currency, receivedAt, dan status pengakuan untuk Finance CMS | Read-only; tidak membuka raw webhook payload/secret/full PII dan tidak mengubah source facts; akses sensitif diaudit | Uji scope Booking/obligation, masking metadata sensitif, penolakan akses tanpa permission, dan pencatatan AuditEvent |

Kontrak read model dan authorization mengikuti [Model Domain](../domain/DomainModel.md) dan [Kontrak API](../api/APIContracts.md); skenario penerimaan mengikuti [Pengujian dan Rilis](../testing/TestingAndRelease.md).

### 9. Operations dan Kru

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Menyusun manifest Departure | Admin; permission baca manifest + PII sesuai kebutuhan | Membaca peserta Booking terkonfirmasi untuk Departure dengan CapacityAllocation eligible | Manifest hanya daftar peserta terdaftar; tidak mengumpulkan fakta attendance/check-in | Agregasi beberapa Booking, hanya allocation terkonfirmasi/eligible, tidak ada kebocoran lintas Departure, masking PII |
| Manage TripExecution | Admin; execution manage | Operations menulis TripExecution; completion memanggil Scheduling.CompleteDeparture + Booking.CompleteForDeparture, abort memanggil Scheduling.AbortDeparture via command ports dalam satu konteks transaksi | Operations tidak menulis tabel Booking/Scheduling; normal completion menghasilkan BookingStatusHistory; abort tidak membuat remedy komersial otomatis | Invalid transition, start-vs-cancel race, concurrent completion, module kepemilikan |
| Manage execution checklist | Admin; checklist permission | ON_TRIP/POST_TRIP templates and records tied to TripExecution; no PRE_TRIP template or preparation aggregate | Checklist scope/status allowlist; execution-bound only | Invalid item, duplicate completion, invalid transition |
| Record incident/operational note | Admin; scoped permission | Record operational event/note | No unnecessary health/PII; access restricted | Scope, redaction, audit |
| Manage crew profile and Departure roster | Admin; `crew.read/manage`, `crew.pii.read`, `operations.crew.roster.read/manage` | Manage CrewProfile and simple DepartureCrewRosterEntry only; existing CrewAssignment remains deferred and is not used/created/read/updated/exposed by NUN V1 runtime/API | Crew profile != staff account; free-text role label; no actual/planned assignment lifecycle, confirmation, source linkage, automated handoff, or overlap/buffer engine; deactivation blocked while active roster references exist | Unauthorized roster CRUD, duplicate row, inactive crew, private-phone redaction, CrewProfile CRUD idempotency/expectedVersion, idempotency conflict, stale version, deactivation/add race |
| Finalize/correct Departure History | Admin; `operations.departure_history.finalize` + step-up | First call creates revision 1; later authorized correction creates revision N+1 through the same finalize endpoint | `expectedUpdatedAt` current revision, reason, Idempotency-Key, AuditEvent; revision and participant snapshots never mutate/delete | Terminal guard, immutable old revision, correction race, audit rollback, anonymized participant link, no private crew phone |

### 10. Finance

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Membaca ringkasan Finance | Admin; finance.read | Menampilkan Booking value, recognized inflow, outstanding obligation, successful refund outflow, verified exceptional refund cash-out, finalized PaymentException RETURN_FUNDS exception-return outflow, RECORDED expenses, FinanceAdjustment, PaymentException queue, dan reconciliation status sebagai metrik terpisah per currency | Date basis/source per metric; seluruh source IDR tanpa pengelompokan currency; aggregate 1:N before joins; no duplicate cash recognition; no buku besar alokasi peserta exposure; not GL/revenue recognition | Formula/date basis, status scope, currency isolation, duplicate-join, source exclusion, authorization |
| Record expense | Admin; finance.expense.create | Create RECORDED Expense with active category, amount/currency/occurredAt and optional exact-Expense restricted attachment | Positive amount; idempotent; core facts immutable; category must be active on creation | Invalid/inactive category, invalid currency/amount, replay/conflict, attachment target mismatch |
| Void expense | Admin; finance.expense.void + step-up per policy | One-way RECORDED→VOIDED with voided_at/by/reason and AuditEvent | One-time/idempotent; no reactivation; immutable expense facts; voided amount excluded from recorded expense totals | Missing reason/step-up, repeated/concurrent void, altered facts, unauthorized void, audit rollback |
| Create Finance adjustment | Admin; finance.adjustment.create + step-up per policy | Append signed non-zero reporting-only adjustment or exact reversal row | Never a cash/expense/Booking/refund fact; source pointer validated but non-FK; exact negative same-currency/reference reversal; one reversal only; idempotent | Zero amount, duplicate idempotency, duplicate reversal, wrong amount/currency/reference, source mutation attempt |
| Reconcile and reverse canonical source match | Admin; `finance.reconciliation.read/create/reverse` + fresh step-up for create/reverse and source/account scope | Link one statement line to exactly one committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS; reverse one original match in full only through immutable ReconciliationReversal; SYSTEM_IMPORT is workload-only with provenance | Typed source/FK pair; statement-line uniqueness; idempotency; source/statement/original locks; net unreversed cumulative ceiling; full reversal exactly equals original; permanent line identity; ADMIN reason/evidence; system batch/row/hash/workload provenance; no source mutation or duplicate cash recognition | Concurrent ceiling/reversal race, duplicate/partial reversal, statement-line reuse, source/FK mismatch, failed payout/non-return resolution, replay/conflict, wrong currency, incomplete import provenance, unauthorized scope |
| Generate/export report | Admin; finance.report.read/export/download | Return allowlisted report projection or persisted FinanceReportExportJob; terpisahly authorize scoped download | Reuse metric/date/currency definitions; permintaaner/source scope; private encrypted artifact; idempotency; expiry; PII minimization; no arbitrary query; audit creation/download | Date-basis boundary, filter allowlist, fixed IDR scope, export replay/conflict, job state/expiry, private artifact, row multiplication, PII, unauthorized download |
| Read source facts | Finance service | Read-only Booking/Payment interfaces for PaymentTransaction, PaymentException/Application/Resolution, RefundPayout, and VERIFIED RefundPayoutException facts | Finance cannot mutate source domains | Mutation denied, cross-domain contract, exception-return cash-out source isolation |

### 11. Outbox, Notifikasi, dan Audit

| Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Batas verifikasi utama |
|---|---|---|---|---|
| Enqueue post-commit work | Source application service | Insert OutboxMessage in same source transaction | No external efek samping before commit; source event payload minimal/versioned | Rollback menghapus message; commit menyimpannya; kegagalan delivery tidak mengubah sumber. |
| Claim Outbox message | System worker | Acquire lease for eligible message | Multi-instance claim safe via lease/`SKIP LOCKED`; lease reclaim idempotent; stale lease owner cannot finalize reclaimed row | Tidak ada double claim; worker bersamaan, lease kedaluwarsa, dan owner lease usang ditangani aman. |
| Deliver notification | System worker/provider | Create NotificationDelivery/Attempt and call provider after commit | At-least-once; stable event/delivery idempotency; append-only attempt history; bounded retry; recipient/provider rahasia aplikasi redacted; only configured channels enabled | Timeout setelah provider berhasil, duplikasi, backoff, riwayat attempt append-only, redaksi, dan channel nonaktif ditangani benar. |
| Dead-letter/alert | System worker | Mark terminal failure and alert operations | Permanent failure/poison event is redacted, dead-lettered and alerted; replay only by authorized Admin from DEAD_LETTER without changing event identity/payload | 4xx permanen, schema tidak dikenal, replay idempoten terkontrol, identitas workload, dan redaksi diverifikasi. |
| Record AuditEvent | Application/system | Record actor, action, entity, outcome, permintaan and sanitized metadata | Append-only; allowlist redaction; fail-closed for sensitive actions | Audit failure, tamper denial, redaction |
| Read AuditEvent | Admin; audit read | Query filtered event metadata | Restricted access; no secret/PII payload | Permission deny, pagination, redaction |
| Sensitive read/disclosure | Admin; explicit sensitive permission and verified legal basis where applicable | Record purpose, scope, actor, recipient/outcome | No automatic authority disclosure; audit before/with action | Unauthorized disclosure, missing basis, audit failure |
| Open/close Legal Hold | Admin; `legal_hold.manage` + step-up | Membuka/menutup LegalHoldCase dan mengaitkan RetentionSubject melalui retention_subject_id FK | OPEN menahan deletion hanya untuk subject tertaut; CLOSED melepas hold setelah penutupan tercatat; reason/actor/AuditEvent wajib | Subject scope, duplicate/replay, close race dengan worker, audit rollback |
| Manage Data Retention Policy | Admin; `retention_policy.manage` + step-up | Membuat DRAFT, menyetujui ACTIVE, dan retire versi policy | ACTIVE wajib memiliki basis, approver, effective period, action, dan duration; satu ACTIVE per category; tidak ada default universal duration | Missing basis/duration/approver, duplicate active policy, invalid period/action, stale version, audit rollback |
| Generic retention dan deletion propagation (future target; bukan NUN V1) | Trusted internal workload identity; tidak ada HTTP actor/endpoint | Future target hanya: claim melalui queue/job consumer, validasi immutable policy/category/version, due timestamp, source dependency, dan Legal Hold | Tidak diaktifkan pada NUN V1. V1 hanya menjalankan cleanup MediaAsset yang ditetapkan pada [Operasional Runtime](../runtime/RuntimeOperations.md); tidak ada generic Booking/Participant retention worker, Finance archive worker, atau propagation queue. | Acceptance future target: workload identity, hold race, partial propagation, retry, audit rollback, dan restore isolation; bukan release gate NUN V1 |
| Fulfill verified participant access permintaan | Admin; `participant.privacy.access.fulfill`; permintaan received through official NUN email/WhatsApp and permintaaner identity manually verified | Stream allowlisted Booking/Participant personal-data copy for the verified subject scope; no customer portal or persistent export artifact | One Booking scope; opaque requestReference; reason + AuditEvent without PII payload; no global search/bulk export; include NIK/full identity only with `participant.identity.read_full` + fresh MFA step-up; private authenticated response/no-store | Pemohon atau Booking yang salah ditolak; tidak ada kebocoran melalui URL/log/cache. |
| Review participant erasure permintaan | Admin; `participant.privacy.erasure.review` + fresh MFA step-up | Record per-category RETAIN/ELIGIBLE/DEFERRED/REJECTED disposition for a verified after-trip permintaan | Evaluate 12 MONTH minimum, approved category policy/basis, Legal Hold, financial/FK dependency and audit obligations; no direct deletion, no Admin-created/modified assignment; only trusted worker acts on due immutable assignment | Hold aktif, dependency, policy/assignment yang hilang ditangani fail-closed; fakta keuangan immutable dipertahankan. |
| Manage NotificationTemplate | Admin; `notification.template.read/manage` | Read, create, and update allowlisted channel templates | Create/update idempotent; `(code, channel)` unique; PUT uses `expectedUpdatedAt`; kredensial penyedia are not stored/exposed; AuditEvent | Template/channel tidak valid, code/channel duplikat, replay/conflict, update usang, perubahan tanpa izin, dan paparan secret diuji. |

### 12. Orkestrasi lintas domain

1. **Open Trip Booking**: Booking application service memvalidasi Catalog/Pricing yang telah dipublikasikan dan ketersediaan Departure, lalu mengoordinasikan alokasi Capacity, pembuatan Booking/peserta/snapshot, Payment obligation, AuditEvent, dan Outbox sesuai batas transaksi pada Spesifikasi Transaksi.
2. **Private Trip katalog V1**: Booking dibuat langsung melalui checkout standar dengan Departure, PricePackage/tier, Meeting Point, snapshot, dan alokasi kapasitas sesuai aturan Booking. Tidak ada konversi Offer menjadi Booking pada V1; PrivateTripRequest/Offer tetap legacy/deferred.
3. **Pengakuan pembayaran**: pembayaran pelanggan NUN V1 diakui dari callback Midtrans yang tervalidasi atau rekonsiliasi Admin atas dana nyata. Tidak ada PaymentSubmission, verifikasi bukti pelanggan, atau upload PAYMENT_PROOF pada NUN V1. Status Booking hanya berubah melalui application contract yang disepakati; Finance membaca fakta hasilnya secara read-only.
4. **Pembatalan/refund**: cancellation permintaan, keputusan, pelepasan kapasitas, dan payout refund merupakan use case terpisah serta diaudit secara independen.
5. **Reschedule Booking**: Admin memindahkan peserta terpilih berdasarkan Kode Peserta; setiap peserta maksimal satu kali. Booking dapat memiliki cohort pada beberapa Departure. Cutoff normal paling lambat H-7 dari assignment aktif asal; Admin-assisted WhatsApp exception setelah cutoff memerlukan approval. Pelunasan sebelum perpindahan hanya diwajibkan bila target H-3 atau lebih dekat; target lebih jauh mengikuti deadline H-3 target. Target harus kompatibel; harga/snapshot tetap.
6. **Pembatalan oleh operator**: pembatalan oleh NUN berbeda dari pembatalan yang diminta pelanggan dan menawarkan refund 100% dari dana diterima atau reschedule tanpa biaya, sesuai keputusan yang telah disepakati.
7. **Outbox**: pekerjaan email/provider eksternal diantrekan secara atomik bersama state sumber dan dijalankan hanya setelah commit.

### 13. Otoritas keputusan dan penerimaan

Katalog ini memetakan capability, aktor, hasil, invariant, dan acceptance minimum; katalog ini bukan sumber keputusan bisnis, backlog, atau tracker progres. Pemilik normatif keputusan dan kontrak lintas domain ditetapkan pada [Pengujian dan Rilis](../testing/TestingAndRelease.md) §17.2 — Pemilik keputusan dan kontrak lintas domain. [Model Domain](../domain/DomainModel.md) dan [Kontrak API](../api/APIContracts.md) tetap memiliki keputusan/kontrak pada domain masing-masing; [Pengujian dan Rilis](../testing/TestingAndRelease.md) memiliki skenario pengujian, acceptance, release gate, dan residual risk; `ImplementationProgress.md` memiliki satu-satunya status progres dan evidence aktual.

Tidak ada keputusan bisnis CONFIRMED yang dibuka kembali melalui katalog ini. Setiap acceptance minimum harus dapat ditelusuri ke skenario pengujian dan bukti penerimaan [Pengujian dan Rilis](../testing/TestingAndRelease.md); hasil eksekusi aktual dicatat pada `ImplementationProgress.md`.

## Kepemilikan Data dan Batas Integrasi

Bagian ini menetapkan pemilik data dan batas integrasi antarmodul. Daftar route/DTO/permission dimiliki [Kontrak API](../api/APIContracts.md); model, invariant, lifecycle, dan transaksi dimiliki [Model Domain](../domain/DomainModel.md); field, constraint, dan migrasi dimiliki [Database Schema](../database/DatabaseSchema.md). Skenario penerimaan dan release gate dimiliki [Pengujian dan Rilis](../testing/TestingAndRelease.md).

### 1. Pemilik data per domain

| Domain | Data dan tanggung jawab utama | Batas integrasi |
|---|---|---|
| Identity dan Access | User, credential, session, role grant, MFA, recovery, dan authorization decision | Tidak ada domain lain yang membaca credential/session secret atau mengubah role grant secara langsung. |
| CMS | Page, revision, SiteConfiguration, navigation, FAQ, gallery, dan TeamMemberProfile | TeamMemberProfile adalah profil publik editorial; bukan CrewProfile dan bukan User. |
| Media | MediaAsset, UploadIntent, object version, asal-usul hasil pemindaian, penyajian/pencabutan, dan cleanup | Domain pemilik konten menulis association; Media mengelola lifecycle file dan storage. |
| Catalog | Destination, TravelProduct, category, itinerary, facilities, requirements, dan safety notices | Public read hanya revisi yang telah diterbitkan; tidak membaca mutable draft. |
| Pricing | Package, inclusion, MeetingPoint, add-on, quotation, dan price snapshot | Backend menjadi sumber harga; Booking menyimpan snapshot yang immutable. |
| Scheduling | Departure, availability, CapacityAllocation, operator cancellation event/resolution | Tidak menulis Booking atau Payment secara langsung. |
| Booking | Booker, participant, Booking, cancellation permintaan, Booking history; PrivateTripRequest/Offer hanya legacy/deferred persistence | Booking menjadi satu-satunya writer status Booking dan participant lifecycle. |
| Payment | Booking Financial Snapshot, PaymentObligation, PaymentAttempt, provider PaymentTransaction, buku besar alokasi peserta, exception, Refund, dan payout | PaymentAttempt mencatat percobaan; hanya PaymentTransaction terverifikasi menjadi fakta dana; alokasi peserta adalah ledger internal immutable. |
| Operations | TripExecution, checklist, notes, dan Departure History | Tidak mengubah Booking, peserta, atau kapasitas secara langsung. |
| Crew | CrewProfile dan DepartureCrewRosterEntry | Roster kru bersifat administratif; tidak menciptakan User, CrewAssignment, atau alur kerja availability. |
| Finance | Expense, adjustment, reconciliation, dan typed evidence association | Finance membaca source facts yang telah diakui; tidak mengubah fakta sumber. |
| Notification dan Outbox | OutboxMessage, NotificationDelivery, percobaan pengiriman, dan notification template | Pekerjaan eksternal hanya berjalan setelah transaksi sumber commit. |
| Audit | AuditEvent dan jejak pembacaan/pengungkapan data sensitif | Append-only; metadata tidak boleh memuat secret, token, full NIK, atau binary evidence. |

### 2. Aturan integrasi lintas domain

1. Modul hanya mengakses domain lain melalui application port/query contract yang disepakati. Tidak ada direct cross-module Prisma write atau pemanggilan storage langsung.
2. Booking mengorkestrasi Catalog, Pricing, Scheduling, dan Payment melalui port; alokasi kapasitas dan kewajiban pembayaran dibuat atomik sesuai invariant domain.
3. Scheduling memiliki Departure dan CapacityAllocation; Booking memiliki Booking/status history; Operations memiliki TripExecution dan execution history. Ketiga lifecycle tersebut tidak saling menggantikan.
4. Payment menyimpan transaksi provider secara agregat dan atribusi nominal per peserta sebagai ledger internal. Finance hanya membaca transaksi dan payout yang sudah diakui.
5. CMS/Catalog/Finance memiliki association konten/bukti masing-masing. Media memeriksa purpose, owner association, scan state, public approval, dan delivery latch sebelum file dapat disajikan.
6. Outbox event dibuat dalam transaksi yang sama dengan perubahan sumber. Worker memproses setelah commit dengan lease, idempotency, bounded retry, redaction, dan dead-letter yang terkontrol.
7. Security memiliki policy akses, Legal Hold, dan RetentionAssignment; Media hanya menjalankan cleanup MediaAsset V1. Retensi generik Booking/Participant dan arsip Finance tetap target masa depan, bukan worker V1.
8. TeamMemberProfile publik dan CrewProfile operasional adalah aggregate berbeda. CTA WhatsApp direktori tim tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, payment, atau CrewAssignment.

### 3. Rujukan kontrak

- [Aturan Bisnis](../business/BusinessRules.md) — keputusan Owner dan alur kerja bisnis.
- [Model Domain](../domain/DomainModel.md) — aggregate, state, invariant, dan transaksi.
- [Database Schema](../database/DatabaseSchema.md) — struktur fisik dan integritas data.
- [Kontrak API](../api/APIContracts.md) — endpoint, DTO, permission, dan integrasi.
- [Spesifikasi Frontend](../frontend/FrontendSpecification.md) — pengalaman dan integrasi antarmuka.
- [Spesifikasi Keamanan](../security/SecuritySpecification.md) — authorization, privacy, dan data protection.
- [Operasional Runtime](../runtime/RuntimeOperations.md) — worker, provisioning, backup, dan runbook.
- [Pengujian dan Rilis](../testing/TestingAndRelease.md) — skenario penerimaan dan release gate.
- [Implementation Progress](../implementation/ImplementationProgress.md) — status implementasi dan evidence aktual.

## Konsistensi Transaksi TravelProduct

Catalog/Pricing/Itinerary/Media memakai satu pola aplikasi untuk mutasi yang memengaruhi proyeksi TravelProduct: source mutation dan pembuatan revision DRAFT seluruh produk terdampak dilakukan melalui satu transaction boundary. Untuk perubahan master bersama, Catalog menemukan semua produk yang mengacu pada master, mengunci aggregate dalam urutan ID deterministik, membangun snapshot masing-masing, lalu menulis AuditEvent dan Outbox sesuai kontrak. Tidak ada pemisahan commit antara source data dan revision pointer. Snapshot builder berada pada sisi Catalog dan membaca typed source rows; Pricing/Itinerary/Media tidak membangun snapshot publik sendiri. Public Website API hanya membaca published revision dan revision-media; Preview Admin hanya membaca current draft. Status scanner/delivery dan Departure availability tetap menjadi gate terpisah, bukan alasan untuk mengubah revision konten.


## Keputusan Owner — RBAC per akun, Audit Log, Finance, Trip ON/OFF, dan go-live

- Role manusia V1 tetap hanya OWNER dan ADMIN. Owner menetapkan permission granular per akun ADMIN; Admin A dan Admin B dapat memiliki hak berbeda. Pernyataan lama tentang mapping ADMIN seragam untuk semua akun dinyatakan digantikan. Tidak dibuat role manusia baru per staf.
- Admin yang diberi permission CMS/Catalog/Trip dapat membaca, membuat, mengubah, meninjau, menerbitkan, dan mengelola konten sesuai permission akun. Setiap tindakan penting Owner maupun Admin wajib diaudit.
- Audit Log hanya dapat dibaca Owner atau Admin dengan permission audit read. AuditEvent append-only/immutable bagi semua pihak, termasuk Owner; tidak ada API/UI untuk edit atau delete.
- Audit record harus menunjukkan timestamp server (tanggal/waktu), identitas/nama akun aktor, tindakan, target/objek, hasil, alasan/keterangan, dan correlation/request context yang aman. Jangan merekam password, token, secret, atau PII yang tidak diperlukan.
- Laporan keuangan hanya dapat dilihat dan diekspor Owner atau Admin dengan permission khusus dari Owner. Laporan read-only: tidak ada edit/delete angka atau laporan. Koreksi hanya dilakukan pada fakta transaksi sumber melalui workflow domain yang sah (misalnya adjustment/reversal), dengan audit trail; tidak boleh mengubah output laporan diam-diam.
- Trip published memiliki status operasional ON/OFF terpisah dari publication state/revision. OFF menghentikan penawaran/Booking baru sesuai kontrak domain, tetapi tidak menghapus Trip, konten, published revision, histori, atau Booking lama. Status dapat diaktifkan kembali.
- Pada go-live pertama, halaman dan konten awal yang disepakati harus sudah lengkap dan siap tampil ke publik. Starter provisioning/publication menjadi release acceptance gate. Setelah konfigurasi tersedia, provisioning ulang wajib no-op dan tidak boleh menimpa perubahan Owner.

## Keputusan arsitektur Owner — lifecycle dan read-only surfaces (2026-12-22)

- Identity menjadi sumber effective permission per akun ADMIN dengan default-deny dan grant oleh Owner. Modul peer (CMS, Catalog, Scheduling, Finance, Audit) memeriksa permission individual melalui backend policy boundary.
- Audit write berada pada transaction boundary tindakan penting; kegagalan pencatatan audit menggagalkan mutasi yang diwajibkan diaudit. Audit read merupakan use case terpisah dengan permission khusus; storage tetap append-only.
- Finance report merupakan query/projection/export read-only. Koreksi angka tidak dilakukan pada hasil laporan; domain sumber menyediakan adjustment/reversal yang immutable dan diaudit.
- TravelProduct availability gate diterapkan konsisten pada public catalog, detail, search, recommendations, sitemap, dan Booking orchestration. Cache invalidation/TTL memastikan OFF tidak tetap terlihat atau dapat dipesan setelah command sukses.
- CMS Product Workspace dan Trip Availability workspace berbagi lifecycle revision. Trip OFF dapat dibuka langsung ke editor; draft/preview/publish tetap privat sampai ON dan Published.
- Starter content provisioning dan first-publication adalah deployment/go-live release gate. Provisioning idempotent hanya saat belum ada konfigurasi; retry tidak menimpa Owner edits.

### Trip availability gate

Public eligibility harus selalu menggunakan dua kondisi independen: TravelProduct publication status PUBLISHED dan availability_status ON. Gate diterapkan pada list/search/detail TravelProduct dan public Departure query; checkout context memakai Departure public eligibility yang sama. OFF tidak mengubah revision pointer. Draft edit/Preview/Review/Publish tetap berjalan saat OFF, tetapi public response tetap tersembunyi sampai availability diubah ON secara eksplisit.



## Keputusan Owner — Orkestrasi DP cutoff dan kapasitas forfeiture (2026-12-24)
- Booking memiliki satu PaymentObligation agregat; PaymentAllocation tetap mengatribusikan pembayaran ke peserta individual. H-3 worker hanya mengubah peserta yang masih memiliki unpaid remaining share.
- Scheduling tetap satu-satunya pemilik CapacityAllocation dan counter Departure. Payment/H-3 processor meminta pelepasan tepat satu slot per peserta FORFEITED melalui command port Scheduling dalam transaksi yang sama; tidak melakukan direct write ke tabel Scheduling. Departure V1 hanya memakai capacity_unit PARTICIPANT.
- Seluruh Departure V1 memakai capacity_unit PARTICIPANT; setiap peserta FORFEITED melepas tepat satu unit. GROUP hanya legacy/deferred dan tidak boleh dipakai pada Departure baru. Ledger release harus append-only/idempoten dan mempertahankan snapshot allocation awal.
- Capacity available tidak membuka booking window. Departure status, availability ON/OFF, booking_opens_at, dan booking_closes_at tetap menjadi gerbang penerimaan Booking.


## Kebijakan nominal IDR bulat (keputusan Owner 2026-12-27)

Semua monetary input, application service, provider instruction, payment/refund allocation, finance projection, dan export pada NUN V1 harus menggunakan IDR dan nominal Rupiah bulat. Pembagian/persentase menggunakan half-up ke Rupiah terdekat (0,5 naik); DP dibulatkan lalu balance dihitung sebagai total dikurangi DP. Tidak ada multi-currency metric grouping atau FX. Currency tetap diverifikasi secara internal pada batas Midtrans dan disimpan pada snapshot/fakta transaksi.
