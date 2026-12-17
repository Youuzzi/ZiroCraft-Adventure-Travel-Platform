# Rencana Kesiapan Implementasi V1 — NUN ADVENTURE

> Status: assessment dan rencana berdasarkan dokumentasi serta source yang tersedia pada 16 Desember 2026. Dokumen ini bukan persetujuan untuk memulai coding, bukan klaim bahwa runtime siap, dan bukan production sign-off.

> **Status tracking:** readiness matrix/workstream pada dokumen ini adalah assessment dan dependency baseline bertanggal, bukan tracker progres berjalan. Status/evidence implementasi terkini dicatat pada [Implementation Progress Checklist](./implementation-progress-checklist.md); assessment di bawah tidak berubah hanya karena checklist dibuat.

## 1. Ringkasan eksekutif

Final Docs-First Sign-off berstatus **PASS WITH ACCEPTED GAPS**. Dokumentasi menyatakan keputusan bisnis dan batas arsitektur yang cukup stabil untuk menjadi acuan implementasi. Kesiapan implementasi keseluruhan tetap **NOT READY**: fondasi schema luas tersedia di `origin/main`, tetapi sebagian besar alur produk—CMS/Catalog/Pricing/Scheduling/Booking/checkout/Midtrans/refund penuh, frontend, worker Outbox, dan deployment—belum tersedia atau belum dibuktikan pada baseline tersebut.

Implementasi berikutnya sebaiknya dimulai dengan validasi foundation dan penutupan gerbang Identity/security yang tepat, bukan pengulangan migration/schema yang sudah merged. CMS/Media dapat ditinjau secara terpisah pada PR #137; pekerjaan yang bergantung pada CMS Page, Team Directory, upload/media runtime, First Owner bootstrap, atau IAM-014 harus menunggu keputusan integrasi PR tersebut. Desain/kontrak bisnis dan modul independen dari kemampuan itu dapat dirinci tanpa menunggu PR.

Critical path produk menuju booking berbayar adalah: **foundation & security → Catalog/Pricing → Scheduling/Capacity → Booking/Private Trip core → Payment/Midtrans → frontend integration → integration/security/E2E**. CMS/Media merupakan jalur paralel untuk konten dan public website, tetapi publikasi katalog yang memakai media bergantung pada Media Runtime. Production readiness merupakan jalur tersendiri sesudah build produk dan integrasi.

## 2. Konteks, aturan, dan batas

Readiness planning ini meneruskan sign-off tanggal 16 Desember 2026: 66 dokumen isi tercatat, 23 FULL AUDIT COMPLETE, 43 PARTIAL CROSS-AUDIT; seluruh path ditemukan dan tidak ada konflik keputusan kritis yang memaksa implementer menebak. Register audit tetap membedakan status audit dokumen dari kesiapan sistem. Lihat [Register Audit](../documentation-audit-register.md), [Matriks Kesiapan](./implementation-readiness-matrix.md), dan [Traceability Dokumentasi dan Pengujian](backend-testing-specification.md).

Keputusan yang menjadi batas rencana: modular monolith dan database terisolasi per client; NUN sebagai client pertama; kategori Open Trip, Private Trip, Camping, One Day Trip; tidak ada public login atau participant account/portal/attendance; DP tepat 50% atau FULL 100%; Midtrans automatic sebagai target V1; refund/reschedule mengikuti policy yang disetujui; identitas tanpa upload KTP; Private Trip memakai Request/Offer; Team Directory terpisah dari Crew Operations. Rujuk [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md), [Product Scope](../product/product-vision-and-requirements.md), dan [Business Workflows](../business/business-workflows.md). Rencana ini tidak mengubah keputusan tersebut.

## 3. Baseline repository dan bukti

### 3.1 Preflight

| Item | Kondisi saat assessment |
|---|---|
| Root | `C:/Users/HP/Documents/ZiroCraft-Adventure-Travel-Platform` |
| Branch | `docs/full-audit-finalization` |
| HEAD | `1e3beda2e99f022da22f2becea964529cd656029` |
| Upstream | Tidak dikonfigurasi/ditampilkan oleh `git rev-parse @{u}` |
| `origin/main` | `0845c0eb2359f99bc289b1cbee798f85748bb57d` |
| Ref PR #137 | `origin/feat/sg008-media-runtime-rush-main`, commit `1e3beda2e99f022da22f2becea964529cd656029` |
| Working tree sebelum dokumen ini | 36 tracked Markdown berubah, 4 direktori Rush untracked; kondisi ini telah ada sebelum planning |

Empat direktori Rush terdeteksi dan dipertahankan: `apps/api/.rush/`, `apps/api/rush-logs/`, `packages/database/.rush/`, dan `packages/database/rush-logs/`. Isi direktori bukan input readiness dan tidak diperiksa/diubah.

### 3.2 Tiga lapisan bukti

| Lapisan | Bukti yang digunakan | Cara menafsirkan |
|---|---|---|
| `origin/main` | Tree/source dan migration pada SHA `0845c0eb2359f99bc289b1cbee798f85748bb57d`; ringkasan akurat pada Readiness Matrix dan dokumen status schema | Baseline implementasi tergabung. Source/schema bukan bukti bahwa fitur sudah diterapkan di environment tertentu. |
| PR #137 | Ref pembanding tersedia pada commit HEAD branch planning; perubahan PR relatif `origin/main` mencakup CMS Page/TeamMemberProfile, Media Runtime, First Owner bootstrap, IAM-014, dan backup runtime lokal | PR-only sampai merge. Keberadaan source/test bukan bukti review/CI/staging/production sukses. Jangan menganggap aman untuk merge tanpa review PR dan bukti yang diperlukan. |
| Working tree lokal | 36 Markdown tracked berubah relatif HEAD sebelum dokumen ini; empat direktori Rush untracked | Perubahan dokumentasi lokal, bukan bukti implementasi. Jangan menyamakan diff ini dengan perubahan runtime PR atau main. Dokumen ini menjadi file dokumentasi lokal tambahan. |

Tidak ditemukan aplikasi web/Admin pada tree repository yang diperiksa; [Spesifikasi Integrasi Frontend](./frontend-integration-specification.md) juga menyatakan frontend tidak ada pada `origin/main` maupun branch PR #137 dan mengingatkan bahwa repository frontend terpisah belum diverifikasi. Karena itu dependency, API base URL dan integrasi deployment frontend berstatus **NOT VERIFIED** sampai repository/owner frontend ditentukan dan diperiksa.

### 3.3 Fondasi teknis yang terlihat

Root `package.json` menetapkan Node `>=26 <27` dan script Rush untuk build, lint, typecheck, test, serta format. `rush.json` menetapkan Rush 5.182.1, PNPM 10.27.0, dua project (`apps/api`, `packages/database`). API adalah NestJS; database package memakai Prisma 7/PostgreSQL. Ini membuktikan konfigurasi yang tercatat, bukan kesiapan mesin developer, koneksi database lokal, secret, atau keberhasilan command. Tidak ada command install/test/build/CI yang dijalankan untuk assessment ini.

## 4. Readiness assessment per area A–I

Status memakai definisi READY, READY WITH CONDITIONS, PARTIALLY READY, NOT READY, NOT VERIFIED, NOT APPLICABLE. Status menilai prasyarat implementasi berdasarkan source/dokumen, bukan peringkat kualitas.

### A. Repository dan development foundation — **PARTIALLY READY**

- Repository memiliki monorepo Rush dengan package API dan database yang terdefinisi, Node/PNPM/Rush versions, script, NestJS, dan Prisma. Batas aplikasi modular monolith serta ownership antar modul ditetapkan pada [Backend Architecture](../architecture/backend-system-architecture.md) dan [Integration Contracts](./backend-module-integration-contracts.md).
- Package boundaries saat ini hanya dua package; kontrak application ports/transaction context adalah arahan arsitektur, bukan bukti seluruh interface sudah tersedia. Backend tidak boleh menulis tabel domain modul lain secara langsung.
- Logging, validation, request ID, error handling, dan audit memiliki baseline pada API/Identity, tetapi observability lengkap, konfigurasi deployment, local developer onboarding yang terbukti, dan konektivitas lokal belum diverifikasi.
- `.env.example` pada PR #137 bukan bukti bahwa secret nyata atau local environment sudah dikonfigurasi. Secret produksi harus diprovision per instalasi melalui secret store.
- **Syarat mulai:** tetapkan/rekam local development prerequisites dan cara aman memperoleh PostgreSQL non-production; pastikan perubahan dokumentasi lokal yang sudah ada tetap terjaga. Tidak perlu menambah package atau service untuk memenuhi assessment ini.

### B. Database dan schema — **READY WITH CONDITIONS**

- Readiness Matrix mencatat 114 Prisma models/tables dan 28 migration directories pada `origin/main`; migration M1A–M1D, M2A/B/D/E/G, M3A/B/B2/C/E/F tersedia sesuai scope. Schema Prisma dan migration source menunjukkan baseline yang luas, termasuk exact DP 50%, participant allocation, PaymentException, RefundPayoutException, typed reconciliation, dan CrewProfile/Departure roster.
- Source migration tidak membuktikan migration telah diterapkan pada database staging/production, kompatibilitas dengan data berisi, atau populated-database preflight telah dijalankan. Tidak ada migration yang dijalankan pada planning ini.
- Kunci transaksi, ownership, idempotency, concurrency, dan rollback harus mengikuti [Transaction Specifications](../domain/transaction-specifications.md) serta Integration Contracts. Untuk perubahan schema berikutnya, pertahankan expand/contract, migration identity terpisah, catalog assertions, preflight fail-closed, dan bukti upgrade pada database target.
- `created_by_workload_id` sudah didokumentasikan SQL/Prisma 180, validasi aplikasi 160. M1A KTP cleanup berada di main tetapi penerapan per environment/historical storage belum dibuktikan.
- **Syarat mulai:** pemilik Database menyetujui migration scope per modul; sebelum deployment, jalankan review populated-target dan backup/recovery gate yang disetujui. Jangan membuka kembali persistence yang sudah ada sebagai gap.

### C. Identity dan Owner Bootstrap — **PARTIALLY READY**

- Main memiliki session authentication, MFA/TOTP dan recovery baseline, permission guard, step-up, audit, durable rate limiting, Origin policy, serta sebagian synchronizer CSRF. Main juga memiliki M2B invitation/password-reset menurut readiness docs.
- PR #137 membawa First Owner bootstrap command dan IAM-014 role delegation; itu bukan main. Menyiapkan mekanisme tidak sama dengan membuat akun Owner production. Akun production memerlukan deployment one-time procedure, approval, credential handoff aman, MFA, audit, dan verifikasi akses; tidak ada akun yang dibuat.
- Gap yang menjadi gerbang untuk route terkait: CSRF synchronizer belum terpasang atau belum dibuktikan pada beberapa mutasi Crew, Expense Void, FinanceAdjustment, dan PaymentException. Beberapa route yang memasang guard belum memiliki test HTTP/controller valid-token/invalid-token. CSRF gap bukan bukti exploit, tetapi harus ditutup sebelum membuka route browser terkait.
- Password change, session revoke-all/staff lifecycle penuh, break-glass recovery, trusted proxy hardening, key recovery/rotation drills, deployment email configuration, negative permission/leak tests, serta browser E2E belum terbukti penuh.
- **Syarat sebelum Admin production:** keputusan integrasi PR #137 atau mekanisme Owner alternatif yang sudah disetujui; route authorization/CSRF coverage dan negative tests; secret/key custody; operator recovery runbook. Owner bootstrap production tetap langkah operasi eksplisit, bukan tugas implementasi otomatis.

### D. CMS dan Media — **PARTIALLY READY**

- `origin/main` memiliki schema/purpose/association baseline namun belum memiliki CMS/Media runtime menurut readiness docs.
- PR #137 menambahkan CMS Page `TEAM_DIRECTORY`, TeamMemberProfile Admin/Public, CMS/Catalog media API, local filesystem storage, ClamAV scanning, image variants, public/private delivery, cleanup worker, dan media-specific retention. PR juga mencakup test source dan perubahan CI, tetapi belum main dan belum ada bukti staging/provider/E2E terverifikasi pada assessment ini.
- Storage adapter V1 dokumentasi mengarah filesystem lokal; provider/CDN eksternal bukan prasyarat NUN V1. Tetap diperlukan persistent volume, scanner, reverse proxy/no-store, permissions, private evidence delivery, cleanup/retention safety, backup, dan bukti upload → scan → variant → association → publish → read.
- Generic Booking/Participant retention dan Finance archive bukan bagian yang disediakan Media PR. Jangan mengaktifkan retention tanpa policy/legal basis yang disetujui; jangan menghapus Finance evidence atau objek yang masih direferensikan/Legal Hold.
- **Syarat mulai implementasi konsumsi CMS:** keputusan PR #137 dan review kode/CI; pemilik frontend tersedia; staging dengan adapter filesystem lokal, role mapping, E2E smoke, dan backup/restore media direncanakan. CMS UI/website tetap workstream terpisah.

### E. Core Travel Business — **NOT READY**

- Destination/TravelProduct/package/Pricing/Meeting Point/itinerary/Departure/capacity memiliki schema dan kontrak target. Keberadaan model tidak berarti API, workflow, locking, quote, atau capacity allocation runtime tersedia.
- Readiness Matrix menyatakan Catalog, Pricing, Scheduling/Capacity dan Core Booking/Private Trip runtime belum tersedia lengkap di main. Crew roster sederhana adalah pengecualian: M2E CrewProfile, private contact, roster dan history snapshot tersedia pada main; UI terpisah. `CrewAssignment` tidak digunakan pada V1.
- Booking perlu authoritative quote/snapshot, capacity allocation atomik, peserta dalam context Booking/manifest, PII NIK teks terenkripsi, Booker access grant, idempotency, rollback, dan no participant account/OTP/attendance. Private Trip perlu request/offer, grant, conversion dan close atomik sesuai kontrak.
- **Syarat mulai alur transaksi:** Catalog/Pricing eligibility/quote dan Scheduling capacity ports memiliki owner/API/test contracts; transaction specification disepakati sebagai implementer contract; security design untuk NIK, cookie grants, CSRF dan abuse limits ditutup.

### F. Payment dan Finance — **PARTIALLY READY**

- Main menyediakan persistence untuk PaymentObligation, payment allocation (M3A), PaymentException (M3B), RefundPayoutException (M3B2), typed reconciliation (M3C), Finance Adjustment (M3F), Expense Void (M3E), serta Crew/Identity baseline. M3C reconciliation backend dan Expense/Adjustment subset dinyatakan tersedia pada readiness docs.
- Payment orchestration, Midtrans adapter/webhook, checkout correlation, calculation/verification, full refund policy orchestration, payout execution integration, idempotency across provider callbacks, Finance UI dan M3D archive/export belum membentuk alur V1 yang lengkap pada main.
- Midtrans automatic adalah target. DP/FULL, stable largest-remainder allocation, append-only adjustments, H-3 forfeiture, refund snapshot, admin approve/reject, one successful payout dan accepted exception cash-out harus dipatuhi. Customer payment proof/manual verification bukan jalur NUN V1.
- Payment exception proof/media bergantung pada shared Media Runtime yang PR-only; persistence exception tetap main. Source test bukan execution evidence.
- **Syarat mulai checkout berbayar:** provider adapter contract, webhook authentication/replay/idempotency, expiry dan late-payment behavior, aggregate obligation/participant ledger reconciliation, refund/payout transaction boundaries, sandbox credentials/owner dan test strategy terdokumentasi. Jangan mengonfigurasi production Midtrans pada tahap ini.

### G. Frontend integration — **NOT VERIFIED**

- Dokumen menetapkan perilaku public website, Admin, API, CMS, Team Directory, Booking, payment, session/CSRF, error/loading/empty states. Repository main dan PR #137 tidak memuat aplikasi frontend menurut spesifikasi yang diperiksa; frontend repo terpisah dan integrasi URL/environment belum terverifikasi.
- UI Admin/website, public checkout, Payment/Midtrans UX, CMS preview/publish, Team Directory, role-aware navigation, CSRF token lifecycle, retry/error states, dan media upload flow tidak boleh dianggap tersedia.
- **Syarat mulai:** identifikasi repository dan owner frontend; verifikasi baseline dan dependency; sepakat versioned API/OpenAPI contract, base URL, CORS/cookie domain, CSRF, error envelope, test environments, dan ownership E2E. Tidak ada perubahan frontend pada planning ini.

### H. Security, Testing, dan Observability — **PARTIALLY READY**

- Ada spesifikasi security/test, sebagian unit dan PostgreSQL integration test source pada main, CI workflow source, audit logging dan kontrol Identity. Traceability matriks membedakan acceptance scenario, test file, dan execution evidence.
- Tidak ada test/build/CI yang dijalankan atau diklaim lulus di assessment ini. Catatan CI historis tidak menggantikan bukti run terikat pada SHA yang direncanakan untuk release.
- Gap utama: route-level CSRF/negative auth test coverage; checkout/Midtrans/refund runtime/E2E; CMS/Media tests pada PR bukan main; browser E2E frontend belum diverifikasi; threat model, incident response dan retention/privacy standalone belum ada; monitoring/alerting dan incident drills belum dibuktikan.
- **Syarat sebelum merge modul:** test sesuai invariant (unit + PostgreSQL integration/concurrency saat relevan), security negative tests, traceability ke test source dan run SHA, log redaction, alert/operational behavior untuk worker/provider. Sebelum go-live, security owner menerima residual risks dan drill evidence.

### I. Deployment dan Production — **NOT READY**

- Kontrak deployment menjelaskan per-client database/secrets, environments, migrations, worker, TLS, proxy, monitoring, backup, quarantine dan restore. Tidak ada bukti environment production, provider provisioning, database target migration, monitoring/alerting, backup off-site, restore/PITR, key recovery, incident ownership/drill, atau production bootstrap.
- Backup command yang ada pada PR #137 hanya kemampuan manual lokal dan tidak membuktikan snapshot atomik DB/media, off-site backup atau restore drill. Media filesystem harus persisten dan masuk rencana backup.
- Midtrans merchant onboarding dan sandbox/production credentials belum menjadi bukti teknis integrasi. Tidak ada external account/configuration dilakukan.
- **Production gate:** environment isolation dan provisioning; release SHA/artifact; database migration/preflight; provider/storage; secrets/key recovery; security review; monitoring/alerting; backup/restore/PITR dan RPO/RTO; incident owner/runbook; staging end-to-end; Owner bootstrap satu kali dengan bukti audit.

## 5. Status readiness per workstream

| # | Workstream | Status | Masuk (entry) | Keluar (exit/acceptance) | Dependency |
|---:|---|---|---|---|---|
| 1 | Repository & Development Foundation | PARTIALLY READY | Baseline repo/Node/Rush/package dibekukan; owner dan workflow development diketahui | Setup lokal terdokumentasi dan diverifikasi tanpa production secret; package boundary, lint/error/log conventions jelas; baseline CI SHA tercatat | Tidak ada dependency bisnis; prasyarat semua workstream |
| 2 | Database & Migration Foundation | READY WITH CONDITIONS | Schema/migration baseline main, ownership dan transaction spec dirujuk | Perubahan additive/compatible; migration/preflight/catalog tests ditautkan; populated target dan recovery review sebelum deployment | #1; untuk tiap domain sesuai schema yang sudah tersedia |
| 3 | Identity, Security & Owner Bootstrap | PARTIALLY READY | Rute dan scope admin dipetakan; keputusan integrasi PR #137 dibuat sebelum mengandalkan Owner/IAM-014 | Auth/RBAC/MFA/CSRF/negative route tests; audit, recovery, key/proxy config; bootstrap dry-run/procedure disetujui. Production account creation terpisah | #1, #2; blocking Admin production dan Admin UI |
| 4 | CMS & Media Runtime | PARTIALLY READY | PR #137 direview/disetujui atau implementasi alternatif discope; storage/scanner dan owner frontend diketahui | publish lifecycle; private/public delivery; scan/variant/cleanup; permission/CSRF; media backup/recovery dan E2E bukti pada staging | #1–3; katalog/content frontend dapat paralel pada mock contract |
| 5 | Catalog & Pricing | NOT READY | API/schema owners, product snapshot/version contract dan acceptance ditetapkan | Product publish/read; quote authoritative, package/add-on/Meeting Point rules, immutable price snapshot dan negative/tamper tests | #1–3; CMS/Media untuk publikasi media; prerequisite #6, #7, #9 |
| 6 | Meeting Point & Itinerary | NOT READY | Kontrak compatibility dan source of truth product/package disepakati sesuai dokumen | Admin manage/read, validity/compatibility, quote snapshot dan tamper tests | #5; paralel dengan #4 setelah contract stabil |
| 7 | Departure & Capacity | NOT READY | Pricing/product eligibility contract dan capacity ownership ditetapkan | Atomic allocate/release, capacity race/rollback/idempotency tests; availability bukan reservasi | #5–6; prerequisite #9, #12 |
| 8 | Crew Operations | READY WITH CONDITIONS | M2E main runtime/source diverifikasi terhadap route/security contracts | Existing backend dipakai tanpa duplicate persistence; tutup CSRF/route tests jika relevan; UI/operations owner dan acceptance terpisah | #1–3; manifest integration bergantung #9; Team Directory bukan dependency |
| 9 | Participant & Booking | NOT READY | Catalog/Pricing/Departure contracts (#5–7); security and identity/encryption; existing persistence verified | Checkout atomic; PII secure; access grant/cookie; idempotency; full invariant/rollback/concurrency tests; no participant accounts/attendance | #1–3, #5–7; prerequisite #10, #12, #13 |
| 10 | Payment & Midtrans | NOT READY | Booking contract; finance source ownership; provider sandbox/merchant onboarding plan | exact DP/FULL; payment aggregate, callback signature/replay/idempotency, late payment, ledger; reconciliation and provider sandbox evidence | #2, #9; Media #4 for private proof flows that use it |
| 11 | Refund & Finance | PARTIALLY READY | Main Finance reconciliation/adjustment/exception scopes reviewed; Booking paid-share and policy contracts set | immutable refund snapshot/calculation, approval/reject, payout boundary, exception reconciliation, no duplicate cash recognition; tests + payout sandbox/evidence | #2, #9–10; #4 for evidence media; Finance UI owner |
| 12 | Private Trip | NOT READY | Request/Offer contracts and grants reviewed; Scheduling/Pricing/Booking port owners present | request/offer/accept/close atomicity; grant revoke and DRAFT/SENT withdrawal; capacity/price snapshot and race/security tests | #5–7, #9; Identity/cookie security #3; may implement request capture in parallel to Open Trip only with shared port contracts |
| 13 | Frontend Public Website Integration | NOT VERIFIED | Frontend repo/owner confirmed; public CMS/catalog/API/env/CSRF contracts stable | public content/catalog/team, checkout, payment, error/empty/loading/accessibility/security and browser E2E acceptance | #4–7, #9–10; repo location unknown |
| 14 | Frontend Admin Integration | NOT VERIFIED | Frontend repo/owner and Identity/API contracts stable | login/MFA/session/CSRF; CMS/catalog/operations/finance UI scopes; permission denial and E2E coverage | #3–8, #11; repo location unknown |
| 15 | Integration, Security & E2E Verification | NOT READY | API/ports stabilized; owner cross-domain scenarios assigned | requirement-to-test trace complete; integration/concurrency/security/browser/provider tests run on candidate SHA; evidence attached and failures resolved | #3–14, incrementally per slice |
| 16 | Deployment & Production Readiness | NOT READY | Release candidate, environment/provider owners, operational policy decisions | isolated staging/production; migration, secrets, provider, alerts, backup/restore drill, recovery, incident and Owner bootstrap evidence accepted | #1–15; separate release gate |

Status READY: tidak ada workstream yang READY tanpa syarat. PARTIALLY READY: #1, #3, #4, #11. READY WITH CONDITIONS: #2, #8. NOT READY: #5–7, #9–12, #15–16. NOT VERIFIED: #13–14. Status bukan persentase, dan “kesiapan schema” tidak mengubah status runtime.

## 6. Dependency map, paralelisme, dan critical path

```mermaid
flowchart TD
  F[1 Foundation] --> D[2 Database & migration gates]
  F --> I[3 Identity & security]
  D --> C[5 Catalog & Pricing]
  I --> C
  C --> M[6 Meeting Point & Itinerary]
  M --> S[7 Departure & Capacity]
  S --> B[9 Participant & Booking]
  C --> B
  I --> B
  B --> P[10 Payment & Midtrans]
  P --> R[11 Refund & Finance]
  B --> T[12 Private Trip]
  S --> T
  I --> T
  I --> CMS[4 CMS & Media]
  CMS --> C
  CMS --> FP[13 Public frontend]
  C --> FP
  B --> FP
  P --> FP
  I --> FA[14 Admin frontend]
  CMS --> FA
  S --> FA
  R --> FA
  B --> Q[15 Integration, security & E2E]
  P --> Q
  T --> Q
  CMS --> Q
  FP --> Q
  FA --> Q
  Q --> PROD[16 Deployment & production]
```

**Critical path untuk booking berbayar:** #1/#2 → #3 security gates → #5/#6 → #7 → #9 → #10 → #13 → #15. Untuk peluncuran katalog publik, #4 CMS/Media dan #13 juga critical. Refund penuh menambah #11 sebelum fitur refund dapat ditawarkan. Private Trip punya jalur #5–7, #3, #9, #12 dan dapat berjalan paralel dengan sebagian Open Trip setelah interface/transaction ownership disepakati.

**Paralelisme aman:** (a) review PR #137 dan verifikasi local/frontend repository sambil menyiapkan contracts; (b) Catalog/Pricing dan CMS/Media dapat dikembangkan paralel setelah publication/read ports dan versioned snapshot contract ditetapkan; (c) dokumentasi/test scenario dan frontend scaffolding dapat berjalan terhadap mock/versioned API, tanpa mengklaim integrasi; (d) Crew UI dapat berjalan dari M2E API setelah CSRF/authorization gate. Database schema work lintas modul tidak boleh paralel tanpa review dependency/locking dan migration order.

**Risiko paralel:** duplikasi schema/route dari PR #137; UI mengunci DTO sebelum API stabil; Catalog dan Booking memakai formula/snapshot berbeda; Scheduling capacity dibypass; frontend mengandalkan cookie/CSRF behavior berbeda; Media cleanup menghapus referensi Finance/Legal Hold; shared database changes yang menyebabkan merge conflict atau migration ordering ambigu.

## 7. Rekomendasi urutan kerja

1. **Kunci baseline dan bukti**: dokumentasikan SHA, keputusan atas PR #137, pemilik backend/frontend/operations, dan bukti CI yang diperlukan untuk candidate. Jangan menyentuh perubahan lokal tak terkait.
2. **Foundation slice**: verifikasi setup dan package workflow dalam workstream berizin; review connection/config/error/logging boundaries. Ini belum dilakukan lewat command dalam assessment.
3. **Tutup security gates awal**: putuskan integrasi Owner bootstrap/IAM-014 dari PR #137; buat daftar route yang perlu synchronizer CSRF dan negative tests; sepakat trusted proxy, key custody, audit redaction dan recovery ownership sebelum browser Admin dibuka.
4. **Review/terima atau tolak integrasi PR #137 secara eksplisit**: review source/migration/CI, permission/role mapping, lifecycle/cleanup, filesystem persistence, ClamAV, variants, delivery/cache, backup command dan evidence. Tidak perlu menunggu merge untuk pekerjaan independen; jangan mem-port/duplikasi modul sebelum keputusan PR.
5. **Content/catalog and commercial primitives**: CMS/Media (jika PR diterima), Catalog publication/read, Pricing/quote/snapshot, Meeting Point/itinerary. Jaga Page/Catalog/Team profile ownership terpisah.
6. **Scheduling then booking**: atomic capacity, then Booking/participants/checkout/access grants dan Private Trip contracts. Pertahankan satu transaksi/unit-of-work serta owning ports.
7. **Payment and Finance**: core Payment/Midtrans setelah Booking contract; refund calculation dan payouts setelah participant allocations dan provider facts. Finance reconciliation main yang ada digunakan, tidak dibangun ulang.
8. **Frontend slices**: public dan Admin mengikuti API version/CSRF/session; frontend repo harus diidentifikasi terlebih dahulu. Team Directory CMS profile bukan CrewProfile operations.
9. **Incremental integration/security/E2E**: jalankan bukti sesuai SHA untuk setiap slice, baru kemudian staging/release readiness.
10. **Deployment gate**: per-client infra, secrets/providers, migrations/preflight, monitoring, backup/restore, incident ownership, Owner bootstrap. Ini tidak termasuk persetujuan production.

Urutan ini mengembangkan kandidat pada [V1 Implementation Workplan](./v1-implementation-workplan.md) dengan status aktual dari [Readiness Matrix](./implementation-readiness-matrix.md). Tidak ada instruksi untuk memulai langkah-langkah tersebut; masing-masing memerlukan persetujuan tahap implementasi.

## 8. Gap dan risk register

| ID | Area | Temuan | Status Bukti | Dampak | Prioritas | Dependensi | Pemilik | Tindakan yang Dibutuhkan |
|---|---|---|---|---|---|---|---|---|
| IRP-01 | Baseline/integrasi | PR #137 memuat schema/runtime CMS/Media, Owner bootstrap, IAM-014 dan backup command; belum main | Source/ref PR terverifikasi; merge/CI/staging belum diverifikasi | Porting sekarang berisiko duplikasi atau konflik kontrak/migration | P1 | Keputusan PR; #3–4 | Maintainer/Backend/Security | Review PR, status CI/SHA, schema/migration dan acceptance evidence; putuskan merge/hold sebelum dependent implementation |
| IRP-02 | Frontend | Web/Admin app tidak ditemukan pada repo main atau PR; repo terpisah belum diverifikasi | Docs menyatakan gap; tidak ada repo frontend dalam tree yang diperiksa | UI dan E2E tidak dapat dijadwalkan/diintegrasikan dengan kontrak yang dapat diverifikasi | P1 | #13–14 | Product/Frontend lead | Identifikasi repo, owner, branch/baseline, API environment dan release dependency |
| IRP-03 | Booking/Payment | Checkout, Booking orchestration dan Midtrans adapter belum ada di main | Readiness docs/source baseline; belum ada end-to-end execution evidence | Fitur jual/bayar tidak bisa diluncurkan | P1 | #5–10 | Backend Booking/Payment | Breakdown use case, ports, transaction rules, provider callback contract, sandbox and tests |
| IRP-04 | Security | CSRF synchronizer dan route-level negative coverage tidak menyeluruh pada mutasi main | Route matrix dalam Authentication/Authorization; test execution belum dinilai ulang | Admin browser mutasi tidak memenuhi kontrak kontrol/coverage sepenuhnya | P0 untuk route terdampak sebelum dibuka | #3, #8, #11, #14 | Security/Backend | Tutup guard/test gaps per route sebelum exposure; verifikasi invalid/missing token dan Origin behavior |
| IRP-05 | Identity bootstrap | First Owner bootstrap/IAM-014 berada di PR #137; production account belum dibuat | Source PR-only; production procedure belum dibuktikan | Admin pertama dan role management readiness bergantung keputusan integrasi dan operasi | P1 untuk Admin launch | #3, #16 | Identity/Operations/NUN Owner | Review mechanism; setujui one-time production procedure, approver, delivery, audit dan MFA. Jangan buat akun di planning |
| IRP-06 | Schema/data | Migration main ada, tetapi populated target preflight dan upgrade per environment belum dibuktikan | Source migration/main; tidak ada target DB evidence | Migration dapat gagal atau data historis memerlukan karantina/resolution | P0 sebelum migration target berisiko | #2, #16 | Database/Operations | Inventaris target, preflight fail-closed, backup/recovery, migration evidence per environment |
| IRP-07 | Security/privacy | Standalone threat model, incident response, privacy/retention belum tersedia; legal basis/duration final belum ada | Accepted docs gaps sign-off; owner/evidence belum ditetapkan | Security coverage dan destructive retention tidak boleh diasumsikan lengkap | P1 untuk risk acceptance; P0 sebelum retention destruktif | #3, #4, #16 | Security/Privacy-Legal/Operations | Tetapkan threat/incident owners dan coverage plan; jangan aktifkan generic retention tanpa legal basis/duration approval |
| IRP-08 | Media | PR runtime tidak membuktikan persistent staging, scanner, reverse proxy, cleanup, backup, public delivery | PR source; staging/provider/E2E belum terbukti | CMS publication/private evidence dapat tidak aman/available | P1 sebelum media-backed publish/Finance proof | #4, #13, #16 | Media/Operations/Security | Stage upload-to-read E2E, no-store/private authorization, cleanup/hold, backup restore evidence |
| IRP-09 | Payment/Finance | Core Midtrans, refund policy orchestration dan payout provider belum lengkap; proof runtime bergantung Media PR | Main baseline/readiness docs; no sandbox execution evidence | Risiko uang, duplicate callbacks, reconciliation mismatch dan refund salah | P0 sebelum menerima pembayaran/refund | #9–11 | Payment/Finance | Implementasi terisolasi, provider sandbox, idempotency/concurrency tests, immutable calculation/payout evidence |
| IRP-10 | Test/CI evidence | Test files/scenarios tercatat namun tidak ada run evidence untuk candidate SHA pada planning ini | Traceability docs; tidak menjalankan CI/test | Tidak dapat menyatakan acceptance atau release gate lulus | P1 sebelum merge/release per workstream | #15 | CI/Testing/Feature owners | Jalankan CI/test sesuai kebijakan pada tahap yang disetujui dan simpan SHA/run/artifact evidence |
| IRP-11 | Observability/operations | Monitoring, alerting, incident drill, RPO/RTO, backup off-site dan restore/PITR belum terbukti | Operational docs menyebut target/gap; environment evidence tidak ada | Operasi gagal/restore tidak dapat dijamin | P1 sebelum production | #16 | Operations/SRE/Security | Tentukan owner, threshold, runbook, backup/key recovery, restore drill dan evidence |
| IRP-12 | Retention/evidence | Generic Booking/Participant retention dan Finance archive belum tersedia; Media cleanup PR khusus media | Main/PR docs membedakan scope; legal durations belum final | Penghapusan/arsip data sensitif berisiko salah scope atau melanggar hold | P0 sebelum destructive retention; P2 untuk fitur belum diaktifkan | #4, #7, #11 | Privacy/Finance/Database | Tetap nonaktif; keputusan policy/legal owner, typed scope, preflight dan independent acceptance sebelum desain/implementasi nanti |
| IRP-13 | Contract alignment | API OpenAPI/DTO/error completeness serta owner port contracts masih parsial di beberapa area | Register PARTIAL status; doc cross-reference | Frontend/module parallel work dapat menebak detail wire behavior | P1 sebelum consumer integration | #5–14 | API/Domain owners | Lengkapi crosswalk OpenAPI/schema/error/permission dan review contract version sebelum consumer binding |
| IRP-14 | Privacy/checkout | NIK encryption, age validation dan public checkout abuse controls harus diwujudkan runtime | Dokumen target; runtime checkout tidak ada di main | PII exposure, invalid eligibility atau automated abuse | P0 sebelum checkout publik | #3, #9, #13 | Booking/Security | Encryption/key design, server validation, rate limits, log redaction, abuse tests dan checkout E2E |

Prioritas P0 di atas bersifat gate untuk area berisiko terkait, bukan pernyataan bahwa implementasi seluruh sistem harus menunggu semua item sekaligus. P1 memblokir critical path/workstream atau release sesuai dependency; P2 penting tetapi tidak menghalangi foundation awal. Tidak ada P3 yang memerlukan pencatatan pada baseline ini.

## 9. Prasyarat sebelum implementasi dan yang dapat ditutup selama implementasi

### 9.1 Harus diselesaikan sebelum pekerjaan terkait dimulai

- Klasifikasikan dan pertahankan perubahan working tree sedia ada; tentukan mekanisme kerja agar file lokal tidak tertimpa. Tidak perlu membersihkan atau meng-commit perubahan tersebut untuk assessment.
- Sebelum bergantung pada PR #137: keputusan eksplisit review/integrasi; pastikan migration additive/order, module ownership, CI run, acceptance, security gates dan storage/worker scope dipahami. Tidak semua workstream perlu menunggu PR.
- Sebelum frontend implementation: identifikasi frontend repository dan owner, API contract version, environment/base URL, cookie/CORS/CSRF boundaries.
- Sebelum Admin route production: tutup security/CSRF/authorization gates route terkait; persiapkan key/secret/proxy/recovery ownership.
- Sebelum public checkout: Catalog/Pricing/Capacity and Booking contracts; PII encryption, age/eligibility rules, anti-abuse, idempotency, grant lifecycle dan transaction acceptance.
- Sebelum menerima pembayaran/refund: Midtrans sandbox integration/owner, callback authentication/idempotency, transaction ledger/refund payout contract, reconciliation dan evidence tests.
- Sebelum migration deployment: target inventory, populated-data preflight, compatible rollout, backup/recovery approach dan operator evidence.
- Sebelum retention/destructive action: approved legal basis/duration per category, typed subject scope, Legal Hold race handling, preflight serta recovery evidence. Jangan mengarang policy.

### 9.2 Dapat ditutup selama implementasi, sebelum consumer/release yang memerlukannya

- Penyempurnaan OpenAPI/DTO/error schemas dan data traceability dapat diselesaikan per module sebelum frontend/integration consumers mengikat kontrak.
- Test source dan acceptance crosswalk dapat ditambah bersama feature; eksekusi harus terikat pada candidate SHA sebelum merge/release gates.
- CMS/catalog/public site dapat dikembangkan paralel dengan mocks/versioned interfaces setelah ownership/read projection stabil.
- Observability thresholds, provider credentials dan operational runbook dapat dikonfigurasi saat environment target diketahui, tetapi harus selesai sebelum staging/production activation.
- Owner production account hanya dibuat melalui prosedur deployment satu kali yang disetujui setelah identity, delivery, MFA, recovery dan audit gate lulus.

## 10. Acceptance criteria lintas workstream

Setiap slice implementasi berikutnya, jika disetujui, sebaiknya memenuhi acceptance berikut tanpa menganggap semua perlu satu PR:

1. Setiap perubahan menunjuk Use Case ID, business rule, API/schema invariant, test case, test file, serta execution evidence sesuai [Traceability](backend-testing-specification.md).
2. Modul memiliki owning ports untuk state; tidak ada controller internal atau cross-module table writes. Transaksi atomik lintas module memakai satu transaction context sesuai [Integration Contracts](./backend-module-integration-contracts.md).
3. Perubahan API memperbarui endpoint/DTO/auth/permission/error/OpenAPI dan acceptance; frontend dapat mengimplementasikan perilaku tanpa membuat keputusan bisnis.
4. Perubahan schema memiliki migration kompatibel, preflight/catalog/integrity checks, upgrade-path evidence dan concurrency/rollback coverage yang relevan.
5. Permission diuji positif dan negatif pada route/resource scope; browser cookie mutation mengikuti CSRF synchronizer contract dan Origin policy.
6. PII/financial facts tidak bocor ke response/log/audit; NIK/alamat memakai enkripsi application-level dan secrets tidak berada di repo.
7. Payment invariants: satu obligation per Booking; client hanya memilih plan; exact 50%/100%; stable largest-remainder participant allocation; append-only adjustments; webhook/idempotency; refund snapshot immutable; Admin tak mengubah amount; maksimal satu successful payout.
8. Public media hanya dapat dibaca jika clean/published/associated/delivery-enabled; private finance evidence memerlukan domain permission/resource scope; cleanup menghormati references, Legal Hold, Finance evidence dan retention provenance.
9. External I/O setelah commit melalui adapter/outbox/idempotent consumer; retry/unknown states tidak menggandakan cash/provider side effects.
10. Tiap acceptance menyebut evidence SHA/run dan environment. Test source, migration source, model atau PR branch tidak dianggap bukti deployment/production.

## 11. Hal di luar scope rencana

Tidak termasuk: implementasi runtime, perubahan schema/migration, perubahan API/frontend/configuration, pembuatan Owner, konfigurasi Midtrans production, aktivasi retention, deployment, merge PR #137, test/build/CI, commitment tanggal/biaya, multi-tenant/control plane, microservices, participant portal/account/attendance, customer proof upload, generic retention tanpa keputusan/legal basis, Finance archive, serta perubahan business/architecture decision. Tidak ada worker/service/role/cache baru yang direkomendasikan tanpa kebutuhan dan review privilege yang konkret.

## 12. Rekomendasi tahap berikutnya

Urutan Docs-First yang disepakati untuk melanjutkan dari readiness planning adalah sebagai berikut. Tahap setelah tahap pertama tidak dimulai otomatis; setiap hasil harus ditinjau dan mendapat persetujuan yang diperlukan sebelum pekerjaan berikutnya.

### Tahap 1 — Implementation Readiness Planning

Dokumen ini menetapkan kondisi repository dan kesiapan setiap workstream, dependency, critical path, gap, risiko, serta acceptance criteria sebagai dasar tahap selanjutnya.

**Status:** assessment selesai setelah dokumen ini disetujui user.

### Tahap 2 — Documentation Consolidation Assessment

Audit dokumentasi yang ada untuk menemukan duplikasi, tumpang tindih, informasi tersebar/usang, atau fungsi yang tidak jelas. Identifikasi dokumen yang dipertahankan, digabung, dipecah, dipindahkan, atau diarsipkan. Assessment wajib menjaga agar keputusan bisnis, kontrak API/schema, security requirements, dan acceptance criteria tidak hilang. Tahap ini hanya menghasilkan assessment; dokumen tidak langsung digabung atau dihapus.

### Tahap 3 — Target Documentation Architecture

Tetapkan struktur dokumentasi final yang sederhana, canonical document per domain/topik, hubungan dan aturan cross-reference, serta pemisahan sumber keputusan, kontrak implementasi, checklist, dan referensi operasional. Pertahankan dokumen relevan dan hindari struktur yang berlebihan.

### Tahap 4 — Documentation Consolidation Execution

Laksanakan konsolidasi hanya berdasarkan assessment dan target architecture yang disetujui. Pindahkan informasi ke canonical document yang tepat, perbaiki cross-reference, dan hapus duplikasi hanya setelah informasi penting dipindahkan serta diverifikasi. Dokumen lama tidak dihapus semata-mata karena usianya.

### Tahap 5 — Documentation Integrity Audit

Audit seluruh dokumentasi pascakonsolidasi: pastikan keputusan/kontrak utuh, link dan cross-reference valid, tidak ada konflik Business, Domain, API, Schema, Architecture, Backend, Frontend, Security, Testing, atau Operations, serta canonical documents jelas. Hasilnya mencakup temuan dan daftar koreksi jika masih ada masalah.

### Tahap 6 — Implementation Module Breakdown / Implementation Module Checklist

Tahap ini hanya dilakukan setelah konsolidasi dokumentasi selesai dan disetujui. Pecah workstream menjadi pekerjaan implementasi backend yang memiliki scope, dependency, entry/exit criteria, acceptance criteria, dan test evidence; tetapkan urutan modular monolith; bedakan pekerjaan yang tersedia pada `origin/main`, hanya pada PR, dan belum diimplementasikan. Hindari mengulang persistence/runtime yang sudah tersedia. Hasil tahap ini adalah checklist, bukan coding.

### Tahap 7 — Progress Migration & Documentation Cleanup

Rekonsiliasi catatan progres/riwayat pekerjaan tanpa menghilangkan bukti penting, lalu pusatkan status pada `docs/implementation/implementation-progress-checklist.md`. Checklist memuat modul/workstream, status, dependency, bukti PR/commit/test, dan pekerjaan tersisa. Dokumen desain/specification tetap stabil; ubah hanya bila ada perubahan keputusan, kontrak, desain, atau defect yang perlu dikoreksi.

### Tahap 8 — Final Documentation Integrity Check

Setelah konsolidasi dan migrasi progres, pastikan dokumen canonical lengkap/konsisten, checklist implementasi sesuai dokumentasi final, progress checklist sesuai bukti aktual, keputusan yang belum disetujui tidak ditulis sebagai final, serta status selesai memiliki bukti. Perbarui README/dashboard dokumentasi hanya setelah strukturnya matang.

### Tahap 9 — Explicit User Approval

Setelah seluruh tahap sebelumnya selesai, sajikan ringkasan hasil dan bukti, kondisi backend aktual, pemisahan pekerjaan `main`/PR/belum tersedia, dan urutan implementasi yang direkomendasikan. Tunggu persetujuan eksplisit user sebelum coding. Persetujuan atas readiness planning atau konsolidasi dokumentasi tidak otomatis mengizinkan implementasi.

#### Batas PR #137 dan frontend

PR #137 tetap keputusan integrasi yang terpisah. PR dapat dinilai melalui review terkontrol setelah scope itu disetujui; jangan menganggapnya merged, menyalin ulang fiturnya, merge/rebase/cherry-pick/porting dalam tahap planning ini, atau menjadikan keputusan integrasinya izin untuk seluruh implementasi. Workstream independen tidak perlu menunggu PR selama dependency-nya tidak memakai fitur PR.

Frontend tetap **NOT VERIFIED** sampai repository frontend yang sebenarnya dan ownership-nya diperiksa. Jangan mengarang lokasi repo, mengklaim API integration/UI tersedia, atau memulai frontend implementation berdasarkan spesifikasi saja. Verifikasi repo dan owner menjadi prasyarat tahap frontend integration.

Urutan ini bukan izin untuk memulai tahap berikutnya. Selesaikan tahap 1 melalui review dan persetujuan user, lalu tunggu instruksi sebelum melanjutkan.

## 13. Persetujuan yang diperlukan

Tidak ada keputusan bisnis/arsitektur baru yang diminta oleh readiness assessment ini. Keputusan proses berikutnya yang perlu pemilik proyek tentukan sebelum dependency-nya dimulai adalah: (1) apakah PR #137 akan direview untuk integrasi, ditahan, atau ditolak; (2) repository/owner frontend yang menjadi target; dan (3) owner Security/Privacy/Operations untuk gap yang menjadi gate. Tidak satu pun diputuskan sepihak di sini.

## 14. Referensi utama

- [Final Documentation Sign-off register](../documentation-audit-register.md)
- [Product Vision](../product/product-vision-and-requirements.md) dan [V1 Feature Scope](../product/product-vision-and-requirements.md)
- [Client Decisions](../business/client-decisions-and-open-items.md) dan [Business Workflows](../business/business-workflows.md)
- [Backend Architecture](../architecture/backend-system-architecture.md), [Deployment and Data Isolation](../architecture/deployment-and-data-isolation.md), [Prisma Implementation Status](../domain/schema-implementation-status-and-readiness.md)
- [Domain Ownership](../domain/domain-model-and-data-ownership.md), [Lifecycle Catalog](../domain/domain-model-and-data-ownership.md), [Transaction Boundaries](../domain/transaction-specifications.md), [Transaction Specifications](../domain/transaction-specifications.md)
- [API contracts index](../api/api-contracts-v1.md), [Booking/Payment contracts](../api/api-contracts-booking-payment-v1.md), [CMS/Catalog/Scheduling contracts](../api/api-contracts-cms-catalog-scheduling-v1.md), [Operations/Finance contracts](../api/api-contracts-operations-finance-outbox-v1.md), [Authentication/Authorization](../api/authentication-and-authorization.md)
- [Module Blueprint](./backend-module-implementation-blueprint.md), [Integration Contracts](./backend-module-integration-contracts.md), [Use Case Catalog](./backend-use-case-catalog.md), [Authorization Matrix](./backend-authorization-matrix.md), [Data Traceability](./backend-data-traceability.md), [Backend Testing](./backend-testing-specification.md), [Readiness Matrix](./implementation-readiness-matrix.md), [V1 Workplan](./v1-implementation-workplan.md)
- [Frontend Integration](./frontend-integration-specification.md), [Identity Security](./identity-security-implementation-specification.md), [Media Runtime](./media-runtime-implementation-specification.md), [Operational Readiness](./operational-readiness-specification.md), [Backup and Recovery](../operations/backup-and-recovery-v1.md), [Finance Importer](../operations/finance-reconciliation-importer.md)

## Current readiness matrix crosswalk

<!-- consolidated-sections: docs/implementation/implementation-readiness-matrix.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 1. Baseline repository

| Area | Kondisi pada `main` |
|---|---|
| Fondasi API NestJS | Tersedia |
| Health | Runtime tersedia |
| Identity & Access | Fondasi runtime tersedia sebagian, termasuk autentikasi sesi, MFA/TOTP, permission guard, step-up, audit, dan kontrol keamanan terkait; belum boleh dianggap seluruh alur identitas produksi selesai |
| Prisma/PostgreSQL | 114 Prisma models/tables dan 28 migration directories pada `main` setelah PR #138; angka constraint/index harus mengikuti hasil audit katalog terbaru |
| CMS runtime | Belum tersedia pada `main`; backend Page `TEAM_DIRECTORY`, TeamMemberProfile, CMS/Catalog media API, dan lifecycle Media tersedia pada PR #137 (belum merge) |
| Catalog/Product/Pricing runtime | Belum tersedia |
| Departure/Scheduling/Capacity runtime | Belum tersedia |
| Booking/Private Trip runtime | Belum tersedia |
| Payment/Refund runtime | Belum tersedia |
| Operations/Crew runtime | Backend M2E CrewProfile Admin, private-contact, Departure Crew Roster, dan Departure History roster snapshot 100% selesai dalam scope modul; Admin UI dan Operations runtime lain tetap terpisah |
| Finance runtime | Tersedia sebagian: Expense Void dan FinanceAdjustment create/reversal backend tersedia; Finance runtime keseluruhan belum tersedia |
| Outbox/Notification worker | Belum tersedia |
| Deployment production | Belum tersedia |

CI saat ini memeriksa instalasi dependency, validasi dan pembuatan Prisma Client, penerapan migration pada PostgreSQL 18.7, pemeriksaan katalog schema, lint, typecheck, test, dan build. CI hijau hanya membuktikan pemeriksaan tersebut pada lingkungan CI; bukan bukti kesiapan production, integrasi provider, object storage, pemulihan backup, atau perilaku runtime yang belum dibuat.

### 2. Matriks kondisi per modul

Status dokumentasi pada tabel ini membedakan kontrak yang telah direkonsiliasi dari kesiapan implementasi. Pemeriksaan identifier terdahulu (760 referensi test pada 88 baris Data Traceability dan 116 permission identifier pada tiga kontrak API detail) adalah validasi struktur, bukan bukti test atau runtime. Audit Register terkini mencatat 66 dokumen isi: 23 `FULL AUDIT COMPLETE` dan 43 `PARTIAL CROSS-AUDIT`; dokumen parsial masih memerlukan audit penuh atau penutupan gap yang didukung bukti. Populated production database, provider object versions, secrets/key recovery, deployment topology, dan restore evidence belum diverifikasi. Keberadaan spesifikasi, endpoint draft, schema, atau workflow CI tidak otomatis berarti modul siap diimplementasikan atau dirilis.

| Modul | Kondisi dokumentasi | Fondasi schema pada `main` | Runtime pada `main` | Status dan pekerjaan tersisa |
|---|---|---|---|---|
| API / Health | Kontrak dasar tersedia; perlu pemeriksaan konsistensi akhir | Tidak memerlukan schema domain khusus | Health runtime tersedia | Fondasi tersedia. Pemeriksaan production dan observability tetap diperlukan. |
| Identity / Access | Kontrak login/MFA, RBAC, staff lifecycle/session revoke, M2B invitation/reset, dan Owner bootstrap telah dicross-audit; M2B runtime contract kini terimplementasi | Model identitas, sesi, MFA, recovery, rate limit, invitation, dan password-reset token tersedia | Fondasi runtime + M2B invitation/reset, encrypted delivery worker, CSRF token issuance/guard tersedia | Identity/Access tetap belum production-ready: First Owner bootstrap command serta IAM-014 role catalog/assignment read dan grant/revoke role ADMIN tersedia pada PR #137, belum tersedia di `main` sebelum merge; bootstrap production masih menunggu deployment verification. Fondasi autentikasi/otorisasi yang sudah ada tetap berlaku. Password change, staff lifecycle/session revoke-all, delivery provider deployment config, CSRF coverage lintas modul, browser E2E, secret provisioning, dan key recovery/rotation masih menjadi gate. |
| CMS | Spesifikasi runtime CMS dan Team Directory tersedia; audit publication/media/Team Profile selesai pada sub-area, final cross-audit CMS/frontend telah dilakukan; backend Page `TEAM_DIRECTORY` dan TeamMemberProfile tersedia pada PR #137, UI masih belum tersedia | Page/revision/site config/media/navigation/FAQ/gallery tersedia pada `main`; TeamMemberProfile, revision, revision-media, dan runtime Page `TEAM_DIRECTORY` ditambahkan secara additive pada PR #137 | `main`: belum ada runtime CMS/Team Profile. PR #137: Page `TEAM_DIRECTORY`, TeamMemberProfile Admin/Public, CMS/Catalog media API, serta Media lifecycle/cleanup backend tersedia | UI Admin/website, verifikasi role mapping deployment, bukti provider/staging, dan E2E upload–scan–variant–association–publish–public delivery masih harus ditutup. Runtime Catalog dan template Page selain `TEAM_DIRECTORY` belum tersedia. Team Profile tetap memakai media `CMS_CONTENT` dan kontak WhatsApp resmi dari konfigurasi; tidak menggunakan CrewProfile operasional. |
| Catalog / Product | Blueprint dan kontrak API/domain telah dicross-check; runtime Catalog tetap belum tersedia | TravelProduct/revision/destination/category/relations serta relasi media tersedia | Tidak ada runtime Catalog | Kepemilikan Catalog dan tujuan CATALOG_CONTENT sudah ditetapkan pada desain/schema. Runtime list/upload/attach/publikasi belum tersedia. Registry field TravelProduct contentSnapshot harus terversi dan diuji kompatibilitasnya. |
| Pricing | Kontrak package, inclusions, Meeting Point, dan add-on telah dicross-check terhadap Catalog/Booking; runtime Pricing tetap belum tersedia | Model package, inclusion, MeetingPoint price, dan add-on tersedia | Tidak ada runtime Pricing | ZiroCraft menetapkan formula, validasi, dan snapshot. Default V1 adalah penyesuaian harga Meeting Point nol; konfigurasi non-nol hanya diaktifkan bila NUN kelak memasukkan nilai komersial melalui CMS/Admin. |
| Scheduling / Capacity | Cross-audit kapasitas, reschedule history, cancellation, TripExecution, dan module ownership telah dilakukan; runtime Scheduling tetap belum tersedia | Departure, capacity, itinerary, dan mapping tersedia | Tidak ada runtime Scheduling | Kontrak Scheduling/Capacity dapat diimplementasikan setelah dependency Pricing sesuai urutan pada workplan. Manifest adalah read model dari Booking terkonfirmasi dan CapacityAllocation eligible; tidak ada schema/workflow attendance. SG-003 tidak memiliki persistence PRE_TRIP. |
| Booking / Private Trip | Use case, transaksi, API, integrasi, dan pengujian memiliki dokumen rancangan; kesiapan runtime belum dinyatakan matang | Schema/migration `main` menyediakan field peserta, Booker attestation, checkout context/slot, M1A–M1D, lifecycle peserta M2D, dan access grants M2A. Artefak upload KTP tidak ada pada schema `main`; NUN V1 hanya menerima NIK teks. Generic identity-document policy lintas instalasi belum tersedia. | Core Booking/Private Trip runtime belum tersedia secara lengkap | DP agregat Booking tepat 50% atau FULL 100%; satu PaymentObligation per Booking dengan ledger alokasi nominal internal per peserta. Populated-database preflight tetap wajib sebelum deployment. Gerbang runtime meliputi checkout, validasi/enkripsi NIK, perhitungan usia, cookie dan route access grant Booker/Private Trip, transaction/concurrency, security, serta E2E. Checkout context COMPLETED tidak boleh digunakan sebagai credential. Tidak ada customer account, OTP, participant self-confirmation, intake link, guardian flow, atau attendance subsystem. |
| Payment / Refund | M3B PaymentException dan M3B2 RefundPayoutException telah tersedia pada schema/runtime `main`; core payment orchestration dan Midtrans provider adapter tetap paket terpisah | PaymentObligation/refund/payout persistence, M1B exact-50%, M1D one-successful-payout guard, M3A participant allocation, M3B receipt/application/return resolution, M3B2 exceptional payout, dan M3C typed reconciliation tersedia pada `main` | Exception flows tersedia pada `main`; Media Runtime lokal untuk upload proof tersedia pada PR #137 (belum merge dan belum diverifikasi di staging); Midtrans adapter belum tersedia | Core payment calculation/verification, full refund lifecycle orchestration, dan Midtrans callback/provider adapter belum tersedia. M3D export/archive tetap menjadi gap terpisah. NUN V1 tidak memiliki customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF; manual-payment capability tetap generic untuk instalasi lain. M3B2 hanya mengakui exception VERIFIED sebagai exceptional cash-out; REJECTED/payout attempts bukan cash. Booking dapat CONFIRMED saat DP agregat terverifikasi sementara PaymentObligation PARTIALLY_PAID. Kebijakan refund peserta dan forfeiture H-3 tetap berlaku. |
| Operations | Kontrak manifest, TripExecution, checklist ON_TRIP/POST_TRIP, dan Departure History tersedia sebagai rancangan | TripExecution/checklist/history tersedia; tidak ada DeparturePreparation, attendance, atau check-in persistence | Tidak ada runtime Operations | Manifest dibaca dari Booking terkonfirmasi dan CapacityAllocation eligible. Tidak ada workflow kehadiran fisik. Checklist hanya ON_TRIP/POST_TRIP. |
| Crew | SG-004 dan CrewProfile Admin backend tersedia pada `main` melalui M2E | CrewProfile version dan DepartureCrewRosterEntry tersedia melalui migration M2E; CrewAssignment tetap deferred dan tidak digunakan pada NUN V1 | CrewProfile CRUD, private-contact audit, roster CRUD, history snapshot, dan concurrency tests tersedia; Admin UI tetap terpisah | NUN V1 memakai installation-scoped permissions pada database terisolasi per client; exact Departure/entry binding ditegakkan oleh API. Tidak ada per-user Departure ACL. Admin UI terpisah. Team Directory CMS adalah aggregate terpisah. |
| Finance | M3E Expense Void dan M3F Finance Adjustment backend 100% selesai dalam scope modul melalui PR #129; M3C Finance Reconciliation backend 100% selesai dalam scope modul dan merged melalui PR #136 (commit `430fcbf`) | Void provenance, terminal immutability, actor-bound idempotency, typed reconciliation sources, full reversal, trusted SYSTEM_IMPORT command, dan audit tersedia di main | Expense Void, FinanceAdjustment create/reversal, serta endpoint reconciliation list/create/reverse tersedia di main | M3C backend selesai sesuai scope. M3D export/archive, Finance frontend, parser statement spesifik provider, dan provisioning credential production tetap modul/gerbang terpisah. |
| Outbox / Notification | Kontrak integrasi dan worker telah dicross-check untuk event ownership, retry, dan provider delivery; worker/provider adapter tetap belum tersedia | OutboxMessage/NotificationTemplate/Delivery/Attempt tersedia | Tidak ada worker | Worker dan adapter provider belum tersedia. Konfigurasi provider, sender identity, dan kebijakan persetujuan notifikasi harus diselesaikan sebelum aktivasi. Koordinasi WhatsApp operasional NUN tetap manual. |
| Audit / Evidence / Retention | Kontrak audit, keamanan, dan retensi tersedia sebagai rancangan | AuditEvent/LegalHold/RestrictedEvidence/DataRetention tersedia | `main`: fondasi audit/retensi legacy; PR #137: `RetentionSubject`/`RetentionAssignment` polymorphic khusus `MEDIA_ASSET` dan cleanup worker, belum merge | Restricted Evidence generik tidak diaktifkan pada NUN V1 dan bukan blocker checkout. PR #137 menyediakan MediaAsset retention assignment/cleanup dengan locking, retry, dan exact-version handling; producer approval/assignment untuk lifecycle nyata, provisioning, dan staging proof belum selesai. Generic Booking/Participant retention, direct typed LegalHoldSubject linkage, dan erasure/anonymization PII belum tersedia. Legacy `retention_days` backfill harus mengarantina NULL/0/invalid ACTIVE policy dan membuktikan jumlah migrated/retained/quarantined/manually resolved sebelum aktivasi. Bukti refund/Finance memakai private MediaAsset SG-008, bukan Restricted Evidence; NUN Midtrans V1 tidak memiliki customer payment-proof upload. Participant yang masih direferensikan ledger dianonimkan, bukan dihapus; financial facts dipertahankan. Restore V1 memakai quarantine dan rekonsiliasi operator; tidak ada RCJ atau jaminan replay otomatis tombstone pasca-backup. Finance archive merupakan target terpisah yang memerlukan trusted eligibility, approved policy/legal basis/duration, empat typed source FK, immutable archive generation, exact-version verification, Legal Hold, safe detachment/tombstone, worker, restore, dan acceptance evidence. Historical/ambiguous records tetap quarantine/no-action. |

**Keputusan desain engineering:** model target generik `RetentionSubject` + `RetentionAssignment` telah dipilih untuk lifecycle retensi lintas domain. Model target tersebut mencakup typed source FK Booking/Participant dan MediaAsset, snapshot policy/basis/action/duration/version yang immutable, serta due timestamp; Legal Hold akan terikat langsung ke subject retensi. Implementasi PR #137 baru mencakup subject/assignment `MEDIA_ASSET`, belum FK Booking/Participant, direct typed LegalHoldSubject linkage, atau producer approval/assignment generik. Worker hanya boleh menyelesaikan target setelah DB/Outbox intent atomik, propagasi eksternal idempoten, dan konfirmasi per target; source pointer hanya dilepas setelah destructive action sah dan tombstone non-PII dipertahankan.

**OPEN — ENGINEERING / generic Retention dan Finance archive blocker:** typed Booking/Participant subject, generic lifecycle assignment producer/approval, safe historical backfill, direct typed Legal Hold linkage/race handling, Finance archive schema/worker, external archive propagation, dan acceptance evidence belum tersedia. PR #137 telah menyediakan MediaAsset-specific retention assignment dan cleanup worker dengan locking/retry/exact-version handling; kemampuan itu tidak membuktikan generic Booking/Participant erasure atau Finance archive. Historical records tanpa start date/provenance tepercaya harus dikarantina, bukan diberi deadline tebakan. NUN/legal owner tetap harus menyetujui durasi dan legal basis per kategori sebelum policy diaktifkan.

| Operasi production | Dokumen deployment, secret, backup, observability, dan runbook tersedia; production-readiness review terpisah tetap diperlukan | Command backup lokal terenkripsi untuk PostgreSQL + Media Storage tersedia pada PR #137; verifikasi artifact memakai pg_restore --list dan tar -tzf | Belum dideploy | Belum siap. Command masih manual dan belum memiliki scheduler, off-site copy, CMS history/export, alerting, restore orchestrator/drill, RPO/RTO, provider, secret/key custody production, monitoring, kepemilikan insiden, dan bukti staging. Backup command bukan bukti pemulihan penuh atau snapshot atomik DB/media. |

### 3. Batas desain dan urutan kerja

Dokumentasi dan fondasi schema SG-001 serta SG-008 tersedia pada `main`. Runtime SG-001 belum diimplementasikan. Untuk SG-008, `main` masih belum memiliki runtime Media; PR #137 menambahkan backend Media lifecycle/cleanup, TeamMemberProfile, serta CMS Page `TEAM_DIRECTORY` secara additive dan belum di-merge. PR #128 membawa fondasi M1/M2/M3 awal; PR #129 menuntaskan acceptance backend M2E/M3E/M3F; PR #136 menuntaskan M3C; PR #138 merekonsiliasi dokumentasi M3C. Ketersediaan schema atau CI tidak berarti seluruh frontend, provider staging, Finance runtime, atau deployment selesai.

Urutan dependensi pada [Rencana Kerja Implementasi V1](v1-implementation-workplan.md) tetap menjadi referensi historis. Batch M1/M2/M3 yang dinyatakan tersedia pada bagian pembaruan PR #128 sudah melewati tahap implementasi awal dan CI; pekerjaan lanjutan hanya dimulai setelah batch berjalan ditutup dan scope berikutnya disetujui:

1. **SG-001 — Booking/checkout:** fondasi desain dan Prisma/SQL tersedia. Abstraksi identity document policy generik masih menjadi gap schema (IDENTITY-001). Runtime checkout, layanan enkripsi NIK, perhitungan usia, dan validasi PII belum tersedia. Upload foto KTP serta Restricted Evidence KTP dikeluarkan dari V1. WNI-only adalah kebijakan instalasi NUN; schema Core tetap nationality-neutral. Instruksi pembayaran awal FULL/DEPOSIT berlaku 15 menit sejak berhasil diterbitkan. Pelunasan BALANCE memiliki tenggat H-3 dan tidak mewarisi aturan expiry 15 menit. Pembayaran terlambat masuk rekonsiliasi dan tidak mengaktifkan ulang Booking atau mengambil kapasitas otomatis.
2. **SG-008 — CMS/Media:** `main` memiliki purpose/association baseline; PR #137 menambahkan upload/complete/scan/variant/delivery/cleanup backend, TeamMemberProfile lifecycle, dan Page `TEAM_DIRECTORY` runtime secara additive. Yang masih harus dibuktikan adalah preflight database/storage target, persistent filesystem dan ClamAV pada staging/VPS, reverse proxy/no-store, E2E upload–scan–variant–association–publish–delivery, role mapping, dan UI Admin/website. Adapter provider/CDN eksternal bukan prasyarat NUN V1 lokal. Finance CLAIMED evidence tetap dikecualikan dari orphan cleanup dan menunggu RETENTION-MEDIA-003 approved source eligibility + safe archive/detachment. Restricted Evidence tetap merupakan domain penyimpanan terpisah untuk kebutuhan tenant yang menggunakannya; bukan prasyarat checkout NUN V1.
3. **Operations/Crew:** PRE_TRIP readiness dan attendance tetap di luar V1. Backend CrewProfile Admin, private-contact, Departure Crew Roster, dan Departure History roster snapshot tersedia pada `main` melalui M2E. Frontend/UI dan integrasi operasional lintas repository tetap terpisah.
4. Untuk pekerjaan lanjutan di luar batch PR #128, lakukan pemeriksaan dependensi dan kesiapan lintas repository sebelum membuka modul berikutnya.

Fondasi durable rate limiting dan MFA challenge expiry sudah berada di `main`. Status tersebut tidak boleh dipakai sebagai bukti bahwa seluruh Identity & Access atau security production telah selesai.

### 4. Kriteria kesiapan setiap PR implementasi

Setiap PR implementasi wajib:
- Merujuk satu atau lebih Use Case ID.
- Mengimplementasikan tanggung jawab modul yang terbatas; tidak melakukan penulisan langsung ke tabel milik modul lain.
- Memperbarui kontrak API/OpenAPI bila relevan, matriks otorisasi, data traceability, kontrak integrasi, spesifikasi transaksi, dan spesifikasi pengujian.
- Menyertakan migration dan pemeriksaan katalog bila schema berubah.
- Menyertakan unit test serta PostgreSQL integration/concurrency test untuk invariant database.
- Memastikan setiap Test ID kritis memiliki skenario eksplisit pada Backend Testing Specification atau spec test khusus; rentang placeholder di Data Traceability bukan acceptance evidence sampai case dan file test tersedia.
- Menyertakan pengujian otorisasi positif dan negatif.
- Menyertakan AuditEvent/Outbox sesuai kebutuhan.
- Tidak mengodekan kebijakan bisnis yang belum diputuskan sebagai nilai default.
- Lulus CI dan memperbarui dokumentasi sumber pada PR yang sama.
- Memisahkan fitur yang benar-benar tersedia dari kontrak desain atau endpoint yang belum memiliki runtime.

### 5. Kebijakan terkonfirmasi dan dependensi onboarding

Tidak ada OPEN DECISION bisnis yang saat ini menahan desain sistem V1. Penanganan peserta dan remedy komersial ketika perjalanan yang sudah dimulai dihentikan (`Departure ABORTED`) merupakan SOP/internal NUN di luar workflow Core. Core hanya mencatat lifecycle abort dan Departure History; tidak membangun workflow remedy atau otomasi refund/reschedule akibat abort. Perlakuan unpaid remainingAmount peserta CANCELLED sebelum H-3 sudah dikonfirmasi pada 10 Desember 2026: unpaid remainder dihapus dari collectibleBalance dan tidak dialihkan ke peserta lain; paid-share mengikuti refund policy snapshot. Butir berikut adalah batas komitmen publik, materi onboarding/compliance, atau konfigurasi yang dapat diselesaikan saat penyiapan instalasi; bukan blocker dokumentasi atau alasan untuk membuka kembali keputusan yang sudah CONFIRMED.

- **Pembatalan yang diminta peserta:** kebijakan telah CONFIRMED mengikuti refund policy Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
- **Trip dihentikan setelah mulai (ABORTED):** penanganan peserta, komunikasi, dan remedy komersial menjadi SOP/internal NUN, bukan workflow Core V1. Core hanya mencatat TripExecution/Departure ABORTED dan Departure History; tidak ada kalkulasi kompensasi, refund otomatis, reschedule otomatis, atau perubahan Booking/capacity akibat abort. Aturan pembatalan peserta dan reschedule normal tetap berlaku pada use case masing-masing dan tidak diperluas menjadi kebijakan abort.
- **SLA refund:** jangan menjanjikan target tujuh hari atau waktu lain kepada pelanggan sebelum NUN menetapkannya.
- **Meeting Point:** nilai awal/standar adalah nol. Jika NUN kelak menetapkan biaya khusus, ZiroCraft mengonfigurasikan cakupan per peserta atau per Booking saat penyiapan katalog; hal ini bukan keputusan bisnis yang menahan desain atau dokumentasi V1.
- **Konsekuensi H-3:** sudah final; peserta yang tidak melunasi sampai H-3, slotnya, dan dana yang sudah dibayar hangus tanpa refund. Schema/migration ledger alokasi immutable, adjustment append-only, dan sumber refund per peserta telah tersedia pada `main` melalui M3A. Sisa pekerjaan adalah runtime orchestration/API, algoritme aplikasi dan koreksi, locking, idempotency, serta pengujian lintas alur.
- **Retensi data:** NUN telah menerima minimum operasional peserta `12 MONTH` kalender setelah trip selesai; nilai minimum ini adalah business requirement yang disepakati, bukan 365 fixed days dan bukan auto-delete tepat pada bulan ke-12. Legal basis/approver formal serta durasi kategori lain tetap memerlukan persetujuan NUN/legal owner sebelum policy kategori tersebut ACTIVE. Permintaan penghapusan ditinjau per kategori, tujuan, Legal Hold, dan kewajiban audit/keuangan. Booking yang ditutup tanpa trip dan Departure ABORTED tetap no-action sampai trusted lifecycle start event ditetapkan; engineering tidak boleh menebak tanggal mulai atau membuat assignment.
- **Profil Tim/Pemandu:** keputusan penambahan scope V1 telah dikonfirmasi Owner 10 Desember 2026. Isi profil, foto, kategori, statistik editorial, sertifikasi, dan kredensial disediakan/diverifikasi NUN saat onboarding; desain aggregate, schema, API, dan UI menjadi tanggung jawab ZiroCraft.
- **Penetapan staf:** NUN menentukan orang/staf nyata yang memerlukan akses. ZiroCraft menentukan katalog permission, scope, guard, step-up, dan audit.

Hal-hal berikut merupakan tanggung jawab engineering dan **bukan pertanyaan untuk NUN**: desain kapasitas/locking setelah pembatalan yang sah, model exception under/overpayment, pilihan provider dan konfigurasi webhook, batas payout: nominal Refund dihitung dari immutable policy snapshot dan paid-share; Admin hanya approve nominal eligible penuh atau reject, sedangkan satu Refund hanya memiliki satu payout sukses tepat sebesar approved_amount; partial payout terhadap approved_amount dan payout sukses kedua dilarang, serta mekanisme teknis pemisahan aktor approval/payout. Proses koordinasi peserta/kru melalui WhatsApp juga tetap berada di luar Core.

### 6. Pengecualian eksplisit V1

- Katalog, persediaan, dan penjualan merchandise.
- Penyewaan alat secara mandiri.
- Rental transportasi/armada atau pengelolaan pengemudi secara mandiri.
- Inventaris/reservasi penginapan secara mandiri.
- Page builder atau layout halaman bebas.
- Runtime/API publik Article CMS.
- General Ledger/ERP penuh, pengakuan pendapatan formal, pelaporan pajak, dan proses tutup buku akuntansi.
- Keranjang multi-trip dan cicilan lebih dari dua tahap. Kebijakan pembayaran awal adalah DP tepat 50%; pilihan sistem hanya DP 50% atau FULL 100%, diikuti satu pelunasan seluruh sisa.
- Formulir refund publik.
- Eksekusi payout refund otomatis tanpa verifikasi hasil provider atau pencatatan transfer sukses; policy refund peserta sendiri telah disetujui dan disimpan sebagai snapshot.
- Attendance/check-in, konfirmasi hadir/tidak hadir, pelacakan keberangkatan aktual, PRE_TRIP readiness, evidence center, approval, dan READY gate.

### 7. Aturan penetapan kesiapan

Modul baru dapat dinyatakan siap implementasi jika seluruh syarat berikut terpenuhi:

1. Use case, kontrak API, kepemilikan data, otorisasi, batas transaksi, integrasi, dan bukti pengujian telah eksplisit.
2. Schema yang diperlukan tersedia dan diverifikasi melalui pemeriksaan katalog.
3. Semua dependensi hulu memiliki kontrak stabil.
4. Tidak ada kesenjangan schema yang menghalangi alur inti.
5. Keputusan NUN yang belum final telah diisolasi dan tidak mengubah kebijakan secara diam-diam.
6. Audit dokumentasi lintas modul telah ditutup; kontrak dan acceptance criteria konsisten.
7. CI PR implementasi dan CI `main` lulus.
8. Integrasi eksternal, backup/restore, security, dan deployment memiliki bukti sesuai risiko.

Matriks ini harus diperbarui setelah setiap PR implementasi digabungkan ke `main`. Status audit dokumentasi diperbarui hanya setelah pemeriksaan isi dan konflik lintas dokumen benar-benar selesai.

### 8. Keputusan CONFIRMED yang tidak boleh ditanyakan ulang

- DP ditetapkan tepat 50%; tidak ada pilihan persentase atau nominal bebas.
- FULL 100% tetap tersedia.
- Semua produk Open Trip dan Private Trip mendukung DP.
- Pelunasan collectibleBalance peserta ACTIVE paling lambat H-3; peserta CANCELLED langsung dikeluarkan dari collectibleBalance dan unpaid remainder tidak dialihkan ke peserta lain.
- Data wajib Booker dan peserta mengikuti Register Keputusan Bisnis.
- Satu akun bootstrap Owner yang nyata; tidak ada akun dummy. First Owner dibuat melalui one-time ZiroCraft deployment command, fixed Owner grant, invitation acceptance, dan BOOTSTRAP AuditEvent; tidak ada HTTP bootstrap endpoint/default credential. Password reset/change self-service dengan token hash-only, rate limit, session revoke-all, audit atomik, dan MFA preservation. Last privileged operator recovery tetap membutuhkan approved two-person break-glass runbook/tooling sebelum production.
- Pembatalan oleh NUN memberi pilihan refund 100% dana yang diterima tanpa potongan atau reschedule tanpa biaya tambahan.
- Koordinasi PRE_TRIP dan kehadiran peserta/kru dilakukan NUN di luar Core.
- Manifest peserta berasal dari Booking terkonfirmasi dan CapacityAllocation yang memenuhi syarat; bukan daftar attendance.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) sebagai sumber keputusan bisnis terkonfirmasi dan materi onboarding/legal-operasional yang masih menunggu.


#### Catatan blocker SG-001 legacy KTP

Snapshot historis sebelum PR #128: main belum memuat cleanup SG-001; M1A kemudian digabung melalui PR #128 bersama M1B–M1D. M1A menghapus TemporaryRestrictedUpload dan guard KTP-specific, mempertahankan checkout contexts/slots dan generic RestrictedEvidence, serta me-rename `ktp_address_ciphertext` menjadi `registered_address_ciphertext` tanpa mengubah ciphertext bytes. Populated-database/provider-side object preflight tetap wajib sebelum deployment.

### 13. Penilaian readiness checkpoint — 16 Desember 2026

Status berikut menilai bukti yang tersedia pada repository dan hasil audit kelompok terdahulu. `NOT READY` berarti kriteria penerimaan belum terbukti; bukan pernyataan bahwa dokumentasi target tidak tersedia.

| Area | Status | Kondisi dan gap utama | Pemilik/dependensi | Kriteria penerimaan objektif |
|---|---|---|---|---|
| Documentation readiness | NOT COMPLETE | 66 dokumen isi: 23 full, 43 partial; beberapa cross-audit, traceability, dan klaim historis masih harus ditutup atau dipertahankan sebagai gap eksplisit. | Pemilik kelompok dokumentasi; hasil checkpoint lintas kelompok. | Inventory/register konsisten; setiap dokumen scope lulus seluruh kriteria audit atau gap lengkap terdokumentasi; tidak ada status partial yang disamarkan; sign-off eksplisit. |
| Implementation readiness | NOT READY | `origin/main` memiliki fondasi dan subset Identity, Operations/Crew, serta Finance; Booking/checkout/Midtrans, CMS/Media/Catalog/Scheduling runtime, dan frontend tidak tersedia lengkap. PR #137 tetap terpisah. | Backend/API, Schema/Database, Frontend; urutan dependency pada workplan. | Use case kritis V1 yang disetujui terimplementasi pada branch implementasi, migrasi kompatibel, authorization/transaction/error behavior memenuhi kontrak, dan gap target diputuskan sebelum rilis fitur terkait. |
| Integration readiness | NOT READY | Integrasi frontend-backend, Midtrans/webhook, provider email, object storage/scanner pada staging, dan worker umum belum dibuktikan. | Backend, Frontend, Security, Operations; provider/Owner onboarding. | Contract/API tests dan E2E kritis lulus pada environment representatif; callback terautentikasi dan idempoten; integrasi provider diuji tanpa credential production pada test. |
| Testing readiness | PARTIAL | `origin/main` memiliki test source/CI untuk subset; checkout/payment/refund, route-level CSRF penuh, browser E2E, dan execution result terikat SHA masih kurang. | Testing bersama Backend, API, Security, Frontend. | Setiap requirement critical ditautkan ke invariant/case/file; negative, concurrency, integration, dan browser tests yang relevan lulus; hasil CI menyertakan SHA, run, cakupan, serta waiver yang disetujui. |
| Security readiness | NOT READY | Kontrol Identity/Origin tersedia sebagian; synchronizer-token route coverage tidak menyeluruh. PII checkout runtime, secret/key custody, rotation/recovery, dan deployment controls belum dibuktikan. | Security, Backend, Operations; Owner/legal untuk kebijakan yang memang memerlukan keputusan. | Coverage route mutasi berbasis cookie terpetakan dan diuji; negative authorization/CSRF tests lulus; key lifecycle, least privilege, redaction, serta deployment controls dibuktikan pada staging. |
| Operational readiness | NOT READY | Provider, hosting, network/proxy, secrets, monitoring/alert owner, backup off-site, restore/PITR, RPO/RTO, runbook owner, dan incident/recovery drill belum dibuktikan. | Operations/Deployment dan Owner NUN; hosting/provider serta legal/privacy owner sesuai keputusan. | Staging checklist selesai; backup terverifikasi dan restore drill memenuhi RPO/RTO yang disetujui; key recovery dan incident exercise tercatat; alert/escalation memiliki owner. |
| Production readiness | NOT READY | Tidak ada bukti production deployment atau end-to-end runtime operasional. Checklist §12 pada Operational Readiness tetap gerbang rilis, bukan status yang telah dicapai. | Owner NUN dan tim implementasi/operasi setelah gap prasyarat ditutup. | Semua gate yang berlaku di §12 dipenuhi dan dibuktikan; smoke/E2E kritis lulus pada release candidate SHA; deployment, migrasi, backup/restore, security, biaya, ownership, dan rollback/roll-forward disetujui. |

Status ini tidak memberi persentase kesiapan dan tidak mengubah keputusan produk. DP tetap 50% atau FULL 100%; One Day Trip tetap nama resmi; PaymentObligation tetap per Booking dengan alokasi internal per peserta; kebijakan refund/reschedule tetap; tidak ada participant portal, KTP upload, attendance/check-in, atau asumsi Midtrans runtime. Generic Booking/Participant/Finance retention, route-level CSRF coverage, production key recovery, restore/PITR, dan incident drill tetap belum terbukti.
