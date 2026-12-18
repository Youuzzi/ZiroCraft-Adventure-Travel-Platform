# Target Documentation Architecture & Consolidation Design

> **Status sumber:** dokumen target struktur yang dipulihkan dari `main` untuk provenance dan verifikasi crosswalk. Peta navigasi terkini berada pada [Peta Dokumentasi](../README.md); status progres implementasi hanya berada pada [T — Implementation Progress](./ImplementationProgress.md). Snapshot/angka historis di dokumen ini tidak menggantikan kondisi branch terkini.








> Status: arsitektur target disetujui user sebagai dasar Documentation Consolidation Execution pada 16 Desember 2026. Persetujuan eksekusi tidak mencakup penghapusan empat sumber pada AC-REM; penghapusan tersebut menunggu persetujuan eksplisit terpisah. Isi dan provenance rancangan dipertahankan.







## 1. Executive Summary







Repository memiliki **71 file Markdown aktual** saat preflight. Enam puluh enam merupakan content documents pada audit register; sisanya adalah tiga dokumen administratif (`README.md`, `docs/README.md`, register sudah termasuk di hitungan administratif), readiness planning, dan consolidation assessment. Perhitungan tepat: 66 registered content + 3 administrative (root README, docs README, audit register) + 2 planning/evidence (readiness planning dan consolidation assessment) = **71**. Semua file masuk pemetaan §6.







Target arsitektur merekomendasikan **50 dokumen final**, direkonsiliasi sebagai: 47 source-derived documents, satu dokumen baru untuk status implementasi schema, satu checklist progres yang dibuat pada tahap mendatang, dan satu dokumen target architecture/provenance ini. Setiap path dihitung tepat satu kali pada §4. Dibanding 71 source documents pada baseline, jumlah target bersih 21 lebih sedikit; target tetap mempertahankan lima audit findings dan artefak provenance.







Rekomendasi per disposition sumber (jumlah tepat 71): 38 KEEP AS CANONICAL, 1 KEEP AS SUPPORTING, 6 KEEP AS HISTORICAL, 14 MERGE INTO, 6 SPLIT INTO, 2 REWRITE INTO, dan 4 REMOVE AFTER VERIFIED MIGRATION. Semua penghapusan bersyarat pada crosswalk, penerimaan konten, link validation, serta persetujuan. Tidak ada rekomendasi yang dijalankan sekarang.







Sumber normatif akan dipisah menurut tanggung jawab: keputusan bisnis; workflow; model/lifecycle; schema logical/field/DDL; schema evidence; API; architecture; backend contracts; frontend requirements; security; testing; operations. Status implementasi hanya ada di readiness snapshot/progress checklist dan selalu menyebut `origin/main`, PR, target, environment, serta bukti secara terpisah.







## 2. Existing Documentation Assessment







### 2.1 Baseline aktual







| Item | Hasil preflight |



|---|---|



| Root | `C:/Users/HP/Documents/ZiroCraft-Adventure-Travel-Platform` |



| Branch / HEAD | `docs/full-audit-finalization` / `1e3beda2e99f022da22f2becea964529cd656029` |



| Upstream | Tidak dikonfigurasi |



| `origin/main` | `0845c0eb2359f99bc289b1cbee798f85748bb57d` |



| Ref PR #137 | `origin/feat/sg008-media-runtime-rush-main`, commit `1e3beda2e99f022da22f2becea964529cd656029` |



| Tracked changes sebelum tugas | 36 Markdown files; 376 insertions / 162 deletions relatif HEAD |



| Untracked sebelum tugas | 4 direktori Rush, `implementation-readiness-planning.md`, `documentation-consolidation-assessment.md` |



| Markdown aktual sebelum file ini | 71 |







Empat direktori Rush ada dan dipertahankan: `apps/api/.rush/`, `apps/api/rush-logs/`, `packages/database/.rush/`, `packages/database/rush-logs/`. Tracked changes dan untracked files yang telah ada tidak dianggap sebagai perubahan tugas ini.







### 2.2 Kesimpulan assessment sumber







Assessment sebelumnya menemukan nol true duplicate substantif terbukti, 16 kelompok partial overlap, satu konflik status aktif di root README, tujuh kelompok history/progress-bearing, dan tiga orphan candidate navigasi. Pemeriksaan saat ini mempertahankan hasil itu sebagai baseline. Source documents tetap memiliki nilai informasi; jumlah file dikurangi melalui penggabungan tanggung jawab yang sama, bukan penghapusan berdasarkan umur atau ukuran.







Konflik README yang ditemukan pada baseline assessment telah diperbaiki dalam execution: root `README.md`, `docs/README.md`, dan preamble register kini menyatakan **PASS WITH ACCEPTED GAPS** per 16 Desember 2026. Snapshot register/readiness matrix yang menyebut sign-off belum ada tetap dipertahankan sebagai catatan pada tanggal checkpoint-nya dan tidak menggantikan hasil final.







Frontend tetap **NOT VERIFIED** sampai repository frontend dan ownership aktual diperiksa. Ref PR #137 tetap terpisah dari `origin/main`; perencanaan ini tidak menyatakan PR sudah merged/aman diintegrasikan. Keberadaan schema, file, test source, atau spesifikasi bukan bukti runtime/environment.







### 2.3 Prinsip reduksi







- Gabungkan ringkasan atau informasi yang memiliki owner dokumentasi sama.



- Pertahankan dokumen terpisah untuk business/API/domain/DDL/security/testing/operations ketika tanggung jawabnya berbeda.



- Kurangi indeks direktori yang berulang melalui satu `docs/README.md` dan root README ringkas.



- Pisahkan status task dari desain stabil; simpan status implementasi pusat dalam checklist progres setelah tahap yang disetujui.



- Audit reports dan approval artifacts dipertahankan sebagai history/provenance, bukan diserap ke checklist.







## 3. Target Folder Architecture







Pertahankan folder yang ada; jangan menambah lapisan folder kecuali tahap eksekusi membuktikan ada kebutuhan. Target memakai folder existing berikut:







```text



README.md



docs/



  README.md



  documentation-audit-register.md



  product/



    product-vision-and-requirements.md



  business/



    client-decisions-and-open-items.md



    business-workflows.md



  domain/



    domain-model-and-data-ownership.md



    transaction-specifications.md



    postgresql-logical-schema.md



    postgresql-data-dictionary.md



    postgresql-ddl-design.md



    schema-implementation-status-and-readiness.md



  api/



    api-contracts-v1.md



    api-contracts-booking-payment-v1.md



    api-contracts-cms-catalog-scheduling-v1.md



    api-contracts-operations-finance-outbox-v1.md



    authentication-and-authorization.md



  architecture/



    backend-system-architecture.md



    deployment-and-data-isolation.md



    engineering-quality-strategy.md



    technology-selection.md



  implementation/



    backend-module-implementation-blueprint.md



    backend-module-integration-contracts.md



    backend-use-case-catalog.md



    backend-authorization-matrix.md



    backend-data-traceability.md



    backend-testing-specification.md



    implementation-readiness-planning.md



    ImplementationProgress.md       # tracker progres pusat (dibuat pada tahap Checklist Design)



    operational-readiness-specification.md



    cms-runtime-implementation-specification.md



    identity-security-implementation-specification.md



    frontend-integration-specification.md



    booking-public-checkout-design.md



    booking-runtime-implementation-specification.md



    departure-crew-roster-specification.md



    cms-media-purpose-isolation-design.md



    media-runtime-implementation-specification.md



    refund-payout-exception-runtime-specification.md



    documentation-consolidation-assessment.md



    target-documentation-architecture.md



  operations/



    backup-and-recovery-v1.md



    finance-reconciliation-importer.md



    media-runtime-provisioning.md



  audits/



    cms-publication-versioning-media-audit.md



    departure-trip-execution-lifecycle-audit.md



    finance-outbox-reconciliation-audit.md



    identity-access-audit-trail.md



    private-trip-request-offer-lifecycle-audit.md



  reference-research/



    tiga-dewa-adventure-analysis.md



```







**Planning/provenance records yang dipertahankan:** `docs/implementation/documentation-consolidation-assessment.md` dan `docs/implementation/target-documentation-architecture.md`; readiness planning menjadi dokumen canonical readiness. Final path `schema-implementation-status-and-readiness.md` adalah target baru hasil penggabungan schema-status/evidence sources, bukan file yang dibuat sekarang.







Struktur akhir tidak memerlukan direktori Security khusus: security owners tetap berada di API, implementation, domain dan audit berdasarkan tanggung jawab. Tidak ada `docs/archive/` atau folder `history/` baru; file yang disimpan sebagai history tetap berada pada `docs/audits/` atau planning paths dengan metadata status historical. Jika kelak dibutuhkan archive fisik, putuskan lewat review terpisah.







## 4. Target Consolidated Document Set







Target final berisi 50 dokumen. Pada preflight tahap consolidation, `NEW` berarti target path belum tersedia atau perlu dibuat. Checklist progres kemudian dibuat pada tahap Module Breakdown / Checklist Design; seluruh 50 target paths kini tersedia secara fisik.







| ID | Target path | Nama/tujuan dan batas ownership | Source utama |



|---:|---|---|---|



| 1 | `README.md` | Dashboard repo, status sign-off, tautan navigasi dan local development; bukan sumber keputusan | Root README sekarang (rewrite) |



| 2 | `docs/README.md` | Satu docs index, source hierarchy dan navigasi; bukan duplicate dashboard progres | docs README + indeks README direktori (rewrite/merge) |



| 3 | `docs/documentation-audit-register.md` | Historical baseline 66 content documents, current inventory/status audit, audit governance dan provenance docs-first | Register sekarang; pertahankan sejarah audit |



| 4 | `docs/product/product-vision-and-requirements.md` | Vision, product requirements dan V1 feature scope dalam satu owner Product | Vision + V1 feature scope |



| 5 | `docs/business/client-decisions-and-open-items.md` | Keputusan bisnis NUN, rationale, open onboarding items dan pemilik | Decision register + schema gap decision brief |



| 6 | `docs/business/business-workflows.md` | End-to-end workflows dan batas operasi manual/Core | Workflows + bagian operating model yang menjelaskan proses bisnis |



| 7 | `docs/domain/domain-model-and-data-ownership.md` | Domain aggregates, ownership, relationships, lifecycle/status catalog | Domain model + lifecycle catalog |



| 8 | `docs/domain/transaction-specifications.md` | Transaction boundaries, locking, idempotency, concurrency, rollback, effects | Transaction specs + transaction/state-boundary summary |



| 9 | `docs/domain/postgresql-logical-schema.md` | Logical schema, entities/relations/invariants tingkat logical | Logical schema + bagian schema-gap yang menjadi logical model |



| 10 | `docs/domain/postgresql-data-dictionary.md` | Field/type/nullability/default/semantics | Data Dictionary + identity/roster field reconciliation |



| 11 | `docs/domain/postgresql-ddl-design.md` | Target physical DDL, constraints, indexes, triggers, migration order design | DDL design + bagian target DDL dari schema gap |



| 12 | `docs/domain/schema-implementation-status-and-readiness.md` **NEW** | Bukti Prisma/migration/main, schema audit, preflight/populated DB gates dan status per SHA; bukan DDL target | Prisma status + schema DDL audit + DDL readiness |



| 13 | `docs/api/api-contracts-v1.md` | API conventions, error envelope, endpoint index dan integration requirements overview | API V1 index + API/integration requirements |



| 14 | `docs/api/api-contracts-booking-payment-v1.md` | Booking, Private Trip, Payment, cancellation/refund wire contracts | Existing detailed contract |



| 15 | `docs/api/api-contracts-cms-catalog-scheduling-v1.md` | CMS/Media/Catalog/Pricing/Itinerary/Scheduling wire contracts | Existing detailed contract |



| 16 | `docs/api/api-contracts-operations-finance-outbox-v1.md` | Operations/Crew/Finance/Outbox/Audit wire contracts | Existing detailed contract |



| 17 | `docs/api/authentication-and-authorization.md` | Auth/session/MFA/RBAC/CSRF external API and implemented coverage boundary | Existing auth API contract |



| 18 | `docs/architecture/backend-system-architecture.md` | Modular monolith, module boundaries and public/Admin/Finance application surfaces | Backend architecture + public/admin/finance architecture |



| 19 | `docs/architecture/deployment-and-data-isolation.md` | Per-client installation, database isolation, release/deployment topology | Existing deployment architecture |



| 20 | `docs/architecture/engineering-quality-strategy.md` | Quality principles, PR/CI gates and general observability direction | Existing quality strategy |



| 21 | `docs/architecture/technology-selection.md` | Technology choices, rationale, version baseline and unresolved selections | Existing technology selection |



| 22 | `docs/implementation/backend-module-implementation-blueprint.md` | Module responsibilities, dependencies, implementation order/decomposition principles and DoD | Blueprint + durable dependency/order content from V1 workplan |



| 23 | `docs/implementation/backend-module-integration-contracts.md` | Application ports, module ownership, UoW, Outbox and failure contracts | Existing integration contracts |



| 24 | `docs/implementation/backend-use-case-catalog.md` | Actors, preconditions, outcomes, invariants, acceptance per use case | Existing use case catalog |



| 25 | `docs/implementation/backend-authorization-matrix.md` | Permission, resource scope, step-up, separation of duties, negative cases | Existing authorization matrix |



| 26 | `docs/implementation/backend-data-traceability.md` | Use case-to-model/API/permission/source mapping | Existing data traceability |



| 27 | `docs/implementation/backend-testing-specification.md` | Test layers/scenarios/acceptance/evidence gates plus requirement traceability links | Backend testing + documentation/test traceability |



| 28 | `docs/implementation/implementation-readiness-planning.md` | Approved readiness A–I, 16 workstreams, dependencies, critical path and risks; no task-by-task progress | Readiness planning + current-state matrix content |



| 29 | `docs/implementation/ImplementationProgress.md` | Progress/evidence tracker per module; not design/decision authority | Selected progress facts from matrix, schema/media plans and workplan; created during Module Breakdown / Checklist Design |



| 30 | `docs/implementation/operational-readiness-specification.md` | Operational/deployment requirements and readiness gates | Existing operational readiness spec |



| 31 | `docs/implementation/cms-runtime-implementation-specification.md` | CMS page/revision/template/publication runtime behavior and acceptance | Existing CMS runtime + CMS management parts of Team Profile spec |



| 32 | `docs/implementation/identity-security-implementation-specification.md` | Identity/security controls, PII, NIK, Restricted Evidence boundaries and security acceptance | Identity security spec + Restricted Evidence contract + identity parts of schema reconciliation |



| 33 | `docs/implementation/frontend-integration-specification.md` | Public/Admin frontend flows, UX/API integration, Team Directory, sitemap/URLs and frontend acceptance | Frontend integration + Admin identity frontend + Team Profile UX + website IA |



| 34 | `docs/implementation/booking-public-checkout-design.md` | Approved SG-001 design invariants and business-to-domain flow | Existing checkout design |



| 35 | `docs/implementation/booking-runtime-implementation-specification.md` | Checkout runtime, participant/NIK processing, grant, transaction/security gates | Existing booking runtime specification |



| 36 | `docs/implementation/departure-crew-roster-specification.md` | Crew roster model/API/UI acceptance; no CrewAssignment scope expansion | Existing roster spec + roster-specific reconciliation |



| 37 | `docs/implementation/cms-media-purpose-isolation-design.md` | Immutable media purpose/isolation and design rationale | Existing frozen SG-008 design |



| 38 | `docs/implementation/media-runtime-implementation-specification.md` | Shared Media lifecycle/security/acceptance; design/runtime distinction | Existing media runtime spec + stable requirements from media plan |



| 39 | `docs/implementation/refund-payout-exception-runtime-specification.md` | M3B2 RefundPayoutException behavior, proofs and acceptance | Existing runtime spec |



| 40 | `docs/operations/backup-and-recovery-v1.md` | Backup/restore/quarantine operating requirements and evidence | Existing backup/recovery spec |



| 41 | `docs/operations/finance-reconciliation-importer.md` | Finance importer operational trust/config/input/replay procedure | Existing importer runbook |



| 42 | `docs/operations/media-runtime-provisioning.md` | Media local filesystem, scanner, capability database identities and proxy provisioning | Existing provisioning + local filesystem procedure |



| 43 | `docs/audits/cms-publication-versioning-media-audit.md` | CMS/media audit findings, dates, closure and provenance | Existing audit report; historical record |



| 44 | `docs/audits/departure-trip-execution-lifecycle-audit.md` | Scheduling/Departure/TripExecution audit findings/provenance | Existing audit report; historical record |



| 45 | `docs/audits/finance-outbox-reconciliation-audit.md` | Finance/Outbox findings, evidence and decision history | Existing audit report; historical record |



| 46 | `docs/audits/identity-access-audit-trail.md` | Identity/security/privacy audit findings and residual gaps | Existing audit report; historical record |



| 47 | `docs/audits/private-trip-request-offer-lifecycle-audit.md` | Private Trip race/closure/lifecycle audit findings | Existing audit report; historical record |



| 48 | `docs/reference-research/tiga-dewa-adventure-analysis.md` | External research/provenance, not NUN requirements | Existing research; supporting only |



| 49 | `docs/implementation/documentation-consolidation-assessment.md` | Accepted assessment and rationale for proposed consolidation; historical approval artifact | Existing assessment; retain read-only after approval |



| 50 | `docs/implementation/target-documentation-architecture.md` | Target architecture/source mapping and its approval/provenance record; approved by the user on 16 Desember 2026 for Documentation Consolidation Execution | This remains the historical architecture/approval artifact; target #29 checklist was created in Module Breakdown / Checklist Design, completing the 50-path physical inventory |







Dokumen Security standalone yang belum ada (threat model, incident response, data-retention/privacy) tidak ditambahkan ke target set tanpa tahap/keputusan terpisah. Owner references tetap berada pada dokumen terkait dan gap tetap terlihat.







## 5. Canonical Source Matrix







Setiap informasi normatif memiliki satu owner. Sel lain hanya menyediakan context, evidence atau link.







| Informasi normatif | Satu canonical owner | Pendukung yang boleh merujuk | Batas agar tidak ada ownership ganda |



|---|---|---|---|



| Product vision, requirement dan scope V1 | Product Vision & Requirements | Root README, business workflows, API, implementation | README tidak menetapkan capability atau release acceptance. |



| Keputusan bisnis NUN, refund/payment policy dan open onboarding | Client Decisions & Open Items | Workflows, API, domain, audit | API/domain menerapkan rule, tidak mengubahnya. |



| Business journey dan operating boundary manual vs Core, termasuk PRE_TRIP/offline serta roster/manifest | Business Workflows | Product, use case, operational model content | Workflow memiliki proses bisnis dan tanggung jawab operasional; bukan sumber HTTP/transaction semantics atau domain ownership. |



| Domain aggregates, ownership, lifecycle/status vocabulary | Domain Model & Data Ownership | Use Case, schema, API, audit | Field SQL detail tetap Data Dictionary/DDL. |



| Logical schema | PostgreSQL Logical Schema | Model domain, Data Dictionary | Tidak menyatakan migration/runtime deployed. |



| Field definition | PostgreSQL Data Dictionary | Logical schema, DDL | Satu field meaning, type/semantic owner; schema status merujuk. |



| Physical DDL constraints/index/trigger design | PostgreSQL DDL Design | Data Dictionary, transaction specs | DDL design adalah target; status terapan dimiliki schema status doc. |



| Main migration/Prisma evidence dan database readiness | Schema Implementation Status & Readiness | Audit register, readiness planning | Setiap klaim terikat SHA/migration/environment; bukan target DDL. |



| Lifecycle transition rules | Domain Model & Data Ownership | API/use case/testing | API hanya memetakan transition ke command/response. |



| Transaction/lock/idempotency semantics | Transaction Specifications | Integration contracts, use cases, API | Hindari salinan urutan transaksi berbeda dalam use case. |



| API conventions/error envelope | API Contracts V1 | Detailed API contracts | Index meringkas; domain contracts memiliki endpoint/DTO normatif. |



| Domain API wire behavior | Masing-masing dari 3 API detail contracts | Frontend, backend traceability | API source owns route/DTO/auth/error contract. |



| Admin authentication wire behavior | Authentication & Authorization API | Identity security, frontend | Control implementation/test evidence dimiliki security/testing specs. |



| Modular monolith/module boundary | Backend System Architecture | Blueprint/integration contract | Blueprint menerjemahkan, bukan mengubah architecture. |



| Per-client deployment/isolation | Deployment & Data Isolation | Operational readiness | Deployment choices actual tetap dicatat sebagai evidence, bukan asumsi. |



| Module scope/dependency/DoD | Backend Module Implementation Blueprint | Readiness planning, progress checklist | Checklist hanya status, tidak jadi scope authority. |



| Use case semantics | Backend Use Case Catalog | API, tests | Actor/outcome/invariants canon di sini; API wire-level tetap API. |



| Permission/resource authorization | Backend Authorization Matrix | API/auth and identity specs | UI visibility bukan authorization. |



| CMS runtime semantics | CMS Runtime Specification | CMS API, frontend, audit | Media lifecycle ownership tetap Media docs. |



| Media purpose/isolation rules | CMS Media Purpose Isolation Design | DDL, API, Media runtime | Provisioning procedure bukan source invariant. |



| Media runtime behavior/acceptance | Media Runtime Specification | Media ops/provisioning | Provider/local configuration berada di operations. |



| Identity/privacy/security controls | Identity Security Implementation Specification | Auth API, authorization matrix, audits | Legal basis/retention duration tidak diasumsikan. |



| Frontend behavior/integration | Frontend Integration Specification | API contracts, website IA absorbed | Dokumen ini bukan bukti source UI tersedia. |



| Testing strategy/scenarios/evidence | Backend Testing Specification | Engineering Quality, data traceability | Test file/run SHA evidence harus dibedakan; checklist tidak menilai kelulusan tanpa bukti. |



| Readiness assessment | Implementation Readiness Planning | Root README, module blueprint | Tidak menjadi implementation progress log. |



| Implementation progress | Future Implementation Progress Checklist | Readiness/module blueprint melalui link | Hanya status/dependency/owner/evidence/remaining work; tidak menetapkan contract. |



| Operational/deployment requirements | Operational Readiness Specification | Deployment architecture, runbooks | Actual procedures dimiliki runbook bertopik. |



| Backup/recovery procedure | Backup and Recovery V1 | Operational readiness | Target vs tested environment evidence diberi label. |



| Audit findings/provenance | Domain-specific Audit Reports; docs register owns inventory/status | Canonical domain/API/security docs | Normative current rules tetap merujuk owner; audit trail tidak diedit menjadi spec. |







## 6. Source-to-Target Mapping

> Tabel ini adalah mapping arsitektur yang disetujui sebelum eksekusi. Status realisasi terbaru dicatat pada §§6.1–6.2 dan progress module-level pada [Implementation Progress Checklist](./ImplementationProgress.md). Label `FUTURE`/catatan checklist belum tersedia di tabel mapping menggambarkan keadaan saat desain disusun, bukan inventori saat ini.







Seluruh **71 dokumen aktual** dipetakan satu kali. Acceptance criteria `AC-MAP` berlaku bagi semua merge/split/remove: unique information preserved, source/target crosswalk disetujui owner, links/path/anchors diperiksa, provenance tanggal/PR/SHA dipertahankan, business/API/schema/security/test acceptance tidak berubah, lalu perbandingan source-to-target lolos. `AC-REM` tambahan untuk removal: owner menerima target, seluruh incoming links dialihkan, target file dipastikan tidak punya informasi unik tersisa, dan user memberi persetujuan eksplisit.







| # | Source path | Disposition → target path | Informasi dipertahankan/dipisah | Rationale, risiko/dependency, acceptance khusus |



|---:|---|---|---|---|



| 1 | `README.md` | REWRITE INTO → `README.md` | Project summary, stack, local dev, current sign-off dan main/PR caveat | Ringkas sebagai dashboard; update hanya setelah target architecture disetujui. AC: status PASS WITH ACCEPTED GAPS, links benar, tidak ada keputusan normatif baru. |



| 2 | `docs/README.md` | REWRITE INTO → `docs/README.md` | Navigasi dan source hierarchy | Menjadi index tunggal; absorb tiga folder README. AC-REM untuk index lama dan seluruh file terjangkau dari nav. |



| 3 | `docs/documentation-audit-register.md` | KEEP AS CANONICAL → sama | Historical inventory 66 content documents, seluruh audit findings/checkpoints/provenance, serta current inventory dan status dokumentasi pascakonsolidasi | Pertahankan snapshot 23/43 dan setiap checkpoint lama secara immutable/bertanggal; setelah konsolidasi tambahkan current inventory/status baru tanpa menimpa snapshot. Tandai jelas `Historical baseline` vs `Current inventory`. Audit status tidak dicampur dengan implementation progress. |



| 4 | `docs/product/product-vision-and-requirements.md` | KEEP AS CANONICAL → `docs/product/product-vision-and-requirements.md` | Vision, aktor, kebutuhan, NFR dan product goals | Mengintegrasikan scope sebagai section; product owner acceptance sebelum merge. |



| 5 | `docs/product/v1-feature-scope.md` | MERGE INTO → target #4 | In/out scope, feature matrix, V1 release scope dan exception | Satu product owner menghindari scope drift; AC-MAP + semua feature rows/status/acceptance terpetakan. |



| 6 | `docs/business/client-decisions-and-open-items.md` | KEEP AS CANONICAL → sama | Confirmed decisions, open onboarding/legal items, owner and rationale | Tidak ada perubahan rule; referensi domain/API diperbarui hanya setelah migrasi. |



| 7 | `docs/business/business-workflows.md` | KEEP AS CANONICAL → sama | End-to-end flow, actor dan outcome | Menjadi workflow owner; operating process content masuk dari #45. |



| 8 | `docs/business/nun-schema-gap-decision-brief.md` | REMOVE AFTER VERIFIED MIGRATION → targets #5, #9–12 | Keputusan WNI/NUN vs reusable Core, usia/gender, no KTP dan rationale ke Client Decisions; konsekuensi field/model/DDL/evidence ke owner schema yang sesuai | Hanya setelah crosswalk decision register/domain; unique rationale dan tanggal wajib dipertahankan. AC-REM. |



| 9 | `docs/architecture/backend-system-architecture.md` | KEEP AS CANONICAL → sama | Modular monolith, module ownership, runtime principles | Menjadi backend architecture owner. |



| 10 | `docs/architecture/deployment-and-data-isolation.md` | KEEP AS CANONICAL → sama | Per-client backend/database/secrets boundary dan deployment topology | Tetap beda dari ops runbooks. |



| 11 | `docs/architecture/engineering-quality-strategy.md` | KEEP AS CANONICAL → sama | General quality gates, CI and observability principles | Detailed acceptance tetap backend testing. |



| 12 | `docs/architecture/prisma-schema-implementation-status.md` | MERGE INTO → target #12 | Main baseline, model/migration counts and implementation evidence by SHA | Jangan menafsirkan schema sebagai runtime readiness; AC-MAP dan source SHA references. |



| 13 | `docs/architecture/public-admin-finance-architecture.md` | MERGE INTO → target #18 | Public/Admin/Finance surface boundary, session/origin context | Sesuai architecture ownership; route/wire detail tetap API/frontend docs. |



| 14 | `docs/architecture/technology-selection.md` | KEEP AS CANONICAL → sama | Stack/version/rationale/alternatives | Rujuk dari README; tidak pindah ke package config doc. |



| 15 | `docs/audits/README.md` | REMOVE AFTER VERIFIED MIGRATION → target #2 | Audit index, limits dan authority link | Index digabung ke docs navigation; reports tetap utuh. AC-REM semua lima audit masih linked. |



| 16 | `docs/audits/cms-publication-versioning-media-audit.md` | KEEP AS HISTORICAL → sama | Findings, dates, resolution evidence | Tidak normatif; preserve IDs and closure provenance. |



| 17 | `docs/audits/departure-trip-execution-lifecycle-audit.md` | KEEP AS HISTORICAL → sama | Scheduling/Departure/TripExecution findings/races | Keep history; current invariant link ke domain/API. |



| 18 | `docs/audits/finance-outbox-reconciliation-audit.md` | KEEP AS HISTORICAL → sama | Finance facts, Outbox, reversal/archive audit evidence | Preserve financial rationale, source IDs and dates. |



| 19 | `docs/audits/identity-access-audit-trail.md` | KEEP AS HISTORICAL → sama | Identity/PII/security findings and accepted gaps | Tidak mengisi sendiri missing standalone security documents. |



| 20 | `docs/audits/private-trip-request-offer-lifecycle-audit.md` | KEEP AS HISTORICAL → sama | Race, closure and Offer audit findings | Preserve audit trail, link current API/transaction owner. |



| # | Source path | Disposition → target path | Informasi dipertahankan/dipisah | Rationale, risiko/dependency, acceptance khusus |



|---:|---|---|---|---|



| 21 | `docs/domain/ddl-readiness-and-open-decisions.md` | MERGE INTO → target #12 | Populated target preflight, legal basis/provider/key/recovery gates yang terkait schema | Schema readiness evidence satu owner; jaga distinction deployment vs source. |



| 22 | `docs/domain/domain-model-and-data-ownership.md` | KEEP AS CANONICAL → `docs/domain/domain-model-and-data-ownership.md` | Domain entities/aggregates/ownership | Tambah lifecycle section dari #27 tanpa mengubah decision. |



| 23 | `docs/domain/postgresql-data-dictionary.md` | KEEP AS CANONICAL → sama | Field semantics/types/nullability | Input crosswalk dari identity/roster reconciliation dan schema gap; AC field parity. |



| 24 | `docs/domain/postgresql-ddl-design.md` | KEEP AS CANONICAL → sama | Physical constraints/index/trigger design | Target DDL tetap beda dari implemented status; AC DDL sections remain traceable. |



| 25 | `docs/domain/postgresql-logical-schema.md` | KEEP AS CANONICAL → sama | Logical tables/relations and target model | Absorb logical-model content dari schema-gap; AC relationship and invariant parity. |



| 26 | `docs/domain/README.md` | REMOVE AFTER VERIFIED MIGRATION → target #2 | Domain nav and reading-order guidance | Hapus hanya setelah nav docs README memuat seluruh domain links/authority. AC-REM. |



| 27 | `docs/domain/status-lifecycle-catalog.md` | MERGE INTO → target #7 | Status vocabulary, lifecycle/state transitions and allowed transitions | Domain model/lifecycle satu owner; preserve every enum/state/transition/source. |



| 28 | `docs/domain/transaction-and-state-boundaries.md` | MERGE INTO → target #8 | Summary boundary, aggregate-state rules and references | Transaction specifications owner; remove repeated prose only after section crosswalk. |



| 29 | `docs/domain/transaction-specifications.md` | KEEP AS CANONICAL → sama | Atomic sequences, locking, idempotency, rollback and side effects | Preserve as canonical transaction owner. |



| 30 | `docs/domain/schema-ddl-audit.md` | MERGE INTO → target #12 | Schema/DDL/migration/catalog audit evidence, baseline SHA | Keep audit provenance/findings with dates; no result changed by consolidation. |



| 31 | `docs/api/api-and-integration-requirements.md` | MERGE INTO → target #13 | Consumer needs, API qualities, integration requirements and acceptance | Requirements/conventions overview under contract index; domain endpoints remain separate. |



| 32 | `docs/api/api-contracts-booking-payment-v1.md` | KEEP AS CANONICAL → sama | Booking/Private Trip/Payment/refund endpoints and DTO | Maintain business/transaction links. |



| 33 | `docs/api/api-contracts-cms-catalog-scheduling-v1.md` | KEEP AS CANONICAL → sama | CMS/media/catalog/pricing/scheduling endpoints | Maintain PR/main/target distinctions. |



| 34 | `docs/api/api-contracts-operations-finance-outbox-v1.md` | KEEP AS CANONICAL → sama | Operations/Finance/Outbox endpoints | Keep route contract separate from SOP. |



| 35 | `docs/api/api-contracts-v1.md` | KEEP AS CANONICAL → same path (expanded index) | Conventions/error model/high-level API inventory | Absorb API requirements #31; use links instead of duplicated detailed endpoints. |



| 36 | `docs/api/authentication-and-authorization.md` | KEEP AS CANONICAL → sama | Auth/session/MFA/CSRF wire behavior and status | Keep controls linked to identity security spec. |



| 37 | `docs/implementation/admin-identity-frontend-integration-specification.md` | MERGE INTO → target #33 | Login/MFA/invitation/reset UI flow, session/CSRF UX | Merge as frontend-owned section; API/security facts cross-reference canonical docs. |



| 38 | `docs/implementation/backend-authorization-matrix.md` | KEEP AS CANONICAL → sama | Permission/resource/step-up matrix | No merge; machine-readable matrix identity and negative cases must remain. |



| 39 | `docs/implementation/backend-data-traceability.md` | KEEP AS CANONICAL → sama | Use case→data/API/permission/test/source mapping | Remain distinct from requirements-to-test execution chain. |



| 40 | `docs/implementation/backend-module-implementation-blueprint.md` | KEEP AS CANONICAL → same path (expanded sequencing) | Module boundaries/DoD/dependencies | Absorb stable ordering/dependency content from #65; progress state goes checklist. |



| 41 | `docs/implementation/backend-module-integration-contracts.md` | KEEP AS CANONICAL → sama | Application ports/orchestration/UoW/Outbox/failure contracts | Preserve module-owned contracts. |



| 42 | `docs/implementation/backend-testing-specification.md` | KEEP AS CANONICAL → same path (expanded traceability) | Test strategy/scenarios/acceptance/evidence rules | Absorb requirements traceability from #48; do not claim execution absent evidence. |



| 43 | `docs/implementation/backend-use-case-catalog.md` | KEEP AS CANONICAL → sama | Use case actors, pre/postconditions and invariants | Keep as use case semantics owner. |



| 44 | `docs/implementation/booking-public-checkout-design.md` | KEEP AS CANONICAL → sama | SG-001 design and invariants | API and runtime specs link to design source. |



| 45 | `docs/implementation/booking-runtime-implementation-specification.md` | KEEP AS CANONICAL → sama | Checkout runtime requirements, privacy, grant/transaction acceptance | Distinct from product design and API wire contract. |



| 46 | `docs/implementation/cms-media-purpose-isolation-design.md` | KEEP AS CANONICAL → sama | SG-008 purpose/security isolation decision/rationale | Do not collapse into provisioning or PR status. |



| 47 | `docs/implementation/cms-runtime-implementation-specification.md` | KEEP AS CANONICAL → same path (expanded Team profile management) | CMS revision/template/publication lifecycle | Absorb CMS/admin lifecycle content from #59; frontend-facing behavior cross-reference #33. |



| 48 | `docs/implementation/departure-crew-roster-specification.md` | KEEP AS CANONICAL → sama | SG-004 roster data/API/UI acceptance | Preserve Crew vs Team Directory boundary. |



| 49 | `docs/implementation/documentation-and-test-traceability.md` | MERGE INTO → target #27 | Requirement→rule→invariant→test→file→execution chain, 11 priority requirements, source SHA distinction | Merge to test spec; keep traceability matrix intact and tested for full coverage. |



| 50 | `docs/implementation/documentation-consolidation-assessment.md` | KEEP AS HISTORICAL → sama | Assessment baseline, overlap findings, approval/provenance | Preserve as prior-stage record; do not update to hide findings. |



| 51 | `docs/implementation/frontend-integration-specification.md` | KEEP AS CANONICAL → same path (expanded UI sections) | Public/Admin/CMS/booking/payment integration behavior | Absorb source #37, #59 and #70; frontend source remains NOT VERIFIED. |



| 52 | `docs/implementation/identity-security-implementation-specification.md` | KEEP AS CANONICAL → same path (expanded privacy boundary) | Security controls, crypto, MFA/CSRF, PII/security acceptance | Absorb Restricted Evidence contract #58; no legal basis/duration invented. |



| 53 ? `implementation-readiness-matrix.md` | Baseline, readiness per area, keputusan dan batas V1 ??1?8 berada pada `implementation-readiness-planning.md` (bagian A?I, workstreams, dependency/critical path, risk dan acceptance). Fakta schema/API/security/operations terkini dari checkpoint ??9?13 juga tercakup pada canonical owner terkait dan register audit. | Dated audit/checkpoint sequence, perubahan readiness per workstream, dan PR/task progress tetap di source. Snapshot 10 Desember yang lama tetap historical; current assessment 16 Desember tidak menggantikan bukti berprovenance. Progress ledger dipertahankan untuk tahap checklist; setiap bukti teknis yang sudah punya canonical owner tidak diduplikasi sebagai status baru. Perbandingan section menemukan materi readiness stabil ??1?8 pada planning; checker literal tidak dipakai untuk menyatakan seluruh riwayat ??9?13 telah dipindahkan. | PARTIAL; tidak ada kehilangan yang terkonfirmasi. Checklist belum dibuat. |
| 54 | `docs/implementation/implementation-readiness-planning.md` | KEEP AS CANONICAL → sama | Readiness A–I, 16 workstreams, dependencies, critical path/risk | Keep planning assessment, not progress tracker; reconcile current-source status before migration. |



| 55 | `docs/implementation/media-runtime-implementation-plan.md` | SPLIT INTO → targets #38 and #29 | Stable architecture/acceptance into media runtime spec; PR-specific task/evidence into checklist | Preserve PR #137 source mapping and not-merged status; don't port PR. |



| 56 | `docs/implementation/media-runtime-implementation-specification.md` | KEEP AS CANONICAL → sama | Media lifecycle, security, ownership, acceptance and gates | CR-06 decision: retain coherent runtime spec; provisioning procedure remains ops. |



| 57 | `docs/implementation/operational-model-v1.md` | MERGE INTO → target #6 (`docs/business/business-workflows.md`) | Manual vs Core operating boundary, PRE_TRIP dan offline operations, roster/manifest operating boundary, serta batas proses bisnis dan tanggung jawab operasional | Pindahkan operating model bisnis ke Business Workflows; jangan masukkan ke Domain Model & Data Ownership. Persyaratan deployment teknis tetap pada dokumen arsitektur/operasional terkait. |



| 58 | `docs/implementation/operational-readiness-specification.md` | KEEP AS CANONICAL → sama | Operational configuration, deployment, worker/monitor/restore gates | Keep requirements separate from environment procedure. |



| 59 | `docs/implementation/README.md` | REMOVE AFTER VERIFIED MIGRATION → target #2 | Backend index, source hierarchy and readiness criteria | Transfer unique navigation/criteria then verify target links. AC-REM. |



| 60 | `docs/implementation/refund-payout-exception-runtime-specification.md` | KEEP AS CANONICAL → sama | M3B2 exception state/API/proof behavior | Keep payment exception owner distinct from generic Media runtime. |



| 61 | `docs/implementation/restricted-evidence-and-checkout-upload-contract.md` | MERGE INTO → target #32 | NIK typed/encrypted, no KTP upload, RestrictedEvidence boundary and acceptance | Security owner absorbs privacy contract; preserve V1 and reusable-Core distinctions. |



| 62 | `docs/implementation/schema-design-reconciliation-identity-and-roster.md` | SPLIT INTO ? targets #12, #10, #32, #36; progress summary → target #29 | docs/domain/schema-implementation-status-and-readiness.md<br>docs/domain/postgresql-data-dictionary.md<br>docs/implementation/identity-security-implementation-specification.md<br>docs/implementation/departure-crew-roster-specification.md<br>docs/implementation/ImplementationProgress.md | Identity field/policy and implementation provenance route to schema/data/security owners; roster persistence, constraints, history, API and privacy route to target #36 per §4. Progress summary is in checklist modules 03/08/14. Detailed CI/progress notes remain in source; no schema/domain decision changes. |



| 63 ? `schema-gap-resolution-blueprint.md` | SG-001/003/004/008 logical decisions, field semantics, DDL constraints, migration dependency DAG, SG IDs, baseline/provenance dan supersession history terpetakan pada Logical Schema, Data Dictionary, DDL Design, Business Workflows dan Schema Status; ringkasan package evidence berada pada checklist sections 2.1–2.2. | Task/progress history terperinci tetap di source sebagai provenance; status evidence tetap pada owner schema dan dipisahkan antara `main`, PR #137 dan target design. | PARTIAL; ringkasan progress sudah dipetakan tetapi tidak seluruh catatan historis diverifikasi satu per satu. |
| 64 | `docs/implementation/team-guide-profile-specification.md` | SPLIT INTO → targets #31 and #33 | CMS owner/publication rules → CMS runtime; public cards/detail/CTA/frontend acceptance → frontend spec | Maintain TeamMemberProfile vs CrewProfile, NUN WhatsApp wording, and source decisions. |



| 65 | `docs/implementation/v1-implementation-workplan.md` | SPLIT INTO → targets #22 and #29 | Durable sequence/dependency principles → module blueprint; completion history/status → checklist | Preserve workstream order rationale and no duplicate schema work. |



| 66 | `docs/operations/backup-and-recovery-v1.md` | KEEP AS CANONICAL → sama | Backup, restore/quarantine, key/recovery requirements and evidence | Procedures remain operation-owned; state actual vs target. |



| 67 | `docs/operations/finance-reconciliation-importer.md` | KEEP AS CANONICAL → sama | Import command boundary, credentials, input/provenance/idempotency | Keep separate from Finance API contract. |



| 68 | `docs/operations/local-filesystem-media-storage.md` | MERGE INTO → `docs/operations/media-runtime-provisioning.md` (target #42) | Filesystem layout, local filesystem configuration, ClamAV, private read, variants, cleanup procedure | Seluruh prosedur local media masuk hanya ke Media Runtime Provisioning; jangan pindahkan atau duplikasi ke Finance Importer. Invariants tetap merujuk Media Runtime spec. |



| 69 | `docs/operations/media-runtime-provisioning.md` | KEEP AS CANONICAL → same path (expanded local adapter) | Database capability identities, scanner/proxy/delivery provisioning | Absorb #68; retain identity least-privilege and local-specific constraints. |



| 70 | `docs/website/public-website-information-architecture.md` | MERGE INTO → target #33 | Sitemap, URL, navigation, SEO/share and route behavior | Merge into frontend integration; preserve URL/SEO criteria, keep endpoint semantics in API contracts. |



| 71 | `docs/reference-research/tiga-dewa-adventure-analysis.md` | KEEP AS SUPPORTING → sama | Research source, observations and limits | Preserve as reference; do not turn into NUN requirements. Add index link during execution. |











## 7. Keputusan CR-01 sampai CR-07







| CR | Keputusan arsitektur | Konten konkret dan target | Acceptance/risk |



|---|---|---|---|



| CR-01 | `nun-schema-gap-decision-brief.md` → **REMOVE AFTER VERIFIED MIGRATION** | Keputusan nationality-neutral core vs NUN WNI, usia/gender, no KTP, PRE_TRIP, roster, serta rationale/date masuk Client Decisions; field/schema impact masuk Logical Schema/Data Dictionary/DDL sesuai lapisan. | Tidak hapus sampai semua bullet/rationale sudah ditemukan di target dan Business + Domain owners setuju. Risiko: kehilangan alasan reusable Core. |



| CR-02 | `implementation-readiness-matrix.md` → **SPLIT INTO** | Current state/status/gates dan 16 workstream masuk `implementation-readiness-planning.md`; per-module task completion, SHA/PR/test evidence masuk progress checklist. Historical 10–15 Dec addenda tetap tercatat sebagai snapshots/provenance yang relevan. | Jangan mengubah hasil readiness; checklist tidak menggantikan criteria. Risk: status main/PR tertukar. |



| CR-03 | `schema-gap-resolution-blueprint.md` → **SPLIT INTO** | Logical/model rules → logical schema; field/encryption → dictionary; constraints/migration design → DDL; applied migration/preflight evidence → schema implementation status; task/PR done → checklist. Migration DAG/IDs/rationale tetap pada schema status/design owner. | Preserve all SG IDs, historic supersession, preflight, trigger and migration sequence references. Highest risk if detail reduced. |



| CR-04 | `media-runtime-implementation-plan.md` → **SPLIT INTO** | Stable runtime architecture/acceptance → `media-runtime-implementation-specification.md`; PR #137 task state/remaining evidence → progress checklist. | PR remains PR-only until independently integrated; no assumptions of merge/staging. Do not duplicate media workers or port code. |



| CR-05 | `documentation-audit-register.md` → **KEEP AS CANONICAL** | Pertahankan inventory historis 66 content documents, seluruh findings/checkpoints/provenance, dan tambahkan inventory/status dokumentasi terkini setelah konsolidasi. Bedakan dengan label dan tanggal `Historical baseline` serta `Current inventory`; jangan menimpa snapshot lama. Audit status tetap terpisah dari implementation progress. | Current inventory harus menggambarkan target docs yang benar-benar tersisa dan status auditnya; simpan checkpoint lama secara immutable. Tidak ada promosi status audit otomatis dan register bukan progress checklist. |



| CR-06 | `media-runtime-implementation-specification.md` → **KEEP AS CANONICAL** | Retain one coherent runtime contract for Media ownership, lifecycle, private/public delivery, cleanup gates, security and acceptance. Environment-local filesystem/provisioning steps stay in `operations/media-runtime-provisioning.md`. | No split unless future review proves the runtime spec is unmaintainable; retain all fail-closed/Legal Hold/Finance evidence requirements. |



| CR-07 | Root `README.md` → **REWRITE INTO same path** | Dashboard changes to PASS WITH ACCEPTED GAPS, main vs PR #137, links to docs README/readiness and production caveat; no normative rules. | Root README must point to canonical sources and not claim frontend/runtime/production done. Update only during approved execution. |







> **Catatan tracker:** bagian ini dan checklist tertanam di bawah adalah artefak desain/snapshot historis. Tracker progres aktif saat ini hanya [ImplementationProgress.md](./ImplementationProgress.md). Jangan memperbarui checklist tertanam atau menggunakan status historisnya sebagai progres terkini.

## 8. Implementation Progress Checklist Design







Target path: `docs/implementation/ImplementationProgress.md`. **Do not create it in this stage.** It is created after Documentation Integrity Audit and the approved Module Breakdown/Checklist Design phase.

> **Execution record, 17 Desember 2026:** target #29 was created in the approved Module Breakdown / Checklist Design phase. Progress Migration & Documentation Cleanup records the migrated summaries in the checklist while preserving source snapshots and their existing PARTIAL migration status until source-level verification is complete.







Suggested structure:







```markdown



# Implementation Progress Checklist



> Baseline: main SHA / branch scope / verified date. Status values and evidence rules.







## How to use



## Repository & Development Foundation



## Database & Migration



## Identity & Access / Owner Bootstrap



## CMS & Media



## Destinations, Packages, Pricing, Meeting Points & Itinerary



## Departure & Capacity



## Crew Operations



## Participant & Booking



## Private Trip



## Payment & Midtrans



## Refund & Finance



## Frontend Public / Admin Integration



## Security & Privacy Gates



## Integration, Testing & E2E



## Deployment & Production



```







Setiap work item menggunakan record standar:







| Field | Aturan |



|---|---|



| Module/workstream + task/subtask | Identitas stabil dan scope kecil; task menunjuk use case/spec section |



| Dependency | IDs work item/contract upstream; tidak menyalin definisi dependency normatif |



| Status + checkbox | `[ ]` belum selesai; `[x]` selesai hanya dengan bukti; status vocabulary disetujui saat checklist dibuat |



| Acceptance criteria reference | Path + heading/ID canonical; jangan menulis ulang requirement penuh |



| PR/commit/SHA | URL/ID dan exact commit, serta klasifikasi `origin/main`, PR-only, local/target |



| Test/CI evidence | Test file, run URL/ID, exact SHA, environment/result; source file tidak sama dengan pass evidence |



| Blocker / remaining work | Teks singkat, owner, tindakan dan dependency |



| Verification date/owner | Tanggal bukti diperiksa dan penanggung jawab |







Checklist memuat hanya progres dan bukti. Business decisions, API/schema contracts, risk acceptance, dan desain tetap berada pada canonical documents. Modul aktual menyesuaikan main dan scope V1; contoh tidak menyatakan semuanya sudah tersedia. Setiap item yang hanya ada di PR #137 diberi tag PR-only dan tidak dicentang sebagai main.







## 9. Documentation Governance







### Naming dan bahasa







- Nama file deskriptif, lowercase kebab-case, tanpa nomor urutan tahap.



- Narasi, judul dan penjelasan dalam Bahasa Indonesia; identifier/technical term resmi tetap English.



- Setiap target canonical mencantumkan judul, status dokumen (normatif/supporting/historical), owner, scope dan baseline tanggal/SHA bila memuat fakta implementasi.







### Canonical ownership dan cross-reference







- Setiap requirement/invariant memiliki satu canonical owner sesuai §5.



- Dokumen pendukung menautkan path dan section; ringkasan hanya menjelaskan konteks minimum.



- Relative links harus mengarah ke canonical path; file rename/move memerlukan path map dan link check.



- README/dashboard tidak menjadi sumber policy. Checklist tidak menjadi sumber kontrak.







### Status dan provenance







Gunakan label yang tidak tercampur: `Target/Design`, `Available on origin/main` (dengan SHA), `PR-only` (ref+commit), `Environment verified` (nama environment/tanggal/evidence), `Historical/Superseded`. Jangan memakai “implemented” tanpa mendefinisikan scope dan bukti. `FULL AUDIT COMPLETE`/`PARTIAL CROSS-AUDIT` adalah audit-register status, bukan readiness status.







### Supersession dan historical record







- Perubahan normatif mencatat apa yang berubah, alasan, approval/decision record, tanggal dan link ke sumber yang diganti.



- Jangan menghapus historical audit/checkpoint; tandai snapshot dan tunjukkan current canonical owner.



- File hanya dihapus setelah AC-REM lulus dan ada user approval eksplisit.







### Stabilitas setelah sign-off







Setelah target documents disetujui, perubahan hanya bila keputusan, kontrak, desain berubah atau defect nyata ditemukan. Progress status diperbarui pada satu checklist, bukan disebar ke design/spec. Perubahan canonical owner memerlukan crosswalk, review pemilik, integrity check dan approval.







## 10. Preservation and Traceability Matrix







| Informasi yang wajib bertahan | Target owner | Sumber yang dipetakan | Pemeriksaan preservation |



|---|---|---|---|



| Keputusan bisnis + rationale | Client Decisions | Decision register, schema decision brief, workflow, API summaries | Crosswalk setiap CONFIRMED/open item; 50% DP/FULL, H-3, refund/reschedule, Private Trip, no attendance/KTP tetap persis. |



| Business operating model dan batas tanggung jawab | Business Workflows | Business workflows + operational model | Pertahankan Manual vs Core, PRE_TRIP dan offline operations, roster/manifest operating boundary, serta pemisahan proses bisnis dari tanggung jawab operasional; jangan pindahkan ke Domain Model & Data Ownership. |



| Product requirements/scope | Product Vision & Requirements | Vision + V1 scope | Semua in/out scope, actor, NFR, acceptance tetap ada. |



| Domain invariants/ownership/lifecycle | Domain Model & Data Ownership | Domain model + lifecycle catalog + applicable audit findings | Entity/aggregate/state/transition and `CrewProfile` vs TeamMember separation check. |



| Logical schema | Logical Schema | Logical schema + schema gap logical sections | Relationship/entity invariants preserved, no runtime claims. |



| Field semantics/privacy | Data Dictionary + Identity Security | Data dictionary, identity reconciliation, restricted evidence | Verify `registered_address_ciphertext`, NIK ciphertext/no KTP, retention fields, no invented legal basis. |



| Physical DDL + migration dependencies | DDL Design + Schema Implementation Status | DDL, schema gap/reconciliation, schema audit | All constraints/triggers/indices/migration DAG/SG IDs and target vs applied marked. |



| Main/PR/environment evidence | Schema Implementation Status + Progress Checklist | Prisma status, readiness matrix, media plan, workplan | `origin/main` SHA, PR ref/SHA, environment proof and not-verified states separated. |



| API behavior | API contracts + auth contract | API index/requirements and 3 detailed contracts | Endpoint, DTO, errors, permissions, idempotency, version, acceptance crosswalk. |



| Transaction/financial facts | Transaction Specs + Finance API/runtime | Transaction specs, finance audit, Booking/Payment API | Amount rules, participant allocation, immutable snapshot, one successful payout and cash-out truth preserved. |



| Security/privacy | Identity Security + Authorization Matrix + API auth | Security spec, Restricted Evidence, auth docs, identity audit | Threat/incident/privacy accepted gaps remain explicit; no false completion. |



| Frontend acceptance | Frontend Integration | frontend spec, Admin identity, Team Guide, website IA | Public/Admin flows and URL/SEO/team details retained; source remains NOT VERIFIED. |



| Testing/acceptance/evidence | Backend Testing + Data Traceability | testing spec + documentation traceability + backend data mapping | 11 priority requirement chains, all test IDs/files and execution SHA/evidence gaps preserved. |



| Operations/recovery | Operational readiness + 3 operation runbooks | backup, importer, media provisioning/local storage | Procedure vs target separated; recovery gates and local adapter details retained. |



| Audit findings | Five audit reports + audit register | Existing reports/register | Finding ID, date, source, evidence, closure/supersession preserved; not migrated into tasks. |



| Implementation progress | Future progress checklist | Selected progress-bearing sections from matrix/workplan/media plan/schema gap | Each check has owner, dependency, SHA/run/evidence/remaining work. No design rule source moved exclusively here. |







## 11. Consolidation Execution Plan







Tahap ini tidak menjalankan langkah di bawah; ini dependency/output design untuk tahap berikutnya.







| Tahap | Output | Dependency | Acceptance criteria |



|---|---|---|---|



| 1. Target Documentation Architecture | Dokumen target ini, final mapping dan approvals | Documentation Consolidation Assessment approved; repository preflight | Semua 71 sources tepat satu disposition; target ownership tunggal; source counts reconcile; CR-01..07 resolved. |



| 2. Documentation Consolidation Execution | Target docs merged/split/rewrite; verified source path disposition | Approval target architecture; preservation matrix owners; worktree safety plan | No business/API/schema/security/test detail lost; all source-to-target AC pass; no destructive operation before approval. |



| 3. Documentation Integrity Audit | Findings and correction list | Consolidation execution complete | Links/anchors valid; cross-group consistency; canonical ownership; baseline status main/PR/env checked. |



| 4. Implementation Module Breakdown & Checklist Design | Module/task breakdown and checklist design | Integrity audit accepted; readiness planning stable | Scope/dependencies/entry-exit/acceptance/tests and main-vs-PR gaps explicit. No coding. |



| 5. Progress Migration & Documentation Cleanup | One progress checklist populated with evidence | Module breakdown approved; history crosswalk complete | All progress facts retained with PR/commit/SHA/test evidence; specs no longer duplicate task status. |



| 6. Final Documentation Integrity Check | Final inventory, link/conflict/evidence verification | Stage 5 complete | Canonical docs, checklist, dashboard and all link/status assertions pass. |



| 7. Final Docs-First Sign-off | Signed status and residual gaps | Stage 6 accepted | User receives evidence, backend main/PR/unimplemented state, and ordered implementation plan. |



| 8. Explicit User Approval | Decision record authorizing next action | Sign-off package delivered | Explicit approval must name next scope; docs approval is not code approval. |



| 9. Backend and Frontend Implementation | Separate implementation work | Explicit implementation approval; frontend repo/owner verified; PR #137 integration decision independent | Work starts only within approved scope and module gates. |







Jangan melompati tahapan. Penilaian PR #137 dapat dilakukan hanya sebagai pekerjaan yang disetujui dan terpisah; tidak menjadi syarat bagi workstream independen. Frontend integration menunggu identifikasi repository dan owner aktual.







## 12. Risks and Dependencies







| ID | Risiko/dependency | Dampak | Kontrol/acceptance |



|---|---|---|---|



| TA-01 | Source mapping ganda/tidak lengkap | Hilang informasi atau hitungan target salah | Machine-check 71 unique source paths; nol duplicate path; every source one disposition. |



| TA-02 | Migration DDL/status disatukan tanpa membedakan target vs applied | Implementer mengira desain sudah main/deployed | Schema design tetap terpisah dari implementation evidence; baseline SHA required. |



| TA-03 | PR #137 bercampur main/local | Overclaim Media/CMS/Owner/bootstrap | Semua target status memakai source taxonomy; PR ref and SHA explicit. |



| TA-04 | Merge Business, API dan Domain | Business rule berubah diam-diam | Canonical matrix §5; owner review dan acceptance invariant. |



| TA-05 | Progress checklist jadi spec kedua | Dual source of truth | Checklist hanya task/evidence; link ke canonical section, no normative rewrite. |



| TA-06 | Audit/history dihapus saat cleanup | Provenance/decision rationale hilang | Five audit reports and audit register retained; removal requires AC-REM. |



| TA-07 | README/dashboard masih stale | Sign-off status salah | CR-07 rewrite post-approval; dashboard links to source. |



| TA-08 | Frontend repository tak terverifikasi | Target UI scope/owner keliru | Keep NOT VERIFIED; identify actual repo/owner before frontend execution. |



| TA-09 | Target document volume still high | Reduction tidak terasa | 50-vs-71 target (-21); no extra folder/index docs; reassess only if ownership demands. |



| TA-10 | Consolidated frontend/security/media docs become too large | Maintainability drops | Section-level ownership and acceptance; only split later for demonstrated responsibility boundary, not by arbitrary size. |







Main, local working tree, PR #137, design target dan environment evidence merupakan strata berbeda. Tidak ada klaim bahwa provider/staging/production sudah diverifikasi. Empat direktori Rush tetap local untracked artifacts dan bukan dokumen sumber.







## 13. Acceptance Criteria







Rancangan ini dapat diterima sebagai basis execution apabila:







1. Setiap satu dari 71 source path aktual muncul tepat sekali di §6; tidak ada wildcard/marker duplicate.



2. Setiap disposition memiliki target path valid atau target NEW/FUTURE yang jelas.



3. Target set berisi 50 dokumen dan pengurangannya dapat ditelusuri ke disposition, bukan estimasi bebas.



4. Canonical matrix memberi satu owner untuk setiap informasi normatif utama.



5. Business decisions, domain/DDL/API/security/financial rules dan acceptance tetap utuh melalui preservation matrix.



6. CR-01 sampai CR-07 memiliki keputusan konkret dan syarat migrasinya.



7. Audit reports/history tetap tersimpan; implementation progress ditrack pada checklist pusat.



8. `origin/main`/PR/local/environment/production facts diberi label terpisah.



9. Frontend status tetap NOT VERIFIED sampai repository actual diverifikasi.



10. Tidak ada dokumen sumber diubah dalam tahap architecture design; eksekusi memerlukan approval terpisah.







## 14. Approval Status and Remaining Approvals







User menyetujui target architecture sebagai dasar Documentation Consolidation Execution pada instruksi 16 Desember 2026. Persetujuan tersebut mencakup konsolidasi isi dan pembaruan navigasi sesuai mapping. Status eksekusi dan AC-REM dicatat pada §6.1.







Persetujuan eksplisit yang masih diperlukan:







- Penghapusan empat source files setelah setiap AC-REM lulus: `business/nun-schema-gap-decision-brief.md`, `audits/README.md`, `domain/README.md`, dan `implementation/README.md`. File-file tersebut tetap dipertahankan sampai user menyetujui penghapusannya.



- Keputusan/repository/owner frontend sebelum dokumen menyatakan implementasi frontend aktual telah diverifikasi.



- Keputusan integrasi PR #137 tetap terpisah; PR tidak dianggap merged atau termasuk `origin/main`.







Persetujuan konsolidasi dokumentasi tidak mengesahkan production readiness dan bukan izin perubahan kode runtime.







## 15. Final Recommendation







Catatan 16 Desember 2026: rekomendasi awal rancangan digantikan oleh persetujuan user untuk menjalankan konsolidasi. Pada checkpoint tersebut checklist belum dibuat. Pembaruan 17 Desember 2026: target #29 dibuat pada Module Breakdown / Checklist Design; seluruh 50 target paths tersedia secara fisik. Empat source files yang memerlukan persetujuan penghapusan tetap dipertahankan.







Preflight awal dan persetujuan arsitektur adalah catatan historis. Pada checkpoint setelah Documentation Consolidation Execution, checklist belum dibuat; status tersebut kemudian berubah pada Module Breakdown / Checklist Design 17 Desember 2026. Progress Migration & Documentation Cleanup memutakhirkan §§6.1–6.2 dan checklist pusat. Pembaruan ini tidak me-review atau mengintegrasikan PR #137 dan tidak melakukan implementasi runtime.







> **Catatan versi path:** §6.1–§6.2 adalah rekaman crosswalk historis atas path sumber dan target pada saat konsolidasi. Branch ini kemudian melakukan rename ke PascalCase dan reorganisasi folder. Karena itu, kolom `Target path` pada tabel historis tidak selalu merupakan path fisik terkini; gunakan [Peta Dokumentasi](../README.md) untuk nama/path kanonis saat ini. Disposition `KEEP AS HISTORICAL`, `KEEP AS SUPPORTING`, serta sumber PARTIAL tetap mengikuti catatan approval di bawah.

## 6.1 Execution Crosswalk



> Crosswalk aktual Documentation Consolidation Execution. `VERIFIED` berarti content equivalence diperiksa atau dokumen canonical dipertahankan in-place; `MIGRATED` berarti isi unik sudah masuk target; `PARTIAL` berarti sebagian status/evidence telah dipetakan tetapi masih ada catatan historis/provenance atau kesetaraan sumber-target yang belum diverifikasi. Checklist pusat telah dibuat; `PARTIAL` tidak berarti checklist belum tersedia. Ini bukan Documentation Integrity Audit.



| # | Source path | Disposition | Target path | Target section | Migration status | Unique information | Verification evidence |

|---:|---|---|---|---|---|---|---|

| 1 | `README.md` | REWRITE INTO → `README.md` | README.md |README.md -> dokumen canonical in-place| VERIFIED | Project summary, stack, local dev, current sign-off dan main/PR caveat | README.md: source/target path sama; pre-migration source SHA-256 prefix df38ef635dab78ec |

| 2 | `docs/README.md` | REWRITE INTO → `docs/README.md` | docs/README.md |docs/README.md -> dokumen canonical in-place| VERIFIED | Navigasi dan source hierarchy | docs/README.md: source/target path sama; pre-migration source SHA-256 prefix e9500ca7b2e95f9e |

| 3 | `docs/documentation-audit-register.md` | KEEP AS CANONICAL → sama | docs/documentation-audit-register.md |docs/documentation-audit-register.md -> dokumen canonical in-place| MIGRATED | Historical inventory 66 content documents, seluruh audit findings/checkpoints/provenance, serta current inventory dan status dokumentasi pascakonsolidasi | docs/documentation-audit-register.md: source/target path sama; 66-document audit snapshot retained as historical; current physical inventory appended.; pre-migration source SHA-256 prefix a53ef329c73e8d25 |

| 4 | `docs/product/product-vision-and-requirements.md` | KEEP AS CANONICAL → `docs/product/product-vision-and-requirements.md` | docs/product/product-vision-and-requirements.md |docs/product/product-vision-and-requirements.md -> dokumen canonical in-place| VERIFIED | Vision, aktor, kebutuhan, NFR dan product goals | docs/product/product-vision-and-requirements.md: source/target path sama; pre-migration source SHA-256 prefix 0c874f6554ab5734 |

| 5 | `docs/product/v1-feature-scope.md` | MERGE INTO → target #4 | docs/product/product-vision-and-requirements.md |docs/product/product-vision-and-requirements.md -> ## Cakupan fitur V1 dan kriteria rilis| VERIFIED | In/out scope, feature matrix, V1 release scope dan exception | 25/25 source blocks; docs/product/product-vision-and-requirements.md: migration marker verified; pre-migration source SHA-256 prefix 43908d0fd7b5461e |

| 6 | `docs/business/client-decisions-and-open-items.md` | KEEP AS CANONICAL → sama | docs/business/client-decisions-and-open-items.md |docs/business/client-decisions-and-open-items.md -> dokumen canonical in-place| VERIFIED | Confirmed decisions, open onboarding/legal items, owner and rationale | docs/business/client-decisions-and-open-items.md: source/target path sama; pre-migration source SHA-256 prefix c61552c69727a127 |

| 7 | `docs/business/business-workflows.md` | KEEP AS CANONICAL → sama | docs/business/business-workflows.md |docs/business/business-workflows.md -> dokumen canonical in-place| VERIFIED | End-to-end flow, actor dan outcome | docs/business/business-workflows.md: source/target path sama; pre-migration source SHA-256 prefix 87055b1b0298b382 |

| 8 | `docs/business/nun-schema-gap-decision-brief.md` | REMOVE AFTER VERIFIED MIGRATION → targets #5, #9–12 | docs/business/client-decisions-and-open-items.md<br>docs/business/business-workflows.md<br>docs/domain/postgresql-logical-schema.md<br>docs/domain/postgresql-data-dictionary.md<br>docs/domain/postgresql-ddl-design.md<br>docs/domain/schema-implementation-status-and-readiness.md | Client Decisions: SG-001/SG-008; Business Workflows: manifest/PRE_TRIP/roster; Logical Schema: SG-001/003/008; Data Dictionary: identity fields; DDL Design: field/constraint/purpose; Schema Status: technical provenance | VERIFIED | Keputusan WNI/NUN vs reusable Core, usia/gender, no KTP dan rationale ke Client Decisions; konsekuensi field/model/DDL/evidence ke owner schema yang sesuai | 29/29 source blocks matched across business/workflow/schema-status targets; docs/business/client-decisions-and-open-items.md: migration marker verified; 29/29 source blocks matched across business/workflow/schema-status targets; decision/rationale text in business owners; schema consequences checked against canonical schema sections; source retained; explicit deletion approval still pending; Protected source retained; AC-REM evidence/recommendation below; no deletion performed.; pre-migration source SHA-256 prefix 95e602be5275d932 |

| 9 | `docs/architecture/backend-system-architecture.md` | KEEP AS CANONICAL → sama | docs/architecture/backend-system-architecture.md |docs/architecture/backend-system-architecture.md -> dokumen canonical in-place| VERIFIED | Modular monolith, module ownership, runtime principles | docs/architecture/backend-system-architecture.md: source/target path sama; pre-migration source SHA-256 prefix 4661ef572fbfa5b7 |

| 10 | `docs/architecture/deployment-and-data-isolation.md` | KEEP AS CANONICAL → sama | docs/architecture/deployment-and-data-isolation.md |docs/architecture/deployment-and-data-isolation.md -> dokumen canonical in-place| VERIFIED | Per-client backend/database/secrets boundary dan deployment topology | docs/architecture/deployment-and-data-isolation.md: source/target path sama; pre-migration source SHA-256 prefix ba517c7cd333db9c |

| 11 | `docs/architecture/engineering-quality-strategy.md` | KEEP AS CANONICAL → sama | docs/architecture/engineering-quality-strategy.md |docs/architecture/engineering-quality-strategy.md -> dokumen canonical in-place| VERIFIED | General quality gates, CI and observability principles | docs/architecture/engineering-quality-strategy.md: source/target path sama; pre-migration source SHA-256 prefix f5a9ff6b310526f5 |

| 12 | `docs/architecture/prisma-schema-implementation-status.md` | MERGE INTO → target #12 | docs/domain/schema-implementation-status-and-readiness.md |docs/domain/schema-implementation-status-and-readiness.md -> ## Main dan PR schema implementation evidence| VERIFIED | Main baseline, model/migration counts and implementation evidence by SHA | 38/38 source blocks; docs/domain/schema-implementation-status-and-readiness.md: migration marker verified; pre-migration source SHA-256 prefix 1b25f65e5a777562 |

| 13 | `docs/architecture/public-admin-finance-architecture.md` | MERGE INTO → target #18 | docs/architecture/backend-system-architecture.md |docs/architecture/backend-system-architecture.md -> ## Public, Admin, dan Finance application surfaces| VERIFIED | Public/Admin/Finance surface boundary, session/origin context | 35/35 source blocks; docs/architecture/backend-system-architecture.md: migration marker verified; pre-migration source SHA-256 prefix cb6e01320532cbe2 |

| 14 | `docs/architecture/technology-selection.md` | KEEP AS CANONICAL → sama | docs/architecture/technology-selection.md |docs/architecture/technology-selection.md -> dokumen canonical in-place| VERIFIED | Stack/version/rationale/alternatives | docs/architecture/technology-selection.md: source/target path sama; pre-migration source SHA-256 prefix c39658642daf81fd |

| 15 | `docs/audits/README.md` | REMOVE AFTER VERIFIED MIGRATION → target #2 | docs/README.md | docs/README.md -> Audits & References and audit boundaries | VERIFIED | Audit index, limits dan authority link | kelima laporan tertaut; authority/limits dipertahankan; incoming link=0; Protected source retained; AC-REM evidence/recommendation below; no deletion performed.; pre-migration source SHA-256 prefix 9890464b062b6239 |

| 16 | `docs/audits/cms-publication-versioning-media-audit.md` | KEEP AS HISTORICAL → sama | docs/audits/cms-publication-versioning-media-audit.md |docs/audits/cms-publication-versioning-media-audit.md -> dokumen canonical in-place| VERIFIED | Findings, dates, resolution evidence | docs/audits/cms-publication-versioning-media-audit.md: source/target path sama; pre-migration source SHA-256 prefix 97629bb41e3684ef |

| 17 | `docs/audits/departure-trip-execution-lifecycle-audit.md` | KEEP AS HISTORICAL → sama | docs/audits/departure-trip-execution-lifecycle-audit.md |docs/audits/departure-trip-execution-lifecycle-audit.md -> dokumen canonical in-place| VERIFIED | Scheduling/Departure/TripExecution findings/races | docs/audits/departure-trip-execution-lifecycle-audit.md: source/target path sama; pre-migration source SHA-256 prefix 16984cf9a5263680 |

| 18 | `docs/audits/finance-outbox-reconciliation-audit.md` | KEEP AS HISTORICAL → sama | docs/audits/finance-outbox-reconciliation-audit.md |docs/audits/finance-outbox-reconciliation-audit.md -> dokumen canonical in-place| VERIFIED | Finance facts, Outbox, reversal/archive audit evidence | docs/audits/finance-outbox-reconciliation-audit.md: source/target path sama; pre-migration source SHA-256 prefix c5b810f02183b7a2 |

| 19 | `docs/audits/identity-access-audit-trail.md` | KEEP AS HISTORICAL → sama | docs/audits/identity-access-audit-trail.md |docs/audits/identity-access-audit-trail.md -> dokumen canonical in-place| VERIFIED | Identity/PII/security findings and accepted gaps | docs/audits/identity-access-audit-trail.md: source/target path sama; pre-migration source SHA-256 prefix 56f082cff8531313 |

| 20 | `docs/audits/private-trip-request-offer-lifecycle-audit.md` | KEEP AS HISTORICAL → sama | docs/audits/private-trip-request-offer-lifecycle-audit.md |docs/audits/private-trip-request-offer-lifecycle-audit.md -> dokumen canonical in-place| VERIFIED | Race, closure and Offer audit findings | docs/audits/private-trip-request-offer-lifecycle-audit.md: source/target path sama; pre-migration source SHA-256 prefix d9227fa3ed737224 |

| 21 | `docs/domain/ddl-readiness-and-open-decisions.md` | MERGE INTO → target #12 | docs/domain/schema-implementation-status-and-readiness.md |docs/domain/schema-implementation-status-and-readiness.md -> ## Populated database dan deployment readiness| VERIFIED | Populated target preflight, legal basis/provider/key/recovery gates yang terkait schema | 41/41 source blocks; docs/domain/schema-implementation-status-and-readiness.md: migration marker verified; pre-migration source SHA-256 prefix 645bfb01a5d2701d |

| 22 | `docs/domain/domain-model-and-data-ownership.md` | KEEP AS CANONICAL → `docs/domain/domain-model-and-data-ownership.md` | docs/domain/domain-model-and-data-ownership.md |docs/domain/domain-model-and-data-ownership.md -> dokumen canonical in-place| VERIFIED | Domain entities/aggregates/ownership | docs/domain/domain-model-and-data-ownership.md: source/target path sama; pre-migration source SHA-256 prefix 289f9681b7942ea8 |

| 23 | `docs/domain/postgresql-data-dictionary.md` | KEEP AS CANONICAL → sama | docs/domain/postgresql-data-dictionary.md |docs/domain/postgresql-data-dictionary.md -> dokumen canonical in-place| VERIFIED | Field semantics/types/nullability | docs/domain/postgresql-data-dictionary.md: source/target path sama; pre-migration source SHA-256 prefix 2358e83b29b132d4 |

| 24 | `docs/domain/postgresql-ddl-design.md` | KEEP AS CANONICAL → sama | docs/domain/postgresql-ddl-design.md |docs/domain/postgresql-ddl-design.md -> dokumen canonical in-place| VERIFIED | Physical constraints/index/trigger design | docs/domain/postgresql-ddl-design.md: source/target path sama; pre-migration source SHA-256 prefix 2d3bb8de0c8c138a |

| 25 | `docs/domain/postgresql-logical-schema.md` | KEEP AS CANONICAL → sama | docs/domain/postgresql-logical-schema.md |docs/domain/postgresql-logical-schema.md -> dokumen canonical in-place| VERIFIED | Logical tables/relations and target model | docs/domain/postgresql-logical-schema.md: source/target path sama; pre-migration source SHA-256 prefix 53090a3266502459 |

| 26 | `docs/domain/README.md` | REMOVE AFTER VERIFIED MIGRATION → target #2 | docs/README.md | docs/README.md -> Domain & Database hierarchy and reading order | VERIFIED | Domain nav and reading-order guidance | urutan ownership?transaction?logical?dictionary?DDL?status; incoming link=0; Protected source retained; AC-REM evidence/recommendation below; no deletion performed.; pre-migration source SHA-256 prefix 254ab7c659f3b2e2 |

| 27 | `docs/domain/status-lifecycle-catalog.md` | MERGE INTO → target #7 | docs/domain/domain-model-and-data-ownership.md |docs/domain/domain-model-and-data-ownership.md -> ## Lifecycle dan transisi status domain| VERIFIED | Status vocabulary, lifecycle/state transitions and allowed transitions | 59/59 source blocks; docs/domain/domain-model-and-data-ownership.md: migration marker verified; pre-migration source SHA-256 prefix dbb29eabd19bebf7 |

| 28 | `docs/domain/transaction-and-state-boundaries.md` | MERGE INTO → target #8 | docs/domain/transaction-specifications.md |docs/domain/transaction-specifications.md -> ## Ringkasan batas transaksi dan ownership status| VERIFIED | Summary boundary, aggregate-state rules and references | 22/22 source blocks; docs/domain/transaction-specifications.md: migration marker verified; pre-migration source SHA-256 prefix 8eadb127764301a4 |

| 29 | `docs/domain/transaction-specifications.md` | KEEP AS CANONICAL → sama | docs/domain/transaction-specifications.md |docs/domain/transaction-specifications.md -> dokumen canonical in-place| VERIFIED | Atomic sequences, locking, idempotency, rollback and side effects | docs/domain/transaction-specifications.md: source/target path sama; pre-migration source SHA-256 prefix aeb0369a378788f3 |

| 30 | `docs/domain/schema-ddl-audit.md` | MERGE INTO → target #12 | docs/domain/schema-implementation-status-and-readiness.md |docs/domain/schema-implementation-status-and-readiness.md -> ## Schema audit dan catalog evidence| VERIFIED | Schema/DDL/migration/catalog audit evidence, baseline SHA | 24/24 source blocks; docs/domain/schema-implementation-status-and-readiness.md: migration marker verified; pre-migration source SHA-256 prefix b5f971f1490916b2 |

| 31 | `docs/api/api-and-integration-requirements.md` | MERGE INTO → target #13 | docs/api/api-contracts-v1.md |docs/api/api-contracts-v1.md -> ## Consumer needs, integration qualities, dan API acceptance| VERIFIED | Consumer needs, API qualities, integration requirements and acceptance | 35/35 source blocks; docs/api/api-contracts-v1.md: migration marker verified; pre-migration source SHA-256 prefix 44f84d95c0f28e47 |

| 32 | `docs/api/api-contracts-booking-payment-v1.md` | KEEP AS CANONICAL → sama | docs/api/api-contracts-booking-payment-v1.md |docs/api/api-contracts-booking-payment-v1.md -> dokumen canonical in-place| VERIFIED | Booking/Private Trip/Payment/refund endpoints and DTO | docs/api/api-contracts-booking-payment-v1.md: source/target path sama; pre-migration source SHA-256 prefix 4837b100cae07311 |

| 33 | `docs/api/api-contracts-cms-catalog-scheduling-v1.md` | KEEP AS CANONICAL → sama | docs/api/api-contracts-cms-catalog-scheduling-v1.md |docs/api/api-contracts-cms-catalog-scheduling-v1.md -> dokumen canonical in-place| VERIFIED | CMS/media/catalog/pricing/scheduling endpoints | docs/api/api-contracts-cms-catalog-scheduling-v1.md: source/target path sama; pre-migration source SHA-256 prefix caffcc3f7327802c |

| 34 | `docs/api/api-contracts-operations-finance-outbox-v1.md` | KEEP AS CANONICAL → sama | docs/api/api-contracts-operations-finance-outbox-v1.md |docs/api/api-contracts-operations-finance-outbox-v1.md -> dokumen canonical in-place| VERIFIED | Operations/Finance/Outbox endpoints | docs/api/api-contracts-operations-finance-outbox-v1.md: source/target path sama; pre-migration source SHA-256 prefix c502dcbd1af63b8c |

| 35 | `docs/api/api-contracts-v1.md` | KEEP AS CANONICAL → same path (expanded index) | docs/api/api-contracts-v1.md |docs/api/api-contracts-v1.md -> dokumen canonical in-place| VERIFIED | Conventions/error model/high-level API inventory | docs/api/api-contracts-v1.md: source/target path sama; pre-migration source SHA-256 prefix 73f80b96b97c79fe |

| 36 | `docs/api/authentication-and-authorization.md` | KEEP AS CANONICAL → sama | docs/api/authentication-and-authorization.md |docs/api/authentication-and-authorization.md -> dokumen canonical in-place| VERIFIED | Auth/session/MFA/CSRF wire behavior and status | docs/api/authentication-and-authorization.md: source/target path sama; pre-migration source SHA-256 prefix 054d77d9d62184f6 |

| 37 | `docs/implementation/admin-identity-frontend-integration-specification.md` | MERGE INTO → target #33 | docs/implementation/frontend-integration-specification.md |docs/implementation/frontend-integration-specification.md -> ## Integrasi frontend Admin Identity dan lifecycle staf| VERIFIED | Login/MFA/invitation/reset UI flow, session/CSRF UX | 39/39 source blocks; docs/implementation/frontend-integration-specification.md: migration marker verified; pre-migration source SHA-256 prefix 9da71f80392868d8 |

| 38 | `docs/implementation/backend-authorization-matrix.md` | KEEP AS CANONICAL → sama | docs/implementation/backend-authorization-matrix.md |docs/implementation/backend-authorization-matrix.md -> dokumen canonical in-place| VERIFIED | Permission/resource/step-up matrix | docs/implementation/backend-authorization-matrix.md: source/target path sama; pre-migration source SHA-256 prefix 2c4063ed90504457 |

| 39 | `docs/implementation/backend-data-traceability.md` | KEEP AS CANONICAL → sama | docs/implementation/backend-data-traceability.md |docs/implementation/backend-data-traceability.md -> dokumen canonical in-place| VERIFIED | Use case→data/API/permission/test/source mapping | docs/implementation/backend-data-traceability.md: source/target path sama; pre-migration source SHA-256 prefix 23ea00f61f70ca0c |

| 40 | `docs/implementation/backend-module-implementation-blueprint.md` | KEEP AS CANONICAL → same path (expanded sequencing) | docs/implementation/backend-module-implementation-blueprint.md |docs/implementation/backend-module-implementation-blueprint.md -> dokumen canonical in-place| VERIFIED | Module boundaries/DoD/dependencies | docs/implementation/backend-module-implementation-blueprint.md: source/target path sama; pre-migration source SHA-256 prefix ec9e580a3a038148 |

| 41 | `docs/implementation/backend-module-integration-contracts.md` | KEEP AS CANONICAL → sama | docs/implementation/backend-module-integration-contracts.md |docs/implementation/backend-module-integration-contracts.md -> dokumen canonical in-place| VERIFIED | Application ports/orchestration/UoW/Outbox/failure contracts | docs/implementation/backend-module-integration-contracts.md: source/target path sama; pre-migration source SHA-256 prefix 8e0922a36e61e86c |

| 42 | `docs/implementation/backend-testing-specification.md` | KEEP AS CANONICAL → same path (expanded traceability) | docs/implementation/backend-testing-specification.md |docs/implementation/backend-testing-specification.md -> dokumen canonical in-place| VERIFIED | Test strategy/scenarios/acceptance/evidence rules | docs/implementation/backend-testing-specification.md: source/target path sama; pre-migration source SHA-256 prefix 53708cc2c44baeaf |

| 43 | `docs/implementation/backend-use-case-catalog.md` | KEEP AS CANONICAL → sama | docs/implementation/backend-use-case-catalog.md |docs/implementation/backend-use-case-catalog.md -> dokumen canonical in-place| VERIFIED | Use case actors, pre/postconditions and invariants | docs/implementation/backend-use-case-catalog.md: source/target path sama; pre-migration source SHA-256 prefix 36ca13db010a517c |

| 44 | `docs/implementation/booking-public-checkout-design.md` | KEEP AS CANONICAL → sama | docs/implementation/booking-public-checkout-design.md |docs/implementation/booking-public-checkout-design.md -> dokumen canonical in-place| VERIFIED | SG-001 design and invariants | docs/implementation/booking-public-checkout-design.md: source/target path sama; pre-migration source SHA-256 prefix 08c97248a542561b |

| 45 | `docs/implementation/booking-runtime-implementation-specification.md` | KEEP AS CANONICAL → sama | docs/implementation/booking-runtime-implementation-specification.md |docs/implementation/booking-runtime-implementation-specification.md -> dokumen canonical in-place| VERIFIED | Checkout runtime requirements, privacy, grant/transaction acceptance | docs/implementation/booking-runtime-implementation-specification.md: source/target path sama; pre-migration source SHA-256 prefix 53be98f05cc8ed82 |

| 46 | `docs/implementation/cms-media-purpose-isolation-design.md` | KEEP AS CANONICAL → sama | docs/implementation/cms-media-purpose-isolation-design.md |docs/implementation/cms-media-purpose-isolation-design.md -> dokumen canonical in-place| VERIFIED | SG-008 purpose/security isolation decision/rationale | docs/implementation/cms-media-purpose-isolation-design.md: source/target path sama; pre-migration source SHA-256 prefix 164031f0c4bf4672 |

| 47 | `docs/implementation/cms-runtime-implementation-specification.md` | KEEP AS CANONICAL → same path (expanded Team profile management) | docs/implementation/cms-runtime-implementation-specification.md |docs/implementation/cms-runtime-implementation-specification.md -> dokumen canonical in-place| VERIFIED | CMS revision/template/publication lifecycle | docs/implementation/cms-runtime-implementation-specification.md: source/target path sama; pre-migration source SHA-256 prefix 6bfd604b0dd428cd |

| 48 | `docs/implementation/departure-crew-roster-specification.md` | KEEP AS CANONICAL → sama | docs/implementation/departure-crew-roster-specification.md |docs/implementation/departure-crew-roster-specification.md -> dokumen canonical in-place| VERIFIED | SG-004 roster data/API/UI acceptance | docs/implementation/departure-crew-roster-specification.md: source/target path sama; pre-migration source SHA-256 prefix 11249f6964b85df2 |

| 49 | `docs/implementation/documentation-and-test-traceability.md` | MERGE INTO → target #27 | docs/implementation/backend-testing-specification.md |docs/implementation/backend-testing-specification.md -> ## Requirement-to-test traceability dan evidence provenance| VERIFIED | Requirement→rule→invariant→test→file→execution chain, 11 priority requirements, source SHA distinction | 63/63 source blocks; docs/implementation/backend-testing-specification.md: migration marker verified; pre-migration source SHA-256 prefix db430ee2bb9e2257 |

| 50 | `docs/implementation/documentation-consolidation-assessment.md` | KEEP AS HISTORICAL → sama | docs/implementation/documentation-consolidation-assessment.md |docs/implementation/documentation-consolidation-assessment.md -> dokumen canonical in-place| VERIFIED | Assessment baseline, overlap findings, approval/provenance | docs/implementation/documentation-consolidation-assessment.md: source/target path sama; pre-migration source SHA-256 prefix bd06248f9003d01b |

| 51 | `docs/implementation/frontend-integration-specification.md` | KEEP AS CANONICAL → same path (expanded UI sections) | docs/implementation/frontend-integration-specification.md |docs/implementation/frontend-integration-specification.md -> dokumen canonical in-place| VERIFIED | Public/Admin/CMS/booking/payment integration behavior | docs/implementation/frontend-integration-specification.md: source/target path sama; pre-migration source SHA-256 prefix 3371d78479e11898 |

| 52 | `docs/implementation/identity-security-implementation-specification.md` | KEEP AS CANONICAL → same path (expanded privacy boundary) | docs/implementation/identity-security-implementation-specification.md |docs/implementation/identity-security-implementation-specification.md -> dokumen canonical in-place| VERIFIED | Security controls, crypto, MFA/CSRF, PII/security acceptance | docs/implementation/identity-security-implementation-specification.md: source/target path sama; pre-migration source SHA-256 prefix 6dc9d349ef48981c |

| 53 | `docs/implementation/implementation-readiness-matrix.md` | SPLIT INTO → targets #28 and #29 | docs/implementation/implementation-readiness-planning.md<br>docs/implementation/ImplementationProgress.md |docs/implementation/implementation-readiness-planning.md -> readiness assessment, dependencies and critical path<br>docs/implementation/ImplementationProgress.md -> §§2.1–2.2 and module status/evidence rows| PARTIAL | Readiness/gates into planning; dated task/status evidence and PR/CI baseline into checklist | Status/evidence summaries are in checklist §§2.1–2.2; detailed dated snapshots, readiness evolution and checkpoint provenance remain in source. PARTIAL retained because not every historical row was independently reconciled to source-level evidence; no history deleted. Pre-migration SHA-256 prefix 580f7eb57afc9922. |

| 54 | `docs/implementation/implementation-readiness-planning.md` | KEEP AS CANONICAL → sama | docs/implementation/implementation-readiness-planning.md |docs/implementation/implementation-readiness-planning.md -> dokumen canonical in-place| VERIFIED | Readiness A–I, 16 workstreams, dependencies, critical path/risk | docs/implementation/implementation-readiness-planning.md: source/target path sama; pre-migration source SHA-256 prefix 677ed609d7515900 |

| 55 | `docs/implementation/media-runtime-implementation-plan.md` | SPLIT INTO → targets #38 and #29 | docs/implementation/media-runtime-implementation-specification.md<br>docs/implementation/ImplementationProgress.md |docs/implementation/media-runtime-implementation-specification.md -> stable Media runtime architecture and acceptance<br>docs/implementation/ImplementationProgress.md -> §§2.1–2.2 and module 04| PARTIAL | Stable architecture/acceptance into Media Runtime Specification; PR-specific task/status/evidence into checklist | PR #137 implementation/test/environment summary is in checklist §§2.1–2.2 and module 04; detailed records remain in source. Exact-head CI and staging/VPS evidence were not independently verified; pre-migration SHA-256 prefix f5bf2521db046079. |

| 56 | `docs/implementation/media-runtime-implementation-specification.md` | KEEP AS CANONICAL → sama | docs/implementation/media-runtime-implementation-specification.md |docs/implementation/media-runtime-implementation-specification.md -> dokumen canonical in-place| VERIFIED | Media lifecycle, security, ownership, acceptance and gates | docs/implementation/media-runtime-implementation-specification.md: source/target path sama; pre-migration source SHA-256 prefix a855b762d8b29b4f |

| 57 | `docs/implementation/operational-model-v1.md` | MERGE INTO → target #6 (`docs/business/business-workflows.md`) | docs/business/business-workflows.md |docs/business/business-workflows.md -> ## Operating model V1: Manual/Core, PRE_TRIP, manifest, roster| VERIFIED | Manual vs Core operating boundary, PRE_TRIP dan offline operations, roster/manifest operating boundary, serta batas proses bisnis dan tanggung jawab operasional | 26/26 source blocks; docs/business/business-workflows.md: migration marker verified; pre-migration source SHA-256 prefix fcbccfa3f6d1c0ca |

| 58 | `docs/implementation/operational-readiness-specification.md` | KEEP AS CANONICAL → sama | docs/implementation/operational-readiness-specification.md |docs/implementation/operational-readiness-specification.md -> dokumen canonical in-place| VERIFIED | Operational configuration, deployment, worker/monitor/restore gates | docs/implementation/operational-readiness-specification.md: source/target path sama; pre-migration source SHA-256 prefix c7969cd0035a0a0a |

| 59 | `docs/implementation/README.md` | REMOVE AFTER VERIFIED MIGRATION → target #2 | docs/README.md | docs/README.md -> Backend, Frontend & Security and readiness guidance | VERIFIED | Backend index, source hierarchy and readiness criteria | canonical implementation targets dan readiness owners tertaut; incoming link=0; Protected source retained; AC-REM evidence/recommendation below; no deletion performed.; pre-migration source SHA-256 prefix 304085d67dc3e971 |

| 60 | `docs/implementation/refund-payout-exception-runtime-specification.md` | KEEP AS CANONICAL → sama | docs/implementation/refund-payout-exception-runtime-specification.md |docs/implementation/refund-payout-exception-runtime-specification.md -> dokumen canonical in-place| VERIFIED | M3B2 exception state/API/proof behavior | docs/implementation/refund-payout-exception-runtime-specification.md: source/target path sama; pre-migration source SHA-256 prefix 58215e21e21bd1e9 |

| 61 | `docs/implementation/restricted-evidence-and-checkout-upload-contract.md` | MERGE INTO → target #32 | docs/implementation/identity-security-implementation-specification.md |docs/implementation/identity-security-implementation-specification.md -> ## Materi terkonsolidasi: Kontrak Input NIK dan Perlindungan Identitas — NUN ADVENTURE V1| VERIFIED | NIK typed/encrypted, no KTP upload, RestrictedEvidence boundary and acceptance | 15/15 source blocks; docs/implementation/identity-security-implementation-specification.md: migration marker verified; pre-migration source SHA-256 prefix 2fe06cb063a51753 |

| 62 | `docs/implementation/schema-design-reconciliation-identity-and-roster.md` | SPLIT INTO ? targets #12, #10, #32, #36 | docs/domain/schema-implementation-status-and-readiness.md<br>docs/domain/postgresql-data-dictionary.md<br>docs/implementation/identity-security-implementation-specification.md<br>docs/implementation/departure-crew-roster-specification.md<br>docs/implementation/ImplementationProgress.md | Schema Status: M1A/M1B/M2E evidence; Data Dictionary: identity fields; Identity Security: policy/privacy; Roster Specification #36: roster persistence, constraints, history, API/security; Checklist: §§2.1–2.2 and modules 03/08/14 | PARTIAL | Identity abstraction, NIK/no-KTP rule, Booker nonblank CHECK, M2E roster model/invariants, CI correction note and acceptance gates | Progress/evidence summary is mapped to checklist modules 03/08/14; detailed CI correction and acceptance history remains in source. #35/#36 ownership follows §4; no schema decision changed. PARTIAL retained until source-level acceptance/evidence comparison is complete. Pre-migration SHA-256 prefix 736aa2f77408f7a2 |

| 63 | `docs/implementation/schema-gap-resolution-blueprint.md` | SPLIT INTO → targets #9–12 and #29 | docs/domain/postgresql-logical-schema.md<br>docs/domain/postgresql-data-dictionary.md<br>docs/domain/postgresql-ddl-design.md<br>docs/domain/schema-implementation-status-and-readiness.md<br>docs/implementation/ImplementationProgress.md |Logical Schema: SG decisions; Data Dictionary: participant field semantics/purpose vocabulary; DDL Design: constraints/migration targets; Schema Status: SG decisions, dependency DAG and migration provenance; Checklist: §§2.1–2.2 and modules 02–10| PARTIAL | Domain/schema decisions → schema canonical owners; progress/PR state → checklist; migration DAG retained in schema status | Relevant baseline/package evidence is summarized in checklist §§2.1–2.2; canonical migration DAG and detailed schema provenance remain in Schema Status/source. PARTIAL retained because not every dated task/status row was separately matched to exact evidence; no history deleted and no schema decision changed. Pre-migration SHA-256 prefix 6ded87b6d1aba5f6. |

| 64 | `docs/implementation/team-guide-profile-specification.md` | SPLIT INTO → targets #31 and #33 | docs/implementation/cms-runtime-implementation-specification.md<br>docs/implementation/frontend-integration-specification.md |docs/implementation/cms-runtime-implementation-specification.md -> ## TeamMemberProfile CMS ownership dan Admin lifecycle<br>docs/implementation/frontend-integration-specification.md -> ## Team Directory public dan Admin acceptance| VERIFIED | CMS owner/publication rules → CMS runtime; public cards/detail/CTA/frontend acceptance → frontend spec | 43/43 source blocks; docs/implementation/cms-runtime-implementation-specification.md: migration marker verified; docs/implementation/frontend-integration-specification.md: migration marker verified; pre-migration source SHA-256 prefix e0d69a13bd338bed |

| 65 | `docs/implementation/v1-implementation-workplan.md` | SPLIT INTO → targets #22 and #29 | docs/implementation/backend-module-implementation-blueprint.md<br>docs/implementation/ImplementationProgress.md |Backend Module Blueprint: durable sequence/dependency principles<br>Checklist: §3 and module status/dependency/evidence rows| PARTIAL | Durable sequence/dependency principles → module blueprint; workstream progress and main/PR/environment boundaries → checklist | Dependency order and invariants remain in Backend Module Blueprint; status/evidence summary is in checklist §§2.1–2.2 and §3. Historical workstream table remains in source, labeled baseline snapshot. PARTIAL retained pending source-by-source verification; pre-migration SHA-256 prefix c48d12e909e4fb92. |

| 66 | `docs/operations/backup-and-recovery-v1.md` | KEEP AS CANONICAL → sama | docs/operations/backup-and-recovery-v1.md |docs/operations/backup-and-recovery-v1.md -> dokumen canonical in-place| VERIFIED | Backup, restore/quarantine, key/recovery requirements and evidence | docs/operations/backup-and-recovery-v1.md: source/target path sama; pre-migration source SHA-256 prefix 839c7d98c2c85554 |

| 67 | `docs/operations/finance-reconciliation-importer.md` | KEEP AS CANONICAL → sama | docs/operations/finance-reconciliation-importer.md |docs/operations/finance-reconciliation-importer.md -> dokumen canonical in-place| VERIFIED | Import command boundary, credentials, input/provenance/idempotency | docs/operations/finance-reconciliation-importer.md: source/target path sama; pre-migration source SHA-256 prefix 98a9f60f558ce4cd |

| 68 | `docs/operations/local-filesystem-media-storage.md` | MERGE INTO → `docs/operations/media-runtime-provisioning.md` (target #42) | docs/operations/media-runtime-provisioning.md |docs/operations/media-runtime-provisioning.md -> ## Local filesystem media provisioning| VERIFIED | Filesystem layout, local filesystem configuration, ClamAV, private read, variants, cleanup procedure | 27/27 source blocks; docs/operations/media-runtime-provisioning.md: migration marker verified; pre-migration source SHA-256 prefix 97c5cb6a9db7907f |

| 69 | `docs/operations/media-runtime-provisioning.md` | KEEP AS CANONICAL → same path (expanded local adapter) | docs/operations/media-runtime-provisioning.md |docs/operations/media-runtime-provisioning.md -> dokumen canonical in-place| VERIFIED | Database capability identities, scanner/proxy/delivery provisioning | docs/operations/media-runtime-provisioning.md: source/target path sama; pre-migration source SHA-256 prefix 2ffe079f00459c74 |

| 70 | `docs/website/public-website-information-architecture.md` | MERGE INTO → target #33 | docs/implementation/frontend-integration-specification.md |docs/implementation/frontend-integration-specification.md -> ## Sitemap, URL, SEO, dan route acceptance| VERIFIED | Sitemap, URL, navigation, SEO/share and route behavior | 18/18 source blocks; docs/implementation/frontend-integration-specification.md: migration marker verified; pre-migration source SHA-256 prefix 8c9ebd3321683253 |

| 71 | `docs/reference-research/tiga-dewa-adventure-analysis.md` | KEEP AS SUPPORTING → sama | docs/reference-research/tiga-dewa-adventure-analysis.md |docs/reference-research/tiga-dewa-adventure-analysis.md -> dokumen canonical in-place| VERIFIED | Research source, observations and limits | docs/reference-research/tiga-dewa-adventure-analysis.md: source/target path sama; pre-migration source SHA-256 prefix 591566faffdacefa |

## 6.2 Audit rekonsiliasi sumber PARTIAL dan MIGRATED ? 17 Desember 2026





Audit ini membandingkan isi sumber pada baseline Git (`HEAD`) dengan keseluruhan target canonical yang tercantum pada ?6.1; sumber yang masih ada juga diperiksa dari working tree. Pemeriksaan mencakup bagian, keputusan/invariant unik, provenance, dan target owner. Pencocokan paragraf otomatis hanya alat bantu: perubahan struktur, pembaruan status berdasarkan owner yang lebih otoritatif, dan tabel yang dipecah diperiksa semantik. Hasil ini bukan Documentation Integrity Audit.





### Hasil audit atas 21 baris yang sebelumnya MIGRATED





| Crosswalk row | Hasil 17 Desember 2026 | Bukti ringkas |


|---:|---|---|


| 2 | VERIFIED | `docs/README.md` sekarang menautkan canonical owners, menyatakan `PASS WITH ACCEPTED GAPS`, memisahkan origin/main, PR #137, local changes dan production evidence, serta tidak mengklaim checklist tersedia. Path check seluruh nav lulus. |


| 3 | MIGRATED | Register tetap pada canonical path; historical inventory 66 dokumen dan dated audit snapshots dipertahankan, current inventory ditambahkan terpisah. Tetap MIGRATED karena 32 baris baseline berubah saat pemutakhiran status/inventory; perbedaan lama-vs-current sengaja tidak diperlakukan sebagai kesetaraan baris verbatim atau audit ulang register penuh. |


| 5 | VERIFIED | Cakupan V1, out-of-scope, feature matrix dan release exceptions dari source tercakup pada bagian scope produk; 13/13 paragraf substantif hasil normalisasi ditemukan pada target. |


| 8 | VERIFIED | Keputusan WNI/NUN vs Core, NIK/no KTP, usia/gender, PRE_TRIP, roster, rationale dan konsekuensi schema terpetakan pada Client Decisions, Business Workflows dan schema owners; crosswalk source-block evidence 29/29. File sumber tetap ada menunggu persetujuan penghapusan terpisah. |


| 12 | VERIFIED | Baseline 114 models/28 migrations pada SHA `0845c0e?`, PR #137 120/37 sebagai PR-only, CI #2659 provenance, serta batas bahwa CI bukan bukti populated/production ada pada schema status. Dua paragraf baseline yang tidak cocok persis muncul sebagai fakta yang sama pada target. |


| 13 | VERIFIED | Satu Admin Dashboard, Finance sebagai modul, surface publik/Admin dan session/origin boundary dipertahankan. Contoh permission lama dinormalisasi ke identifier yang tercantum pada Authorization Matrix; contoh lama bukan kontrak normatif. |


| 15 | VERIFIED | Kelima audit report tertaut dari docs index; cakupan, authority, accepted-decision boundary dan batas bahwa audit bukan pengganti test/security review tetap tersedia. Incoming relative link ke sumber = 0. File dipertahankan menunggu approval penghapusan. |


| 21 | VERIFIED | Historical 100-table/876-column/eight-migration snapshot dibedakan dari baseline main 114/28; scope V1, roster/manifest/no-attendance, preflight dan target-only status tercakup pada schema status serta owner bisnis/domain. |


| 26 | VERIFIED | Domain model, logical schema, dictionary, DDL, schema evidence, transaction order, lifecycle dan audit navigation dialihkan ke docs index; setiap canonical target path ada dan incoming link ke sumber = 0. File dipertahankan menunggu approval penghapusan. |


| 27 | VERIFIED | Allowlist dan transisi lifecycle, revision publication/unpublish/archive, media guards, status roster/Booking/Payment serta batas execution tercakup pada Domain Model. Perbedaan struktur heading tidak menghilangkan transisi atau invariant source. |


| 28 | VERIFIED | Ringkasan batas transaksi, aggregate-state ownership, locking/idempotency references masuk ke Transaction Specifications; 14/14 blok substantif cocok setelah normalisasi. |


| 30 | VERIFIED | Snapshot schema audit, 100 vs 114 baseline, koreksi M1A/CapacityAllocation, status migration/PR, dan daftar gap runtime/catalog tercakup pada Schema Implementation Status. Informasi target-only dan histori tetap diberi tanggal/status. |


| 31 | VERIFIED | Consumer needs, integration quality, API security, acceptance dan Finance/private-media boundaries masuk API Contracts V1; 10/10 blok substantif cocok setelah normalisasi. |


| 37 | VERIFIED | Alur UI Admin Identity, invitation/MFA/recovery, session, CSRF, role, dan frontend acceptance masuk bagian Admin Identity pada Frontend Integration Specification; 21/21 blok substantif cocok. |


| 49 | VERIFIED | Requirement-to-rule/invariant/test/source/execution provenance dan SG-001/SG-008 test traceability tercakup pada Backend Testing Specification. Tabel source dipecah ke matriks yang lebih rinci; ID `SG001-CTX-001` dan acceptance yang terkait ditemukan di target. |


| 57 | VERIFIED | Manual vs Core, PRE_TRIP offline, manifest/roster boundary, tanggung jawab NUN dan larangan attendance/check-in masuk Business Workflows; 14/14 blok substantif cocok. |


| 59 | VERIFIED | Backend specification index, canonical source hierarchy, conflict handling, readiness gates dan PR #137 authorization boundary dialihkan ke docs navigation/blueprint. Target links valid; incoming relative link ke sumber = 0. File dipertahankan menunggu approval penghapusan. |


| 61 | VERIFIED | NIK sebagai input teks terenkripsi, no KTP upload, `registered_address_ciphertext`, RestrictedEvidence separation dan security/acceptance boundary masuk Identity Security Specification; 8/8 blok substantif cocok. |


| 64 | VERIFIED | CMS ownership/revision lifecycle TeamMemberProfile dipisah dari public Team Directory, profile/detail/CTA/URL dan acceptance frontend; 28/28 blok substantif cocok pada dua target. |


| 68 | VERIFIED | Filesystem layout/configuration, ClamAV, private read, variants, cleanup dan batas provisioning masuk Media Runtime Provisioning; 16/16 blok substantif cocok. Tidak dipindah ke Finance Importer. |


| 70 | VERIFIED | Sitemap, canonical URL, navigation, SEO/share metadata, route behavior dan acceptance masuk Frontend Integration Specification; 9/9 blok substantif cocok. |





Dari 21 status MIGRATED sebelum audit ini, 20 kini VERIFIED dan satu (#3) tetap MIGRATED dengan alasan di atas. Status VERIFIED pada empat protected sources hanya mengesahkan pemetaan isi/navigasi; tidak menghapus file atau memberi persetujuan penghapusan.





### Rekonsiliasi lima sumber PARTIAL





| Row / source | Bagian yang sudah dipetakan | Isi yang tetap di sumber dan alasan | Status/dampak |


|---|---|---|---|


| 53 - implementation-readiness-matrix.md | Baseline/readiness per area, V1 decisions and boundaries in implementation-readiness-planning.md; status/evidence summary in checklist sections 2.1-2.2 and module rows. | Audit snapshots dated 10-16 December, readiness count evolution, PR/workstream history, and sections 9-13 evidence remain in the source. Canonical schema/API/security/operations evidence stays with those owners. The earlier comparison did not assert full historical equivalence. | PARTIAL; summary mapped, but historical rows were not all independently verified; no loss confirmed. |


| 55 - media-runtime-implementation-plan.md | Stable boundaries, architecture, lifecycle, file policy, API scopes, exclusions and acceptance -> Media Runtime Specification; nine-stage dependency sequence -> its §13; PR #137 summary -> checklist section 2.1/module 04. | Detailed PR #137 inventory, tests and environment evidence remain in source. They are not promoted to main or environment proof; frontend UI authority remains Frontend Specification. | PARTIAL; exact-head CI and staging evidence not independently verified, and detailed branch records were not all checked item-by-item. |


| 62 - schema-design-reconciliation-identity-and-roster.md | Identity fields/policy -> Data Dictionary and Identity Security; M1A/M1B/M2E evidence -> Schema Status; roster fields/constraints/history/API/security -> Departure Crew Roster #36; progress summary -> checklist modules 03/08/14. | Mapping #35/#36 follows §4: Booking Runtime #35, Roster #36. CI-comment correction and detailed acceptance/progress history remain in source. | PARTIAL; summary mapped, source-level evidence review remains open; no schema/domain decision changed. |


| 63 - schema-gap-resolution-blueprint.md | SG-001/003/004/008 logical decisions, field semantics, DDL constraints and migration DAG -> Logical Schema, Data Dictionary, DDL Design and Schema Status; package evidence summary -> checklist sections 2.1-2.2/modules 02-10. | Detailed migration DAG, source supersession history and dated task/work-package state remain in canonical schema owners/source. Main, PR #137 and target design remain separate. | PARTIAL; dated work/status rows not all matched to exact evidence; no schema decision changed. |


| 65 - v1-implementation-workplan.md | Durable sequence, dependencies, participant/manifest boundaries, invariants and source references -> Backend Module Blueprint; dependency/progress summary -> checklist section 3 and module rows. | Historical workstream table remains as a baseline snapshot and is not a second active tracker. | PARTIAL; source-by-source verification remains open; no history deleted. |





Tidak ada keputusan bisnis/schema baru dibuat. Ketidaksesuaian ID roster telah dikoreksi berdasarkan canonical owner pada §4: Booking Runtime adalah #35 dan Departure Crew Roster adalah #36. Checklist pusat dibuat pada Module Breakdown / Checklist Design dan menerima ringkasan progres pada tahap Progress Migration & Documentation Cleanup. Kelima sumber tetap PARTIAL karena detail historis/progress tertentu masih dipertahankan dan belum diverifikasi item-per-item; status crosswalk tidak dinaikkan.

### AC-REM evidence — sumber tetap dipertahankan

| Source file | Target penerima konten | Bukti pemeriksaan | Status penghapusan |
|---|---|---|---|
| `docs/business/nun-schema-gap-decision-brief.md` | Client Decisions, Business Workflows, Logical Schema, Data Dictionary, DDL Design, Schema Status | Rationale WNI vs reusable Core, no-KTP, usia/gender, PRE_TRIP/roster dan dampak schema ditautkan pada row 8; 29/29 source blocks tercatat; incoming relative links = 0. | Isi VERIFIED; file tetap ada sampai persetujuan eksplisit. |
| `docs/audits/README.md` | `docs/README.md` — Audits & References | Lima audit report tertaut; batas authority/accepted decisions dipindahkan; incoming relative links = 0. | Isi VERIFIED; file tetap ada sampai persetujuan eksplisit. |
| `docs/domain/README.md` | `docs/README.md` — Domain & Database, hierarchy dan reading order | Domain Model → Transactions → Logical Schema → Dictionary → DDL → Schema Status tertaut; incoming relative links = 0. | Isi VERIFIED; file tetap ada sampai persetujuan eksplisit. |
| `docs/implementation/README.md` | `docs/README.md` — Backend, Frontend & Security; canonical details pada dokumen masing-masing | Backend/runtime/test/readiness owners tertaut; frontend NOT VERIFIED dan readiness bukan progress tracker; incoming relative links = 0. | Isi VERIFIED; file tetap ada sampai persetujuan eksplisit. |

Crosswalk verification tidak merupakan izin penghapusan. Tidak ada dari empat file tersebut yang dihapus dalam tahap ini.
