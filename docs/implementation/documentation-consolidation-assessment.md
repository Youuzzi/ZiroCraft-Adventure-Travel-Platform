# Assessment Konsolidasi Dokumentasi — NUN ADVENTURE / ZiroCraft

> **Status sumber:** artefak audit historis yang dipulihkan untuk provenance. Catatan status dan temuan di dalamnya adalah snapshot pada tanggal pemeriksaan masing-masing; keputusan/kontrak terkini berada pada D1–D10 dan progres implementasi hanya pada T. Bukan tracker aktif atau sign-off Docs-First terkini.


> Status: assessment-only, berdasarkan repository lokal yang diperiksa pada 16 Desember 2026. Tidak ada dokumen sumber yang diubah, dipindahkan, dihapus, digabung, atau diarsipkan. Rekomendasi konsolidasi belum menjadi keputusan Target Documentation Architecture.

## 1. Ringkasan eksekutif

Repository memuat **70 file Markdown sebelum assessment ini dibuat**: 66 content documents yang terdaftar, 3 dokumen administratif (`README.md`, `docs/README.md`, register audit), dan `implementation-readiness-planning.md`. File assessment ini sendiri baru ditambahkan setelah inventory dibekukan, sehingga jumlah file setelah tugas menjadi 71. Seluruh 66 path register ditemukan. Pemeriksaan mencakup tujuan, heading/struktur, isi/temuan pada sumber utama dan dokumen yang saling beririsan, ringkasan audit register, referensi, serta status repository. Status per-file tersedia di §4; tidak ada file yang berstatus `NOT REVIEWED` untuk tujuan inventory/konsolidasi. Kedalaman cross-audit tidak menggantikan audit semantik/teknis penuh yang masih ditandai PARTIAL oleh register.

Kesimpulan: **belum ada true duplicate substantif yang terbukti memerlukan penghapusan**. Ada beberapa kelompok **partial overlap** yang disengaja karena tiap file mengatur sudut berbeda, dan beberapa dokumen panjang mencampur kontrak yang masih berguna dengan catatan progres bertanggal. Kandidat konsolidasi paling jelas adalah: (a) ringkasan keputusan schema ke register keputusan bisnis setelah crosswalk; (b) ekstraksi riwayat/status dari readiness matrix, schema-gap blueprint, media plan dan audit register ke progress checklist pada tahap yang disetujui; (c) penegasan batas antara desain Media, implementasi runtime dan provisioning; (d) pembaruan status README setelah struktur/status dokumentasi difinalkan.

Satu konflik status aktif ditemukan: [README.md](../../README.md) menyatakan belum ada global Docs-First sign-off, sedangkan hasil 16 Desember yang disetujui adalah **PASS WITH ACCEPTED GAPS**. Snapshot bertanggal 10/15 Desember di register dan readiness matrix menyebut sign-off belum ada; konteks tanggalnya menjadikannya riwayat, bukan status sekarang, tetapi sebaiknya dipertahankan sebagai sejarah dan dirujuk secara jelas ke hasil final.

Rekomendasi bukan izin konsolidasi. Tahap berikutnya adalah menyusun **Target Documentation Architecture** setelah assessment ini ditinjau/disetujui, sebelum eksekusi merge/split/move/archive.

## 2. Scope dan methodology

### Scope yang diperiksa

- Seluruh file Markdown yang ditemukan di tree proyek dengan `rg --files --hidden -g '*.md'`, mengecualikan `.git`, `node_modules`, dan isi lokal empat direktori Rush yang bukan dokumentasi proyek.
- 66 content document pada [audit register](../documentation-audit-register.md), tiga dokumen administratif, dan readiness planning yang disusun tahap sebelumnya.
- Kelompok Product, Business, Domain/Data, API/Contracts, Architecture, Backend Implementation, Frontend, Security/Privacy, Testing/Quality, Operations/Deployment, dan Audit/Reference.
- Tujuan/ruang lingkup, heading dan struktur, pernyataan otoritas, overlap dengan dokumen terkait, status main/PR/target bila relevan, link Markdown relatif, dan status historis/progres.

### Cara menilai

1. Inventory filesystem dicocokkan dengan 66 path register, lalu dokumen administratif dan readiness planning dicatat terpisah.
2. Isi dibaca melalui struktur dan bagian yang relevan; deskripsi register dan hasil final sign-off digunakan sebagai baseline untuk dokumen yang telah diperiksa pada tahap sebelumnya. Perhatian khusus diberikan pada 36 file Markdown yang sudah berubah lokal, dokumen besar dengan catatan bertanggal, serta dokumen yang berbagi kontrak.
3. Referensi silang Markdown diperiksa secara lokal. Hasil: 0 broken relative Markdown links pada 70 file yang menjadi scope pre-assessment. Pemeriksaan ini memvalidasi target file, bukan seluruh semantic anchors atau URL eksternal.
4. Kategori: `TRUE DUPLICATE`, `INTENTIONAL CROSS-REFERENCE`, `PARTIAL OVERLAP`, `CONFLICT`, `HISTORICAL`, `ORPHAN CANDIDATE`.
5. Rekomendasi berlaku untuk tahap Target Architecture/Consolidation Execution kelak. Tidak ada tindakan mutasi repository selain membuat file assessment ini.

### Batas kedalaman dan status review

Semua 70 file pre-assessment dicatat pada inventory dan diperiksa untuk fungsi/relasi. Dokumen owner/keputusan/kontrak dan dokumen overlap utama diperiksa pada isi relevan. Untuk dokumen audit historis panjang, ringkasan checkpoint bertanggal dalam register dipakai untuk menentukan provenance; assessment ini **bukan** audit ulang semua invariant atau bukti runtime. Karena seluruh file tetap dapat diinventarisasi, jumlah `NOT REVIEWED` untuk inventory adalah **0**. Area yang audit isinya memang parsial tetap ditandai PARTIAL dalam register dan tidak dipromosikan oleh dokumen ini.

## 3. Repository baseline

| Item | Kondisi preflight |
|---|---|
| Root | `C:/Users/HP/Documents/ZiroCraft-Adventure-Travel-Platform` |
| Branch | `docs/full-audit-finalization` |
| HEAD | `1e3beda2e99f022da22f2becea964529cd656029` |
| Upstream | Tidak terkonfigurasi/ditampilkan oleh `git rev-parse @{u}` |
| `origin/main` | `0845c0eb2359f99bc289b1cbee798f85748bb57d` |
| Ref PR #137 | `origin/feat/sg008-media-runtime-rush-main` pada commit `1e3beda2e99f022da22f2becea964529cd656029` |
| Tracked local diff sebelum assessment | 36 Markdown files; `git diff --stat`: 376 insertions, 162 deletions |
| Untracked sebelum assessment | Empat direktori Rush dan `docs/implementation/implementation-readiness-planning.md` |
| Empat direktori Rush | Ada: `apps/api/.rush/`, `apps/api/rush-logs/`, `packages/database/.rush/`, `packages/database/rush-logs/` |

Perubahan lokal tidak disamakan dengan `origin/main` ataupun perubahan commit PR. Assessment ini hanya menambah file yang diizinkan dan tidak mengubah status 36 file atau isi Rush.

**Inventory baseline:** 70 Markdown (66 content terdaftar + 3 admin + 1 readiness planning). **Setelah pembuatan dokumen ini:** 71 Markdown, dengan assessment ini sebagai file ke-71 dan belum dihitung dalam tabel baseline §4.

## 4. Inventory seluruh dokumen

Status kanonis: `C` kandidat canonical; `S` supporting; `R` reference; `H` historical/rekam audit; `U` ownership/path masuk belum jelas. Rekomendasi `KEEP` berarti pertahankan dalam struktur saat ini, tidak berarti kontennya tidak boleh dikoreksi pada audit lain. Risiko pada kolom akhir adalah risiko bila rekomendasi diterapkan tanpa verifikasi. Untuk field `Conflict`, default seluruh inventory adalah **tidak ada konflik aktif yang ditemukan pada pemeriksaan konsolidasi**, kecuali file yang disebut di §8; catatan historical yang diberi tanggal diperlakukan sebagai historical, bukan aturan aktif.

### 4.1 Product & Requirements — 2 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/product/product-vision-and-requirements.md` | Visi, tujuan, aktor, kebutuhan dan batas produk; owner Product | C untuk visi/kebutuhan; sebagian overlap dengan feature scope dan keputusan bisnis | KEEP. Pertahankan kebutuhan jangka panjang yang tidak sama dengan scope V1; risiko merge: visi reusable dan keputusan khusus NUN tercampur. |
| `docs/product/v1-feature-scope.md` | Scope fitur V1, pengecualian dan kriteria penerimaan produk; owner Product | C untuk feature scope; partial overlap dengan vision dan decision register | KEEP. Rujuk decision register untuk rule bisnis rinci; hindari duplikasi seluruh policy. |

### 4.2 Business — 3 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/business/client-decisions-and-open-items.md` | Keputusan klien CONFIRMED, onboarding/open items, pemilik dan dampak; owner Business/NUN | C untuk keputusan bisnis NUN; dirujuk workflow, API dan domain | KEEP; kandidat canonical yang dipertahankan. Risiko perubahan tanpa approval: mengubah rule bisnis. |
| `docs/business/business-workflows.md` | Peta perjalanan lintas aktor/domain, bukan pemilik detail invariant; owner Business Analysis | S; intentional cross-reference dengan domain/API/use case | KEEP. Pertahankan flow end-to-end, tautkan detail ke owner. Menggabungkannya dengan API akan mengaburkan level bisnis vs transport. |
| `docs/business/nun-schema-gap-decision-brief.md` | Ringkasan keputusan NUN yang memicu rekonsiliasi schema (WNI/usia/gender/KTP/roster/media); owner Business/Schema Audit | R/H; partial overlap tinggi dengan client decision register dan schema-gap blueprint | MERGE candidate ke sumber terkait hanya setelah crosswalk tiap aturan, rationale dan status historis; kemudian arsipkan brief dengan provenance jika seluruh informasi unik terserap. Risiko tinggi: kehilangan nuance tentang core reusable vs NUN V1. |

### 4.3 Architecture — 6 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/architecture/backend-system-architecture.md` | Modular monolith, domain boundaries, ports/transactions dan runtime map; owner Architecture | C untuk backend architecture; overlap dengan blueprint/integration contracts | KEEP. Blueprint tetap turunan implementasi; jangan duplikasi keputusan arsitektur. |
| `docs/architecture/deployment-and-data-isolation.md` | Database per client, instalasi, isolasi dan release boundary; owner Architecture/Operations | C untuk deployment/isolation; overlap operasional dengan operational readiness | KEEP. Pertahankan batas arsitektur, referensikan runbook deployment. |
| `docs/architecture/engineering-quality-strategy.md` | Quality principles, test layers, CI gates, PR dan observability; owner Engineering Quality | C untuk strategy/gates; partial overlap dengan backend testing | KEEP. Strategi umum vs acceptance domain tetap berbeda. |
| `docs/architecture/prisma-schema-implementation-status.md` | Snapshot Prisma/migration/runtime pada baseline tertentu dan gap schema; owner Database | C untuk status schema yang terikat SHA; overlap dengan readiness matrix dan schema audit | SPLIT candidate pada tahap arsitektur target: pertahankan status baseline/schema; pindahkan timeline progres/PR ke progress checklist. Risiko: hilangnya provenance atau tanggal bukti bila ekstraksi tidak atomik. |
| `docs/architecture/public-admin-finance-architecture.md` | Boundary website publik, Admin dan Finance UI/deployment; owner Architecture/Product | C untuk application surface boundary; overlap frontend integration | KEEP. Arsitektur surface dan kontrak perilaku frontend merupakan lapisan berbeda. |
| `docs/architecture/technology-selection.md` | Pilihan stack, alasan, versi dan alternatif; owner Architecture | C untuk technology decision record; link masuk tidak ditemukan pada hasil Markdown scan | KEEP + tambah cross-reference pada navigasi tahap berikutnya. Risiko jika diarsipkan: hilang rationale versi/stack; orphan saat ini bersifat navigasi, bukan bukti tidak berguna. |

### 4.4 Domain & Data — 10 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/domain/domain-model-and-data-ownership.md` | Aggregate, entity, module/table ownership dan sensitivity; owner Domain | C konseptual; overlap schema logical/data traceability | KEEP. Kandidat canonical untuk ownership, jangan masukkan field-level DDL. |
| `docs/domain/postgresql-logical-schema.md` | Logical entities, relations, constraints dan shape; owner Domain/Database | C logical schema; partial overlap Data Dictionary/DDL | KEEP. Tetapkan batas: model/relasi logis, bukan catalog implementation status. |
| `docs/domain/postgresql-data-dictionary.md` | Field/type/nullability/default dan semantik; owner Database | C untuk field dictionary; overlap logical schema dan DDL | KEEP. Jangan memindahkan field contract tanpa referensi model yang stabil. |
| `docs/domain/postgresql-ddl-design.md` | Constraint/index/trigger/delete policy/migration target; owner Database | C untuk target DDL; overlap logical/data dictionary/schema audit | KEEP. Pisahkan desain target dari bukti migration aktual. |
| `docs/domain/schema-ddl-audit.md` | Bukti silang schema, DDL, migration, catalog/preflight; owner Database/Audit | S/H; overlap status schema dan register audit | KEEP sebagai evidence/audit record. Hindari menyalin status current ke sana tanpa timestamp/SHA. |
| `docs/domain/ddl-readiness-and-open-decisions.md` | DDL readiness, preflight, deployment/data gates; owner Database/Operations | S; partial overlap readiness/operational specs | KEEP; pertahankan gate data berisi, provider dan migration target yang unik. |
| `docs/domain/status-lifecycle-catalog.md` | Enum, state machine dan transitions; owner Domain | C untuk lifecycle; overlap use case/transactions | KEEP. Gunakan sebagai status vocabulary source. |
| `docs/domain/transaction-and-state-boundaries.md` | Ringkasan transaction/state boundaries; owner Domain | S/index-level; intentional overlap transaction specs | KEEP, atau pangkas duplikasi pada tahap eksekusi setelah setiap rule menunjuk transaksi detail. |
| `docs/domain/transaction-specifications.md` | Atomic sequence, lock, idempotency, rollback, concurrency, side effects; owner Domain/Backend | C untuk transaction semantics; overlap API/use-case/audits | KEEP. Tidak diserap penuh ke API/use case karena audience/invariant berbeda. |
| `docs/domain/README.md` | Indeks dan aturan baca dokumen domain; owner Documentation/Domain | S; kemungkinan orphan link masuk langsung tidak ditemukan, tetapi domain directory ditautkan | KEEP; pastikan navigasi menunjuk README atau link langsung saat target architecture ditentukan. Risiko kecil: indeks sulit ditemukan. |

### 4.5 API & Contracts — 6 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/api/api-and-integration-requirements.md` | Consumer needs, API qualities dan integration requirements; owner API/Product | S; overlap API contracts index dan detailed contracts | KEEP, pertegas requirements vs wire contract. Risiko merge: acceptance nonfunctional dapat hilang di endpoint inventory. |
| `docs/api/api-contracts-v1.md` | API conventions, high-level inventory dan links ke detailed domains; owner API | C sebagai index/conventions, bukan pengganti detail | KEEP; kurangi salinan endpoint/status hanya saat consolidation execution dan dengan crosswalk. |
| `docs/api/api-contracts-booking-payment-v1.md` | Wire/behavior contracts Booking, Private Trip, Payment, cancellation/refund; owner API/Domain | C untuk domain API; intentional overlap decision/business/transaction specs | KEEP. Rule bisnis dirujuk; DTO/error/auth/API behavior tetap di sini. |
| `docs/api/api-contracts-cms-catalog-scheduling-v1.md` | API CMS, Media, Catalog, Pricing, Itinerary, Scheduling; owner API | C domain API; overlap runtime specs dan CMS/media design | KEEP; status `main`/PR/target perlu satu tempat yang ditetapkan dan semua salinan status menjadi dated cross-reference. |
| `docs/api/api-contracts-operations-finance-outbox-v1.md` | API Operations/Crew/Finance/Outbox/Audit/retention; owner API | C domain API; overlap audit dan runtime docs | KEEP. Kriteria API berbeda dari operating procedures. |
| `docs/api/authentication-and-authorization.md` | Auth/session/MFA/RBAC/CSRF API behavior serta coverage status; owner API/Security | C untuk external auth contract; partial overlap identity implementation spec dan audit | KEEP; security control detail dapat dirujuk ke security spec, status source jangan diduplikasi tanpa SHA. |

### 4.6 Backend Implementation — 26 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/implementation/backend-module-implementation-blueprint.md` | Module responsibility, dependency, DoD dan boundary; owner Backend Architecture | C untuk module breakdown konseptual; overlap readiness/workplan | KEEP; nantinya masukan utama Module Checklist, jangan jadikan progress tracker. |
| `docs/implementation/backend-module-integration-contracts.md` | Application ports, orchestrator, transaction, Outbox/failure patterns; owner Backend Architecture | C untuk cross-module contracts; overlap system architecture/transaction specs | KEEP; desain menyilang yang disengaja. |
| `docs/implementation/backend-use-case-catalog.md` | Actor, precondition, invariant, outcome dan scenario per use case; owner Product/Backend | C untuk use case catalog; overlap API/business/testing | KEEP. Sumber behavior use case, bukan wire contract atau bukti eksekusi. |
| `docs/implementation/backend-authorization-matrix.md` | Permission/resource scope/step-up/negative authorization; owner Security/Backend | C untuk authorization matrix; overlap auth contract/audits | KEEP. Jangan menggabungkan permission IDs ke prose panjang tanpa matrix. |
| `docs/implementation/backend-data-traceability.md` | Use case ke model/API/permission/test/source; owner Backend/Testing | C untuk data-level traceability; overlap test traceability | KEEP; definisikan batas dari `documentation-and-test-traceability` agar tiap satu menjawab pertanyaan berbeda. |
| `docs/implementation/backend-testing-specification.md` | Test layers, acceptance IDs, DB/security/concurrency/release evidence; owner Testing | C testing strategy/acceptance; overlap engineering quality strategy dan traceability | KEEP. Domain acceptance tidak boleh hanya disimpan di matrix progress. |
| `docs/implementation/implementation-readiness-matrix.md` | Readiness per modul dan evidence main/PR/target, plus dated checkpoint/addenda; owner Engineering/Release | C untuk readiness snapshot; partial overlap `v1-implementation-workplan`, progress history, planning | SPLIT candidate: current readiness matrix tetap ringkas; tanggal/PR progression pindah ke checklist pusat setelah dibuat. Pertahankan seluruh gate/evidence/SHA; risiko tinggi bila fakta sejarah dihapus sebagai “stale”. |
| `docs/implementation/operational-model-v1.md` | Scope operasi bisnis, manual vs Core, manifest/roster; owner Business Operations | C untuk operating business model; overlap workflows/crew | KEEP. Berbeda dari technical operations readiness. |
| `docs/implementation/operational-readiness-specification.md` | Deployment, secrets, workers, monitoring, backup/restore, security ops gates; owner Operations/SRE/Security | C untuk readiness operational contract; partial overlap deployment/backup/media provisioning | KEEP. Nanti tata hubungan/runbook supaya tidak ada dua prosedur operasional kanonis. |
| `docs/implementation/cms-runtime-implementation-specification.md` | CMS revision/template/publication runtime contract; owner CMS/Backend | C untuk CMS runtime behavior; overlap CMS API/design/media runtime | KEEP; batas Media adapter dan status runtime harus dirujuk, bukan disalin. |
| `docs/implementation/identity-security-implementation-specification.md` | Security implementation controls, crypto, MFA/CSRF/audit tests; owner Security/Identity | C implementation security; overlap auth API/audit/admin UI/operations | KEEP. Security standalone gap tetap disebut; jangan gabungkan security semua lapisan ke satu file raksasa. |
| `docs/implementation/admin-identity-frontend-integration-specification.md` | Admin login/MFA/invitation/staff UX integration; owner Frontend/Identity | C supporting frontend flow; overlap auth API dan frontend integration | KEEP; nanti menjadi bagian/index dari frontend architecture, tidak membuktikan UI tersedia. |
| `docs/implementation/restricted-evidence-and-checkout-upload-contract.md` | NIK/no KTP upload, privacy/identity evidence boundary; owner Security/Booking | C untuk checkout identity/evidence decision; overlap client decisions dan booking runtime | KEEP. Detail PII acceptance unik perlu tetap traceable. |
| `docs/implementation/team-guide-profile-specification.md` | Team Directory public/admin behavior, CTA and acceptance; owner CMS/Product | C untuk Team Profile experience; overlap CMS/API/decision register | KEEP. Jaga pemisahan TeamMemberProfile vs CrewProfile. |
| `docs/implementation/booking-public-checkout-design.md` | SG-001 product/domain design, flow and invariants; owner Booking Architecture | C untuk desain Booking; overlap business/API/runtime | KEEP. Tidak digabung dengan runtime detail sebelum desain-to-implementation mapping dibuat. |
| `docs/implementation/booking-runtime-implementation-specification.md` | Checkout runtime transaction/security/API requirements; owner Booking/Backend | C runtime spec; overlap checkout design/API/identity security | KEEP; cross-reference untuk design choices, jangan duplikasi decision authority. |
| `docs/implementation/frontend-integration-specification.md` | Public/Admin frontend behavior, API/session/media/checkout acceptance; owner Frontend | C untuk integration requirements; frontend source NOT VERIFIED; overlap admin identity spec/UI architecture | KEEP. Link masuk tersedia via nav; jangan klaim implementasi frontend. |
| `docs/implementation/documentation-and-test-traceability.md` | Requirement→rule→invariant→test→file→execution evidence map; owner Testing/Docs | C requirement-level traceability; overlap backend data traceability | KEEP, tetapkan distinct scope: cross-document requirements vs model/use-case data mapping. |
| `docs/implementation/departure-crew-roster-specification.md` | SG-004 roster API/persistence/UI/acceptance; owner Operations/Crew | C untuk roster capability; overlap API Operations, team profile and operational model | KEEP; Team Directory distinction must remain explicit. |
| `docs/implementation/cms-media-purpose-isolation-design.md` | SG-008 purpose/visibility/domain isolation design and rationale; owner Media/Architecture | C untuk media isolation design; partial overlap runtime spec, API, schema DDL, provisioning | KEEP as frozen design; later remove only superseded historical baseline copies after retaining rationale and migration provenance. |
| `docs/implementation/media-runtime-implementation-specification.md` | Media lifecycle/security/API/acceptance runtime contract; owner Media/Backend/Security | C runtime behavior; large appendices overlap provisioning and media plan | SPLIT candidate only if Target Architecture confirms: keep runtime invariants/acceptance together, move environment-specific steps to provisioning/runbook; preserve owner/lock/security controls. |
| `docs/implementation/media-runtime-implementation-plan.md` | Sequencing and implementation state for SG-008 PR; owner Media/Engineering | H/S; overlap readiness matrix and runtime spec; PR-specific | SPLIT/MOVE candidate: stable architecture requirements stay in runtime/design docs; PR/task/status history to progress checklist. Do not port/merge PR as part of docs consolidation. |
| `docs/implementation/schema-design-reconciliation-identity-and-roster.md` | Reconciliation results for identity/roster/integrity; owner Database/Identity | S/H; overlap domain DDL, client brief, schema gap blueprint | KEEP temporarily; after crosswalk, move dated completion/progress to checklist and retain unresolved reusable identity requirement in canonical domain/security source. Risk of losing identity-neutral core requirement. |
| `docs/implementation/schema-gap-resolution-blueprint.md` | SG gap decisions, schema mapping, migration DAG and many dated updates; owner Database/Architecture | S/H, mixed design and progress; overlap logical/data dictionary/DDL/readiness | SPLIT candidate: preserve current gap decisions/dependency graph as a concise reference; move dated PR history/status to progress checklist; promote actual domain rules to domain/API canonical source only after crosswalk. High risk of losing migration rationale. |
| `docs/implementation/v1-implementation-workplan.md` | Workstream sequence, implementation scope and status; owner Engineering | S/H; overlaps readiness plan/matrix and progress | SPLIT/MOVE candidate: keep durable sequencing principles/dependencies; move completion/progress chronology to checklist. Do not remove existing order rationale before Module Breakdown approval. |
| `docs/implementation/README.md` | Implementation documentation index, source hierarchy and gates; owner Documentation/Backend | S navigation/supporting; overlaps docs README | KEEP; later align index to canonical architecture and add planning/checklist as approved. |

### 4.7 Audit & Reference — 8 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/audits/README.md` | Audit index, limits and decision authority; owner Audit/Docs | S; links audit reports, decision register | KEEP; audit evidence index, not a decision source. |
| `docs/audits/cms-publication-versioning-media-audit.md` | CMS/media publication lifecycle findings; owner Audit/CMS | H/S; overlaps CMS/Media design and runtime | KEEP as provenance; consolidate only repeated current contract, retaining finding IDs and closure evidence. |
| `docs/audits/departure-trip-execution-lifecycle-audit.md` | Scheduling/capacity/TripExecution/crew findings and addenda; owner Audit/Operations | H/S; overlaps domain transactions/API/operational model | KEEP as audit record. Dated addenda must not be mistaken for current canonical spec. |
| `docs/audits/finance-outbox-reconciliation-audit.md` | Money facts, reconciliation, Outbox and finance archive cross-audits; owner Audit/Finance | H/S; significant overlap across finance API/runtime/transaction docs | KEEP; preserve accepted evidence/rationale and source IDs even if normative rules are cross-referenced later. |
| `docs/audits/identity-access-audit-trail.md` | Identity/security/PII/privacy findings; owner Audit/Security | H/S; overlaps identity specs and accepted security gaps | KEEP; not a substitute for missing standalone threat/incident/privacy docs. |
| `docs/audits/private-trip-request-offer-lifecycle-audit.md` | Private Trip schema/race/closure findings; owner Audit/Booking | H/S; overlaps API, business and transaction specs | KEEP; preserve race and closure audit provenance. |
| `docs/reference-research/tiga-dewa-adventure-analysis.md` | Source research and observed competitor/public website patterns; owner Product Research | R; no incoming Markdown link detected | KEEP + link from product/reference index if still used. Orphan candidate is navigational; archive only after confirming no design rationale depends on it. |
| `docs/website/public-website-information-architecture.md` | Sitemap/URL/SEO and frontend IA; owner Product/Frontend | S; no incoming Markdown link detected; overlaps frontend integration | KEEP + add cross-reference from frontend/navigation index. It contains URL structure distinct from API behavior. |

### 4.8 Operasional & Runtime — 5 content documents

| Path | Purpose, scope, ownership | Canonical status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `docs/implementation/refund-payout-exception-runtime-specification.md` | M3B2 exception state/API/proof acceptance; owner Payment/Finance | C untuk exception runtime; overlap payment API/Media | KEEP; payment behavior vs media adapter remains split. |
| `docs/operations/backup-and-recovery-v1.md` | Backup/restore/quarantine policy and procedures; owner Operations/Security | C operations recovery; overlap deployment architecture/readiness | KEEP. Pastikan prosedur actual vs target dibedakan jelas dan hasil restore evidence tidak direduplikasi. |
| `docs/operations/finance-reconciliation-importer.md` | Importer invocation, trust boundary, workload, input/idempotency; owner Finance Operations | C untuk importer SOP; overlap Finance API/architecture | KEEP; operational command details belong here, source invariant remains in API/transaction. |
| `docs/operations/local-filesystem-media-storage.md` | Local filesystem configuration, upload/private read/scan/cleanup/variants; owner Media Operations | C untuk adapter local procedure; partial overlap media provisioning/runtime spec | KEEP; environment-specific operating procedure should not be copied into architecture. |
| `docs/operations/media-runtime-provisioning.md` | DB capabilities, worker/storage/scanner/reverse proxy provisioning; owner Media Operations/DBA | C provisioning; overlap local filesystem/operational readiness | KEEP; later separate generic requirements from exact local adapter runbook only if needed. |

### 4.9 Dokumen administratif di luar 66

| Path | Purpose, scope, ownership | Status / overlap | Rekomendasi; alasan dan risiko |
|---|---|---|---|
| `README.md` | Repository overview, docs entry, local dev, status dashboard; owner Repository/Engineering | S/admin; partial overlap docs README and readiness matrix; contains active status conflict | REWRITE candidate only after final structure/status approved. Correct sign-off status and link current planning/assessment then; risk P1 if stale dashboard keeps directing users to obsolete gate. No edit now. |
| `docs/README.md` | Main docs navigation, principles and source list; owner Documentation | S/admin; overlaps README and implementation/domain indexes | KEEP; after target architecture simplify navigation, preserving all paths and source authority. |
| `docs/documentation-audit-register.md` | Inventory, audit status/hierarchy and accumulated dated audit/reconciliation record; owner Docs Audit | C for audit status/inventory; H for dated records; very large (1,987 lines), overlaps progress logs and current decision/status docs | SPLIT/MOVE candidate: keep inventory, status and audit governance; migrate only progress chronology to future checklist; retain audit findings/provenance. High risk: register’s history explains evidence and past supersession. |
| `docs/implementation/implementation-readiness-planning.md` | Approved readiness assessment/dependency planning; owner Engineering/Release | C for readiness assessment, S for future module planning; contains 16 workstreams and future stages | KEEP. Link from docs navigation only after architecture step approves index changes; do not turn into progress checklist. |

## 5. Assessment per document group

| Kelompok | Temuan fungsi/ownership dan overlap | Status konsolidasi |
|---|---|---|
| Product & Requirements | Vision owns product purpose; feature scope owns V1 boundary. Decision register owns client-specific confirmed rules. Similar summaries are useful if subordinate. | Struktur layak dipertahankan; tautan hierarchy perlu eksplisit. |
| Business | Decision register and workflow have distinct authority; schema gap brief repeats confirmed decisions but carries rationale/context. | Brief is strongest merge candidate; crosswalk all unique decision/rationale before archive. |
| Domain & Data | Model, logical schema, dictionary, DDL, lifecycle, transaction and audit are separate abstraction/evidence layers. Readiness and schema audit add operational proof. | No blanket merge; clarify source boundaries and reduce copy/paste statuses. |
| API & Contracts | Index, requirements, detailed domain contracts and auth contract overlap at summary level by intent. | Retain index + domain contract owners; remove duplicate endpoint detail only in a later approved execution. |
| Architecture | System/module architecture, deployment isolation, public/Admin boundary, technology and quality strategy have distinct concerns. | Keep. Connect decision records and dated status to evidence SHA. |
| Backend Implementation | Blueprint/use case/integration/auth/data traceability/testing/runtime specs/readiness/workplan serve different implementation questions; status/history is scattered. | Keep contracts; split/move only dated progress and redundant status summaries after checklist exists. |
| Frontend | Frontend integration/admin identity/Team profile/website IA are requirements and information architecture; no frontend source was assessed as present. | Keep specifications. UI implementation status remains NOT VERIFIED; make ownership/repo prerequisite explicit in navigation. |
| Security & Privacy | Auth API, implementation security, authorization matrix, restricted evidence and audits are complementary layers. Three standalone documents remain absent per sign-off. | Keep owner-specific docs; do not fabricate standalone threat/incident/privacy content in consolidation. |
| Testing & Quality | Engineering strategy owns general quality gates; backend testing owns scenario/layer acceptance; traceability docs map requirements to evidence. | Keep distinct responsibilities; define requirement traceability vs data traceability. |
| Operations & Deployment | Deployment architecture, readiness contract, backup/recovery, media provisioning/storage and importer SOP overlap deployment facts but have different owners. | Keep; distinguish target contract from executable/current SOP and environment-specific evidence. |
| Audit & Reference | Audit reports preserve findings/evidence; reference research and website IA supply supporting context. | Keep with source/date/status, add navigational links for orphan candidates. |

## 6. True Duplicate Register

| ID | Dokumen | Klasifikasi | Keputusan assessment |
|---|---|---|---|
| — | Tidak ada true duplicate substantif yang dapat dibuktikan dari pemeriksaan ini. | TRUE DUPLICATE: 0 | Tidak merekomendasikan penghapusan/merge otomatis. Kemiripan ringkasan status, keputusan, atau kata kunci sendiri tidak cukup untuk menyatakan duplikasi. |

## 7. Partial Overlap Register

| ID | Dokumen terkait | Overlap dan ownership yang disarankan | Risiko konsolidasi / prioritas |
|---|---|---|---|
| PO-01 | `product-vision-and-requirements.md` ↔ `v1-feature-scope.md` ↔ `client-decisions-and-open-items.md` | Vision=tujuan; scope=batas V1; decision register=aturan NUN terkonfirmasi | Merge dapat menghapus pemisahan Core reusable vs client policy. P2 |
| PO-02 | `business-workflows.md` ↔ API contracts ↔ `backend-use-case-catalog.md` | Workflow=journey; API=transport; use case=application invariant | Intentional cross-reference; jangan menggabungkan. P2 |
| PO-03 | `domain-model-and-data-ownership.md` ↔ logical schema ↔ Data Dictionary ↔ DDL | Konseptual → logis → field → physical constraints | Batas perlu dipertahankan; cross-reference field/entity IDs. P1 jika field atau invariant tersalin lalu divergen. |
| PO-04 | `transaction-and-state-boundaries.md` ↔ `transaction-specifications.md` ↔ audit reports | Ringkasan boundary vs urutan atomik vs provenance findings | Pertahankan ringkasan dan detail; hindari menyalin sequence panjang ke matrix. P2 |
| PO-05 | `api-contracts-v1.md` ↔ API detailed contracts ↔ `api-and-integration-requirements.md` | Index/conventions vs domain endpoints vs nonfunctional/consumer needs | Keep; kurangi endpoint tables duplikat setelah crosswalk. P1 |
| PO-06 | `backend-data-traceability.md` ↔ `documentation-and-test-traceability.md` ↔ `backend-testing-specification.md` | Data/use-case mapping vs requirement evidence chain vs test acceptance catalog | Tetapkan identifier/link convention; jangan melebur test scenario dan runtime data map. P1 |
| PO-07 | `backend-system-architecture.md` ↔ module blueprint ↔ integration contracts | Sistem/module principles vs module work ownership vs executable port pattern | Intentional; satu sumber tiap keputusan. P2 |
| PO-08 | `implementation-readiness-matrix.md` ↔ `v1-implementation-workplan.md` ↔ readiness planning | Snapshot readiness vs sequence plan vs cross-workstream prerequisites/risks | Status/progress berulang; matrix current-state vs plan future order perlu batas. P1 |
| PO-09 | `schema-gap-resolution-blueprint.md` ↔ `schema-design-reconciliation-identity-and-roster.md` ↔ domain schema docs | Reconciliation details vs gap rollup vs canonical field/DDL semantics | Pindahkan aturan hanya setelah exact field/decision crosswalk; sebagian historical. P1 |
| PO-10 | CMS runtime spec ↔ Team Profile spec ↔ CMS/Catalog/Scheduling API | CMS engine vs Team Directory capability vs wire API | Distinct scope; publication/media status copies need canonical runtime link. P2 |
| PO-11 | CMS Media purpose design ↔ Media runtime spec/plan ↔ local storage/provisioning docs ↔ CMS API | Design invariants vs runtime acceptance vs PR progress vs environment procedure vs wire contract | Largest technical overlap. Keep boundary by layer; no giant merge. P1 |
| PO-12 | Authentication API ↔ identity security spec ↔ admin identity frontend spec ↔ identity audit ↔ authorization matrix | Contract, control implementation, UI, findings, permission mapping | Cross-reference controls and runtime status; do not make UI spec security authority. P1 |
| PO-13 | deployment/data isolation ↔ operational readiness ↔ backup/recovery | Deployment boundary vs operational contract vs recovery procedure | Distinct layers; repeated target statements should link to owning runbook. P2 |
| PO-14 | README root ↔ docs README ↔ register ↔ readiness matrix | Dashboard/navigation/status summaries | Status conflict and repeated counts. Keep concise dashboards; point to register/sign-off and readiness owner. P1 |
| PO-15 | audit reports ↔ canonical domain/API/security/finance docs | Audit evidence often repeats active invariants to make findings understandable | Preserve audit context and IDs; normative values should link to canonical source. P2 |
| PO-16 | `business/nun-schema-gap-decision-brief.md` ↔ decision register ↔ schema gap blueprint | Confirmed participant, KTP, PRE_TRIP, roster and identity-neutral rules | Crosswalk unique rationale before merging/archiving. P1 |

## 8. Conflicting Information Register

| ID | Dokumen/lokasi | Informasi yang bertentangan | Otoritas/bukti | Risiko dan rekomendasi |
|---|---|---|---|---|
| CI-01 | Root `README.md`, bagian “Status Docs-First” dan “Gate saat ini” | Menyatakan “Belum ada Docs-First global sign-off” / “belum mendapat sign-off global”. Final sign-off 16 Desember 2026 yang disetujui berstatus **PASS WITH ACCEPTED GAPS**. | Hasil Final Docs-First Sign-off dan register top-level/status 16 Desember adalah hasil terkini; README merupakan ringkasan administratif. | Konflik status aktif P1: pembaca dapat mengira tahap sign-off belum selesai. Catat untuk pembaruan README pada tahap yang berwenang; jangan edit sekarang. |
| CI-02 | `docs/documentation-audit-register.md` checkpoint bertanggal 15 Desember (bagian “Final Readiness Audit Docs-First”) dan `implementation-readiness-matrix.md` snapshot 10 Desember | Teks menyebut sign-off belum diberikan/terbuka. | Judul/tanggal menunjukkan snapshot historis sebelum hasil final 16 Desember. | Bukan konflik keputusan aktif, tetapi historical status harus tetap berlabel tanggal dan nantinya ditautkan ke outcome final. Jangan menghapus sejarah. P2. |
| CI-03 | Dokumen keputusan/kontrak antar kelompok | Tidak ditemukan konflik baru yang memaksa perubahan keputusan DP 50%, Midtrans target, KTP/NIK, participant/attendance, Private Trip closure, Team Directory/Crew separation, atau isolasi deployment dalam pemeriksaan konsolidasi ini. | Client Decision Register dan sign-off baseline; kontrak domain/API yang relevan. | Tidak ada keputusan baru untuk diselesaikan. Pemastian detail tetap melalui sumber kanonis pada tahap integrity audit. |

## 9. Historical & Orphan Document Register

### Historical / progress-bearing content

| ID | Lokasi | Jenis dan perlakuan |
|---|---|---|
| H-01 | `docs/documentation-audit-register.md` dari checkpoint bertanggal 9–16 Desember | Menyimpan temuan, status audit, validasi, dan keputusan supersession. Pertahankan riwayat; jangan hapus hanya karena status lama. Riwayat progres terpilih dapat diringkas/dipindah ke checklist kelak dengan pointer balik. |
| H-02 | `docs/implementation/implementation-readiness-matrix.md` addenda bernomor/tanggal | Mengandung current readiness sekaligus snapshot historis PR/schema/CI. Pertahankan bukti SHA/PR; kandidat pemisahan status berjalan vs log progres. |
| H-03 | `docs/implementation/schema-gap-resolution-blueprint.md` dan `schema-design-reconciliation-identity-and-roster.md` | Menyimpan rationale dan rangkaian keputusan schema yang beberapa itemnya sudah diterapkan. Jangan archive sebelum rationale yang tetap berlaku dan batas `main`/PR/target dipindah/ditautkan. |
| H-04 | `docs/implementation/media-runtime-implementation-plan.md` | Progress/status spesifik PR #137 bercampur urutan dan desain runtime. Kandidat progress checklist; pertahankan desain/acceptance unik dan branch provenance. |
| H-05 | Lima dokumen `docs/audits/*-audit.md` dan `docs/audits/README.md` | Rekam temuan historis, keputusan rekonsiliasi dan evidence references. Bukan dokumen usang hanya karena memiliki addenda tanggal. Keep sebagai audit trail. |
| H-06 | `docs/business/nun-schema-gap-decision-brief.md` | Brief keputusan lama dengan overlap kuat; crosswalk dahulu, lalu merge/archive candidate. |
| H-07 | `docs/reference-research/tiga-dewa-adventure-analysis.md` | Historical research/reference eksternal; bukan requirement atau canonical NUN decision. Keep selama masih memberi rationale; beri link masuk atau evaluasi nilai pada target architecture. |

### Orphan candidates dari incoming Markdown links

Pemeriksaan menemukan nol target relatif yang hilang. Tidak ditemukan incoming Markdown link untuk `docs/website/public-website-information-architecture.md`, `docs/reference-research/tiga-dewa-adventure-analysis.md`, dan `docs/domain/README.md`; ketiganya kandidat orphan navigasi, bukan otomatis tidak relevan. `README.md`, `docs/README.md`, readiness planning dan assessment ini dikecualikan dari orphan karena merupakan entry/admin/planning docs. Link masuk `docs/domain/README.md` mungkin tersampaikan lewat directory navigation, tetapi tidak tertangkap sebagai link file langsung. Target Architecture perlu menentukan navigasi yang jelas.

## 10. Canonical Source Candidates

Kandidat ini bukan keputusan final; ditetapkan pada Target Documentation Architecture.

| Domain/topik | Kandidat owner/canonical | Dokumen supporting yang perlu merujuk |
|---|---|---|
| Product vision/requirements | `docs/product/product-vision-and-requirements.md` | Feature scope, business decisions, workflows |
| V1 product scope | `docs/product/v1-feature-scope.md` | API/implementation specs untuk status kemampuan |
| Keputusan bisnis NUN | `docs/business/client-decisions-and-open-items.md` | Brief schema gap (hingga crosswalk/merge), workflow, API, domain |
| Business process | `docs/business/business-workflows.md` untuk process map; bukan rule authority | Product/decision/domain/API owners |
| Domain/data ownership | `docs/domain/domain-model-and-data-ownership.md` | Use cases, logical schema |
| Lifecycle/transaksi | `docs/domain/status-lifecycle-catalog.md` dan `transaction-specifications.md` | API/use case/audit merujuk IDs/sections |
| Schema | Logical schema + Data Dictionary + DDL Design untuk masing-masing level; `prisma-schema-implementation-status.md` untuk implemented baseline pada SHA | Schema DDL audit dan readiness untuk evidence |
| API | `api-contracts-v1.md` sebagai index/conventions; tiga detail contract + auth sebagai owner domain | Requirements dan frontend docs merujuk endpoint/version |
| Architecture | `backend-system-architecture.md`; deployment isolation dan public/Admin architecture untuk subdomain | Module blueprint, integration contracts, ops |
| CMS/Media | CMS runtime spec untuk CMS runtime; media isolation design untuk invariants; media runtime spec untuk acceptance | API, provisioning, local storage runbook sebagai supporting |
| Security | Auth API contract untuk transport auth; identity security spec untuk implementation controls; auth matrix untuk permission; restricted evidence contract untuk PII boundary | Audit identity sebagai evidence, bukan satu security mega-doc |
| Testing/traceability | `backend-testing-specification.md` untuk acceptance/test strategy; `documentation-and-test-traceability.md` untuk requirement evidence chain | `backend-data-traceability.md` untuk data/use case mapping; quality strategy untuk umum |
| Frontend | `frontend-integration-specification.md` untuk cross-surface integration; Admin identity spec dan Website IA sebagai supporting | Frontend repo belum diverifikasi; tidak ada source/UI canonical |
| Operations | Operational readiness contract; Backup/Recovery, importer, media provisioning/storage sebagai prosedur bertopik | Deployment architecture untuk boundary; actual evidence tetap environment owner |
| Audit/inventory | `documentation-audit-register.md` untuk inventory/status audit; audit reports untuk findings | README sebagai dashboard saja |
| Implementation progress | Target `docs/implementation/implementation-progress-checklist.md` belum dibuat | Hanya setelah Module Breakdown/Progress Migration disetujui; desain/spec tidak menjadi progress log |

## 11. Proposed Keep/Merge/Split/Move/Archive Register

Semua item tindakan berikut memerlukan persetujuan sebelum eksekusi. `KEEP` adalah rekomendasi default; total register: 70 baseline documents, 63 KEEP, 1 MERGE candidate, 5 SPLIT candidates, 0 MOVE whole-file, 0 ARCHIVE standalone, 1 REWRITE candidate. Satu dokumen tidak dihitung dua kali; MERGE candidate mencakup archive sumber hanya setelah merge diverifikasi.

| ID | Rekomendasi | Source | Target/canonical candidate | Informasi yang wajib dipertahankan | Redundant/yang dapat dikurangi | Cross-reference dan verifikasi pasca perubahan | Risiko/dependency |
|---|---|---|---|---|---|---|---|
| CR-01 | MERGE candidate | `business/nun-schema-gap-decision-brief.md` | `business/client-decisions-and-open-items.md`; aturan schema-level ke domain owner yang tepat | WNI/NUN vs reusable core, usia, gender, no KTP upload, PRE_TRIP/roster, rationale keputusan dan tanggal | Salinan keputusan yang sudah identik di decision register | Crosswalk setiap bullet; perbarui incoming links; cek API/schema/test references dan history attribution | P1; perlu validasi Business/Domain. Archive sumber hanya sesudah semua unique information dan citations dipertahankan. |
| CR-02 | SPLIT | `implementation/implementation-readiness-matrix.md` | Current readiness tetap di matrix; progression ke future progress checklist | Exact SHA/main/PR distinctions, acceptance gates, current unresolved risks, source links | Dated PR/CI progress chronology yang sudah digantikan | Audit matrix readers, links, milestone evidence; verify no checklist falsely says feature done | P1; checklist belum ada; split baru pada tahap progress migration. |
| CR-03 | SPLIT | `implementation/schema-gap-resolution-blueprint.md` | Gap/design summary tetap; schema canonical docs dan future progress checklist | Migration DAG, design rationale, unresolved target gaps, IDs, status evidence, migration provenance | Repeated current status paragraphs/dated progress | Per requirement/field/PR crosswalk; link all replaced sections; verify source/target status | P1; Database owner review required; never drop migration sequencing rationale. |
| CR-04 | SPLIT | `implementation/media-runtime-implementation-plan.md` | Runtime spec/design + future progress checklist | PR #137-only status, runtime scope, acceptance, non-NUN/provider exclusions, deployment gates | Duplicated current API/runtime state | Trace PR files/IDs, preserve PR-only labels, verify all media acceptance remains linked | P1; keep separate from PR integration decision. |
| CR-05 | SPLIT | `documentation-audit-register.md` | Register keeps inventory/status/hierarchy; progress checklist receives only approved progress records | Audit trail, status history, findings, SHA/run evidence, supersession links | Repetitive implementation progress chronology, not audit conclusions | Full link/path/status audit; count docs; map date/PR findings before removal from register | P1; register is audit instrument; no history lost, no status promotion. |
| CR-06 | SPLIT | `implementation/media-runtime-implementation-specification.md` | Runtime invariants/acceptance stay; environment procedures may remain in `operations/media-runtime-provisioning.md` / local storage doc | Security/lifecycle/ownership/retention/finance evidence gates and acceptance | Repeated environment variables/provisioning steps only if fully covered in owner runbook | Verify crosslinks for every environment gate; acceptance criteria remain runnable | P2; only if clear readability gain; risk of separating security rule from operational control. |
| CR-07 | REWRITE candidate | Root `README.md` | Same dashboard; source links to register, sign-off, readiness and approved docs navigation | Product summary, baseline SHA with date, status of sign-off, main vs PR distinction, runtime/production caveat, developer setup | Stale “no global sign-off” and repeated unsourced progress | Verify every status against current approved docs and exact SHA; add link to new assessment at appropriate time | P1; administrative dashboard conflict, but update only when user authorizes source edits/target nav. |
| CR-08 | KEEP (no action) | All remaining 63 baseline files | Existing owners in §4/§10 | Entire unique business/technical/evidence content | Only repeated summaries, handled by PO register later | During execution use a per-file crosswalk and link checker | No merge/split/archive action proposed now; file-specific change has risk of loss. |

**Rekomendasi file-level terhitung:** 63 KEEP, 1 MERGE, 5 SPLIT (readiness matrix, schema-gap blueprint, media plan, audit register, media runtime spec), 0 MOVE, 0 ARCHIVE standalone, 1 REWRITE. Jumlah = 70. Archive hanya langkah akhir setelah CR-01 selesai dan bukti crosswalk lolos, bukan rekomendasi menghapus file sekarang.

## 12. Documentation Progress Separation Assessment

Catatan progres/status tersebar terutama pada:

- `docs/documentation-audit-register.md`: inventory/status aktif dan checkpoint audit historis.
- `docs/implementation/implementation-readiness-matrix.md`: readiness snapshot serta banyak PR/schema/CI addenda.
- `docs/implementation/schema-gap-resolution-blueprint.md`: keputusan/gap schema bercampur riwayat migrasi/PR dan status implementasi.
- `docs/implementation/v1-implementation-workplan.md`: urutan kerja dan status batch terdahulu.
- `docs/implementation/media-runtime-implementation-plan.md`: status implementasi yang spesifik PR #137 serta urutan/gate.
- Audit `docs/audits/*`: hasil temuan, resolution history dan referensi acceptance.
- `README.md`, `docs/README.md`, `implementation/README.md`: ringkasan dan navigation yang dapat menua.
- `implementation-readiness-planning.md`: assessment snapshot, dependency dan rekomendasi; bukan progress checklist.

Informasi untuk dipindahkan pada tahap progress migration kelak: modul/workstream, status terhadap SHA, PR/commit, test/CI run evidence, unresolved work, dependency, gate dan tanggal verifikasi. Pertahankan keputusan/rationale, API/domain/security contract, test scenario/acceptance, migration rationale, audit finding ID dan provenance pada canonical/supporting documents. Jangan memindahkan requirement menjadi checklist yang menghilangkan detail atau mengganti desain dengan status.

Target `docs/implementation/implementation-progress-checklist.md` **belum dibuat** dan tidak dibuat pada assessment ini. Rekomendasi pemindahan tidak mulai sebelum Module Breakdown dan progress migration mendapat persetujuan.

## 13. Cross-Reference Issues

Pemeriksaan lokal atas 70 baseline Markdown files menemukan **0 broken relative Markdown file links**. Anchor fragments dan tautan eksternal tidak diverifikasi terhadap browser/source remote.

| ID | Issue | Path/relasi | Tindak lanjut yang direkomendasikan |
|---|---|---|---|
| XR-01 | Root README belum merujuk hasil sign-off 16 Desember; teks status berlawanan dengan register/planning | `README.md` ↔ `docs/documentation-audit-register.md` / sign-off | Perbarui dashboard setelah assessment dan struktur final disetujui. |
| XR-02 | Website IA dan research analysis tidak memiliki incoming Markdown link | `docs/website/public-website-information-architecture.md`; `docs/reference-research/tiga-dewa-adventure-analysis.md` | Tambahkan link dari product/frontend/reference index jika masih digunakan; jangan pindah/hapus sebelum owner menyatakan tidak relevan. |
| XR-03 | `docs/domain/README.md` tidak memiliki incoming direct file link meskipun direktori domain dinavigasi | `docs/domain/README.md` ↔ `docs/README.md` | Pilih link eksplisit atau putuskan directory link memadai di target architecture. |
| XR-04 | Current status diulang di readiness matrix, workplan, media plan, root README dan register | Lima lokasi di atas | Tetapkan canonical progress/status dan tanggal/SHA pada tahap architecture; bukan broken links. |
| XR-05 | Historical status 10/15 Desember masih mengatakan sign-off global terbuka, tetapi jelas snapshot bertanggal | register audit dan readiness matrix | Pertahankan sebagai sejarah; tambahkan pointer ke final outcome ketika update dokumen diotorisasi. |

## 14. Risk Register

| ID | Risiko | Prioritas | Dampak | Pencegahan/dependency |
|---|---|---|---|---|
| DR-01 | Menghapus/menggabungkan summary tanpa mempertahankan rationale bisnis dan perbedaan Core reusable vs NUN | P0 | Mengubah atau menghilangkan keputusan | Crosswalk requirement-by-requirement; Business owner sign-off; archive hanya setelah validation. |
| DR-02 | Status `main`, PR #137, target design, staging dan production tercampur saat konsolidasi | P0 | Klaim implementation/prod salah; modul diduplikasi atau gate terlewat | Semua status punya baseline SHA/ref/environment; PR tetap terpisah. |
| DR-03 | Penggabungan API, domain, transaction, test dan business workflow menghilangkan pemilik kontrak | P0 | Implementer menebak policy/transport/invariant | One owner per information type; cross-reference bukan copy. |
| DR-04 | Riwayat audit/progress dihapus saat “membersihkan” dokumen panjang | P1 | Hilang provenance, CI/test evidence, migration rationale dan supersession | Checklist baru + archival map + immutable evidence refs sebelum ekstraksi. |
| DR-05 | Ringkasan status bertentangan seperti README tidak diperbarui | P1 | User/dev mengambil status gate yang salah | Dashboard menjadi summary-only dan link ke source canonical; review tanggal/SHA. |
| DR-06 | Frontend spec dianggap bukti source/UI atau PR #137 dianggap merged | P1 | Perencanaan integrasi salah/duplikasi | Jaga frontend NOT VERIFIED; cek frontend repo/owner; pisahkan PR decision. |
| DR-07 | Security/retention detail hilang saat mengecilkan dokumen | P0 untuk security/destructive retention | Privacy/security boundary atau Legal Hold terlewat | Jangan konsolidasi sebelum threat/incident/privacy gap ditangani melalui proses yang disetujui; preserve retention legal caveats. |
| DR-08 | Perubahan link/rename menyebabkan dokumen audit dan path traceability rusak | P1 | Test/API crosswalk dan evidence kehilangan target | Path mapping, link checker, full inventory compare dan post-consolidation audit. |
| DR-09 | Progress checklist berubah menjadi source keputusan/kontrak kedua | P1 | Dual canonical sources kembali terbentuk | Checklist hanya status/evidence/dependency; link ke owner document; tidak menduplikasi requirement. |
| DR-10 | File unlinked diarsipkan hanya karena dianggap orphan | P2 | Website IA/reference rationale hilang | Minta owner confirmation dan cek incoming references non-Markdown sebelum keputusan archive. |

## 15. Recommended Target Documentation Architecture Principles

1. Satu fakta normatif memiliki satu owner/canonical source; summary menyebut link dan baseline status, bukan salinan lengkap.
2. Pertahankan lapisan berbeda: keputusan bisnis → domain invariant → schema mapping → transaction semantics → API transport → application integration → security control → test acceptance → operations procedure.
3. Pisahkan desain stabil dari implementation status/progress. Progress checklist menyimpan status/evidence/dependency, bukan kontrak.
4. `origin/main`, PR, target design, staging dan production selalu ditandai terpisah dengan SHA/ref/tanggal yang relevan.
5. Audit reports mempertahankan finding ID, evidence, status dan rationale; normative rule merujuk canonical owner.
6. Tidak perlu satu dokumen security mega-file. Auth/API, application security controls, privacy boundary, testing evidence dan incident/operations punya owner berlainan dengan cross-reference yang eksplisit.
7. Frontend documentation tetap contract/requirements sampai repository dan implementation evidence diverifikasi.
8. Keep README/index ringkas. Jangan mengulang seluruh readiness/progress dalam beberapa dashboard.
9. Jangan menghapus informasi historis sebelum crosswalk, preservation check dan user approval.
10. Gunakan naming/structure saat ini kecuali target architecture menunjukkan manfaat nyata; hindari folder baru atau lapisan indeks berlebihan.

## 16. Consolidation Priority & Dependencies

| Prioritas | Item | Dependency | Alasan |
|---|---|---|---|
| P0 | Tidak ada merge/archive langsung yang dinilai aman tanpa crosswalk. Pertahankan semua policy, API/schema/security/financial acceptance. | Assessment approval, Target Documentation Architecture, source owners | Menghindari kehilangan keputusan atau contract. |
| P1 | Putuskan ownership/canonical boundaries untuk status/progress, khususnya readiness matrix, schema-gap blueprint, media plan, register. | Target Documentation Architecture; kemudian checklist harus disetujui/dibuat dalam tahap yang berwenang | Progress tersebar dan ada status README stale. |
| P1 | Crosswalk schema gap brief ke business decision/domain docs; pertimbangkan merge lalu archive sumber. | Business/Domain owner; archive map | Mengurangi duplicate decision summary tanpa kehilangan rationale. |
| P1 | Rekonsiliasi dashboard README terhadap sign-off actual dan main/PR status. | Persetujuan perubahan nav/status; target architecture | Menghilangkan konflik aktif untuk pembaca. |
| P2 | Perjelas CMS/Media/operations boundaries dan overlapping status copies. | Target Architecture; keep PR #137 separate | Banyak dokumen dibutuhkan tetapi ownership per lapisan perlu lebih tegas. |
| P2 | Tambah inbound links ke website IA, reference analysis dan domain index bila masih dipakai. | Documentation navigation owner | Navigasi, bukan konten blocker. |
| P3 | Konsistensi bahasa, heading, metadata/tanggal dan table style. | Sesudah content ownership dikunci | Cosmetic, lakukan terakhir supaya tidak menimbulkan diff berulang. |

Urutan dependency: **assessment approval → Target Documentation Architecture → consolidation execution (hanya tindakan yang disetujui) → integrity audit → module breakdown/progress migration sesuai workflow yang disepakati → final integrity check**. Assessment ini tidak menetapkan jadwal atau memberi izin perubahan dokumen sumber.

## 17. Items Requiring User Decision

Keputusan yang harus diminta sebelum eksekusi konsolidasi:

1. Persetujuan terhadap assessment dan calon merge/split/rewrite, terutama business brief, readiness/status history, schema-gap blueprint, media plan dan README status.
2. Apakah audit/reconciliation documents dipertahankan sebagai history terpisah (rekomendasi: ya) atau sebagian findings yang sudah selesai cukup menjadi cross-reference dengan audit record tetap tersimpan.
3. Apakah website IA dan competitor research masih digunakan; bila ya, dokumen index mana yang menjadi pintu masuk.
4. Kapan checklist progres boleh dibuat/dimigrasikan menurut urutan Docs-First yang disetujui. Checklist tidak dibuat pada assessment ini.
5. PR #137 tetap keputusan integrasi terpisah. Assessment dokumentasi ini tidak menerima, menolak, merge, atau port PR tersebut.

Tidak ada keputusan bisnis/arsitektur baru yang diperlukan dari assessment. Frontend tetap **NOT VERIFIED** sampai repository dan owner aktual diperiksa; tidak ada lokasi repository yang diasumsikan.

## 18. Final Assessment & Next Stage Recommendation

Assessment menemukan dokumentasi yang luas namun memiliki cukup banyak partial overlap dan pencatatan progres tersebar. **Tidak ada true duplicate substantif yang terbukti; ada 16 kelompok partial overlap, satu konflik status aktif di root README, beberapa snapshot historis yang jelas bertanggal, dan tiga orphan candidate navigasi.** Canonical candidates tersedia per domain dan layer tanpa perlu membangun struktur dokumentasi baru yang kompleks.

Rekomendasi tahap berikutnya adalah **Target Documentation Architecture**, setelah user meninjau dan menyetujui assessment ini. Tahap tersebut harus menentukan batas canonical/supporting/history, cara mengatasi CR-01..CR-07 dan conflict CI-01, serta aturan cross-reference. Jangan mulai consolidation execution, membuat checklist progres, memperbarui README, mengubah dokumen sumber, menilai/merge PR #137, atau memulai implementasi sampai tahap terkait disetujui secara eksplisit.
