# Implementation Module Breakdown & Progress Checklist — NUN ADVENTURE V1

> **Status tracker diperbarui terhadap source saat ini:** `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` (120 Prisma models, 37 migration directories), CI #3428 SUCCESS; PR #137 sudah merged. Branch dokumentasi `docs/domain-documentation-reconciliation` adalah branch kerja yang berubah selama rekonsiliasi; verifikasi HEAD dilakukan dari GitHub saat setiap checkpoint, bukan disalin sebagai SHA statis di tracker. Runtime backend sudah tersedia untuk sebagian domain; tracker ini bukan persetujuan memulai scope coding baru atau production release.

Dokumen ini adalah satu-satunya pusat tracking status implementasi dan evidence per modul. Spesifikasi, decision register, schema status, audit, dan blueprint tetap menjadi canonical owner untuk requirement dan keputusan. Jangan menyalin status progres ke dokumen tersebut; perbarui checklist ini ketika evidence baru diterima.

## 1. Cara menggunakan checklist

- Pecah pekerjaan menurut modul/domain dan dependency, bukan menurut SG ID. ID seperti SG-001/M1A/M2E tetap dipakai sebagai referensi sejarah/evidence, bukan urutan backlog.
- Status baseline dan evidence harus diperbarui mengikuti exact SHA `main` yang sedang diaudit. `AVAILABLE ON MAIN` hanya berarti artefak yang disebut memang tersedia pada source `main`, bukan seluruh use case siap atau telah dideploy.
- `PR-ONLY` berarti bukti berada pada branch yang belum di-merge ke `main`. PR #137 tidak lagi termasuk kategori ini karena sudah merged. `TARGET DESIGN` berarti requirement/DDL/kontrak didokumentasikan tetapi runtime atau persistence yang dibutuhkan belum terbukti tersedia. `NOT VERIFIED` berarti evidence/repository/environment belum diperiksa. `NOT STARTED` berarti pekerjaan implementasi yang tercakup belum memiliki evidence selesai.
- Setelah implementasi diotorisasi, pecah modul menjadi PR yang dapat ditinjau. Setiap perubahan harus menyertakan exact base/head SHA, hasil pemeriksaan yang relevan, keputusan yang berubah (jika ada), dan link evidence. Jangan tandai selesai hanya dari file spec, Prisma model, migration source, atau workflow CI.
- Kolom Evidence diperbarui hanya setelah artefak tersedia. Catat PR/commit, test atau pemeriksaan yang dijalankan, environment, tanggal, dan hasil. Untuk pekerjaan yang belum diotorisasi, biarkan kosong.
- Checklist ini tidak memberi izin memperluas scope implementasi, mengubah kontrak bisnis, atau merilis production. PR #137 sudah merged; runtime yang ada tetap harus dibedakan dari fitur yang belum diimplementasikan dan deployment yang belum dibuktikan.

## 2. Ringkasan baseline evidence

| Evidence class | Snapshot yang diketahui | Batas klaim |
|---|---|---|
| `main` | SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; 120 Prisma models dan 37 migration directories; CI #3428 SUCCESS | Membuktikan source/CI pada exact SHA, bukan populated-client DB preflight, staging/production deployment, restore drill, atau seluruh V1 workflow. |
| Documentation work branch | `docs/domain-documentation-reconciliation` (HEAD diverifikasi langsung pada checkpoint GitHub) | Perubahan dokumentasi masih berupa branch review; belum merged ke `main`. Tidak mengubah runtime source. |
| PR #137 | Merged ke `main` pada 17 Desember 2026; membawa Media Runtime lokal, CMS Page, Team Directory, IAM-014, First Owner bootstrap, backup runtime manual, dan migration terkait | Runtime yang sudah merged harus dinilai dari source `main`; keberadaannya tidak membuktikan staging, populated DB preflight, UI frontend, restore drill, atau production readiness. |
| Target design | API, domain, frontend, schema additive, observability, operasi, dan deployment sebagaimana spesifikasi | Target desain bukan bukti kode, migration, test, deployment, atau environment. |
| Environment | Belum ada evidence environment produksi/staging yang dilampirkan dalam baseline checklist | Populated database preflight, provider, backup/restore, secret, monitoring, recovery, dan release gate tetap harus dibuktikan secara terpisah. |

## 2.1 Baseline source evidence

- Baseline source `main` setelah PR #137 merged: SHA `65e13f52b537bfb7b213f3952837963a36d6e938`, 120 Prisma models/tables, 37 migration directories.
- CI #3428 SUCCESS pada exact SHA tersebut. Bukti ini hanya mencakup task CI pada SHA itu; bukan populated client database, staging/VPS, production, provider onboarding, restore drill, atau current branch CI.
- PR #137 merged pada 17 Desember 2026; Media Runtime dan Team Directory source implementation termasuk baseline `main`.
- Status progres implementasi yang berlaku adalah baris modul pada §4 dan bukti PR/commit/test terbaru yang ditambahkan ke tracker ini. Snapshot audit lama tidak menjadi status kedua.

## 2.2 Source-document crosswalk

Pemetaan sumber ke D1–D10 selama Docs-First reconciliation dikelola pada [Documentation Consolidation Assessment](documentation-consolidation-assessment.md) dan index [docs/README](../README.md). Tracker ini tidak mengulang tabel migrasi dokumen atau membuat status kedua.

Readiness matrix/planning, V1 workplan, dan documentation audit register yang lama telah diserap ke D10/T/assessment lalu dihapus dari branch. Gunakan D10 untuk acceptance/release gates, T untuk progres implementasi, dan assessment hanya untuk crosswalk/disposition sementara. Transitional source docs yang masih ada dicantumkan pada docs index sampai final content crosswalk dan disposition disetujui.

## 3. Urutan dependency

```mermaid
flowchart TD
  A[01 Repository & delivery foundation] --> B[02 Database and migration gates]
  A --> C[03 Identity, access and security foundation]
  B --> D[04 CMS and media]
  C --> D
  C --> E[05 Catalog and pricing]
  B --> E
  D --> E
  E --> F[06 Meeting point and itinerary]
  F --> G[07 Departure and capacity]
  G --> H[08 Booking and participant]
  C --> H
  H --> I[09 Payment and Midtrans]
  I --> J[10 Refund and finance completion]
  H --> K[11 Private Trip]
  G --> K
  D --> L[12 Public frontend]
  E --> L
  H --> L
  I --> L
  C --> M[13 Admin frontend]
  D --> M
  G --> M
  J --> M
  H --> N[14 Operations and crew]
  A --> N
  D --> O[15 Integration, security and quality evidence]
  H --> O
  I --> O
  K --> O
  L --> O
  M --> O
  N --> O
  J --> O
  O --> P[16 Observability, deployment and production gate]
```

Foundation, database gate, dan identity/security dapat berjalan paralel secara terbatas setelah owner dan kontrak ditetapkan. CMS/Media dan Catalog boleh paralel setelah publication/read ports serta snapshot contract disepakati. Shared schema/migration lintas modul tidak diparalelkan tanpa review dependency/locking. Jalur critical booking berbayar adalah `01/02/03 → 05/06/07 → 08 → 09 → 12 → 15 → 16`; `04` diperlukan untuk konten/media publik yang masuk scope rilis. Refund/payout menambah modul 10. Private Trip bergantung pada 05–08 dan dapat paralel hanya setelah port, transaction owner, dan grant/security contract stabil.

## 4. Checklist per modul

`Acceptance` harus dipenuhi untuk scope modul yang benar-benar dipilih. `Evidence` mencatat bukti aktual; kosong berarti belum diserahkan/diterima. Status awal mengikuti kolom baseline dan bukan perkiraan persentase.

| ID / modul | Status awal dan evidence baseline | Depends on | Scope dan batas ownership | Acceptance criteria terukur | Required completion evidence | Evidence aktual / blocker |
|---|---|---|---|---|---|---|
| **01 — Repository & Delivery Foundation** | `PARTIALLY READY`; baseline repo/package/Rush diketahui. Setup workflow belum diverifikasi dalam assessment. | Tidak ada; prasyarat semua modul. | Backend package boundaries, local development, lint/typecheck/build/CI conventions, config/error/logging patterns. Tidak memasukkan production secret atau runtime feature business. | Setup bersih dapat direproduksi; package ownership dan command resmi tercatat; checks pada candidate SHA selesai; log/error tidak membocorkan PII/secret. | PR + base/head SHA; setup verification record; hasil checks/CI exact SHA; keputusan package/config owner. | **Belum dijalankan pada tahap ini.** Blocker: owner delivery dan baseline CI exact-head perlu dikonfirmasi saat implementasi disetujui. |
| **02 — Database & Migration Safety** | `READY WITH CONDITIONS`; schema `main` 120 Prisma models/37 migration directories pada SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; CI #3428 SUCCESS. Deployment/populated target belum dibuktikan. | 01; setiap modul domain sesuai urutan schema. | Database package, additive/compatible migrations, lock/transaction consistency, migration dependency DAG, populated-database preflight dan rollback/recovery plan. DDL target tidak dianggap applied. | Clean deployment dan catalog assertion lulus; upgrade pada salinan populated DB melewati preflight; tidak mengubah nilai/data historis secara otomatis; DAG/lock order valid; production state tetap belum diklaim tanpa evidence. | Migration PR + exact SHA; clean/catalog output; sanitized populated DB preflight; reviewer approval; deployment evidence per environment bila dilakukan. | Blocker sebelum perubahan terkait: inventory/preflight tiap client DB dan schema owner approval. Gap field-level audit pada seluruh 114 tabel tetap tercatat di Schema Status. |
| **03 — Identity, Access & Security Foundation** | `PARTIALLY READY`; Identity/MFA, invitation/password-reset, IAM-014 role delegation, dan First Owner bootstrap tersedia di `main`; route-wide CSRF coverage (CrewProfile/CrewRoster/ExpenseVoid/FinanceAdjustment/PaymentException mutations belum memasang CsrfGuard), public capability-bound CSRF token runtime belum tersedia, password change, staff lifecycle/revoke-all, `CSRF_HMAC_KEY` provisioning/key custody/recovery, dan deployment provisioning masih menjadi gap; session-bound token service sudah ada pada main. | 01–02. | Backend auth/session/RBAC/MFA/CSRF/origin/proxy/audit/redaction/key boundaries; Admin bootstrap procedure. Frontend identity UI masuk modul 13. Tidak membuat customer account, OTP, atau participant login. | Route/permission matrix lengkap; positive dan negative authorization tests; CSRF/origin/session/MFA/recovery/revocation tests, termasuk key missing/invalid hard-fail, key rotation, positive/negative seluruh mutation route, dan capability-bound token sebelum public runtime; bootstrap dry-run dan recovery procedure ditinjau; secret/key tidak masuk log. | PR/commit; route coverage report dan security tests; bootstrap dry-run evidence; threat/permission review; environment config evidence tanpa secret. | Blocker: trusted proxy/key custody/recovery owner, password change/staff lifecycle/revoke-all, dan provisioning `CSRF_HMAC_KEY` per installation, pemasangan CsrfGuard dan positive/negative route tests untuk seluruh mutation controllers, serta capability-bound token sebelum public checkout/PrivateTrip runtime. |
| **04 — CMS & Media Runtime** | `PARTIALLY READY`; CMS Page, Team Directory, MediaAsset lifecycle, MediaAssetVariant, Media Runtime lokal, public delivery, dan cleanup worker tersedia pada `main`. SiteConfiguration/navigation/FAQ/Gallery API, frontend CMS UI, populated DB/storage preflight, dan staging E2E belum selesai. | 01–03; media API/UI dapat dislice sesuai contract. | CMS page/revision/publication dan MediaAsset lifecycle, scanner, private/public delivery, variants, cleanup dan provisioning. Finance importer tidak memiliki ownership media. TeamMemberProfile CMS bukan Crew Operations. | Draft/revision/publish/rollback sesuai contract; purpose association tidak dapat dipalsukan; upload scan/quarantine dan private read terkontrol; public delivery fail-closed; exact-object-version cleanup menghormati references/Legal Hold; restore/recovery tests lulus. | Source `main` exact SHA; security/concurrency tests; populated DB/storage preflight; staging object lifecycle and restore evidence; provisioning/runbook. | Blocker: populated data/Legal Hold preflight; local filesystem/ClamAV/VPS/proxy/role mapping; UI integration; staging E2E; backup/restore evidence. PR #137 sudah merged; `OPERATIONAL_PRIVATE` tetap di luar V1. |
| **05 — Catalog & Pricing** | `NOT READY`; target contracts/schema; runtime Catalog/Pricing produk lengkap tidak tersedia pada `main`. Hanya subset Catalog Media API yang tersedia; Destination/TravelProduct/package/pricing/quote/scheduling management belum tersedia. | 01–04 untuk published media; 02–03 untuk data/auth. | Product/destination/package/add-on, pricing/quote, publication version dan immutable commercial snapshot. CMS mengelola konten; Pricing owner harga/quote. | Hanya published/eligible product dapat dibeli; quote dihitung server-side; package, add-on, Meeting Point adjustment dan price snapshot deterministik; client tampering ditolak; perubahan katalog tidak mengubah Booking snapshot lama. | API/DB/frontend contract PR; unit/integration/property boundary tests; catalog publication/quote evidence; traceability requirements-to-tests. | Blocker: final owner port/API dan compatibility snapshot; media publication dependency jika aset digunakan. Jangan menganggap Catalog Media API sebagai runtime Catalog/Pricing produk. |
| **06 — Meeting Point & Itinerary** | `NOT READY`; target design/contract. | 05; schema gate 02. | Konfigurasi Meeting Point, compatibility dengan product/package/Departure, itinerary snapshot dan selection pada Booking. Tidak menjadi kapasitas atau attendance workflow. | Hanya opsi valid untuk product/departure tersedia; adjustment/default nol sesuai keputusan; selected values disimpan immutable pada Booking; invalid/stale option ditolak dan diuji. | PR + contract; schema/catalog tests; quote/checkout compatibility tests; acceptance trace. | Blocker: source of truth/compatibility contract dan snapshot owner selaras dengan Catalog. |
| **07 — Departure & Capacity** | `NOT READY`; sejumlah persistence scheduling/CapacityAllocation pada `main`, tetapi atomic runtime flow belum lengkap. | 02, 05, 06. | Departure scheduling, availability, hold/allocation/release, expiry, locking dan race-safe capacity. Availability bukan reservation. | Parallel purchase tidak melampaui capacity; failed/expired checkout melepaskan allocation secara konsisten; release dapat mempertahankan Departure historis sesuai M1C; retry/callback race idempotent; no PRE_TRIP readiness/check-in. | PR + concurrency/rollback/idempotency tests; database invariant evidence; trace to scheduling/transaction specs. | Blocker: transaction/lock order, expiry orchestration, capacity owner dan migration preflight untuk DB klien. |
| **08 — Booking & Participant** | `NOT READY`; persistence checkout, grants, participant lifecycle, allocation-ledger dependencies tersedia pada `main` sesuai paket yang tercatat; checkout runtime lengkap belum terbukti. | 01–03, 05–07. | Anonymous checkout, Booker access grant, participants/PII, immutable commercial snapshot, booking confirmation/cancellation/reschedule boundary dan ledger integration. Payment obligation tetap agregat per Booking. Tidak ada participant account/intake link/OTP/KTP upload/attendance. | Atomic Booking + participant + snapshot + allocation + obligation + access grant; NIK typed 16 digit terenkripsi/masked/audited dan alamat `registered_address_ciphertext` sesuai policy; idempotency/concurrency/rollback terbukti; DP 50% atau FULL 100%; all required lifecycle and no-account cases pass. | PR + API/schema tests; security/PII tests; concurrency and rollback evidence; exact requirements trace; sanitized logs/audit check. | Blocker: Catalog/Departure API stable; key custody/encryption config; policy snapshot; populated legacy data preflight. Jangan membangun lagi persistence M1/M2/M3 yang sudah ada di `main`. |
| **09 — Payment & Midtrans** | `NOT READY`; PaymentObligation/persistence dan exception lifecycles tersedia sebagian di `main`; Midtrans adapter/orchestration bukan runtime lengkap `main`. | 02, 08; 03 untuk callback/auth and secrets. | Payment instructions, Midtrans adapter, callback/Get Status, transaction facts, reconciliation, late/duplicate events dan exception/application. Payment transaction/provider tetap agregat per Booking; participant ledger internal untuk allocation. | DP tepat 50% atau FULL 100%; valid signature/order/amount/currency; callback replay/out-of-order idempotent; server-to-server Get Status; expiry transaksi mengikuti fakta/configuration Midtrans yang terverifikasi tanpa TTL lokal 15 menit; deadline H-3 dan forfeiture adalah aturan bisnis terpisah; tidak ada manual proof workflow NUN. | PR + provider sandbox evidence; signature/replay/idempotency tests; reconciliation scenarios; redacted webhook logs; finance/payment traceability. | Blocker: merchant onboarding/credentials/webhook; verifikasi kemampuan dan konfigurasi expiry provider untuk instruksi awal serta `BALANCE`; booking contract; no activation until sandbox evidence. |
| **10 — Refund, Payout & Finance Completion** | `PARTIALLY READY`; Finance/typed reconciliation, adjustment/expense void, allocation, PaymentException, dan RefundPayoutException termasuk proof upload completion melalui Media Runtime tersedia sebagai subset di `main`; Midtrans, full payout orchestration, refund calculation, UI, dan export gaps remain. | 02, 08–09; 04 for private proof assets used by payout. | Cancellation/refund calculation, participant paid-share, payout/exception, reconciliation/import/export, expense and adjustment. Payment owns payment facts; Finance does not rewrite PaymentTransaction or Booking state. Importer remains operational tool. | Refund policy H-14+ 100%, H-13–H-7 50%, H-6–H-0 0% of participant paid amount; H-3 forfeiture; reschedule max once; one successful payout per Refund; exceptions/reversals retain provenance and no duplicate cash recognition; reports reconcile to source ledger. | PR + calculation/boundary tests; provider/bank sandbox or controlled evidence; reconciliation fixture/results; audit/export trace; operational runbook. | Blocker: provider payout workflow, finance UI ownership, M3D export scope, policy snapshots and proof media dependency. Reuse main Finance/reconciliation; do not duplicate. |
| **11 — Private Trip** | `NOT READY`; Request access grant persistence exists per Schema Status; complete route/offer runtime not verified. | 03, 05–08; 07 for capacity/Departure. | Request → review/offer → accept/decline/expiry/close lifecycle; request-scoped grant; quote and booking creation. | Grant scoped to one Request, revocable and not exposed in URL; accept/decline/expiry/close races are atomic/idempotent; withdrawal behavior follows contract; accepted offer creates correct snapshot/allocation; no customer account/OTP/public general link. | PR + lifecycle/race/security tests; request/offer API contract tests; audit/provenance evidence. | Blocker: stable pricing, availability, booking ports, grant cookie security. CTA website is not a Private Trip booking or request unless explicit contract says so. |
| **12 — Public Website & Checkout Frontend** | `SCAFFOLD ONLY — NOT READY`; frontend repository terpisah terverifikasi, tetapi Home/Destinations/Packages masih statis/empty-state dan belum ada katalog/Booking/checkout integration. | 04–09, 11 where feature included; frontend repository/owner first. | Public navigation, CMS/catalog/team directory, product detail, anonymous checkout/payment and status/error/loading/accessibility. Frontend consumes API; no business calculation/authority in browser. | All approved routes/URL/SEO and CTA work; checkout validation/error/loading accessible; no PII/token in URL/storage/log; cookies/CSRF/CORS contract respected; E2E against candidate backend verifies successful and negative flows. | Confirmed repository and owner; PR + browser E2E/accessibility/security evidence; API version/SHA matrix; staging evidence. | **Blocker:** integrasi CMS/Team Directory/Catalog/Booking/Checkout API, browser E2E, accessibility, SEO/CTA, dan design reconciliation. |
| **13 — Admin Frontend & Operator UX** | `SCAFFOLD ONLY — NOT READY`; Dashboard shell dan Login page ada, tetapi belum ada protected session/MFA flow, CMS Admin, Team Directory Admin, atau operator workflows. | 03–08, 10; stable API contracts. | Admin identity/MFA/session, CMS/catalog, Departure/roster, Booking/refund/finance controls. Permission boundaries enforced by backend; operator workflow does not become PRE_TRIP checklist or participant attendance. Team Directory profile remains distinct from Crew Operations roster. | Role-scoped screens/actions; denied action tested; CSRF/session/MFA; reason/step-up for privileged action; roster CRUD only and no CrewAssignment lifecycle; audit-sensitive views masked; end-to-end workflow evidence. | Confirmed repository/owner; UI PR; permission and browser E2E evidence; API-SHA compatibility; accessibility/security review. | Blocker: protected session/MFA, CMS/Team Directory UI, role-scoped screens, API integration, browser E2E, accessibility, and visual alignment. |
| **14 — Operations, Crew & Participant Coordination** | `PARTIALLY READY`; M2E roster CRUD/history/concurrency backend evidence exists on `main`; manifest/TripExecution/operational workflows not complete as V1 runtime. | 01–03, 07–08; Admin UI 13 for operator interface. | Eligible Booking-derived manifest, Departure history, TripExecution ON_TRIP/POST_TRIP where specified, simple Departure crew roster, manual/offline participant coordination. | Manifest includes only confirmed/eligible participants; no attendance/check-in or actual presence capture; PRE_TRIP remains offline/manual; crew assignment stays roster-only; operations history has auditable snapshots. | PR + API/authorization/concurrency tests; manifest fixtures; sanitized audit/history evidence; SOP owner sign-off. | Blocker: downstream Booking runtime and scope of TripExecution owner/UI. Do not rebuild M2E persistence or activate deferred CrewAssignment. |
| **15 — Cross-module Quality, Security & Observability** | `PARTIALLY READY`; test/trace specifications and some main CI/runtime controls exist; complete V1 integration evidence not available. | Incremental with 01–14; before release all in-scope modules. | Requirement-to-test trace, integration, negative/security, concurrency, privacy, operational metrics/logging/alerts and incident response. Observability is proportionate to one modular monolith/client deployment. | Every in-scope acceptance requirement maps to executable check or explicitly approved manual evidence; critical payment/PII/auth/capacity/media paths covered; redaction and alert scenarios verified; failures resolved on exact candidate SHA. | Exact SHA test/CI reports; trace matrix; security review; dashboards/alert test; incident exercise evidence. | Blocker: implementation candidate and environment; monitoring ownership/thresholds; do not infer success from documentation or CI workflow presence. |
| **16 — Deployment, Recovery & Production Gate** | `NOT READY`; no staging/production evidence attached; production readiness not established. | 01–15 and explicit release authorization. | Per-client install/database isolation, secrets/provider provisioning, migration preflight, media storage, monitoring, backup/restore, key recovery, incident and rollback/recovery. | Each client DB isolated; reviewed migration applied and reconciled; providers/keys verified; backup recoverability and restore drill pass; monitoring/on-call/incident owner accepted; production release checklist signed with residual gaps explicitly accepted. | Environment-specific signed evidence; migration/preflight report; provider verification; backup and restore drill; security/config review; release approval and exact SHA. | Blocker: deployment/provider/merchant owners; populated DB evidence; backup/restore and recovery evidence; release authorization. No production claim before gates pass. |

## 5. Modul dan kebutuhan V1 yang tercakup

| Requirement group | Modul utama | Canonical references |
|---|---|---|
| Foundation, package boundaries, delivery | 01, 02 | [Arsitektur Backend](../architecture/backend-system-architecture.md), [Strategi pengujian dan quality gate D10](./backend-testing-specification.md), [Implementation Readiness Planning](./backend-testing-specification.md) |
| Identity, authorization, privacy, security | 03, 08, 12–13, 15–16 | [Authentication and Authorization](../api/authentication-and-authorization.md), [Identity Security Specification](./identity-security-implementation-specification.md), [Backend Authorization Matrix](./backend-authorization-matrix.md) |
| Schema, migration, database isolation | 02 and each dependent module | [Schema Status](../domain/schema-implementation-status-and-readiness.md), [Logical Schema](../domain/postgresql-logical-schema.md), [Data Dictionary](../domain/postgresql-data-dictionary.md), [DDL Design](../domain/postgresql-ddl-design.md), [Arsitektur Backend](../architecture/backend-system-architecture.md) dan [Media Runtime Provisioning](../operations/media-runtime-provisioning.md) |
| CMS, Media Runtime, provisioning | 04, 12–13, 16 | [CMS Runtime](./cms-runtime-implementation-specification.md), [Media Runtime](./media-runtime-implementation-specification.md), [Media Provisioning](../operations/media-runtime-provisioning.md) |
| Catalog, product, pricing, itinerary | 05–06, 12–13 | [Product Requirements](../product/product-vision-and-requirements.md), [API Contracts CMS/Catalog/Scheduling](../api/api-contracts-cms-catalog-scheduling-v1.md), [Backend Use Case Catalog](./backend-use-case-catalog.md) |
| Scheduling, capacity, roster, operations | 07, 14 | [Domain Model](../domain/domain-model-and-data-ownership.md), [Operations API](../api/api-contracts-operations-finance-outbox-v1.md), [Backend Use Cases](./backend-use-case-catalog.md), [Frontend Integration](./frontend-integration-specification.md), [D10 Tests](./backend-testing-specification.md), [Operational Readiness](./operational-readiness-specification.md) |
| Booking, identity intake, payment | 08–09, 12 | [Booking Public Checkout Design](./booking-public-checkout-design.md), [Booking Runtime](./booking-runtime-implementation-specification.md), [Booking/Payment API](../api/api-contracts-booking-payment-v1.md) |
| Midtrans, refund, Finance, exception | 09–10, 13–16 | [Client Decisions](../business/client-decisions-and-open-items.md), [Refund/Payout Exception Runtime](./refund-payout-exception-runtime-specification.md), [Finance Importer](../operations/finance-reconciliation-importer.md), [Operations/Finance API](../api/api-contracts-operations-finance-outbox-v1.md) |
| Private Trip | 11–12 | [Booking/Payment API](../api/api-contracts-booking-payment-v1.md), [Private Trip Lifecycle Audit](../audits/private-trip-request-offer-lifecycle-audit.md), [Booking Runtime](./booking-runtime-implementation-specification.md) |
| Testing, traceability, evidence | 15 and each module | [Backend Testing Specification](./backend-testing-specification.md), [Backend Data Traceability](./backend-data-traceability.md), [Readiness Planning](./backend-testing-specification.md) |
| Deployment, backup, recovery, release | 16 | [Operational Readiness](./operational-readiness-specification.md), [Backup and Recovery](../operations/backup-and-recovery-v1.md), [Arsitektur Backend](../architecture/backend-system-architecture.md) dan [Media Runtime Provisioning](../operations/media-runtime-provisioning.md) |

## 6. Status awal yang dipertahankan

Daftar status berikut adalah snapshot readiness historis pada 16 Desember 2026, bukan status terkini. Status terkini berada pada tabel modul §4 dan harus diperbarui berdasarkan evidence exact SHA; checklist ini merapikan kelompok assessment 16 workstream untuk pelaksanaan:

- Foundation `PARTIALLY READY`; database `READY WITH CONDITIONS`; identity/security `PARTIALLY READY`.
- CMS/Media `PARTIALLY READY`; Catalog, Meeting Point/Itinerary, Departure/Capacity, Booking, Payment, Private Trip `NOT READY`.
- Refund/Finance `PARTIALLY READY`; frontend public dan Admin `NOT VERIFIED`.
- Integration/Security/E2E `NOT READY`; Deployment/Production `NOT READY`.
- Crew Operations `READY WITH CONDITIONS` untuk reuse backend M2E yang sudah tersedia di `main`; bukan bukti UI, manifest lengkap, atau kesiapan operasi.

Status readiness tersebut berbeda dari kelengkapan implementasi: setiap kriteria pada tabel modul masih harus ditautkan ke evidence exact commit dan environment yang sesuai. Perubahan evidence dilakukan dengan tanggal dan reviewer pada kolom terakhir, tidak dengan menimpa snapshot baseline di atas.

### 6.1 Registrasi evidence per pembaruan

Gunakan format berikut di kolom `Evidence aktual / blocker` atau tambahkan baris bertanggal untuk modul yang sama:

`YYYY-MM-DD | status | PR/commit dan base..head SHA | tests/checks + hasil | environment | reviewer/approval | blocker/gap tersisa`

Kata “merged” hanya boleh dipakai jika merge benar-benar tercatat pada branch target; keberadaan PR, commit lokal, migration, CI workflow, atau environment berbeda tidak setara dengan merge atau deployment.

## 7. Ketentuan batas dan perubahan

- Semua invariant dan keputusan normatif tetap dimiliki dokumen canonical. Checklist hanya mengatur urutan, status dan evidence.
- Pertahankan Modular Monolith dan database per client. Jangan menambah microservice, queue, worker, cloud service, deployment tier, atau generic abstraction tanpa kebutuhan yang disetujui dan tercatat.
- Reuse implementasi `main` yang terverifikasi, termasuk runtime yang masuk melalui PR #137; jangan membangun ulang modul persistence atau Media/CMS worker yang sudah tersedia. Review source dan bukti aktual pada `main`, bukan branch PR yang sudah merged.
- Main, PR-only, local working tree, target design, CI, staging dan production evidence dilaporkan pada kelas yang berbeda.
- Lima sumber migrasi `PARTIAL` tetap dipertahankan beserta snapshot historisnya: `backend-testing-specification.md`, `media-runtime-implementation-plan.md`, `schema-design-reconciliation-identity-and-roster.md`, `schema-gap-resolution-blueprint.md`, dan `implementation-progress-checklist.md`. Checklist ini mengambil kategori progres hanya setelah provenance masing-masing diverifikasi pada tahap Progress Migration & Documentation Cleanup; pembuatan checklist ini tidak menghapus atau mengubah status crosswalk.
- Empat protected source files yang menunggu approval penghapusan tetap dipertahankan. VERIFIED mapping tidak berarti izin penghapusan.
- Target V1 tidak menambahkan PRE_TRIP readiness workflow, attendance/check-in, akun/OTP/link peserta, upload KTP, atau CrewAssignment lifecycle. NUN menjalankan koordinasi yang memang offline secara manual.
- Perubahan keputusan, scope, dependency utama, atau acceptance memerlukan decision record/review owner; status tracking tidak mengubah kontrak.

## 8. Gate sebelum coding dan release

### Sebelum coding

- [ ] User memberi otorisasi scope implementation secara eksplisit.
- [ ] Owner backend, database, frontend, security, operations, dan reviewer ditentukan.
- [ ] Exact baseline branch/SHA dan status working tree implementation diverifikasi; perubahan lokal tidak terkait dilindungi.
- [ ] Runtime yang masuk melalui PR #137 direview pada source `main` exact SHA, termasuk schema/migration, CI evidence, security/permission, filesystem/media lifecycle, dan batas runtime vs production; tidak ada keputusan merge PR yang masih tertunda.
- [x] Frontend repository terpisah telah ditemukan; owner/ownership dan API integration plan tetap harus dikonfirmasi sebelum pekerjaan frontend dimulai.
- [ ] API/domain/schema owner dan migration dependency/lock order untuk slice pertama disepakati.
- [ ] Key custody, trusted proxy, CSRF/origin, audit redaction, environment config, serta data preflight yang relevan memiliki owner.

### Sebelum production

- [ ] Acceptance/negative/concurrency/security checks seluruh release scope lulus pada exact candidate SHA.
- [ ] Populated client DB preflight, migration rehearsal, data/object disposition, dan rollback/recovery diterima.
- [ ] Merchant/provider, webhook, storage/scanner/proxy, secret rotation, TLS, dan role mapping diverifikasi pada environment yang tepat.
- [ ] Backup dan restore drill, key recovery, monitoring/alert, incident response, on-call dan Owner bootstrap dibuktikan.
- [ ] Frontend browser E2E, accessibility, privacy/security dan API compatibility lulus bila frontend masuk scope.
- [ ] Residual accepted gaps ditulis dan diterima secara eksplisit oleh approver release. Docs-First `PASS WITH ACCEPTED GAPS` bukan production approval.

## 9. Non-claim dan tahap berikut

Dokumen ini adalah satu-satunya tracker progres implementasi. Source `main` saat ini sudah memiliki runtime untuk sebagian Identity, CMS Page, Team Directory, Media, RefundPayoutException proof upload, Backup manual, dan beberapa Finance/Operations subset. Frontend memiliki scaffold terpisah. Tidak ada test/build/CI baru yang dijalankan oleh pembaruan checklist ini; CI #3428 SUCCESS adalah evidence yang sudah ada pada exact main SHA. Progress Migration & Documentation Cleanup dan konsolidasi dokumen tetap harus selesai sebelum sign-off Docs-First dan otorisasi scope implementasi berikutnya.
\n
