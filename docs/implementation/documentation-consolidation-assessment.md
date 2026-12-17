# Audit dan Matriks Rekonsiliasi Dokumentasi

> **Status:** baseline audit 17 Desember 2026. Dokumen ini menjadi crosswalk sumber untuk konsolidasi langsung di repository. Ini bukan dokumen spesifikasi produk dan bukan bukti kesiapan implementasi/production.

## 1. Baseline yang diverifikasi

| Item | Evidence |
|---|---|
| Backend repository | `Youuzzi/ZiroCraft-Adventure-Travel-Platform` |
| `main` exact SHA | `65e13f52b537bfb7b213f3952837963a36d6e938` |
| Schema | 120 Prisma models, 37 migration directories |
| CI | #3428 SUCCESS pada exact main SHA |
| PR #137 | Merged ke `main` pada 17 Desember 2026 |
| Markdown inventory | 58 file di `docs/` + root `README.md` = 59 file |
| Frontend repository | `Youuzzi/ZiroCraft-Travel-Frontend`, baseline `2f1201ed1ccfa298602e6f9f37af457de4df3ae4` |
| Tracker progres | `docs/implementation/implementation-progress-checklist.md` |

PR #137 membawa Media Runtime lokal, CMS Page, Team Directory, IAM-014, First Owner bootstrap, backup runtime manual, dan migration terkait. Semua penilaian implementasi untuk komponen tersebut harus mengacu ke source `main`, bukan lagi menyebutnya PR-only.

CI SUCCESS hanya membuktikan pipeline pada exact SHA. CI tidak membuktikan populated-client database preflight, staging/production deployment, backup off-site, restore drill, atau seluruh V1 workflow.

## 2. Ringkasan temuan lintas kelompok

| Kelompok | Temuan utama | Arah rekonsiliasi |
|---|---|---|
| API | Kontrak tersebar di beberapa dokumen; status route backend dan UI sering tercampur. CMS Page/Team Directory/Media sudah ada pada backend, tetapi SiteConfiguration/FAQ/Navigation/Gallery management dan Catalog product API belum lengkap. | Gabungkan kontrak ke API parent; setiap route diberi status MAIN/TARGET dan permission/CSRF/step-up yang tepat. |
| Schema/Database | Baseline lama 114/28 masih tersebar; baseline sekarang 120/37. TeamMemberProfile dan MediaAsset lifecycle sudah berada di main. RetentionSubject/Assignment saat ini khusus MEDIA_ASSET. | Gabungkan logical schema, data dictionary, DDL, migration, trigger, preflight, dan status fisik ke Database parent. |
| Business | Keputusan DP/refund/reschedule/H-3/Private Trip/participant allocation sebagian besar konsisten, tetapi tersebar dan beberapa bagian berulang. | Satu register keputusan dan satu alur bisnis per domain; jangan membuka keputusan yang sudah disetujui. |
| Architecture | Modular Monolith dan database-per-client tetap benar. Runtime map lama menganggap PR #137 belum merge. | Perbarui runtime map dan dependency boundaries; pisahkan backend runtime, frontend runtime, dan deployment. |
| Backend | CMS Page, Team Directory, Media, IAM-014, First Owner, dan backup lokal sudah ada di main. Catalog/Pricing/Scheduling, Booking/Checkout/Midtrans, dan beberapa Finance workflows belum lengkap. | Gunakan main sebagai source of truth; jangan menyalin ulang runtime yang sudah merged atau menganggap schema = workflow runtime. |
| Frontend | Repository terpisah ditemukan; Home/Destinations/Packages/Dashboard/Login baru berupa shell/placeholder. Belum ada CMS/Admin/Team/Booking/Finance integration, protected session/MFA flow, automated tests, atau E2E. Desain clay/gradient tidak sesuai arah NUN. | Satu kontrak frontend; rekonsiliasi desain, API integration, protected route, accessibility, dan E2E sebelum UI dianggap siap. |
| Security | `CSRF_HMAC_KEY` dan `CORS_ORIGINS` adalah nama konfigurasi aktual. Lima kelompok mutasi belum memasang CsrfGuard. Route-level token tests belum merata. | Satu matriks security yang cocok dengan controller dan tests; jangan menyebut Origin middleware sebagai pengganti synchronizer-token. |
| Testing | Backend memiliki 54 TypeScript test files di `apps/api/src`, 25 SQL files di database test directory, serta dedicated preflight scripts. CI #3428 SUCCESS. Browser E2E dan contract tests lintas frontend-backend belum tersedia. | Satu katalog test ID, source test, CI gate, evidence, dan residual gaps. |
| Readiness | README, audit register, readiness matrix/planning, workplan, dan operational docs masih menyimpan snapshot lama atau status PR-only. | Satu release-readiness section di D10 dan satu tracker hidup T. |

### 2.1 Runtime backend yang tersedia pada main

- CMS Page runtime dengan template HOME, ABOUT, CONTACT, POLICY, TEAM_DIRECTORY.
- Team Directory Admin/Public, TeamMemberProfile revision lifecycle, media association, dan publication gate.
- Media Runtime local filesystem, ClamAV, safe variants, public delivery, Media Cleanup Worker, Media Cache Invalidation Worker, dan MediaAsset retention assignment khusus MEDIA_ASSET.
- IAM-014 role catalog/assignment dan First Owner bootstrap.
- Backup lokal manual create/verify.
- CrewProfile/CrewRoster dan subset Finance/Outbox/PaymentException/RefundPayoutException runtime.
- RefundPayoutException proof upload intent/complete/verify/reject/read melalui Media Runtime.

### 2.2 Belum menjadi runtime V1 lengkap

- Catalog product/destination/package, Pricing, Scheduling, quote/availability.
- Booking, public checkout, Midtrans, payment webhook, participant allocation end-to-end, refund policy calculator.
- Full Finance/payout orchestration, Expense attachment upload/read, PaymentException RETURN_FUNDS proof upload/claim/read, Finance evidence archive.
- SiteConfiguration/FAQ/Navigation/Gallery management API dan CMS Admin frontend.
- Generic Booking/Participant retention worker dan Finance archive; RetentionSubject/Assignment pada main saat ini hanya MEDIA_ASSET.
- Protected frontend session/MFA, Admin workflows, browser E2E, contract tests.
- Production deployment, populated DB preflight, off-site backup, PITR, restore drill, monitoring/on-call, key recovery.

## 3. Matriks sumber ke dokumen induk

Tujuan menggunakan kode D1–D10 dan T pada `target-documentation-architecture.md`. Setiap sumber harus dipetakan sampai level heading/section, bukan hanya berdasarkan nama file.

| No. | Sumber saat ini | Tujuan | Konten unik yang harus dipertahankan | Disposition |
|---:|---|---|---|---|
| 1 | `README.md` | Dashboard/index | Ringkasan produk, repository, status dokumen, links, status implementation yang disetujui | Tulis ulang setelah D1–D10 stabil |
| 2 | `docs/README.md` | Index docs | Navigasi, ownership, canonical links, language policy | Tulis ulang sebagai indeks 10 parent + T |
| 3 | `docs/audits/README.md` | D10 | Daftar audit, scope, evidence, sign-off yang masih relevan | Gabungkan; hapus index terpisah |
| 4 | `docs/audits/cms-publication-versioning-media-audit.md` | D4/D5/D8/D9/D10 | Revision/publish lifecycle, Team Directory media gate, purpose isolation, tests, deployment boundaries | Pecah ke parent sesuai ownership |
| 5 | `docs/audits/departure-trip-execution-lifecycle-audit.md` | D2/D3/D4/D5/D10 | Departure/TripExecution/roster lifecycle, H-3, operator cancellation, no attendance/check-in, manifest boundaries | Gabungkan; hapus audit duplikat |
| 6 | `docs/audits/finance-outbox-reconciliation-audit.md` | D2/D3/D4/D5/D8/D9/D10 | Finance reconciliation, Outbox, typed source references, idempotency, locking, evidence boundary | Pecah ke parent sesuai ownership |
| 7 | `docs/audits/identity-access-audit-trail.md` | D4/D5/D8/D10 | Identity lifecycle, audit trail, masking, RBAC, MFA, privacy | Gabungkan |
| 8 | `docs/audits/private-trip-request-offer-lifecycle-audit.md` | D2/D3/D4/D5/D10 | Request/Offer lifecycle, close semantics, grants, locking, atomic revocation, expiry | Gabungkan |
| 9 | `docs/api/api-contracts-booking-payment-v1.md` | D5 | Booking/payment routes, request/response, error, idempotency, provider contracts | Gabungkan; Booking runtime tetap TARGET |
| 10 | `docs/api/api-contracts-cms-catalog-scheduling-v1.md` | D5 | CMS, Catalog, Scheduling routes, permission, pagination, media association | Gabungkan; tandai CMS Page vs Catalog product runtime |
| 11 | `docs/api/api-contracts-operations-finance-outbox-v1.md` | D5 | Crew, Finance, Outbox, adjustment, exception, reconciliation contracts | Gabungkan |
| 12 | `docs/api/api-contracts-v1.md` | D5 | API conventions, versioning, response/error envelope, auth contract | Jadikan API overview; hilangkan duplikasi domain |
| 13 | `docs/api/authentication-and-authorization.md` | D5/D8 | Session, MFA, RBAC, CSRF route matrix, step-up, Origin, error codes | Kontrak route di D5; security policy di D8 |
| 14 | `docs/architecture/backend-system-architecture.md` | D6 | Modular monolith, module boundaries, dependencies, runtime map | Jadikan parent architecture |
| 15 | `docs/architecture/deployment-and-data-isolation.md` | D6/D9 | Database-per-client, isolation, deployment boundaries, secrets, environment | Architecture principle ke D6; runbook ke D9 |
| 16 | `docs/architecture/engineering-quality-strategy.md` | D10 | Quality gates, CI, coding standards, release process | Gabungkan ke D10 |
| 17 | `docs/architecture/technology-selection.md` | D6 | Node/Rush/PNPM, framework, database, tooling rationale | Gabungkan ke D6 |
| 18 | `docs/business/README.md` | D2 | Business index dan navigation | Hapus setelah links dipindah |
| 19 | `docs/business/business-workflows.md` | D2 | End-to-end business flows dan actor responsibilities | Jadikan parent business |
| 20 | `docs/business/client-decisions-and-open-items.md` | D2 | Approved decisions, constraints, client-provided values, genuine unresolved inputs | Gabungkan; jangan buka ulang keputusan yang sudah final |
| 21 | `docs/business/nun-schema-gap-decision-brief.md` | D2/D3/D4 | NUN decisions yang memengaruhi domain/schema, scope boundaries | Pecah keputusan bisnis vs data model |
| 22 | `docs/domain/README.md` | D3/D4 | Domain/schema index dan baseline | Hapus setelah index dipindah |
| 23 | `docs/domain/domain-model-and-data-ownership.md` | D3 | Aggregate, ownership, entity, lifecycle, relationship | Jadikan parent domain |
| 24 | `docs/domain/postgresql-data-dictionary.md` | D4 | Model, field, type, enum, FK, index, default, constraints | Jadikan parent database |
| 25 | `docs/domain/postgresql-ddl-design.md` | D4 | DDL, trigger, function, SQL invariants, locking, migration order | Gabungkan ke D4 |
| 26 | `docs/domain/postgresql-logical-schema.md` | D3/D4 | Logical ERD, aggregate relationships, domain boundaries | Model relationship ke D3; physical view ke D4 |
| 27 | `docs/domain/schema-implementation-status-and-readiness.md` | D4/D10 | Migration chain, baseline count, verified gaps, preflight status | Physical facts ke D4; readiness evidence ke D10 |
| 28 | `docs/domain/transaction-specifications.md` | D3/D4 | Transaction boundary, lock order, idempotency, atomicity, retry | Domain invariants ke D3; SQL details ke D4 |
| 29 | `docs/implementation/README.md` | D10/T | Implementation navigation and status | Hapus setelah index/status dipindah |
| 30 | `docs/implementation/backend-authorization-matrix.md` | D8 | Role/permission matrix, resource scope, step-up, deny rules | Gabungkan ke D8 |
| 31 | `docs/implementation/backend-data-traceability.md` | D3/D4/D5/D10 | Source-to-field/API/test traceability, data lineage | Pecah ke domain/schema/API/test parent |
| 32 | `docs/implementation/backend-module-implementation-blueprint.md` | D6 | Module decomposition, service/controller/repository boundaries | Gabungkan ke D6 |
| 33 | `docs/implementation/backend-module-integration-contracts.md` | D5/D6 | Module-to-module contracts, events, ports, integration boundaries | API/event contracts ke D5; architecture ke D6 |
| 34 | `docs/implementation/backend-testing-specification.md` | D10 | Test IDs, scenarios, fixtures, concurrency, security, acceptance | Jadikan parent testing |
| 35 | `docs/implementation/backend-use-case-catalog.md` | D2/D3/D5/D6 | Use cases, actors, command/query, domain boundaries | Business/domain/API/architecture sections dipisah |
| 36 | `docs/implementation/booking-public-checkout-design.md` | D1/D2/D5/D7/D10 | Anonymous checkout, participant entry, DP/FULL, errors, UI flows | Product/business/API/frontend/acceptance dipisah |
| 37 | `docs/implementation/booking-runtime-implementation-specification.md` | D3/D4/D5/D6/D10 | Booking schema, state transitions, allocation, transaction, runtime target | Gabungkan; tandai belum runtime lengkap |
| 38 | `docs/implementation/cms-media-purpose-isolation-design.md` | D4/D8/D9/D10 | Purpose enum, associations, trigger, public gate, retention/media lifecycle | Schema ke D4; security ke D8; runtime ke D9 |
| 39 | `docs/implementation/cms-runtime-implementation-specification.md` | D5/D6/D7/D9/D10 | CMS Page runtime, template registry, publication, preview, cache invalidation | Pecah berdasarkan API/runtime/UI/acceptance |
| 40 | `docs/implementation/departure-crew-roster-runtime-specification.md` | D2/D3/D4/D5/D6/D10 | CrewProfile/Roster, manifest boundaries, operator workflows, no attendance | Gabungkan |
| 41 | `docs/implementation/documentation-consolidation-assessment.md` | D10 | Source inventory, duplicate/conflict audit, consolidation crosswalk | Crosswalk sementara; hapus setelah konsolidasi selesai |
| 42 | `docs/implementation/frontend-integration-specification.md` | D5/D7/D8/D10 | Frontend routes, API contracts, session/MFA, design, UI acceptance | API contract ke D5; UI/integration ke D7; security ke D8 |
| 43 | `docs/implementation/identity-security-implementation-specification.md` | D8 | Identity/MFA/session, key custody, privacy, threat controls | Gabungkan ke D8 |
| 44 | `docs/implementation/implementation-progress-checklist.md` | T | Checkbox per module, dependencies, PR/SHA/CI/test evidence, blockers | Pertahankan sebagai satu-satunya tracker hidup |
| 45 | `docs/implementation/implementation-readiness-matrix.md` | D10/T | Readiness matrix per module, evidence, residual risk | Acceptance/readiness ke D10; progres aktif ke T |
| 46 | `docs/implementation/implementation-readiness-planning.md` | D10/T | Dependency sequencing, workstream gates, sign-off prerequisites | Kriteria release ke D10; task status ke T |
| 47 | `docs/implementation/media-runtime-implementation-plan.md` | D9/D10 | Runtime sequencing, worker boundaries, acceptance plan | Gabungkan ke D9/D10; hapus plan duplikat |
| 48 | `docs/implementation/media-runtime-implementation-specification.md` | D9 | Storage, scanner, variants, public delivery, cleanup, worker policy | Jadikan bagian utama D9 |
| 49 | `docs/implementation/operational-readiness-specification.md` | D9/D10 | Environment, deployment, monitoring, recovery, operations gates | Runbook ke D9; release gate ke D10 |
| 50 | `docs/implementation/refund-payout-exception-runtime-specification.md` | D2/D3/D4/D5/D8/D9/D10 | Exception lifecycle, payout proof, media capability, permission, transaction | Pecah sesuai domain/API/security/runtime/test |
| 51 | `docs/implementation/schema-design-reconciliation-identity-and-roster.md` | D3/D4/D8 | Identity and roster model decisions, schema mapping, invariants | Gabungkan |
| 52 | `docs/implementation/schema-gap-resolution-blueprint.md` | D2/D3/D4/D10 | Gap decisions, migration sequence, source facts, residual risks | Decision ke D2; schema ke D4; release risk ke D10 |
| 53 | `docs/implementation/target-documentation-architecture.md` | D10 | Target document architecture and source mapping | Pertahankan sementara sebagai migration plan; hapus setelah selesai |
| 54 | `docs/implementation/v1-implementation-workplan.md` | D10/T | Implementation sequence and dependencies | Release sequence ke D10; live status ke T |
| 55 | `docs/operations/backup-and-recovery-v1.md` | D9 | Backup set, encryption, create/verify, restore, RPO/RTO, offsite gaps | Gabungkan ke D9 |
| 56 | `docs/operations/finance-reconciliation-importer.md` | D9/D10 | Trusted importer, source identity, validation, dry-run, idempotency, audit | Gabungkan ke D9; tests ke D10 |
| 57 | `docs/operations/media-runtime-provisioning.md` | D9 | Storage root, ClamAV host/port, DB roles, worker provisioning, proxy/no-store | Gabungkan ke D9 |
| 58 | `docs/product/product-vision-and-requirements.md` | D1 | Product vision, goals, target user, scope/non-goals, brand requirements | Jadikan parent product |
| 59 | `docs/reference-research/tiga-dewa-adventure-analysis.md` | D1/D7 | UX reference patterns only; no NUN copy/content/brand | Ambil pola UX yang relevan; hapus materi yang tidak dipakai |

## 4. Konflik dan gap yang wajib diselesaikan

1. Baseline schema lama 114/28 harus diganti dengan 120/37 pada dokumen status aktif.
2. Status PR #137 yang menyebut Draft/Open/Unmerged harus diperbaiki atau sumbernya diserap/dihapus.
3. Frontend bukan "tidak ditemukan": repository terpisah sudah terverifikasi, tetapi hanya scaffold dan belum terintegrasi.
4. CMS Page dan Team Directory runtime sudah ada pada backend main; Catalog product/Pricing/Scheduling belum lengkap.
5. Media Runtime, Media Cleanup Worker, Media Cache Invalidation Worker, dan MediaAsset retention assignment tersedia; generic Booking/Participant retention dan Finance archive belum tersedia.
6. Backup lokal manual create/verify tersedia; off-site, PITR, controlled restore, dan restore drill belum tersedia.
7. Konfigurasi CSRF/CORS aktual adalah `CSRF_HMAC_KEY` dan `CORS_ORIGINS`; `CSRF_HMAC_KEY_V1` dan `APP_ALLOWED_ORIGINS` bukan nama runtime yang didukung.
8. Mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException belum memasang CsrfGuard.
9. Catalog Media memasang CsrfGuard tetapi belum memiliki HTTP integration test khusus. IAM-014, Finance Reconciliation, dan RefundPayoutException juga memerlukan route-level token tests.
10. Generic retention/Legal Hold, Finance archive, frontend session/MFA, and production recovery tidak boleh dinyatakan implemented hanya karena desain/schema ada.
11. README, audit register, readiness matrix/planning, dan workplan memiliki snapshot/count/status yang sudah usang.
12. Banyak dokumen berisi append-only sections, duplikasi heading/tabel, dan pengulangan status yang membuat satu fakta memiliki beberapa versi.

## 5. Keputusan bisnis yang tidak boleh berubah dalam konsolidasi

- DP hanya tepat 50% atau FULL 100%; tidak ada DP 60%, 70%, atau persentase pilihan pelanggan.
- Satu PaymentObligation agregat per Booking; alokasi per peserta adalah ledger internal dengan stable largest-remainder.
- Refund peserta: H-14+ 100%, H-13..H-7 50%, H-6..H-0 0% dari jumlah yang telah dibayar peserta.
- Reschedule maksimal satu kali, paling lambat H-7 sebelum trip awal, harga sama, sesuai ketersediaan.
- H-3 unpaid balance: slot dan uang yang telah dibayar hangus sesuai policy; tidak ada attendance/check-in.
- Tidak ada foto/scan KTP V1; NIK diketik sebagai teks.
- PRE_TRIP readiness/checklist/evidence bukan workflow Core V1; koordinasi manual/offline.
- TeamMemberProfile adalah CMS Team Directory; CrewProfile/CrewRoster adalah operasi kru.
- NUN content tetap milik NUN dan CMS-managed; Tigadewa hanya UX reference.
- Modular Monolith dan database terisolasi per client tetap dipertahankan.
- Media Cleanup Worker yang ada dipertahankan proporsional; jangan menambah worker/service/role/infrastruktur tanpa kebutuhan nyata.

## 6. Perubahan yang sudah diterapkan pada branch dokumentasi

Branch: `docs/domain-documentation-reconciliation`.

- Memperbarui kontrak Frontend dengan kondisi repository terpisah dan integration gaps.
- Memperbarui matriks CSRF dan Identity Security berdasarkan controller/guard/tests pada main.
- Memperbarui desain Media purpose isolation dan runtime status setelah PR #137 merge.
- Memperbarui status testing/CI, Media, Backup, provisioning, operational readiness, V1 workplan, dan implementation progress tracker.
- Mengganti target dokumentasi lama 50 file dengan arsitektur 10 dokumen induk yang menggunakan file parent yang sudah ada.
- `main` tidak diubah.
- Dokumen sumber belum dihapus; penghapusan menunggu section-level crosswalk dan verifikasi bahwa seluruh konten unik telah dipindahkan.

## 7. Urutan kerja selanjutnya

1. Selesaikan crosswalk section-level untuk tiap parent D1–D10.
2. Gabungkan isi ke 10 parent yang sudah ditetapkan; pertahankan seluruh detail unik.
3. Periksa konflik source-code/schema/API dan selesaikan per domain.
4. Hapus dokumen lama yang telah sepenuhnya terserap atau duplikat; jangan hanya memberi label historical.
5. Perbarui satu tracker T dan hapus tracker status duplikat.
6. Perbarui `docs/README.md` dan root `README.md` setelah parent stabil.
7. Jalankan link/heading/markdown checks dan final diff review.
8. CI hanya sekali pada penutupan dokumentasi; merge setelah CI sukses dan diff disetujui.
