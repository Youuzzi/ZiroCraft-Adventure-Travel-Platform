# Register Audit dan Kematangan Dokumentasi

> Status: register diperbarui 16 Desember 2026; baseline audit Docs-First dimulai 9 Desember 2026. Hasil final Docs-First per 16 Desember 2026 adalah **PASS WITH ACCEPTED GAPS**. Ini adalah sign-off dokumentasi, bukan implementation readiness atau production readiness. Pernyataan status yang lebih lama di snapshot/checkpoint berikut dipertahankan sebagai riwayat pada tanggalnya. Register ini adalah alat kendali audit, bukan pernyataan bahwa seluruh dokumen telah selesai atau siap implementasi.

## Current inventory — Documentation Consolidation Execution

Status setelah konsolidasi dokumentasi: **58 file Markdown fisik** di repository (57 di `docs/` dan root `README.md`). Target architecture menyediakan 50 path: 49 file target saat ini tersedia; `implementation-progress-checklist.md` sengaja belum dibuat karena berada pada tahap Module Breakdown/Checklist Design dan Progress Migration. Empat sumber berstatus `REMOVE AFTER VERIFIED MIGRATION` tetap dipertahankan menunggu persetujuan penghapusan eksplisit. Lima source documents split yang masih menyimpan progress/history atau acceptance notes untuk tahap berikutnya juga dipertahankan: `implementation-readiness-matrix.md`, `media-runtime-implementation-plan.md`, `schema-design-reconciliation-identity-and-roster.md`, `schema-gap-resolution-blueprint.md`, dan `v1-implementation-workplan.md`. Lima belas sumber lain telah dikonsolidasikan ke target dan dihapus setelah content-block crosswalk serta referensi relatif dialihkan. Inventory 66 dokumen isi dan tabel status audit di bawah tetap menjadi historical baseline; ia tidak ditimpa oleh hitungan current inventory ini.

Crosswalk execution per 71 source path, status migrasi, target section, unique information dan bukti verifikasi berada pada §6.1 [Target Documentation Architecture](./implementation/target-documentation-architecture.md). Status migrasi tidak menaikkan status audit FULL/PARTIAL dan tidak menyatakan implementation atau production readiness.

## Tujuan

Historical audit inventory per 15 Desember 2026 mencakup 69 file Markdown: 66 dokumen isi yang terdaftar dan valid, ditambah 3 dokumen administratif di luar tabel isi, yaitu `README.md`, `docs/README.md`, dan register ini. Dari 66 dokumen isi pada snapshot itu, 23 berstatus `FULL AUDIT COMPLETE` dan 43 `PARTIAL CROSS-AUDIT`; tidak ada status lain atau path register yang tidak valid. Lima dokumen isi yang sebelumnya terlewat telah masuk register. Angka tersebut adalah baseline audit historis, bukan jumlah file fisik setelah konsolidasi. Angka historis pada catatan kemajuan di bawah adalah snapshot tanggal masing-masing dan tidak menggantikan status audit baseline. Seluruh dokumen parsial pada snapshot tetap memiliki bagian/cross-audit/evidence yang belum selesai; status audit tersebut tidak diangkat oleh konsolidasi ini.

## Standar bahasa

Narasi, penjelasan, judul bagian, label tabel, dan instruksi menggunakan Bahasa Indonesia. Istilah teknis yang mapan, nama produk/domain/model/field/enum, identifier, endpoint, HTTP header, permission code, standar, nama teknologi, payload, serta source code dipertahankan dalam English bila penerjemahan berisiko mengubah arti.

## Hierarki sumber kebenaran

1. **Register Keputusan Bisnis** menjadi sumber keputusan bisnis NUN yang telah dikonfirmasi serta materi onboarding/legal-operasional yang masih menunggu; jangan menganggap materi tersebut sebagai keputusan bisnis wajib yang memblokir desain.
2. **Product & Business Specification** menetapkan tujuan, ruang lingkup, aktor, dan perjalanan proses. Peta workflow tidak menggantikan aturan domain.
3. **Domain Specification** menjadi sumber invariant, ownership, aturan domain, dan lifecycle setiap aggregate.
4. **Database Specification** menetapkan pemetaan persistence dan perlindungan integritas; constraint database tidak boleh diam-diam menciptakan kebijakan bisnis baru.
5. **Transaction Specification** menjadi sumber batas atomisitas, urutan operasi, locking, concurrency, idempotency, rollback, dan side effect.
6. **API Specification** menjadi sumber kontrak transport eksternal: endpoint, DTO, auth, permission, validation, response, error, dan OpenAPI.
7. **Application & Integration Specification** menetapkan use case, port antarmodul, orchestration, event, Outbox, dan adapter provider.
8. **Security Specification** menetapkan kontrol lintas lapisan, threat model, perlindungan data, audit, dan security acceptance criteria.
9. **Testing & Acceptance Specification** menetapkan bukti minimum dan release gate untuk setiap kontrak.

Jika dua dokumen bertentangan, hierarki ini membantu menentukan pemilik keputusan, tetapi tidak membenarkan mengabaikan konflik. Buat rekonsiliasi eksplisit dan perbarui semua dokumen turunan yang terdampak sebelum implementasi.

## Klarifikasi otoritas business workflow

`business-workflows.md` adalah **peta perjalanan proses end-to-end**, bukan spesifikasi bisnis awal yang menunggu domain selesai dan bukan sumber otoritatif untuk semua detail. Dokumen tersebut merangkum aktor, urutan proses, dan hasil lintas domain. Keputusan NUN mengikuti Client Decision Register; invariant/lifecycle mengikuti spesifikasi domain; transaksi mengikuti Transaction Specifications; bentuk HTTP mengikuti API contracts. Perubahan alur wajib direkonsiliasi dengan seluruh sumber tersebut.

## Daftar dokumen dan status audit

Status awal seluruh baris adalah **Belum diaudit penuh**. Perubahan bahasa atau satu perbaikan lokal tidak otomatis menandakan dokumen matang.

### Product

| Dokumen | Fokus audit | Status |
|---|---|---|
| `product/product-vision-and-requirements.md` | Tujuan produk, pengguna, kebutuhan, batas produk, kriteria keberhasilan | Audit penuh selesai; sinkronisasi lintas kontrak akhir tetap menjadi gerbang Docs-First |
| `product/v1-feature-scope.md` | In-scope/out-of-scope V1, prioritas, dependensi, acceptance | Audit penuh selesai; Team Directory V1, DP 50%, KTP/NIK, H-3, finance-lite, dan out-of-scope diselaraskan |

### Business

| Dokumen | Fokus audit | Status |
|---|---|---|
| `business/business-workflows.md` | Peta proses end-to-end dan rujukan sumber aturan | Audit penuh selesai; alur publik/Booking/Payment/Operations/Finance selaras; kepemilikan TeamMemberProfile dikoreksi terpisah dari Page/CrewProfile |
| `business/client-decisions-and-open-items.md` | Keputusan terkonfirmasi, pending, pemilik keputusan, dampak | FULL AUDIT COMPLETE — keputusan DP, H-3, refund/reschedule, One Day Trip, CMS, dan operasional tetap konsisten; daftar referensi SG-004 dikoreksi agar tidak menyebut persistence/backend M2E sebagai belum ada; gap UI/staging tetap dipisahkan |
| `business/nun-schema-gap-decision-brief.md` | Keputusan gap schema dan konsistensi dengan register utama | Audit penuh terdahulu diverifikasi terhadap register: WNI/usia/checkout Booker, no KTP upload, PRE_TRIP offline, dan roster sederhana tetap konsisten; tidak ada perubahan keputusan |

### Architecture

| Dokumen | Fokus audit | Status |
|---|---|---|
| `architecture/backend-system-architecture.md` | Modular monolith, batas domain, runtime, dependensi | Audit penuh terdahulu diverifikasi; runtime `main` diringkas dengan subset M2E, M3E/M3F, dan M3B/M3B2 selain Identity/Health; CMS/Catalog/Media dan Team Directory pada PR #137 dibedakan dari target; modular monolith dan database-per-client tetap konsisten |
| `architecture/deployment-and-data-isolation.md` | Database-per-client, konfigurasi, deployment, backup/recovery | Audit penuh terdahulu diverifikasi; workload identity `SYSTEM_WORKER` tetap target arsitektur; Media SQL capability roles dipastikan hanya pada rancangan/runtime PR #137, bukan `main`; Finance `SYSTEM_IMPORT` memakai login khusus `finance_reconciliation_importer`; RCJ independen tidak termasuk V1; provider/infrastruktur tetap gerbang deployment |
| `architecture/engineering-quality-strategy.md` | Quality gates, CI, observability, release evidence | Audit penuh selesai; CI Rush aktif diverifikasi terhadap workflow; perintah format tersedia tetapi format check belum menjadi step CI |
| `architecture/prisma-schema-implementation-status.md` | Akurasi status schema/migration terhadap branch main | Audit penuh selesai; 114 Prisma models/tables dan 28 migration directories diverifikasi terhadap main; SG-008 trigger families diklasifikasikan ulang |
| `architecture/public-admin-finance-architecture.md` | Boundary website publik, Admin, Finance, session/origin | FULL AUDIT COMPLETE — boundary satu Admin Dashboard/Finance dalam modular monolith dipertahankan; permission examples dikoreksi agar cocok dengan Authorization Matrix dan tidak menyiratkan customer PaymentSubmission/verification NUN V1; Team Directory PR #137 dipisahkan dari `main` |
| `architecture/technology-selection.md` | Stack, versi, alasan pemilihan, batas dan konsekuensi | Audit penuh selesai; Node 26/Rush 5.182.1/PNPM 10.27.0/NestJS 12/Prisma 7/PostgreSQL 18.7 telah dikonfirmasi pada `main` melalui PR #120 dan CI #2383; format CI dibedakan dari script lokal |

### Domain

| Dokumen | Fokus audit | Status |
|---|---|---|
| `domain/domain-model-and-data-ownership.md` | Aggregate, entity, ownership, relasi, data sensitivity | Audit penuh selesai; seluruh domain ownership, entity catalog, relasi lintas domain, NIK-only checkout, fixed DP 50%, participant allocation/refund/forfeiture, CrewProfile vs CrewAssignment/TeamMemberProfile, manifest tanpa attendance, empat typed Finance reconciliation source, PaymentExceptionReturnPayoutAttempt, RefundPayoutException, MediaAssetUploadIntent target refs, pemisahan domain CMS vs Media, dan MediaModule cross-domain ownership, FinanceReportExportJob, FinanceEvidenceArchive/source map, dan target RetentionSubject/Assignment direkonsiliasi terhadap Logical Schema, Data Dictionary, DDL, Transaction Specifications, API, dan keputusan NUN; seluruh 3 relative links valid; schema/migration/runtime tetap terpisah dari status desain |
| `domain/postgresql-logical-schema.md` | Logical model dan relasi lintas domain | Cross-audit Team Directory, TeamMemberProfile vs CrewProfile, media revision binding, typed reconciliation, dan Finance archive; Retention generic typed Booking/Participant dibedakan dari registry polymorphic MediaAsset-only PR #137; status M2A, M1B, M1D, M3A dikoreksi sesuai `main`; seluruh domain/relasi dan source/runtime evidence belum diaudit penuh |
| `domain/postgresql-data-dictionary.md` | Field, tipe, nullability, default, semantics | PARTIAL CROSS-AUDIT — status TeamMemberProfile/Media/Retention dipisahkan antara `main`, PR #137, dan target generik; §12 dikoreksi karena persistence roster M2E sudah tersedia di `main`; semua field, FK, constraint, serta populated preflight/runtime belum diverifikasi penuh |
| `domain/postgresql-ddl-design.md` | DDL, constraint, index, trigger, migration strategy | PARTIAL CROSS-AUDIT — target Team Directory/Media/Retention/Finance archive tetap dipisahkan dari `main`; penutup M2E/M3E/M3F diperjelas sebagai sudah merged; seluruh DDL, dependency, dan populated-target preflight belum diaudit penuh |
| `domain/schema-ddl-audit.md` | Bukti keselarasan schema, DDL, migration, catalog | Cross-audit SG-001 KTP cleanup, fixed DP probe, catalog assertion, Team Directory gate, FK CapacityAllocation, MediaAsset lifecycle, dan migration DAG; koreksi perbedaan sembilan association/reference paths vs lima purpose-association triggers/13 trigger SG-008; RefundPayoutException Payment-owned sesuai §13; baseline `main` terbaru 114 models/tables dan 28 migration directories pada exact commit `0845c0eb`; exact object/migration verification tetap parsial karena populated-target/production catalog, provider/storage, dan full field-level DDL/runtime evidence belum diperiksa |
| `domain/ddl-readiness-and-open-decisions.md` | Readiness, preflight, keputusan terbuka sebelum DDL | Status baseline `main` 114 models/tables dan 28 migration directories; generic Booking/Participant Retention tetap target terpisah dari MediaAsset-only scope PR #137; TeamMemberProfile schema/backend tersedia pada branch PR #137, bukan `main`; legal basis/category duration, populated-target preflight, provider object version, key recovery, deployment dan restore evidence tetap gerbang operasional |
| `domain/status-lifecycle-catalog.md` | Allowlist, state machine, lifecycle transitions | Audit penuh sebelumnya tetap berlaku; cross-audit tambahan memperbaiki M1D UNIQUE payout guard, M2A persistence grants yang telah tersedia pada `main`, serta TeamMemberProfile schema/runtime yang berada pada branch PR #137; UI/staging tetap terpisah. Tidak ada perubahan keputusan lifecycle bisnis; generic Retention tetap dibedakan dari MediaAsset cleanup PR #137 |
| `domain/transaction-and-state-boundaries.md` | Batas aggregate, state, atomic operation | Audit penuh selesai; reschedule row dipindahkan ke tabel utama dan COMPLETED vs ABORTED dipisah tanpa Booking/Payment side effect pada abort |
| `domain/transaction-specifications.md` | Lock, idempotency, rollback, concurrency, side effect | Cross-audit ABORTED, PaymentException, PrivateTrip closure, history, Finance typed-source/Outbox/Media; koreksi status M1A KTP cleanup dan M1D unique payout guard sesuai `main`; M2A access grant persistence tersedia tetapi runtime cookie/routes tetap gate; complete use-case lock/rollback/concurrency audit dan executable evidence masih terbuka |
| `domain/README.md` | Indeks, urutan baca, otoritas dokumen domain | Audit penuh selesai; indeks domain dan rujukan dokumen cocok dengan struktur aktual |

### API

| Dokumen | Fokus audit | Status |
|---|---|---|
| `api/api-and-integration-requirements.md` | Kebutuhan API, consumer, integration boundary | PARTIAL CROSS-AUDIT — dibaca penuh; keputusan DP 50% dipastikan konsisten dengan sumber bisnis; OpenAPI/route coverage dan traceability lintas kelompok masih perlu audit penuh. |
| `api/api-contracts-v1.md` | Indeks kontrak, convention, endpoint inventory | PARTIAL CROSS-AUDIT — dibaca penuh; status `main`/PR dipisahkan dan blanket runtime claim dikoreksi; endpoint/DTO/error lintas authorization, traceability, dan tests masih perlu final cross-audit. |
| `api/api-contracts-booking-payment-v1.md` | Booking, checkout, payment, refund API | PARTIAL CROSS-AUDIT — status audit penuh terdahulu ditinjau ulang; keputusan DP tepat 50% ditegaskan; Booking/checkout/Midtrans runtime belum tersedia di `main`, sementara DTO/traceability dan pengujian lintas kelompok masih perlu audit penuh. |
| `api/api-contracts-cms-catalog-scheduling-v1.md` | CMS, Catalog, Pricing, Scheduling API | PARTIAL CROSS-AUDIT — target dan wire runtime PR #137 dibaca penuh; source `main` tidak memuat modul CMS/Media/Catalog; OpenAPI/DTO, authorization, tests, dan deployment evidence lintas dokumen menunggu final cross-audit. |
| `api/api-contracts-operations-finance-outbox-v1.md` | Operations, Crew, Finance, Outbox API | PARTIAL CROSS-AUDIT — dibaca penuh; subset M2E/M3B/M3B2/M3E/M3F diverifikasi pada `main`; route DTO/error lengkap, test traceability, dan readiness lintas dokumen masih menunggu final cross-audit. |
| `api/authentication-and-authorization.md` | Auth/session/MFA API dan access contract | PARTIAL CROSS-AUDIT — global Origin/Referer middleware dan route synchronizer-CSRF dibedakan; M2E Crew memiliki Origin-policy mitigasi tetapi tidak memenuhi kontrak synchronizer-token; route/negative-permission, deployment, dan E2E crosswalk masih terbuka. |

### Implementation, application, integration, security, dan testing

| Dokumen | Fokus audit | Status |
|---|---|---|
| `implementation/backend-module-implementation-blueprint.md` | Boundary, module ownership, dependency, DoD, TeamMemberProfile CMS ownership | PARTIAL CROSS-AUDIT — daftar modul membedakan subset runtime `main` dan PR #137; klaim SG-004/SG-005 sebagai blocker schema dan CSRF hanya Origin/Referer middleware dikoreksi; source `main` menunjukkan CSRF guard eksplisit belum terbukti pada CrewProfile/CrewRoster M2E; route/security coverage penuh dan acceptance traceability lintas kelompok masih terbuka |
| `implementation/backend-module-integration-contracts.md` | Application ports, orchestration, events, failure, TeamMemberProfile public/admin boundaries | PARTIAL CROSS-AUDIT — diaudit ulang sebagai sumber Architecture: Modular Monolith, owner/read-write ports, transaction context, lock order, idempotency, error, audit, Outbox, Booking/Private Trip, Finance, dan Media boundary direkonsiliasi lintas kelompok. Stable largest-remainder allocation ditegaskan; section checklist progres diubah menjadi invariant/dependency kontrak dan status `origin/main`/PR #137 dipisahkan. Tetap parsial karena kontrak lintas-modul masih target dan membutuhkan final traceability penerimaan serta implementation/test/operational evidence; status tidak dipromosikan hanya karena kontrak diedit. |
| `implementation/backend-use-case-catalog.md` | Actor, precondition, outcome, invariant, tests | Cross-audit OPS-007, BKG-016 PrivateTrip Request closure, CMS-019/CAT-011 MakeMediaPublic, SEC-001..003 Legal Hold/Retention, IAM-009, dan IAM-014; IAM-011 First Owner bootstrap kini ditandai telah diimplementasikan pada branch PR #137 (deployment command satu kali), bukan belum dibuat; IAM-014 role grant/revoke dibedakan dari `main`; asumsi cache permission dihapus karena runtime V1 membaca ulang assignment dari database; OPS-007 memakai permission `crew.read/manage`, `crew.pii.read`, `operations.crew.roster.read/manage`; CrewAssignment actual tidak digunakan/dibuat/dibaca/diubah/diekspose pada NUN V1; PAY-009/FIN-001/FIN-005/FIN-007 mencakup empat typed canonical source; full use-case review pending |
| `implementation/backend-authorization-matrix.md` | Actor, permission, scope, step-up, negative tests | Cross-audit V1 authorization mencakup Private Trip closure, CMS/Catalog media manager, IAM-008/009/014, CrewAssignment deferred, scope/step-up/audit proof RETURN_FUNDS, dan worker principal `SYSTEM_WORKER`; permission identifier API telah dicocokkan dan mapped ke acceptance scenarios; status User/role dibaca ulang dari database tanpa permission cache lintas-request; full negative-combination review dan runtime evidence tetap parsial |
| `implementation/backend-data-traceability.md` | Use case ke model, API, permission, test evidence | Cross-audit parsial: M2A access grants, M2B invitation/password-reset, M2D participant lifecycle, M2E roster, M3A–M3C, M3E/F persistence/runtime status direkonsiliasi; CapacityAllocation persistence ada pada `main` tetapi Scheduling orchestration belum; BKG-010 worker belum tersedia; IAM-014/Owner bootstrap dan Media/CMS/Team Directory berada pada PR #137; worker memakai `SYSTEM_WORKER` per instalasi, Finance SYSTEM_IMPORT login DB khusus; generic Retention tetap terpisah dari MediaAsset cleanup; full semantic traceability dan runtime evidence masih perlu audit penuh |
| `implementation/backend-testing-specification.md` | Test layers, scenario, evidence, release gates | PARTIAL CROSS-AUDIT — acceptance scenarios bukan bukti seluruh test executable/lulus. Inventory `origin/main`: 24 TypeScript spec/test files, 18 SQL files di `prisma/tests`, 2 SQL preflight di direktori terpisah, dan 1 JSON fixture. CMS/Media/Team Directory runtime/test source dan simulasi backup lokal yang terlihat pada branch audit adalah PR-only; checkout/Midtrans/refund calculator/browser E2E tetap tidak terbukti di `main`. SQL CI paths telah dicocokkan dengan tree `origin/main`; definisi workflow bukan bukti run sukses untuk SHA yang diaudit. M1 SQL memeriksa DP tepat 50%; M3A probes bukan eksekusi allocator/refund calculator. Test Origin middleware tersedia, tetapi route-level synchronizer-token coverage CrewProfile/CrewRoster belum terbukti. Cross-audit dan execution evidence masih terbuka |
| `implementation/implementation-readiness-matrix.md` | Kesiapan desain/schema/runtime yang dibedakan | PARTIAL CROSS-AUDIT — baseline `origin/main` SHA 0845c0e dipisahkan dari PR #137; matriks kini memakai inventory 66 dokumen (23 full/43 partial) dan menilai 7 dimensi readiness tanpa menyatakan production ready. Core Booking/Payment/Frontend, integration/E2E, route-level CSRF, generic retention, key recovery, restore/PITR, deployment dan incident evidence tetap gap; seluruh owner/acceptance gates belum tertutup oleh bukti runtime/operasional. |
| `implementation/operational-model-v1.md` | SOP operasional yang termasuk/di luar Core | Audit penuh selesai; seluruh 98 baris dicocokkan dengan keputusan bisnis, Business Workflows, Feature Scope, dan schema/Operations boundary; PRE_TRIP/attendance tetap offline, NIK tanpa KTP upload, roster sederhana, CrewAssignment deferred |
| `implementation/operational-readiness-specification.md` | Readiness scope dan pemisahan aktivitas offline | PARTIAL CROSS-AUDIT — target operasional dipisahkan dari `origin/main`; Media local filesystem/ClamAV, CMS runtime, dan backup lokal tetap PR #137. Retention checklist kini membatasi aktivasi pada policy/provenance yang disetujui dan menyatakan generic Booking/Participant/Finance retention belum tersedia; provider/VPS/secrets, CSRF/E2E, backup/restore/PITR, key recovery, incident drill, RPO/RTO dan runbook ownership tetap perlu evidence. |
| `implementation/cms-runtime-implementation-specification.md` | CMS use cases, revision, media, public read, TeamMemberProfile | Cross-audit TeamMemberProfile lifecycle/publication/cache, MakeMediaPublic, scanner delivery-revocation latch + updated_at/outbox, SG-008 association taxonomy, dan typed Payment proof target; branch PR #137 telah menyediakan CMS Page fixed templates, TeamMemberProfile Admin/Public, dan Media backend; UI Admin/website, staging/provider, serta E2E lintas domain tetap terpisah; 75 CMS/Catalog acceptance scenarios dan CMS-TEAM-026 ditautkan; audit konten penuh seluruh CMS test matrix masih diperlukan |
| `implementation/identity-security-implementation-specification.md` | Identity, session, MFA, authorization, audit | PARTIAL CROSS-AUDIT — Identity/MFA synchronizer guard, global Origin policy, Finance/Refund exception route guards, dan M2E Crew Origin-only mitigation dibedakan; tidak ada cache permission; IAM-014/Owner bootstrap PR #137; generic PII retention, key/restore, route coverage, dan E2E tetap gap |
| `implementation/admin-identity-frontend-integration-specification.md` | Admin identity frontend, session/MFA UX, API integration, security states | Audit penuh selesai; backend invitation/password-reset tersedia pada `main` melalui PR #131, IAM-014/First Owner bootstrap berada pada PR #137; UI Admin dan E2E tetap target terpisah; selaras dengan Auth API, Identity Security, Authorization Matrix, dan FEA acceptance IDs |
| `implementation/restricted-evidence-and-checkout-upload-contract.md` | Perlindungan NIK sebagai PII; batas Restricted Evidence generik dan tidak adanya upload KTP pada NUN V1 | Audit penuh selesai; NIK typed/encrypted/masked, M1A pada `main` telah menghapus TemporaryRestrictedUpload dan guard/constraint KTP-specific sehingga tidak perlu migration cleanup kedua; historical external objects, bila ada, ditangani melalui populated-database/provider-object preflight dan disposition terverifikasi; NUN V1 tidak memiliki customer payment-proof upload/PaymentSubmission/PAYMENT_PROOF |
| `implementation/team-guide-profile-specification.md` | Direktori publik tim/pemandu, CMS management, profile detail, WhatsApp CTA | Audit penuh selesai; TeamMemberProfile terpisah dari CrewProfile, CTA/permissions/media/schema/API selaras; TEAM_DIRECTORY page content dipisahkan dari profile list; PageRevision menyimpan title/intro/teamSummary editorial dengan field/type allowlist; GET /public/team-members hanya mengembalikan profile cards; CMS-TEAM-026 menguji published-source separation; rating/review validation direkonsiliasi |
| `implementation/booking-public-checkout-design.md` | Anonymous checkout, Booker, participant, intake | Cross-audit memperbaiki DP tepat 50%, lifecycle ACTIVE/CANCELLED/FORFEITED M2D, alamat `registered_address_ciphertext`, dan source `main` vs PR #137; bagian migration KTP lama diringkas menjadi hasil final M1A dan preflight object eksternal, bukan instruksi migration kedua; review SG-001 penuh dan runtime checkout tetap gerbang terpisah |
| `implementation/booking-runtime-implementation-specification.md` | Checkout runtime boundaries dan acceptance | Cross-audit anonymous checkout/access grants, participants[]/NIK-only, no KTP upload/attendance, fixed DP 50%, 15-minute initial expiry, H-3 forfeiture, late-payment reconciliation, and Private Offer acceptance; subbagian 3.1 Akses Booker dinest di bawah section 3; full DTO/error/transaction trace remains open |
| `implementation/frontend-integration-specification.md` | Frontend contracts, privacy, upload flows | PARTIAL CROSS-AUDIT — kontrak checkout/Team Directory/Media/Identity dibedakan dari runtime; UI tidak ditemukan pada `origin/main` atau PR #137 dalam repository ini; arah Premium Adventure Editorial dan sumber konten terkelola diperjelas; backend checkout belum ada di `main`, CMS/Media/Team Directory hanya PR #137; UI/E2E dan seluruh route-to-permission-to-test traceability tetap terbuka |
| `implementation/documentation-and-test-traceability.md` | Traceability dan completion gates SG-001/008 | PARTIAL CROSS-AUDIT — crosswalk prioritas kini menghubungkan requirement, rule, API/schema invariant, test case, test source main, dan execution/operational evidence; baris tanpa source/run menyatakannya secara eksplisit. Checkout/Midtrans, refund/reschedule runtime, Private Trip acceptance, manifest, route-level CSRF penuh, browser E2E, generic retention/deletion, dan production restore/PITR tetap memerlukan test atau bukti. Pemetaan dokumentasi diperbaiki; status tidak dinaikkan karena test/execution evidence belum lengkap |
| `implementation/departure-crew-roster-specification.md` | Roster lifecycle, API/UI, history, audit | Cross-audit memperjelas CrewAssignment tidak digunakan/dibuat/dibaca/diubah/diekspose pada NUN V1; model/API roster M2E tersedia pada `main`, sehingga istilah “usulan” diganti menjadi kontrak yang telah diterapkan; UI Admin tetap terpisah; permission, idempotency, expectedVersion, race/deactivation dan privacy boundaries tetap perlu audit konten penuh |
| `implementation/cms-media-purpose-isolation-design.md` | Media purpose, visibility, ownership, policy | Cross-audit 9 reference paths/13 baseline triggers; typed `payment_exception_return_payout_attempt_id` M3B dan `refund_payout_exception_id` M3B2 dikoreksi; TeamMemberProfile association/trigger dan MediaAsset latch/version/tombstone ditandai sebagai branch PR #137, bukan `main`; PAYMENT_PROOF tetap ekstensi manual generik non-NUN V1; audit penuh masih berjalan |
| `implementation/media-runtime-implementation-specification.md` | Storage, scanner, delivery, cleanup, security | FR-02/FR-03 dikoreksi: typed PaymentException/RefundPayoutException persistence M3B/M3B2 tersedia pada `main`, sedangkan shared Media Runtime/proof upload flow tetap PR #137; M1A telah menghapus schema KTP-specific, sementara populated DB/object-storage historical preflight tetap gate. CI #3327 adalah bukti historis branch PR pada code head `fc641e2`, bukan `main` atau head audit terkini; staging/VPS/restore/E2E tetap gate |
| `implementation/media-runtime-implementation-plan.md` | Tahapan runtime, dependency, acceptance evidence | Cross-audit trigger inventory 13 dan typed proof target M3B2 di `main`; PageRevisionMedia CMS Page dan TeamMemberProfile revision association serta E2E CMS Page local ditambahkan pada PR #137; Gallery/Navigation dan Catalog product/package associations masih gap; worker identity V1 dan capability DB roles Media dibatasi sesuai kebutuhan SQL; audit plan penuh masih berjalan |
| `implementation/schema-design-reconciliation-identity-and-roster.md` | Identity abstraction, roster persistence, migration | PARTIAL CROSS-AUDIT — klaim M1B Booker nonblank CHECK yang sebelumnya disebut target dikoreksi: `bookers_full_name_nonblank_ck` tersedia di `origin/main`; M1A cleanup dan M2E roster tetap tersedia; generic identity-document policy tetap target lintas instalasi; full cross-audit dan populated-database verification masih terbuka |
| `implementation/schema-gap-resolution-blueprint.md` | Schema gaps, safe migration, dependencies | Cross-audit memperbaiki status M3B2/M3C yang sudah tersedia pada `main`, M3E Expense void, M3F FinanceAdjustment reversal, serta membedakan RetentionSubject/Assignment khusus Media pada PR #137 dari target generik Booking/Participant dan Finance archive; no migration authorized; populated preflight and full gap audit remain open |
| `implementation/v1-implementation-workplan.md` | Urutan modul, dependencies, gates, scope | Cross-audit workstream status against main/schema, Docs-First gate, SG-001/SG-004/SG-008 blockers, no PRE_TRIP/attendance, Team Directory, Finance exception-return and coordinated release gates; dependency DAG and all module readiness proofs still need full audit |
| `implementation/README.md` | Indeks dan urutan baca spesifikasi implementasi | Audit penuh selesai; indeks implementasi dan semua rujukan relatif cocok dengan dokumen aktual; Docs-First gate tetap eksplisit |

### Audit dan referensi

| Dokumen | Fokus audit | Status |
|---|---|---|
| `audits/README.md` | Indeks audit dan status tindak lanjut | Audit penuh selesai; contoh blocker refund lama dikoreksi karena refund schedule telah CONFIRMED dan tidak menghalangi desain V1 |
| `audits/cms-publication-versioning-media-audit.md` | CMS revision, publication, media, public delivery | Cross-audit Page/SiteConfiguration/TravelProduct vs additive TeamMemberProfile lifecycle, immutable revision/media, CLEAN+PUBLIC delivery, pointer/cache invalidation, and SG-008 purpose/claim boundaries; full catalog/API/acceptance evidence remains open |
| `audits/departure-trip-execution-lifecycle-audit.md` | Departure, execution, roster, history lifecycle | Cross-audit ABORTED SOP internal, CrewAssignment schema deferred di luar V1, serta append-only Departure History correction endpoint/OPS-HISTORY-017; audit lifecycle penuh masih berjalan |
| `audits/finance-outbox-reconciliation-audit.md` | Finance facts, Outbox, reconciliation | Cross-audit participant allocation/collectibleBalance, cancellation/refund/forfeiture, Expense/adjustment, PaymentException RETURN_FUNDS, RefundPayoutException, Outbox dan Notification; empat typed reconciliation source serta cash-out metrics telah diverifikasi; klaim lama UNIQUE refund_id belum ada dikoreksi sesuai M1D `refund_payouts_one_success_per_refund_uq` yang tersedia pada `main`; full DDL/API/test coverage tetap perlu audit penuh |
| `audits/identity-access-audit-trail.md` | Identity/access, auditability, sensitive actions | Cross-audit staff-only identity vs anonymous Booker/participant, TOTP/recovery/step-up, IAM-008/009, IAM-014 role delegation PR #137, invitation/password-reset PR #131, First Owner bootstrap PR #137, NIK encryption/masking/redaction, Restricted Evidence exclusion from NUN V1, dan operational gates; route-level authorization, staff lifecycle, key recovery, dan full E2E evidence tetap perlu audit |
| `audits/private-trip-request-offer-lifecycle-audit.md` | PrivateTripRequest/Offer lifecycle dan conversion | Cross-audit Request/Offer snapshot/composite constraints, no capacity hold before acceptance, Request-scoped grant, Offer expiry/acceptance lock order, Request closure + SENT withdrawal, atomic Booking/Departure/GROUP allocation, participants[]/Booker attestation and payment contract; full API/DB concurrency evidence remains open |
| `reference-research/tiga-dewa-adventure-analysis.md` | Referensi eksternal, fakta vs asumsi, relevansi | Audit penuh selesai; fakta referensi dipisahkan dari scope NUN; rekomendasi artikel/blog ditegaskan di luar V1 |
| `website/public-website-information-architecture.md` | Sitemap, page ownership, route, public content | Audit penuh selesai; public/admin routes, Team Directory, Finance origin, dan out-of-scope selaras; PrivateTrip access grant persistence M2A tersedia pada `main`, sedangkan cookie/route runtime tetap gate sebelum UI diaktifkan |

### Dokumen operasional dan runtime yang sebelumnya belum tercantum

| Dokumen | Fokus audit | Status |
|---|---|---|
| `implementation/refund-payout-exception-runtime-specification.md` | Runtime Payment untuk RefundPayoutException, typed proof, API, dan bukti test | Status M3B2 persistence/lifecycle dikoreksi tersedia pada `main`; proof upload/completion/scanning tetap memakai shared Media Runtime PR #137 yang belum merge. Cross-audit ownership, typed proof, API/service telah dilakukan; lock/transaction, seluruh negative cases, migration/preflight, dan deployment evidence masih perlu audit penuh |
| `operations/backup-and-recovery-v1.md` | Kontrak backup PostgreSQL/media, off-site, export, restore, dan quarantine | PARTIAL CROSS-AUDIT — local encrypted create/verify command hanya pada PR #137, bukan `origin/main`; target automatic/off-site backup, CMS export/history, restore/PITR, key recovery, dan restore drill belum tersedia/terverifikasi |
| `operations/finance-reconciliation-importer.md` | Workload identity, typed source, import batch, idempotency, dan audit | Cross-audit parsial; command, package script, typed source allowlist, database trigger/session_user, dedicated importer DB login yang dibatasi SQL, idempotency, dan AuditEvent telah diperiksa. FR-01 direkonsiliasi: kolom Prisma/migration `VARCHAR(180)`, validasi command maksimal 160 karakter; Data Dictionary dan DDL Design kini mengikuti schema main. Full negative/concurrency tests dan production credential provisioning masih perlu audit |
| `operations/local-filesystem-media-storage.md` | Storage lokal, upload, private read, ClamAV, variants, cleanup, dan public delivery | Cross-audit parsial; local adapter, ClamAV, image variants, public delivery, dan cleanup telah diperiksa; DB capability logins `media_cleanup`/`media_variant` adalah boundary SQL untuk worker in-process, bukan service worker terpisah. Filesystem hardening, resource envelope/lease, reverse proxy, backup/restore, dan VPS verification tetap perlu audit |
| `operations/media-runtime-provisioning.md` | Provisioning role database, scanner, delivery, cleanup, dan provider boundary | Cross-audit parsial; dokumen ditandai sebagai provisioning untuk Media Runtime branch PR #137, bukan `main`; konfigurasi local V1, worker DB capability roles, dan provider-only cache invalidation boundary telah diperiksa. Seluruh grant/catalog privileges, credential provisioning, dan staging/VPS role mapping masih perlu audit |

## Kriteria penutupan audit per dokumen

Sebuah dokumen baru dapat dinyatakan matang bila:
- Bahasa naratif konsisten Bahasa Indonesia dan istilah teknis dipertahankan dengan tepat.
- Tujuan, ruang lingkup, status rancangan/implementasi, dan otoritas dokumen dinyatakan jelas.
- Tidak bertentangan dengan keputusan klien yang terkonfirmasi.
- Semua keputusan terbuka memiliki status, dampak, dan pihak yang harus memutuskan.
- Entity, field, lifecycle, API, permission, transaksi, integrasi, serta test references konsisten dengan dokumen terkait.
- Contoh dan payload sesuai kontrak yang dinyatakan.
- Tidak ada placeholder, asumsi tersembunyi, atau klaim implementasi tanpa bukti.
- Link internal valid dan dokumen tercantum pada indeks.
- Ada acceptance criteria dan traceability yang dapat diperiksa.

## Snapshot historis status program Docs-First — 15 Desember 2026

- **Inventaris pada snapshot tanggal tersebut:** 66 dokumen isi substantif, 1 register audit, dan 1 indeks utama; saat itu register mencatat 24 audit penuh dan 42 cross-audit parsial. Snapshot ini telah disupersede oleh inventory final di bagian awal register, yaitu 23 `FULL AUDIT COMPLETE` dan 43 `PARTIAL CROSS-AUDIT`. Rekonsiliasi 15 Desember masih berlangsung dan bukan bukti bahwa seluruh dokumen partial telah diperiksa ulang penuh.
- **Perapihan bahasa dan editorial:** belum ditutup secara global; masih perlu final sweep istilah, status, tanggal, contoh, dan klaim implementasi.
- **Product/Business/Domain/Database:** keputusan bisnis V1 dan banyak invariant/domain/DDL target telah direkonsiliasi. Audit source `main` mencakup baseline 114 model dan 28 migration directories serta gap schema yang tercatat. Ini bukan bukti populated production DB atau target deployment sudah dipreflight; catalog/data preflight tetap wajib sebelum migration.
- **API contract:** kontrak endpoint, DTO, permission, error, ownership, dan integrasi telah banyak dicross-check. Machine-readable OpenAPI generation/validation serta final route-to-use-case-to-permission traceability masih perlu ditutup pada tahap implementasi/integration readiness; jangan menganggap draft contract sebagai runtime.
- **Application/Integration/Security/Testing:** kontrak target dan acceptance ID tersedia untuk banyak domain, termasuk proxy/CSRF/workload/provider/tenant/RBAC, Finance/Retention/Media. Namun beberapa dokumen masih berstatus cross-audit parsial, acceptance masih specification-only, dan runtime/security/E2E/provider/deployment evidence belum tersedia.
- **Audit silang dan readiness sign-off pada snapshot tersebut:** belum selesai. Angka 42 status parsial pada snapshot ini tidak lagi menjadi hitungan terkini; audit status final dan gap menggunakan inventory di bagian awal register.
- **CI:** Main CI post-merge #2659 pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` berstatus SUCCESS. Setiap perubahan dokumen pada PR #137 setelah head terakhir tetap memerlukan CI exact-head baru sebelum PR dianggap tervalidasi.

Jangan memulai implementasi modul bisnis hanya karena satu kelompok dokumen atau CI sudah hijau. Perubahan implementasi nantinya harus merujuk versi kontrak yang sudah disetujui.

## Temuan audit menyeluruh — putaran awal 9 Desember 2026

Pada baseline `main` sebelum PR #81, inventaris berisi **60 berkas Markdown di bawah `docs/`**, terdiri dari **59 dokumen isi dan 1 indeks utama**. Head PR #81 menambahkan tiga berkas: dua dokumen isi (`admin-identity-frontend-integration-specification.md` dan `team-guide-profile-specification.md`) serta register audit. Karena itu, head PR berisi **63 berkas Markdown**: **61 dokumen isi yang tercantum dalam inventaris**, 1 register audit, dan 1 indeks utama `docs/README.md`. Tidak ada dasar untuk menyebut audit semantik seluruh dokumen telah selesai hanya karena inventaris tersedia.

### Temuan lintas kelompok

1. **Bahasa belum memenuhi standar.** Sejumlah dokumen masih memakai judul, status, uraian, tabel, dan instruksi berbahasa Inggris. Masalah paling jelas terdapat pada kontrak API Booking/Payment, kontrak API CMS/Catalog/Scheduling, kontrak API Operations/Finance/Outbox, brief keputusan schema NUN, matriks kesiapan implementasi, dokumen traceability SG-001/SG-008, spesifikasi integrasi frontend, desain rekonsiliasi schema, dan spesifikasi runtime SG-001/SG-008. Istilah teknis dan identifier tetap dipertahankan; narasi harus diterjemahkan.
2. **Status dokumen tidak selalu mencerminkan kematangan terbaru.** Beberapa dokumen masih menyebut dirinya sebagai spesifikasi awal, blueprint yang belum direkonsiliasi, atau baseline tanggal 4–8 Desember. Status harus diperiksa terhadap keputusan 9 Desember dan isi aktual `main`, bukan sekadar mengganti tanggal.
3. **Keputusan bisnis dan status pending tercampur.** Register keputusan awal mencampur keputusan CLOSED, kebijakan operasional, dan pekerjaan engineering. Setelah keputusan Owner 10 Desember 2026, kebijakan refund peserta, reschedule, H-3/H-0 forfeiture, input NIK tanpa foto KTP, dan penghapusan unpaid share peserta CANCELLED dari collectibleBalance telah dicatat sebagai CONFIRMED/CLOSED. Tidak ada OPEN DECISION bisnis yang tersisa untuk workflow Core V1. Penanganan peserta dan remedy komersial ketika TripExecution ABORTED setelah perjalanan dimulai adalah SOP/internal NUN, bukan scope workflow sistem. Sisa item lain tetap onboarding atau SLA publik opsional.
4. **Batas operasional V1 rawan kembali melebar.** Sejumlah dokumen integrasi/readiness masih memakai istilah PRE_TRIP, attendance, readiness, atau coordination tanpa selalu menegaskan bahwa koordinasi peserta/kru, konfirmasi kehadiran, dan kesiapan operasional dilakukan NUN secara offline. Audit wajib memastikan tidak ada checklist, attendance state, approval, evidence center, atau READY gate yang kembali masuk ke Core.
5. **Status rancangan, schema, runtime, dan deployment harus dipisahkan.** Dokumen readiness dan implementasi harus membedakan desain yang disepakati, struktur Prisma/migration yang sudah ada di `main`, runtime yang benar-benar tersedia, integrasi provider/storage yang belum aktif, dan bukti deployment. Jangan menyimpulkan fitur siap hanya karena schema atau CI tersedia.
6. **Referensi dan otoritas lintas dokumen perlu diperiksa.** Setiap aturan harus menunjuk sumber yang benar: keputusan bisnis ke register keputusan, invariant/lifecycle ke domain, persistence ke schema/data dictionary/DDL, atomisitas ke spesifikasi transaksi, transport ke API, orchestration ke spesifikasi aplikasi/integrasi, kontrol ke security, dan bukti penerimaan ke testing.
7. **Referensi TigaDewa adalah acuan UI/UX, bukan sumber kebijakan bisnis NUN.** Dokumen riset harus memisahkan observasi tampilan/navigasi dari asumsi fitur dan tidak menjadikannya dasar untuk menanyakan struktur website kepada NUN. ZiroCraft bertanggung jawab merancang UI/UX dengan referensi tersebut.

### Temuan khusus pada baseline awal — bukan status audit terkini

| Dokumen/kelompok | Temuan pada baseline awal | Tindak lanjut saat temuan awal (status terkini lihat inventaris di atas) |
|---|---|---|
| `implementation/documentation-and-test-traceability.md` dan `implementation/frontend-integration-specification.md` | Hampir seluruh narasi berbahasa Inggris | Terjemahkan dan validasi traceability terhadap kontrak yang berlaku |
| `domain/postgresql-data-dictionary.md`, `domain/postgresql-logical-schema.md`, `domain/postgresql-ddl-design.md` | Dokumen besar dengan campuran istilah teknis dan narasi; angka/status bertanggal perlu diverifikasi terhadap schema/migration terbaru | Audit field, constraint, migration, dan tanggal; jangan mengubah identifier |
| `architecture/prisma-schema-implementation-status.md` dan `domain/ddl-readiness-and-open-decisions.md` | Status schema perlu disinkronkan dengan perubahan PR/migration terbaru | Hitung ulang dari `main`; bedakan fakta repo dari rencana |
| `reference-research/tiga-dewa-adventure-analysis.md` dan `website/public-website-information-architecture.md` | Harus menjaga pemisahan referensi UI/UX, arsitektur yang dirancang ZiroCraft, dan konten yang dikelola NUN | Pastikan tidak ada permintaan agar NUN menentukan sitemap/UI atau mengisi keputusan teknis |

### Urutan pelaksanaan perbaikan

1. Rekonsiliasi semua keputusan dan batas operasional; selesaikan konflik yang memengaruhi dokumen turunan.
2. Perbaiki dokumen Product dan Business sebagai landasan.
3. Rekonsiliasi Domain, Database, Lifecycle, dan Transaction terhadap schema/migration `main`.
4. Audit dan terjemahkan seluruh API contract; cocokkan setiap endpoint dan payload.
5. Audit Application, Integration, Security, dan Testing serta seluruh traceability.
6. Audit Architecture, Deployment, Website, Reference Research, indeks, tautan, dan status implementasi.
7. Jalankan pemeriksaan akhir lintas dokumen. Status matang hanya diberikan setelah semua dependensi dan acceptance evidence terpenuhi.

### Aturan pembaruan status

Status tabel dokumen tetap **Belum diaudit penuh** sampai isi dokumen selesai diperiksa dan konflik lintas dokumen ditutup. Temuan pada bagian ini adalah temuan putaran awal, bukan daftar lengkap seluruh cacat. Perbaikan bahasa tidak boleh dianggap sebagai penutupan audit semantik.

## Catatan kemajuan revisi — 9 Desember 2026

Pada head PR #81 saat ini, perubahan mencakup 59 berkas Markdown: 57 dokumen isi dari baseline `main`, indeks `docs/README.md`, dan register audit ini. Dua dokumen isi baseline lainnya telah diperiksa dan belum memerlukan perubahan substansi. Perubahan tersebut merupakan koreksi awal dan **tidak berarti audit seluruh 59 dokumen isi dari baseline `main` telah selesai**.

### Dokumen yang sudah disentuh pada putaran pertama dan rekonsiliasi keputusan Owner

- `api/api-and-integration-requirements.md`
- `api/api-contracts-booking-payment-v1.md`
- `api/api-contracts-cms-catalog-scheduling-v1.md`
- `api/api-contracts-operations-finance-outbox-v1.md`
- `api/api-contracts-v1.md`
- `api/authentication-and-authorization.md`
- `architecture/backend-system-architecture.md`
- `architecture/deployment-and-data-isolation.md`
- `architecture/prisma-schema-implementation-status.md`
- `architecture/public-admin-finance-architecture.md`
- `audits/README.md`
- `audits/cms-publication-versioning-media-audit.md`
- `audits/departure-trip-execution-lifecycle-audit.md`
- `audits/finance-outbox-reconciliation-audit.md`
- `audits/identity-access-audit-trail.md`
- `business/business-workflows.md`
- `business/client-decisions-and-open-items.md`
- `business/nun-schema-gap-decision-brief.md`
- `domain/ddl-readiness-and-open-decisions.md`
- `domain/domain-model-and-data-ownership.md`
- `domain/postgresql-data-dictionary.md`
- `domain/postgresql-ddl-design.md`
- `domain/postgresql-logical-schema.md`
- `domain/schema-ddl-audit.md`
- `domain/status-lifecycle-catalog.md`
- `domain/transaction-and-state-boundaries.md`
- `domain/transaction-specifications.md`
- `implementation/README.md`
- `implementation/backend-authorization-matrix.md`
- `implementation/backend-data-traceability.md`
- `implementation/backend-module-implementation-blueprint.md`
- `implementation/backend-module-integration-contracts.md`
- `implementation/backend-testing-specification.md`
- `implementation/backend-use-case-catalog.md`
- `implementation/cms-runtime-implementation-specification.md`
- `implementation/identity-security-implementation-specification.md`
- `implementation/implementation-readiness-matrix.md`
- `implementation/operational-readiness-specification.md`
- `implementation/restricted-evidence-and-checkout-upload-contract.md`
- `implementation/schema-design-reconciliation-identity-and-roster.md`
- `implementation/schema-gap-resolution-blueprint.md`
- `implementation/booking-public-checkout-design.md`
- `implementation/booking-runtime-implementation-specification.md`
- `implementation/documentation-and-test-traceability.md`
- `implementation/frontend-integration-specification.md`
- `implementation/departure-crew-roster-specification.md`
- `implementation/cms-media-purpose-isolation-design.md`
- `implementation/media-runtime-implementation-specification.md`
- `implementation/media-runtime-implementation-plan.md`
- `implementation/v1-implementation-workplan.md`
- `product/product-vision-and-requirements.md`
- `product/v1-feature-scope.md`
- `reference-research/tiga-dewa-adventure-analysis.md`
- `website/public-website-information-architecture.md`

### Dokumen yang telah diperiksa tanpa perubahan substansi

- `architecture/engineering-quality-strategy.md`
- `architecture/technology-selection.md`
- `audits/private-trip-request-offer-lifecycle-audit.md`
- `domain/README.md`
- `implementation/operational-model-v1.md`

### Koreksi semantik penting pada putaran pertama

1. Menghapus registrasi attendance/Operations port dari alur konfirmasi Booking; manifest hanya membaca Booking CONFIRMED dan CapacityAllocation eligible.
2. Menghapus ketergantungan konfirmasi WNI-only pada sign-off operasional tambahan; WNI-only sudah merupakan keputusan V1 yang CONFIRMED.
3. Menghapus asumsi bahwa label peran kru perlu menunggu konfirmasi kosakata NUN; label memang teks bebas yang dapat diedit Admin.
4. Memindahkan mekanisme pelepasan kapasitas, under/overpayment exception, partial/multiple payout default, provider, dan permission separation dari daftar pertanyaan NUN ke tanggung jawab engineering atau baseline V1.
5. Memisahkan pembatalan yang diminta peserta dari pembatalan oleh NUN; kebijakan refund/reschedule/forfeiture peserta telah dikonfirmasi Owner pada 9 Desember 2026.
6. Memisahkan expiry instruksi awal 15 menit dari tenggat BALANCE H-3; keputusan H-3 kini final: peserta yang tidak melunasi, slot, dan dana yang sudah dibayar hangus tanpa refund.
7. Memperbarui payment plan terbaru: kebijakan NUN adalah DP tepat 50%; pilihan sistem hanya DP 50% atau FULL 100%; client tidak memilih persentase/nominal DP dan backend menghitung DP 50% otomatis.
8. Menghapus upload foto/scan KTP dari NUN V1. Peserta hanya mengetik NIK; NIK tetap dienkripsi, dimasking, dan dibatasi sebagai PII. Restricted Evidence generik hanya dipertahankan bila policy instalasi lain benar-benar memerlukannya.
9. Menegaskan bahwa PRE_TRIP readiness, attendance/check-in, dan koordinasi kru/peserta tetap di luar Core V1.
10. Menambahkan gerbang Docs-First: tidak ada implementasi runtime modul bisnis sampai audit seluruh dokumentasi dan kontrak lintas modul ditutup.

### Cakupan yang masih harus dikerjakan

- **API:** selesaikan terjemahan narasi dan audit endpoint satu per satu pada seluruh kontrak; verifikasi DTO, error, auth, lifecycle, transaction, concurrency, idempotency, audit, dan OpenAPI.
- **Domain/Database:** audit penuh data dictionary, logical schema, DDL, FK/CHECK/trigger/index, status/lifecycle, transaksi, serta seluruh angka/status yang mungkin sudah tertinggal.
- **Application/Integration/Security/Testing:** audit seluruh use case, modul, integrasi, permission, threat boundary, test ID, acceptance criteria, dan status implementasi.
- **Product/Business/Website/Architecture/Reference:** pastikan tidak ada desain lama, asumsi konten yang harus diisi ZiroCraft, pertanyaan yang sudah terjawab, atau permintaan agar NUN merancang UI/UX.
- **Indeks/tautan:** verifikasi seluruh relative link, rujukan dokumen, judul, nomor bagian, dan otoritas sumber.

Dokumen yang belum diubah tetap masuk antrean audit. Dokumen yang sudah diubah juga belum boleh diberi status matang sebelum pemeriksaan isi lengkap dan rekonsiliasi silang selesai.

## Catatan kemajuan audit silang API, Domain, Database, dan Integrasi — 9 Desember 2026

### Pemeriksaan kontrak API

- Empat dokumen kontrak API diperiksa sebagai satu kumpulan: kontrak ringkasan V1, Booking/Payment, CMS/Catalog/Scheduling, serta Operations/Finance/Outbox.
- Pemindaian menemukan 220 baris endpoint dan 175 route unik setelah normalisasi parameter path. Sebanyak 45 baris berulang berada antara dokumen ringkasan lintas domain dan dokumen detail Operations/Finance; tidak ditemukan duplikasi route di dalam satu dokumen.
- `api-contracts-v1.md` sekarang secara eksplisit menjadi ringkasan lintas domain; kontrak detail tiap domain menjadi sumber kebenaran untuk request/response, validasi, error, transaksi, dan keamanan.
- Nama parameter path pada route ringkasan dan detail diselaraskan. Pemeriksaan ulang tidak menemukan perbedaan nama placeholder untuk route yang sama.
- Seluruh tabel endpoint diperiksa jumlah kolomnya; ketidaksesuaian kolom pada tabel Restricted Evidence dan Refund payout proof diperbaiki.
- Definisi endpoint upload KTP dihapus dari kontrak NUN V1; checkout hanya mengirim NIK sebagai teks. M1A pada PR #128 telah menghapus artefak schema/migration upload KTP dan guard KTP-specific dari `main`.
- Konflik ringkasan API Expense attachment, Crew creation, step-up void, dan Outbox replay diselaraskan dengan kontrak detail.



### Temuan rekonsiliasi skema lintas dokumen — 10 Desember 2026
5. Audit siklus hidup Private Trip Request/Offer sebelumnya masih menyatakan beberapa invariant belum tersedia dan kebijakan pembatalan/refund belum diputuskan. Setelah memeriksa Prisma dan migration `main`, snapshot `participant_count`, composite FK Booking–Offer, aritmetika Offer line, unique accepted Offer, dan unique Booking per Offer telah tersedia; runtime acceptance/locking tetap belum ada. Audit diperbarui untuk memisahkan schema yang sudah ada dari pekerjaan runtime dan mengikuti policy refund yang telah CONFIRMED.
6. Pemeriksaan tautan lokal Markdown pada seluruh 61 berkas `docs/` tidak menemukan path internal yang hilang. Pemeriksaan ini memvalidasi keberadaan path file/direktori, bukan keberadaan setiap anchor heading.
7. Dokumen pemilihan teknologi PostgreSQL diverifikasi terhadap sumber resmi: PostgreSQL 19.0 dirilis 19 November 2026, PostgreSQL 18.7 dirilis 12 November 2026, dan masa dukung major 18/19 dicantumkan sesuai kebijakan versi resmi. Baseline V1 tetap PostgreSQL 18.7; tautan release notes resmi ditambahkan.
8. Cross-audit lifecycle peserta menemukan gap schema tambahan: Prisma `main` masih membatasi `BookingParticipant.status=ACTIVE`; `BookingCancellationRequest` belum memiliki `scope_type`/`participant_id` dan hanya memiliki satu partial unique request aktif per Booking. Target docs kini menetapkan CANCELLED/FORFEITED, scope BOOKING/PARTICIPANT, dua partial unique index, mutual exclusion di bawah Booking lock, concurrency tests BKG-CANCEL-013..017; CapacityAllocation release tetap aksi Admin terpisah, bukan efek otomatis dari approval cancellation, serta invariant `Booking.participant_count` sebagai snapshot awal (bukan jumlah peserta ACTIVE setelah pembatalan). `CapacityAllocation.capacity_units` tetap terpisah dan tidak berubah otomatis.




1. `PublicBookingAccessGrant` telah tersedia pada schema/migration `main` melalui M2A. DDL dan kontrak kini harus dibaca sebagai persistence yang tersedia; route/cookie runtime, security, dan E2E tetap merupakan gerbang terpisah.
2. M1D pada PR #128 telah menegakkan satu payout sukses per Refund melalui unique guard pada `main`; percobaan gagal tetap dicatat pada `RefundPayoutAttempt`. Runtime payout end-to-end dan populated-database preflight tetap dinilai terpisah.
3. M3B2 telah menambahkan `media_asset_upload_intents.payment_exception_return_payout_attempt_id` dan typed proof binding ke schema/migration `main`. Upload completion/scanning tetap bergantung pada Media Runtime yang berada di PR #137 dan belum merge.
4. Inventaris head PR #81 adalah 63 berkas Markdown (61 dokumen isi + 1 register audit + 1 indeks); angka baseline `main` sebelum PR #81 tetap 60 berkas (59 dokumen isi + 1 indeks).

### Temuan lintas domain baru yang sudah dicatat

1. **API-ACCESS-001 — akses Booker setelah checkout:** M2A telah menambahkan `PublicBookingAccessGrant` ke schema/migration `main`. Grant ini terpisah dari `PublicCheckoutContext`; route/cookie runtime, expiry/revocation, security, dan E2E tetap merupakan gerbang runtime.
2. **API-ACCESS-002 — akses Private Trip Request/Offer:** M2A telah menambahkan `PublicPrivateTripRequestAccessGrant` ke schema/migration `main`. Grant hash-only tetap berscope satu Request; provisioning cookie, public read/accept/decline runtime, expiry/revocation, dan E2E harus diverifikasi. Tidak ada akun pelanggan, OTP, magic link, atau participant-intake link.
3. **PAY-EXCEPTION-001 — under/overpayment:** M3B/M3B2 telah menyediakan persistence dan backend lifecycle PaymentException, PaymentExceptionApplication, PaymentExceptionResolution, PaymentExceptionReturnPayoutAttempt, serta RefundPayoutException pada `main`. Adapter Midtrans, integrasi Media Runtime PR #137, dan bukti E2E/deployment tetap merupakan gerbang terpisah.

### Perbaikan lintas dokumen pada putaran ini

- `transaction-and-state-boundaries.md` diringkas menjadi peta batas transaksi dan merujuk spesifikasi transaksi/lifecycle kanonis; daftar keputusan yang sebelumnya berulang tidak lagi menjadi sumber kedua.
- Register keputusan bisnis, Data Dictionary, dan Spesifikasi Transaksi diselaraskan untuk refund Tigadewa, pembatalan/reschedule per peserta, H-3/H-0 forfeiture, input NIK tanpa upload KTP, Midtrans, harga pembangunan, dan onboarding. Ledger alokasi peserta, refund multi-sumber DP/BALANCE, dan adjustment append-only ditambahkan pada Domain/Database/API/Testing. SLA refund publik tidak dijanjikan pada V1.
- Narasi teknis pada beberapa kontrak API, transaksi, schema, authorization, dan integrasi diterjemahkan ke Bahasa Indonesia. Identifier, enum, field, route, permission, dan istilah teknis tetap dipertahankan.
- Register onboarding NUN dipisahkan dari keputusan desain: hanya identitas brand final, kontak resmi, dan domain bila sudah ada yang perlu dikumpulkan; UI/UX menjadi tanggung jawab ZiroCraft dengan referensi Tiga Dewa Adventure; konten bisnis diisi NUN melalui CMS/Catalog.
- Kontrak akses Private Trip Request/Offer melalui `PublicPrivateTripRequestAccessGrant` hash-only dan endpoint public read/accept/decline telah ditetapkan pada API, schema, otorisasi, traceability, readiness, dan testing; migration/runtime belum dibuat.
- Seluruh perubahan tetap berupa dokumentasi. Tidak ada Prisma schema, migration, database, atau runtime yang diubah.

### Gerbang yang belum ditutup

- API belum matang: API-ACCESS-001 masih membutuhkan review final; API-ACCESS-002 dan PAY-EXCEPTION-001 telah memiliki kontrak desain, tetapi migration/runtime belum tersedia. Review DTO/error/status/auth/transaction/idempotency/concurrency/OpenAPI seluruh endpoint masih harus diselesaikan.
- Database belum matang: target additive baru belum boleh dianggap tersedia pada `main`; identity abstraction generik dan roster SG-004 tetap memiliki gerbang terpisah.
- Application/Integration/Security/Testing belum boleh dinyatakan lengkap sebelum seluruh use case kritis memiliki kontrak dan acceptance evidence yang konsisten.
- Audit bahasa seluruh dokumen pada PR #81 masih berlanjut. Pemeriksaan kandidat kalimat berbahasa Inggris harus diteruskan pada kelompok dokumen yang belum diperiksa secara rinci.
- PR #81 tetap Draft dan belum digabung ke `main`; status CI hanya boleh dilaporkan berdasarkan workflow run yang terkait dengan head terbaru.


## Rekonsiliasi keputusan Owner — 9 Desember 2026

Keputusan berikut menjadi baseline terbaru dan mengesampingkan uraian lama yang bertentangan pada dokumen turunan:
- Refund peserta: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0%, dihitung dari nominal yang sudah dibayar untuk peserta terkait.
- Pembatalan satu peserta hanya memengaruhi peserta tersebut; slot hangus dan tidak dialihkan otomatis. Peserta lain dalam Booking yang sama tetap berjalan jika kewajiban mereka terpenuhi.
- Reschedule maksimal satu kali, minimal H-7 sebelum jadwal awal, tanpa biaya tambahan, mengikuti ketersediaan, dan harga sama.
- Tidak melunasi sampai H-3: peserta terkait, slotnya, dan seluruh dana yang sudah dibayar untuk peserta tersebut hangus tanpa refund. Tidak ada toleransi otomatis karena masih berkomunikasi dengan Admin.
- Pembatalan H-0: tidak ada refund dan slot peserta hangus.
- Tidak ada unggahan foto/scan KTP pada NUN V1. Peserta memasukkan NIK 16 digit sebagai teks; NIK tetap PII sensitif.
- Midtrans adalah integrasi pembayaran otomatis V1 dan termasuk harga pembangunan Rp7.800.000. Biaya transaksi provider ditanggung NUN. Akun merchant belum dimiliki NUN; pendaftaran memakai dokumen Owner dan rekening settlement atas nama Owner.
- Domain dan hosting di luar harga pembangunan. Kontak resmi dan brand asset menyusul sebagai materi onboarding.

### Dampak desain yang wajib ditutup ZiroCraft
1. PaymentObligation/provider settlement tetap agregat per Booking, sedangkan refund/forfeiture berlaku per peserta. Pengguna menyetujui desain ledger alokasi nominal internal per peserta dari price snapshot dan setiap transaksi agregat terverifikasi. Ledger bukan transaksi provider individual; algoritme, pembulatan, ceiling refund, locking, idempotency, koreksi append-only, dan rekonsiliasi wajib dimatangkan lintas Domain/Database/API/Testing.
2. **Snapshot historis sebelum M2D:** BookingParticipant hanya memiliki status ACTIVE. M2D kini menyediakan lifecycle ACTIVE/CANCELLED/FORFEITED dan cancellation scope BOOKING/PARTICIPANT pada schema/migration `main`.
3. M2D telah menyediakan scope cancellation BOOKING/PARTICIPANT dan relasi peserta yang dibatasi ke Booking yang sama pada schema/migration `main`; runtime review/locking tetap perlu diverifikasi.
4. Slot peserta yang hangus tidak dialihkan otomatis dan CapacityAllocation tidak dilepas otomatis oleh keputusan cancellation; Admin melakukan penyesuaian terotorisasi sesuai kebijakan kapasitas.
5. **Snapshot historis sebelum M1A / PR #128:** schema lama memiliki TemporaryRestrictedUpload dan guard KTP_FRONT. M1A telah menghapus artefak tersebut dari schema/migration `main`; PR dokumentasi tidak mengubah runtime.

## Catatan kemajuan audit silang lanjutan — 10 Desember 2026

Putaran ini menelusuri kontradiksi yang tersisa pada Security, Testing, API, Domain/Database, dan Application/Integration. Perbaikan berikut telah diterapkan pada branch PR #81:

Catatan historis 10 Desember 2026 — status DP dan schema sebelum M1B: saat itu pilihan sistem telah dibatasi ke FULL 100% atau DP 50%, tetapi constraint legacy masih mengizinkan rentang >=50% dan <100%. Kondisi tersebut telah disupersede oleh M1B yang kini tersedia pada `main` dan menegakkan equality 50%; jangan gunakan catatan ini sebagai status terkini.

- Kontrak API umum tidak lagi menggambarkan Restricted Evidence sebagai pencarian KTP atau kebutuhan checkout NUN. Restricted Evidence dijelaskan sebagai subsistem generik opsional untuk instalasi yang memang membutuhkannya.
- Kontrak integrasi tidak lagi merujuk unggahan Restricted Evidence yang terikat checkout sebagai schema gap SG-001.
- Kontrak frontend SG-001 tidak lagi mensyaratkan evidence CLEAN untuk setiap peserta, tidak lagi mengelola evidence slot/upload intent pada form peserta, dan memisahkan upload bukti pembayaran/media dari checkout identitas.
- Blueprint SG-001 tidak lagi mensyaratkan bukti KTP, scanner, claim evidence, atau upload authorization sebagai bagian dari checkout. Pengujian scanner dan upload privat diarahkan ke SG-008 untuk purpose media yang benar-benar menggunakannya.
- Spesifikasi runtime SG-001 dibersihkan dari ketergantungan Restricted Evidence storage/scanner dan participant-intake service. Checkout hanya menggunakan context/participant slots untuk input langsung. Catatan historis bahwa bukti pembayaran mengikuti upload Media telah superseded untuk NUN V1: Midtrans otomatis tidak memakai upload bukti, PaymentSubmission, atau PAYMENT_PROOF MediaAsset; hanya refund payout manual dan lampiran Finance yang memakai media privat sesuai purpose.
- API, authorization, testing, readiness, dan traceability menandai Restricted Evidence sebagai capability generik opsional per instalasi; endpoint/permission/storage-nya tidak diaktifkan dan bukan blocker NUN V1. PAYMENT_PROOF hanya generic manual-payment extension dan tidak digunakan pada NUN V1 Midtrans; REFUND_PROOF dan EXPENSE_ATTACHMENT tetap menggunakan private MediaAsset SG-008.
- Traceability SG-001 diselaraskan: PaymentObligation dan transaksi provider tetap agregat per Booking, sementara ledger alokasi immutable per peserta tetap wajib untuk paid-share, saldo, refund, dan forfeiture. Tidak ada PaymentObligation/transaksi provider individual per peserta.
- Blueprint implementasi modul dan workflow bisnis diselaraskan terhadap ledger alokasi peserta serta policy refund/reschedule/H-3 yang telah dikonfirmasi Owner. Persetujuan policy dan snapshot sebelum checkout berbayar menjadi gerbang publikasi/teknis, bukan keputusan bisnis yang masih menunggu NUN.
- Checklist SG-001 diperbarui agar tidak lagi menyebut keputusan refund atau konsekuensi H-3 sebagai pending.

Audit ini masih bersifat audit silang terarah, bukan sign-off penuh untuk seluruh dokumen. Pemeriksaan semantik seluruh API endpoint, DDL/Data Dictionary, matriks authorization, integrasi, acceptance tests, dan normalisasi bahasa seluruh dokumen tetap harus dilanjutkan.
6. Satu transaksi provider agregat menghasilkan ledger alokasi internal per peserta. Dana under/overpayment yang belum diakui tidak dialokasikan; koreksi hanya melalui adjustment append-only dengan otorisasi dan audit. Endpoint baca/koreksi alokasi, permission, model data, dan acceptance test telah ditambahkan sebagai rancangan, belum diimplementasikan.



### Temuan dan koreksi lanjutan — 10 Desember 2026

- Spesifikasi operational readiness masih menyebut konsekuensi H-3 sebagai kebijakan terbuka dan pelepasan kapasitas setelah pembatalan peserta sebagai keputusan yang belum final. Narasi diperbaiki: H-3/forfeiture, larangan aktivasi ulang otomatis untuk pembayaran terlambat, serta slot peserta yang hangus dan tidak dialihkan otomatis mengikuti keputusan Owner; masa berlaku instruksi BALANCE tersendiri tetap merupakan detail engineering yang harus ditetapkan sebelum diaktifkan.
- Matriks authorization memperjelas bahwa seluruh permission Restricted Evidence, termasuk file read dan disclosure, bersifat opsional dan tidak aktif pada NUN V1. NUN tidak perlu menentukan grant capability tersebut saat onboarding V1.
- Workplan SG-001 tidak lagi menyatakan binding Restricted Evidence tersedia/diwajibkan untuk checkout, dan tidak lagi menempatkan evidence storage/scanner pada SG-001. Upload bukti pembayaran/media tetap mengikuti SG-008.
- Workplan Core Foundation tidak lagi menjadikan Restricted Evidence sebagai fondasi wajib; capability tersebut ditunda dan hanya dapat diaktifkan per instalasi dengan kebutuhan serta policy yang sah.

- Spesifikasi operational readiness membatasi storage RESTRICTED pada instalasi yang secara eksplisit mengaktifkan capability Restricted Evidence; NUN V1 hanya menggunakan storage PUBLIC/PRIVATE untuk purpose media yang dipakai.
- Dokumen identitas checkout diperjelas sebagai kontrak input NIK dan perlindungan PII, bukan spesifikasi upload atau aktivasi Restricted Evidence. Batas capability generik opsional dijelaskan terpisah.
- Kontrak API pembayaran dikoreksi agar tenggat pelunasan BALANCE H-3 tidak disamakan dengan masa berlaku/expiry PaymentInstruction BALANCE. Masa berlaku instruksi BALANCE tetap detail engineering terpisah yang harus diputuskan sebelum diaktifkan.
- Narasi traceability roster dan bukti implementasi Identity dinormalisasi ke Bahasa Indonesia tanpa mengubah identifier teknis.


### Penambahan scope V1 — Profil Tim dan Pemandu (10 Desember 2026)

- Owner meminta modul direktori Tim/Pemandu seperti referensi yang dibagikan, dengan kosa kata, konten, dan pesan CTA milik NUN ADVENTURE sendiri. Modul ditambahkan ke scope V1 Rp7.800.000 sebagai fitur CMS terstruktur.
- Dibuat [Spesifikasi Modul Profil Tim dan Pemandu](implementation/frontend-integration-specification.md), lalu dirujuk dari CMS runtime, Product Scope, Business Workflow, Domain Ownership, Logical Schema, DDL Design, API overview/detail, Use Case, Authorization, Traceability, Testing, Workplan, dan Readiness.
- Public UI: direktori, filter Guide/Asisten/Porter/Dokumenter/Admin, kartu profil, detail profil, biografi, pengalaman, trip count, statistik rating/review editorial, spesialisasi, sertifikasi/kredensial, dan urutan Admin.
- CTA Team Directory menggunakan label "Konsultasi Private Trip" dan pesan WhatsApp khas NUN; pesan menyebut nama profil saja (tanpa jabatan/peran), nomor tujuan berasal dari `contact.whatsappNumber` pada published SiteConfigurationRevision. CTA hanya membuka WhatsApp dan tidak membuat Booking, PrivateTripRequest, Offer, capacity allocation, payment, atau assignment.
- Rating, review count, pengalaman, trip count, spesialisasi, dan sertifikasi adalah data editorial yang diinput/diverifikasi Admin. Tidak ada sistem review pelanggan atau agregasi statistik otomatis pada V1.
- Keputusan pemodelan: profil publik tidak disimpan langsung ke CrewProfile. Target additive adalah TeamMemberProfile, TeamMemberProfileRevision, dan TeamMemberProfileRevisionMedia; ketiganya belum ada pada Prisma/schema `main`. CrewProfile dan DepartureCrewRosterEntry tetap khusus operasi/roster.
- Tidak ada perubahan Prisma schema, migration, runtime backend, atau frontend pada putaran Docs-First ini. Implementasi schema/API/Admin UI/public UI menunggu audit dokumentasi selesai dan gerbang implementasi dibuka.


### Audit lintas dokumen identitas dan checkout — 10 Desember 2026

- Pemindaian terarah dilakukan pada kontrak API, business decisions, Domain/Logical Schema/Data Dictionary/DDL, transaction specs, implementation blueprint, use-case catalog, authorization/data traceability, testing, readiness, frontend, SG-001 runtime/design, SG-008 media design/runtime, product scope, dan website IA.
- Tidak ditemukan requirement API/UI/readiness baru yang meminta KTP_FRONT, foto KTP, upload intent, scanner, atau RestrictedEvidence sebagai prasyarat checkout NUN V1. API Booking/Payment dan kontrak integrasi konsisten dengan NIK teks 16 digit yang dienkripsi.
- **Temuan historis sebelum M1A:** schema lama memiliki TemporaryRestrictedUpload, KTP_FRONT checks/index, dan deferred checkout dependency. M1A pada PR #128 telah membersihkannya dari schema/migration `main`; jangan menyajikannya sebagai kondisi aktif.
- `ktp_address_ciphertext` adalah nama field historis untuk alamat terdaftar yang diketik dan dienkripsi, bukan file KTP. M1A pada PR #128 telah menggantinya menjadi `registered_address_ciphertext` dengan mempertahankan ciphertext.
- RestrictedEvidence tetap capability generik opsional, terpisah dari MediaAsset; bukan checkout NUN V1. Bukti pembayaran/refund/Finance tetap melalui private MediaAsset dengan purpose khusus.
- Beberapa frasa pada dokumen SG-008 diperjelas agar tidak menyiratkan subsystem KTP aktif; tabel audit diperbarui hanya untuk menandai sub-audit identitas/checkout selesai, bukan audit dokumen penuh.
- Scope perubahan tetap docs-only; Prisma, migration, runtime, dan database tidak diubah.


### Audit konsistensi Logical Schema, Data Dictionary, DDL, dan Schema Gap Blueprint — 10 Desember 2026

Audit historis membandingkan nama model/tabel, field dan tipe, FK/unique/index, status implementasi, serta urutan dependensi migration pada empat dokumen skema terhadap Prisma dan delapan migration SQL yang ada pada `main` saat audit 10 Desember 2026.

**Koreksi dokumentasi yang diterapkan pada putaran ini:**

- Representasi digest diselaraskan: `context_token_hash` dan `access_token_hash` adalah HMAC biner 32-byte (`bytea` / Prisma `Bytes`), sedangkan kolom hash yang didefinisikan sebagai hex tetap `varchar(128)`. DDL tidak lagi menyamaratakan kedua representasi.
- Target Team Directory diselaraskan: indeks filter/urutan `(category_code, status, sort_order, id)` kini tercantum pada Logical Schema dan Data Dictionary; partial unique satu PORTRAIT per revision tercantum pada daftar indeks DDL. Ketiga model TeamMemberProfile tetap target additive, belum ada pada Prisma/main.
- SG-004 roster diselaraskan dengan spesifikasi kanonis: nama tabel `departure_crew_roster_entries`, FK RESTRICT ke Departure/CrewProfile/actor User, role label nonkosong, dan unique expression index `(departure_id, crew_profile_id, lower(btrim(role_label)))` adalah persyaratan wajib, bukan sekadar opsi. Kolom `version` tetap opsional sesuai kebutuhan konvensi optimistic concurrency bersama.
- Urutan DDL kini menempatkan tabel roster sebagai Operations child setelah Departure, CrewProfile, dan User tersedia. Siklus pointer owner/revision Team Directory tetap diselesaikan dengan membuat kedua tabel terlebih dahulu lalu menambahkan composite FK/deferred validation.
- Akses Booker dan akses Private Trip Request tetap merupakan dua grant terpisah; persistence keduanya sudah tersedia pada `main` melalui M2A. Sisa pekerjaan berada pada route/cookie runtime, expiry/revocation behavior, security, dan E2E.
- Kontrak penting yang sudah tersedia pada `main`: satu payout sukses per Refund melalui M1D; PaymentException/PaymentExceptionReturnPayoutAttempt melalui M3B; typed proof target dan RefundPayoutException melalui M3B2; participant lifecycle/cancellation melalui M2D. Runtime end-to-end dan populated-database preflight tetap dinilai terpisah.

**Snapshot historis 10 Desember 2026 sebelum PR #128–#136:** 100 tabel/model, 876 scalar columns, dan delapan migration. Pada snapshot itu `TemporaryRestrictedUpload`, guard KTP_FRONT, serta beberapa target M1–M3 belum tersedia. PR #128 dan PR #129–#136 kemudian menggabungkan M1A–M1D, M2A, M2D, M2E, M2G, M3A, M3B, M3B2, dan M3C ke `main`. Baseline `main` terkini adalah 114 Prisma models/tables dan 28 migration directories; tidak gunakan uraian snapshot ini sebagai status implementasi saat ini.

**Urutan implementasi yang tetap menjadi gerbang:** (1) populated-database preflight M1A–M1D dan M2A–M3C sebelum deployment; (2) penyelesaian runtime Booking/Private Trip termasuk cookie/route access grants; (3) adapter Midtrans, Media Runtime lokal PR #137, integrasi, security, dan E2E; (4) Team Directory pada PR #137 setelah MediaAsset/Users tersedia; (5) paket retention/export/archive sesuai dependency dan bukti yang belum tersedia. Migration cleanup KTP, access grant, participant lifecycle, PaymentException, allocation ledger, dan typed reconciliation bukan pekerjaan migration yang masih menunggu di `main`.

Audit empat dokumen skema ini merupakan rekonsiliasi terarah; belum menjadi sign-off seluruh API, runtime, authorization, migration upgrade path, atau production readiness.


## Cross-audit konsistensi Logical Schema, Data Dictionary, DDL, dan Schema Gap — 10 Desember 2026

- Pemeriksaan dilakukan terhadap `postgresql-logical-schema.md`, `postgresql-data-dictionary.md`, `postgresql-ddl-design.md`, `schema-gap-resolution-blueprint.md`, `schema-ddl-audit.md`, `schema-design-reconciliation-identity-and-roster.md`, dan `implementation-readiness-matrix.md`; fakta implementasi dibandingkan dengan `packages/database/prisma/schema.prisma` serta delapan direktori migration pada `main`.
- Nama tiga aggregate Team Directory konsisten di seluruh rancangan: `team_member_profiles`, `team_member_profile_revisions`, dan `team_member_profile_revision_media`. Ketiganya tetap target additive dan belum ada pada Prisma/main. Field owner/revision pointer, composite FK `(id, team_member_profile_id)`, partial unique satu DRAFT per owner, media PORTRAIT, CMS_CONTENT purpose, dan publication gate merupakan target DDL; bukan bukti implementasi.
- `departure_crew_roster_entries` tetap target SG-004 terpisah dari `crew_assignments`; yang terakhir sudah ada dan terikat ke `trip_executions`. Nama fisik/index/FK roster tetap harus direview saat migration dibuat karena kontrak saat ini menetapkan perilaku dan kolom inti, bukan nama constraint final.
- Field identitas yang benar-benar ada di main tetap `identity_reference_ciphertext` dan `ktp_address_ciphertext`. Field kedua menyimpan alamat yang diketik dan dienkripsi. Nama target generik `registered_address_ciphertext` serta abstraksi identity-document policy adalah perubahan schema terpisah; jangan mengubah nama field pada dokumen seolah sudah tersedia. NIK plaintext, foto KTP, dan evidence checkout tidak menjadi kolom/requirement NUN V1.
- `media_asset_upload_intents.payment_exception_return_payout_attempt_id`, PaymentException/Application/Resolution, dan PaymentExceptionReturnPayoutAttempt beserta FK/CHECK/claim binding tetap target additive setelah tabel MediaAssetUploadIntent baseline SG-008 tersedia. Urutan yang benar: buat tabel PaymentException dan PaymentExceptionReturnPayoutAttempt/Resolution terlebih dahulu, lalu ALTER upload intent untuk typed target payout attempt, lalu pasang validasi claim terhadap attempt dan resolution.
- Ditemukan ketidakselarasan istilah/jumlah guard SG-008: Blueprint menyebut delapan purpose-association guards dan target guard kesembilan untuk PaymentException, sedangkan Data Dictionary/DDL mencampur purpose-association dengan financial-claim/deferred-integrity guards. Audit langsung migration SG-008 mengonfirmasi lima purpose-association triggers baseline: gallery, page revision, site configuration revision, product draft media, dan travel-product revision media. Target Team Directory menambah satu purpose-association trigger keenam. PaymentException menambah typed financial-claim validation, bukan purpose-association trigger. Tiga dokumen diperbaiki agar klasifikasi ini eksplisit dan tidak memakai ordinal gabungan.
- Urutan delapan migration awal pada main adalah snapshot historis sebelum PR #128–#136. M1A–M1D, M2A, M2D, M2E, M2G, M3A, M3B, M3B2, dan M3C kini tersedia pada `main`; Team Directory dan SG-008 Media Runtime berada pada PR #137, sedangkan identity-document abstraction generik dan M3D export/archive tetap merupakan pekerjaan terpisah.
- Tidak ditemukan konflik nama model/field inti lain pada cakupan audit ini. Detail SQL-only (partial/expression indexes, deferred triggers, PL/pgSQL guards, serta CHECK yang tidak terwakili Prisma) tetap perlu diverifikasi melalui catalog assertion dan clean deploy pada migration yang benar-benar mengimplementasikannya.
- Perubahan dokumentasi dilakukan pada Data Dictionary, DDL Design, dan Schema Gap Blueprint. Tidak ada perubahan Prisma schema, migration SQL, runtime, atau database.

## Koreksi taxonomy guard SG-008 — 10 Desember 2026

- Koreksi atas bagian audit schema sebelumnya: hitungan “sembilan guard/media-integrity” dan “guard kesepuluh” mencampur beberapa keluarga trigger. Istilah ordinal gabungan tersebut tidak tepat untuk menjelaskan purpose-association trigger.
- Migration SG-008 20261207150000_media_asset_purpose_isolation pada main secara eksplisit membuat lima purpose-association triggers: zz_gallery_items_media_purpose_guard, zz_page_revision_media_purpose_guard, zz_site_configuration_revision_media_purpose_guard, zz_product_media_purpose_guard, dan zz_travel_product_revision_media_purpose_guard.
- Migration Team Directory menambah satu purpose-association trigger keenam untuk team_member_profile_revision_media. Target PaymentException menambah typed financial-claim validation melalui `payment_exception_return_payout_attempt_id`; bukan purpose-association trigger. Lifecycle/immutability, visibility, dan deferred integrity triggers juga merupakan keluarga terpisah.
- Blueprint, Data Dictionary, dan DDL Design dikoreksi agar menyebut keluarga dan jumlah yang tepat, tanpa ordinal campuran.
- Audit nama field/model/FK/index juga memverifikasi: tiga tabel Team Directory tetap additive; identity_reference_ciphertext dan ktp_address_ciphertext adalah nama fisik main; registered_address_ciphertext adalah target rename terpisah; PaymentException typed target harus dipasang setelah tabel PaymentException/Resolution; roster Departure tetap terpisah dari CrewAssignment; hash token publik menggunakan digest HMAC biner 32-byte.
- Tidak ditemukan konflik nama model/field inti lain pada cakupan empat dokumen utama. Semua target yang belum ada tetap ditandai additive dan tidak boleh dibaca sebagai baseline main.
- Perubahan hanya dokumentasi; tidak ada Prisma schema, migration SQL, runtime, atau database yang diubah.

## Validasi CI terbaru

- Head PR: 62e38e6f30d10823892d536f75b1e6cc71cca645.
- CI run #1325 sedang in_progress; container sudah siap dan dependency installation masih berjalan. Prisma validation, migration PostgreSQL, catalog assertions, SG-008 preflight/behavior, lint, typecheck, test, dan build belum selesai.
- PR #81 tetap Draft/open/unmerged; branch 975 commits ahead dan 0 behind dari main.


## Audit konsistensi concurrency SG-004 — 10 Desember 2026
- Audit menemukan kontrak API roster sudah mewajibkan `expectedVersion` pada PUT, tetapi Logical Schema, Data Dictionary, DDL Design, rekonsiliasi schema, dan spesifikasi SG-004 masih memperlakukan kolom `version` sebagai opsional.
- Kontrak disatukan: `departure_crew_roster_entries.version integer NOT NULL DEFAULT 1`, CHECK `version > 0`; setiap update wajib mengirim `expectedVersion`, menolak versi stale, dan menaikkan versi tepat satu pada update berhasil.
- Ditambahkan acceptance test `SG004-ROSTER-007` untuk missing/stale expectedVersion dan increment versi. Roster tetap sederhana; tidak menambah lifecycle, konfirmasi kru, overlap engine, atau handoff TripExecution.
- Dokumen yang diperbarui: Logical Schema, Data Dictionary, PostgreSQL DDL Design, schema identity/roster reconciliation, SG-004 roster specification, dan Backend Testing Specification.
- Perubahan hanya dokumentasi; tidak ada perubahan Prisma, migration, database, atau runtime.


## Audit traceability PaymentException — 10 Desember 2026
- Backend Data Traceability sudah menunjuk `PAY-EXCEPTION-001..012`, tetapi Backend Testing Specification hanya memiliki satu skenario generik `PAY-EXCEPTION`; dua belas ID yang dirujuk belum didefinisikan sebagai acceptance test.
- Ditambahkan 12 skenario: provenance receipt tepercaya, deduplikasi provider event, under/overpayment, receipt gabungan, batas aplikasi per receipt/transaksi, timestamp provider untuk late callback, Booking expired/cancelled, RETURN_FUNDS proof binding, CLOSE_DUPLICATE/CLOSE_INVALID, append-only/idempotency/lock/step-up, dan authorization/PII scope.
- API, schema, dan transaction contract tetap menjadi sumber aturan; penambahan ini hanya melengkapi test traceability, bukan menyatakan fitur sudah diimplementasikan atau diuji.
- Perubahan hanya dokumentasi; tidak ada Prisma, migration, database, atau runtime.


## Audit konsistensi Refund dan disposition PaymentException — 10 Desember 2026
- Traceability PAY-006..008 merujuk `PAY-REFUND-001..017`, tetapi Backend Testing Specification sebelumnya hanya memiliki test generik PAY-REFUND dan PAY-REFUND-017. Ditambahkan definisi PAY-REFUND-001..016 untuk participant/source scope, policy snapshot, partial refund, ceiling, concurrent approval, decision, payout attempt, proof binding, completion, retry, PAID replay, dan proof read authorization.
- Audit PaymentException menemukan bahwa schema/API membatasi aplikasi receipt secara kumulatif terhadap `received_amount`, tetapi belum secara eksplisit menghitung RETURN_FUNDS sebagai disposition dari receipt yang sama. Ini membuka risiko receipt diaplikasikan dan dikembalikan melebihi dana aktual melalui operasi terpisah.
- Kontrak diperjelas: untuk setiap PaymentException, SUM(PaymentExceptionApplication.applied_amount) + SUM(PaymentExceptionResolution.resolved_amount untuk RETURN_FUNDS) tidak boleh melebihi `received_amount`. Validasi dilakukan atomik dengan lock row exception; idempotency/unique source reference mencegah double disposition. CLOSE_DUPLICATE/CLOSE_INVALID tidak mengalokasikan atau mengembalikan dana.
- Ditambahkan PAY-EXCEPTION-013..014 untuk batas disposition kumulatif dan race/replay. Transaction Specification, API contract, Data Dictionary, DDL Design, Backend Testing Specification, dan audit register diperbarui.
- Ini adalah koreksi target contract dan acceptance coverage; tidak menyatakan migration/runtime sudah ada. Perubahan docs-only, tanpa Prisma, migration, database, atau runtime.


### Audit Finance reconciliation — 10 Desember 2026

- [SUPERSEDED oleh cross-audit Finance lanjutan] Gap PAY-009/FIN-005 awalnya hanya mengenali PaymentTransaction. Kontrak terkini memiliki empat typed sources: PaymentTransaction committed, RefundPayout sukses, RefundPayoutException VERIFIED, dan PaymentExceptionResolution RETURN_FUNDS finalized; setiap statement line tepat satu source.
- ReconciliationRecord belum memiliki statement-line identity yang unik/idempoten. Dengan demikian kontrak belum cukup untuk mencegah satu baris mutasi bank/provider dipasangkan ke beberapa source atau request bersamaan.
- Backend Testing Specification belum mendefinisikan PAY-RECON-001..008 maupun FIN-RECON-001..010 yang dirujuk traceability.
- Kontrak kini membatasi source pada tepat satu PaymentTransaction committed untuk inflow atau RefundPayout sukses untuk outflow; statement-line tuple provider/account/reference unik; replay identik idempoten; source currency cocok; cumulative partial reconciliation tidak melebihi nominal sumber di bawah lock.
- ReconciliationRecord ditegaskan sebagai immutable match/snapshot, bukan fakta kas, tidak mengubah Payment/Refund/Booking, dan tidak masuk penjumlahan recognized cash. Failed/PENDING payout attempts bukan outflow. PaymentException yang telah diaplikasikan tidak dihitung ulang sebagai receipt terpisah.
- Unmatched/duplicate/mismatch hanya menghasilkan discrepancy/audit finding. Koreksi membutuhkan reversal/unmatch eksplisit dan audit; penyelesaian yang mengubah fakta harus lewat owning Payment/Refund/PaymentException use case.
- PAY-RECON-001..008 dan FIN-RECON-001..010 kini didefinisikan pada Backend Testing Specification; API, transaction spec, use-case, traceability, authorization, Data Dictionary, dan DDL diselaraskan.
- Audit lanjutan menetapkan PaymentExceptionResolution RETURN_FUNDS sebagai canonical successful cash-out fact hanya setelah transfer berhasil; failed/pending attempt dipisahkan ke PaymentExceptionReturnPayoutAttempt. Reconciliation menambah typed source PAYMENT_EXCEPTION_RETURN. Finance memisahkan sub-metrik RefundPayout outflow dan exception-return outflow. Perbaikan lintas Data Dictionary, DDL, API, transaction spec, traceability, dan test telah dilakukan; belum ada perubahan Prisma, migration, database, atau runtime.
- Audit Refund/Payout concurrency menyatukan lock order lintas approval, participant allocation adjustment, cancellation, dan source reservation. Refund REQUESTED sudah mengunci source_amount; active commitments REQUESTED/APPROVED/PROCESSING/PAID tidak boleh melampaui net participant allocation/paid-share. Allocation adjustment tidak boleh mengurangi backing reservation. Retry payout gagal tetap append-only; satu RefundPayout sukses internal per Refund, dan race dua transfer eksternal yang sama-sama sukses harus diperlakukan sebagai exception/reconciliation incident (DB uniqueness tidak membatalkan transfer eksternal).


## Validasi CI setelah audit Finance reconciliation
- Head PR: `b71faa1f56cac70d6335c12b7df98ab3fbb11cb0`.
- CI pull_request run #1341 berstatus `in_progress`; belum ada conclusion, sehingga CI belum dapat dinyatakan lulus.
- PR #81 tetap Draft/open/unmerged; semua perubahan pada putaran ini hanya dokumentasi.


### Audit Finance reporting, Expense, dan FinanceAdjustment — 10 Desember 2026

- Finance overview sebelumnya menyebut metrik terpisah secara umum tanpa date basis, currency grouping, status inclusion, atau perlindungan join 1:N. Kontrak kini menetapkan source/date basis untuk Booking value, PaymentTransaction inflow, RefundPayout outflow, outstanding obligation, Expense, FinanceAdjustment, PaymentException queue, dan reconciliation status. Setiap currency dihitung terpisah; sumber 1:N diagregasi sebelum join.
- Ditemukan kontradiksi formula PaymentException queue pada kontrak laporan: pengurangan aplikasi + RETURN_FUNDS saja akan salah mengklasifikasikan exception yang ditutup sebagai CLOSE_DUPLICATE/CLOSE_INVALID. Formula tersebut dihapus. Queue ditampilkan berdasarkan status terkini; exception receipt tidak menjadi recognized cash.
- Expense API/DDL sebelumnya menyebut VOIDED dan reason/audit tetapi Data Dictionary tidak menyediakan metadata void. Target schema kini menambahkan voided_at, voided_by_user_id, void_reason; Expense core facts immutable; lifecycle hanya RECORDED→VOIDED, satu kali, dengan step-up, idempotency, dan AuditEvent atomik. VOIDED dikecualikan dari recorded expense total.
- FinanceAdjustment sebelumnya hanya append-only secara umum, tanpa batas pengaruh terhadap metrik atau kontrak reversal. Kini ditegaskan sebagai signed, non-zero, reporting-only adjustment; tidak boleh mengubah source facts atau menambah/mengurangi cash, refund, Expense, Booking value, maupun outstanding. Reversal harus berupa row baru dengan nilai negatif persis, currency/reference sama, dan maksimal satu reversal per original.
- Finance report/export kini memiliki allowlist, date/currency semantics, aggregate-before-join, idempotency, metadata audit, scoped download, dan PII minimization.
- Acceptance tests FIN-OVERVIEW-001..008, FIN-EXPENSE-001..010, FIN-ADJUSTMENT-001..008, dan FIN-REPORT-001..010 telah ditambahkan; traceability FIN-001/002/003/004/006 diperbarui.
- Dokumen yang diperbarui: Transaction Specification, Finance API Contract, Data Dictionary, DDL Design, Use Case Catalog, Authorization Matrix, Data Traceability, Backend Testing Specification, Audit Register. Target kontrak/schema saja; tidak ada Prisma, migration, database, atau runtime changes.


### Audit Finance report export job persistence — 10 Desember 2026

- FIN-006 traceability sebelumnya menyebut ExportJob, tetapi Data Dictionary dan DDL Design tidak memiliki tabel/job persistence; API hanya menyatakan export job/reference tanpa status lifecycle, expiry, artifact privacy, atau download endpoint.
- Kontrak kini menambahkan FinanceReportExportJob dengan immutable normalized filter/date/currency/report/format snapshot, status lifecycle, row count, private storage key/checksum, idempotency, actor, timestamps, dan expiry.
- Download dipisahkan ke permission `finance.report.download`; hanya job SUCCEEDED dan belum expired dengan requester/resource scope yang valid dapat menerbitkan short-lived URL. Artifact selalu private/encrypted; public URL tidak disimpan.
- FIN-REPORT-011..012 ditambahkan; traceability FIN-006 diperbarui. Ini target schema/API/acceptance contract saja; belum ada Prisma model, migration, atau runtime.


### Audit authorization Finance: permission separation, step-up, dan audit lifecycle — 10 Desember 2026
- Pemeriksaan Finance Authorization Matrix menemukan bahwa permission catalog sudah memisahkan `finance.report.read`, `finance.report.export`, dan `finance.report.download`, tetapi separation rule dan negative authorization matrix belum menguji batas tersebut secara eksplisit.
- Step-up policy matrix belum merinci operasi Finance yang sudah diwajibkan oleh permission/use-case contract: Expense void, FinanceAdjustment create/reversal, reconciliation create, serta download export. Kini setiap operasi dicantumkan dengan reason/scope/idempotency/AuditEvent yang sesuai; report download tetap terpisah dari export dan memerlukan fresh step-up.
- Separation rule kini menegaskan Finance recordkeeping tidak memberi akses ke Payment verification/exception resolution/refund approval/payout atau mutasi Booking/Payment/Refund source facts. `finance.read` tidak mewariskan report/export/download; `finance.report.export` tidak memberi download.
- Acceptance tests FIN-AUTH-001..006 ditambahkan untuk permission separation, requester/resource scope, status/expiry, step-up, source-domain boundary, dan fail-closed audit. FIN-006 traceability diperbarui.
- Ini audit konsistensi kontrak authorization dan acceptance coverage. Tidak ada perubahan Prisma, migration, database, atau runtime; role-to-permission assignment final tetap keputusan konfigurasi NUN setelah onboarding.


### Audit RBAC role lifecycle dan AuditEvent integrity — 10 Desember 2026

- Data Traceability telah merujuk IAM-RBAC-001..012, tetapi seluruh dua belas ID belum didefinisikan di Backend Testing Specification. Acceptance coverage ditambahkan untuk catalog read, valid grant, delegation ceiling, self-target denial, catalog/system-role protection, revoke effectiveness/cache invalidation, inactive target, concurrent grant, idempotency, step-up/reason, dan atomic audit.
- `user_roles` sebelumnya hanya mendeskripsikan assignment aktif tanpa menyatakan mekanisme revoke/histori. Kontrak kini menegaskan tabel tersebut adalah current-state relation: grant membuat relasi, revoke menghapus relasi aktif, dan AuditEvent append-only menjadi histori. `role_permissions`/Role/Permission catalog hanya diubah melalui versioned ZiroCraft seed/migration, bukan Admin runtime.
- Delegation diperjelas: role yang diberikan harus explicitly delegable dan seluruh permission efektif role target harus berada dalam delegation ceiling actor. Grant/revoke ke akun sendiri ditolak; target SUSPENDED/DISABLED tidak menerima effective permission; revoke harus efektif pada request berikutnya dengan cache invalidation/version check.
- Kontrak API target ditambahkan untuk membaca role/current grants dan grant/revoke role existing. Mutasi wajib fresh TOTP step-up dari session yang sama, reason, Idempotency-Key, resource/delegation checks, dan AuditEvent atomik. Endpoint masih target contract, bukan klaim runtime tersedia.
- AuditEvent sebelumnya tidak membedakan actor manusia dan workload/provider/bootstrap secara eksplisit. Logical Schema, Data Dictionary, DDL, dan Identity Security Spec kini menambahkan `actor_type` + `actor_reference`; HUMAN terikat User, sedangkan SYSTEM_WORKER/PROVIDER/BOOTSTRAP memakai stable reference tanpa User palsu.
- Ditambahkan action taxonomy untuk RBAC, staff lifecycle, Finance sensitive actions, serta audit payload allowlist dan redaction rules. SEC-AUDIT-001..014 kini didefinisikan untuk actor envelope, request/job correlation, RBAC/Finance payload, secret redaction, allowlist, reason/legal basis, denied/failed outcomes, fail-closed transaction, append-only enforcement, dan audit read boundary.
- Traceability IAM-010..015 dan INT-005..007 diperbarui. Ini target contract/schema dan acceptance coverage; tidak ada Prisma, migration, database, atau runtime change. Penambahan kolom AuditEvent dan RBAC endpoint harus menjadi migration/runtime PR tersendiri setelah review.


## Audit Staff Lifecycle & Session Revocation — 10 Desember 2026

### Temuan dan koreksi

- Katalog lifecycle telah menetapkan User status `INVITED`, `ACTIVE`, `SUSPENDED`, `DISABLED`, tetapi kontrak invitation, activation, reactivation, disable, dan session revocation belum lengkap lintas API/security/traceability.
- Kontrak API lama masih mencantumkan perubahan `role_permissions` melalui Admin. Dihapus dan diganti read-only role catalog serta grant/revoke assignment `user_roles`; role/permission catalog tetap deployment-managed oleh ZiroCraft.
- Session revocation belum secara eksplisit mencakup `MFA_PENDING`, atomicity dengan suspend/disable, dan larangan memulihkan session lama saat reactivation.
- Admin-assisted MFA reset berisiko disamakan dengan recovery-code rotation self-service. Kini dipisahkan sebagai policy gate; tidak ada endpoint atau permission yang boleh digunakan sebelum ZiroCraft menetapkan verifikasi identitas independen, keputusan dual-control, notifikasi out-of-band, session revocation, dan re-enrollment.

### Keputusan kontrak yang dikunci

- Invitation token hash-only, expiry-bound, single-use, email-bound, dapat di-resend/revoke; role assignment terpisah. Tidak ada default password atau Owner account.
- `INVITED→ACTIVE` hanya melalui invitation acceptance; password setup, token consumption, email verification, status transition, dan AuditEvent atomik.
- `ACTIVE→SUSPENDED|DISABLED`; `SUSPENDED→ACTIVE|DISABLED`; `DISABLED` terminal. Self-suspend/self-disable ditolak.
- Suspend/disable mencabut seluruh session termasuk MFA_PENDING dalam transaksi yang sama dengan perubahan status dan AuditEvent. Reactivation tidak memulihkan session lama.
- `sessions.revoked_at` dan pemeriksaan status User menjadi mekanisme invalidasi kanonis; tidak menambah `auth_epoch` kedua. Tidak ada refresh-token endpoint V1.
- `identity.session.revoke` ditambahkan untuk revoke-all target user lain. Last privileged operator/bootstrap recovery tetap menjadi deployment/security policy gate sebelum production.

### Dokumen yang diperbarui

- Identity & Security Implementation Specification
- Authentication & Authorization API
- API Contracts V1
- Backend Authorization Matrix
- Backend Use Case Catalog
- Backend Testing Specification
- Backend Data Traceability
- PostgreSQL Data Dictionary, Logical Schema, dan DDL Design

### Acceptance coverage

- `IAM-LIFE-001..014`
- `IAM-SESSION-001..008`
- `IAM-MFA-ADMIN-001..006` (policy gate; bukan bukti implementasi)

**Status:** audit kontrak lintas dokumen selesai untuk staff lifecycle/session revocation. Migration, endpoint runtime, secure notification delivery, E2E, dan production deployment tetap belum diimplementasikan/terverifikasi.

### Validasi head setelah audit Staff Lifecycle
- Perubahan Staff Lifecycle & Session Revocation sudah tercatat pada PR #81 dan seluruh kontrak lintas dokumen diperbarui.
- Tidak ada workflow `pull_request` yang terdaftar untuk head sebelum pembaruan register ini; CI tidak diklaim lulus.
- PR tetap Draft/open/unmerged; semua perubahan tetap dokumentasi, tanpa Prisma, migration, database, atau runtime.


## Audit Password Recovery & Owner Bootstrap — 10 Desember 2026

### Temuan

- Use case IAM-012 hanya menyebut "verified recovery context" tanpa kontrak reset request/confirmation, enumeration resistance, token lifecycle, delivery secrecy, session invalidation, dan MFA preservation.
- First Owner bootstrap disebut sebagai authorized operator tetapi belum membedakan deployment bootstrap dari Admin invitation API; belum ada idempotency/concurrency lock, fixed role assignment, atau completion marker.
- Last privileged operator recovery masih hanya disebut sebagai unresolved security policy gate tanpa prosedur minimum dan bukti acceptance.

### Keputusan kontrak

- Password reset self-service untuk User ACTIVE + email verified. Reset request selalu generik; token acak hash-only, single-use, 15 menit, satu outstanding per User, resend me-revoke token sebelumnya.
- Reset confirmation mengonsumsi token, mengganti password, revoke semua session termasuk MFA_PENDING, dan menulis AuditEvent atomik; tidak auto-login dan tidak mengubah MFA. Password change memakai current password + same-session TOTP step-up bila MFA enabled, lalu revoke semua session.
- Tidak ada Admin endpoint untuk menetapkan password staf lain. Password policy baseline: 12–128 karakter, no silent truncation, common/breached password block bila checker tersedia, memory-hard versioned hasher; tidak ada composition rules atau forced periodic rotation.
- First Owner hanya melalui one-time ZiroCraft deployment/bootstrap command non-HTTP, authorized deployment identity, fixed versioned Owner role, hash-only invitation, BOOTSTRAP AuditEvent, DB advisory lock, dan completion marker non-secret di app_settings. Invitation acceptance menetapkan password dan mengaktifkan akun.
- Last privileged operator recovery memakai two-person break-glass runbook: independent installation-owner verification, requester/approver berbeda, time-bound scoped deployment identity, forced MFA re-enrollment, session revocation, immutable BOOTSTRAP audit, dan post-event review. Belum ada API/runtime; tooling/runbook approval adalah production gate.
- Tidak ada bypass MFA, default/shared password, direct SQL credential mutation, dummy account, atau reopen bootstrap marker.

### Dokumen diperbarui

- Identity & Security Implementation Specification
- API Contracts V1
- Authentication & Authorization
- Backend Authorization Matrix
- Backend Use Case Catalog
- Backend Testing Specification
- Backend Data Traceability
- PostgreSQL Data Dictionary, Logical Schema, dan DDL Design
- User Status Lifecycle Catalog
- Implementation Readiness Matrix

### Acceptance coverage

- IAM-PASS-001..014
- IAM-BOOT-001..012

**Status:** kontrak password recovery dan Owner bootstrap diperinci lintas dokumen. PasswordResetToken migration/Prisma, secure email delivery, bootstrap command, break-glass tooling/runbook, endpoints, dan runtime tests belum diimplementasikan atau diverifikasi pada main.


### Rekonsiliasi implementasi password pada main

- Inspeksi langsung `apps/api/src/modules/identity-access/security/password-hasher.ts` mengonfirmasi baseline scrypt: N=32768, r=8, p=1, maxmem 64 MiB, random salt 16 byte, derived key 64 byte, timing-safe compare.
- `PasswordHasher` pada main hanya menolak password kosong; minimum 12/maximum 128 dan breached-password screening belum diterapkan. Target validation tersebut tidak boleh dianggap sudah aktif.
- `auth.controller.ts` saat ini menyediakan login/logout/me; tidak ada password reset/change endpoint pada main.
- `packages/database/prisma/schema.prisma` belum memiliki UserInvitation atau PasswordResetToken model. Target schema yang ditambahkan di dokumen tetap additive dan belum diimplementasikan.
- Kontrak mempertahankan scrypt baseline untuk V1; perubahan algoritma/parameter wajib memakai encoded-hash versioning dan controlled rehash/migration.


### Validasi kontrak dan traceability

- IAM-PASS-001..014 dan IAM-BOOT-001..012 seluruhnya terdefinisi pada Backend Testing Specification.
- Backend Data Traceability menghubungkan reset password, password change, first Owner bootstrap, dan last privileged operator recovery ke acceptance test ID masing-masing.
- Data Dictionary, Logical Schema, dan DDL Design konsisten menandai `password_reset_tokens` sebagai target additive; `identity.bootstrap.owner.completed` adalah marker non-secret pada app_settings.
- API Contracts membedakan endpoint self-service password reset/change dari non-HTTP Owner bootstrap command; tidak ada Admin endpoint untuk menetapkan password user lain.
- Owner bootstrap MFA gate, invitation acceptance, role assignment fixed, two-person break-glass, session revocation, dan audit boundary direkonsiliasi pada Identity Spec, Authorization Matrix, Use Case Catalog, API, Testing, dan Traceability.
- Validasi dilakukan terhadap branch docs-first; seluruh target schema dan endpoint tetap belum diimplementasikan pada main.


## Audit konsistensi API Contract ↔ Frontend Integration ↔ Backend Use Case — 10 Desember 2026

- Baseline diperiksa terhadap branch `docs/docs-first-foundation` dan dibandingkan dengan `main`; PR #81 masih 0 commit behind. Pemeriksaan mencakup API requirements/contracts, CMS/Catalog/Scheduling contracts, frontend SG-001/SG-008 integration, backend use-case catalog, module integration contracts, authorization matrix, testing specification, dan data traceability.
- Ditemukan ketidakselarasan pada API requirements: tabel konsumen masih menyebut provider pembayaran opsional, sementara keputusan NUN V1 dan kontrak Midtrans menetapkan Midtrans sebagai provider terpilih. Kebutuhan integrasi diperbaiki tanpa mengasumsikan semua metode merchant aktif atau semua refund otomatis tersedia.
- Kontrak API, Use Case Catalog, Authorization Matrix, dan Data Traceability telah memuat IAM-PASS/IAM-BOOT; frontend integration sebelumnya hanya mencakup SG-001/SG-008. Ditambahkan alur Admin identity untuk login/MFA, password reset/change, invitation acceptance, staff lifecycle, first Owner MFA gate, serta larangan UI bootstrap/break-glass.
- Perilaku reset token di frontend kini mengikuti Identity Security Specification: token berada pada URL fragment (bukan query), fragment dibersihkan segera dari address bar/history, token tidak masuk browser storage/telemetry/referrer, dan hanya dikirim melalui HTTPS POST body.
- Jalur UI identity memetakan route ke Kontrak API V1 dengan base path `/api/v1`; status MFA_PENDING, permission server, same-session step-up, session revoke, dan no-auto-login tidak ditentukan sendiri oleh frontend.
- API Contracts V1 kini memuat GET `/admin/users`, invitation create/resend/revoke/accept, suspend/reactivate/disable, dan revoke-all session. Seluruh route menggunakan base path `/api/v1` dari konvensi umum; password reset/change tetap self-service, bootstrap/recovery Owner tetap non-HTTP.
- Spesifikasi frontend Admin yang ditambahkan: [Spesifikasi Integrasi Frontend Admin — Identity, Session, dan Staff Lifecycle V1](implementation/frontend-integration-specification.md). Kebutuhan API tingkat produk kini merujuk spesifikasi tersebut; alur reset token memakai URL fragment yang segera dibersihkan dan HTTPS POST body.
- Test traceability frontend mengacu pada FEA-IAM-001..011 dan backend IAM-PASS-001..014, IAM-BOOT-001..012, IAM-LIFE-001..014, IAM-SESSION-001..008, IAM-RBAC-001..012, IAM-MFA-ADMIN-001..006, serta IAM-USER-READ-001..004 untuk staff directory. ID backend didefinisikan pada Backend Testing Specification; browser E2E tetap belum tersedia dan tidak diklaim lulus.
- Tidak ditemukan kebutuhan untuk menambahkan Admin password reset endpoint atau HTTP Owner bootstrap route; keduanya tetap dilarang.
- Perubahan audit ini hanya dokumentasi. Tidak ada runtime, Prisma schema, migration, database, atau workspace/tooling changes. Rush tetap ditunda sampai seluruh audit dokumentasi selesai.

## Audit Domain ↔ Database ↔ Transaction Consistency — 10 Desember 2026

- **Snapshot historis 10 Desember 2026 sebelum M1B:** Prisma `PaymentObligation` menggunakan Decimal(14,2), sedangkan CHECK efektif SG-001 masih menerima DP >=50% dan <100%. M1B kemudian mengganti guard menjadi equality tepat 50% pada `main`.
- **Snapshot historis sebelum M3A:** Prisma `Refund` masih memiliki `payment_transaction_id` NOT NULL, belum memiliki `booking_participant_id`, dan belum memiliki tabel canonical `refund_payment_transaction_sources`. M3A kemudian menambahkan relasi Refund per peserta dan sumber multi-transaksi pada schema/migration `main`.
- **Snapshot historis sebelum M2D/M3A:** PaymentTransactionParticipantAllocation dan PaymentAllocationAdjustment belum ada pada Prisma/migration; status peserta hanya ACTIVE. M2D dan M3A kini menyediakan lifecycle peserta/cancellation scope serta ledger alokasi/adjustment pada `main`.
- Diperbaiki kontradiksi frasa DP “minimal 50%” menjadi tepat 50%, DDL pointer refund legacy, serta ketentuan migration fail-closed untuk participant/source mapping historis. Tidak ada atribusi peserta atau nominal sumber yang boleh direka.
- Adjustment allocation kini wajib mempertahankan backing source Refund aktif; net allocation tidak boleh turun di bawah source_amount yang sudah dikomitmenkan. Ditambahkan acceptance coverage untuk race adjustment-vs-refund.
- Precision numeric(14,2) dibatasi pada currency exponent 0–2; NUN V1 menggunakan IDR tanpa FX. Currency exponent 3 membutuhkan peningkatan precision sebelum diaktifkan.
- Test PAY-ALLOCATION-001..006 dan PAY-ALLOC-007..012 kini didefinisikan; traceability PAY-011/PAY-012 diselaraskan.
- Perubahan docs-only. Tidak ada Prisma schema, migration, database, runtime, atau Rush/workspace tooling yang diubah.

## Audit lanjutan — PaymentObligation gross vs collectible balance — 10 Desember 2026

- Audit menemukan definisi BALANCE dan Finance outstanding masih memakai gross `amount_due - recognized payments`, padahal peserta dapat CANCELLED/FORFEITED secara individual sementara Booking dan PaymentObligation tetap agregat.
- Ditetapkan pembedaan engineering: `PaymentObligation.amount_due` tetap gross Booking snapshot; `collectibleBalance` adalah SUM(remainingAmount) peserta ACTIVE. H-3 forfeiture mengeluarkan unpaid remainder peserta FORFEITED dari collectible balance tanpa mengubah gross snapshot atau fakta transaksi; paid-share tetap tercatat hangus.
- Nominal instruksi/transaksi BALANCE dan Finance outstanding harus memakai collectibleBalance. PaymentObligation status tetap menunjukkan coverage terhadap gross amount_due dan bukan ukuran collectible balance.
- Ditemukan satu keputusan bisnis belum eksplisit: unpaid remainingAmount peserta CANCELLED sebelum H-3 dikeluarkan dari BALANCE rombongan atau tetap ditagih sebagai bagian Booking. Pertanyaan ini ditambahkan ke Register Keputusan Bisnis; perhitungan balance kasus tersebut menjadi decision gate sampai NUN menjawab.
- Acceptance tests PAY-BALANCE-001..004 ditambahkan dan PAY-001..002 traceability diperbarui. Tidak ada participant-level PaymentObligation atau provider transaction baru.
- Perubahan docs-only; tidak ada Prisma, migration, database, runtime, atau Rush/tooling changes.

## Rekonsiliasi lanjutan BALANCE setelah participant lifecycle — 10 Desember 2026

- Seluruh referensi BALANCE yang sebelumnya selalu memakai `amount_due - deposit_amount` diperbarui: gross PaymentObligation tetap snapshot, sedangkan BALANCE/Finance outstanding memakai collectibleBalance peserta ACTIVE setelah lifecycle diterapkan.
- H-3 forfeiture mengeluarkan unpaid remainingAmount peserta FORFEITED dari collectibleBalance; paid-share tetap tercatat hangus. Tidak ada participant-level PaymentObligation atau transaksi provider individual.
- Status PaymentObligation tetap menunjukkan coverage cash terhadap gross amount_due; UI/API wajib membedakannya dari collectibleBalance agar tidak menyajikan gross gap sebagai tagihan yang masih dapat ditagih.
- Pertanyaan unpaid share peserta CANCELLED sebelum H-3 ditambahkan sebagai OPEN DECISION pada Register Keputusan Bisnis. PAY-BALANCE-001..004 didefinisikan dan ditautkan ke PAY-001..002.
- Perubahan docs-only; tidak ada schema/runtime/migration/database/tooling changes.

## Audit lanjutan — CapacityAllocation, Departure, Private Trip Offer, dan TripExecution — 10 Desember 2026

- Kontradiksi DDL ditemukan: composite FK `capacity_allocations(booking_id, departure_id) → bookings(id, departure_id)` tidak memungkinkan allocation RELEASED tetap menyimpan Departure asal setelah `Booking.departure_id` berpindah. Target relasi dikoreksi menjadi dua FK independen; allocation ACTIVE wajib cocok dengan Booking.departure_id melalui transaksi/reconciliation, allocation RELEASED boleh historis.
- Reschedule diperjelas: lock Departure asal/tujuan UUID menaik → Booking → allocation; reserve target counter, release source allocation/counter, update Booking departure, insert sequence 2 ACTIVE, AuditEvent/Outbox; atomik dan rollback penuh bila target gagal.
- Operator cancellation mengubah Departure menjadi CANCELLED dan membuat resolution PENDING untuk setiap Booking dengan allocation ACTIVE secara atomik; choice nullable saat PENDING. FULL_REFUND membatalkan Booking dan melepas allocation; RESCHEDULE menggunakan transaksi reschedule yang sama. Tidak ada payout sintetis bila dana belum diterima.
- Manifest dibatasi ke Booking CONFIRMED + allocation ACTIVE yang cocok + peserta ACTIVE. Departure History menunggu terminal state/resolution selesai dan tetap berupa snapshot referensi pendaftaran, bukan attendance.
- Private Trip Offer acceptance memeriksa valid_until dengan database time; parent Request lock menyerialisasi acceptance vs expiry/close dan Offer revisions. Seluruh konversi dan grant revocation atomik.
- TripExecution start dibatasi Departure PUBLISHED; complete/abort mengubah TripExecution dan Departure terminal serta menulis AuditEvent/Outbox. Departure History difinalisasi Admin secara terpisah setelah Departure terminal.
- Acceptance coverage ditambahkan untuk capacity/reschedule, operator cancellation, private offer expiry/conversion, manifest, history, dan execution; traceability diperbarui.
- Perubahan docs-only; tidak ada runtime, Prisma, migration, database, atau Rush/tooling changes.

## Koreksi batas scope Departure ABORTED — 10 Desember 2026

- Owner menegaskan bahwa penanganan peserta, komunikasi, dan remedy komersial ketika perjalanan yang sudah dimulai dihentikan merupakan urusan internal/SOP NUN, bukan kebutuhan sistem.
- Karena itu, tidak ada OPEN DECISION bisnis untuk workflow Core V1 terkait Departure ABORTED. Core hanya mencatat lifecycle TripExecution/Departure ABORTED dan Departure History sesuai kontrak Operations; tidak membangun remedy workflow, kompensasi, refund otomatis, reschedule otomatis, atau perubahan Booking/capacity akibat abort.
- Catatan audit sebelumnya yang mengklasifikasikan remedy ABORTED sebagai OPEN DECISION dicabut dan digantikan oleh batas scope ini. Complete normal tetap menutup seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED, dengan BookingStatusHistory per transisi, atomik bersama TripExecution dan Departure; History difinalisasi Admin secara terpisah.
- Ditambahkan acceptance coverage OPS-EXEC-003..005 dan SCH-CANCEL-013..014.

## Verifikasi baseline CapacityAllocation FK — 10 Desember 2026

- Pemeriksaan langsung `packages/database/prisma/schema.prisma` mengonfirmasi dua FK independen pada model CapacityAllocation (`booking_id → Booking.id`, `departure_id → Departure.id`).
- Pemeriksaan migration `20261205090000_integrity_constraints/migration.sql` mengonfirmasi composite FK ekstra `capacity_allocations_booking_departure_fkey` pada `(booking_id, departure_id) → bookings(id, departure_id)`. Inilah constraint yang menghalangi penyimpanan allocation RELEASED pada Departure asal setelah reschedule.
- Target additive migration: preflight referential integrity dan active-allocation match, drop hanya composite FK ekstra, pertahankan FK independen. Tidak ada row data yang diubah atau dihapus.

## Klarifikasi boundary TripExecution vs Departure History — 10 Desember 2026

- Audit menemukan kontrak API menyediakan endpoint Admin eksplisit untuk finalisasi History dengan expectedUpdatedAt, reason, permission, dan step-up, sementara beberapa kalimat domain menyiratkan snapshot otomatis saat execution close.
- Diselaraskan: TripExecution complete/abort menutup TripExecution + Departure dan menulis AuditEvent/Outbox; tidak membuat DepartureHistory otomatis. Admin melakukan finalisasi snapshot pada transaksi terpisah setelah Departure terminal; operator-cancelled Departure harus menunggu event CLOSED dan seluruh resolution terminal.
- Test coverage OPS-HISTORY-014..015 menambahkan explicit finalization, optimistic concurrency, dan correction race.

## Guard source mode pada Booking.Reschedule — 10 Desember 2026

- Diperjelas dua source mode yang memakai transaction engine sama: CUSTOMER_REQUEST harus dari Departure PUBLISHED dan memenuhi H-7; OPERATOR_CANCELLATION hanya dari Departure CANCELLED dengan event/resolution PENDING yang sah dan tidak memakai H-7.
- Keduanya tetap berbagi target availability/compatibility, capacity locking, satu kali pemindahan, allocation sequence 1→2, dan atomic rollback. Ditambahkan SCH-RESCHEDULE-008.

## Private Trip Offer revision race — 10 Desember 2026

- Lock parent Request diperluas ke seluruh mutasi Offer: create/revise/send/supersede/withdraw/decline/accept/expiry dan Request close/cancel memakai Request → grant (bila relevan) → Offer.
- Ini mencegah Offer revision yang sedang diubah diterima secara paralel dari snapshot stale. Partial UNIQUE accepted-per-Request tetap menjadi guard database terakhir.
- Ditambahkan acceptance test BKG-PRIVATE-OFFER-023.

## Departure History roster snapshot concurrency — 10 Desember 2026

- Finalisasi History mengunci CrewProfile lalu DepartureCrewRosterEntry (UUID menaik) sebelum menulis revision, konsisten dengan lock order roster writes.
- Ditambahkan acceptance test OPS-HISTORY-016 untuk mencegah snapshot kru campuran ketika roster berubah paralel.

## Audit module ownership untuk cross-domain transaction — 10 Desember 2026

- Audit menemukan beberapa lifecycle transaction harus mengubah fakta milik Booking, Scheduling, Payment, dan Operations dalam satu atomic unit. Diselaraskan dengan prinsip module-owned writes: orchestrator menggunakan command/query ports dan satu TransactionRunner context; tidak ada direct cross-module table writes.
- Booking.Reschedule menulis Booking pointer melalui Booking module dan reserve/release CapacityAllocation melalui Scheduling command ports.
- Scheduling.OperatorCancellation menulis Departure/event/resolution/allocation, memanggil Booking.CancelByOperator/Reschedule dan Payment.CreateOperatorRefunds. Payment payout berjalan setelah commit; `refund.payout.succeeded.v1` menyelesaikan resolution setelah semua payout sukses.
- Operations.CompleteExecution menulis TripExecution, memanggil Scheduling.CompleteDeparture dan Booking.CompleteForDeparture; Booking membuat BookingStatusHistory. Abort memanggil Scheduling.AbortDeparture tanpa komersial side effect otomatis.
- Use cases BKG-017/018 dan acceptance tests SCH-RESCHEDULE-009, SCH-CANCEL-016, OPS-EXEC-006 ditambahkan; traceability diperbarui.

## Scheduling command port untuk terminal Departure — 10 Desember 2026

- Ditambahkan SCH-009 untuk `Scheduling.CompleteDeparture` dan `Scheduling.AbortDeparture`, dipanggil Operations setelah TripExecution terminal. Scheduling tetap satu-satunya writer status Departure; Operations satu-satunya writer TripExecution.
- Command ports berbagi transaction context; tidak ada direct cross-module table writes. Traceability dan use-case catalog diperbarui.

## Reschedule dan terminal participant preservation — 10 Desember 2026

- Diperjelas bahwa pemindahan seluruh Booking tidak berarti mengaktifkan kembali peserta CANCELLED/FORFEITED. Status peserta dan snapshot capacity_units/participant_count dipertahankan; manifest tujuan tetap hanya menampilkan peserta ACTIVE.
- Ditambahkan acceptance test SCH-RESCHEDULE-010 dan traceability.

## Penajaman migration target CapacityAllocation FK — 10 Desember 2026

- Initial migration `20261205080000_initial_schema` membuat unique index `bookings_id_departure_id_key` dari Prisma `@@unique([id, departure_id])`; integrity migration menambahkan `capacity_allocations_booking_departure_fkey` yang menggunakannya.
- Target migration forward-only harus melepas composite FK lebih dahulu, lalu unique index pendukung, dan menghapus deklarasi `@@unique([id, departure_id])` dari Prisma schema. Dua FK independen CapacityAllocation tetap dipertahankan. Preflight memeriksa tidak ada FK lain yang bergantung pada unique index tersebut.

## Refund/payout concurrency dan finance cash-out — 10 Desember 2026

- Refund REQUESTED mengunci source_amount pada ledger sumber; seluruh Refund REQUESTED/APPROVED/PROCESSING/PAID dihitung sebagai reservation terhadap net allocation peserta dan paid-share. Approval tidak mengubah reservation; amendment harus mengulang ceiling check.
- Refund approval, participant allocation adjustment, dan cancellation memakai lock order konsisten: PaymentObligation → PaymentTransaction (UUID) → participant allocation (UUID) → Refund (UUID) → Refund source (UUID) → adjustment. Rejection/cancellation terminal melepas reservation atomik.
- Payout retry hanya setelah FAILED; timeout/hasil eksternal tidak pasti menjadi UNKNOWN, tetap PROCESSING, dan menahan attempt kedua sampai provider/bank mengonfirmasi hasil. Partial unique satu attempt PENDING/UNKNOWN per Refund dan UNIQUE satu RefundPayout sukses per Refund menjadi guard database.
- Satu payout sukses harus sama dengan approved_amount; jika transfer ganda eksternal terkonfirmasi, catat sebagai payout exception terpisah dan rekonsiliasikan, jangan menandai attempt kedua FAILED.
- PaymentException RETURN_FUNDS menjadi cash-out fact hanya setelah attempt SUCCEEDED dan resolution RETURN_FUNDS dibuat atomik; typed reconciliation PAYMENT_EXCEPTION_RETURN, proof bound ke attempt, Finance metric terpisah.
- Ditambahkan PAY-REFUND-018..019 dan FIN-RECON-012; diperbaiki logical schema, DDL, Data Dictionary, API, traceability, transaction spec, dan audit register. Tetap docs-only; tidak ada Prisma/migration/runtime.

## Refund payout fan-in — operator cancellation — 10 Desember 2026

- Diperjelas bahwa satu resolution dapat mencakup beberapa Refund peserta dan sumber transaksi. Scheduling hanya menyelesaikan resolution setelah seluruh Refund PAID, menggunakan event `refund.payout.succeeded.v1` dan Payment query port; duplicate event idempoten.
- Ditambahkan acceptance test SCH-CANCEL-017 dan traceability.

SCH-010 ditambahkan sebagai consumer use case untuk fan-in payout; traceability menunjuk SCH-CANCEL-017.

## API contract reconciliation — operator cancellation — 10 Desember 2026

- Endpoint operator cancellation diselaraskan: `POST /admin/scheduling/departures/{id}/cancel` membuat event + seluruh resolution PENDING untuk Booking dengan allocation ACTIVE; `GET` event membaca status; `POST /admin/scheduling/departure-cancellation-resolutions/{resolutionId}/decision` mencatat pilihan Booker yang diterima offline oleh Admin.
- Decision endpoint memerlukan fresh MFA step-up, Idempotency-Key, expectedUpdatedAt, reason, dan targetDepartureId hanya untuk RESCHEDULE. Tidak ada public/customer endpoint atau client-supplied refund amount. Target tidak tersedia menghasilkan 409 dan resolution tetap PENDING.
- API Contracts V1, Scheduling API, Use Case Catalog, Authorization Matrix/Traceability, dan readiness register diselaraskan. Ditambahkan SCH-CANCEL-018.

## Rekonsiliasi API V1 dan Operations V1 — 10 Desember 2026

- Consolidated API V1 diselaraskan dengan dedicated Scheduling/Operations contracts: event creation membuat resolution PENDING set, decision endpoint mengacu pada `resolutionId`, memakai Idempotency-Key/expectedUpdatedAt/fresh step-up, dan tidak ada public resolution endpoint.
- TripExecution start/complete/abort idempotency, server timestamp, PUBLISHED start guard, command-port orchestration, BookingStatusHistory, dan no automatic commercial side effect after abort diselaraskan lintas API V1, Operations API, use case catalog, authorization, dan traceability.
- Manifest filter ditegaskan: Booking CONFIRMED + allocation ACTIVE cocok dengan Booking.departure_id + BookingParticipant ACTIVE. Departure History difinalisasi Admin terpisah setelah Departure terminal.
- Diperbarui error codes untuk execution-start race, stale/non-pending resolution, dan target capacity unavailable. Test SCH-CANCEL-018 menutup Admin resolution API contract.

## Keputusan unpaid share peserta CANCELLED — dikonfirmasi Owner 10 Desember 2026

- Unpaid `remainingAmount` peserta CANCELLED langsung dikeluarkan dari `collectibleBalance`; peserta ACTIVE lain tidak menanggungnya dan tidak ada penagihan sisa kepada peserta CANCELLED.
- Gross `PaymentObligation.amount_due` dan transaksi provider historis tidak ditulis ulang. Recompute collectibleBalance serta revoke/supersede PaymentInstruction BALANCE stale harus atomik/idempoten.
- Paid-share peserta CANCELLED tetap mengikuti refund schedule snapshot: H-14+ 100%, H-13..H-7 50%, di bawah H-7..H-0 0%. Pada H-3 atau lebih dekat, tidak ada refund; unpaid remainder tidak ditagih; slot hangus.
- OPEN DECISION unpaid share ditutup. Catatan lama yang menyebut remedy Departure ABORTED sebagai OPEN DECISION telah disupersede oleh keputusan Owner: penanganannya adalah SOP/internal NUN di luar workflow Core V1. Acceptance PAY-BALANCE-004..006 ditambahkan.



## Audit akhir lintas domain — 10 Desember 2026

### Area yang telah diaudit pada level kontrak

- Identity & access: login/MFA, RBAC delegation, AuditEvent, staff lifecycle, session revocation, password reset, one-time Owner bootstrap, dan break-glass boundary.
- Booking/Scheduling/Operations: CapacityAllocation historis setelah reschedule, deterministic lock/transaction boundaries, command-port module ownership, operator cancellation, TripExecution complete/abort, manifest, dan Departure History.
- Payment/Finance: participant cancellation/unpaid share CLOSED, Refund source reservation, allocation-adjustment protection, payout attempt UNKNOWN/retry, satu successful payout per Refund, PaymentException RETURN_FUNDS sebagai typed cash-out source, dan reconciliation/Finance metric isolation.
- Frontend contracts: website checkout tanpa upload KTP, Admin identity UI, Team Directory CTA, dan batas bahwa kontak resmi dibaca dari published SiteConfigurationRevision.

### Temuan rekonsiliasi yang masih harus ditutup

1. Readiness Matrix sebelumnya masih menyebut beberapa audit sebagai belum dimulai/berjalan tanpa memasukkan hasil audit identitas, kapasitas, dan Finance terbaru. Matriks diperbarui untuk membedakan audit sub-area selesai dari global sign-off.
2. Register audit sebelumnya belum mencatat audit refund/payout concurrency dan typed PaymentException RETURN_FUNDS terbaru. Catatan ini menambahkan hasil serta acceptance references PAY-REFUND-018..019 dan FIN-RECON-012.
3. Penanganan Departure ABORTED setelah TripExecution dimulai merupakan SOP/internal NUN di luar workflow Core V1; Core hanya mencatat lifecycle abort dan Departure History.
4. Kontak sosial/WhatsApp/email resmi NUN merupakan data konfigurasi konten frontend/CMS, bukan konstanta backend atau identity credential. Nilai yang diberikan Owner harus dimasukkan ke SiteConfiguration melalui onboarding/CMS dan diverifikasi/ditampilkan sesuai published revision.
5. Target schema dalam dokumen tidak boleh dibaca sebagai kondisi `main`. M1A–M3C (termasuk KTP cleanup, exact-50% DP, participant lifecycle/cancellation, allocation/refund source ledger, CapacityAllocation FK correction, PaymentException, typed reconciliation, invitation/password reset, dan crew roster) telah tersedia pada schema/migration `main`. Team Directory dan Media Runtime pada PR #137 belum merge; paket retention/export/archive tetap merupakan gap terpisah.
6. Final sweep harus memeriksa seluruh 66 dokumen isi, tautan, endpoint, acceptance ID, dan test-to-use-case traceability. Inventaris branch saat ini 68 berkas Markdown (66 dokumen isi + 1 register audit + 1 indeks).

### Kesimpulan audit

**Audit lintas domain utama telah dilakukan, tetapi Docs-First belum memperoleh global sign-off.** Dokumen desain modul sebagian besar sudah rinci untuk implementasi bertahap; belum aman menyatakan keseluruhan docs siap implementasi sampai final sweep, rekonsiliasi `main`, dan CI exact-head selesai. Tidak ada perubahan runtime, Prisma, migration, database, frontend, atau Rush pada audit ini.

### Validasi PR

- PR #81 tetap Draft/open/unmerged.
- Pemeriksaan cross-cutting sebelumnya mencakup 61 dokumen isi dan indeks `docs/README.md`; empat dokumen Product/Feature Scope/Reference/Website IA tidak menunjukkan konflik pada pemeriksaan tersebut. Ini bukan pengganti pemeriksaan manual mendalam per area, dan register audit sendiri juga harus direview sebelum global sign-off.
- SiteConfiguration snapshot/API diperluas secara dokumentatif untuk `contact.email`, `social.instagramUrl`, dan `social.tiktokUrl` selain `contact.whatsappNumber`; URL sosial dibatasi HTTPS + host resmi. Ditambahkan CMS-SITE-003..006 dan traceability. Tidak ada kolom DB baru karena semua nilai berada pada `content_snapshot` JSONB.
- Kontak resmi NUN diterima sebagai seed data frontend/CMS; WhatsApp harus dinormalisasi E.164 dan diverifikasi sebelum publish produksi. Tidak menjadi konstanta backend.
- CTA Team Directory diselaraskan: label “Konsultasi Private Trip”; pesan menyebut nama profil saja, tanpa jabatan/peran.
- Head sebelum pembaruan validasi ini: `92169af8e4b71cd85826e287b255db3a3968780d`; CI exact head #48573029103 masih in_progress, belum lulus.
- Rush + PNPM tetap ditunda sampai Docs-First sign-off.


## Audit silang lanjutan — 10–11 Desember 2026

- Data traceability Finance diperbarui: PAY-009/FIN-005 kini secara eksplisit melacak reason/evidence reference wajib pada Admin reconciliation; hanya system-import path terdokumentasi boleh menghilangkan `reference_note` jika provenance/idempotency setara.

- Finance reconciliation reason contract: Authorization Matrix dan acceptance `FIN-RECON-010` sudah menolak create tanpa reason, tetapi API sebelumnya hanya menyebut `referenceNote?` opsional. Kini Admin API mewajibkan `referenceNote` sebagai reason/evidence reference; Transaction Specification dan DDL menyatakan hanya system-import path terdokumentasi yang boleh mengosongkannya jika provenance/idempotency setara. Data Dictionary `reference_note` nullable tetap konsisten dengan pengecualian system import tersebut.

- Blueprint alignment: `backend-module-implementation-blueprint.md` sebelumnya hanya menyebut generic Outbox worker/retry, tanpa controlled Admin replay atau NotificationTemplate management. Kini mengikat workload identity, DEAD_LETTER-only replay dengan step-up/reason/idempotency, immutable event identity, template unique/channel validation, idempotency + `expectedUpdatedAt`, audit, dan channel activation boundary ke blueprint serta acceptance tests.

- Traceability/use-case reconciliation: `backend-use-case-catalog.md` kini memisahkan INT-008 Manage NotificationTemplate dari INT-001..004 Outbox/Delivery. `backend-data-traceability.md` juga memisahkan entity/API/permission/test scope: INT-001..004 untuk Outbox + NotificationDelivery, INT-005..007 untuk Audit/Evidence, INT-008 untuk NotificationTemplate. Tidak lagi ada `Internal contract TBD` pada INT-001..004.

- Outbox/Notification cross-audit: `INT-001..004` sebelumnya berstatus `Internal contract TBD` walaupun traceability menyebut `INT-OUTBOX-001..014`. API detail, Authorization Matrix, Data Traceability, dan Testing Specification kini selaras: atomic Outbox insert, lease/SKIP LOCKED/reclaim, at-least-once deduplication, bounded retry, dead-letter/poison event, Admin replay yang idempotent dan hanya untuk DEAD_LETTER, template create/update idempotency + `expectedUpdatedAt`, append-only delivery attempts, recipient/provider-secret redaction, channel activation boundary, dan isolasi source business state. Runtime tetap belum diimplementasikan.

- Finance persistence cross-audit: `postgresql-logical-schema.md` sebelumnya masih menggambarkan `reconciliation_records` hanya dengan `payment_transaction_id`, padahal DDL Design, Data Dictionary, dan Transaction Specification sudah menetapkan typed nullable FK untuk PaymentTransaction, RefundPayout, dan finalized PaymentExceptionResolution RETURN_FUNDS. Logical Schema kini menandai perubahan itu sebagai target additive (bukan schema `main` saat ini) beserta source_type pairing, statement-line uniqueness, currency/amount ceiling, append-only/no-source-mutation. DDL index map juga menambahkan `(payment_exception_resolution_id, reconciled_at)`.

- API summary consistency: `api-contracts-v1.md` sebelumnya masih membatasi ringkasan Finance pada PaymentTransaction dan tidak membedakan PaymentException RETURN_FUNDS outflow; ringkasan overview/reconciliation kini memakai ketiga canonical source dan metric exception-return terpisah. CrewProfile PUT/deactivate/private-contact endpoint ditambahkan, dan mutasi void Expense secara eksplisit membawa Idempotency-Key. Seluruh row tabel API summary yang disentuh diperiksa ulang jumlah kolomnya.

- CrewProfile private-contact gap: Authorization Matrix sebelumnya memiliki permission `crew.pii.read`, tetapi API tidak menyediakan route spesifik untuk membaca nomor privat secara terbatas. Ditambahkan `GET /admin/crew/{crewProfileId}/private-contact` yang memerlukan `departureId`, reason, permission `crew.pii.read`, dan active `DepartureCrewRosterEntry` pada Departure yang diizinkan; setiap akses menghasilkan AuditEvent. List/roster tetap masked dan tidak ada akses massal. `CREW-PROFILE-002` kini menguji positive/negative scope dan audit.

- CrewProfile lifecycle gap: API summary V1 sebelumnya hanya menampilkan GET/POST CrewProfile, sementara detail sudah memiliki PUT/deactivate. Ringkasan kini menambahkan PUT dengan `Idempotency-Key` + `expectedVersion` dan deactivate dengan `Idempotency-Key`. `crew.manage` matrix diselaraskan. Acceptance `CREW-PROFILE-001..002` menutup CRUD authorization/idempotency/optimistic concurrency dan private-contact isolation; deactivation integrity tetap diuji satu kali pada `SG004-ROSTER-011` agar tidak menduplikasi test.

- API/Finance/Crew cross-audit lanjutan: API detail, Authorization Matrix, Backend Data Traceability, Use Case Catalog, Module Blueprint, dan Testing Specification direkonsiliasi terhadap `docs/domain/transaction-specifications.md` §17. Finance hanya membaca source Payment termasuk `PaymentExceptionResolution RETURN_FUNDS` finalized; source ini terpisah dari RefundPayout, memiliki typed FK `payment_exception_resolution_id`, dan ditampilkan sebagai exception-return outflow terpisah. PaymentException receipt/queue dan payout attempt yang belum sukses bukan cash fact. FIN-005 diperluas dari rekonsiliasi PaymentTransaction saja menjadi ketiga canonical source. Authorization Matrix juga diperbaiki: paragraf CrewAssignment yang sebelumnya memutus tabel Markdown dipindah setelah baris permission terakhir, dan batas deferred kini eksplisit meliputi tidak digunakan/dibuat/dibaca/diubah/diekspose.

- Finance read-model cross-audit: Integration Contracts, Module Blueprint, dan Use Case Catalog sebelumnya masih menyebut Finance membaca Booking/Payment/Refund generik atau membatasi PAY-009 pada PaymentTransaction/RefundPayout. Kini secara eksplisit mencakup PaymentException queue/application/resolution, dan PAY-009 hanya menerima PaymentTransaction committed, RefundPayout sukses, atau PaymentExceptionResolution RETURN_FUNDS finalized sebagai typed source; FIN-001 menampilkan exception-return outflow terpisah, FIN-007 tetap read-only.

- Finance testing cross-audit: `PAY-RECON-002` dan `PAY-RECON-006` sebelumnya hanya menyebut RefundPayout/PaymentTransaction untuk outgoing/cumulative ceiling, padahal API, schema target, dan authorization juga mengizinkan finalized PaymentExceptionResolution RETURN_FUNDS. Acceptance diperbaiki agar tiga canonical source tercakup dengan pemisahan refund outflow vs exception-return outflow.

- Register clarifier: bagian `Temuan khusus` dari putaran awal adalah catatan historis baseline, bukan baris status kedua untuk inventaris. Judul dan header tabel diperjelas agar instruksi awal tidak dibaca sebagai status terkini; status audit resmi tetap berada pada satu baris per dokumen di `Daftar dokumen dan status audit`.
- OPS-007 cross-audit diperluas ke `backend-data-traceability.md` dan `backend-use-case-catalog.md`: CrewAssignment dihapus dari model yang digunakan pada V1, permission roster exact, dan trace test diperbarui ke SG004-ROSTER-001..011. CrewProfile deactivation tidak boleh meninggalkan active roster reference.

- Penutupan engineering gap SG-004: CrewProfile deactivation sekarang ditolak selama masih direferensikan DepartureCrewRosterEntry aktif (`CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES`); Admin harus menghapus entri roster terlebih dahulu. Tidak ada cascade. Penambahan/pergantian roster dan deactivation mengunci CrewProfile yang sama sehingga race diserialisasi. Acceptance `SG004-ROSTER-011` ditambahkan untuk penolakan, sukses setelah penghapusan roster, dan race concurrency. Ini keputusan engineering, bukan keputusan bisnis tambahan NUN.

- Audit Operations/Crew/Finance lanjutan: API roster memakai permission `operations.crew.roster.read/manage` yang sama dengan Authorization Matrix; sebelumnya API menulis placeholder `scoped crew roster read/manage`. Semua mutasi roster POST/PUT/DELETE kini mensyaratkan Idempotency-Key, dan PUT tetap mensyaratkan expectedVersion. `CrewAssignment` actual ditegaskan tidak digunakan/dibuat/dibaca/diubah/diekspose pada NUN V1. Finance reconciliation read scope dan ceiling kini mencakup PaymentTransaction, RefundPayout sukses, serta PaymentExceptionResolution RETURN_FUNDS finalized. SG004-ROSTER-008..010 menambahkan uji idempotency, permission/resource scope, unique role label, dan race validasi CrewProfile ACTIVE. Kebijakan deactivation CrewProfile saat masih direferensikan roster aktif tetap merupakan engineering gap yang harus ditutup sebelum runtime.

- Audit test traceability menemukan `SG008-ASSOC-001` masih menyebut delapan guard baseline dan menggolongkan PaymentException sebagai purpose-association guard. Matriks diperbaiki menjadi lima purpose-association trigger baseline, trigger keenam target Team Directory, dan typed PaymentException RETURN_FUNDS sebagai financial-claim validation terpisah. Ditambahkan trace ke CMS-TEAM-005/015..025, PAY-EXCEPTION-009/015..017, PAY-RECON-009/010, FIN-RECON-011/012, dan BKG-PRIVATE-OFFER-017..023; penomoran heading ganda diperbaiki. Ini cross-audit parsial, bukan klaim semua acceptance ID telah terpetakan.

- Link check untuk sembilan dokumen yang baru di-cross-audit: 46 relative Markdown links menuju 28 target unik; seluruh target berhasil ditemukan pada branch audit. Pemeriksaan ini tidak menyatakan anchor fragments atau seluruh link pada 61 dokumen telah selesai diverifikasi.

- Koreksi API/integration requirements: public CMS read kini secara eksplisit mencakup Team Directory melalui `TeamMemberProfile` aggregate dan revision/media lifecycle tersendiri; menghapus wording lama yang menempatkan profil Tim sebagai field template Page. Selaras dengan CMS runtime spec, publication/media audit, dan API contract.

- Audit silang sisa sembilan dokumen: arsitektur backend, API/integrasi, SG-001 runtime, schema identity/roster, workplan V1, CMS publication/media, Finance/Outbox/reconciliation, Identity/access, dan Private Trip lifecycle dicocokkan dengan keputusan NUN, API contracts, logical schema/DDL, transaction specs, SG-008, serta implementasi `main`. Seluruhnya baru berstatus cross-audit parsial; route-level trace, complete acceptance/test evidence, dan readiness proof belum ditutup.
- Finance audit diperbaiki agar batas domain mencakup canonical `PaymentExceptionResolution RETURN_FUNDS`, typed reconciliation source, dan jalur lock PaymentException → payout attempt → upload intent → media → resolution; attempt PENDING/UNKNOWN/FAILED bukan cash-out. Perubahan menyelaraskan audit dengan transaction spec, API Operations/Finance, DDL, dan SG-008.

- Audit CMS runtime menemukan referensi SG-008 yang mencampur sembilan association/reference paths dengan jumlah purpose-association triggers. CMS runtime kini menyatakan sembilan paths/13 triggers baseline, lima purpose-association triggers, dan Team Directory menambah path kesepuluh/trigger keenam; PaymentException typed claim tetap financial-claim validation terpisah.

- Audit tambahan readiness/API: `ddl-readiness-and-open-decisions.md` diperiksa terhadap keputusan bisnis, migration/preflight gates, Team Directory, dan onboarding; `authentication-and-authorization.md` dicocokkan dengan session/MFA/RBAC implementation; Booking/Payment API diperiksa ulang dan definisi status PaymentObligation yang berulang dihapus. Semua tetap cross-audit parsial.

- Audit lanjutan Domain/API/Identity: Domain Model dan Status Lifecycle dicocokkan dengan keputusan peserta, pembayaran, ABORTED, roster, Team Directory; Schema DDL Audit diperiksa terhadap dependency KTP legacy, DP fixed 50%, catalog assertion, dan FK CapacityAllocation; API V1 serta Identity/Security contract diperiksa silang dengan permission, session/MFA, dan route boundaries. Status hanya dinaikkan ke cross-audit parsial.
- Struktur diperbaiki tanpa mengubah semantics: `api-contracts-v1.md` mengurutkan 9.1 sebelum 9.2; `identity-security-implementation-specification.md` mengurutkan 11.1 sebelum 11.2; `api-contracts-booking-payment-v1.md` memindahkan 4.1.1 ke bawah 4.1; `schema-ddl-audit.md` memakai penomoran 6.6, 7, dan 8 tanpa nomor duplikat.

- Audit lanjutan Domain/API/CMS: Logical Schema, Data Dictionary, DDL Design, Team Profile specification, CMS runtime/API, Authorization Matrix, Data Traceability, dan CMS-TEAM-001..025 dicocokkan secara parsial. Status register hanya dinaikkan ke `Cross-audit parsial`; tidak ada klaim audit penuh.
- `transaction-specifications.md`: subbagian collectibleBalance ditempatkan kembali di bagian Payment sebelum pembatalan/refund; bagian Finance diberi nomor 17–18 agar tidak bertabrakan dengan bagian 15–16 sebelumnya. Isi kebijakan tidak diubah.
- `postgresql-ddl-design.md`: duplikasi satu entri partial unique index Team Directory dihapus. Target Team Directory tetap additive dan belum ada pada Prisma/main.

- Pemeriksaan cross-cutting terhadap inventaris PR yang saat itu berjumlah 63 file Markdown (61 dokumen isi + register audit + indeks) digunakan untuk mencari drift pada keputusan DP, KTP, unpaid share, ABORTED, refund/payout, CTA Team Directory, dan batas operasional V1. Pemeriksaan tersebut tidak menggantikan audit penuh setiap dokumen.
- Ditemukan gap baru: frontend integration spec menyebut Instagram, TikTok, dan email publik berasal dari SiteConfigurationRevision, sementara allowlist API/Data Dictionary/Logical Schema sebelumnya hanya mendefinisikan WhatsApp. Gap ditutup dengan field JSON snapshot `contact.email`, `social.instagramUrl`, `social.tiktokUrl`, validasi email/E.164, HTTPS-only dan platform-host allowlist; public response hanya membaca published snapshot.
- CMS-SITE-003..006 menguji URL/contact invalid, draft isolation, publish/remove, public response, dan cache invalidation. Traceability CMS-001..006 merujuk acceptance IDs tersebut.
- Kontak yang diterima Owner: Instagram `nunadventure`, TikTok `nunadventureindonesia`, WhatsApp `085782002725`, email `nalurinegriadventureindonesia@gmail.com`. Data menjadi seed SiteConfiguration/CMS, bukan hardcoded frontend/backend constants. Format E.164 WhatsApp yang diperkirakan `+6285782002725` harus dikonfirmasi saat onboarding.
- Audit ini menutup gap kontrak data kontak, bukan implementasi CMS/frontend. Tidak ada runtime, Prisma, migration, database, atau UI yang diubah.



- Catatan historis sebelum M1B: cross-audit schema/domain menemukan baseline `main` dan catalog probe masih menerima 50.01%–99.99%. M1B kemudian menutup gap constraint tersebut pada `main`; preflight populated database tetap merupakan gerbang deployment. Tidak ada perubahan schema/runtime pada catatan audit historis ini.

- Cross-audit identitas peserta menemukan ketidakkonsistenan antara Privacy Notice (alamat terdaftar), nama fisik legacy `ktp_address_ciphertext`, dan target Core `registered_address_ciphertext`. Logical Schema, Data Dictionary, DDL Design, dan schema-gap blueprint kini membedakan eksplisit kolom legacy pada `main` dari nama canonical target; target migration wajib mempertahankan ciphertext dan kompatibilitas intake version 0. Backend Testing Spec menambahkan `IDENTITY-POLICY-003` untuk preservasi ciphertext. Tidak ada perubahan Prisma/SQL/runtime dan audit inventory tidak berubah.

- Cross-audit Refund source menemukan `postgresql-logical-schema.md` menyebut SUM(source_amount) harus sama dengan `approved_amount`, bertentangan dengan data dictionary, DDL, dan transaction specification yang menetapkan source rows immutable sebagai reservation saat REQUESTED dengan total sama dengan `requested_amount`. Logical schema diselaraskan; approval yang lebih rendah tidak mengubah reservation, sedangkan payout tetap harus sama dengan `approved_amount`. Tidak ada perubahan runtime/migration.

- Cross-audit Scheduling menemukan Data Traceability merujuk SCH-CAPACITY-001..017, tetapi Backend Testing Specification hanya mendefinisikan SCH-CAPACITY-015..017. Range placeholder yang tidak memiliki skenario dicabut dari traceability; ditambahkan SCH-CAPACITY-018 untuk drift reconciliation counter-vs-active-ledger, Booking↔allocation ownership, capacity bound, alert/audit, dan controlled repair tanpa auto-correction. Traceability kini menunjuk hanya SCH-CAPACITY-015..018. Ini menutup gap spesifikasi acceptance, bukan bukti test/runtime tersedia.

- Cross-audit Booking/Capacity menemukan Transaction Specification §6.3 masih mengatur penambahan/pengurangan peserta dengan mutasi `participant_count`, allocation, dan counter, bertentangan dengan V1 yang membekukan roster setelah Booking dibuat dan melarang penambahan/penggantian peserta. §6.3 kini menyatakan roster/participant_count immutable; CANCELLED/FORFEITED tidak mengubah capacity allocation. Perubahan capacity units hanya melalui aksi Admin Scheduling terpisah tanpa mutasi roster. Ditambahkan BKG-SNAPSHOT-005 dan Data Traceability diperbarui ke BKG-SNAPSHOT-001..005. Ini koreksi kontrak dan acceptance, bukan implementasi runtime.

- Cross-audit lifecycle peserta/payment menemukan acceptance coverage belum mengunci race keputusan pembatalan peserta terhadap callback Midtrans tahap BALANCE. Ditambahkan PAY-BALANCE-007 dengan lock order Departure → Booking → PaymentObligation: cancellation-first merevoke/supersede instruksi lama dan callback nominal lama menjadi PaymentException; callback-first mengakui transaksi/alokasi secara atomik lalu keputusan cancellation menghitung ulang paid-share/refund ceiling. Data Traceability diperluas ke PAY-BALANCE-001..007. Ini acceptance specification, bukan runtime/test execution.

- Payment/Refund concurrency cross-audit menemukan urutan lock global §2.2 menempatkan PaymentAllocationAdjustment sebelum Refund/source, sedangkan alur approval dan PAY-ALLOC-011 mengunci Refund/source sebelum adjustment. Urutan kanonis diperbaiki: PaymentObligation → PaymentInstruction/provider claim → PaymentTransaction → participant allocation → Refund → Refund source → adjustment → payout attempt/payout. Ini menghilangkan lock-order inversion yang dapat memicu deadlock pada adjustment-vs-refund. Catatan historis mengenai `approved_amount < requested_amount` pada temuan ini telah SUPERSEDED/CLOSED oleh keputusan Owner 11 Desember 2026: Admin hanya approve nominal policy-derived secara penuh atau reject; tidak ada discretionary partial approval maupun klaim ulang selisih.

- Payment/Refund/Payout cross-audit menemukan lock-order inversion: global Transaction Specification mengunci PaymentAllocationAdjustment sebelum Refund/source, sedangkan PAY-ALLOC-011 dan approval flow mengunci Refund/source lebih dahulu. Urutan global dan Module Integration Contract kini diselaraskan: PaymentObligation → PaymentInstruction/provider claim → PaymentTransaction → participant allocation → Refund → Refund source → adjustment → payout attempt/payout → payout exception → reconciliation. PaymentExceptionReturnPayoutAttempt juga dimasukkan pada urutan kanonis. Ini mencegah deadlock akibat jalur adjustment-vs-refund yang mengambil row dengan urutan berbeda.
- Payout concurrency audit menemukan bahwa dua transfer eksternal yang sama-sama sukses tidak dapat direpresentasikan dengan benar oleh satu RefundPayout UNIQUE(refund_id); discrepancy biasa bukan cash fact dan tidak masuk Finance cash-out. Ditambahkan desain target additive `RefundPayoutException` + attempt terminal `EXTERNAL_DUPLICATE`, bukti REFUND_PROOF, verifikasi bank/provider, typed reconciliation source `REFUND_PAYOUT_EXCEPTION`, dan metrik exceptional refund cash-out terpisah. Refund tetap PAID dan tetap hanya memiliki satu RefundPayout canonical. API, authorization, use case, schema/DDL, media upload target, retention guard, Finance read/reconciliation, Data Traceability, dan acceptance PAY-REFUND-020..022 / FIN-RECON-013 diselaraskan. Tidak ada Prisma/migration/runtime yang diubah.
- Catatan OPEN — CLIENT DECISION tentang `approved_amount < requested_amount` telah DITUTUP pada 11 Desember 2026 setelah Owner menegaskan bahwa nominal refund wajib mengikuti policy pembatalan NUN. Backend menghitung `requested_amount` dari policy snapshot + paid-share; Admin hanya approve nominal eligible secara penuh atau reject. Saat APPROVED, `approved_amount = requested_amount`; tidak ada discretionary reduction atau pengajuan ulang selisih. Untuk entitlement 0%, tidak dibuat Refund/payout reservation bernilai nol.
- Operational Readiness diperbarui untuk memonitor refund payout PENDING/UNKNOWN, verified RefundPayoutException exceptional cash-out, dan umur discrepancy rekonsiliasi; incident response kini mencakup verifikasi transfer tambahan melalui bank/provider. Tidak ada klaim readiness/runtime.

## Koreksi struktur dan duplikasi lintas dokumen — 11 Desember 2026

- `api/api-and-integration-requirements.md`: pemisah paragraf ditambahkan sebelum tabel konsumen agar tabel dirender dan dibaca sebagai tabel Markdown, bukan lanjutan paragraf.
- `domain/postgresql-logical-schema.md`: pengulangan definisi pengecualian peserta CANCELLED/FORFEITED dari `collectibleBalance` dihapus; definisi lengkap tetap satu kali pada subbagian Gross PaymentObligation dan collectible balance.
- Temuan tersebut bersifat editorial/kejelasan kontrak; tidak mengubah keputusan bisnis, schema target, atau status implementasi. Kedua dokumen tetap `Cross-audit parsial`; tidak ada status audit penuh yang dinaikkan.

- Audit silang Pricing menemukan wording lama `price_adjustment` sebagai OPEN DECISION pada Logical Schema bertentangan dengan DDL Readiness. Logical Schema diselaraskan: numeric bertanda menerima positif/nol/negatif tanpa CHECK tanda; nilai awal nol bila tidak ada biaya khusus. Register keputusan menempatkan konfigurasi nilai pada tanggung jawab engineering, bukan keputusan bisnis terbuka NUN. Dokumen tetap cross-audit parsial karena route/transaction/pricing acceptance masih perlu ditelusuri.


- SG-008 cross-audit lanjutan: matriks `CMS Media upload` pada desain purpose sebelumnya belum mencantumkan `TeamMemberProfileRevisionMedia`, padahal asosiasi target tersebut sudah didefinisikan sebagai `CMS_CONTENT` pada inventory association, matriks purpose guard, CMS API, dan runtime specification. Matriks upload diperbarui agar mencakup asosiasi Team Directory. Ini koreksi traceability dokumentasi; tidak mengubah schema/runtime dan status audit tetap cross-audit parsial.


## Rekonsiliasi Booking lifecycle, reschedule, dan snapshot — 11 Desember 2026

- Cross-audit menemukan mismatch identifier: Use Case Catalog mendefinisikan reschedule sebagai `BKG-011`, sedangkan Data Traceability menaruhnya pada `BKG-016`. Traceability kini menggunakan `BKG-011`, selaras dengan katalog; acceptance Booking-specific dipisahkan dari acceptance kapasitas Scheduling.
- Baris gabungan `BKG-010..012` yang sebelumnya bertanda `TBD` dipecah menjadi tiga kontrak: worker expiry/forfeiture (`BKG-010`), reschedule (`BKG-011`), dan immutable commercial snapshot (`BKG-012`). Snapshot dinyatakan sebagai side effect atomik saat Open Trip checkout atau Private Trip Offer acceptance, bukan endpoint mandiri.
- `backend-testing-specification.md` kini mendefinisikan `BKG-LIFECYCLE-001..007` untuk expiry 15 menit, provider timestamp terlambat, H-3 forfeiture, idempotency/concurrency, dan pemisahan deadline BALANCE; `BKG-RESCHEDULE-001..006` untuk authorization, H-7, whole-Booking move, terminal participant, snapshot, one-time limit, rollback/idempotency; serta `BKG-SNAPSHOT-001..004` untuk source snapshot Open/Private Trip, master revision isolation, atomicity, dan immutability.
- H-3 forfeiture tidak melepaskan CapacityAllocation otomatis; expiry Booking awal FULL/DEPOSIT melepaskan allocation satu kali melalui Scheduling command port. Batas ini dinyatakan eksplisit pada acceptance tests.
- Ini rekonsiliasi kontrak dokumentasi dan acceptance specification, bukan klaim migration/runtime/test implementation. Status register tidak dinaikkan; inventaris dan status audit tetap 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa.

## Rekonsiliasi identity schema reusable vs NUN V1 — 11 Desember 2026

- Cross-audit SG-001 identity menemukan target reusable Core `identity_document_type`, `identity_issuing_country_code`, dan `registered_address_ciphertext` telah disebut pada Schema Design Reconciliation, tetapi belum diekspresikan sebagai field-level target DDL/Data Dictionary yang terpisah dari baseline `main`.
- Data Dictionary kini mencantumkan ketiga field sebagai target additive masa depan dan menegaskan `identity_reference_ciphertext` tetap generik. DDL Design menambahkan invariant target serta memisahkan migrasi identity-policy abstraction dari cleanup upload KTP SG-001.
- DDL row `booking_participants` diperjelas: kolom fisik `ktp_address_ciphertext` pada `main` adalah alamat yang diketik dan dienkripsi, bukan file/foto KTP; penggantian nama menjadi `registered_address_ciphertext` merupakan migrasi terpisah. Cleanup SG-001 tetap menghapus TemporaryRestrictedUpload/KTP_FRONT guard, bukan alamat ciphertext.
- NUN V1 tetap policy WNI/NIK 16 digit tanpa upload KTP; shared Core tidak boleh menyimpulkan kewarganegaraan dari jenis dokumen, nomor dokumen, atau negara penerbit. Generic identity-document policy lintas instalasi tetap terpisah dari field NUN V1; M1A sudah tersedia pada `main`.
- Status audit tetap cross-audit parsial; inventaris tetap 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa.

## Rekonsiliasi Booking dengan seluruh peserta terminal — 11 Desember 2026

- Cross-audit menemukan frasa `Booking masuk proses penutupan/rekonsiliasi` saat semua peserta menjadi CANCELLED/FORFEITED, tetapi tidak ada state transition, worker, API, atau acceptance yang mendefinisikan proses tersebut.
- Kontrak kini konsisten: lifecycle peserta terpisah dari Booking.status. Bila seluruh peserta terminal akibat cancellation/forfeiture participant-level, Booking mempertahankan status terakhir; tidak ada workflow penutupan otomatis, perubahan gross PaymentObligation/ledger, atau pelepasan CapacityAllocation. Manifest tidak menampilkan peserta terminal dan collectibleBalance menjadi nol bila tidak ada peserta ACTIVE.
- Booking hanya menjadi CANCELLED melalui keputusan cancellation scope BOOKING atau operator Departure cancellation yang sah. Perubahan kapasitas tetap aksi Admin terpisah yang terotorisasi dan diaudit.
- Status ini ditambahkan pada Status Lifecycle Catalog, Transaction Specification, Booking/Payment API, Use Case Catalog, Data Traceability, Readiness Matrix, dan acceptance `BKG-CANCEL-018`. Ini keputusan batas engineering yang menjaga pemisahan aggregate; tidak menambah keputusan bisnis baru untuk NUN.
- Migration/runtime belum diimplementasikan; participant status dan cancellation scope tetap blocker schema. Status audit dokumen tidak dinaikkan.

## Koreksi metode audit agregat Test ID — 11 Desember 2026

Pemeriksaan ulang menemukan bahwa hitungan agregat lama berdasarkan pencocokan ID secara verbatim lintas dokumen (346, 74, dan 37) tidak dapat dipakai untuk menyatakan jumlah test yang hilang atau coverage gap. Traceability menggunakan parent ID, rentang, dan beberapa format identifier; skenario juga dapat berada pada spec test khusus, bukan hanya Backend Testing Specification. Karena itu angka tersebut dicabut sebagai temuan kuantitatif. Status tiap use case harus ditentukan melalui pemeriksaan semantik satu per satu terhadap dokumen test yang relevan. Aturan placeholder pada Data Traceability tetap berlaku: ID tanpa skenario eksplisit pada spesifikasi test yang relevan bukan acceptance evidence dan tidak dapat membuat modul Ready. Koreksi ini tidak menaikkan status audit dokumen atau mengubah hitungan inventaris 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa.


## Rekonsiliasi kontrak visibility upload CMS/Catalog — 11 Desember 2026

Cross-audit SG-008 menemukan konflik antara kontrak API upload-intent CMS/Catalog yang sebelumnya menerima field `visibility` dari client dan desain SG-008 yang menolak purpose/visibility dari client. Kontrak API kini menghapus field tersebut; server menetapkan purpose dan visibility sesuai policy domain. Pemeriksaan juga menemukan bahwa mekanisme owner-authorized transition ke `PUBLIC` belum dijabarkan sebagai endpoint atau command pada alur publish, padahal publikasi mensyaratkan `PUBLIC`. Ini dicatat sebagai OPEN — ENGINEERING dan harus ditutup pada API/application/transaction contract sebelum CMS/Catalog Ready. Tidak ada perubahan schema, migration, runtime, atau test implementation; status audit dokumen dan hitungan inventaris tidak dinaikkan.


## Rekonsiliasi klasifikasi gerbang DDL — 11 Desember 2026

Dokumen DDL Readiness sebelumnya memberi judul section 4 seolah-olah masih ada keputusan bisnis NUN yang harus ditutup, padahal isi mayoritas merupakan baseline terkonfirmasi dan gerbang engineering/onboarding; section 6 juga menyatakan tidak ada keputusan bisnis yang menunggu untuk desain Core V1. Judul diperbaiki menjadi rekonsiliasi baseline dan gerbang engineering. Baris pembatalan kini membedakan policy peserta, pembatalan Departure oleh NUN, dan SOP pasca-ABORTED; persentase policy tidak dibuka ulang. Persetujuan redaksi konten refund dipisahkan dari keputusan persentase. Batas Finance V1 ditegaskan sebagai finance-lite, bukan akuntansi formal. Ini koreksi klasifikasi dokumentasi; tidak mengubah keputusan bisnis atau schema.


## Rekonsiliasi traceability itinerary Catalog dan Scheduling — 11 Desember 2026

Cross-audit menemukan baris CAT-009 masih menyatakan endpoint itinerary TBD, padahal API detail sudah menetapkan GET/POST itinerary variants, PUT update dengan `expectedUpdatedAt`, dan POST deactivate beserta permission `catalog.itinerary.read/manage`. Baris SCH-001..002 juga belum mencantumkan endpoint konfigurasi Meeting Point Departure. Data Traceability kini dipetakan ke route/permission detail dan boundary Open Trip compatibility. Backend Testing Specification menambahkan CAT-ITINERARY-001..008 sebagai skenario eksplisit. Ini adalah spesifikasi acceptance, bukan bukti runtime/test telah diimplementasikan atau dijalankan; status readiness tetap belum Ready.


## Rekonsiliasi Pricing dan quote acceptance — 11 Desember 2026

Cross-audit CAT-004..008 menemukan traceability masih memakai wildcard `/admin/pricing/*` dan belum menguraikan permission untuk package, Meeting Point, AddOn, serta product mapping. Data Traceability kini memetakan endpoint detail dan permission sesuai API contract. Backend Testing Specification menambahkan PRICE-CALC-001..012 untuk package slot/bookability, batas peserta, inclusion vs AddOn, eligibility dan override Meeting Point, currency, default-zero/non-zero adjustment guard, AddOn bounds, kalkulasi server-side, stale catalog revalidation, serta snapshot immutability. Ini spesifikasi acceptance; bukan klaim runtime/test execution. Nilai non-zero `price_adjustment` tetap tidak ditafsirkan sebelum basis per-peserta/per-Booking ditetapkan melalui konfigurasi yang eksplisit; default tetap nol. Status audit/inventaris tidak dinaikkan.


## Status evidence Scheduling setelah audit itinerary — 11 Desember 2026

Pemeriksaan silang menunjukkan acceptance `CAT-ITINERARY-005..006` secara eksplisit mencakup kompatibilitas Meeting Point/itinerary dan gate konfigurasi-versus-Booking. Pada pemeriksaan awal `SCH-DEPARTURE-001..010` belum memiliki skenario eksplisit; sepuluh skenario kini ditambahkan untuk create/source boundary, schedule/capacity constraints, lifecycle, optimistic update, Meeting Point mapping, public availability, dan booking-time revalidation. Data Traceability kini menghubungkan ID tersebut ke skenario; ini spesifikasi acceptance, bukan bukti test implementation/CI execution. Audit tidak menaikkan status dokumen atau kesiapan modul Scheduling.


## Rekonsiliasi public Catalog acceptance — 11 Desember 2026

CAT-010 sebelumnya menunjuk empat public Catalog route tetapi statusnya hanya Rancangan dan tidak memiliki skenario eksplisit pada testing specification. Data Traceability kini mencantumkan GET destinations/list/detail dan travel-products/list/detail, dengan published-revision-only projection serta no mutable-draft join. Backend Testing Specification menambahkan CAT-PUBLIC-001..008 untuk destination/product publication filtering, safe starting price, snapshot source, Catalog media delivery, compatibility, dan public data minimization. Ini spesifikasi acceptance, bukan runtime/public-cache test evidence; status audit dan readiness tidak dinaikkan.


## Rekonsiliasi Finance audit vs report acceptance — 11 Desember 2026

Cross-audit Finance menemukan dua kontrak lama yang tertinggal dari keputusan desain terbaru. Bagian rekonsiliasi pada `audits/finance-outbox-reconciliation-audit.md` sebelumnya masih membatasi ReconciliationRecord ke PaymentTransaction dan menyebut reference note opsional; kini diselaraskan ke tiga canonical typed source (PaymentTransaction committed, RefundPayout sukses, PaymentExceptionResolution RETURN_FUNDS finalized), unique statement-line tuple, source + statement lock, Admin reason/evidence reference wajib, dan pengecualian system import hanya dengan provenance/idempotency ekuivalen. Sementara itu `FIN-OVERVIEW-004` sebelumnya menghitung outstanding dari gross `PaymentObligation.amount_due - PaymentTransaction total`; kini memakai SUM `BookingParticipant.remainingAmount` peserta ACTIVE saja sesuai Transaction Specification §16.1 dan aturan collectibleBalance. Gross obligation/payment coverage tetap fakta terpisah dan immutable. Kedua koreksi adalah spesifikasi; migration/runtime/test execution belum diklaim. Audit penuh/global sign-off tidak berubah.


## Rekonsiliasi CMS media publication visibility — 11 Desember 2026

Cross-audit CMS publication/versioning/media mengonfirmasi published content bersumber dari immutable Page/SiteConfiguration/TravelProduct revision snapshots; media delivery memerlukan purpose domain yang tepat, CLEAN + PUBLIC, revision association aktif, owner/pointer yang sesuai, dan usage role allowlist. Scan downgrade menutup delivery/cache; CLEAN re-scan tidak otomatis membuka delivery. Satu gap engineering yang sudah disebut pada CMS Runtime Specification §4.3 kini juga disurfacing pada Data Traceability CMS-007..009: server menetapkan visibility saat upload, tetapi owner-authorized PRIVATE→PUBLIC transition sebelum publish belum memiliki endpoint/application command contract. Statusnya OPEN — ENGINEERING; jangan menerima visibility dari client dan jangan menyatakan CMS Media runtime Ready. Schema/purpose guards PR #46 sudah ada di main; storage/scanner/provider/preflight dan runtime masih terpisah.


## Rekonsiliasi penutupan Private Trip Request — 11 Desember 2026

Cross-audit Private Trip menemukan lifecycle `PrivateTripRequest` sudah mengizinkan status terminal `CANCELLED`/`CLOSED` dan mewajibkan pencabutan `PublicPrivateTripRequestAccessGrant` saat Request ditutup/dikonversi, sementara API Admin, permission, use case, dan Data Traceability belum menyediakan operasi penutupan Request. Kontrak kini menambahkan `POST /admin/private-trip-requests/{requestId}/close` dengan target status yang dibatasi state machine, reason, `expectedUpdatedAt`, Idempotency-Key, fresh MFA step-up, parent Request lock, revocation grant atomik, dan audit. BKG-016 serta acceptance BKG-PRIVATE-REQUEST-007..010 menutup transisi invalid, race dengan Offer acceptance/mutasi, rollback revocation, dan replay. Operasi ini tidak membuat atau mengubah Booking, Departure, PaymentObligation, atau CapacityAllocation. Ini gap engineering yang kini ditutup pada level kontrak/spesifikasi; migration/runtime dan pengujian eksekusi belum tersedia. Status audit/inventaris tidak dinaikkan.


## Rekonsiliasi state transition Offer dan penutupan Request Private Trip — 11 Desember 2026

Audit lanjutan menemukan endpoint Admin withdraw Offer mengizinkan penarikan, tetapi lifecycle sebelumnya tidak mengizinkan transisi SENT → WITHDRAWN. State machine kini mengizinkan Admin menarik Offer DRAFT/SENT tanpa mengubah snapshot historis. Penutupan Request melalui BKG-016 juga kini secara atomik mencabut semua grant aktif dan mengubah seluruh Offer revision DRAFT/SENT menjadi WITHDRAWN, sehingga tidak ada Offer aktif tertinggal pada Request terminal. Kontrak API, permission, use case, transaction boundary, Data Traceability, dan acceptance BKG-PRIVATE-REQUEST-007..010 serta BKG-PRIVATE-OFFER-024 diselaraskan. Tidak ada Booking/Departure/Payment/Capacity side effect dari Request closure. Ini koreksi engineering contract; migration/runtime/test execution belum tersedia dan status audit/inventaris tidak dinaikkan.


## Rekonsiliasi traceability MFA recovery rotation — 11 Desember 2026

Cross-audit Identity menemukan Data Traceability memakai ID `IAM-018` dan permission `identity.mfa.rotate_recovery` untuk recovery-code rotation, padahal Use Case Catalog menetapkan operasi tersebut sebagai `IAM-008` dan API/Authorization menetapkan otorisasi melalui current-user full-session ownership, bukan staff RBAC grant. Traceability kini memakai IAM-008 dan kontrol self-session + same-session fresh TOTP step-up + rate limit. Status evidence diselaraskan dengan Identity Security Specification: endpoint sudah ada pada main melalui PR #29 dan PostgreSQL rollback/concurrency tests telah lulus CI #181/#182. Ditambahkan lima acceptance scenarios IAM-MFA-ROTATE-001..005 serta instruksi UI rotation sekali tampil. Ini koreksi ID/authorization/evidence documentation; tidak mengubah runtime/schema dan tidak menaikkan status audit.


## Rekonsiliasi MFA credential replacement vs recovery-code rotation — 11 Desember 2026

Cross-audit Identity menemukan Use Case IAM-009 sebelumnya menggambarkan revoke/replace MFA credential sebagai operasi Admin yang tersedia dengan step-up, sementara API, Authorization Matrix, dan IAM-019 menyatakan Admin-assisted reset belum memiliki endpoint dan diblokir sampai kebijakan verifikasi identitas independen/dual-control disetujui. IAM-009 kini diklasifikasikan sebagai deferred policy gate dan ditautkan ke IAM-019; tidak ada endpoint/permission Admin V1. Recovery-code rotation tetap operasi self-service current-user IAM-008 melalui full session + same-session fresh TOTP step-up, tanpa staff RBAC permission. Step-up matrix, Identity Security Specification, Use Case Catalog, Authorization Matrix, dan Data Traceability diselaraskan. Ini koreksi batas authorization dan readiness; tidak ada perubahan runtime/schema dan status audit tidak dinaikkan.


## Rekonsiliasi endpoint koreksi Departure History — 11 Desember 2026

Cross-audit menemukan API menyediakan satu endpoint finalisasi History, sementara kontrak menyatakan koreksi harus menghasilkan revision baru dan test OPS-HISTORY-013/015 menguji koreksi serta konkurensi. Endpoint `POST /admin/operations/departures/{departureId}/history/finalize` kini secara eksplisit menangani finalisasi pertama (revision 1) maupun koreksi append-only (revision N+1), dengan expectedUpdatedAt, reason, Idempotency-Key, step-up, permission, dan AuditEvent. API/use case/authorization/traceability/test telah diselaraskan melalui OPS-HISTORY-017. Error code `HISTORY_ALREADY_FINALIZED` diganti menjadi `HISTORY_REVISION_IMMUTABLE` untuk upaya mengubah/menghapus revision lama. Ini koreksi kontrak; tidak ada perubahan runtime/schema dan status audit tidak dinaikkan.


## Rekonsiliasi acceptance Legal Hold dan Data Retention — 11 Desember 2026

Cross-audit lanjutan memeriksa authorization dan transaction boundary retention. Ditegaskan bahwa Admin hanya mengelola Legal Hold yang scoped dan metadata policy; trusted lifecycle service satu-satunya pembuat RetentionAssignment; claim/process/retry/resume/propagation hanya internal least-privilege workload consumer tanpa HTTP endpoint; client/Admin tidak dapat menentukan jadwal atau memicu destructive action. Worker memvalidasi provenance, due timestamp database-side, typed source, dependency, dan Legal Hold; outbox replay tetap melewati hold guard per target. API summary, authorization matrix, use case, integration contract, traceability, dan RETENTION-AUTH-011..014 diselaraskan. Ini keputusan desain/documentation, bukan runtime implementation; status audit tidak dinaikkan.

Cross-audit API/privacy menemukan endpoint `POST /admin/data-retention-policies/{id}/retire` sudah didefinisikan pada kontrak API detail tetapi terlewat dari endpoint inventory ringkas `api-contracts-v1.md`. Ringkasan kini diselaraskan. Kontrak rinci tetap menjadi otoritas untuk payload/semantik. Ini koreksi dokumentasi, bukan perubahan runtime; audit API dan privacy tetap parsial sampai seluruh route, scope authorization, schema, worker transaction, dan test evidence diperiksa penuh.


Cross-audit menemukan kontrak API dan Data Traceability sudah memuat LegalHoldCase, DataRetentionPolicy, dan retention worker, tetapi belum ada use case granular maupun acceptance scenario eksplisit untuk subject scope, hold-vs-worker race, policy approval/retirement, deletion propagation, audit, dan backup isolation. Ditambahkan SEC-001..003, traceability, serta LEGAL-HOLD-001..003 / RETENTION-POLICY-001..003 / RETENTION-WORKER-001..004. Acceptance menegaskan hold hanya berlaku pada subject tertaut, ACTIVE policy wajib memiliki basis/approver/effective period/action/duration, tidak ada default universal duration, dan worker memakai policy version/basis/action yang secara sah mengatur record; policy RETIRED tetap histori untuk record yang sudah terikat padanya. Worker wajib recheck Legal Hold pada destructive-action boundary, propagasi idempoten, audit tanpa PII, serta backup retention terpisah. Ini peningkatan spesifikasi; tidak ada runtime/worker/schema change dan status audit tidak dinaikkan. Durasi/legal basis spesifik tetap memerlukan validasi NUN/legal owner sebelum go-live.


## Rekonsiliasi owner-authorized media publication — 11 Desember 2026

Gap PRIVATE→PUBLIC pada CMS/Catalog ditutup pada level kontrak dengan endpoint MakeMediaPublic terpisah per purpose, permission `cms.media.manage` / `catalog.product.media.manage`, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + owner-association validation, dan AuditEvent atomik. Upload-intent tetap tidak menerima visibility; asset awal PRIVATE. Untuk mempertahankan aturan CLEAN rescan tidak otomatis membuka delivery, target additive `media_assets.public_delivery_blocked_at` menjadi latch yang hanya scanner set saat downgrade dan MakeMediaPublic clear setelah CLEAN/purpose/association check. Public delivery tetap memerlukan CLEAN + PUBLIC + latch NULL + published revision/usage role. API, runtime spec, SG-008, Data Dictionary/DDL target, authorization, use case, traceability, integration contract, dan MEDIA-PUBLIC-001..006 diselaraskan. Ini menutup contract gap, bukan implementation readiness: migration latch, preflight, storage/scanner provider, runtime, dan frontend tetap belum tersedia. Status audit tidak dinaikkan.


### Detail kontrol MakeMediaPublic — version dan event

Kontrak MakeMediaPublic kini memakai target additive `MediaAsset.updated_at` sebagai expectedUpdatedAt version. Scanner downgrade dan owner MakeMediaPublic memperbarui version secara atomik; promosi/clear latch menulis AuditEvent serta OutboxMessage `media.asset.public_delivery_approved.v1` untuk cache/derived variant invalidation. Kegagalan audit/outbox harus rollback perubahan. Field `public_delivery_blocked_at` dan `updated_at` belum ada pada main dan membutuhkan migration additive; status implementasi tetap OPEN — ENGINEERING.


### Klarifikasi scope MakeMediaPublic

`MakeMediaPublic` bersifat asset-wide karena `MediaAsset.visibility` adalah atribut asset, bukan association. Permission `cms.media.manage` dan `catalog.product.media.manage` memberi otorisasi pada seluruh asosiasi same-purpose yang valid dalam instalasi; delivery tetap dievaluasi terpisah untuk setiap published revision dan usage role. Dengan demikian, promosi satu asset dapat mengaktifkan delivery pada semua asosiasi publik yang sah dari asset tersebut, bukan hanya satu revision. Keputusan ini dicantumkan pada API, Authorization Matrix, Use Case Catalog, Traceability, dan acceptance scope test.


## Rekonsiliasi status implementasi MFA self-service vs Admin-assisted reset — 11 Desember 2026

Cross-audit Identity menemukan row `IAM-006..009` di Data Traceability memberi status implemented pada rentang yang juga mencakup `IAM-009` (MFA credential revoke/replace oleh Admin), padahal Use Case Catalog, Authorization Matrix, API, dan Identity Security Specification menahan operasi tersebut pada policy gate `IAM-019` dan tidak mengizinkan endpoint V1. Row kini dipersempit menjadi `IAM-006..008` untuk MFA self-service, termasuk recovery-code rotation `IAM-008`; `IAM-009` tetap hanya tercakup pada policy-gate row bersama IAM-019. Acceptance testing generik juga kini membedakan pencabutan session pada suspend/disable/password change dari MFA credential replacement yang hanya boleh dilakukan setelah policy Admin-assisted recovery disetujui. Tidak ada perubahan runtime/schema; audit status tidak dinaikkan.


## Rekonsiliasi owner data live manifest vs Departure History — 11 Desember 2026

Cross-audit Operations menemukan `DepartureHistoryParticipant` tercantum sebagai owner data pada row `OPS-001` ParticipantManifest di Data Traceability, padahal kontrak API dan audit lifecycle mendefinisikan live manifest dari Booking CONFIRMED, BookingParticipant ACTIVE, dan CapacityAllocation ACTIVE yang cocok dengan Departure. `DepartureHistoryParticipant` hanya dimiliki `OPS-008` DepartureHistory sebagai snapshot historis immutable yang difinalisasi terpisah; bukan input live manifest dan bukan attendance. Row OPS-001 kini hanya mencantumkan Departure, Booking, BookingParticipant, dan CapacityAllocation. Tidak ada perubahan runtime/schema; status audit tidak dinaikkan.


## Temuan privacy lanjutan — generic retention subject assignment — 11 Desember 2026

Cross-audit schema menemukan bahwa `data_retention_policies` hanya menyimpan definisi policy, sedangkan `retained_until`/`retention_policy_id` hanya dimodelkan pada `restricted_evidence_records`. Restricted Evidence tidak digunakan pada NUN V1 checkout. Dengan demikian, belum ada model persisten yang mengikat kategori/subject Booking atau participant PII ke versi policy, basis/action provenance, dan due timestamp. Kontrak worker sebelumnya menyebut pemilihan record berdasarkan `retained_until`, sehingga belum cukup untuk membuktikan erasure/anonymization data pribadi NUN V1. Gap ini kini dicatat secara eksplisit sebagai OPEN — ENGINEERING pada Data Dictionary, Logical Schema, DDL Design, Data Traceability, dan Readiness Matrix; acceptance `RETENTION-WORKER-005` mewajibkan worker fail-closed sampai model assignment generik dirancang, dimigrasikan, dan diuji. Tidak dibuat asumsi durasi retensi atau dasar hukum; nilai tersebut tetap memerlukan input NUN/legal owner. Ini bukan keputusan bisnis yang memblokir desain Core, melainkan gap desain persistence/engineering yang wajib ditutup sebelum fitur destructive retention dinyatakan siap.


## Keputusan engineering Generic Retention Assignment — 11 Desember 2026

User mendelegasikan keputusan desain engineering untuk jadwal retensi data Booking/Participant. Dipilih dua model: `RetentionSubject` sebagai registry tanpa salinan PII dengan typed source FK untuk Booking atau Participant, dan `RetentionAssignment` sebagai jadwal per subject/category dengan immutable snapshot policy version, basis, action, duration, retention start, dan due timestamp. Policy change tidak mengubah assignment historis; Legal Hold mengikat retention subject dan menang pada destructive boundary; worker fail-closed pada missing/invalid assignment/provenance/hold uncertainty; DB mutation + outbox intent atomik; external propagation idempoten; assignment COMPLETED hanya setelah seluruh target dikonfirmasi; source pointer dilepas setelah action sukses dan tombstone non-PII dipertahankan. Historical backfill hanya jika source event/date dan approved policy valid; tidak boleh menebak due date. Keputusan engineering ini sudah diselaraskan pada Data Dictionary, Logical Schema, DDL Design, Data Traceability, Testing Specification, dan Readiness Matrix. Status tetap OPEN — ENGINEERING untuk migration, runtime, worker, dan acceptance evidence. NUN/legal owner tetap bertanggung jawab menyetujui duration, legal basis, category, dan exceptions sebelum policy ACTIVE; tidak ada durasi legal yang diasumsikan oleh engineering.


## Rekonsiliasi constraint Generic Retention Assignment — 11 Desember 2026

- Cross-audit menemukan sisa teks lama yang masih menyatakan generic subject/assignment belum dirancang, meskipun keputusan engineering sudah masuk ke schema. Teks kontradiktif tersebut dibersihkan dari DDL, Data Dictionary, Logical Schema, Data Traceability, dan Backend Testing Specification.
- Constraint schema diperjelas: RetentionAssignment memakai composite FK `(policy_id,data_category,policy_version)` ke DataRetentionPolicy; policy menyediakan UNIQUE `(id,data_category,policy_version)`. RetentionSubject memiliki CHECK pairing typed source yang mengizinkan kedua pointer NULL hanya setelah `source_detached_at` tercatat.
- LegalHoldSubject kini menunjuk `retention_subject_id` melalui FK langsung dan UNIQUE `(legal_hold_case_id,retention_subject_id)`; polymorphic `subject_type/subject_id` tidak lagi menjadi target desain.
- Acceptance RETENTION-WORKER-005..010 tetap specification-only. Migration, worker runtime, historical backfill, Legal Hold locking, outbox propagation, dan executable tests masih OPEN — ENGINEERING. Durasi dan legal basis tetap menunggu persetujuan NUN/legal owner.
- Inventaris audit tidak dinaikkan; perubahan ini merupakan rekonsiliasi lintas-dokumen atas keputusan engineering yang sudah dibuat, bukan bukti implementasi.


## Cross-audit Legal Hold / Retention concurrency — 11 Desember 2026

- Gap ditemukan: kontrak sebelumnya mensyaratkan recheck Legal Hold, tetapi belum menyatukan urutan lock untuk worker, pembuatan hold, dan penutupan hold. Urutan kanonis sekarang: RetentionSubject (UUID menaik untuk batch) → LegalHoldSubject → LegalHoldCase; worker mengklaim RetentionAssignment secara terpisah sebelum mengunci subject.
- Titik linearization ditetapkan: hold yang commit sebelum destructive DB commit menghentikan tindakan DB; hold yang commit setelahnya tidak membalikkan DB commit, tetapi propagation consumer wajib recheck sebelum setiap target eksternal dan menahan target yang belum diproses. Tidak ada klaim bahwa Legal Hold memulihkan data yang sudah dihapus.
- DB mutation, source-pointer detachment, AuditEvent, assignment PROPAGATION_PENDING, dan Outbox intent merupakan satu transaksi. External I/O tidak dilakukan sambil memegang lock. Assignment COMPLETED hanya setelah seluruh target terkonfirmasi; hold selama propagation menempatkan assignment ON_HOLD.
- Acceptance ditambahkan untuk create-vs-worker, close-vs-worker, hold di antara DB commit dan external propagation, multi-subject ordering, serta outbox replay.
- Kontrak lock, lifecycle, API, DDL/data dictionary, logical schema, dan backend tests direkonsiliasi. Ini tetap desain/acceptance specification; tidak ada worker/migration/runtime yang diklaim selesai. Inventaris audit tidak dinaikkan.


### Detail finalisasi Retention propagation

- Diperjelas satu OutboxMessage per external target (object storage, search/index, cache, archive), deduplication key deterministik per assignment+target, dan opaque target reference tanpa PII.
- RetentionAssignment menyimpan lease worker dan propagation target/completed counters. Counter completed hanya bertambah satu kali pada transisi target pertama ke PROCESSED; COMPLETED mensyaratkan semua target PROCESSED dan counter seimbang.
- Outbox target yang belum diproses tetap RETRY_WAIT saat Legal Hold aktif; setelah hold ditutup worker boleh melanjutkan target tersisa. ARCHIVE tidak melepaskan source pointer sebelum archive target terkonfirmasi.
- Perubahan ini memperjelas completion proof dan tidak mengubah status implementasi: migration, worker, adapter, dan acceptance executable masih OPEN — ENGINEERING.


### Baseline schema count vs target retention design

- DDL Readiness kini menegaskan angka 100 tabel/876 kolom/delapan migration adalah snapshot baseline pada main, bukan hitungan schema target branch docs-first.
- RetentionSubject, RetentionAssignment, lease/propagation counters, dan composite policy FK adalah target desain tambahan; tidak boleh disamakan dengan tabel/migration yang sudah ada di main.
- Operational Readiness mensyaratkan propagation per target yang idempoten dan Legal Hold recheck sebelum target eksternal.

## Cross-audit privacy lifecycle Booking, Participant, Finance, Media, dan Backup — 11 Desember 2026

- Departure History V1 hanya menyimpan opaque participant/Booking references; tidak menyalin nama/NIK/dokumen. FK peserta dapat menjadi NULL setelah erasure yang sah.
- PaymentTransactionParticipantAllocation dan relasi Refund dapat tetap membutuhkan row BookingParticipant. Karena itu ANONYMIZE menjadi default saat masih ada FK/ledger/history yang sah; hard DELETE hanya jika dependency preflight membuktikan tidak ada referensi atau kewajiban. Fakta uang, allocation ledger, Refund/Payout, Expense, FinanceAdjustment, dan ReconciliationRecord tidak boleh terhapus sebagai efek samping erasure identitas.
- MediaAsset memerlukan RetentionSubject typed source MEDIA_ASSET sebagai target migration additive; assignment berbasis purpose/lifecycle, exact object version, derived variants, cache/index, dan Legal Hold per target. Bukti keuangan mengikuti retensi sumber keuangan yang disetujui, bukan retensi identitas peserta.
- Backup/PITR/object versioning tidak dijanjikan immediate purge. Restore wajib quarantine dan replay tombstone/deletion ledger sebelum traffic dibuka.
- Acceptance RETENTION-PII-001..002, RETENTION-BOOKING-001, RETENTION-MEDIA-001..002, dan RETENTION-BACKUP-001..002 ditambahkan sebagai specification-only. Typed MediaAsset migration, worker runtime, restore reconciliation, provider propagation, dan executable tests tetap OPEN — ENGINEERING. Durasi serta dasar hukum kategori Finance/PII tetap menunggu NUN/legal owner; tidak ada nilai legal yang diasumsikan.


## Cross-audit Midtrans automatic payment and Finance evidence — 11 December 2026

Owner clarification: NUN V1 customer payments use Midtrans automatic provider confirmation. Customer receipt uploads and manual PaymentSubmission/PaymentVerification are not part of NUN V1; `PAYMENT_PROOF` remains only a generic manual-payment extension and is not created for Midtrans. Verified provider events create PaymentTransaction and immutable participant allocations; provider/order reference, amount, currency, stage, receivedAt, idempotency and sanitized AuditEvent provide the Finance CMS audit trail. Admin may perform a controlled provider-dashboard/API reconciliation only when a callback is missing/uncertain; customer screenshot/claim is not proof of received funds. `REFUND_PROOF` remains for manually executed refund/exception-return payouts.

API inventory now exposes read-only `GET /admin/payments/transactions` and `GET /admin/payments/transactions/{transactionId}` under `payment.transaction.read`; there is no mutation permission. Payment contracts, authorization, use case, traceability, integration/transaction specs, schema descriptions, and PAY-MIDTRANS-001..014 / PAY-TRANSACTION-READ-001..006 acceptance tests were aligned. Provider order reference, method, expiry, and allowlisted immutable instruction snapshot plus PaymentTransaction-to-instruction/provider-reference binding are now explicit target-additive schema contracts. Runtime/provider onboarding, migration review, and executable tests remain OPEN — ENGINEERING; no implementation/CI readiness is claimed.

## Baseline schema reconciliation — Retention + Midtrans — 11 Desember 2026

- Pemeriksaan langsung Prisma `main` mengonfirmasi `DataRetentionPolicy` sudah ada, tetapi UNIQUE saat ini hanya `(data_category, policy_version)`; UNIQUE `(id,data_category,policy_version)` adalah target additive untuk composite FK assignment.
- Prisma `main` belum memiliki `RetentionSubject` atau `RetentionAssignment`. `LegalHoldSubject` yang ada masih polymorphic `subject_type/subject_id`; direct FK `retention_subject_id` adalah target migration, bukan kondisi schema aktif. Data Dictionary, Logical Schema, dan DDL Design kini membedakan baseline dan target, termasuk kebutuhan preflight/mapping legacy Legal Hold yang fail-closed.
- Typed `MediaAsset` source `media_asset_id` tetap target additive dalam registry RetentionSubject. Tidak ada backfill start/due date yang ditebak; data tanpa provenance yang dapat dibuktikan masuk quarantine/no-action.
- SG-008 Payment row yang sebelumnya masih mencantumkan public payment-proof upload route kini ditegaskan generic manual-payment extension saja; NUN V1 Midtrans tidak memiliki upload intent, PaymentSubmission, PaymentVerification, atau PAYMENT_PROOF MediaAsset. Transaction Specification juga memperjelas media payment proof manual bukan bagian checkout NUN.
- Tidak ada perubahan Prisma, migration SQL, runtime, database, atau frontend. Acceptance tetap specification-only. Inventaris tetap 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa; tidak ada global Docs-First sign-off.


## Cross-audit Midtrans webhook durability and worker recovery — 11 Desember 2026

- Kontrak Midtrans diperdalam berdasarkan dokumentasi resmi provider: verifikasi Signature Secret Key dengan signature comparison yang aman, validasi merchant/environment/order/transaction/amount/currency/status/fraud, HTTPS tanpa redirect, parser toleran field tambahan, durable acceptance sebelum HTTP 2xx, dan handler cepat agar provider tidak menunggu proses bisnis.
- Event dedupe memakai provider event/transaction identity yang stabil, bukan waktu penerimaan webhook. Collision payload/status dikarantina; callback out-of-order tidak boleh menurunkan status sukses. Get Status API server-to-server menjadi sumber rekonsiliasi untuk callback hilang/ambigu/out-of-order, dengan kontrol permission, reason, idempotency, audit, dan rate limit.
- Timestamp provider transaction dan settlement dipisahkan. `PaymentTransaction.received_at` merepresentasikan waktu provider yang menunjukkan dana sukses/settled (settlement timestamp bila tersedia), bukan waktu callback diterima atau waktu transaksi dimulai.
- Outbox kini menjelaskan lease expiry/reclaim, conditional lease-owner completion, bounded exponential backoff + jitter, default 12-attempt retry limit, DEAD_LETTER, replay Admin yang tetap melalui idempotency/domain guard, dan alert queue/lease/provider. Retention worker mengadopsi lease recovery, dependency/provenance preflight, hold recheck per target, retry exhaustion quarantine, dan counter completion exactly-once per target.
- Ini penguatan kontrak dokumentasi. Tidak ada runtime, Prisma schema, migration, database, atau frontend yang diubah. Implementasi inbox/durable webhook, worker, attempt telemetry, secret management, dan executable tests tetap OPEN — ENGINEERING. Audit inventory tidak dinaikkan; Docs-First belum sign-off global.


## Deep cross-audit Midtrans, Retention, dan Outbox recovery — 11 Desember 2026

- Midtrans API + Transaction Specification diperjelas berdasarkan dokumentasi provider terbaru: dedicated Signature Secret Key (bukan asumsi Server Key lama), signature constant-time, merchant/environment/order/transaction/amount/currency/status/fraud validation, HTTPS/no redirect, parser additive-tolerant, durable inbox/idempotency sebelum HTTP 2xx, handler cepat, duplicate/collision handling, monotonic status, Get Status server-to-server, dan pemisahan transaction_time vs settlement_time. Referensi resmi provider ditautkan pada API contract.
- Acceptance PAY-MIDTRANS-015..022 ditambahkan untuk secret rotation, durable ACK, stable event identity/collision, monotonic state, Get Status authority, timestamp semantics, transport/parser, dan reconciliation worker safety. PAY-MIDTRANS-001..014 tetap dipertahankan.
- Outbox/Retention API contract kini menyebut lease expiry/reclaim, stale-worker conditional completion, bounded exponential backoff + jitter, default retry 12 attempts (configurable per adapter), DEAD_LETTER, controlled replay, alerting, per-target hold recheck, dan retry exhaustion quarantine. Acceptance RETENTION-WORKER-011..015 serta INT-OUTBOX-015..018 ditambahkan.
- Tidak ada perubahan runtime, Prisma schema, migration SQL, database, frontend, atau workspace/tooling. Durable inbox, secret manager/rotation, worker, attempt telemetry, provider integration, migration, dan executable tests tetap OPEN — ENGINEERING.
- Audit inventory tidak dinaikkan: tetap 61 dokumen isi, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa. Docs-First global sign-off belum diberikan.


## Cross-audit Data Traceability, Media/Finance retention, dan Restore Readiness — 11 Desember 2026

- Operational Readiness sebelumnya masih menyebut private storage untuk bukti pembayaran secara umum dan metrik PaymentSubmission/verification backlog. Ini tidak konsisten dengan keputusan NUN V1 Midtrans: tidak ada customer receipt upload, PaymentSubmission, atau PAYMENT_PROOF MediaAsset. Diperjelas bahwa private media V1 yang relevan adalah REFUND_PROOF dan EXPENSE_ATTACHMENT; monitoring pembayaran kini mencakup durable webhook acceptance, signature/security events, duplicate/collision, pending/uncertain age, Get Status reconciliation, mismatch, PaymentException, dan refund payout.
- Traceability SG-001-FE-001 diperbaiki dari upload bukti pembayaran menjadi tampilan instruksi Midtrans, redirect non-authoritative, status API, callback/reconciliation. Ditambahkan SG001-PAY-006 yang menunjuk PAY-MIDTRANS-015..022.
- Traceability Retention ditambah SG008-RET-004..006 untuk dependency Finance/immutable ledger, restore-time tombstone replay + Legal Hold, dan MediaAsset purpose retention yang membedakan konten CMS/Catalog dari bukti keuangan.
- Production readiness backup/restore kini mensyaratkan restore drill membuktikan tombstone/deletion ledger serta Legal Hold direkonsiliasi sebelum traffic dibuka. Restore quarantine/non-public mode, replay tombstone, object-version verification, dan masa retensi backup tetap menjadi kontrak; tidak menjanjikan immediate purge backup.
- Cross-domain data rule tetap: Participant/Booking PII dianonimkan saat row masih direferensikan Finance/history; PaymentTransaction, participant allocations, Refund/Payout, Expense, FinanceAdjustment, ReconciliationRecord, dan immutable Departure History tidak ikut terhapus. MediaAsset mempunyai assignment per purpose/source; bukti Finance mengikuti retensi sumber finansial dan tetap private.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, frontend, atau provider environment. Acceptance baru adalah target pengujian, belum bukti test lulus. Durasi retensi/dasar hukum per kategori tetap menunggu NUN/legal owner sebelum policy ACTIVE. Audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Addendum cross-reference — PaymentSubmission generic extension vs NUN Midtrans — 11 Desember 2026

Audit lanjutan menemukan dua acceptance row lama (SG001-PAY-002/003) dan katalog domain PaymentSubmission masih dapat dibaca seolah-olah alur manual adalah jalur NUN. Ketiganya kini diperjelas: PaymentSubmission hanya generic manual-payment extension untuk instalasi yang mengaktifkannya; NUN V1 memakai Midtrans callback/Get Status tervalidasi, tanpa customer receipt upload atau PAYMENT_PROOF MediaAsset. Satu PaymentObligation dan instruksi/transaksi provider agregat tetap per Booking; alokasi peserta hanya ledger internal immutable. Tidak ada perubahan schema baseline atau runtime.


## Cross-audit Finance authorization boundary and restore-time Outbox reconciliation — 11 Desember 2026

- Finance overview/report read adalah agregat operasional dengan capability tersendiri; permission Finance tidak memberikan `participant.pii.read`, `participant.identity.read_full`, atau `evidence.*`. Data peserta (nama/kontak/NIK/identitas penuh) dan metadata/binary evidence tidak boleh bocor melalui join Finance. Pembacaan lampiran Expense tetap memakai permission binary terpisah, scope Expense, reason, dan AuditEvent.
- Operational Readiness memiliki wording storage PRIVATE yang masih menyebut payment proof secara generik sehingga dapat disalahartikan sebagai NUN V1. Diperjelas bahwa private media NUN V1 hanya `REFUND_PROOF` (refund/exception-return payout) dan `EXPENSE_ATTACHMENT`; `PAYMENT_PROOF` hanya generic manual-payment extension instalasi lain, bukan upload Midtrans pelanggan.
- Restore reconciliation diperkuat untuk mengatasi pemulihan database dan object storage dari titik waktu berbeda: Outbox `PROCESSED` pada snapshot bukan bukti bahwa target hasil restore masih bersih. Tombstone/deletion ledger menjadi sumber kebenaran; setiap target diverifikasi dan tindakan diterapkan ulang secara idempoten bila objek dapat kembali, lalu propagation counters direkonsiliasi dari bukti target. Assignment tidak boleh COMPLETED pada target gagal/ambigu.
- Perubahan hanya pada kontrak dokumentasi dan authorization/readiness cross-reference. Tidak ada perubahan runtime, Prisma, migration SQL, database, frontend, atau provider. Acceptance tetap specification-only; audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Addendum — Finance privacy and restore acceptance coverage — 11 Desember 2026

- Backend Testing Specification menambah FIN-AUTH-007..008 untuk memastikan Finance read/report tidak membuka participant PII melalui join Booking/Participant dan `finance.expense.read` tidak memberi akses binary/storage URL; binary tetap memerlukan `finance.expense.attachment.read` dengan scope/reason/audit.
- RETENTION-BACKUP-003..004 menguji Outbox PROCESSED stale setelah restore, tombstone sebagai source of truth, idempotent target replay, split-point database/object-storage restore, Legal Hold recheck, dan rebuild propagation counters dari verifikasi target.
- Backend Data Traceability menghubungkan acceptance baru ke FIN-001/FIN-006 dan SEC-003. Semua acceptance masih specification-only; tidak ada executable test, runtime, Prisma, migration, atau deployment yang diklaim selesai. Audit inventory tidak dinaikkan; Docs-First global sign-off tetap belum diberikan.


### Cross-audit Finance evidence retention lifecycle — 11 Desember 2026

- Cross-audit Data Dictionary, DDL, Logical Schema, Media purpose, dan Finance source rows menemukan gap: `REFUND_PROOF`/`EXPENSE_ATTACHMENT` memiliki RetentionSubject target MEDIA_ASSET, tetapi belum ada trusted source-lifecycle eligibility contract untuk menentukan kapan bukti tidak lagi diwajibkan oleh sumber Finance. Upload time atau Expense VOIDED/payout terminal tidak cukup untuk menentukan due date.
- Required proof references pada RefundPayout/PaymentExceptionResolution harus tetap menjaga FK dan fakta keuangan. Safe detach/archive/tombstone untuk Finance evidence masih merupakan target terpisah; sampai tersedia, Finance evidence tetap no-action/quarantine. Tidak ada Finance source row, payout, expense, ledger, atau reconciliation fact yang boleh ikut terhapus bersama PII peserta.
- Readiness Matrix menandai gap sebagai OPEN — ENGINEERING dan acceptance RETENTION-MEDIA-003 ditambahkan serta ditautkan pada FIN-002..003/SEC-003. Durasi dan dasar hukum tetap menunggu NUN/legal owner; tidak ada nilai retensi yang diasumsikan.
- Ini spesifikasi/gate dokumentasi saja. Tidak ada runtime, Prisma, migration SQL, database, frontend, atau deployment yang berubah. Acceptance belum executable; audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### NUN Privacy Policy adoption and retention reconciliation — 11 Desember 2026

- Owner-provided Privacy Policy text is adopted as NUN ADVENTURE V1 baseline. Reconciled the legacy KTP-photo bullet against the confirmed V1 decision: no KTP image upload/storage; participant enters NIK as text (encrypted/masked), name and date of birth. Contact data includes email/phone/WhatsApp; payment history is derived from validated Midtrans facts, not raw provider payload/secrets.
- Purposes recorded: Booking/trip processing, email/WhatsApp notifications/reminders, and NUN's offline identity verification at departure. No attendance/check-in workflow was introduced. Official privacy contact remains PENDING — ONBOARDING/DEPLOYMENT until NUN supplies verified email/WhatsApp values.
- NUN's minimum one-year operational participant archive is specified as 12 calendar months after trip completion (`12 MONTH`), not 365 fixed days and not an instruction to auto-delete at the anniversary. Non-trip Booking and ABORTED lifecycle start events remain no-action until mapped. Financial facts follow separate source retention.
- Customer access/deletion requests are received and verified by NUN through official email/WhatsApp. Scoped Admin access/export and reviewed erasure are specified; deletion is never automatic and must check category, retention minimum, Legal Hold, finance/FK dependencies, and audit. No customer account/portal or attendance workflow added.
- Target retention schema now adds duration value/unit while retaining legacy `retention_days` for migration compatibility; tests cover calendar arithmetic, rights fulfillment, and privacy notice/contact readiness. Database/storage/backup encryption at rest plus TLS and field-level encryption are deployment readiness gates, not claimed as already deployed.
- Specification-only changes. No runtime, Prisma, SQL migration, database, frontend, or deployment changes. Audit inventory remains unchanged; Docs-First global sign-off is not granted.


### Privacy rights API and retention duration cross-audit — 11 Desember 2026

- Cross-audit menemukan policy approval contract masih menyebut legacy `retentionDays`, padahal Logical Schema/DDL telah menetapkan canonical `retention_duration_value` + `retention_duration_unit` (DAY/MONTH/YEAR). Backend Testing Specification dan Admin API policy payload kini memakai canonical duration; legacy days hanya compatibility/backfill.
- Hak akses dan penghapusan sebelumnya memiliki permission serta acceptance tests, tetapi belum memiliki API/use-case contract eksplisit. Ditambahkan Admin-only `POST /admin/privacy/access-exports` dan `POST /admin/privacy/erasure-reviews`, use cases SEC-004/005, traceability, dan acceptance PRIVACY-RIGHTS-004/005. Verifikasi tetap manual melalui kanal resmi NUN; export terbatas satu Booking, tanpa public URL/persistent artifact, NIK memerlukan full-identity permission + fresh step-up; erasure review tidak menghapus data atau memodifikasi assignment.
- Legal Hold, 12 MONTH minimum, approved category policy/basis, dependency checks, dan trusted worker tetap menjadi destructive-action boundary. No customer portal/account, no KTP upload, no attendance workflow, and no financial fact deletion.
- Perubahan specification-only pada API, Use Case Catalog, Data Traceability, Authorization Matrix, Backend Testing Specification, dan audit register. Tidak ada runtime, Prisma, SQL migration, database, frontend, atau deployment change. Acceptance belum executable; audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Participant manifest privacy and accepted retention floor cross-audit — 11 Desember 2026

- Cross-audit menemukan kontrak manifest hanya menyebut masked/minimal participant fields tanpa allowlist eksplisit. Operations API kini membatasi manifest/list projection ke participant reference, Booking reference, full name, phone masked last-4, dan intake completeness non-PII. DOB, gender, NIK, address, hiking code, emergency contact, health/allergy notes, dan free-text notes dilarang pada manifest/projection/cache. Full NIK untuk verifikasi offline harus melalui use case terpisah dengan permission identitas, fresh MFA step-up, reason, scope, dan AuditEvent.
- Authorization Matrix, Backend Testing Specification (OPS-MANIFEST-017 dan PRIVACY-RIGHTS-006), serta Data Traceability diselaraskan. Finance join/report tetap tidak memperoleh participant PII; Departure History tetap hanya menyimpan opaque participant reference, bukan identitas atau attendance.
- Readiness Matrix diperjelas: NUN telah menerima minimum operasional peserta 12 MONTH kalender setelah trip selesai; yang masih menunggu persetujuan NUN/legal owner adalah legal basis/approver formal dan durasi kategori lain. Booking no-trip dan Departure ABORTED tetap no-action sampai trusted lifecycle start event disetujui; tidak ada tanggal mulai yang ditebak.
- Perubahan specification-only. Tidak ada runtime, Prisma, SQL migration, database, frontend, atau deployment change. Acceptance belum executable; audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Refund policy and Finance canonical-source cross-audit — 11 Desember 2026

- Refund: keputusan policy Owner ditegaskan pada batas hari H-14=100%, H-13..H-7=50%, H-6..H-0=0%; nominal dihitung backend dari paid-share. Ditambahkan immutable `RefundPolicyCalculationSnapshot` yang mengikat policy version, Booking/peserta/Departure, departure/cancellation timestamps, timezone, days-before-departure, percentage, paid-share, eligible amount, dan currency. Admin hanya approve nominal eligible penuh atau reject; tidak ada discretionary partial approval. PAY-REFUND-025..026 mencakup boundary dan snapshot provenance/immutability.
- Finance: canonical reconciliation source set adalah committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, dan finalized PaymentExceptionResolution RETURN_FUNDS; hanya satu typed source per statement line. PaymentException payout UNKNOWN dan proof upload intent claim kini memiliki endpoint/contract serta acceptance PAY-EXCEPTION-018..019.
- Reconciliation source set, proof binding, API, DDL/schema, authorization, traceability, dan acceptance telah diperbarui lintas dokumen. Semua perubahan specification-only; belum ada migration/runtime/frontend/test execution. Status audit inventory tidak dinaikkan; Docs-First global sign-off belum diberikan.

## Cross-audit lifecycle catalog retention policy contract — 11 Desember 2026

- Cross-audit menemukan satu wording stale pada Status Lifecycle Catalog: DataRetentionPolicy ACTIVE masih mensyaratkan `retention_days`, padahal kontrak schema/API terkini memakai `retention_duration_value` + `retention_duration_unit` (`DAY`/`MONTH`/`YEAR`).
- Lifecycle Catalog kini memakai duration value/unit sebagai kontrak canonical; `retention_days` hanya legacy compatibility/backfill selama migrasi. MONTH/YEAR ditegaskan memakai calendar arithmetic. Minimum operasional NUN `12 MONTH` setelah trip selesai dicatat sebagai keputusan yang diterima, terpisah dari legal basis/approver formal dan durasi kategori lain yang masih menunggu NUN/legal owner.
- Perubahan specification-only. Tidak ada runtime, Prisma, migration SQL, database, frontend, atau deployment yang diubah. Inventaris audit tetap 61 dokumen isi, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa; Docs-First global sign-off belum diberikan.


### Finance/Payment proof-binding cross-audit — 11 Desember 2026

- Acceptance PAY-EXCEPTION-009 masih memakai wording lama bahwa bukti RETURN_FUNDS hanya terikat pada PaymentException. Ini terlalu longgar dan bertentangan dengan kontrak API, DDL target, dan PAY-EXCEPTION-015/019 yang mensyaratkan upload intent terikat pada PaymentExceptionReturnPayoutAttempt tertentu yang dimiliki exception tersebut.
- PAY-EXCEPTION-009 kini diperjelas: proof REFUND_PROOF + RESTRICTED harus berasal dari intent payout-attempt yang sukses; claim intent, finalisasi attempt, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent harus atomik. Pembacaan bukti tetap permissioned dan teraudit.
- Cross-check menemukan PAY-EXCEPTION-015..019, API endpoint, target typed MediaAssetUploadIntent, dan Data Traceability PAY-010 telah membawa kontrak attempt-scoped yang benar. Tidak ditemukan perubahan pada empat canonical Finance reconciliation sources atau policy Refund H-14/H-13/H-7/H-6.
- Perubahan specification-only pada Backend Testing Specification dan audit register. Tidak ada runtime, Prisma, migration SQL, database, frontend, atau test execution. Inventaris audit tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Finance/Payment resolution-shape cross-audit — 11 Desember 2026

- API hanya menerima CLOSE_DUPLICATE/CLOSE_INVALID melalui resolution endpoint tanpa payout attempt atau proof upload. Namun Data Dictionary dan DDL sebelumnya tidak menyatakan payout_reference/proof_media_asset_id nullable dan tidak menetapkan bentuk kolom non-cash; konvensi NOT NULL dapat memaksa bukti payout untuk disposition yang tidak mengembalikan dana.
- Data Dictionary dan DDL kini menetapkan currency diwarisi dari PaymentException; RETURN_FUNDS wajib amount positif, payout attempt sukses, payout reference, proof, reason, actor, dan timestamp. CLOSE_DUPLICATE/CLOSE_INVALID wajib resolved_amount = 0 serta payout_attempt_id/payout_reference/proof_media_asset_id NULL. DDL memerlukan CHECK code-specific shape. Acceptance PAY-EXCEPTION-010 diperbarui untuk menguji bentuk tersebut dan memastikan non-cash resolution bukan reconciliation source.
- Bersamaan dengan itu, acceptance PAY-EXCEPTION-009 diperketat: proof RETURN_FUNDS harus terikat ke PaymentExceptionReturnPayoutAttempt sukses milik exception yang sama, bukan hanya ke PaymentException secara umum.
- API route dan Finance canonical source set tetap konsisten: hanya finalized RETURN_FUNDS yang menjadi source typed PAYMENT_EXCEPTION_RETURN. Perubahan specification-only; migration/runtime/executable test belum dibuat atau dijalankan. Audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Refund calculation and payout authorization cross-audit — 11 Desember 2026

- Transaction Specification §8.1 masih menyebut `BookingRefundPolicySnapshot` sebagai sumber nominal Refund, padahal target API/DDL memakai `RefundPolicyCalculationSnapshot` immutable per peserta. Terminologi diperbaiki dan kontrak perhitungan dilengkapi: `days_before_departure` memakai selisih tanggal kalender lokal setelah konversi ke policy timezone (bukan elapsed hours/24), sedangkan `eligible_amount` memakai PostgreSQL NUMERIC `ROUND(paid_share_amount * refund_percentage / 100, 2)`.
- Acceptance PAY-REFUND-025/026 kini menguji batas tanggal lokal/timezone dan fractional-cent rounding (0.01 × 50% → 0.01; 0.03 × 50% → 0.02). API, Transaction Specification, Data Dictionary, DDL, dan Testing Specification telah diselaraskan.
- Cross-check payout exception menemukan tiga permission (`payment.refund.payout.exception.read/manage/proof.read`) sudah ada di Authorization Matrix dan digunakan endpoint, tetapi tidak tercantum dalam ringkasan permission Refund pada API contract. Ringkasan API diperbarui; PAY-REFUND-020..022 sudah mencakup verifikasi exceptional transfer, proof, idempotency, dan duplicate cash-out.
- Payout boundary konsisten: satu RefundPayout sukses per Refund; UNKNOWN menahan retry; retry hanya setelah FAILED; transfer eksternal tambahan menjadi RefundPayoutException VERIFIED dan bukan payout canonical kedua. Tidak ada perubahan pada Finance canonical source definitions.
- Perubahan specification-only. Tidak ada runtime, Prisma, SQL migration, database, frontend, atau test execution. Audit inventory tidak dinaikkan; Docs-First global sign-off belum diberikan.


### Finance reporting source/date-basis cross-audit — 11 Desember 2026

- Transaction Specification §16.1 memuat dua baris yang menduplikasi RefundPayout cash-out dan belum memiliki baris date-basis tersendiri untuk exceptional refund cash-out, walaupun API/report model sudah menghitung `RefundPayoutException VERIFIED` secara terpisah. Tabel metrik dikonsolidasikan menjadi recognized refund outflow (`RefundPayout.paid_at`), exceptional refund cash-out (`RefundPayoutException.transferred_at`), dan PaymentException return cash-out (`PaymentExceptionResolution.resolved_at`).
- FIN-OVERVIEW-003 kini mengecualikan seluruh non-successful RefundPayoutAttempt state (PENDING/UNKNOWN/FAILED/EXTERNAL_DUPLICATE) dan menampilkan RefundPayoutException VERIFIED serta RETURN_FUNDS finalized pada metrik terpisah.
- FIN-REPORT-002 kini mencakup date basis setiap metrik termasuk RefundPayoutException.transferred_at, PaymentExceptionResolution.resolved_at, PaymentException.received_at/current status, dan PaymentObligation due-date basis; export date_basis_snapshot harus mempertahankan definisi tersebut.
- Tidak ada perubahan Finance source of truth, report API surface, authorization, atau runtime. Perubahan specification-only; tidak ada Prisma/migration/database/frontend/test execution. Audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Reconciliation typed-source schema cross-audit — 11 Desember 2026

- DDL Design telah menetapkan empat typed FK untuk `reconciliation_records`: PaymentTransaction, RefundPayout, PaymentExceptionResolution, dan RefundPayoutException. Data Dictionary mencantumkan empat kolom FK tetapi ringkasan constraint hanya menyebut FK PaymentTransaction/RefundPayout, sehingga tidak lengkap untuk dua source Finance terbaru.
- Data Dictionary kini menyebut keempat FK secara eksplisit dan menegaskan eligibility source-specific: PaymentExceptionResolution harus finalized RETURN_FUNDS; RefundPayoutException harus VERIFIED. CHECK tepat satu pasangan source_type/FK tetap wajib.
- Cross-check API, PAY-RECON-001..013, FIN-RECON-001..013, dan DDL menemukan typed-source behavior, uniqueness statement line, idempotency, currency, cumulative ceiling, discrepancy isolation, dan no-source-mutation konsisten.
- Perubahan specification-only. Tidak ada runtime/schema migration/database/frontend/test execution. Audit inventory tidak dinaikkan dan Docs-First global sign-off belum diberikan.


### Cross-audit Finance reconciliation reversal dan import provenance — 11 Desember 2026

- Ditemukan gap kontrak: reversal/unmatch telah diwajibkan secara konseptual, tetapi belum memiliki model persistence, endpoint Admin, permission terpisah, dan skenario acceptance khusus. Semantik statement-line identity setelah reversal juga ambigu terhadap UNIQUE permanen.
- Ditutup dengan target additive `ReconciliationReversal`: satu full reversal per original match, nominal persis sama, append-only, actor/reason/evidence/idempotency/AuditEvent wajib; partial reversal tidak didukung. Reversal dan create match memakai source-row lock yang sama; source ceiling dihitung dari net unreversed matches. Statement-line tuple tetap reserved dan tidak dapat digunakan ulang; koreksi rematch memakai identity baru.
- Import sebelumnya hanya menyebut pengecualian `reference_note`/idempotency tanpa provenance field atau invocation boundary. Kini `SYSTEM_IMPORT` ditegaskan sebagai internal workload-only command, bukan HTTP/Admin route, dengan batch reference, row reference, canonical payload hash, workload identity, dan idempotency wajib. ADMIN rows tetap wajib user actor + reason/evidence reference; system rows tidak menerima actor dari caller.
- API, Transaction Specification, Data Dictionary, DDL Design, Authorization Matrix, dan Backend Testing Specification diselaraskan. Ini target desain dokumentasi saja; belum ada Prisma/schema/migration/runtime/test implementation.
- Inventaris audit tidak dinaikkan: 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa. Docs-First global sign-off tetap belum diberikan.


### Sinkronisasi Finance reconciliation ke use case, traceability, dan integrasi — 11 Desember 2026

- FIN-005/PAY-009 kini memetakan `ReconciliationReversal`, endpoint full reversal, permission `finance.reconciliation.reverse`, internal SYSTEM_IMPORT, serta acceptance PAY-RECON-013..014 / FIN-RECON-014..016 / FIN-AUTH-009.
- API summary, Use Case Catalog, Data Traceability, Backend Module Blueprint, dan Module Integration Contracts diselaraskan dengan Transaction Specification, Data Dictionary, DDL, Authorization Matrix, dan Backend Testing Specification.
- System import tetap bukan endpoint Admin/public; hanya workload identity dengan provenance dan idempotency lengkap. Reversal adalah full unmatch satu kali dan tidak membebaskan statement-line identity.
- Tidak ada perubahan runtime/schema Prisma/migration/database/frontend atau test execution. Inventaris tetap 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa; Docs-First sign-off belum diberikan.


### Verifikasi akhir cross-audit Finance reconciliation — 11 Desember 2026

- Rekonsiliasi lintas dokumen diperluas ke Finance Audit, Implementation Readiness Matrix, API summary, Use Case Catalog, Data Traceability, Backend Module Blueprint, dan Module Integration Contracts. Permission `finance.reconciliation.reverse` tercantum pada Authorization Matrix dan API summary; FIN-005/PAY-009 memetakan endpoint, persistence, serta acceptance tests baru.
- Target schema menyimpan import channel/provenance secara eksplisit dan mewajibkan idempotency pada ADMIN maupun SYSTEM_IMPORT. Import-row identity unik pada workload/batch/row; payload hash adalah SHA-256 hex. SYSTEM_IMPORT tetap workload-only.
- Reversal lock order: canonical source row lalu original ReconciliationRecord; full reversal satu kali, nilai sama persis, append-only. Source ceiling memakai net unreversed matches dan statement-line identity tidak pernah dilepas.
- Perubahan tetap specification-only. Tidak ada Prisma, SQL migration, runtime, database, frontend, atau executable test changes. Inventaris audit tetap 61 dokumen, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa; Docs-First global sign-off belum diberikan.


### Cross-audit Finance export lifecycle dan authorization — 11 Desember 2026

- Ditemukan ambiguitas requester/resource scope dan belum adanya kontrak lease/fencing untuk worker, consistent data snapshot, expiry/download serialization, signed URL lifetime, serta partial artifact cleanup. Ditutup pada Transaction Specification §18.4, API Finance, Authorization Matrix, Testing Specification FIN-REPORT-013..017 / FIN-AUTH-010, PostgreSQL DDL/Data Dictionary, Finance Audit, dan Readiness Matrix.
- V1 status/download requester-only dengan permission/resource-scope recheck terkini; job mengikat immutable tenant/resource/filter/metric snapshot. Worker menggunakan database-time lease + fencing token, tidak menahan DB lock selama external I/O, mencatat data_as_of, dan hanya lease aktif boleh publish. Download diaudit sebelum URL dikeluarkan; TTL tidak melampaui sisa umur job; expiry/download berlomba diserialisasi. Artifact private/encrypted, no stored URL, no partial/failed/expired download, cleanup idempoten dan alertable.
- Audit inventory tidak dinaikkan karena cross-audit lanjutan ini belum mengubah jumlah dokumen yang sepenuhnya diaudit: 61 dokumen, 19 full audits, 42 partial cross-audits, 0 unchecked. Tidak ada runtime/schema migration/test execution; Docs-First sign-off tetap pending.


### Koreksi teknis Finance export setelah cross-check schema — 11 Desember 2026

- Export scope snapshot menggunakan `tenant_scope_snapshot` yang tervalidasi/immutable, bukan FK ke tabel `tenants` yang belum ditetapkan sebagai baseline schema. DDL index worker diperjelas untuk eligible retry (`status,next_attempt_at,created_at`), reclaim lease RUNNING, dan expiry cleanup.
- Acceptance-test line breaks dinormalisasi menjadi entri terpisah; tidak mengubah jumlah dokumen audit. Export tetap target desain dan belum diimplementasikan.


### Finance Expense concurrency, adjustment reversal, and report snapshot cross-audit — 11 Desember 2026

- Cross-audit lifecycle menemukan perlunya serialisasi eksplisit antara Expense attachment claim dan void. Kontrak kini mengunci Expense → MediaAssetUploadIntent → MediaAsset untuk claim, sementara void mengunci Expense yang sama. Claim hanya saat RECORDED; bila void lebih dahulu commit claim ditolak, sedangkan attachment yang sudah terpasang tetap private dan terikat setelah void.
- Multi-query Finance overview/export kini memakai satu transaksi read-only PostgreSQL REPEATABLE READ dan menyimpan `data_as_of` dari awal snapshot. Void sebelum snapshot terlihat VOIDED; void setelah snapshot tidak mengubah hasil export tersebut. Report transaction tidak mengambil row lock dan tidak mencakup storage I/O.
- FinanceAdjustment reversal kini mengunci row original, memvalidasi ulang target dan status reversal, lalu menulis reversal + AuditEvent atomik. Idempotency-Key diwajibkan untuk semua create/reversal; ditemukan dan diperbaiki inkonsistensi Data Dictionary/DDL yang sebelumnya mengizinkan idempotency null untuk system path yang tidak didefinisikan pada V1.
- Acceptance baru: FIN-EXPENSE-011, FIN-ADJUSTMENT-009..010, FIN-REPORT-018. API, Transaction Specification, Authorization Matrix, Testing Specification, Data Dictionary, dan DDL diselaraskan.
- Specification-only. Tidak ada runtime, Prisma, migration SQL, database, frontend, atau executable test execution. Inventaris audit tidak dinaikkan; Docs-First global sign-off tetap belum diberikan.


### SG-008 MediaAsset cleanup state/schema parity cross-audit — 11 Desember 2026

- Ditemukan mismatch nyata antara desain Data Dictionary/SG-008 yang hanya mengizinkan AUTHORIZED, UPLOADED, CLAIMED, EXPIRED, REVOKED dan runtime cleanup yang memakai DELETING/DELETED. Testing juga sudah menyebut row DELETING/DELETED, tetapi schema target tidak memiliki state/timestamp tersebut.
- Kontrak kini menyelaraskan lifecycle: hanya EXPIRED/REVOKED yang dapat masuk DELETING setelah reservation DB + Outbox atomik; DELETING bertahan selama retry; DELETED hanya setelah exact pinned object version terkonfirmasi tidak ada. delete_reserved_at/deleted_at menjadi timestamp state guard.
- Runtime memerlukan persistensi storage_object_version yang dipin saat upload completion serta MediaAsset.storage_deleted_at sebagai tombstone. Row MediaAsset/UploadIntent dipertahankan; asset terhapus tidak dapat di-attach, di-claim, dibaca, atau di-deliver.
- Cleanup dibatasi pada unclaimed orphan yang tidak memiliki association atau Legal Hold. CLAIMED Finance evidence tidak pernah masuk cleanup ini; REFUND_PROOF/EXPENSE_ATTACHMENT tetap no-action sampai RETENTION-MEDIA-003 trusted eligibility dan safe archive/detachment contract tersedia.
- Acceptance baru MEDIA-CLEANUP-001..002 mencakup state/timestamp consistency, exact-version retry, race claim/association/hold, dan fail-closed behavior. SG-008 design, runtime spec, Data Dictionary, DDL Design, dan Backend Testing Specification diselaraskan.
- Specification-only. Tidak ada Prisma/schema, SQL migration, runtime, object storage, database, atau executable test execution. Audit inventory tidak dinaikkan; Docs-First global sign-off belum diberikan.

### Finance evidence archive and Legal Hold race cross-audit — 11 Desember 2026

- RETENTION-MEDIA-003 sebelumnya hanya mensyaratkan safe archive/detachment secara abstrak. Kontrak kini mendefinisikan target additive finance_evidence_archives dan finance_evidence_archive_sources: private encrypted archive, pinned source/archive version, SHA-256, byte length, MIME, encryption key reference, read-back verification, serta typed source FK mapping lengkap untuk RefundPayout, RefundPayoutException, PaymentExceptionResolution, dan Expense.
- Finance source FKs tidak pernah diputus; semuanya tetap menunjuk MediaAsset metadata tombstone agar fakta transaksi dan lookup bukti tetap stabil. Hanya original binary dapat dihapus setelah archive VERIFIED dan source mapping lengkap. RetentionSubject.media_asset_id adalah pointer terpisah yang hanya boleh dilepas setelah syarat tersebut.
- Legal Hold/worker lock order ditetapkan RetentionSubject → LegalHoldSubject → LegalHoldCase. Recheck setelah external I/O dan sebelum detachment/deletion; hold aktif, ambigu, atau legacy mapping unresolved mempertahankan source + archive dan menghasilkan ON_HOLD/no-action. External I/O tidak dilakukan sambil memegang DB lock.
- RETENTION-MEDIA-003 diperluas dan RETENTION-MEDIA-004 ditambahkan. Trusted Finance lifecycle event, source policy, legal basis, dan durasi tetap belum disetujui; tanpa itu tidak ada eligibility atau destructive action.
- Specification-only. Tidak ada Prisma/schema migration, SQL, runtime/archive worker, object storage, database, frontend, atau executable test execution. Inventaris audit tidak dinaikkan; Docs-First global sign-off belum diberikan.

### Penyelarasan SG-008 dengan Finance evidence archive gate — 11 Desember 2026

- Wording awal RETENTION-MEDIA-003 yang dapat dibaca seolah-olah Finance proof FK akan dilepas telah diperjelas: seluruh Finance source FK tetap menunjuk MediaAsset metadata tombstone; hanya binary asli yang dapat dihapus setelah archive VERIFIED dan typed source mapping lengkap.
- SG-008 CMS Media Purpose Isolation Design dan Media Runtime Implementation Specification kini secara eksplisit mengecualikan CLAIMED REFUND_PROOF/EXPENSE_ATTACHMENT dari orphan cleanup dan merujuk ke Finance-owned retention flow RETENTION-MEDIA-003..004. Tidak ada retention eligibility yang disimpulkan dari upload time, Expense VOIDED, atau payout terminal.
- Perubahan specification-only. Tidak ada runtime, Prisma/schema migration, SQL, object storage, database, frontend, atau executable test. Audit inventory tidak dinaikkan; Docs-First global sign-off belum diberikan.


### Archive-backed Finance proof access and restore cross-audit — 11 Desember 2026

- API v1, Operations/Finance API, Authorization Matrix, Transaction Specification, dan Backend Testing diselaraskan: bukti RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, serta Expense dibaca melalui permission dan source scope masing-masing; service memilih live pinned object atau VERIFIED FinanceEvidenceArchive secara internal.
- Seluruh pembacaan binary kini mensyaratkan fresh MFA step-up, purpose/reason, dan AuditEvent, termasuk Expense attachment. Tidak ada permission/endpoint archive baru, storage key/archive locator, atau public/permanent URL. Finance metadata/report/export tetap tidak memberi akses binary.
- RETENTION-MEDIA-005 mencakup otorisasi, archive resolution, fail-closed behavior, dan larangan mutasi source facts. RETENTION-MEDIA-004 diperluas untuk split-point restore: archive metadata/object integrity, typed source mapping, MediaAsset tombstone, dan Legal Hold harus direkonsiliasi sebelum traffic dibuka. Provider backup/versioning, key recovery, expiry, dan restore drill tetap deployment gates.
- Specification-only; tidak ada runtime, migration, database, object storage, frontend, atau executable test. Inventaris audit tidak dinaikkan; Docs-First global sign-off belum diberikan.

### Finance archive schema integrity and source-association race cross-audit — 11 Desember 2026

- Schema refinement menemukan UNIQUE(media_asset_id) tidak kompatibel dengan replacement/correction generation. Kontrak kini memakai archive_generation immutable per MediaAsset; generation lama tidak diubah atau ditimpa dan resolver hanya memilih generation VERIFIED tertinggi yang cocok dengan pinned source version.
- Exactly-one typed source FK CHECK tidak membuktikan source row menunjuk MediaAsset yang sama dengan archive. DDL kini mewajibkan composite identity dan deferred guard yang memeriksa typed source FK aktual serta kesetaraan lengkap dengan seluruh live Finance FK consumer.
- Unlocked source enumeration rentan race dengan asosiasi Finance baru. Semua writer asosiasi harus lock MediaAsset FOR UPDATE dan menolak deletion reservation/tombstone. Archive worker lock MediaAsset saja, snapshot seluruh referensi committed, menulis typed map + reservation atomik, commit sebelum external I/O, dan tidak mengunci aggregate sumber sehingga tidak terjadi lock-order inversion.
- RETENTION-MEDIA-006..007 ditambahkan untuk generation/source identity dan association race. Ini target specification/acceptance; trigger, constraint, migration, runtime locking, database, dan concurrency tests belum diimplementasikan/dijalankan. Source policy, trusted lifecycle event, legal basis, dan duration tetap belum disetujui; destructive action tetap no-action. Audit inventory tidak dinaikkan; Docs-First global sign-off belum diberikan.


### Asset-wide deletion reservation latch clarification — 11 Desember 2026

- Cross-audit menemukan association-race guard sebelumnya menyebut delete_reserved_at pada MediaAsset, padahal field yang sudah dirancang berada di MediaAssetUploadIntent. Field intent-local itu tidak cukup sebagai latch lintas seluruh asosiasi Finance/CMS/Catalog.
- Kontrak kini menambahkan target additive MediaAsset.storage_delete_reserved_at sebagai asset-wide latch yang di-set atomik bersama Outbox dan source-map snapshot di bawah MediaAsset FOR UPDATE. UploadIntent.delete_reserved_at tetap khusus lifecycle intent. Semua association/claim memeriksa latch asset-wide serta storage_deleted_at; latch hanya dapat dibatalkan sebelum external delete mungkin dimulai.
- Specification-only; migration, trigger, runtime, dan concurrency test belum dibuat/dijalankan.


### MediaAsset lifecycle lock-order and irreversible delete-boundary cross-audit — 11 Desember 2026

- Lifecycle review found an inversion risk: Expense claim already locks Expense → MediaAssetUploadIntent → MediaAsset, while an asset-first cleanup implementation could lock MediaAsset then wait for UploadIntent. This could deadlock under concurrent claim/cleanup. Canonicalized the paths: upload/claim/revoke/orphan cleanup use domain aggregate (when applicable) → UploadIntent → MediaAsset; CMS/Catalog associations without intent use owning aggregate/revision → MediaAsset; Finance retention uses RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset and never locks source aggregates or UploadIntent.
- Unified MediaAsset cleanup/Finance archive reservation around the asset-wide storage_delete_reserved_at latch, distinct from intent-local delete_reserved_at. Reservation, intent DELETING (for orphan cleanup), source-map snapshot (for Finance archive), and Outbox intent commit atomically before I/O. No worker locks source association rows or Finance source aggregates.
- Added storage_delete_started_at as the irreversible boundary after final serialized Legal Hold/dependency/version checks and immediately before the first destructive provider request. Reservation cannot be cancelled after commit; ambiguous outcomes retain latch and retry the same pinned version. Exact-version absence is required before storage_deleted_at/DELETED. Restore cannot clear latches from stale backups.
- Legal Hold creation/release and destructive workers share the RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset gate. A hold before delete-start blocks I/O; a hold during archive copy is detected before delete-start and preserves both copies; unresolved legacy hold mapping remains quarantine/no-action.
- Added MEDIA-CLEANUP-003..005 and RETENTION-MEDIA-008 lifecycle/concurrency acceptance criteria. Changes are documentation/specification only; no Prisma model, SQL migration, trigger, runtime, database, object-storage, or executable concurrency test was implemented or run. Audit inventory counts unchanged; Docs-First global sign-off remains pending.


### MediaAsset API and Outbox lifecycle cross-audit — 11 Desember 2026

- Cross-check API v1, CMS/Catalog media routes, Operations/Finance, Authorization Matrix, SG-008 runtime, Transaction Specifications, and Backend Testing. Archive-backed proof-read routes/permissions were already present, but API-wide attach/complete/publish/MakeMediaPublic rules did not explicitly reject the asset-wide reservation/start/tombstone fields. Added one consistent gate: owning aggregate/attempt → UploadIntent when applicable → MediaAsset FOR UPDATE; any non-null storage_delete_reserved_at, storage_delete_started_at, or storage_deleted_at rejects new association/claim/promotion/public delivery. MakeMediaPublic clears only the separate scanner latch public_delivery_blocked_at.
- Clarified Finance proof resolution across phases: before delete-start, only exact pinned live object; after delete-start, only VERIFIED archive matching MediaAsset + pinned source version; after tombstone, never live fallback. Missing/mismatched archive fails closed. Existing four source-specific permission/scope + MFA/reason/AuditEvent remain unchanged.
- Added internal versioned Outbox command contracts for orphan cleanup, Finance archive copy, and original-object deletion. Reservation/state and event commit atomically; payloads carry opaque IDs only; worker reloads authoritative storage/version/scope/hold/source map from DB; external I/O outside locks; DB-time lease/fencing, deterministic idempotency, safe replay/dead-letter. Finance archive copy and original deletion are separate durable stages.
- Added MEDIA-CLEANUP-006..007 and RETENTION-MEDIA-009 acceptance criteria. Specification-only: no runtime, schema/migration, Outbox publisher/consumer, provider adapter, or executable test changed/run. Audit inventory counts unchanged; global Docs-First sign-off remains pending.


### MediaAsset traceability, readiness, dan module-integration cross-audit — 11 Desember 2026

- Menutup gap antar dokumen setelah API/Outbox cross-audit: Data Traceability kini memetakan upload/association API gate dan tiga internal command event ke owner, producer, consumer, persistence state, failure guard, dan acceptance ID. Readiness Matrix kini memisahkan orphan cleanup, Finance archive/delete, proof-read phase, restore/deployment, serta lock/failure gates; seluruhnya tetap OPEN — ENGINEERING/DEPLOYMENT, bukan klaim runtime tersedia.
- Backend Module Integration Contracts menyelaraskan nama event menjadi `media.asset.orphan_cleanup.requested.v1`, menambahkan `finance.evidence.archive.requested.v1` dan `finance.evidence.original_delete.requested.v1`, serta menetapkan producer commit boundary, consumer responsibility, opaque payload, DB reload, lease/fencing, retry/dead-letter/replay, lock order, proof-read phases, Legal Hold, dan tombstone behavior.
- Tidak ada perubahan Prisma/schema, SQL migration, runtime, Outbox publisher/consumer, object-storage/archive provider adapter, database, frontend, atau executable test. Audit inventory tidak dinaikkan; Docs-First global sign-off tetap pending.


## Cross-audit Finance schema ordering and documentation integrity — 11 Desember 2026

- Cross-check Logical Schema, Data Dictionary, DDL Design, Transaction Specification, API, Schema Gap Blueprint, and Readiness Matrix. Finance M3C reconciliation (four typed sources, ADMIN/SYSTEM_IMPORT provenance, mandatory idempotency, source ceiling/locking, append-only full reversal) precedes M3D `finance_report_export_jobs`; M3D remains independent of M4C Finance proof archive.
- Corrected the Logical Schema to include `reconciliation_reversals`, M3D export-job lifecycle, complete SYSTEM_IMPORT provenance fields, and explicit Payment ownership for `refund_payout_exceptions` (PAY-014 / PAY-REFUND-020..022).
- Removed duplicate/malformed `refund_payout_attempts` rows from DDL and Data Dictionary while preserving their canonical contract rows. Clarified report-export artifacts are private and separate from MediaAsset/FinanceEvidenceArchive. Reordered Finance DDL and Data Dictionary rows to follow M3C → M3D → M4C dependencies and clarified existing-main tables are extended additively, not recreated.
- Corrected duplicate step numbering in the implementation migration dependency sequence. No business decision was reopened; no Prisma model, SQL migration, database, runtime, worker, provider integration, or executable test was changed or run.
- These edits remain documentation-only. CI must be revalidated on the resulting exact branch head. Production/populated-data backfill counts, provider object-version evidence, key recovery, and restore drills remain unverified; Docs-First global sign-off remains pending.



## Cross-audit NUN payment evidence scope — 11 Desember 2026

- Cross-check menemukan kontrak frontend dan API tingkat kebutuhan masih menyebut unggah bukti pembayaran pelanggan/`PAYMENT_PROOF` sebagai bagian alur NUN, bertentangan dengan keputusan V1 dan Operational Readiness: pembayaran pelanggan memakai Midtrans, tanpa customer receipt upload atau `PAYMENT_PROOF` MediaAsset.
- Menyelaraskan API and Integration Requirements, SG-001/SG-008 Frontend Integration Specification, dan V1 Feature Scope. NUN UI kini hanya menampilkan instruksi/status dari server; Midtrans webhook + Get Status reconciliation menjadi jalur otoritatif. Receipt tidak cocok masuk PaymentException, bukan PaymentSubmission.
- `PAYMENT_PROOF` tetap disebut hanya sebagai generic manual-payment extension untuk instalasi lain; NUN V1 aktif hanya `REFUND_PROOF` dan `EXPENSE_ATTACHMENT` untuk media Finance privat.
- Tidak ada perubahan backend/frontend runtime, Prisma, migration SQL, database, provider adapter, atau executable tests. Inventaris audit tidak dinaikkan; Docs-First global sign-off tetap pending.



## Cross-audit Payment lifecycle, Finance, dan readiness matrix — 11 Desember 2026

- CI #2046 pada exact head sebelum audit ini selesai SUCCESS. Cross-check Booking/Payment API, Operations/Finance API, Transaction Specifications, Authorization Matrix, Data Traceability, Backend Testing, Operational Readiness, dan Implementation Readiness.
- Kontrak Midtrans NUN V1, PaymentException, Payment-owned RefundPayoutException, empat typed Finance reconciliation sources, SYSTEM_IMPORT provenance, append-only full reversal, M3D export-job lifecycle, requester-only authorization, private artifact, lease/fencing, expiry, dan cleanup konsisten pada API/transaction/authorization/testing/traceability.
- Menemukan Implementation Readiness Matrix masih memakai wording lama seolah upload/storage/scanner bukti pembayaran pelanggan merupakan kebutuhan Payment V1, dan menyatakan trusted Finance archive eligibility/source policy belum ditentukan. Ini bertentangan dengan kontrak Midtrans NUN V1 dan desain Finance archive yang sudah dirinci. Matrix diperbarui: Midtrans adapter tetap belum tersedia; customer payment-proof upload/PAYMENT_PROOF bukan kebutuhan NUN; hanya REFUND_PROOF dan EXPENSE_ATTACHMENT yang memerlukan private proof storage; Finance archive design sudah ditentukan tetapi implementasi, migration, backfill evidence, provider/version, worker, restore, dan acceptance proof tetap OPEN.
- Operational Readiness tetap membedakan keputusan provider Midtrans dari aktivasi integrasi: onboarding merchant, credential, webhook, settlement, dan integration test belum diverifikasi. Production belum siap karena provider infra/storage/KMS, RPO/RTO, backup/restore, secret recovery, monitoring, incident runbook, dan deployment evidence belum ditutup.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, worker, provider adapter, atau executable tests. Docs-First global sign-off tetap pending.

### Final cross-audit workplan and inventory count — 11 Desember 2026

- Inventaris diverifikasi langsung dari Git tree: 61 dokumen isi substantif, 1 register audit, dan 1 indeks utama `docs/README.md`. Pengantar register diperjelas agar angka 61 tidak ambigu dan tidak menghitung register itu sendiri.
- Final cross-audit menemukan satu wording lama pada V1 Implementation Workplan yang masih dapat dibaca sebagai customer payment-proof upload. Workstream SG-001 kini menyatakan Midtrans sebagai jalur pembayaran NUN V1 dan membatasi media privat aktif pada `REFUND_PROOF` untuk payout refund serta `EXPENSE_ATTACHMENT` untuk biaya; customer receipt upload/`PAYMENT_PROOF` tidak digunakan.
- README dashboard tetap konsisten: 61 dokumen isi, 19 audit penuh, 42 cross-audit parsial, 0 belum diperiksa. Angka tersebut adalah status audit dokumentasi, bukan sign-off Docs-First.
- Specification-only. Tidak ada Prisma/schema, migration SQL, runtime, database, frontend, provider adapter, worker, atau executable test yang diubah/dijalankan. Docs-First global sign-off tetap pending; CI wajib diverifikasi pada exact head terbaru.

### Cross-audit traceability, authorization, dan payment contract — 11 Desember 2026

- Ditemukan ID pengujian duplikat `SG001-PRI-002` pada dua skenario berbeda. Matriks traceability memisahkan race acceptance/expiry + atomic conversion (`SG001-PRI-002`, BKG-PRIVATE-OFFER-017..018) dari dua Offer revision pada Request yang sama (`SG001-PRI-003`, BKG-PRIVATE-OFFER-019).
- Peta kontrak SG-008 tidak lagi mengarahkan ke Booking/Payment untuk `PAYMENT_PROOF`; NUN V1 Midtrans tidak memiliki customer payment-proof endpoint. `PAYMENT_PROOF` tetap capability generic manual-payment untuk instalasi lain.
- Matriks otorisasi memperbaiki PublicBookingAccessGrant: hanya ringkasan aman dan instruksi/status Midtrans; tidak ada upload bukti atau PaymentSubmission. Kontrak API Private Trip juga menegaskan pelanggan tidak mengunggah bukti pembayaran.
- Referensi test BKG-PRIVATE-OFFER-017..024 tetap menjadi skenario acceptance spesifik; tidak ada klaim test executable atau CI acceptance baru. Perubahan dokumentasi saja; runtime/schema/migration tidak berubah.

- Traceability Private Trip Offer dilengkapi satu baris per skenario acceptance BKG-PRIVATE-OFFER-017..024: race acceptance/expiry dan atomic conversion, dua Offer revision dalam satu Request, GROUP capacity race, immutable commercial snapshot, Request closure race, Offer mutation race, dan Admin withdraw race. ID SG001-PRI-002..008 kini unik pada matriks SG-001.
- Pemeriksaan permission token pada seluruh kontrak API Booking/Payment, CMS/Catalog/Scheduling, dan Operations/Finance/Outbox tidak menemukan permission code yang hilang dari matriks otorisasi; hasil token non-permission (field `error.code`, URL, field uang, dan event names) dikecualikan.

- **Snapshot historis sebelum PR #128–#138:** schema `main` berisi delapan migration awal hingga `20261208100000_execution_checklist_scopes`. Baseline terkini pada `main` adalah 114 Prisma models/tables dan 28 migration directories pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; status migration setelah snapshot tersebut direkonsiliasi pada bagian baseline terkini.k legacy KTP/TemporaryRestrictedUpload, DP CHECK legacy, serta target additions (API access grants, PaymentException, typed Retention, Finance archive, Team Directory, dan Crew roster) sebagai belum tersedia. Tidak ditemukan drift pada jumlah/nama migration atau klaim target-versus-main yang diperiksa.
- Schema audit bersifat read-only; tidak ada Prisma schema, SQL migration, data, runtime, atau test executable yang diubah.

### Identity, Privacy, Retention, Legal Hold cross-audit — 11 Desember 2026

- Identity: NIK/identity reference tetap ciphertext dan masked-by-default; full identity read memakai permission `participant.identity.read_full`, explicit reason/audit, dan fresh same-session MFA step-up. Permission PII, privacy access fulfillment, privacy erasure review, Restricted Evidence metadata/file access, dan Finance/evidence access tetap terpisah serta scoped. Manifest/Departure History tidak mengungkap NIK atau mengaktifkan attendance workflow.
- Privacy: access/erasure request tetap masuk melalui email/WhatsApp resmi NUN dan diverifikasi; Admin hanya memenuhi export scoped/allowlisted atau merekam review per kategori. Tidak ada customer privacy portal, bulk/global export, direct delete, atau Admin mutation atas RetentionAssignment.
- Retention: minimum operasional peserta adalah `12 MONTH` kalender setelah TripExecution COMPLETED, bukan `365 DAY` dan bukan instruksi auto-delete pada anniversary. Booking tanpa trip/ABORTED lifecycle tetap no-action sampai retention-start event disetujui. Policy ACTIVE memerlukan basis, approver, action, dan duration; durasi finansial/khusus serta basis hukum formal tetap pending NUN/legal owner.
- Legal Hold: typed RetentionSubject linkage, scoped subject holds, UUID-ordered lock acquisition, hold precedence sebelum destructive DB commit, per-target recheck, fail-closed uncertainty, dan backup/tombstone reconciliation tercakup pada DDL, authorization, lifecycle, dan acceptance spec. Migration/worker/backfill/runtime/restore evidence belum tersedia.
- Ditemukan dua stale wording: katalog lifecycle masih menyajikan PaymentSubmission/PaymentVerification tanpa membatasi ke generic manual-payment extension, dan audit Identity menyebut durasi retensi belum ditetapkan tanpa menyebut minimum 12 MONTH yang sudah dikonfirmasi. Keduanya diperbaiki. Katalog kini menegaskan NUN V1 Midtrans tidak memakai customer PaymentSubmission/PaymentVerification; audit Identity membedakan minimum bisnis 12 MONTH dari legal basis/approver dan durasi kategori lain yang masih pending.
- Audit ini specification-only; tidak ada runtime, Prisma, SQL migration, data, worker, atau executable test yang diubah. CI baru wajib diverifikasi pada exact final head.
- Penyelarasan authorization lanjutan: `participant.privacy.erasure.review` sudah mewajibkan fresh MFA step-up pada authorization matrix dan acceptance; Identity Security Specification kini mencantumkannya eksplisit sebagai operasi sensitif. Privacy erasure review tetap hanya menghasilkan disposition per kategori, bukan deletion atau mutation RetentionAssignment. Privacy export yang memuat full identity mewarisi `participant.identity.read_full` + step-up.

### AuditEvent access telemetry and restore-control journal cross-audit — 11 Desember 2026

- AuditEvent read boundary sebelumnya hanya menyebut security telemetry terpisah “jika didukung”. Kontrak kini mewajibkan telemetry append-only untuk setiap audit.read request termasuk DENIED/FAILED, dengan actor, allowlisted filter/scope, request/correlation reference, waktu, dan outcome saja. Tidak ada event payload/hasil query/PII/secret, tidak ada recursive AuditEvent write, dan telemetry failure membuat audit read fail-closed. Acceptance `SEC-AUDIT-015..016` ditambahkan.
- Restore requirement sebelumnya menyebut tombstone/deletion ledger tahan restore, tetapi RetentionSubject/RetentionAssignment/Outbox hanya state di database aktif dan dapat hilang bila snapshot lama dipulihkan. Diperjelas bahwa setiap instalasi memerlukan append-only Recovery Control Journal non-PII pada failure domain independen dari DB dan object-storage backup. Journal memiliki integrity-protected monotonic sequence, versioned records, retention horizon yang mencakup backup/PITR/object versions, dan mencatat Legal Hold OPEN intent sebelum DB commit, CLOSED sesudah commit, serta retention action PREPARED sebelum destructive mutation dan hasil per target setelah verifikasi.
- Restore wajib quarantine, memverifikasi integritas/kelengkapan journal, merekonstruksi hold/action yang lebih baru daripada restore point, lalu reconcile tombstone/assignment/Outbox/object/archive sebelum traffic atau destructive worker dibuka. Gap, missing journal, signature/integrity failure, atau ambiguous state = ON_HOLD/quarantine. Provider, signing-key custody, dan failure-domain replication tetap deployment gates; tidak ada provider/RPO/RTO yang diasumsikan dipilih.
- Acceptance `RETENTION-BACKUP-005..007` ditambahkan untuk journal independence, Legal Hold state reconstruction, dan retention action replay protocol. Data Dictionary/DDL menegaskan RetentionSubject/Assignment/Outbox adalah operational DB state, bukan satu-satunya restore authority. Tidak ada tabel baru, Prisma, migration, runtime, object storage, atau executable test yang dibuat; seluruhnya specification-only.

### Identity security rollback dan AuditEvent/Outbox/Legal Hold recovery cross-audit — 11 Desember 2026

- Recovery Control Journal sebelumnya mencakup retention dan Legal Hold, tetapi belum mencegah restore snapshot lama menghidupkan session, password/MFA credential, recovery code, TOTP replay counter, User status, atau RBAC assignment yang sudah berubah setelah snapshot. Kontrak Operational Readiness, Identity Security, dan Identity Audit kini memperluas journal ke session revoke/revoke-all, password reset/change, MFA credential lifecycle, recovery-code consume/rotate, accepted TOTP counter, User status, RBAC grant/revoke, Owner bootstrap/break-glass, AuditEvent ID/digest, dan Outbox command/dedup identity.
- Ditetapkan write-ahead INTENT sebelum mutasi, DB transaction untuk state + AuditEvent + Outbox atomik bila relevan, lalu COMMIT marker journal. Ambiguous intent ditangani konservatif: revoke/disable/consume/Legal Hold OPEN menang; grant/reactivate/enroll/Legal Hold CLOSE tidak dianggap committed tanpa marker. Restore menutup auth/session establishment, revoke semua session termasuk MFA_PENDING, merekonstruksi User/RBAC dan credential anti-rollback, serta memverifikasi AuditEvent/Outbox sebelum traffic dibuka.
- Journal memakai signing/integrity key terpisah; rotasi key memerlukan old+new verification overlap, signed checkpoint/sequence continuity, dan restore drill. Missing journal, gap, key loss, atau state yang tidak dapat direkonstruksi berarti quarantine; tidak ada plaintext/MFA bypass.
- Acceptance specification ditambahkan: `IAM-RESTORE-001..005` dan `RETENTION-BACKUP-008..010`, dipetakan pada Data Traceability. Pengujian meliputi session invalidation, credential/counter rollback, User/RBAC replay, journal integrity, key recovery, AuditEvent ID/digest reconciliation, Outbox command reconciliation, serta ordering AuditEvent/Outbox/Legal Hold. Tidak ada executable tests/runtime/Prisma/migration yang dibuat.
- Cross-audit ini memperluas kontrak recovery saja; session revoke-all, Owner bootstrap, password reset, MFA admin reset, KMS/key rotation, provider journal, dan restore drill tetap status implementation/deployment gate sesuai readiness docs. PR #81 tetap Draft/Open/Unmerged.


### API security dan deployment boundary cross-audit — 12 Desember 2026

- Catatan historis pada saat audit ini menemukan konfigurasi proxy yang belum konsisten. **Superseded oleh cross-audit API security/deployment boundary 12 Desember 2026:** `TRUST_PROXY` adalah satu-satunya nama konfigurasi yang didukung; `TRUSTED_PROXY_HOPS` bukan alias dan harus ditolak oleh deployment config validation. Main hanya membaca `TRUST_PROXY`; startup validation nilai malformed masih hardening gate. Forwarded headers harus dihapus/ditulis ulang edge proxy; Host/Origin tidak berasal dari client-controlled forwarded metadata.
- CSRF diperjelas: strict Origin/Referer policy yang telah tersedia di main bukan keseluruhan CSRF defense. Cookie-authenticated Admin dan public capability mutations memerlukan synchronizer token yang terikat pada session/capability, plus Origin validation; SameSite/Fetch Metadata hanya defense-in-depth. Browser E2E tetap belum dibuktikan.
- Workload identity diperjelas: setiap worker memiliki identity unik per service/environment, audience/action scope terbatas, credential short-lived/rotatable/revocable, dan DB/secret least privilege. Outbox payload bukan autentikasi dan Admin session tidak dapat dipakai worker.
- Provider callback boundary diperjelas: HTTPS, signature/provider authentication, merchant/environment binding, constant-time verification, stable event idempotency/replay/collision handling, secret rotation, serta IP allowlist hanya defense-in-depth. Payload tidak dapat memilih installation atau status internal.
- Tenant isolation V1 ditegaskan sebagai satu instalasi/backend/database/secrets/provider/storage/backup/Recovery Journal per klien; client-supplied tenant/install ID/Host/header tidak dapat mengubah installation context. Resource ownership tetap diverifikasi dalam instalasi. Shared-database multi-tenant hosting bukan V1.
- Acceptance ditambahkan: SEC-PROXY-001..004, SEC-CSRF-001..004, SEC-WORKLOAD-001..003, PAY-MIDTRANS-023..026, dan TENANT-ISOLATION-001..006. Ini acceptance specification, bukan bukti runtime telah lulus.
- Tidak ada perubahan runtime, Prisma, SQL migration, database, provider integration, atau executable test. Infrastruktur/proxy topology, workload credential issuer, provider secrets, dan browser E2E tetap deployment/implementation gates.


### API security dan deployment boundary cross-audit — 12 Desember 2026

- Audit lintas Operational Readiness, Deployment/Data Isolation, Authentication/Authorization API, Identity Security, Authorization Matrix, Backend Module Integration Contracts, API Payment, dan Backend Testing menemukan nama konfigurasi proxy tidak konsisten. `TRUST_PROXY` ditetapkan sebagai satu-satunya nama konfigurasi yang didukung; `TRUSTED_PROXY_HOPS` bukan alias dan harus ditolak oleh deployment config validation. Main saat ini hanya membaca `TRUST_PROXY`; startup validation untuk nilai malformed masih menjadi hardening gate. Default `0`, hop count/CIDR eksplisit, tidak boleh boolean `true`, forwarded header hanya dipercaya dari known ingress, edge wajib strip/rewrite header client, dan direct-to-app path diblokir.
- CSRF V1 diperjelas konsisten dengan Operational Readiness: cookie-authenticated mutation wajib memakai synchronizer token terikat session/capability plus exact Origin validation dan strict Referer fallback hanya ketika Origin tidak ada; Origin invalid tetap ditolak walaupun Referer valid. SameSite/CORS/Sec-Fetch-Site tidak menggantikan kedua kontrol. Synchronizer-token runtime dan browser E2E belum tersedia.
- Workload identity diperjelas per workload class dan per instalasi, dengan trusted bootstrap/platform authentication, verified principal, audience/expiry/revocation/rotation bila token-based atau authenticated peer bila mTLS, capability allowlist, installation/resource scope, serta larangan self-asserted identity dari header/body/queue/actor_reference. Tidak ada Admin session atau super-worker lintas instalasi.
- Midtrans callback diikat ke endpoint, merchant/environment, credential, adapter identity, inbox, dan idempotency namespace instalasi lokal. Signature diverifikasi sebelum order/resource lookup; payload tenant/install selector tidak dipercaya; mismatch ditolak/quarantined tanpa cross-installation fallback. Provider IP allowlist hanya defense-in-depth.
- Tenant boundary V1 ditegaskan sebagai deployment + database + secret isolation per klien. Client tidak dapat memilih tenant/installation melalui request field/header/host/resource ID. Shared-database multi-tenant memerlukan ADR dan threat model tersendiri.
- Acceptance tidak dibuat duplikat: suite yang sudah ada (`SEC-PROXY-001..004`, `SEC-CSRF-001..004`, `SEC-WORKLOAD-001..003`, `PAY-MIDTRANS-023..026`, `TENANT-ISOLATION-001..006`) diperjelas untuk canonical proxy alias behavior, CSRF token + Origin precedence, per-installation workload/provider identity, dan cross-installation denial.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, provider adapter, proxy config, workload credential, frontend, atau executable test. Production remains blocked on real proxy topology, workload credentials, Midtrans merchant onboarding/callback verification, network boundary, and browser E2E evidence. Docs-First global sign-off remains pending.


### Provider callback versus global Origin middleware cross-audit — 12 Desember 2026

- Pemeriksaan langsung source `main` (`apps/api/src/main.ts`, `apps/api/src/security/origin-policy.ts`) menemukan Origin policy middleware dipasang global untuk seluruh request unsafe. Helper menerima hanya exact Origin atau Referer; karena itu Midtrans machine callback tanpa Origin/Referer akan ditolak sebelum signature verification jika adapter ditambahkan tanpa perubahan middleware.
- Kontrak kini memisahkan browser cookie/capability routes (synchronizer CSRF token + Origin/Referer) dari machine-to-machine provider callback. Hanya exact callback route/method yang terdaftar boleh dikecualikan dari browser-origin policy; setelah itu provider signature, merchant/environment, order/resource binding, dan durable inbox tetap wajib. Tidak ada wildcard `/webhooks/*` atau all-POST bypass.
- Main belum memiliki callback adapter, synchronizer token, atau route-classified Origin policy. Ini blocker implementasi sebelum Midtrans callback diaktifkan; tidak ada runtime change pada audit ini.


### Privilege boundary / RBAC cross-audit — 12 Desember 2026

- Backend Authorization Matrix sudah menetapkan default-deny, explicit permission per endpoint/use case, application-layer resource ownership checks, no implicit domain inheritance, deployment-managed Role/Permission/RolePermission catalog, delegation allowlist + ceiling, self-target denial, fresh same-session TOTP step-up, reason, Idempotency-Key, atomic AuditEvent, and permission-cache invalidation/version check.
- Existing `IAM-RBAC-001..012` acceptance IDs in Backend Testing cover role catalog read, valid delegable grant, indirect privilege/delegation ceiling, self-target denial, catalog immutability, immediate revoke effectiveness, inactive target, concurrent grant, idempotency conflict/replay, step-up/reason, atomic audit, and scope. Generic endpoint negative matrix separately covers CMS/Finance/Payment cross-domain privilege denial, worker-vs-Admin boundary, and stale permission cache.
- No new duplicate acceptance suite was created. Readiness Matrix now maps these exact controls and explicitly distinguishes complete target contract/test specification from missing Admin RBAC runtime/API and executable adversarial integration tests on `main`.
- No runtime, schema, migration, or database changes were made.

### Final consistency sweep — link dan API inventory — 12 Desember 2026

- Markdown relative-link check dijalankan pada 64 file yang menjadi cakupan head PR dan dua dokumen indeks/domain yang tidak berubah pada PR: 61 dokumen isi substantif, 1 register, 1 indeks utama, serta README repository. Tidak ditemukan target file Markdown yang hilang. Sembilan link kategori pada `docs/README.md` adalah link direktori yang valid; link ke `engineering-quality-strategy.md` dan `domain/README.md` juga diverifikasi pada branch.
- API route inventory scan pada empat kontrak API menghasilkan 270 route mentions dan 220 method/path unik. Tidak ada duplikasi method/path di dalam satu dokumen; 50 pengulangan lintas dokumen merupakan overlap ringkasan `api-contracts-v1.md` dengan kontrak detail Operations/Finance/Outbox, bukan definisi route ganda. Kontrak detail tetap menjadi otoritas DTO/request/response/error. Route inventory scan bukan pengganti review semantik penuh atau OpenAPI validation.
- Pemeriksaan token permission tidak menghasilkan temuan permission API baru yang hilang dari Authorization Matrix; token dotted non-permission seperti `error.code`, field contact, URL, dan event names tidak dihitung sebagai permission. Tidak ada acceptance ID baru dibuat pada sweep ini.
- Readiness Matrix diperbarui untuk menghapus wording lama yang masih menyebut beberapa cross-audit module/domain belum dilakukan dan untuk membedakan rekonsiliasi source `main` dari preflight populated production database. Status Docs-First global tetap belum sign-off karena 42 dokumen masih berstatus cross-audit parsial dan perlu ditutup atau diklasifikasikan dengan bukti.
- CI #2095 SUCCESS pada commit `6224cdec`; commit dokumentasi sesudahnya memicu run exact-head baru. Tidak ada runtime, Prisma, SQL migration, database, frontend, provider adapter, worker, atau executable test yang diubah.

### Lifecycle dan Finance source consistency sweep — 12 Desember 2026

- Cross-check `status-lifecycle-catalog.md` terhadap Transaction Specifications, Operations/Finance API, Backend Testing, dan Departure/TripExecution audit tidak menemukan konflik pada keputusan utama: tidak ada PRE_TRIP readiness atau attendance; Booking dan BookingParticipant memiliki lifecycle terpisah; CANCELLED/FORFEITED participant tidak otomatis mengubah Booking atau CapacityAllocation; TripExecution ABORTED tidak memicu Booking/Payment/Refund/capacity side effect; Departure History adalah Admin use case terpisah.
- Cross-check Finance pada Finance audit, Logical Schema, Data Dictionary, DDL Design, Data Traceability, Operations/Finance API, dan Integration Contracts konsisten memakai empat canonical reconciliation sources: PaymentTransaction committed, RefundPayout sukses, RefundPayoutException VERIFIED, dan PaymentExceptionResolution RETURN_FUNDS finalized. `RefundPayoutException` adalah exceptional cash-out, bukan payout canonical kedua; `PaymentExceptionReturnPayoutAttempt` PENDING/UNKNOWN/FAILED bukan cash source. Finance report metrics memisahkan ketiganya.
- API route inventory telah diperiksa: empat kontrak memuat 220 method/path unik pada detail + ringkasan; 50 route mentions berulang hanya karena ringkasan API V1 mengulang sebagian Operations/Finance detail. Tidak ada duplicate method/path di dalam satu dokumen. Ringkasan API V1 memang bukan pengganti tiga kontrak detail; OpenAPI machine-readable dan route semantics masih belum menjadi bukti runtime.
- Hasil sweep ini adalah cross-audit terarah, bukan full audit semua dokumen domain/API/transaksi. Status 42 dokumen cross-audit parsial tidak dinaikkan menjadi audit penuh tanpa pemeriksaan seluruh konten dan traceability.

### CSRF token delivery/bootstrap contract cross-audit — 12 Desember 2026

- Gap ditemukan: kontrak sebelumnya mewajibkan synchronizer CSRF token, tetapi belum menetapkan response/endpoint sumber token untuk Admin session, MFA_PENDING, Open Trip checkout context, dan PrivateTripRequest capability. Frontend tidak dapat mengimplementasikan kontrak secara konsisten tanpa token bootstrap yang eksplisit.
- Keputusan engineering: header kanonis `X-CSRF-Token`; token opaque dihitung dengan HMAC-SHA-256 atas cookie name + raw cookie secret memakai `CSRF_HMAC_KEY_V1` khusus per instalasi di secret manager. Token tidak disimpan plaintext, dibandingkan constant-time, no-store, tidak masuk URL/body/query/log/analytics, dan konsisten selama cookie authority yang sama agar multi-tab tidak saling membatalkan. Cookie rotation/revocation menginvalidasi token.
- Admin flow: `POST /auth/login` adalah origin-only bootstrap dan menerbitkan token untuk full/MFA_PENDING session cookie; MFA verify/recovery memakai token challenge lalu merotasi session cookie + token; `GET /auth/me` mengembalikan token aktif no-store untuk reload. Semua unsafe Admin session mutation memakai header tersebut. Invitation/password-reset token-bound flow memakai Origin + one-time token/rate limit, bukan synchronizer token.
- Open Trip: `POST /public/checkout/contexts` tanpa cookie context adalah origin-only bootstrap dan mengembalikan token terikat pada cookie context; `POST /public/bookings` memakai token tersebut. Private Trip: Request create adalah origin-only bootstrap dan mengembalikan token terikat pada `PublicPrivateTripRequestAccessGrant`; `GET /public/private-trip-requests/current` mengembalikan token no-store untuk reload; context creation/accept/decline memakai token Request grant. Booking grant setelah conversion read-only pada V1.
- API, Identity Security, Admin/checkout frontend, SG-001 runtime, Backend Testing (`SEC-CSRF-001..004`), Data Traceability, Operational Readiness, dan Implementation Readiness telah diselaraskan. Existing acceptance IDs diperjelas; tidak ada suite/ID duplikat.
- `main` tetap belum mengimplementasikan synchronizer token atau CSRF HMAC provisioning; runtime middleware, secret provisioning/rotation, dan browser E2E tetap OPEN — ENGINEERING/DEPLOYMENT. Perubahan documentation-only; tidak ada runtime, Prisma, migration, database, atau executable test yang diubah.

### Retention duration migration preflight correction — 12 Desember 2026

- Cross-audit Data Dictionary, Logical Schema, DDL Design, DDL Readiness, Schema Gap Resolution Blueprint, Data Traceability, Testing, dan Readiness Matrix menambahkan satu fail-closed detail yang sebelumnya belum eksplisit: hanya legacy `retention_days` positif yang dapat dibackfill menjadi canonical `retention_duration_value` + `retention_duration_unit=DAY`.
- Legacy NULL/0/invalid duration pada policy ACTIVE tidak boleh ditebak, dikonversi menjadi satu hari, atau diam-diam diaktifkan. Row tersebut dikarantina dan memblokir aktivasi destructive worker sampai diperbaiki atau di-retire secara eksplisit melalui policy governance.
- Preflight/backfill wajib melaporkan jumlah migrated-positive, retained legacy, quarantined zero/null/invalid, dan manually resolved. Acceptance baru `RETENTION-POLICY-005` menegakkan perilaku ini; Data Traceability mengacu pada ID tersebut.
- Tidak ada legal basis/duration NUN yang diasumsikan dan tidak ada perubahan pada baseline main/Prisma/migration/runtime. Ini murni pengetatan migration design dan acceptance contract.

### RefundPayoutAttempt lifecycle consistency correction — 12 Desember 2026

- Cross-audit Status Lifecycle Catalog dengan Data Dictionary, Logical Schema, DDL Design, Transaction Specifications, Finance API, Finance audit, dan PAY-REFUND acceptance tests menemukan allowlist stale: Lifecycle Catalog hanya mencantumkan PENDING/SUCCEEDED/FAILED, padahal target schema dan transaksi sudah mendefinisikan UNKNOWN serta EXTERNAL_DUPLICATE.
- Lifecycle Catalog kini memakai PENDING/UNKNOWN/SUCCEEDED/FAILED/EXTERNAL_DUPLICATE. PENDING dapat menjadi UNKNOWN saat hasil transfer ambigu; UNKNOWN menahan retry sampai verifikasi eksternal; UNKNOWN hanya final menjadi SUCCEEDED/FAILED/EXTERNAL_DUPLICATE; retry baru hanya setelah FAILED; EXTERNAL_DUPLICATE harus menunjuk RefundPayoutException VERIFIED dan bukan payout canonical.
- DDL immutable-finalization statement dikoreksi agar tidak menyatakan PENDING langsung hanya boleh final ke SUCCEEDED/FAILED. NotificationDeliveryAttempt tetap STARTED→SUCCEEDED/FAILED. Tidak ada schema/Prisma change; acceptance PAY-REFUND-017/019 yang sudah ada menjadi bukti kontrak.
- Ini koreksi dokumentasi domain/DDL yang substantif; status dokumen tetap cross-audit parsial sampai seluruh allowlist, constraint, dan transition matrix ditinjau penuh.

### Finance payout lifecycle catalog completion — 12 Desember 2026

- Lanjutan audit lifecycle menemukan dua state machine Finance target yang belum muncul pada Status Lifecycle Catalog meskipun sudah ada di Data Dictionary/DDL/Finance contracts: `RefundPayoutException` dan `PaymentExceptionReturnPayoutAttempt`.
- Catalog kini menetapkan `RefundPayoutException` PENDING_REVIEW→VERIFIED/REJECTED satu kali; VERIFIED memerlukan satu RefundPayout canonical yang sudah ada, external reference, waktu transfer, REFUND_PROOF, verifier, dan reason; REJECTED bukan cash fact.
- Catalog juga menetapkan PaymentExceptionReturnPayoutAttempt PENDING/UNKNOWN/SUCCEEDED/FAILED; UNKNOWN menahan retry, attempt SUCCEEDED harus ditautkan satu-ke-satu ke RETURN_FUNDS resolution, dan cash-out hanya diakui melalui resolution yang difinalisasi, bukan attempt.
- Existing PAY-REFUND-020..022 dan PAY-EXCEPTION-018 plus RETENTION-MEDIA source mapping tetap menjadi acceptance/reference; tidak ada acceptance ID baru dibuat. DDL/Prisma/runtime belum berubah.
\n### Rekonsiliasi keputusan dan CI head terbaru — 12 Desember 2026

- `business/client-decisions-and-open-items.md` diperbarui: kontak privasi tidak lagi berstatus PENDING karena email `nalurinegriadventureindonesia@gmail.com` dan WhatsApp `085782002725` telah diterima Owner pada 10 Desember. Normalisasi/verifikasi kanal dan konfirmasi alamat publik tetap merupakan onboarding/publish gate, bukan keputusan bisnis yang belum tersedia.
- Register keputusan juga dibersihkan dari narasi customer payment-proof upload yang bertentangan dengan kontrak Midtrans NUN V1. Tidak ada customer upload, PaymentSubmission, atau PAYMENT_PROOF untuk pembayaran pelanggan NUN V1. Rekonsiliasi manual adalah Admin memeriksa transaksi nyata melalui mutasi rekening/provider dan mencatat fakta/audit. REFUND_PROOF untuk payout dan RETURN_FUNDS serta EXPENSE_ATTACHMENT tetap merupakan bukti Finance internal yang berbeda.
- `business-workflows.md`, kontrak API detail Booking/Payment, API V1, API integration requirements, SG-001 runtime/frontend, Use Case Catalog, Integration Contracts, Data Dictionary, DDL, dan Feature Scope dicross-check terhadap batas tersebut; skenario manual payment dibatasi untuk instalasi generik yang mengaktifkannya, dan seluruh spesifikasi terkait menyatakan no customer payment-proof upload pada NUN V1.
- Run #2128 SUCCESS pada exact head `f8174924c3ad553f55ea61e765d574f927d44baa`. Perubahan dokumentasi setelah head itu memerlukan validasi CI exact-head baru; hasil run sebelumnya tidak membuktikan commit berikutnya.
- PR #81 tetap Draft/Open/Unmerged; 62 file berubah, semuanya README/docs. Tidak ada runtime, Prisma, migration SQL, database, frontend, worker, provider adapter, atau konfigurasi deployment yang diubah.

- Audit penuh tambahan: `implementation/operational-model-v1.md` (98 baris) telah diperiksa menyeluruh dan dicocokkan dengan Client Decision Register, Business Workflows, Product Feature Scope, serta Operations/Crew schema boundary. Tidak ditemukan konflik; audit register diperbarui dari cross-audit parsial menjadi audit penuh. Hitungan menjadi 20 audit penuh dan 41 cross-audit parsial dari 61 dokumen isi.
### Final sweep batch 1 — Identity acceptance traceability — 12 Desember 2026

- Ditemukan bahwa IAM-001..005 dan IAM-006..008 merujuk rentang acceptance yang belum dijabarkan sebagai skenario bernomor pada Backend Testing Specification. Ini merupakan gap dokumentasi traceability, bukan kegagalan runtime.
- Ditambahkan skenario eksplisit IAM-LOGIN-001..006, IAM-MFA-LOGIN-001..008, IAM-MFA-RECOVERY-001..006, IAM-SESSION-LOGOUT-001..003, IAM-ME-001..004, dan IAM-MFA-LIFECYCLE-001..012. Traceability IAM diperjelas tanpa menyatakan bahwa semua skenario tersebut telah dieksekusi.
- Pemeriksaan teks pada branch memastikan seluruh ID baru hadir tepat sekali dan tidak ada duplicate explicit acceptance ID di Backend Testing Specification. Ini hanya validasi struktur dokumen; CI dan runtime evidence tetap terpisah.
- Status backend-data-traceability.md dan backend-testing-specification.md tetap Cross-audit parsial sampai seluruh use case dan evidence aktual direkonsiliasi; tidak ada promosi audit penuh dari satu batch.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, frontend, atau executable tests.
### Final sweep batch 2 — Booking, Private Trip, Scheduling, Payment — 12 Desember 2026

- Cross-check Data Traceability terhadap Backend Testing Specification menemukan acceptance families yang direferensikan tetapi belum memiliki skenario bernomor eksplisit: Open Trip context, participant checkout/NIK, Booker access grant, Private Trip request/access/offer, cancellation, public availability, operator cancellation, PaymentObligation, dan generic manual PaymentSubmission/Verification.
- Ditambahkan 122 acceptance scenarios eksplisit untuk families tersebut. Generic manual-payment cases tetap dibatasi untuk instalasi yang mengaktifkannya dan dinyatakan nonaktif pada NUN V1 Midtrans; tidak ada customer payment-proof upload pada NUN.
- Data Traceability diselaraskan agar membedakan acceptance specification yang tersedia dari schema/migration/runtime yang masih belum tersedia di main.
- Acceptance scenario bukan executable test evidence. Tidak ada klaim bahwa runtime behavior telah diuji atau implementasi telah tersedia.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, frontend, atau worker.

### Final sweep batch 3 — CMS, Team Directory, Catalog, Media — 12 Desember 2026

- Cross-audit API contracts, CMS runtime specification, Team Guide Profile specification, Catalog use cases, Authorization Matrix, SG-008, frontend integration, Data Traceability, and Backend Testing Specification.
- Permission cross-check: all 42 distinct `cms.*`, `catalog.*`, and `pricing.*` permission identifiers referenced by the API contract are represented in Backend Authorization Matrix. This is identifier coverage only; endpoint-level negative authorization execution remains outstanding.
- Existing CMS template/revision/publication/site/navigation/SEO/media IDs were defined in the CMS runtime specification but not explicit in the central Backend Testing Specification. Added them to the central acceptance catalogue and reconciled CMS-TEAM family.
- Added 73 explicit acceptance scenarios: CMS-TPL (3), CMS-REV (3), CMS-PUB (6), CMS-SITE (6), CMS-NAV (1), CMS-SEO (1), CMS-MEDIA (8), CMS-TEAM (25), CAT-PUBLISH (12), CAT-MEDIA (8).
- Data Traceability now distinguishes explicit acceptance specification from runtime/schema readiness. TeamMemberProfile remains target additive; catalog/CMS/media runtime, migration latches, provider/scanner, target data preflight, and integration execution remain open.
- No runtime, Prisma, migration SQL, database, frontend, or worker changes. No document is promoted to full audit by this batch.

### Final sweep batch 4 — Operations, Departure History, Restricted Evidence — 12 Desember 2026

- Cross-audit Operations API, operational model, manifest/history contracts, Crew/roster boundaries, Authorization Matrix, privacy/evidence API, Legal Hold/Retention, Data Traceability, and Backend Testing Specification.
- Found missing central explicit scenarios for OPS-MANIFEST-001..014 and OPS-HISTORY-001..010; later ranges 015..017 already existed. Added the missing 24 scenarios. All referenced OPS-MANIFEST-001..017 and OPS-HISTORY-001..017 are now explicit in the central test specification.
- Added 12 EVD-ACCESS-001..012 acceptance scenarios for generic optional Restricted Evidence. The tests explicitly preserve NUN V1's disabled capability and NIK-only/no-KTP-upload checkout boundary.
- Existing SG003-OPS, SG004-ROSTER, CREW-PROFILE, OPS-EXEC, INT-OUTBOX, SEC-WORKLOAD, and TENANT-ISOLATION acceptance coverage was checked; these identifiers already exist in the central specification (some are represented as tables rather than bold list entries).
- Manifest remains registration-only: no attendance/check-in, no actual-departure claim, and no full identity in projection. Departure History remains Admin-finalized append-only snapshots, not an attendance workflow.
- No runtime, Prisma, migration SQL, database, frontend, or worker changes; no audit-full promotion. Worker/runtime/deployment evidence remains outstanding.

### Acceptance reference reconciliation — identity policy and checkout context — 12 Desember 2026

- A repository-wide expansion of Data Traceability test ranges found six remaining references not yet explicit in the central Backend Testing Specification: BKG-OPEN-014 and IDENTITY-POLICY-004..008.
- Added the six scenarios based on the API checkout-context contract and the generic identity-policy/schema reconciliation. Existing policy decisions remain unchanged: NUN V1 requires typed 16-digit NIK and registered address, with no KTP upload or Restricted Evidence intake; generic installations may configure another document policy without universal KTP-specific constraints.
- Data Traceability now marks the eight IDENTITY-POLICY scenarios as explicit acceptance specification while keeping generic policy persistence/migration/runtime open.
- No runtime, Prisma, migration SQL, database, frontend, or worker changes.

### Final sweep batch 5 — Finance proof access, reconciliation, export, Outbox traceability — 12 Desember 2026

- Cross-audited Operations/Finance API, Finance reconciliation audit, Transaction Specification §§17–23, Authorization Matrix, Integration Contracts, operational readiness, Data Traceability, and Backend Testing Specification.
- Finance API permission identifiers were compared with the Authorization Matrix: every actual `finance.*`, `outbox.*`, and `notification.*` permission is present. Versioned internal event names are not permissions and remain worker-only; no archive/delete permission or endpoint is introduced.
- Found stale traceability ranges: FIN-EXPENSE omitted 011; FIN-REPORT stopped at 012 although export-job tests continue through 018; INT-OUTBOX omitted 015..018; Finance archive/retention tests were only partially referenced. Updated Data Traceability to cover FIN-EXPENSE-001..011, FIN-REPORT-001..018, INT-OUTBOX-001..018, and RETENTION-MEDIA-003..009.
- Tightened FIN-EXPENSE-010 and FIN-AUTH-008 so Expense attachment binary access explicitly requires fresh MFA step-up, exact Expense scope, purpose/reason, and AuditEvent, including VOIDED Expense while retained. This aligns test acceptance with the API and Authorization Matrix.
- Reconciliation contract and tests remain aligned on four canonical typed sources, full append-only reversal, permanent statement-line identity, net source ceiling, and workload-only import provenance. Finance export tests cover requester-only access, fencing, REPEATABLE READ snapshot, expiry race, and partial-artifact cleanup.
- Outbox acceptance coverage now traces all 18 table-defined scenarios, including lease reclaim/stale fencing, retry/dead-letter, ambiguous provider outcome, and guarded replay. Media cleanup/archive stages remain separate internal worker commands with opaque payloads and fail-closed Legal Hold/source-map checks.
- Runtime/schema/migration/provider/worker/restore execution evidence remains outstanding. No implementation files changed and no audit document promoted to full; inventory remains 20 full / 41 partial pending global reconciliation.

### Final sweep batch 5 follow-up — Finance source and schema target consistency — 12 Desember 2026

- Cross-document search found two stale statements outside the initial Finance traceability set. Backend Module Implementation Blueprint still listed only three canonical reconciliation sources and omitted VERIFIED RefundPayoutException from Finance read ownership/use case/invariant. It now names all four canonical sources consistently with API, Use Case Catalog, Transaction Specification, DDL, and Finance audit.
- Schema Gap Resolution Blueprint still named the obsolete target column `media_asset_upload_intents.payment_exception_id`. It now uses `payment_exception_return_payout_attempt_id`, binds REFUND_PROOF to the exact PaymentExceptionReturnPayoutAttempt owned by the exception, and states that financial-claim validation occurs at RETURN_FUNDS attempt finalization (not a purpose-association trigger).
- No schema/runtime/migration changed. This is a documentation consistency correction only; target migration remains absent from main.


### Final sweep batch 6 — Deployment/readiness source-of-truth reconciliation — 12 Desember 2026

- Updated Implementation Readiness Matrix with final sweep status, exact main CI evidence, repository-wide acceptance-reference reconciliation, permission identifier reconciliation, and remaining deployment gates.
- Reconfirmed directly against `main` after PR #82, #83, #84, #85, #87, #88, dan #91 that Prisma baseline remains 100 models/tables, 876 scalar columns, and 8 migration directories; these batches changed documentation only.
- Main CI #2168 SUCCESS on exact commit b6b52df97ed6502106a9766969ddf891066bbaf0; the run covers clean PostgreSQL 18.7 migration/catalog assertions, Prisma validation/generation, lint, typecheck, tests, and build. It does not prove populated-client upgrade, runtime, provider integration, production secrets, storage, backup/restore, or E2E readiness.
- Cross-reference validation now covers 760 individual test references across 88 Data Traceability table rows, all present in Backend Testing Specification; central spec has 657 explicit acceptance IDs without duplicates. All 116 permission identifiers in the three detailed API contracts are represented in Authorization Matrix. These are documentation structure checks, not executed test/authorization evidence.
- Audit inventory remains 61 substantive documents: 23 full audits, 38 partial cross-audits, 0 unchecked. Backend System Architecture and Domain Model/Data Ownership are full-audited. Backend System Architecture was promoted to full audit after its separate content/link/source review; no Docs-First global sign-off is granted.
- No runtime, Prisma, migration SQL, database, frontend, worker, provider adapter, or deployment configuration changed.

### Audit penuh — Backend System Architecture — 12 Desember 2026

- Seluruh 146 baris `architecture/backend-system-architecture.md` diperiksa terhadap Domain Ownership, Logical Schema, Data Dictionary, DDL, Transaction Specifications, Backend Module Blueprint, Operational Model V1, Deployment/Data Isolation, Public/Admin/Finance Architecture, dan Implementation Readiness Matrix.
- Domain ownership dan cross-domain rules konsisten: Payment memiliki kewajiban/fakta pembayaran; Booking mengorkestrasi perubahan; Scheduling mengelola kapasitas; Finance read-only terhadap fakta sumber; CrewProfile/TeamMemberProfile/DepartureCrewRosterEntry tetap terpisah; NUN V1 tidak memiliki attendance atau PRE_TRIP readiness workflow.
- Peta runtime cocok dengan source `main`: hanya Health dan Identity/Access berada pada `apps/api/src/modules`; database package berada pada `packages/database`; modul bisnis lainnya masih desain. Database-per-client, origin/cookie boundary, dan no shared-database tenancy cocok dengan Deployment/Data Isolation.
- Seluruh 10 relative links diverifikasi resolve ke dokumen yang ada. Header stale yang menyebut PR #81 masih Draft/unmerged diperbarui: PR #81 sudah merged, dan baseline main kini merujuk CI #2168 pada exact commit `b6b52df97ed6502106a9766969ddf891066bbaf0`.
- Dokumen dipromosikan dari cross-audit parsial menjadi audit penuh. Inventaris menjadi 61 dokumen substantif: 21 audit penuh, 40 cross-audit parsial, 0 belum diperiksa. Ini bukan Docs-First global sign-off.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, frontend, atau worker.

### Audit penuh — Domain Model and Data Ownership — 12 Desember 2026

- Seluruh 297 baris `domain/domain-model-and-data-ownership.md` ditinjau untuk ownership, entity catalog, relasi, data sensitivity, aturan PostgreSQL, keputusan bisnis, dan acceptance criteria.
- Ditemukan entity/relationship yang tertinggal dari kontrak terbaru: PaymentExceptionReturnPayoutAttempt, RefundPayoutException, FinanceReportExportJob, FinanceEvidenceArchive, dan FinanceEvidenceArchiveSource. Semuanya ditambahkan sebagai target additive yang eksplisit, bukan diklaim sudah ada di Prisma/main.
- PaymentExceptionResolution RETURN_FUNDS kini mengikat exact successful PaymentExceptionReturnPayoutAttempt; proof REFUND_PROOF harus terikat ke attempt yang sama. RefundPayoutAttempt EXTERNAL_DUPLICATE hanya terkait RefundPayoutException VERIFIED, bukan RefundPayout canonical.
- Finance ReconciliationRecord kini menyebut empat typed canonical sources: PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, dan finalized PaymentExceptionResolution RETURN_FUNDS. Report export artifact tetap terpisah dari MediaAsset/Finance proof archive.
- Seluruh tiga relative links diverifikasi resolve. Cross-check dilakukan terhadap Logical Schema, Data Dictionary, DDL, Transaction Specifications, Booking/Payment API, Operations/Finance API, Finance audit, dan keputusan NUN.
- Dokumen dipromosikan dari cross-audit parsial menjadi audit penuh. Inventaris menjadi 61 dokumen substantif: 22 audit penuh, 39 cross-audit parsial, 0 belum diperiksa. Docs-First global sign-off tetap belum diberikan.
- Tidak ada perubahan Prisma, migration SQL, database, runtime, frontend, atau worker.

### Audit penuh — Status and Lifecycle Catalog — 12 Desember 2026

- Seluruh 346 baris `domain/status-lifecycle-catalog.md` ditinjau terhadap model domain, Logical Schema, Data Dictionary, DDL, Transaction Specifications, API contracts, SG-008 Media Runtime, CMS Runtime, dan keputusan NUN.
- Menambahkan lifecycle CapacityAllocation ACTIVE→RELEASED; MediaAssetUploadIntent AUTHORIZED/UPLOADED/CLAIMED/EXPIRED/REVOKED/DELETING/DELETED dengan UPLOADED expiry tidak otomatis membatalkan objek dan owner revoke diperlukan; MediaAsset public-delivery block serta irreversible storage-delete latches.
- Menambahkan state FinanceReportExportJob dan FinanceEvidenceArchive; FinanceEvidenceArchiveSource immutable. ReconciliationRecord kini memiliki empat typed sources dan net unreversed source ceiling.
- Memindahkan lifecycle RefundPayoutException ke konteks Payment-owned; memperjelas EXTERNAL_DUPLICATE, exact attempt binding, PaymentExceptionReturnPayoutAttempt proof, dan RETURN_FUNDS finalization.
- Satu relative link diverifikasi valid. Lifecycle target additive ditandai sebagai desain dan tidak diklaim sudah ada pada Prisma/main.
- Dokumen dipromosikan dari cross-audit parsial menjadi audit penuh. Inventaris menjadi 61 dokumen substantif: 23 audit penuh, 38 cross-audit parsial, 0 belum diperiksa. Docs-First global sign-off tetap pending.
- Tidak ada perubahan runtime, Prisma, migration SQL, database, frontend, atau worker.


### Final sweep batch 7 — Booking/Payment API contract and route traceability — 12 Desember 2026

- Full content audit completed for `api/api-contracts-booking-payment-v1.md` against API V1 summary, Backend Authorization Matrix, Data Traceability, Backend Testing Specification, Use Case Catalog, and Transaction Specifications.
- All 49 detailed method/path entries are unique; no duplicate method/path was found. All 24 permission identifiers referenced by the detail contract exist in the Authorization Matrix.
- Every one of the 49 route paths is represented in Data Traceability. Corrected missing explicit paths for Booking summary/payment instructions, Private Trip offer admin/decline routes, cancellation request create/list/review, PaymentObligation read, PaymentException attempt outcomes, Refund create/decision/payout/proof, and payout-exception proof/verification.
- Reconciled Admin mutation idempotency against API summary `Wajib`; added explicit `Idempotency-Key` to the detail contract where previously omitted (Private Trip offer create/update/send, cancellation create/review, allocation adjustment, PaymentException receipt application, Refund creation, payout-attempt creation/completion). Existing required keys retained elsewhere.
- Acceptance families for cancellation `BKG-CANCEL-001..018`, obligation `PAY-OBLIGATION-001..008`, participant balances, Midtrans, PaymentException, and Refund were checked against the testing specification; global 760/88-row reference reconciliation remains the broader identifier-presence check, not execution evidence.
- All five relative Markdown links in the detailed API contract resolve to existing repository paths. API contract promoted from cross-audit partial to full audit. Inventory now 61 unique substantive documents: 24 full, 37 partial, 0 unchecked. No Docs-First global sign-off.
- PR #92 merged as docs-only with CI #2180 SUCCESS on exact head; main CI #2181 SUCCESS on merge commit `74b1f80b7c27d9f6bf045af1f4c7a7261c7dc53f`. Main Prisma baseline remains unchanged: 100 models/tables, 876 scalar columns, 8 migrations.
- Documentation-only. No runtime, Prisma, migration SQL, database, frontend, provider adapter, or worker changed.


### Finance Expense attachment step-up contract reconciliation — 12 Desember 2026

- FIN-EXPENSE-010 and FIN-AUTH-008 already require fresh MFA step-up, exact Expense scope, purpose/reason, and AuditEvent for Expense attachment binary reads, including retained VOIDED Expense. Finance archive proof-read narrative and the Authorization Matrix's general binary-read rule also require fresh MFA.
- Cross-audit found the detailed Expense endpoint table, Expense attachment lifecycle paragraph, Authorization Matrix permission row, API V1 proof-read summary, and FIN-002..003 Data Traceability row did not all state the requirement explicitly. Updated those summaries/rows to match the established source-specific proof-read contract; no new permission or endpoint was introduced.
- Expense metadata read remains separate from binary read. VOIDED Expense does not expose or reassign attachment; retained attachment access remains exact-source scoped, short-lived/private, MFA stepped-up, reasoned, and audited.
- Existing FIN-EXPENSE-010 and FIN-AUTH-008 acceptance IDs remain the test references. No runtime, Prisma, migration SQL, database, frontend, or worker changes.


### Cross-audit batch 8 — Finance proof access and idempotency contract alignment — 12 Desember 2026

- Expense attachment binary read contract was reconciled across the detailed Operations/Finance API, API V1 proof-read summary, Authorization Matrix, Data Traceability, Transaction Specifications, and existing acceptance scenarios FIN-EXPENSE-010 / FIN-AUTH-008. Fresh MFA step-up, exact Expense scope, purpose/reason, and AuditEvent are explicit; metadata read remains separate and VOIDED Expense does not broaden access.
- Transaction Specifications §3.2 now clarifies its listed idempotent operations are core examples, not an exhaustive allowlist: every Admin mutation marked Wajib in API summary/domain contract follows §3.1 key semantics; worker/Outbox consumers retain deterministic deduplication and domain revalidation.
- No new permission, endpoint, acceptance ID, or business decision. No runtime, Prisma, migration SQL, database, frontend, provider adapter, or worker changed. Operations/Finance API and Transaction Specifications remain cross-audit partial pending full route/transaction/lock review.

- Main CI #2183 SUCCESS on merge commit `fa6d4bf7b17603141cfbddb54191ed79e6a767ba` after PR #93; Prisma baseline remains 100 models/tables, 876 scalar columns, 8 migration directories.


### Operations/Finance route and idempotency cross-audit — 12 Desember 2026

- Detailed Operations/Finance/Outbox API contains 64 unique method/path routes with no duplicate method/path. All 64 route paths are now explicitly represented in Backend Data Traceability; previously broad/omitted mappings for checklist, notes, crew deactivation/roster, history-by-ID, Expense/categories, Finance reports, Outbox detail, AuditEvent, Restricted Evidence, Legal Hold, and Retention Policy were expanded.
- All 47 permission identifiers referenced by this API document are present in Backend Authorization Matrix. OPS/FIN/INT/API-EDGE traceability rows contain 250 expanded acceptance references; every reference is present in Backend Testing Specification.
- API summary Wajib cross-check found 28 Wajib mutation routes in this detailed Operations/Finance contract; ten detail rows lacked explicit `Idempotency-Key` despite the summary/global rule. Added the key to checklist template create, checklist record update, Expense category create, Restricted Evidence access/disclosure, Legal Hold create/close, and Retention Policy create/approve/retire. All 28 now explicitly show the key.
- Finance Expense binary read was aligned to FIN-EXPENSE-010/FIN-AUTH-008: fresh MFA step-up, exact Expense scope, purpose/reason, and AuditEvent. No new permission or endpoint.
- This remains a cross-audit, not full audit: complete route DTO/response/error semantics, provider/workload deployment, migration/runtime and executable evidence remain to be reviewed. Inventory unchanged at 61 unique substantive docs: 24 full, 37 partial, 0 unchecked. No Docs-First global sign-off.

### API requirements and NUN V1 payment-channel consistency — 12 Desember 2026

- `api-and-integration-requirements.md` public website consumer row now reflects Midtrans payment/status checking and no longer implies customer payment-proof upload. This matches the API V1 summary and Booking/Payment contract: customer proof upload is disabled for NUN V1; manual payment evidence is a generic installation extension only.
- Duplicate PaymentException receipt requirement bullets were consolidated into one authoritative statement; no business rule changed.
- The requirements document remains cross-audit partial because machine-readable OpenAPI, consumer contract, and complete route/DTO/error audit are still outstanding. No audit-full promotion.
- Documentation-only; no runtime, schema, migration, frontend, or executable tests changed.


### Final sweep — heading hierarchy and navigation reconciliation — 12 Desember 2026

- `domain/transaction-specifications.md`: reordered subsections 2.5 (timeouts/retry) and 2.6 (Finance-specific locks/report snapshots) into numeric sequence without changing rules.
- `api/api-contracts-operations-finance-outbox-v1.md`: corrected duplicate 8.2 numbering; privacy fulfillment is 8.3 and Legal Hold/retention is 8.4. Finance attachment binary-read and MediaAsset Outbox contracts, previously appended under unrelated section numbers, are now top-level sections 12 and 13.
- `implementation/backend-module-integration-contracts.md`: appended MediaAsset lifecycle integration contract is now section 12 with 12.1–12.4 subsections, after existing sections 1–11.
- Audit Register records the structural corrections while retaining cross-audit partial status; no document is promoted to full by heading cleanup.
- No API semantics, permission, schema, migration, runtime, frontend, or executable test changed.


### DDL readiness baseline refresh — 12 Desember 2026

- Updated `ddl-readiness-and-open-decisions.md` to the current `main` baseline: 100 Prisma models/tables, 876 scalar columns, eight migrations, and Main CI #2194 SUCCESS on exact commit `560b31b2ab390597d0169494120773dc46c073e7`.
- Corrected stale wording that placed RetentionSubject/RetentionAssignment target design on an old docs-first branch; the target design is now documented on `main`, but Prisma persistence/migration/runtime are still absent.
- PR #94–#95 changed documentation only; no schema/migration/runtime status was inferred from those merges. Production deployment, populated-target upgrade, provider version proof, secrets/key recovery, and restore drill remain open.
- This is a targeted cross-audit/status refresh, not a full audit promotion or Docs-First global sign-off.


### Readiness source-of-truth sync after PR #96 — 12 Desember 2026

- Implementation Readiness Matrix, Prisma Schema Implementation Status, Backend System Architecture, and DDL Readiness now reference exact `main` commit `29e147fc8b8df010d06971f85ad6b7c1fbe56090` and Main CI #2196 SUCCESS.
- PR #94–#96 were documentation-only; Prisma remains 100 models/tables, 876 scalar columns, and eight migrations. No target design has been counted as implemented persistence.
- Audit inventory remains 61 substantive documents: 24 full, 37 partial, 0 unchecked. No audit promotion or Docs-First global sign-off is granted by this status synchronization.


### Schema/DDL audit precision and current-source verification — 12 Desember 2026

- Corrected SG-008 terminology: nine baseline MediaAsset association/reference paths are not nine purpose-association triggers. Five paths use purpose-association triggers; the baseline has 13 SG-008 enforcement triggers across purpose-association, lifecycle/immutability/visibility, financial-claim, and deferred integrity/claimed-source families. Team Directory adds the tenth association/reference path and sixth purpose-association trigger.
- Corrected the stale §12 statement about unresolved RefundPayoutException ownership; §13 already resolves it as Payment-owned, distinct from PAY-EXCEPTION-001.
- Directly inspected Prisma schema, all eight migration SQL files, catalog assertions, and target schema/DDL docs. Exact baseline objects and target absences are recorded in §14; all three relative links resolve.
- Updated the audit's current-main evidence to CI #2198 on exact commit `15155a3cabe83741a1c7f0a9d090828ea1918155`. No schema/migration/runtime changed. The document remains cross-audit partial because populated production data/catalog, provider storage/versioning, and full runtime/restore evidence remain unverified.

- Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4` setelah PR #98; PR #98 memperbaiki taksonomi SG-008 dan RefundPayoutException ownership tanpa perubahan Prisma/migration. Audit inventory tetap 61 dokumen: 24 full / 37 partial / 0 unchecked.

- Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4` setelah PR #98. Logical Schema/Data Dictionary/DDL Design/Schema Gap Blueprint disinkronkan ke baseline tersebut; Data Dictionary archive CHECK/nullability wording disamakan dengan DDL. Tidak ada perubahan schema/migration; audit inventory tetap 61 dokumen: 24 full / 37 partial / 0 unchecked.

- Retention policy baseline was verified directly in migration SQL: `retention_days` accepts NULL or >=0; ACTIVE approval requires non-null legacy days, basis and approver. Logical Schema, Data Dictionary, and DDL now distinguish that current constraint from the future canonical duration migration; zero/null/invalid active rows remain quarantine/no-action.


### Retention worker lease and lock-order clarification — 12 Desember 2026

- RetentionAssignment lease claim is now explicitly a separate short transaction: `FOR UPDATE SKIP LOCKED`, increment monotonic `attempt_count` fencing generation, set per-claim `lease_owner` and DB-time `lease_until`, then commit/release assignment row lock.
- The execution transaction starts after claim commit and acquires RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset (when applicable). State/progress changes use conditional fenced updates against the exact lease tuple; stale workers cannot commit or increment counters.
- RETENTION-WORKER-011 and Data Traceability INT-005..007/SEC-001..005 now state the lease/lock-order acceptance explicitly. No new endpoint or permission is introduced; retention processing remains workload-only.
- This closes a documentation ambiguity, not an implementation gap: schema/migration, worker, concurrency tests, and restore evidence remain open. Audit inventory remains 61 documents: 24 full / 37 partial / 0 unchecked.


### CMS/Catalog/Scheduling exact route traceability — 12 Desember 2026

- Replaced broad `/admin/cms/*` and `/admin/catalog/*` wildcards with explicit method/path inventory grouped by the owning use-case rows (CMS pages/site/navigation/FAQ/public read, media/gallery, Team Directory, Catalog destinations/categories/products/relations, pricing, and Scheduling).
- The traceability map now names the exact public and Admin paths while preserving the existing use-case IDs, permission scope, and acceptance-test references; this is route inventory reconciliation, not evidence that handlers/runtime exist.
- Audit inventory remains 61 substantive documents: 24 full / 37 partial / 0 unchecked. CMS/Catalog API and Data Traceability remain cross-audit partial until response/error semantics, all permission and negative cases, and runtime evidence are fully reconciled.


### CMS/Catalog/Scheduling API error-code acceptance mapping — 12 Desember 2026

- API error table now maps active 409/422 domain codes to explicit Backend Testing Specification scenarios, including revision, template/schema, media publication, package/MeetingPoint/itinerary/pricing, departure/capacity/reschedule, and operator-cancellation resolution outcomes.
- Generic `IDEMPOTENCY_CONFLICT` is mapped to existing replay tests. `RESOURCE_ALREADY_REFERENCED` is retained as RESERVED only; no current CMS/Catalog/Pricing/Scheduling V1 route emits it, so it must not be returned until a concrete hard-delete/archive route and test are specified.
- This closes code-to-test naming gaps, not full response-schema or runtime verification. Audit inventory remains 61 documents: 24 full / 37 partial / 0 unchecked.


### CMS/Catalog/Pricing/Scheduling permission negative-test coverage — 12 Desember 2026

- Added 14 explicit permission-family acceptance scenarios across CMS pages/site/navigation/FAQ/media/gallery/Team Directory, Catalog destination/category/product/media/itinerary, Pricing package/MeetingPoint/AddOn, and Scheduling departure/meeting-point/cancellation.
- The scenarios test exact permission separation, read-vs-manage boundaries, action-specific capabilities, default deny, installation/resource scope, and sensitive MakeMediaPublic/cancellation controls. All 47 permission identifiers are represented; Outbox event types remain non-permission events.
- Data Traceability links each scenario group to its owning use-case rows. This does not prove every possible role/permission/resource combination or runtime guard has been executed; audit inventory remains 61 docs: 24 full / 37 partial / 0 unchecked.


### Docs-First readiness dashboard sync after PR #103 — 12 Desember 2026

- README and Implementation Readiness Matrix now reference Main CI #2216 SUCCESS on exact `main` commit `0f7e9038c622ac7e9586b0c9d807d142eb69823e`.
- Data Traceability remains 88 rows with 776 individual test references; Backend Testing Specification contains 673 unique explicit acceptance IDs. All 116 permission identifiers across three detailed API contracts match Authorization Matrix.
- CMS/Catalog/Pricing/Scheduling route/error/permission cross-audit now has 95/95 route mentions, 47/47 permission IDs, 19 active error-code mappings, and 14 permission-family acceptance scenarios. These are specification/traceability checks, not executable test evidence.
- Audit inventory remains 61 substantive documents: 24 full / 37 partial / 0 unchecked. Docs-First global sign-off remains pending; no implementation readiness is inferred.


### CMS media Outbox event-name reconciliation — 12 Desember 2026

- Cross-audit API CMS/Catalog, CMS Runtime, Backend Module Integration, and MEDIA-PUBLIC-003 found a naming/registration drift: CMS Runtime used `media.asset.orphan_cleanup_requested.v1` (underscore) while the canonical event in Module Integration and SG-008 is `media.asset.orphan_cleanup.requested.v1` (dot-separated). CMS Runtime now uses the canonical name.
- The API contract and MEDIA-PUBLIC-003 already required `media.asset.public_delivery_approved.v1` on atomic MakeMediaPublic approval, but the CMS Runtime and Module Integration event inventories omitted it. Both inventories now include the exact event and producer commit boundary.
- Existing MEDIA-PUBLIC-003, CMS-MEDIA-008, and CAT-MEDIA-007 acceptance contracts already assert atomic AuditEvent + Outbox behavior; no duplicate acceptance ID was introduced. No runtime or executable test changed.
- CMS/Catalog API, CMS Runtime, and Module Integration remain cross-audit partial pending full route/DTO/response/error, integration, runtime, and deployment evidence.


### CMS Runtime media test-ID semantic reconciliation — 12 Desember 2026

- A semantic comparison found that the CMS Runtime test matrix reused `CMS-MEDIA-001..008` with scenario meanings different from the canonical Backend Testing Specification section 8A. This was not a missing-ID problem: it was a duplicate-identifier/incorrect-scenario mapping.
- Rewrote the CMS Runtime media matrix so each `CMS-MEDIA-001..008` scenario matches the canonical section 8A definition, including server-assigned purpose/visibility, pinned upload completion, scanner workload authentication, public-delivery gates, cross-purpose isolation, historical revision immutability, deletion-latch enforcement, and atomic MakeMediaPublic approval.
- Added references in the runtime matrix to existing shared `MEDIA-PUBLIC-001..006` and Catalog `CAT-MEDIA-007..008` acceptance scenarios. Replaced four runtime-only Team Directory preview/cache aliases with canonical `CMS-TEAM-021` and `CMS-TEAM-025`.
- The CMS Runtime test matrix now has 34 IDs; all 34 exist in Backend Testing Specification and none is duplicated in the runtime matrix. No new acceptance ID was created.
- Data Traceability records one-to-one semantic alignment rather than mere identifier presence. CMS Runtime and Data Traceability remain cross-audit partial; no audit-full promotion or Docs-First sign-off.


### Main baseline refresh after PR #105 — 12 Desember 2026

- PR #105 merged as documentation-only. Main CI #2221 SUCCESS on exact commit `cff5c779491ece6aa18a09da7f22a7b70308bb53`.
- README and Implementation Readiness now point to the post-merge main baseline. PR #105 changed Outbox event inventories and status documentation only; Prisma schema, migration SQL, runtime, and database remain unchanged.
- Audit inventory remains 61 substantive documents: 24 full / 37 partial / 0 unchecked. Docs-First global sign-off remains pending.


### CMS/Media module ownership reconciliation — 12 Desember 2026

- Cross-audit found that CMS Runtime and the module blueprint described MediaAssetRepository, MediaStoragePort, scanner, and delivery as nested/owned by CMS, while Backend Module Integration §12.1 establishes Media as the owner of MediaAsset, MediaAssetUploadIntent, storage lifecycle, object-version pinning, and storage adapter boundary.
- Updated CMS Runtime module tree and responsibilities to separate shared MediaModule from CmsModule. Media owns persistence, intent lifecycle, storage, scanner, delivery, and MakeMediaPublic approval; CMS owns content/revision associations and route-level permission orchestration through typed Media ports. CMS must not write MediaAsset lifecycle columns or access storage SDK.
- Updated Backend Module Implementation Blueprint and Backend System Architecture target module map to reflect the same ownership boundary. Catalog, Payment, Refund, and Finance consume the same typed Media ports while retaining their own aggregate/source associations.
- No Prisma/runtime code changed. CMS Runtime, Module Blueprint, and broader Media runtime remain cross-audit partial pending full API, implementation, deployment, and provider evidence; no Docs-First sign-off.

- Follow-up clarified the same ownership boundary in Domain Model and Data Ownership: MediaModule owns MediaAsset/UploadIntent and storage lifecycle; CMS owns only content/revision associations, while other domains retain their own source relations.

- Blueprint status map and Domain Model ownership table now list CMS and Media as separate domains, with runtime status and ownership responsibilities stated independently.


### Team Directory content-source and public response composition — 12 Desember 2026

- Resolved the ambiguity between the Team Directory editorial page and its profile collection without adding a new aggregate/table or duplicating editorial fields in the profile-list API.
- The directory page is a code-owned CMS Page template `TEAM_DIRECTORY`. Its published PageRevision owns `title`, optional `intro`, and optional editorial `teamSummary` (`totalMembers`, `totalTrips`, `averageRating`). These values are Admin-authored and are never recalculated from Booking/Departure/Review.
- `GET /public/pages/{teamDirectorySlug}` serves the published TEAM_DIRECTORY page snapshot. `GET /public/team-members` serves ACTIVE/published profile cards and pagination only. Frontend composes the two published sources; profile edits do not mutate page snapshots or silently update editorial statistics.
- Admin edits directory editorial content through existing CMS Page endpoints and profile cards through existing TeamMemberProfile endpoints. No new API endpoint, Prisma model, or migration is required.
- Added CMS-TEAM-026 and linked it from CMS Page traceability. CMS Runtime, Team Profile, API detail, Backend Testing, and Data Traceability now share the same contract. Audit status remains unchanged; no Docs-First sign-off.

- TEAM_DIRECTORY PageRevision field schema and CMS-TEAM-026 are now reflected in CMS Runtime, Team Guide Profile, API detail, Backend Testing, and Data Traceability; the directory editorial source is no longer left as an unresolved SiteConfiguration-vs-page choice.

- API summary `GET /public/team-members` response was aligned with the detailed CMS/Catalog contract and Team Guide spec: cards/pagination only; Team Directory editorial content is served by the published TEAM_DIRECTORY PageRevision.

- Data Traceability CMS media row now names MediaModule as the owner of MediaAsset persistence, upload-intent lifecycle, storage/scanner/delivery, while CMS retains route orchestration and revision associations. The Team Directory page/profile source test is linked under the CMS Page owner row.

- Frontend integration now composes `/team` from the published TEAM_DIRECTORY CMS Page and the separate TeamMemberProfile list; acceptance criteria prohibit deriving editorial statistics from transactions or coupling the two cache lifecycles.


### Public CMS response DTO projection — 12 Desember 2026

- Added field-level public DTO allowlists for PublicSiteResponse, PublicPageResponse, PublicMediaRef, PublicTeamMemberCard, and PublicTeamMemberDetail. All use the standard data/meta envelope and page/pageSize pagination; no Prisma model serialization.
- PublicMediaRef exposes only an opaque MediaDeliveryService URL/reference plus usageRole/altText/caption. Storage key, object version, provider object ID, archive locator, raw bucket URL, and private/draft/PII fields are excluded.
- Added CMS-PUB-007 and mapped it to CMS-010/Data Traceability and CMS Runtime. Public CMS DTO coverage is now explicit; Admin/Catalog/Scheduling OpenAPI DTOs and complete integration tests remain open, so the API detail document remains cross-audit partial.


### Public CMS DTO allowlist and frontend projection — 12 Desember 2026

- Added public response projections for Site, Page, Media, and Team. They use the standard data/meta envelope; collection pagination is page/pageSize/totalItems/totalPages/requestId.
- PublicMediaRef exposes only delivery URL/reference, usageRole, altText, and caption. Public response projections exclude storage keys, object versions, provider IDs, archive locators, draft/private fields, and PII.
- CMS-PUB-007 covers the public DTO allowlist and is mapped to CMS Runtime and CMS-010 Data Traceability. Frontend Team/Directory integration now consumes the same field and pagination contract.
- This closes public CMS projection documentation only. Full Admin/Catalog/Pricing/Scheduling DTOs, machine-readable OpenAPI, and integration tests remain open; API contract audit remains partial.


### Retention/Finance schema cross-audit and current main sync — 12 Desember 2026

- Compared Logical Schema, Data Dictionary, DDL Design, Transaction Specifications, Schema Gap Resolution Blueprint, and DDL Readiness across RetentionSubject/Assignment, DataRetentionPolicy migration, typed Legal Hold mapping, Finance archive generations, complete typed source mapping, lock order, Outbox phases, and migration dependencies. No semantic conflict was found in the reviewed scope; all six documents remain cross-audit partial because the full 100-table/field/DDL review and executable/populated-target evidence are not complete.
- Source comparison from post-PR #98 baseline `d675549aaffba592c9bc03fd79923d2fa11698a4` to current `main` `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2` reports nine commits ahead, zero behind, with changes limited to documentation paths. Prisma/schema/migration/runtime did not change in this interval.
- Main CI #2242 SUCCESS on exact commit `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`; baseline remains 100 models/tables, 876 scalar columns, and eight migrations. Inventory remains 61 substantive documents: 24 full, 37 partial, 0 unchecked. No Docs-First global sign-off or implementation authorization is granted.

- Data Dictionary baseline inventory correction: added missing `refund_policies` definition (present in Prisma/main) and explicitly labeled absent target-only Booking/Payment/Finance/SG-004 tables; no Prisma/schema/migration change. Full 100-table field/constraint audit remains open.

- Field inventory follow-up: three target column groups (`expenses` void metadata, `finance_adjustments` reversal/idempotency, and `audit_events` actor_type/actor_reference) are absent from Prisma/main and not assigned to an M0–M4 package; the Schema Gap Blueprint now records them as explicit unassigned engineering gaps rather than silently assuming coverage. No implementation or migration was created.

### Keputusan arsitektur Backup & Recovery V1 dan supersession RCJ — 14 Desember 2026

- Keputusan sebelumnya pada cross-audit 11 Desember 2026 yang mewajibkan Recovery Control Journal (RCJ) independen, write-ahead intent/commit, journal signing key, serta replay otomatis Identity/Legal Hold/Retention **disupersede untuk scope V1**. Catatan 11 Desember dipertahankan sebagai histori keputusan saat itu, bukan persyaratan target V1.
- V1 menggunakan Backup & Recovery: automatic PostgreSQL + Media Storage backup per instalasi, off-site copy di luar VPS, backup verification, manual database export melalui Admin CMS, backup history, controlled restore oleh operator, dan Post-Restore Verification dengan quarantine. Spesifikasi resmi: `docs/operations/backup-and-recovery-v1.md`.
- Admin CMS System Backup adalah antarmuka pemantauan dan manual export yang menggunakan backend; bukan sistem backup kedua. CMS tidak menyediakan restore bebas. Provider, jadwal, retensi, RPO/RTO, dan key custody ditetapkan saat deployment; AWS bukan persyaratan.
- RCJ independen, write-ahead security journal, signing key RCJ, dan automatic replay perubahan pasca-backup tidak dibangun pada V1. Bootstrap Owner tidak lagi bergantung pada RCJ dan tetap memakai command deployment satu kali dengan target database/session user, operation reference, actor reference, idempotency, advisory lock, invitation terenkripsi, dan AuditEvent.
- Batas jaminan dicatat secara eksplisit: backup off-site tidak mencegah rollback state setelah backup point; AuditEvent pada restored DB bukan bukti independen atas aktivitas pasca-snapshot. Jika Owner/Identity/RBAC/MFA, Legal Hold/retention/erasure, Outbox/provider side effect, atau media target tidak dapat diverifikasi dari sumber tepercaya, authentication/worker terkait tetap quarantine dan operator melakukan rekonsiliasi manual. V1 tidak mengklaim automatic security-state reconstruction atau zero data loss.
- Acceptance IAM-RESTORE-001..005 dan RETENTION-BACKUP-005..010 dipertahankan dengan definisi baru berupa session invalidation, privileged identity recovery, manual User/RBAC/Legal Hold/retention reconciliation, Outbox/provider lookup, dan operator release gate. Tidak ada test yang boleh mengasumsikan journal sequence/signature/write-ahead replay.
- Dokumen Operational Readiness, Identity Security, Identity Audit Trail, Deployment and Data Isolation, Readiness Matrix, Backend Testing, dan Data Traceability diselaraskan. Production bootstrap tidak lagi diblokir hanya karena RCJ tidak tersedia.
- Keputusan ini tidak menghapus kebutuhan backup/restore drill, off-site storage, key recovery, legal approval untuk retention, atau bukti deployment. Backup/Restore production tetap menunggu VPS/provider dan keputusan RPO/RTO.



### Rekonsiliasi Blueprint Modul dan CMS Runtime — 15 Desember 2026

- Backend Module Implementation Blueprint dikoreksi agar status runtime per modul membedakan `main` dan branch PR #137: CMS Page/TeamMemberProfile/Media backend ada pada PR #137; Crew M2E serta Finance M3C/M3E/M3F tersedia pada `main`; IAM-014/First Owner bootstrap ada pada PR #137.
- CMS Runtime Specification menandai TeamMemberProfile lifecycle dan publish transaction sebagai backend yang tersedia pada branch PR #137, bukan sekadar target desain; UI Admin/website, staging, dan E2E lintas repository tetap terpisah.
- Tidak ada perubahan scope produk atau schema; koreksi hanya menyamakan label status dokumentasi dengan bukti implementasi branch/main.
### Rekonsiliasi Retention Recovery dan Authorization — 15 Desember 2026

- Logical Schema/Data Dictionary/DDL membedakan target generic Retention typed Booking/Participant + LegalHold linkage dari registry/assignment polymorphic MediaAsset-only yang ditambahkan pada PR #137.
- Seluruh instruksi restore pada Data Dictionary dan DDL diperbarui agar tidak lagi mensyaratkan Recovery Control Journal independen. Recovery V1 memakai quarantine, session invalidation, dan rekonsiliasi operator dari sumber tepercaya.
- Backend Authorization Matrix dan Identity Security tidak lagi mewajibkan permission-cache invalidation/version-check. Authenticated request membaca ulang status User dan effective permissions dari database; acceptance IAM-SESSION-004 dan IAM-RBAC-006 diselaraskan.
- Catatan RCJ dan permission-cache pada bagian historis Audit Register tetap merupakan rekaman keputusan lama yang secara eksplisit disupersede oleh keputusan 14–15 Desember 2026; bukan target implementasi V1.
### Rekonsiliasi Lifecycle, Transaction, dan Module Contracts — 15 Desember 2026

- DDL Readiness: TeamMemberProfile schema/migration dan Admin/Public backend ada pada branch PR #137, bukan `main`; UI frontend dan deployment E2E masih terpisah. Generic Retention Booking/Participant tetap target dan tidak boleh disamakan dengan MediaAsset cleanup.
- Status Lifecycle: PublicBookingAccessGrant dan PublicPrivateTripRequestAccessGrant persistence/migration telah tersedia pada `main` melalui M2A; cookie/routes runtime masih perlu implementasi/verifikasi. TeamMemberProfile berada pada PR #137.
- Transaction Specifications: instruksi migration KTP lama diubah menjadi hasil M1A final; UNIQUE Refund payout diperbarui menjadi status M1D yang telah tersedia pada `main`.
- Module Integration Contracts: M2A tidak lagi ditulis sebagai migration yang belum ada; M3B/M3B2 persistence, lifecycle, dan test status dikoreksi sebagai tersedia pada `main`, sementara Midtrans dan shared Media Runtime tetap terpisah.
- Departure Crew Roster Specification: istilah “usulan” diganti menjadi model/API kanonis M2E yang sudah tersedia pada `main`; tidak ada CrewAssignment handoff atau lifecycle actual kru pada NUN V1.
### Rekonsiliasi Booking/Finance/Identity — tambahan 15 Desember 2026

- Desain Checkout §12 tidak lagi menyajikan langkah DDL M1A sebagai migration yang perlu dikerjakan. Hasil cleanup KTP di `main` dirangkum sebagai status final; hanya populated-database/provider-object preflight yang tetap diperlukan sebelum deployment, tanpa migration cleanup kedua.
- Finance Audit §6 dikoreksi: unique guard satu payout sukses per Refund telah tersedia di `main` melalui M1D (`refund_payouts_one_success_per_refund_uq`).
- Identity Audit Trail kini mencatat invitation/password-reset runtime PR #131 pada `main`, sedangkan IAM-014 dan First Owner bootstrap masih khusus branch PR #137; status staff lifecycle/session revoke-all dan production readiness tidak disamakan dengan fitur tersebut.
### Rekonsiliasi Identity Security, Retention, dan Finance — 15 Desember 2026

- Readiness Matrix dikoreksi: IAM-014 role catalog/assignment read dan grant/revoke ADMIN berada pada branch PR #137; staff lifecycle/session revoke-all tetap target. Tidak lagi menyebut seluruh RBAC runtime sebagai satu gap yang belum dikerjakan.
- Readiness Retention membatasi status locking/retry/exact-version cleanup yang sudah ada pada PR #137 ke MediaAsset. Generic Booking/Participant retention, Legal Hold typed linkage, dan Finance archive tetap target terpisah.
- Kontrak Restricted Evidence diperbaiki: M1A pada `main` telah menghapus TemporaryRestrictedUpload dan KTP-specific schema/deferred-checkout guards. Tidak boleh dibuat migration cleanup kedua; historical provider objects bila ada memerlukan preflight/disposition, bukan pengulangan schema cleanup. Payment proof upload bukan alur NUN Midtrans V1.
- Audit Identity Access diperbarui dengan status IAM-014/First Owner bootstrap pada PR #137 serta invitation/password-reset request/confirm yang telah tersedia pada `main` melalui PR #131. Password change, staff lifecycle/session revoke-all, production bootstrap, key recovery, dan bukti security E2E tetap dipisahkan.
- Audit Finance menemukan pernyataan lama bahwa UNIQUE `refund_id` belum tersedia di `main`; dikoreksi berdasarkan `RefundPayout` Prisma model dan unique `refund_payouts_one_success_per_refund_uq` yang sudah tersedia pada M1D. Tidak ada migration tambahan untuk guard tersebut.
### Rekonsiliasi Backend, RBAC, dan workload identity — 15 Desember 2026

- IAM-011 First Owner bootstrap pada Katalog Use Case sebelumnya masih disebut belum diimplementasikan. Status diperbaiki: command tersedia pada branch PR #137, memakai fixed OWNER grant dan hanya dijalankan melalui deployment procedure; belum tersedia di `main` sampai merge.
- IAM-014 role catalog/assignment read dan grant/revoke role ADMIN sudah memiliki controller/service, delegation ceiling, self-target denial, fresh step-up, idempotency, AuditEvent, migration, serta acceptance IAM-RBAC-001..012 pada branch PR #137. Traceability sebelumnya masih menyebut seluruh Admin RBAC sebagai target contract; kini dibedakan dari staff lifecycle/session revoke-all yang memang masih target.
- Runtime AuthService membaca ulang effective permissions dari database pada setiap autentikasi request. Persyaratan permission cache/invalidation yang tidak sesuai implementasi V1 dihapus dari Identity Security, Use Case Catalog, dan Backend Testing; tidak menambahkan cache atau service baru.
- FIN-005/Data Traceability diperbaiki: M3C typed reconciliation persistence/runtime sudah tersedia pada `main`; parser provider-specific, Finance report export M3D, populated-data preflight, dan provisioning importer production tetap terpisah.
- Worker identity traceability diselaraskan dengan model V1: principal in-process `SYSTEM_WORKER` per instalasi dengan capability per handler; database capability roles Media tetap sempit dan SQL-enforced, bukan role/service terpisah per job.
- Audit konten Backend/Security masih parsial; tidak ada promosi audit penuh. Inventaris tetap 66 dokumen isi: 24 audit penuh dan 42 cross-audit parsial.
### Rekonsiliasi Schema/Database terhadap main — 15 Desember 2026

- Logical Schema dikoreksi untuk status M2A: `PublicPrivateTripRequestAccessGrant` dan `PublicBookingAccessGrant` sudah memiliki persistence pada `main`; M1B menegakkan DP tepat 50%; M1D sudah menegakkan satu RefundPayout sukses per Refund; M3A sudah menyediakan Refund participant/source relation serta nullable legacy payment pointer. Tidak diperlukan migration duplikat untuk paket tersebut.
- Data Dictionary dikoreksi: M1A sudah menghapus `TemporaryRestrictedUpload`/KTP_FRONT dependency dari `main`; field alamat kanonis adalah `registered_address_ciphertext`; M2D sudah menyediakan participant ACTIVE/CANCELLED/FORFEITED; M3A sudah menyediakan `Refund.booking_participant_id` dan `refund_payment_transaction_sources`. Klaim lama bahwa hal-hal tersebut masih memerlukan migration dicabut.
- M3C typed-source reconciliation sudah tersedia pada `main`; label “target additive refinement” pada Data Dictionary diubah menjadi status implemented. M3B2 typed RETURN_FUNDS target tetap dibedakan dari Media Runtime proof upload.
- Retention dipisahkan menjadi tiga lingkup: `main` masih memiliki `data_retention_policies` legacy; PR #137 menambah registry/assignment polymorphic yang saat ini digunakan khusus untuk `MEDIA_ASSET` cleanup; typed generic Booking/Participant retention, canonical duration value/unit, dan Finance archive tetap target terpisah. Tidak ada klaim erasure Booking/Participant sudah berjalan.
- Schema DDL addendum Refund diperbarui mengikuti M3A yang sudah merged. Instruksi M1A cleanup KTP yang berulang pada Schema Design Reconciliation diganti menjadi verifikasi hasil preflight, bukan migration kedua.
- Audit ini menemukan dan memperbaiki status dokumen, bukan membuat migration atau mengubah schema. Inventaris tetap 66 dokumen isi: 24 audit penuh, 42 cross-audit parsial, 0 belum diperiksa.

### Rekonsiliasi API, Identity, dan Media Runtime — 15 Desember 2026

- Kontrak Autentikasi dan Otorisasi Admin API diselaraskan dengan status faktual: login menerbitkan synchronizer `csrfToken` terikat cookie; MFA/CSRF Identity baseline dan invitation/reset PR #131 dibedakan dari IAM-014 role delegation serta First Owner bootstrap yang berada pada branch PR #137. Tidak ada klaim bahwa tambahan PR #137 sudah tersedia di `main` atau production.
- Kebutuhan workload identity diperjelas: V1 memakai principal in-process `SYSTEM_WORKER` per instalasi dengan capability per handler. Database capability roles Media Runtime tetap sempit pada operasi yang benar-benar ditegakkan SQL grants/triggers; ini bukan service account/worker terpisah untuk setiap job.
- CMS Media Purpose Isolation Design diperbaiki pada dua konflik M3B2: typed target `payment_exception_return_payout_attempt_id` beserta FK/CHECK dan claim/source-binding sudah tersedia pada `main`, sehingga tidak boleh direncanakan sebagai migration duplikat. Sebaliknya, `storage_object_version` dan `storage_deleted_at` memang belum ada pada baseline `main` dan ditambahkan oleh migration PR #137.
- Media Runtime Implementation Plan diperbarui: selain TeamMemberProfile revision association, PR #137 sudah mencakup PageRevisionMedia CMS Page dan E2E lokal upload → scan boundary → variants → approval PUBLIC → publish → public GET → unpublish. Gallery/Navigation dan Catalog product/package association serta bukti staging/VPS tetap merupakan gap yang berbeda.
- Perubahan ini adalah koreksi status dokumen, bukan penambahan scope produk NUN. Inventaris tetap 66 dokumen isi: 24 audit penuh dan 42 cross-audit parsial; dokumen terkait tidak dinaikkan menjadi audit penuh hanya karena temuan ini diperbaiki.

### Cross-audit status SG-008 pada PR #137 — 15 Desember 2026

- Backend Media Runtime lokal pada branch PR #137 mencakup persistent filesystem, ClamAV, pemrosesan varian JPEG/PNG, public delivery backend, dan cleanup worker. Mode lokal tidak memerlukan storage/scanner/CDN provider eksternal atau cache invalidation worker; public GET membaca status PostgreSQL dan memakai no-store.
- Status tersebut adalah bukti implementasi pada branch PR, bukan status `main`, staging, atau production. Provisioning VPS, reverse proxy, persistent volume, secrets, backup/restore, deployment preflight, dan E2E pada environment klien tetap merupakan gerbang operasional.
- `PAYMENT_PROOF` dan `PaymentSubmission` hanya ekstensi pembayaran manual generik. NUN V1 menggunakan Midtrans dan tidak memiliki customer proof upload; media privat NUN yang aktif adalah `REFUND_PROOF` dan `EXPENSE_ATTACHMENT`.
- Dokumen desain SG-008, rencana runtime, frontend integration, dan workplan telah diselaraskan pada batas pembayaran manual generik vs NUN Midtrans. Inventaris audit telah diperluas menjadi 66 dokumen isi; lima dokumen tambahan telah masuk inventaris dan menjalani cross-audit parsial; statusnya belum menjadi audit penuh.
- Pemeriksaan status ini tidak menaikkan audit penuh seluruh kontrak CMS/Catalog/Media dan tidak mengubah Docs-First global sign-off.

### Konfirmasi DP NUN V1 — keputusan sudah CLOSED

- Sumber keputusan bisnis kanonis: `docs/business/client-decisions-and-open-items.md` §2.5 dan §3.1, serta `docs/product/v1-feature-scope.md` §6.8. Kebijakan NUN menetapkan **DP tepat 50%**; pilihan sistem hanya DP 50% atau FULL 100%. Tidak tersedia DP di bawah/di atas 50%, persentase lain, atau nominal bebas. Untuk `DEPOSIT_AND_BALANCE`, backend menghitung nominal tepat 50% dan constraint M1B pada `main` menegakkan equality tersebut.
- Constraint M1B pada `main` yang menetapkan DP tepat 50% konsisten dengan keputusan tersebut. Catatan sebelumnya yang menyebut batas DP belum terkonfirmasi dicabut sebagai salah baca riwayat.
- Tidak diperlukan pertanyaan atau perubahan schema terkait batas DP. Audit selanjutnya harus memperlakukan 50%/100% sebagai keputusan final.

### Checkpoint Audit Schema/Database — 15 Desember 2026

- Inventory schema group diperiksa terhadap source `origin/main` exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` dan branch PR #137 `origin/feat/sg008-media-runtime-rush-main` pada head lokal `1e3beda2e99f022da22f2becea964529cd656029`. Baseline `main` tetap 114 Prisma models dan 28 migration directories; branch PR memiliki 120 models dan 37 migration directories. Model/migration tambahan PR tidak dihitung sebagai implementasi `main`.
- Source probe M1B membuktikan `bookers_full_name_nonblank_ck` dan equality DP tepat 50% telah ada pada `main` (`packages/database/prisma/migrations/20261212110000_m1b_payment_plan_booker_integrity/migration.sql`). `schema-design-reconciliation-identity-and-roster.md` diperbaiki karena sebelumnya menyebut Booker CHECK masih target; tidak dibuat migration atau perubahan runtime.
- Pemeriksaan menemukan dua klaim status migration lain yang tertinggal: `postgresql-data-dictionary.md` §12 masih menyatakan persistence SG-004 perlu dibuat, dan penutup `postgresql-ddl-design.md` masih menyebut hasil PR #128 sebagai branch integrasi non-`main`. Keduanya dikoreksi setelah M2E/M3E/M3F diverifikasi tersedia pada migration `main`; CI lama tetap dicatat sebagai bukti historis, bukan deployment/populated-data evidence.
- Tiga belas dokumen inti/cross-reference Schema/Database dibaca dan dibandingkan secara terarah dengan schema Prisma, migration `main`, migration PR #137, serta keputusan/API terkait. DP tetap tepat 50% atau FULL 100%; PaymentObligation dan transaksi provider tetap agregat per Booking, sedangkan alokasi peserta adalah ledger internal.
- Gap yang tetap didokumentasikan: populated-database/deployment preflight, runtime checkout/payment dan provider, generik typed retention Booking/Participant serta Finance archive, CMS/TeamMemberProfile dan Media Runtime yang masih hanya pada PR #137, dan verifikasi transaksi/acceptance lintas kelompok. Gap ini bukan migration duplikat dan tidak mengubah keputusan bisnis.
- Status register tidak dinaikkan. Dokumen yang masih memiliki pemeriksaan field/DDL, runtime, deployment, atau cross-group terbuka tetap parsial; final cross-audit seluruh kelompok belum dilakukan. Tautan relatif pada dokumen schema yang diperiksa tidak menunjukkan broken target. Empat direktori `.rush`/`rush-logs` tetap untracked dan dipertahankan.

### Checkpoint Audit Business — 15 Desember 2026

- Lima dokumen Business/Product diperiksa penuh: `client-decisions-and-open-items.md`, `business-workflows.md`, `nun-schema-gap-decision-brief.md`, `product-vision-and-requirements.md`, dan `v1-feature-scope.md`. Keputusan DP tepat 50% atau FULL 100%, One Day Trip, Booking/Participant, H-3, refund/reschedule, Private Trip, Finance, CMS, dan batas operasional dibandingkan dengan Domain dan kontrak API terkait.
- Ditemukan satu inkonsistensi status: daftar referensi kanonis pada `client-decisions-and-open-items.md` menyatakan persistence/runtime SG-004 belum diimplementasikan, bertentangan dengan §4 dokumen yang sama dan source M2E di `main`. Catatan dikoreksi menjadi persistence/backend CRUD tersedia; UI Admin dan staging/deployment tetap terpisah.
- Bukti implementasi M2E diperiksa di `origin/main`: `packages/database/prisma/migrations/20261212170000_m2e_departure_crew_roster/migration.sql`, `packages/database/prisma/schema.prisma` (`DepartureCrewRosterEntry`), dan `apps/api/src/modules/operations/crew-roster/crew-roster.service.ts`. Team Directory schema/controller ditemukan pada `origin/feat/sg008-media-runtime-rush-main`, bukan `origin/main`.
- Tidak ditemukan keputusan final yang berubah, termasuk DP, refund, reschedule, forfeiture, payment method NUN V1, WNI-only, no KTP upload, no attendance, atau One Day Trip. Pencarian `Tektok`/varian istilah pada lima dokumen tidak menemukan pemakaian sebagai kategori.
- Tidak ada status audit yang dinaikkan. Status dokumen Business yang telah berstatus penuh dipertahankan setelah pemeriksaan; cross-audit final seluruh sembilan kelompok masih terbuka. `business-workflows.md` tidak memerlukan perubahan isi.

### Checkpoint Audit Architecture — 15 Desember 2026

- Enam dokumen Architecture diperiksa: `backend-system-architecture.md`, `deployment-and-data-isolation.md`, `engineering-quality-strategy.md`, `prisma-schema-implementation-status.md`, `public-admin-finance-architecture.md`, dan `technology-selection.md`. Batas modular monolith, database per klien, origin, ownership/dependency, migration bertahap, serta fakta `main`/PR #137 dibandingkan dengan API, Schema, Business, Backend authorization, dan readiness.
- Temuan arsitektur: `public-admin-finance-architecture.md` memakai identifier permission lama (`cms.content.*`, `payment.verify`, `finance.dashboard.read`, dan sejenisnya), serta label “Payment Verification” yang dapat dibaca sebagai verifikasi bukti pelanggan. Contoh permission diperbarui memakai identifier Authorization Matrix; `payment.submission.*` ditegaskan hanya ekstensi generik, bukan NUN Midtrans V1.
- `backend-system-architecture.md` diperjelas agar peta runtime `main` menyebut subset M2E, M3E/M3F, dan PaymentException M3B/M3B2 selain Identity/Health. `deployment-and-data-isolation.md` kini menyatakan capability roles Media Runtime sebagai rancangan PR #137, bukan fakta `main`.
- `origin/main` tetap modular monolith satu backend API per instalasi, tanpa shared operational database/multi-tenant row tenancy. `origin/main` memiliki subset Operations, Finance, dan PaymentException; branch PR #137 menambah `cms`, `catalog`, `media`, Team Directory, dan Media Runtime. Fitur lengkap Booking/checkout/Midtrans belum dianggap tersedia hanya dari schema/API design.
- Tidak ditemukan alasan konkret untuk microservices, service/worker tambahan, role/database login per job, atau control plane lintas klien. Target incremental legacy migration dan larangan menyalin pola fat-file dipertahankan.
- Validasi dilakukan tanpa test/CI: source `origin/main`/PR module inventory dan workflow CI dibaca; tautan relatif dan diff diperiksa; status dokumen yang telah berstatus penuh dipertahankan, tidak dinaikkan karena koreksi ini.

### Checkpoint Audit Backend — 15 Desember 2026

- Delapan dokumen diperiksa untuk kelompok Backend: lima dokumen backend inti (`backend-module-implementation-blueprint.md`, `backend-module-integration-contracts.md`, `backend-use-case-catalog.md`, `backend-authorization-matrix.md`, `backend-data-traceability.md`) dan tiga spesifikasi runtime dengan klaim implementasi backend (Booking, CMS, serta RefundPayoutException M3B2). Dokumen Testing, Security, dan Readiness digunakan sebagai cross-reference saja dan tidak ditandai selesai pada kelompoknya.
- Source inventory `origin/main` exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` menunjukkan controller/DTO/service/test M2E roster, M3C reconciliation, M3E Expense Void, M3F FinanceAdjustment, M3B/M3B2 PaymentException, Identity, Health, dan Public Access; route Booking/checkout/Midtrans, CMS/Catalog/Media, serta Team Directory tidak tersedia sebagai modul `main`. Branch PR #137 menambah CMS, Catalog, Media dan TeamMemberProfile serta runtime Media; itu bukan bukti ketersediaan di `main`.
- Source `origin/main` menunjukkan `CsrfTokenService`, `CsrfGuard`, CSRF token pada response login/session, dan penerapan guard pada route mutasi Identity serta Finance Reconciliation. Pernyataan pada blueprint bahwa `main` hanya mengimplementasikan Origin/Referer middleware dikoreksi. Sebaliknya, CrewProfile/CrewRoster M2E hanya memasang SessionAuth/Permissions guards dan tidak memiliki explicit CsrfGuard; tidak ditemukan global APP_GUARD CSRF. Maka synchronizer-token coverage untuk mutasi M2E tersebut belum terbukti dan dicatat sebagai implementation gap, untuk tindak lanjut Security/API. Audit exact route coverage lain dan kebijakan Origin/Referer tetap terbuka.
- `backend-module-implementation-blueprint.md` menyatakan SG-004 roster belum ada di Prisma/migration `main` dan masih memasukkan SG-004/SG-005 dalam tabel gap, padahal schema/migration/service M2E roster dan rate-limit service PostgreSQL tersedia pada `main`. Status gap tersebut dikoreksi; keduanya tidak lagi dinyatakan blocker schema. SG-006 tetap terbuka sampai query cleanup dan kebutuhan index dibuktikan.
- Gap runtime yang tetap dicatat: Booking/checkout/Midtrans, CMS/Catalog/Media pada `main`, serta notification/outbox dan domain runtime lainnya belum tersedia lengkap di `main`; CMS dan Media runtime yang ditemukan hanya pada PR #137. Untuk M3B2, lifecycle backend ada di `main` tetapi upload completion/scanning proof membutuhkan Media Runtime PR #137. Keberadaan source/spec/test parsial tidak dianggap memenuhi seluruh kontrak use case.
- Tidak ada keputusan produk diubah. DP tetap tepat 50% atau FULL 100%. Status audit tidak dinaikkan; backend blueprint tetap PARTIAL CROSS-AUDIT, sementara baris dokumen lainnya mempertahankan status terdahulu sampai route-to-test, authorization-negative, semantic traceability, transaction/failure, dan cross-group checks dituntaskan.
- Validasi dilakukan tanpa test/CI: pembacaan source `origin/main` dan PR module trees, pemeriksaan path service/controller/DTO/test M2E dan Identity CSRF/rate limit, serta status/schema/migration terkait. Empat direktori `.rush`/`rush-logs` tetap dipertahankan.

### Checkpoint Audit Frontend — 15 Desember 2026

- Empat dokumen Frontend diperiksa: `admin-identity-frontend-integration-specification.md`, `team-guide-profile-specification.md`, `booking-public-checkout-design.md`, dan `frontend-integration-specification.md`. Status audit tidak dinaikkan; traceability UI/API, browser E2E, dan deployment evidence masih terbuka.
- Pemeriksaan `origin/main` dan branch PR #137 menunjukkan direktori aplikasi yang tersedia hanya `apps/api`; tidak ditemukan frontend web/Admin, route UI, komponen, package frontend, atau state-management code pada kedua tree tersebut. Klaim bahwa kerangka aplikasi tersedia di repository lain tidak dapat diverifikasi dari repository/source yang diaudit dan kini dinyatakan sebagai keterbatasan bukti, bukan fakta implementasi.
- Istilah/arah desain `Premium Adventure Editorial` tidak ditemukan pada dokumentasi produk/Frontend sebelum checkpoint ini. Kontrak Frontend kini mencatatnya sebagai arah presentasi NUN tanpa menambahkan token visual/layout baru. Sumber konten editorial publik yang dikelola ditegaskan berasal dari CMS published resource; produk/paket/itinerary dan data perjalanan tetap memakai sumber Catalog/API terkait, bukan salinan hardcoded frontend.
- Konsistensi dipertahankan: DP tepat 50% atau FULL 100%; kategori Open Trip, Private Trip, Camping, One Day Trip (tanpa Tektok); NIK tanpa upload KTP; tidak ada customer account/intake portal/attendance; website Team Directory menggabungkan published `TEAM_DIRECTORY` Page dengan profile-list endpoint; headline dan statistik editorial berasal dari PageRevision dan tidak dihitung dari transaksi. Seluruh endpoint/permission TeamMemberProfile yang disebut adalah target/runtime PR #137 dan tidak dianggap ada di `main`.
- Permission UI yang diperiksa (`identity.user.*`, `identity.role.*`, `identity.session.revoke`, `cms.page.*`, `cms.media.*`, `cms.team_member.*`) dibandingkan dengan Authorization Matrix. `cms.team_member.*` didaftarkan pada PR #137 dan belum menjadi permission runtime `main`; tidak ada permission baru yang ditambahkan.
- Gap backend yang dibawa dari checkpoint sebelumnya tetap: synchronizer CSRF route coverage CrewProfile/CrewRoster M2E belum terbukti; audit keamanan penuh tetap menunggu kelompok Security. Frontend tidak dianggap dapat berjalan hanya karena kontrak UI atau endpoint target tersedia.
- Validasi dilakukan tanpa test/CI: perbandingan module/application tree `origin/main` dan PR #137, pencarian arahan visual/kategori/payment, pemeriksaan permission identifiers terhadap Authorization Matrix, tautan relatif pada empat dokumen, dan `git diff --check`. Perubahan checkpoint Frontend terbatas pada `frontend-integration-specification.md` dan register audit; empat direktori `.rush`/`rush-logs` tetap dipertahankan.

### Checkpoint Audit Security — 15 Desember 2026

- Sepuluh dokumen Security diperiksa: `api/authentication-and-authorization.md`, `implementation/identity-security-implementation-specification.md`, `implementation/backend-authorization-matrix.md`, `implementation/restricted-evidence-and-checkout-upload-contract.md`, `audits/identity-access-audit-trail.md`, `implementation/media-runtime-implementation-specification.md`, `implementation/media-runtime-implementation-plan.md`, `operations/local-filesystem-media-storage.md`, `operations/media-runtime-provisioning.md`, dan `operations/backup-and-recovery-v1.md`. Status audit tidak dinaikkan; seluruh route-to-control, negative-permission/test, populated-data, key recovery, deployment, restore, dan E2E evidence yang belum diperiksa tetap parsial.
- **SEC-01 — Medium / penyimpangan kontrak, bukan CSRF exploit terkonfirmasi:** `origin/main` memasang `createOriginPolicyMiddleware(origins)` secara global di `apps/api/src/main.ts`; `CORS_ORIGINS` wajib nonempty di production. Middleware menolak semua unsafe HTTP methods bila Origin tidak exact allowlist, atau bila Origin absen dan Referer tidak memetakan ke allowlist. Source `origin/main` pada CrewProfile/CrewRoster controller hanya memasang SessionAuth/Permissions dan tidak memasang `CsrfGuard`; tidak ditemukan global APP_GUARD CSRF. Sebagai kontrol alternatif, middleware Origin global tetap berlaku dan menolak cross-origin browser mutations; cookie session memakai SameSite=Lax. Unit policy/middleware tests menguji missing/untrusted origin, tetapi route/browser integration evidence tidak tersedia. Maka bypass CSRF tidak terbukti dari source yang diperiksa; route M2E tetap belum memenuhi kontrak synchronizer-token eksplisit dan membutuhkan keputusan/remediasi atau bukti exception yang diterima. Guard eksplisit tersedia pada Identity/MFA, Finance Reconciliation, dan RefundPayoutException; jangan menggeneralisasikannya ke seluruh Finance.
- **Kontrol `main`:** Identity session cookie menyimpan token hash, password memakai scrypt, MFA TOTP matched-counter anti-replay, recovery single-use/rotation, PostgreSQL durable rate limit, audit writer, direct database permission reads per authentication request tanpa permission cache, DTO whitelist/forbidNonWhitelisted, Helmet, request ID, dan global Origin middleware tersedia pada subset runtime yang diperiksa. IAM-014 role catalog/grants dan First Owner bootstrap masih PR #137; password-change serta staff lifecycle/revoke-all tidak tersedia lengkap sebagai runtime `main`.
- **SEC-02 — High / release-readiness gap untuk checkout PII:** schema `main` menyimpan identity reference, `registered_address_ciphertext`, dan `health_notes_ciphertext`; M1A membersihkan KTP-specific temporary upload/constraint serta mempertahankan fail-closed preflight bagi record/object legacy. Tidak ada runtime Booking/checkout pada `main` yang membuktikan alur enkripsi/dekripsi NIK, authorization full-read, redaction, atau deletion. NUN V1 tidak mengumpulkan foto KTP; peserta mengetik NIK. Field ciphertext adalah kontrak/schema, bukan bukti runtime PII telah aman diproses.
- **SEC-03 — High / recovery readiness gap:** `apps/api/src/commands/backup-runtime.ts` dan command `backup:runtime create/verify` hanya ditemukan pada branch PR #137, tidak pada `origin/main`. Fitur itu berupa backup lokal manual terenkripsi + verifikasi artifact; bukan scheduler, off-site backup, snapshot DB/media atomik, restore/PITR, atau restore drill. Production recovery belum terbukti.
- **SEC-04 — High / retention lifecycle gap:** `origin/main` memiliki legacy LegalHoldCase/Subject schema tetapi tidak memiliki RetentionSubject/Assignment generik atau retention worker runtime. Media-specific retention assignments dan cleanup worker berada di PR #137. Target Booking/Participant erasure, finance evidence disposition, restore reconciliation, dan Legal Hold automation belum dianggap berjalan; durasi legal/financial kategori tetap tidak dikarang.
- **SEC-05 — Media/evidence boundary:** `MediaAsset` dan generic `RestrictedEvidenceRecord` merupakan persistence terpisah pada schema `main`; M1A menghapus kebutuhan KTP evidence untuk NUN V1. Media cleanup/scan/local filesystem/ClamAV/public delivery runtime tidak tersedia di `main`; implementasinya berada pada PR #137. Payment/refund/expense attachments memakai private MediaAsset bertipe, bukan RestrictedEvidence; tidak ada customer KTP upload atau payment-proof flow NUN V1. Cleanup worker tetap hanya satu runtime worker yang disetujui pada PR, dengan capability SQL terbatas; tidak diusulkan worker/service/role tambahan.
- **Temuan lain:** audit redaction/domain read coverage, deployment secret/key manager, rotation/restore drills, installation-scoped DB grants, storage filesystem/proxy hardening, off-site backup, dan permission-negative/browser tests masih gate. Tidak ada permission cache atau plaintext fallback yang ditemukan dalam source Identity yang diperiksa.
- Koreksi dokumentasi dibuat pada authentication/authorization API dan Identity Security spec untuk menjelaskan perbedaan synchronizer-token guard, global Origin control, dan status M2E tanpa menyebut exploit yang belum terbukti; `backup-and-recovery-v1.md` menandai command lokal hanya ada di PR #137. Batas keputusan NUN (NIK tanpa KTP upload, `registered_address_ciphertext`, MediaAsset vs RestrictedEvidence, DP, dan cleanup worker proporsional) dipertahankan.
- Validasi memakai source `origin/main` exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` dan branch PR #137; memeriksa `main.ts`, `origin-policy.ts` dan tests, route controller CSRF guards, session cookie, authorization query, Prisma/migration KTP/PII/Legal Hold, serta command/runtime backup/media. Tidak menjalankan test atau CI. Semua empat direktori `.rush`/`rush-logs` tetap ada.

### Final Readiness Audit Docs-First — 15 Desember 2026

- Rekonsiliasi inventory repository menemukan 69 file Markdown: 66 dokumen isi terdaftar, semuanya memiliki path valid; tiga file administratif di luar tabel isi adalah `README.md`, `docs/README.md`, dan register ini. Lima dokumen yang dahulu terlewat tetap tersedia dan sudah termasuk dalam 66 baris. Status akhir menurut baris register: 23 `FULL AUDIT COMPLETE`, 43 `PARTIAL CROSS-AUDIT`, dan 0 status lain. Catatan hitungan terdahulu dalam riwayat register adalah snapshot bertanggal; satu kontrak API yang sebelumnya pernah disebut audit penuh kini tetap parsial setelah verifikasi API checkpoint.
- Readiness dokumentasi dinilai **belum mendapat sign-off global**: kelengkapan dokumen parsial, cross-document alignment sudah direkonsiliasi berdasarkan delapan checkpoint tetapi masih ada referensi/semantik dan bukti lintas kelompok yang perlu ditutup, requirement-to-test/execution SHA traceability belum penuh, dan deployment/security/operasional produksi belum terbukti. Status audit tidak dinaikkan pada final pass.
- Keputusan yang diperiksa tetap konsisten: One Day Trip adalah label resmi; tidak ditemukan kategori Tektok/Tek Tok pada dokumen produk aktif. Payment plan tetap DP tepat 50% atau FULL 100%; `depositPercentage` yang tersisa hanya nilai turunan pada response tertentu, bukan input client atau kebijakan DP dinamis. Booking/Participant, refund/reschedule, Private Trip close, no attendance, no KTP upload, pemisahan MediaAsset/RestrictedEvidence, dan database-per-client Modular Monolith tidak diubah.
- Implementasi `origin/main` yang dirujuk baseline adalah exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` (114 Prisma models/tables, 28 migration directories). `origin/main` memuat subset Identity, CrewProfile/CrewRoster M2E, Finance, PaymentException, dan beberapa lifecycle/persistence. Booking/checkout/Midtrans, frontend UI, CMS/Catalog/Media/Team Directory runtime lengkap, generic Booking/Participant/Finance retention, serta production recovery tidak diklaim tersedia lengkap.
- PR #137 tetap terpisah pada `1e3beda2e99f022da22f2becea964529cd656029`; CMS/Catalog/Media/Team Directory dan backup lokal tertentu tidak dihitung sebagai `main`. Backup produksi/off-site, restore/PITR/drill, browser E2E, key custody/provider provisioning, serta populated-database deployment evidence belum terbukti.
- Temuan lintas kelompok yang masih dibawa ke rencana implementasi/readiness: route-level synchronizer-token evidence untuk mutasi CrewProfile/CrewRoster, Booking/checkout/Midtrans dan kalkulator refund, stable largest-remainder runtime tests, PII checkout end-to-end, UI/browser E2E, test execution SHA/run, retention generik, dan recovery produksi. Gap tersebut tidak mengubah keputusan bisnis dan tidak seluruhnya blocker untuk setiap modul; penentuan urutan implementasi harus mengikuti dependency/gate pada Readiness Matrix.
- Dashboard `README.md` diperbarui agar tidak lagi menyebut inventory 61 dokumen, baseline 110 model/17 migration, PR #112, atau klaim 100% completion M2E/M3E/M3F yang tidak cocok dengan baseline audit sekarang. Ringkasan kini menyatakan jumlah/status akhir, membedakan `main` dengan PR #137, dan tidak menyatakan kesiapan production.
- Validasi final dilakukan tanpa test/CI: status branch/HEAD dan referensi, 69 Markdown dan 66 path register, link relatif pada dokumen yang berubah, istilah kategori/DP, daftar file diff, serta keberadaan empat direktori `.rush`/`rush-logs`. Tidak ada perubahan source, runtime, schema, migration, konfigurasi, atau package. Docs-First global sign-off tetap belum diberikan.

## Final Documentation Reconciliation — Controlled Fase 2 — 16 Desember 2026

- **FR-01 — RESOLVED (dokumentasi):** Data Dictionary, DDL Design, importer specification, dan baris inventory direkonsiliasi. Baseline `origin/main`: kolom SQL `VARCHAR(180)`, Prisma `@db.VarChar(180)`, command importer membatasi input hingga 160 karakter. Batas aplikasi tidak disamakan dengan panjang kolom. Source: `packages/database/prisma/schema.prisma`, migration M3C, dan `apps/api/src/commands/finance-reconciliation-import.ts`.
- **FR-02 — RESOLVED (klaim dokumentasi):** Media Runtime specification kini menyatakan persistence typed PaymentException M3B dan RefundPayoutException M3B2 tersedia pada `main`, sambil memisahkannya dari shared Media Runtime dan proof upload/read flow yang masih PR-only.
- **FR-03 — RESOLVED (klaim schema):** Media Runtime specification kini mencatat source migration M1A di `main` memuat preflight fail-closed dan penghapusan struktur/constraint KTP-specific yang dicakup migration. Apakah migration/preflight sudah dijalankan pada setiap environment serta object-storage historical verification tetap OPEN sebagai gerbang operasional; migration cleanup kedua tidak diperlukan.
- **FR-04 — OPEN:** Dokumen mandiri threat model, incident response, dan data-retention/privacy tidak dibuat. Dokumen pemilik dan cross-reference ditambahkan pada traceability; threat coverage terpadu, final legal basis/schedule, incident response ownership, serta operational drill/evidence tetap belum terbukti. Keputusan apakah kelak perlu dokumen mandiri tetap terpisah.
- **FR-05 — PARTIALLY RESOLVED:** Traceability specification kini memetakan prioritas requirement → business rule → API/schema invariant → test case → test file (bila tersedia pada baseline) → execution/operational evidence. Ketiadaan test atau run evidence ditandai eksplisit; tidak ada hasil test/CI yang dikarang atau dijalankan. Status audit tetap parsial sampai bukti yang diwajibkan tersedia dan cross-audit yang relevan selesai.
- Status agregat inventory tetap **66 dokumen isi: 23 `FULL AUDIT COMPLETE`, 43 `PARTIAL CROSS-AUDIT`**. Koreksi ini tidak merupakan Docs-First sign-off. Enam file dokumentasi diubah pada checkpoint rekonsiliasi ini; tidak ada source/runtime/schema/migration/configuration/package yang diubah.

## Inventory checkpoint — Progress Migration & Documentation Cleanup — 17 Desember 2026

- Current physical inventory pada checkpoint ini adalah **59 file Markdown**: 58 di `docs/` dan root `README.md`. Angka 58 pada bagian Current inventory sebelumnya tetap merupakan snapshot sebelum checklist dibuat dan tidak ditimpa.
- Seluruh **50 target paths** pada §4 `target-documentation-architecture.md` sekarang tersedia secara fisik. `implementation-progress-checklist.md` dibuat pada Module Breakdown / Checklist Design dan kini menjadi tracker progres implementasi pusat.
- Lima sumber crosswalk `PARTIAL` tetap berstatus PARTIAL. Ringkasan progres/evidence telah ditempatkan pada checklist; detail historis dan provenance tetap dipertahankan di sumber sampai verifikasi per-item selesai. Tidak ada source file dihapus pada tahap ini.
- Inventory ini mencatat ketersediaan dokumen, bukan implementasi runtime, audit status, atau production readiness. Tidak ada test/build/CI dijalankan untuk checkpoint dokumentasi ini.
