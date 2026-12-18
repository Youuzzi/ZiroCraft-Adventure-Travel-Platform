# Audit Konsolidasi Dokumentasi

> **Audit trail sementara, bukan dokumen canonical.** Bagian 1–2 merekam snapshot sebelum konsolidasi pada 17–18 Desember 2026; angka dan status historis di sana bukan status implementasi terkini. Bagian 3 memetakan 59 entri source tree baseline main (58 file Markdown di `docs/` + root `README.md`). Snapshot branch 48 file Markdown pada §6.21 adalah subset baseline; perbandingan exact path menemukan 10 dokumen tambahan di main yang tidak ada pada snapshot 48 tersebut. Root `README.md` adalah entri tambahan di luar 48 dokumen. Snapshot 48 bukan inventory current branch. Hasil restrukturisasi aktual dicatat pada bagian 7. Status implementasi terkini hanya ada pada [Implementation Progress](../implementation/ImplementationProgress.md).

## 1. Baseline yang diverifikasi

| Item | Evidence |
|---|---|
| Backend repository | `Youuzzi/ZiroCraft-Adventure-Travel-Platform` |
| `main` exact SHA | `65e13f52b537bfb7b213f3952837963a36d6e938` |
| Schema | 120 Prisma models, 37 migration directories |
| CI | #3428 SUCCESS pada exact main SHA |
| PR #137 | Merged ke `main` pada 17 Desember 2026 |
| Markdown inventory | Pada baseline SHA `65e13f52b537bfb7b213f3952837963a36d6e938` terdapat 58 file Markdown di `docs/` + root `README.md` (59 entri). Setelah restrukturisasi pada branch terdapat 33 file Markdown di `docs/` (30 canonical + 2 audit sementara + `docs/README.md`) + root `README.md` (34 entri). Angka 48 pada snapshot audit lama tidak sesuai dengan tree baseline dan diganti oleh hitungan tree exact-SHA. |
| Frontend repository | `Youuzzi/ZiroCraft-Travel-Frontend`, baseline `2f1201ed1ccfa298602e6f9f37af457de4df3ae4` |
| Tracker progres | `docs/implementation/ImplementationProgress.md` |

PR #137 membawa Media Runtime lokal, CMS Page, Team Directory, IAM-014, First Owner bootstrap, backup runtime manual, dan migration terkait. Semua penilaian implementasi untuk komponen tersebut harus mengacu ke source `main`, bukan lagi menyebutnya PR-only.

CI SUCCESS hanya membuktikan pipeline pada exact SHA. CI tidak membuktikan populated-client database preflight, staging/production deployment, backup off-site, restore drill, atau seluruh V1 workflow.

## 2. Ringkasan temuan pra-konsolidasi (historis)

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

Crosswalk ini mencakup 59 entri pada tree baseline exact SHA: 58 file Markdown di `docs/` dan root `README.md`. Setiap sumber harus dipetakan sampai level heading/section, bukan hanya berdasarkan nama file. Angka 48 yang pernah dicatat pada snapshot awal tidak sesuai dengan tree baseline yang diverifikasi dan tidak dipakai sebagai jumlah inventory.

| No. | Sumber saat ini | Tujuan | Konten unik yang harus dipertahankan | Disposition |
|---:|---|---|---|---|
| 1 | `README.md` | Root project overview | Ringkasan produk, repository, teknologi, local development, tautan indeks | Diperbarui menjadi pengantar proyek tanpa progress dashboard |
| 2 | `docs/README.md` | Canonical documentation index | Navigasi D1–D10, ownership, canonical links, dan aturan T | Dibangun ulang sebagai indeks D1–D10 + T |
| 3 | `docs/audits/README.md` | D10 | Daftar audit, scope, evidence, sign-off yang masih relevan | Dihapus; navigasi audit dipusatkan pada `docs/README.md`. |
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
| 18 | `docs/documentation-audit-register.md` | D10 | Inventory audit 66 dokumen historis, audit register, prior sign-off and accepted gaps | Diserap ke D10 dan crosswalk; file dihapus setelah current inventory dan sign-off context dipindah. |
| 19 | `docs/business/business-workflows.md` | D2 | End-to-end business flows dan actor responsibilities | Jadikan parent business |
| 20 | `docs/business/client-decisions-and-open-items.md` | D2 | Approved decisions, constraints, client-provided values, genuine unresolved inputs | Gabungkan; jangan buka ulang keputusan yang sudah final |
| 21 | `docs/business/nun-schema-gap-decision-brief.md` | D2/D3/D4 | NUN decisions yang memengaruhi domain/schema, scope boundaries | Pecah keputusan bisnis vs data model |
| 22 | `docs/domain/README.md` | D3/D4 | Domain/schema index dan baseline | Dihapus; navigasi dipusatkan pada `docs/README.md`. |
| 23 | `docs/domain/domain-model-and-data-ownership.md` | D3 | Aggregate, ownership, entity, lifecycle, relationship | Jadikan parent domain |
| 24 | `docs/domain/postgresql-data-dictionary.md` | D4 | Model, field, type, enum, FK, index, default, constraints | Jadikan parent database |
| 25 | `docs/domain/postgresql-ddl-design.md` | D4 | DDL, trigger, function, SQL invariants, locking, migration order | Gabungkan ke D4 |
| 26 | `docs/domain/postgresql-logical-schema.md` | D3/D4 | Logical ERD, aggregate relationships, domain boundaries | Model relationship ke D3; physical view ke D4 |
| 27 | `docs/domain/schema-implementation-status-and-readiness.md` | D4/D10 | Migration chain, baseline count, verified gaps, preflight status | Physical facts ke D4; readiness evidence ke D10 |
| 28 | `docs/domain/transaction-specifications.md` | D3/D4 | Transaction boundary, lock order, idempotency, atomicity, retry | Domain invariants ke D3; SQL details ke D4 |
| 29 | `docs/implementation/README.md` | D10/T | Implementation navigation and status | Dihapus; navigasi dipusatkan pada `docs/README.md`, readiness pada D10, dan progres pada T. |
| 30 | `docs/implementation/backend-authorization-matrix.md` | D8 | Role/permission matrix, resource scope, step-up, deny rules | Gabungkan ke D8 |
| 31 | `docs/implementation/backend-data-traceability.md` | D3/D4/D5/D10 | Source-to-field/API/test traceability, data lineage | Pecah ke domain/schema/API/test parent |
| 32 | `docs/implementation/backend-module-implementation-blueprint.md` | D6 | Module decomposition, service/controller/repository boundaries | Gabungkan ke D6 |
| 33 | `docs/implementation/backend-module-integration-contracts.md` | D5/D6 | Module-to-module contracts, events, ports, integration boundaries | API/event contracts ke D5; architecture ke D6 |
| 34 | `docs/implementation/backend-testing-specification.md` | D10 | Test IDs, scenarios, fixtures, concurrency, security, acceptance | Jadikan parent testing |
| 35 | `docs/implementation/backend-use-case-catalog.md` | D2/D3/D5/D6 | Use cases, actors, command/query, domain boundaries | Business/domain/API/architecture sections dipisah |
| 36 | `docs/implementation/booking-public-checkout-design.md` | D1/D2/D5/D7/D10 | Anonymous checkout, participant entry, DP/FULL, errors, UI flows | Product/business/API/frontend/acceptance dipisah |
| 37 | `docs/implementation/booking-runtime-implementation-specification.md` | D3/D4/D5/D6/D9/D10 | Booking schema, state transitions, allocation, transaction, runtime target | Runtime orchestration ke D9; aggregate/lifecycle ke D3, schema ke D4, API ke D5, module boundary ke D6, acceptance ke D10. Status aktual hanya T. |
| 38 | `docs/implementation/cms-media-purpose-isolation-design.md` | D4/D8/D9/D10 | Purpose enum, associations, trigger, public gate, retention/media lifecycle | Schema ke D4; security ke D8; runtime ke D9 |
| 39 | `docs/implementation/cms-runtime-implementation-specification.md` | D5/D6/D7/D9/D10 | CMS Page runtime, template registry, publication, preview, cache invalidation | Pecah berdasarkan API/runtime/UI/acceptance |
| 40 | `docs/implementation/departure-crew-roster-specification.md` | D2/D3/D4/D5/D6/D8/D10 | CrewProfile/Roster, manifest boundaries, operator workflows, no attendance | Gabungkan |
| 41 | `docs/implementation/documentation-consolidation-assessment.md` | D10 | Source inventory, duplicate/conflict audit, consolidation crosswalk | Crosswalk sementara; hapus setelah konsolidasi selesai |
| 42 | `docs/implementation/frontend-integration-specification.md` | D5/D7/D8/D10 | Frontend routes, API contracts, session/MFA, design, UI acceptance | API contract ke D5; UI/integration ke D7; security ke D8 |
| 43 | `docs/implementation/identity-security-implementation-specification.md` | D8 | Identity/MFA/session, key custody, privacy, threat controls | Gabungkan ke D8 |
| 44 | `docs/implementation/implementation-progress-checklist.md` | T | Checkbox per module, dependencies, PR/SHA/CI/test evidence, blockers | Pertahankan sebagai satu-satunya tracker hidup |
| 45 | `docs/implementation/implementation-readiness-matrix.md` | D10/T | Readiness matrix per module, evidence, residual risk | Diserap ke D10 §17 dan dihapus; progres aktif ke T. |
| 46 | `docs/implementation/implementation-readiness-planning.md` | D10/T | Dependency sequencing, workstream gates, sign-off prerequisites | Diserap ke D10 §17.5–§17.8 dan dihapus; task status ke T. |
| 47 | `docs/implementation/media-runtime-implementation-plan.md` | D9/D10 | Runtime sequencing, worker boundaries, acceptance plan | Gabungkan ke D9/D10; hapus plan duplikat |
| 48 | `docs/implementation/media-runtime-implementation-specification.md` | D9 | Storage, scanner, variants, public delivery, cleanup, worker policy | Jadikan bagian utama D9 |
| 49 | `docs/implementation/operational-readiness-specification.md` | D9/D10 | Environment, deployment, monitoring, recovery, operations gates | Runbook ke D9; release gate ke D10 |
| 50 | `docs/implementation/refund-payout-exception-runtime-specification.md` | D2/D3/D4/D5/D8/D9/D10 | Exception lifecycle, payout proof, media capability, permission, transaction | Pecah sesuai domain/API/security/runtime/test |
| 51 | `docs/implementation/schema-design-reconciliation-identity-and-roster.md` | D3/D4/D8 | Identity and roster model decisions, schema mapping, invariants | Gabungkan |
| 52 | `docs/implementation/schema-gap-resolution-blueprint.md` | D2/D3/D4/D10 | Gap decisions, migration sequence, source facts, residual risks | Decision ke D2; schema ke D4; release risk ke D10 |
| 53 | `docs/implementation/target-documentation-architecture.md` | D10 | Target document architecture and source mapping | Pertahankan sementara sebagai migration plan; hapus setelah selesai |
| 54 | `docs/implementation/v1-implementation-workplan.md` | D10/T | Implementation sequence and dependencies | Sequence dan scope boundaries diserap ke D2/D3/D4/D10 lalu file dihapus. |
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
- Mengganti target dokumentasi lama 50 file dengan arsitektur 10 keluarga dokumen induk yang menggunakan parent dan appendix teknis yang memang memiliki konten unik.
- Memperbaiki root `README.md`: menghapus status PR #137 yang sudah usang, baseline `0845c0e`, klaim frontend belum ditemukan, dan sign-off dokumentasi lama yang tidak menggambarkan tahap konsolidasi saat ini.
- Memperbaiki `implementation-progress-checklist.md`: menghapus SHA branch dokumentasi yang stale; HEAD branch diverifikasi langsung dari GitHub pada setiap checkpoint, sedangkan SHA `main` tetap eksplisit.
- `main` tidak diubah.
- Dokumen sumber belum dihapus; penghapusan menunggu verifikasi bahwa seluruh konten unik telah dipindahkan.

### 6.1 Hasil pemeriksaan struktur parent setelah crosswalk

Pemeriksaan heading dan isi pada parent D1–D7 membuktikan bahwa crosswalk belum sama dengan migrasi konten. Beberapa parent masih memiliki blok append-only/duplikasi yang harus dirapikan sebelum dapat disebut final:

- D1 `product-vision-and-requirements.md`: bagian fondasi produk diikuti matriks fitur dan rincian scope V1 yang mengulang beberapa ketentuan pada bagian awal; konten unik pada matriks harus dipindahkan ke struktur utama sebelum blok duplikat dibuang.
- D2 `business-workflows.md`: alur bisnis awal diikuti beberapa versi operating model, manifest/PRE_TRIP/roster, dan materi schema-gap; perlu satu alur kanonis tanpa menghidupkan kembali PRE_TRIP workflow yang sudah dikeluarkan dari Core V1. `client-decisions-and-open-items.md` juga memiliki provenance/addendum lama yang perlu dipetakan.
- D3 `domain-model-and-data-ownership.md`: katalog lifecycle ditambahkan setelah struktur awal; pastikan state machine dan invariant hanya memiliki satu owner.
- D4 `postgresql-data-dictionary.md`: beberapa rekonsiliasi/addendum schema, retention, Finance archive, dan field peserta masih bertumpuk; status CURRENT/TARGET harus konsisten dengan 120 model dan 37 migration pada baseline.
- D5 `api-contracts-v1.md`: setelah §1–§12 terdapat blok persyaratan, kebutuhan integrasi, dan acceptance tambahan yang mengulang convention/kelompok kemampuan; kontrak unik harus tetap dipertahankan tanpa dua definisi API yang bersaing.
- D6 `backend-system-architecture.md`: bagian application surfaces dan arsitektur Website/Admin/Finance mengulang sebagian batas arsitektur awal; satukan menjadi satu arsitektur target dan pisahkan fakta runtime.
- D7 `frontend-integration-specification.md`: blok Identity, sitemap, dan Team Directory ditambahkan setelah spesifikasi awal; perlu satu spesifikasi frontend terpadu dengan status scaffold/target yang akurat.

Pemeriksaan ini baru mencakup struktur parent yang disebut di atas, bukan pernyataan bahwa D1–D10 telah selesai. D8–D10, seluruh appendix, audit evidence, link, dan konsistensi lintas dokumen masih harus ditinjau.

## 7. Urutan kerja selanjutnya

1. Selesaikan crosswalk section-level untuk tiap parent D1–D10.
2. Gabungkan isi ke 10 parent yang sudah ditetapkan; pertahankan seluruh detail unik.
3. Periksa konflik source-code/schema/API dan selesaikan per domain.
4. Hapus dokumen lama yang telah sepenuhnya terserap atau duplikat; jangan hanya memberi label historical.
5. Perbarui satu tracker T dan hapus tracker status duplikat.
6. Perbarui `docs/README.md` dan root `README.md` setelah parent stabil.
7. Jalankan link/heading/markdown checks dan final diff review.
8. CI hanya sekali pada penutupan dokumentasi; merge setelah CI sukses dan diff disetujui.

## 8. Crosswalk section-level — API (D5)

D5 dipertahankan sebagai keluarga API: satu overview/convention parent dan appendix teknis domain hanya untuk kontrak yang memang unik. Ringkasan endpoint tidak boleh menyalin seluruh DTO/permission/error yang sudah menjadi otoritas di appendix.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D5 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `api-contracts-v1.md` | §1, §1.1, §1.2 | UUID, timestamp, money decimal string, response envelope, pagination, error envelope, domain error format | Konvensi API | Jadikan satu-satunya definisi convention; hapus salinan convention di appendix domain. |
| `api-contracts-v1.md` | §2, §9.1, §9.2 | Admin session, MFA, invitation, password recovery, Owner bootstrap, user lifecycle boundaries | Authentication overview; detail security ke D8 | Pertahankan ringkasan route; detail session/MFA/security policy di D8. |
| `api-contracts-v1.md` | §3–§8 | Public website, CMS/Media, Catalog/Pricing/Scheduling, Booking/Payment/Refund, Operations/Crew, Finance | Ringkasan API domain | Pertahankan overview singkat; DTO/route/error detail tetap pada appendix domain yang menjadi otoritas. |
| `api-contracts-v1.md` | §9–§11 | Identity, Audit, Outbox, Restricted Evidence, idempotency/concurrency, permission catalog | Cross-domain API rules | API semantics di D5; privacy/security policy di D8; Outbox runtime di D9. |
| `api-contracts-v1.md` | §12, §427–§459, §460–§650 | API boundaries, keputusan peserta/pembayaran, finance proof read, MediaAsset lifecycle gate, Midtrans merchant ownership/onboarding, status/reconciliation/refund, integration acceptance | Integrations dan API acceptance | Hapus heading append-only yang menduplikasi §1–§12; pertahankan detail Midtrans merchant ownership, status mapping, refund, dan acceptance unik. |
| `api-contracts-booking-payment-v1.md` | §1 | Domain API conventions dan idempotency | Booking/Payment appendix | Gabungkan hanya aturan khusus domain; convention umum tetap di parent. |
| `api-contracts-booking-payment-v1.md` | §2, §2.0–§2.3 | Checkout anonim, Booker/participant input, create/read Booking, checkout context, public access grant, slot/participant records | Booking routes | Pertahankan route, DTO, error, grant/cookie boundary; tandai runtime Booking/checkout belum tersedia. |
| `api-contracts-booking-payment-v1.md` | §3 | Private Trip Request/Offer create/read/admin/accept/decline, public access grant, close semantics | Private Trip routes | Pertahankan endpoint dan atomic close/revocation; tandai runtime Request/Offer belum tersedia. |
| `api-contracts-booking-payment-v1.md` | §4–§4.6 | PaymentObligation agregat per Booking, gross vs collectible, participant allocation read, payment instruction, Midtrans, transaction audit, MediaAsset boundaries | Payment routes | Pertahankan DTO/semantics; DP 50% atau FULL 100% saja, satu obligation per Booking, stable largest-remainder ledger. |
| `api-contracts-booking-payment-v1.md` | §6 | PaymentException, late/under/overpayment, reconciliation, idempotency | PaymentException routes | Bedakan persistence/runtime subset dari Midtrans webhook dan proof upload flow yang belum lengkap. |
| `api-contracts-booking-payment-v1.md` | §7–§8 | Customer cancellation/reschedule, H-14/H-13..H-7/H-6..H-0 refund policy, payout | Cancellation/Refund routes | Pertahankan policy snapshot dan error; detail business rules di D2. |
| `api-contracts-booking-payment-v1.md` | §9–§12 | Sensitive data access, domain error, migration dependency, confirmed participant/payment rules | API authorization and acceptance | API access contract di D5; data privacy policy di D8; decision owner di D2. |
| `api-contracts-cms-catalog-scheduling-v1.md` | §1–§2.2 | CMS Page, SiteConfiguration, fixed templates, revision lifecycle, admin/public routes | CMS API | CMS Page runtime MAIN; SiteConfiguration management route dibedakan dari published configuration read. |
| `api-contracts-cms-catalog-scheduling-v1.md` | §2.3–§2.4 | Navigation/FAQ source editing dan public projections | CMS target routes | Tandai TARGET; CMS Page runtime bukan bukti Navigation/FAQ management API tersedia. |
| `api-contracts-cms-catalog-scheduling-v1.md` | §2.5–§2.6 | Team Directory Admin/Public, TeamMemberProfile DTO, public safe projection | Team Directory API | Runtime MAIN; pertahankan DTO, publish rules, public safe response, dan media association. |
| `api-contracts-cms-catalog-scheduling-v1.md` | §3–§3.2 | CMS/Catalog Media upload intent, complete, rescan, make-public, publication gate, MediaAsset lifecycle | Media API | Runtime MAIN untuk CMS/Catalog Media; wire response berbeda antar controller harus dipertahankan; security di D8 dan operations di D9. |
| `api-contracts-cms-catalog-scheduling-v1.md` | §3.3, §4–§7 | Gallery, Destination/TravelProduct, package/inclusion/MeetingPoint/add-on, itinerary, Scheduling/availability | Catalog/Pricing/Scheduling API | Tandai TARGET; schema saja bukan bukti route runtime. |
| `api-contracts-cms-catalog-scheduling-v1.md` | §8–§10, §3.1.3 | Permission catalog, error codes, completeness checklist, deletion-reservation/tombstone gate | API rules and acceptance | Permission catalog diselaraskan dengan migration/source; tombstone semantics di D4/D8/D9 dirujuk, tidak diduplikasi. |
| `api-contracts-operations-finance-outbox-v1.md` | §1, §1.1 | Route subset yang benar-benar ada pada main, source controller, status CSRF | Runtime API inventory | Perbarui origin/main menjadi main; RefundPayoutException proof complete/scanning sudah MAIN. |
| `api-contracts-operations-finance-outbox-v1.md` | §2 | Departure participant manifest dan roster data | Manifest API | Pertahankan manifest/roster; tidak ada participant public link. |
| `api-contracts-operations-finance-outbox-v1.md` | §3 | TripExecution dan checklist eksekusi | Non-Core-V1 target | Jangan masukkan PRE_TRIP readiness/checklist/evidence ke Core V1; hapus dari active V1 endpoint list. |
| `api-contracts-operations-finance-outbox-v1.md` | §4–§5 | CrewProfile, CrewRoster, distinction from TeamMemberProfile, Departure history | Operations API | Pertahankan roster CRUD; tidak membuat CrewAssignment lifecycle, attendance, atau check-in. |
| `api-contracts-operations-finance-outbox-v1.md` | §6 | Finance summary/expenses, adjustment, reconciliation, report/export | Finance API | Runtime subset vs target harus ditandai; Finance export/report belum tersedia penuh. |
| `api-contracts-operations-finance-outbox-v1.md` | §7 | Outbox, Notification, worker boundary, Admin monitoring/template | Outbox API | Pertahankan delivery semantics, retry/dead-letter, event contracts; worker policy di D9. |
| `api-contracts-operations-finance-outbox-v1.md` | §8–§8.4 | AuditEvent, optional RestrictedEvidence, privacy erasure, Legal Hold, retention | API/security/operations | API routes di D5; policy/privacy di D8; worker/retention operations di D9. RestrictedEvidence tidak diaktifkan untuk NUN V1. |
| `api-contracts-operations-finance-outbox-v1.md` | §9–§13 | Permission catalog, errors, blockers, Finance attachment binary read/archive, MediaAsset cleanup and Finance archive Outbox | D5/D8/D9/D10 | Pertahankan typed source and access rules; tandai Finance archive/Expense attachment sebagai TARGET, bukan runtime. |
| `authentication-and-authorization.md` | §1–§4 | Session, cookie, MFA/TOTP, route availability, permission, step-up | Authentication route appendix; security policy D8 | Pertahankan route, DTO, role catalog, fresh step-up, delegation; policy detail di D8. |
| `authentication-and-authorization.md` | §5–§5.2 | Origin, CSRF token, route-level matrix, missing CsrfGuard controllers, tests | API/security matrix | Route matrix dan evidence di D5; control design/threat model di D8. Gunakan status controller aktual pada main. |
| `authentication-and-authorization.md` | §6–§9 | Production gates, business boundaries, security implementation, status | D8/D10 | Security gates di D8; release evidence di D10; hapus status snapshot duplikat setelah diserap. |

### 8.1 Kontrak API dan status runtime yang wajib konsisten

- Backend `main` memiliki CMS Page, Team Directory, Media Runtime, IAM-014, First Owner bootstrap, dan subset Operations/Finance/Exception.
- CMS Page templates aktif: HOME, ABOUT, CONTACT, POLICY, TEAM_DIRECTORY.
- Catalog product/Pricing/Scheduling, Booking/checkout, Midtrans, dan Private Trip Request/Offer belum menjadi runtime lengkap.
- RefundPayoutException proof upload intent/complete/verify/reject/read terhubung ke Media Runtime; Expense attachment dan PaymentException RETURN_FUNDS proof upload/claim/read belum tersedia.
- RefundPayoutException memiliki lima mutation routes dengan CsrfGuard; route-level CSRF tests khusus controller masih perlu.
- CMS Page/Team Directory HTTP tests dan CMS Media HTTP tests mencakup sebagian CSRF; Catalog Media belum memiliki HTTP test khusus.
- CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException mutation belum memasang CsrfGuard.
- Tidak ada attendance/check-in atau PRE_TRIP readiness checklist pada Core V1.
## 9. Crosswalk section-level — Schema dan Database (D3/D4)

D3 memegang domain meaning, aggregate, lifecycle, dan transaction boundaries. D4 memegang physical PostgreSQL/Prisma schema, tipe field, FK/index/unique/check/trigger, migration, dan preflight. Logical schema boleh dirujuk dua arah, tetapi setiap fakta memiliki satu pemilik.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `domain-model-and-data-ownership.md` | §1–§2 dan seluruh aggregate/domain entity sections | Aggregate ownership, entity relationships, status, lifecycle, data ownership, immutable snapshots | D3 | Jadikan parent domain; hapus salinan field-level DDL yang ada di bagian domain. |
| `domain-model-and-data-ownership.md` | §2.23 MediaAsset/MediaAssetUploadIntent | Purpose, upload-intent lifecycle, immutable source/version, claim/delete boundary | D3/D4/D9 | Domain lifecycle di D3; field/constraint di D4; worker/storage behavior di D9. |
| `domain-model-and-data-ownership.md` | §2.27 Legal Hold dan retensi | Retention/Legal Hold domain boundary, data ownership, erasure vs financial evidence | D3/D8/D9 | Pertahankan aturan bahwa financial facts tidak ikut terhapus saat PII dianonimkan; bedakan MediaAsset-only runtime dari generic retention target. |
| `domain-model-and-data-ownership.md` | status/lifecycle catalog addenda | Allowlisted status, transition owner, terminal state, invalid transition, target vs implemented status | D3/D10 | Deduplicate addenda; satu status catalog normatif. |
| `postgresql-data-dictionary.md` | §1–§10 | Complete table/model inventory, fields, PostgreSQL types, nullability/defaults, PK/FK/unique/index/check constraints | D4 — Data Dictionary |
| `postgresql-data-dictionary.md` | §11–§15 | Implemented MediaAsset purpose baseline, SG-003/SG-004 decisions, Departure manifest/history fields, PostgreSQL-vs-application guarantees, review criteria | D3/D4/D10 |
| `postgresql-data-dictionary.md` | Rekonsiliasi field Booker/participant, DP, SG-001/SG-008 vocabulary | Exact participant identity fields, payment fields, typed purpose, encryption and field semantics | D2/D3/D4/D8 |
| `postgresql-data-dictionary.md` | Target identity-policy abstraction; Finance evidence archive; Retention/Legal Hold cross-audit; M2E/M3E/M3F implementation; duplicate Booker identity section | Future-only schema boundary, archive generations/Outbox/locking, implemented migration provenance, field reconciliation | D3/D4/D8/D9 | Duplicate Booker heading is merged to one canonical field section; historical implementation snapshots are provenance, not current status. D4 owns physical field/constraint definition; D3 owns domain semantics; D8/D9 own security/retention behavior. |
| `postgresql-ddl-design.md` | §1–§12 | DDL types/defaults, FK/delete/update, table definitions, indexes, CHECK/trigger, immutability/audit, creation order, implementation invariant, acceptance, source design, migration order audit | D4 — Database Design |
| `postgresql-ddl-design.md` | Historical SG-001 invariant snapshot; catalog assertion precision; staff invitation/session revocation DDL; password reset/First Owner bootstrap DDL | Migration-specific invariant and identity persistence details | D4/D8/D10 | Historical snapshot is provenance; current DDL and field contract remain D4, security semantics D8, acceptance D10. |
| `postgresql-ddl-design.md` | Target identity-policy DDL; Finance evidence archive/Legal Hold; MediaAsset retention/archive migration; Retention/Finance locking cross-audit | Additive target schema, archive generation, legal hold, exact-version retention, migration/lock dependency | D4/D8/D9 | Retain only unique schema/locking details in D4; operational enforcement D9; security/legal boundary D8. |
| `postgresql-ddl-design.md` | DDL realized on PR #128; schema-gap constraints and migration targets | Historical migration evidence, SG-001/SG-003/SG-004/SG-008 target constraints | D2/D3/D4/D10 | PR evidence is provenance; current implementation status only T; normative schema/invariant remains D4 with domain/business owners D2/D3. |
| `postgresql-logical-schema.md` | §1–§16 | Logical ERD, aggregate relationships, cardinality, ownership, constraints/indexes, transaction/locking, business decision status, implementation criteria | D3/D4 |
| `postgresql-logical-schema.md` | Appendix A and Retention/Finance archive cross-audit | DDL integrity additions, flexible retention target, archive/Legal Hold relationships | D3/D4/D8/D9 |
| `postgresql-logical-schema.md` | Logical schema M2E/M3E/M3F status; SG-001/SG-003/SG-004/SG-008 decisions | Schema evolution provenance, identity/roster/manifest/media-purpose decisions | D2/D3/D4/D8 | Historical main status is provenance; current execution status only T. |
| `schema-implementation-status-and-readiness.md` | §1–§8 | Evidence classes, migration/model inventory, schema gap register, main-vs-target boundary, migration dependency DAG, historical provenance, per-environment readiness, source crosswalk | D4/D10 |
| `schema-implementation-status-and-readiness.md` | Main/PR schema evidence; Prisma migration status; schema/catalog audit; cross-check logical schema/data dictionary/DDL | Exact migration evidence, 120-model/37-migration inventory, catalog assertions and schema parity | D4/T/provenance | Normative schema stays D4; exact current SHA/CI/PR and implementation status only T; old snapshots are provenance. |
| `schema-implementation-status-and-readiness.md` | Populated DB/deployment readiness; DDL readiness/open decisions; schema implementation responsibilities; identity/roster reconciliation; SG dependency/provenance addenda | Per-client preflight, schema owner responsibilities, identity/roster semantics, migration dependency and lock order | D3/D4/D6/D8/D9/D10 | DB/schema requirements D4; domain D3; module responsibility D6; security D8; environment/runbook D9; release acceptance D10. |
| `schema-implementation-status-and-readiness.md` | Duplicate SG decisions/dependency DAG and migrated context/provenance sections | Repeated source history and migration evidence already absorbed into D3/D4 | provenance / delete after verification | No second status register or second schema decision owner is retained. |
| `transaction-specifications.md` | §1–§16 | Global transaction principles, isolation/locking, idempotency, Booking, Private Trip, Capacity, FULL/DP/BALANCE, cancellation/refund/reschedule, Departure manifest/history, expiry worker, Outbox, rollback, concurrency, migration criteria | D3/D4/D10 |
| `transaction-specifications.md` | §17–§18 | Finance reconciliation, statement matching, reporting, Expense lifecycle, FinanceAdjustment | D2/D3/D4/D5/D9/D10 | Business policy D2; source facts/aggregate D3; persistence D4; routes D5; importer/runtime D9; tests D10. |
| `transaction-specifications.md` | §22–§23 | Unified MediaAsset lifecycle/destructive boundary, MediaAsset API gate, Outbox command lifecycle | D3/D4/D5/D8/D9/D10 | Domain ownership D3; schema D4; API D5; purpose/security D8; runtime D9; acceptance D10. |
| `transaction-specifications.md` | Payment/participant confirmed-decision addendum; Retention/Finance locking cross-audit; transaction ownership summary and consistency map | Confirmed DP/participant semantics, archive lock order, cross-domain transaction boundary | D2/D3/D4/D9 | Confirmed business decision D2; transaction/aggregate contract D3; schema/locking D4; retention/archive runtime D9. Historical decision snapshot is provenance. |
| `schema-design-reconciliation-identity-and-roster.md` | §1–§7 | Identity-policy abstraction, TeamMemberProfile/CrewProfile/CrewRoster schema, Booker full-name integrity, CI-comment correction, implementation/acceptance snapshot, preserved invariants | D2/D3/D4/D8/D10/T | Domain and roster ownership D3; physical schema D4; identity/privacy D8; acceptance D10; implementation snapshot/progress T or provenance. |
| `schema-gap-resolution-blueprint.md` | §1–§2 SG-001 | Public Booking participant fields, Booker/participant scope, age/gender/NIK privacy and checkout persistence | D2/D3/D4/D8/D10 | Business policy D2; aggregate D3; fields/migration D4; identity privacy D8; tests D10. |
| `schema-gap-resolution-blueprint.md` | §3–§4 SG-003/SG-004 | PRE_TRIP manual operational model, simple Departure crew roster, no attendance/crew assignment | D2/D3/D4/D6/D10 | Operating decision D2; domain records D3; schema D4; module boundary D6; acceptance D10. |
| `schema-gap-resolution-blueprint.md` | §5–§6 SG-005/SG-006 | Durable RateLimitBucket persistence and MFA challenge expiry index decision | D4/D8/D10 | Persistence D4; security behavior D8; acceptance D10. |
| `schema-gap-resolution-blueprint.md` | §7 SG-008 | MediaAsset purpose/domain classification, association and database guards | D4/D8/D9/D10 | Schema/trigger D4; purpose/security D8; runtime lifecycle D9; test/acceptance D10. |
| `schema-gap-resolution-blueprint.md` | §8–§11, Sequencing dependency, appended M1/M2/M3 realization status | Schema status/consistency, cross-module invariant, open review, migration DAG, dependency sequence, historical PR #128 batch realization | D2/D3/D4/D6/D8/D9/D10/T | Stable migration/schema dependency D4; business/domain/security owners D2/D3/D8; runtime dependency D9; release criteria D10; actual PR/SHA/status only T. Old batch status is provenance. |
| `backend-data-traceability.md` | §1–§3 | Data ownership principles, domain source of truth, field/aggregate/route/event lineage | D3/D4/D5/D6 |
| `backend-data-traceability.md` | §4–§5 | Required module traceability before implementation, data access contract, application/read/write boundaries | D3/D4/D5/D6/D10 |
| `backend-data-traceability.md` | §6–§7 | Contract gaps, additional cross-domain traceability, source-to-use-case/field/route/test mapping | D3/D4/D5/D6/D10 |
| `backend-data-traceability.md` | Schema gap and SG-001 persistence audit addenda | Known schema gap, participant-field persistence, source-to-migration evidence | D3/D4/D10 | Historical audit status is provenance; active implementation status and blockers only T. |
| `cms-media-purpose-isolation-design.md` | §1–§3 | Purpose/visibility allowlist, domain ownership, baseline physical model and scan state | D3/D4/D8/D9 | Business purpose D2; aggregate/association owner D3; schema/triggers D4; security purpose/visibility D8; runtime enforcement D9. |
| `cms-media-purpose-isolation-design.md` | §4–§5 | DB invariant, typed association, upload/read/attach/delivery contracts | D3/D4/D5/D8/D9 | Schema trigger/constraint D4; route/DTO D5; purpose/permission D8; runtime adapter D9. |
| `cms-media-purpose-isolation-design.md` | §6–§8 | Backfill/migration, failure/rollback, database acceptance tests | D4/D8/D9/D10 | Migration D4; security/retention guard D8; runtime operation D9; test ID and acceptance D10. |
| `cms-media-purpose-isolation-design.md` | §9–§12, including duplicate §12 SQL preflight heading | Engineering contract V1, readiness/sequence, decision conclusion, canonical references, SQL preflight evidence | D4/D8/D9/D10/provenance | Normative purpose/schema/security/runtime content is absorbed by D4/D8/D9; acceptance D10; SQL preflight snapshot is provenance and not a second readiness tracker. |
| `private-trip-request-offer-lifecycle-audit.md` | schema invariants and lock-order sections | Request/Offer state, access grant, atomic close, revoke semantics, expiry | D2/D3/D4/D5 | Domain state di D3; business policy di D2; constraint/lock order di D4; route di D5. |
| `departure-trip-execution-lifecycle-audit.md` | manifest/roster/TripExecution data sections | Participant manifest, Departure history, crew roster and no attendance boundary | D2/D3/D4/D5 | Pertahankan manifest/roster; jangan tambahkan attendance/check-in atau PRE_TRIP workflow ke Core V1. |
| `finance-outbox-reconciliation-audit.md` | §1–§6.1 (ringkasan, Finance ownership, cash facts, Expense/adjustment, reconciliation, refund/payout, duplicate cash-out exception) | Business flow, typed cash facts, source attribution, Expense/adjustment, reconciliation and payout rules | D2/D3/D5/D9/D10 | Business policy D2; aggregate/source facts D3; route/DTO D5; importer/payout runtime D9; acceptance D10. |
| `finance-outbox-reconciliation-audit.md` | §7–§10 (Outbox, Notification, locking, audit/access) | Event identity, worker retry, idempotency, lock order, audit, sensitive evidence access | D3/D5/D6/D8/D9/D10 | Event/domain ownership D3; API D5; module/Outbox architecture D6; security D8; worker/runbook D9; test IDs D10. |
| `finance-outbox-reconciliation-audit.md` | §11–§12 and §9–§10 cross-audit addenda | Implementation/acceptance boundaries, immutable reversal, import provenance, Finance export authorization and worker lifecycle | D3/D5/D6/D8/D9/D10 | Unique invariant/contract content diserap ke owner domain; audit narrative is provenance and may be deleted after verification. |
| `finance-outbox-reconciliation-audit.md` | §14 Status implementasi M3C — PR #136 | Historical implementation snapshot and PR evidence | T / provenance | Snapshot PR/status bukan kontrak; exact current status hanya T, sedangkan source audit dihapus setelah technical findings terpetakan. |

### 9.1 Fakta schema dan batas retensi yang wajib konsisten

- `main` memiliki 120 Prisma models dan 37 migration directories pada exact SHA yang tercantum di §1.
- `MediaAsset.storage_object_version` dan `MediaAssetVariant.source_object_version/storage_object_version` menggunakan `varchar(500)`.
- `MediaAssetVariant` adalah derived safe variant, bukan sumber upload/claim domain.
- `TeamMemberProfile.category_code` dan `TeamMemberProfileRevisionMedia.usage_role` menggunakan `varchar(24)`; TeamMemberProfile revision/media schema sudah ada pada `main`.
- `RetentionSubject` pada `main` memakai polymorphic `subject_type/subject_id` dan saat ini digunakan untuk `MEDIA_ASSET`; `RetentionAssignment` menyimpan `retained_until` dan approval reference.
- `DataRetentionPolicy` pada `main` masih memakai `retention_days`; flexible `retention_duration_value` + `retention_duration_unit` DAY/MONTH/YEAR adalah target yang disetujui, belum migration/schema aktif.
- Generic Booking/Participant retention worker dan Finance evidence archive belum tersedia. Media Cleanup Worker yang ada dipertahankan; jangan mengklaim retensi generik sudah implemented.
- `LegalHoldCase`/`LegalHoldSubject` schema tersedia, tetapi Admin create/close workflow dan enforcement lintas domain belum menjadi runtime lengkap.
- Tidak ada cascade delete atas Payment/Refund/Finance/Audit facts; PII erasure tidak boleh menghapus financial facts yang immutable.
## 10. Crosswalk section-level — Business dan Keputusan NUN (D2)

D2 menggunakan dua sumber otoritatif: `business-workflows.md` untuk alur operasional dan `client-decisions-and-open-items.md` untuk register keputusan CONFIRMED. Dokumen brief/audit tidak boleh menjadi tempat kedua untuk mengubah keputusan yang sudah ditutup.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D2 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `business-workflows.md` | §1–§2 | Principles, public catalogue, Team Directory CTA, product browse, One Day Trip naming, transport/accommodation boundaries | D2 — Customer journey | Pertahankan alur dan CTA; tegaskan Tigadewa hanya UX reference, bukan copy/brand/catalog NUN. |
| `business-workflows.md` | §3 | Open Trip checkout, Booker vs participant, participant form per orang, Booking creation, PaymentObligation, allocation, DP/FULL, Midtrans | D2 — Open Trip workflow | Pertahankan checkout satu sesi oleh Booker; tidak ada customer login/OTP/participant link; DP 50% atau FULL 100%; satu PaymentObligation per Booking. |
| `business-workflows.md` | §4 | Private Trip Request/Offer, quote, offer acceptance, capacity, checkout, Booking conversion | D2 — Private Trip workflow | Pertahankan Request/Offer bukan Booking dan tidak menahan kapasitas sebelum acceptance; close semantics dan access grant dihubungkan ke D3/D5. |
| `business-workflows.md` | §5 | Payment lifecycle, provider status, aggregate obligation, one balance payment, H-3 | D2 — Payment business rules | Pertahankan Midtrans automatic, tidak ada customer payment-proof upload/PaymentSubmission/manual routine verification; pelunasan sekali paling lambat H-3. |
| `business-workflows.md` | §6 | Customer cancellation, operator cancellation, instruction expiry, late payment | D2 — Cancellation and expiry | Pisahkan cancellation peserta dari H-3 unpaid forfeiture dan expiry 15 menit instruksi awal FULL/DEPOSIT. |
| `business-workflows.md` | §7 dan §7.1 | Departure manifest, crew roster, PRE_TRIP manual coordination, attendance/check-in boundary, TripExecution scope | D2 — Operations model | Manifest read-only dari Booking CONFIRMED + eligible CapacityAllocation; roster CRUD sederhana. Tidak ada attendance/check-in atau PRE_TRIP readiness/checklist/evidence workflow. TripExecution ON_TRIP/POST_TRIP hanya jika memang disetujui; jangan mengubahnya menjadi attendance system. |
| `business-workflows.md` | §8–§10 | CMS content ownership, Finance boundary, user/security responsibility | D2 — Operating responsibilities | Konten NUN dikelola NUN melalui CMS; Finance V1 adalah recordkeeping/reconciliation, bukan ERP/general ledger. Security policy detail ke D8. |
| `business-workflows.md` | §11–§13 | Domain status summary, exception scenarios, client decision references | D2/D3/D10 | State/status yang bersifat business tetap di D2; technical state machine ke D3; scenario acceptance ke D10. Hapus duplikasi status dan daftar keputusan yang ada di register. |
| `business-workflows.md` | §209–§312 | Manual/Core operating model, packing/preparation content, manifest, roster, TripExecution, cross-domain contracts, acceptance | D2 — Operations V1 | Gabungkan konten unik ke §7; jangan mempertahankan dua versi model operasional yang saling mengulang. |
| `business-workflows.md` | §313–§346 | Manifest, PRE_TRIP, roster boundaries | D2 — Operations V1 | Gabungkan keputusan unik ke §7; hapus duplikasi heading dan acceptance yang sama. PRE_TRIP tetap offline/manual. |
| `business-workflows.md` | §347–§356 | SG-003 schema gap recap | D2/D4 | Business scope (tidak ada PRE_TRIP subsystem) ke D2; schema references ke D4; hapus salinan blueprint yang sudah ada di sumber canonical. |
| `client-decisions-and-open-items.md` | §1–§2.3 | Decision authority, confirmed product formats, CMS/website, per-client architecture, Owner/Admin bootstrap | D2 — Decision register | Pertahankan keputusan CONFIRMED dan owner; hapus pertanyaan yang sudah ditutup. |
| `client-decisions-and-open-items.md` | §3 STATUS SETELAH PERTEMUAN OWNER — 9 Desember 2026 | Meeting status, confirmed decisions, remaining onboarding and engineering inputs | D2/T/provenance | Keputusan CONFIRMED dipindah ke `BusinessDecisions.md`; onboarding inputs yang masih dibutuhkan tetap dicatat sebagai input owner; snapshot meeting/status lama bukan decision owner kedua. |
| `client-decisions-and-open-items.md` | §2.4 dan §2.4.1 | Booker/participant fields, WNI-only, age 17+, gender, NIK privacy, no KTP image, privacy notice and attestation | D2 — Participant/identity decisions; policy detail D8 | Pertahankan persyaratan form dan keputusan bisnis; data classification/encryption/access ke D8. |
| `client-decisions-and-open-items.md` | §2.5 | Midtrans, FULL/DP 50%, one aggregated PaymentObligation, participant allocation, no customer proof upload, admin reconciliation | D2 — Payment decisions | Pertahankan seluruh keputusan; allocation algorithm/ledger technical contract di D3/D4/D5. |
| `client-decisions-and-open-items.md` | §2.6–§2.9 | Operator cancellation, participant cancellation refund schedule, refund channels, reschedule, expiry 15 min, H-3 unpaid balance | D2 — Cancellation/payment decision register | Bedakan dua keadaan: (1) pembatalan peserta mengikuti H-14+ 100%, H-13..H-7 50%, H-6..H-0 0% dari paid-share; (2) H-3 unpaid balance forfeits paid-share and slot, unpaid remainder tidak ditagih. Keduanya tidak boleh digabung. |
| `client-decisions-and-open-items.md` | §2.10, §3.1–§3.5 | PRE_TRIP manual/offline, crew roster simple, no attendance system, ABORTED internal Ops, merchant/domain/contact onboarding, non-blocking decisions | D2 — Operating boundaries and decision register | Pertahankan no PRE_TRIP checklist/readiness/evidence, no attendance/check-in, no ABORTED remedy workflow, and onboarding facts; jangan meminta ulang keputusan final. |
| `client-decisions-and-open-items.md` | §4–§5 | ZiroCraft engineering responsibility, canonical document ownership | D2/T | Pisahkan tanggung jawab keputusan bisnis dari tanggung jawab engineering; status progres ke T. |
| `client-decisions-and-open-items.md` | Team Directory decision (10 Dec 2026) | Team Directory categories GUIDE/ASSISTANT/PORTER/DOCUMENTER/ADMIN, profile fields, CMS publish/unpublish/archive, editorial stats, WhatsApp CTA | D2 — Team Directory decision | Pertahankan scope Rp7.8m, editorial metrics, CTA wording, no review/availability/HR/assignment. Detail schema/API/UI di D4/D5/D7. |
| `client-decisions-and-open-items.md` | CLOSED unpaid-share decision (10 Dec 2026) | CANCELLED participant removes unpaid remainingAmount from collectibleBalance; no transfer to active participants; paid-share still follows cancellation policy | D2 — Payment/cancellation decisions | Pertahankan keputusan CLOSED secara eksplisit; jangan mengubah gross PaymentObligation snapshot atau provider transaction history. |
| `client-decisions-and-open-items.md` | Departure ABORTED boundary | Trip already started then stopped is internal NUN SOP; no automated remedy/refund/reschedule | D2 — Operations boundary | Pertahankan sebagai non-Core-V1 workflow; jangan membuka kembali sebagai open decision. |
| `client-decisions-and-open-items.md` | Contact/brand/onboarding sections | Official social/contact channels, owner/merchant onboarding, domain/hosting outside build price, brand asset onboarding | D2/D7/D9 | Business/configuration facts ke D2; seed/website use ke D7; merchant/hosting runbook ke D9. Jangan hardcode contact values in backend. |
| `client-decisions-and-open-items.md` | SG-001/SG-008 sections | WNI-only, age/gender, no KTP photo, media business boundary | D2/D8/D9 | Business decision ke D2; identity policy ke D8; Media purpose isolation ke D9/D4. Hapus duplicated schema-gap provenance after mapped. |
| `nun-schema-gap-decision-brief.md` | §3–§6 | SG-001 Booking/Checkout, Departure manifest, PRE_TRIP manual model, simple crew roster, and ZiroCraft engineering responsibilities | D2/D3/D4/D6/D8/D10 | Business boundary D2; logical owner/lifecycle D3; schema D4; module responsibility D6; privacy/security D8; acceptance D10. Source brief is absorbed/provenance, not a second decision register. |
| `nun-schema-gap-decision-brief.md` | §1 SG-001 business sections | WNI policy, Booker/participant flow, age, gender, no KTP photo, no customer account | D2 | Gabungkan ke decision register; schema/field details dipindah ke D4. |
| `nun-schema-gap-decision-brief.md` | §2 SG-008 business responsibility sections | Media content ownership, staff responsibility, operational policy vs engineering | D2/D8/D9 | Business ownership ke D2; purpose/security rules ke D8; runtime ke D9. Hapus brief setelah konten terpetakan. |
| `private-trip-request-offer-lifecycle-audit.md` | Request/Offer state, expiry, acceptance, close | PrivateTripRequest, Offer revisions, public access grants, close endpoint, atomic grant revocation and DRAFT/SENT offer withdrawal | D2/D3/D5 | Business lifecycle/meaning ke D2; aggregate/atomicity ke D3; route contract ke D5. Runtime Request/Offer tetap belum tersedia. |
| `departure-trip-execution-lifecycle-audit.md` | Manifest, roster, PRE_TRIP, TripExecution | Departure manifest eligibility, roster CRUD, no attendance/check-in, no PRE_TRIP readiness | D2/D3 | Business operating model ke D2; aggregate state/relationships ke D3. |
| `booking-public-checkout-design.md` | §1–§3 | Checkout purpose, Booker/participant data, NIK/PII, no KTP upload, anonymous checkout context and slots | D2/D7/D8 | Business decisions ke D2; browser form/UI ke D7; privacy controls ke D8. |
| `booking-public-checkout-design.md` | §4–§5 | Checkout API flow, transaction, Booking confirmation, FULL/DP 50%, payment status | D2/D5 | Business flow ke D2; DTO/route/error ke D5; transaction boundary ke D3/D4. |
| `booking-public-checkout-design.md` | §6–§7 | Refund/reschedule, H-14/H-13..H-7/H-6..H-0, H-3, participant allocation, lock/idempotency | D2/D3/D10 | Policy ke D2; ledger/lock algorithm ke D3; scenarios/tests ke D10. |
| `booking-public-checkout-design.md` | §8–§12 | PII, security, migration, acceptance, DP equality probes | D8/D4/D10 | Privacy ke D8; schema/migration ke D4; acceptance/test evidence ke D10. |
| `product-vision-and-requirements.md` | §1–§13 | Product goals, client deployment, actors, capabilities, architecture boundaries, NUN non-goals | D1 | Jadikan product vision parent; business decisions terperinci di D2. |
| `product-vision-and-requirements.md` | §143–§258 | V1 feature matrix, CMS/catalog/booking/operations/finance scope, ownership, release criteria | D1/D2/D7/D10 | Product scope/non-goals di D1; business workflow di D2; UI route di D7; release criteria di D10. |
| `product-vision-and-requirements.md` | §258–§284 | Confirmed business decisions and onboarding materials | D2 | Gabungkan keputusan ke register; hindari salinan kedua dari `client-decisions-and-open-items.md`. |

### 10.1 Keputusan bisnis yang tidak boleh berubah

- Nama resmi format perjalanan satu hari adalah One Day Trip; Camping dan One Day Trip adalah format/pengalaman, bukan model partisipasi. Open Trip dan Private Trip adalah model partisipasi.
- Payment plan hanya FULL 100% atau DP tepat 50% lalu satu kali pelunasan. Tidak ada DP 60%, 70%, 80%, 90%, nominal bebas, atau cicilan bertahap.
- Satu PaymentObligation agregat per Booking; ledger alokasi per peserta dipakai untuk refund/forfeiture, bukan transaksi provider individual.
- Pembatalan peserta: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari paid-share peserta terkait; slot hangus.
- H-3 unpaid balance: paid-share dan slot peserta hangus, unpaid remainingAmount tidak ditagih, peserta lain tidak otomatis ikut hangus.
- Reschedule maksimal satu kali, minimal H-7 sebelum keberangkatan awal, harga sama, tanpa biaya tambahan, sesuai ketersediaan.
- Pembatalan oleh NUN sebelum trip dimulai: Booker memilih 100% refund dana yang diterima atau reschedule tanpa biaya; Admin mencatat pilihan.
- Departure ABORTED setelah trip dimulai adalah SOP/internal NUN, bukan workflow remedy otomatis Core.
- WNI-only adalah policy NUN V1, bukan schema lock universal; NIK 16 digit diketik sebagai teks; tidak ada foto/scan KTP.
- Booker mengisi semua peserta dalam satu checkout; tidak ada customer account, OTP, participant self-service, public participant link, atau customer payment-proof upload.
- PRE_TRIP readiness/checklist/evidence dilakukan manual/offline; tidak ada attendance/check-in system.
- TeamMemberProfile adalah CMS Team Directory; CrewProfile/CrewRoster adalah operasi kru per Departure.
- NUN content, packages, destinations, itineraries, and team data tetap milik NUN dan CMS-managed; Tigadewa hanya UX reference.
- Finance V1 adalah operational recordkeeping/reconciliation, bukan ERP/general ledger/full accounting.
## 11. Crosswalk section-level — Domain Model dan Data Ownership (D3)

D3 menjadi satu-satunya pemilik definisi aggregate, entity, ownership, lifecycle, state machine, dan transaction boundary. D2 memegang arti bisnis; D4 physical schema; D5 API; D6 module/service boundary.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D3 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `domain-model-and-data-ownership.md` | §1 prinsip domain dan ownership | Aggregate owner, cross-module ports, source-of-truth boundaries, no duplicate ownership | D3 — Domain principles | Jadikan parent; pastikan CMS/Catalog/Media/Booking/Finance tidak memiliki lifecycle asset yang sama. |
| `domain-model-and-data-ownership.md` | §2 Booking, Booker, BookingParticipant, CapacityAllocation | Booking aggregate, participant identity, participant lifecycle, capacity ownership, confirmed vs partially paid boundary | D3 — Booking domain | Pertahankan satu Booking/PaymentObligation; satu record per peserta; tidak ada identity merge berdasarkan NIK/nama. |
| `domain-model-and-data-ownership.md` | §2 PaymentObligation, PaymentTransaction, PaymentTransactionParticipantAllocation | Aggregate obligation, provider transaction, stable participant allocation, append-only adjustment, source attribution | D3 — Payment/Finance domain | Pertahankan ledger internal per peserta; provider transaction tetap agregat; alokasi tidak menyatakan siapa yang mengirim uang. |
| `domain-model-and-data-ownership.md` | §2 CancellationRequest, Refund, RefundPayout, PaymentException, RefundPayoutException | Cancellation scope, immutable refund calculation snapshot, one successful payout, attempts vs actual cash-out, typed exception source | D3 — Refund/Exception domain | Pertahankan paid-share, policy snapshot, one-success payout invariant, separate attempt/error facts. |
| `domain-model-and-data-ownership.md` | §2 PrivateTripRequest/Offer | Request/Offer revisions, acceptance, public access grant, close/revoke, expiry, capacity conversion | D3 — Private Trip aggregate | Pertahankan atomic close: revoke access grant dan withdraw DRAFT/SENT offers; Request/Offer bukan Booking dan tidak menahan kapasitas sebelum accepted. |
| `domain-model-and-data-ownership.md` | §2 Departure, DepartureHistory, DepartureCrewRosterEntry, CrewProfile | Departure aggregate, read-only manifest, roster ownership, immutable history snapshot, crew profile separation | D3 — Departure/Crew domain | Tidak ada CrewAssignment lifecycle atau attendance/check-in. TeamMemberProfile tetap CMS, bukan CrewProfile. |
| `domain-model-and-data-ownership.md` | §2 CMS Page, SiteConfiguration, TeamMemberProfile, Catalog | Revision/publish lifecycle, public snapshot, profile categories, Team Directory ownership | D3 — CMS/Catalog domain | TeamMemberProfile adalah CMS aggregate; jangan gabungkan dengan crew operations. SiteConfiguration/Navigation/Gallery management route runtime tetap dibedakan. |
| `domain-model-and-data-ownership.md` | §2 MediaAsset/MediaAssetUploadIntent | MediaModule owns asset metadata/storage lifecycle; domain owns association/source; exact object version, purpose, claim, tombstone | D3 — Media ownership | Pertahankan shared media capability + typed domain association; RestrictedEvidence tidak berubah menjadi MediaAsset. |
| `domain-model-and-data-ownership.md` | §2 Finance/Outbox/Audit | Finance facts, reconciliation provenance, Outbox message identity, append-only audit | D3 — Finance and event domain | Financial facts immutable; Outbox is delivery mechanism, not source of truth; audit actor/provenance preserved. |
| `backend-use-case-catalog.md` | §1–§14 | Reading rules, bootstrap/health/DB, Identity, CMS/Media, Catalog/Pricing, Scheduling/Departure/Capacity, Booking/Private Trip, Payment/Refund, Operations/Crew, Finance, Outbox/Notification/Audit, cross-domain orchestration, open engineering decisions, completion rules | D2/D3/D5/D6/D10 | Business use-case and actor boundaries D2; aggregate/source-of-truth D3; route/DTO D5; application orchestration/module boundary D6; acceptance D10. Open engineering work status only T. |
| `private-trip-request-offer-lifecycle-audit.md` | lifecycle, locking, grant, close semantics | Offer revision, acceptance race, grant revocation, atomic withdrawal, expiry | D2/D3/D4/D5/D10 | State machine ke D3; business semantics ke D2; schema/route/test mapping ke D4/D5/D10. |
| `departure-trip-execution-lifecycle-audit.md` | Departure, TripExecution, manifest, roster, history | Departure lifecycle, roster CRUD, history snapshot, manifest eligibility, no attendance | D2/D3/D4/D5/D10 | Aggregate semantics ke D3; operational boundary ke D2; physical schema/API/test ke parent terkait. |
| `refund-payout-exception-runtime-specification.md` | §1–§4 | Domain boundary, exception state machine/invariants, API/authorization, private Media proof contract | D3/D4/D5/D8/D9 | Domain state D3; schema D4; route D5; permission D8; runtime flow D9. |
| `refund-payout-exception-runtime-specification.md` | §5 acceptance and test evidence | Exceptional payout proof, VERIFIED/REJECTED, canonical payout uniqueness, idempotency, and private proof access | D10 | PAY-REFUND-020..022 dimiliki D10; `PayoutExceptions.md` kini hanya merujuk katalog acceptance D10. |

### 11.1 Domain invariants yang wajib tetap konsisten

- Satu Booking memiliki satu PaymentObligation agregat; participant-level paid-share/forfeiture/refund dihitung melalui internal allocation ledger.
- Booking dapat CONFIRMED setelah DP 50% diverifikasi sementara PaymentObligation masih PARTIALLY_PAID; keduanya adalah lifecycle berbeda.
- Peserta adalah record individual dengan opaque reference; jangan merge participant berdasarkan nama/NIK.
- CANCELLED participant mengeluarkan unpaid remainingAmount dari collectibleBalance; peserta ACTIVE lain tidak menanggung unpaid share tersebut.
- H-3 unpaid forfeiture adalah state/decision berbeda dari voluntary cancellation policy; jangan gabungkan keduanya.
- Request/Offer bukan Booking; accepted Offer baru dapat dikonversi ke Booking sesuai transaction boundary.
- Private Trip close harus revoke grant dan withdraw DRAFT/SENT offers secara atomik.
- TeamMemberProfile adalah CMS Team Directory; CrewProfile/CrewRoster adalah operations roster; tidak ada automatic guide assignment.
- Manifest adalah read model peserta terdaftar; bukan attendance/check-in.
- Departure ABORTED setelah trip dimulai adalah internal NUN SOP, bukan automated remedy workflow.
- MeetingPoint dipilih saat Booking dari opsi konfigurasi produk/Departure yang valid; pilihan yang disetujui disimpan sebagai snapshot Booking dan tidak berubah ketika konfigurasi katalog diperbarui.
- TripExecution merepresentasikan pelaksanaan aktual saat Departure dimulai; bukan PRE_TRIP preparation/readiness. Checklist V1 hanya ON_TRIP/POST_TRIP bila disetujui, bukan attendance/check-in.
- `CrewAssignment` yang ada pada schema adalah fakta kru aktual yang terpisah dan deferred; tidak digunakan/dibuat/diekspose pada runtime/API NUN V1. Roster sederhana per Departure menggunakan DepartureCrewRosterEntry.
- MediaModule memiliki MediaAsset/MediaAssetUploadIntent lifecycle; domain module memiliki source/association ownership.
- Finance facts, payout attempts, reconciliation, and audit records bersifat append-only sesuai kontrak; tidak ada cascade delete atas financial history.
## 12. Crosswalk section-level — Arsitektur dan Backend (D6)

D6 menjadi satu-satunya pemilik system topology, modular-monolith boundaries, per-client isolation, module ownership, dependency DAG, technology decisions, dan integration architecture. D6 tidak boleh menyatakan domain runtime tersedia hanya karena schema atau API design sudah ada.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D6 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `backend-system-architecture.md` | §1–§4 | Modular Monolith, per-client backend/DB isolation, deployment boundary, module ownership, no multi-tenant SaaS/control-plane | D6 — System architecture | Jadikan parent architecture; bedakan deployment per client dari reusable product platform. |
| `backend-system-architecture.md` | module map and dependency sections | API bootstrap, Identity, CMS, Media, Catalog, Pricing, Scheduling, Booking, Payment, Operations, Crew, Finance, Outbox, Audit ownership | D6 — Module topology | Update runtime map dengan exact main; jangan menganggap Catalog/Pricing/Booking full runtime tersedia. |
| `backend-system-architecture.md` | permission and application boundary sections | Permission namespace, role vs permission, resource scope, application service ownership, no direct cross-module table writes | D6/D8 | Module boundary di D6; authorization policy/matrix di D8. |
| `deployment-and-data-isolation.md` | per-client installation and database sections | One backend + isolated DB + secrets/provider/storage/backup domain per client, no shared tenant partitioning | D6/D9 | Architecture invariant ke D6; concrete provisioning/restore runbook ke D9. |
| `deployment-and-data-isolation.md` | proxy, Origin, CSRF, cookie, provider callback sections | Trusted proxy, exact origin allowlist, cookie session, synchronizer token, provider signature/replay | D6/D8/D9 | Trust boundary di D6; security control di D8; environment config/runbook di D9. |
| `deployment-and-data-isolation.md` | workload identity and database capability sections | SYSTEM_WORKER trusted bootstrap, no caller-supplied identity, Finance SYSTEM_IMPORT exception, Media DB capability roles | D6/D8/D9 | Architecture/capability boundary di D6; permission/security di D8; DB identity provisioning di D9. Jangan membuat role per job tanpa kebutuhan. |
| `technology-selection.md` | runtime, language, framework, database, package management | Node/TypeScript/NestJS, Prisma, PostgreSQL, Rush/pnpm, test/tooling choices and rationale | D6 — Technology decisions | Pertahankan versi/pin yang benar-benar dipakai di main; bedakan keputusan aktif dari opsi masa depan. |
| `engineering-quality-strategy.md` | coding standards and CI pipeline | TypeScript conventions, layering, dependency rules, lint/typecheck/build, schema validation, migration/test gates | D6/D10 | Architecture/code standards ke D6; release/test gates ke D10; jangan menyalin pipeline di banyak README. |
| `backend-module-implementation-blueprint.md` | §1–§3 | Purpose/usage, NestJS module structure standards, module map and implementation status snapshot | D6/T/D10 | Module boundary and target architecture D6; current status/evidence T; acceptance D10. |
| `backend-module-implementation-blueprint.md` | §4–§13 | API bootstrap/Health/DB, Identity, CMS/Media, Catalog/Pricing, Scheduling/Departure/Capacity, Booking/Private Trip, Payment/Refund, Operations/Crew, Finance, Outbox/Notification/Audit module boundaries | D5/D6/D8/D9 | Route/DTO D5; module/application boundaries D6; security D8; runtime/worker/operations D9. |
| `backend-module-implementation-blueprint.md` | §14–§17 | Transaction/dependency rules, module readiness, definition of done, schema gaps blocking domain implementation | D3/D4/D6/D10 | Transaction/aggregate D3; schema D4; module boundary D6; acceptance/release D10. |
| `backend-module-implementation-blueprint.md` | Urutan implementasi; Durable module sequencing and dependency principles; migrated workplan provenance | Module dependency order, no duplicate persistence, reuse existing main runtime, source plan provenance | D6/D10/T/provenance | Stable dependency constraints D6/D10; live progress only T; migrated source narrative is provenance. |
| `backend-module-integration-contracts.md` | §1–§12 | Module communication/ownership, internal workload identity, application ports, orchestration, transaction/lock context, Outbox envelope, delivery/retry/failure, error contract, observability, integration tests, dependency/activation, MediaAsset integration | D6/D8/D9/D10 | D6 owns modular-monolith/module boundaries; D8 owns workload trust; D9 owns runtime/Outbox worker behavior; D10 owns integration test IDs and acceptance. |

### 12.1 Arsitektur dan runtime boundaries yang wajib konsisten

- Arsitektur tetap Modular Monolith; setiap client mendapat deployment/backend dan database terisolasi, bukan shared multi-tenant SaaS/control-plane.
- Rush + pnpm sudah menjadi bagian toolchain repository backend saat ini; bukan pekerjaan baru yang harus dimulai sebelum dokumentasi selesai.
- CMS Page, Team Directory, Media Runtime, IAM-014, First Owner bootstrap, dan Backup manual tersedia pada `main`; jangan mendesain ulang persistence/runtime yang sudah ada.
- Catalog Media API bukan Destination/TravelProduct/Pricing/Scheduling runtime lengkap.
- CrewProfile/CrewRoster adalah operasi kru; TeamMemberProfile adalah CMS Team Directory.
- Media Scan/Variant/Cleanup/Cache Invalidation berjalan dalam batas Media Runtime yang sudah ada; jangan menambah service/worker/queue baru tanpa kebutuhan yang terukur.
- Finance `SYSTEM_IMPORT` adalah CLI principal khusus yang dibuktikan kebutuhan SQL/session_user; jangan menggeneralisasi role terpisah untuk semua worker.
- Outbox adalah durable delivery mechanism; bukan sumber kebenaran domain atau credential.
- Frontend repository terpisah; backend API readiness tidak sama dengan frontend readiness.
## 13. Crosswalk section-level — Frontend Experience dan Integrasi (D7)

D7 adalah kontrak frontend untuk repository terpisah. D7 tidak menyatakan halaman UI tersedia hanya karena backend route ada. Setiap status backend MAIN, frontend SCAFFOLD, frontend INTEGRATED, browser-test PASS, dan staging evidence harus dibedakan.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D7 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `frontend-integration-specification.md` | §1–§2 | Repository frontend authority, route baseline, design direction, shared UI/API principles | D7 — Frontend baseline | D7 owns frontend source/route/design contract. Current scaffold/implementation status belongs only T, not this specification. |
| `frontend-integration-specification.md` | §3–§5 | Checkout context, Booker/participant form, NIK text-only, attestation, Open Trip/Private Trip flow, payment, error/retry/idempotency | D7 — Public checkout UX | Preserve flow/field/error/loading/recovery; no customer account/OTP/public participant link; API DTO remains D5 owner. |
| `frontend-integration-specification.md` | §6–§6.3 | Public Team Directory, Admin `/cms/team-members`, TeamMemberProfile wire contract, revision/media associations, preview/publish | D7 — Team Directory UI | Keep CMS/Team Directory UI behavior, envelope boundaries, CSRF/no-store/safe preview and permission consumer contract. Backend runtime status belongs T. |
| `frontend-integration-specification.md` | §7–§8 | CMS/Catalog Media Library, upload intent, raw bytes, complete/rescan/make-public, variant states, private/public delivery | D7 — Media UI | UI consumes D5 API and D8 purpose policy; do not use CMS media endpoint across purposes. |
| `frontend-integration-specification.md` | §7.3 | Payment, Refund, Finance attachment | D7 — Finance evidence UI | UI must consume only implemented API contracts; unsupported routes must not be invented. Backend implementation status belongs T. |
| `frontend-integration-specification.md` | §9–§10 | Accessibility, privacy, CSRF/cookie, browser storage, component boundaries, frontend state ownership | D7/D8 | UI implementation rules D7; security policy D8; no business calculation/authority in browser. |
| `frontend-integration-specification.md` | §11–§12 | Acceptance checklist and canonical references | D7/D10 | UI behavior/visual/accessibility criteria D7; automated test IDs and release evidence D10. |
| `frontend-integration-specification.md` | §13, duplicate headings, §365–§527 | Admin Identity login/MFA/reset/change password, staff invitation/lifecycle, session revoke, RBAC, Owner bootstrap | D7/D8/D10 | Consolidate duplicate identity sections; UI flow D7, security contract D8, test IDs D10. |
| `frontend-integration-specification.md` | §518–§807 and appended sitemap/Team Directory/provenance headings | Sitemap, URL, SEO, route acceptance, public/admin origins, responsive/metadata, Team Directory public/Admin, source provenance | D7/D10/provenance | Sitemap and UI route behavior D7; test acceptance D10; duplicate sitemap sections merged; source-analysis context provenance. |
| `booking-public-checkout-design.md` | checkout form and participant UI sections | Booker/participant input, slot selection, NIK text-only, validation, DP/FULL selection, error recovery | D7/D2/D5/D8 | UX and form behavior ke D7; business policy ke D2; DTO/error ke D5; privacy ke D8. Hapus salinan kontrak API yang sama. |
| `product-vision-and-requirements.md` | §3.2, §5, §9, V1 feature matrix | CMS content ownership, public website capabilities, Team Directory, admin route, design/non-goal boundaries | D1/D7 | Product requirement ke D1; route/UI acceptance ke D7. Public pages harus CMS-managed; jangan hardcode NUN packages/destinations/vision content. |
| `tiga-dewa-adventure-analysis.md` | §2–§8 | Public navigation patterns, trip catalogue/detail, trust content, team profiles, FAQ/gallery/legal pages | D1/D7 | Ambil pola UX yang relevan saja; jangan menyalin copy, brand, package, prices, content, business lines, or workflow. |
| `tiga-dewa-adventure-analysis.md` | §9–§11 | Recommendation summary and pages reviewed | D1/D7 | Simpan hanya pola UX yang dipakai dan batas verifikasi; hapus URL/copy reference yang tidak memengaruhi desain NUN. |
| `api-contracts-cms-catalog-scheduling-v1.md` | Team Directory/CMS/Media routes | Request/response DTO, pagination, envelope, media association, publish | D5/D7 | API contract di D5; UI consumption and rendering states di D7. |
| `api-contracts-booking-payment-v1.md` | Checkout/Booking/Payment/Private Trip routes | Request/response, access grants, idempotency, payment status | D5/D7 | D5 owns wire contract; D7 owns user journey and client-side handling only. |
| `identity-security-implementation-specification.md` | session/MFA/CSRF/privacy controls | Session and MFA authority, sensitive data masking, cookie/CSRF rules | D8/D7 | Security requirements di D8; frontend interaction and user messaging di D7. |
| `cms-publication-versioning-media-audit.md` | Team Directory publication and media preview sections | Revision preview, publication safety, private draft media, public variants | D5/D7/D8/D9 | UI behavior ke D7; API contract D5; permission D8; variant/runtime D9. |

### 13.1 Frontend readiness yang wajib konsisten

- Frontend repository terpisah: `Youuzzi/ZiroCraft-Travel-Frontend`, baseline `2f1201ed1ccfa298602e6f9f37af457de4df3ae4`.
- Route yang ditemukan: `/`, `/destinations`, `/packages`, `/dashboard`, `/dashboard/[section]`, `/login`; Home/Destinations/Packages masih statis/empty-state, Dashboard placeholder, Login belum menyelesaikan MFA/session.
- Belum ada CMS Admin, Team Directory UI, Media Library/uploader, Booking/Checkout, Finance, Crew/Operations UI, automated test files, atau browser E2E.
- Public website tidak menampilkan Login. `/login` adalah entry point Admin terpisah; tidak ada customer login, OTP, participant portal, atau public participant link.
- Semua konten NUN (vision, destination, package, itinerary, team) harus berasal dari CMS/Catalog; jangan gunakan hardcoded content sebagai fallback sumber kebenaran.
- Admin mutation memakai cookie credentials dan `X-CSRF-Token` dari session yang sama; token hanya di memory, tidak localStorage/sessionStorage/query cache/URL/log.
- Response envelope CMS/Team Directory berbeda dari Media Library; parser API harus mengikuti kontrak tiap domain.
- Arah visual: Premium Adventure Editorial; charcoal/black-white, forest green, gold, warm neutral; serif headings dan sans-serif UI; tanpa terracotta/clay, gradient, atau generic rounded-card-heavy layout.
- Accessibility, keyboard interaction, responsive, SEO metadata dari published CMS snapshot, error/loading/empty states, dan browser E2E adalah release acceptance, bukan nice-to-have.
## 14. Crosswalk section-level — Security, Privacy, Identity, dan Authorization (D8)

D8 menjadi satu-satunya pemilik security policy, privacy/data classification, identity/session/MFA, authorization, CSRF, trusted proxy, key custody, audit/redaction, dan Media purpose isolation. D5 hanya menyimpan wire contract dan route-level permission requirement.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D8 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `identity-security-implementation-specification.md` | §1–§6 | Session token/cookie, MFA_PENDING, TOTP anti-replay, recovery codes, step-up freshness, password/invitation lifecycle | D8 — Identity/session/MFA | Jadikan parent identity security; pertahankan atomic counter consumption, cookie flags, session rotation, recovery and lockout semantics. |
| `identity-security-implementation-specification.md` | §7 dan §194–§201 | Origin, CORS, CSRF synchronizer token, trusted proxy, Referer fallback, cookie/capability binding | D8 — Browser security | Pertahankan exact control; CORS/Origin policy bukan pengganti CSRF token; update missing CsrfGuard list sesuai source main. |
| `identity-security-implementation-specification.md` | §8–§10 | Durable rate limit, MFA secret encryption/key rotation, AuditEvent taxonomy, allowlist, redaction, no sensitive data in logs | D8 — Security controls and audit | Pertahankan key custody/rotation/recovery requirements; jangan menganggap encrypted MFA storage berarti production key recovery siap. |
| `identity-security-implementation-specification.md` | §11–§15 | IAM-014 role catalog/delegation, staff lifecycle, password reset/change, First Owner bootstrap, PostgreSQL security tests, deployment gates | D8/D10 | Policy dan permission ke D8; test IDs/evidence ke D10; provisioning/runbook ke D9. |
| `identity-security-implementation-specification.md` | §458–§508 | NIK input/protection, no KTP photo, no TemporaryRestrictedUpload, RestrictedEvidence not active for NUN V1 | D8 — Identity privacy | Pertahankan NIK string 16 digit encrypted/masked/audited; no KTP image, no KTP upload, no RestrictedEvidence KTP workflow. |
| `identity-security-implementation-specification.md` | §509–§588 | Identity schema reconciliation, target fields, migration notes, duplicate append sections | D8/D4 | Identity privacy decision ke D8; field/schema ke D4; hapus duplicate appendix setelah konten unik diserap. |
| `backend-authorization-matrix.md` | §1–§3 | Actor, public capability, Admin session, workload identity, permission catalog, resource scope, no cross-booking leakage | D8 — Authorization model | Jadikan permission/authorization parent; satu permission catalog yang cocok dengan source/migration. |
| `backend-authorization-matrix.md` | §3.1–§3.2 | Owner/Admin baseline grants, IAM-014 delegation ceiling, grant/revoke, self-target denial, fresh step-up, idempotency | D8 — Role lifecycle | Pertahankan exact constraints; role assignment current-state table bukan audit history; AuditEvent append-only. |
| `backend-authorization-matrix.md` | §4–§6 | Control separation, step-up policy, authorization decision algorithm, object/resource scope | D8 — Enforcement algorithm | Pertahankan fail-closed rules, permission + resource ownership checks, no client-supplied tenant identity. |
| `backend-authorization-matrix.md` | §7 | Negative authorization test matrix | D8/D10 | Policy cases di D8; executable test IDs/evidence di D10. |
| `backend-authorization-matrix.md` | §8, §330–§380 | Configuration, CMS boundary, purpose isolation, Finance reversal, evidence access, Media lifecycle, API edge | D8/D9/D10 | Security boundary di D8; media/operations in D9; test evidence in D10. Remove archive-backed Finance access design if not V1. |
| `authentication-and-authorization.md` | §1–§9 | Route auth, cookie/session, MFA, CSRF, role, error, implementation status | D5/D8 | Route-level contract di D5; security policy di D8; hapus salinan status setelah crosswalk. |
| `identity-access-audit-trail.md` | §1–§7 | Identity/RBAC/session/MFA, participant PII, RestrictedEvidence, AuditEvent | D8/D4/D5 | Identity policy di D8; schema ke D4; API contract D5. Update IAM-014/First Owner status menjadi MAIN. |
| `identity-access-audit-trail.md` | §8–§10 | Historical data, retention, Legal Hold, operational/legal owner inputs | D8/D9/D10 | Policy dan privacy ke D8; operational controls ke D9; legal basis/provisioning gate ke D10. |
| `cms-publication-versioning-media-audit.md` | §1–§7 | CMS revision ownership, TeamMemberProfile, media purpose, public delivery, private draft media | D4/D8/D9 | Schema/association ke D4; security/purpose ke D8; runtime ke D9. TeamMemberProfile runtime MAIN setelah PR #137 merge. |

### 14.1 Security findings yang wajib tetap konsisten

- Nama konfigurasi runtime yang benar: `CSRF_HMAC_KEY` dan `CORS_ORIGINS`. `CSRF_HMAC_KEY_V1` dan `APP_ALLOWED_ORIGINS` bukan alias runtime yang didukung.
- `CsrfGuard` belum dipasang pada mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException. Origin policy middleware tidak menggantikan synchronizer-token guard.
- CMS Page, Team Directory, CMS/Catalog Media, IAM-014 role grant/revoke, dan RefundPayoutException memasang CsrfGuard pada mutation routes; route-level negative tests belum merata.
- NIK adalah string 16 digit menurut policy NUN, encrypted at rest, masked in UI, audited on access, dan tidak masuk URL/log/analytics. Tidak ada foto/scan KTP, KTP_FRONT, TemporaryRestrictedUpload, atau RestrictedEvidence KTP.
- RestrictedEvidence tetap subsistem generik terpisah dan tidak aktif untuk checkout NUN V1. Bukti refund dan lampiran Finance menggunakan private MediaAsset purpose yang sesuai.
- `PAYMENT_PROOF` tetap generic manual-payment extension; tidak digunakan untuk customer upload pada NUN V1 karena pembayaran NUN menggunakan Midtrans.
- `RetentionSubject`/`RetentionAssignment` current runtime hanya digunakan untuk MEDIA_ASSET. Generic Booking/Participant retention dan Finance archive bukan implemented runtime.
- `LegalHoldCase`/`LegalHoldSubject` schema tersedia; Admin workflow create/close dan enforcement lintas domain belum tersedia sebagai runtime lengkap.
- First Owner adalah satu akun Owner nyata yang dibuat melalui deployment/bootstrap command; tidak ada public signup, shared/default credential, atau bypass MFA.
## 15. Crosswalk section-level — Runtime, Operasi, Deployment, dan Recovery (D9)

D9 menjadi satu-satunya pemilik runtime behavior, worker policy, storage/scanner, provisioning, environment variables, database workload identities, backup/recovery, importer, operational runbooks, monitoring, dan incident boundary. Schema/API/security detail dirujuk ke D4/D5/D8.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D9 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `booking-runtime-implementation-specification.md` | §1–§15 checkout context, Booker/participant intake, Booking creation, Private Trip Offer conversion, payment plan/expiry, security, failure, observability, acceptance ownership | Anonymous checkout orchestration, Booker access grant, participant slot, immutable Booking snapshot, atomic resource creation, payment confirmation boundary, reconciliation/failure handling | D9/D3/D4/D5/D6/D10 | Runtime orchestration dan operational dependency ke `BookingRuntime.md`; aggregate/lifecycle ke D3, physical schema D4, route/DTO D5, module boundary D6, test/acceptance D10. |
| `cms-runtime-implementation-specification.md` | §1–§3, §5–§7, §9–§11, TeamMemberProfile CMS ownership/Admin lifecycle | CMS architecture/schema/revision transactions, application module structure, API/auth boundary, Outbox/audit, V1 exclusions, runtime baseline and activation gates, Team Directory lifecycle | D3/D4/D5/D7/D8/D9/D10 | Domain/revision ownership D3; schema D4; route D5; UI D7; permission/media purpose D8; runtime D9; acceptance D10. |
| `cms-runtime-implementation-specification.md` | §4 media adapter/lifecycle, revision media associations, preview/public delivery | CMS typed-port boundary, CMS_CONTENT ownership, immutable revision association, TeamMemberProfile ACTIVE/published-pointer gate, template media roles | D9/D5/D7/D8/D10 | Shared MediaStoragePort/upload/scan/variant/delivery/cleanup contract ke `MediaRuntime.md`; CMS-specific association/revision behavior tetap `CMSRuntime.md`; route D5, UI D7, purpose/permission D8, test IDs D10. |
| `cms-runtime-implementation-specification.md` | §8 test matrix and acceptance criteria | CMS Page, Team Directory, Catalog Media, publication, scanner, and media visibility test scenarios | D10 | Seluruh 36 test ID pada tabel D9 lama diverifikasi ada di D10; tabel duplikat di `CMSRuntime.md` telah diganti dengan rujukan D10. |
| `media-runtime-implementation-specification.md` | §1–§3 | Authority/source of truth, runtime scope/exclusions, canonical purpose and visibility policy | D3/D4/D8/D9 | Domain ownership D3; physical fields D4; purpose/security D8; runtime enforcement D9. |
| `media-runtime-implementation-specification.md` | §4 and §8–§11, including §11.1 | Logical components/MediaStoragePort, upload lifecycle, API integration, public/private delivery, cleanup/retention/Legal Hold, API/Outbox enforcement | D4/D5/D8/D9/D10 | Shared MediaStoragePort and lifecycle owned by D9 `MediaRuntime.md`; schema D4; routes D5; purpose/permission D8; test IDs/acceptance D10. |
| `media-runtime-implementation-specification.md` | §5–§7 | Vendor-neutral engineering direction, provider preflight/target, file verification and safety policy | D9/D8 | Runtime/provider and file handling D9; security and purpose boundaries D8. Provider values remain deployment inputs, not guessed defaults. |
| `media-runtime-implementation-specification.md` | §12–§16 and appended Stable Media runtime architecture and acceptance | Security/privacy, activation sequence, operational acceptance, infrastructure decisions, canonical references, stable architecture/worker/variant profiles | D8/D9/D10 | Security/privacy D8; runtime/provisioning D9; acceptance D10; unresolved environment values remain D9 inputs; status/evidence only T. |
| `media-runtime-implementation-plan.md` | §1–§5, §6–§7 | Media scope, module boundaries, local/provider choice, dependency sequence, implementation order, exclusions | D9/D10 | Runtime design and provisioning constraints D9; stable acceptance/dependency gate D10; remove plan source after unique details are verified in those owners. |
| `media-runtime-implementation-plan.md` | §6.1 implementation status and remaining work | Exact main runtime, tests, remaining Finance attachment/PaymentException proof, Gallery/Navigation/Catalog, staging gaps | T/provenance | Status/PR/SHA/remaining work is tracker-only T; stable runtime gaps and acceptance criteria are D9/D10. Snapshot history is provenance, not a second tracker. |
| `media-runtime-provisioning.md` | §1–§7 DB identities and capability roles | Scanner, variant, cleanup, delivery manager, public read DB identities; optional provider cache invalidation; media_retention_manager NOLOGIN group | D9/D8 | Pertahankan least-privilege SQL grants; jangan membuat login per role tanpa kebutuhan. Cache invalidation DB URL hanya untuk provider mode, bukan filesystem lokal V1. |
| `media-runtime-provisioning.md` | §8–§10 upload capability and private preview | Raw upload method/headers, short-lived capability, safe Admin preview, no storage key exposure | D9/D7/D8 | Provisioning/adapter di D9; UI flow di D7; access control di D8. |
| `media-runtime-provisioning.md` | §11–§14 public delivery/CDN/read identity | Local public route, safe variants only, exact version, no-store, public-read DB role, provider/CDN optional adapter | D9/D8 | Local NUN V1 uses backend public delivery without external CDN; preserve proxy/cache headers and DB checks. |
| `media-runtime-provisioning.md` | §15–§19 ClamAV, variant, scanner Outbox | ClamAV adapter, host/port, byte limits, JPEG/PNG, worker batch/lease/retry, dead-letter | D9/D10 | Keep exact runtime defaults and worker policies; do not invent external scanner/storage requirement for local mode. |
| `backup-and-recovery-v1.md` | §1–§5 target recovery set and verification | PostgreSQL + Media Storage consistency, encryption, HMAC/checksum, verification, no arbitrary CMS restore | D9/D10 | Keep target recovery contract but label only manual local create/verify as MAIN. |
| `backup-and-recovery-v1.md` | §6–§10 Admin export, controlled restore, quarantine, post-restore checks | Admin export target, operator-only restore, quarantine, session invalidation, Owner/RBAC/MFA, Outbox/provider reconciliation, Legal Hold checks | D9/D10 | Restore workflow remains target; do not claim controlled restore/PITR/drill available. |
| `backup-and-recovery-v1.md` | §11–§12 local runtime and deployment decisions | `backup:runtime create/verify`, env vars, maintenance confirmation, artifact verification, RPO/RTO/owner decisions | D9 | Current main supports manual local create/verify only; scheduler, offsite, atomic DB/media snapshot, restore orchestrator and drill absent. |
| `finance-reconciliation-importer.md` | trust boundary and command configuration | SYSTEM_IMPORT CLI principal, dedicated PostgreSQL login, source identity, strict configuration, no HTTP endpoint | D9/D8 | Keep as a narrowly scoped CLI boundary; no generic background worker or Admin upload path. |
| `finance-reconciliation-importer.md` | input validation and transaction/idempotency | 160-character workload ID limit, normalized statement identity tuple, per-row transaction, idempotency, AuditEvent, partial-batch result, and exit code | D9/D10 | Runtime/importer contract ke D9; parser/SQL tests and acceptance ke D10. Tidak ada dry-run mode atau parser file bank/provider pada kontrak saat ini. |
| `operational-readiness-specification.md` | §1–§4 topology, environments, secrets, DB identities, migration/release | Per-client deployment, environment separation, secrets, database URLs, migration order, CI evidence | D9/D10 | Deployment/config/runbook ke D9; release gate/evidence ke D10. |
| `operational-readiness-specification.md` | §5–§8 health, workers, identity, callbacks, storage, observability | Active workers, workload identity, provider callback signature, storage, logs, metrics, alerts | D9/D8/D10 | Runtime/operations ke D9; security policy D8; test/alert evidence D10. |
| `operational-readiness-specification.md` | §9–§13 backup, incident, runbook, production checklist, environment gates | Backup/restore, incident response, owner/on-call, production go-live checklist, unresolved deployment values | D9/D10 | Runbook and operational controls ke D9; go-live evidence ke D10; no invented provider/SLO/retention duration. |
| `operational-readiness-specification.md` | appended retention/archive and Media lifecycle sections | Generic retention target, Finance archive design, MediaAsset lifecycle gates, trusted proxy/workload boundaries | D8/D9/D10 | Keep MediaAsset runtime gates; remove Finance archive worker/generation from Core V1; generic retention remains target pending policy/legal basis and separate approval. |

### 15.2 Pemilik kontrak D9–D10

| Topik/keputusan | Pemilik normatif atau teknis | Dokumen consumer/pendukung |
|---|---|---|
| Booking checkout context, Booker grant, participant intake, transaksi Booking, payment-confirmation boundary, failure/reconciliation | D9 — `BookingRuntime.md` untuk runtime orchestration; D2 untuk policy bisnis; D3 untuk aggregate/lifecycle | D4 schema, D5 API, D6 module boundaries, D7 UI, D8 security, D10 acceptance |
| CMS Page, SiteConfiguration, Team Directory revision/publication, preview, cache behavior | D9 — `CMSRuntime.md` | D3 aggregate, D4 schema, D5 API, D7 UI, D8 permission/media purpose, D10 acceptance |
| Media upload/scan/variant/delivery/cleanup/MediaAsset retention | D9 — `MediaRuntime.md`; provisioning detail D9 — `RuntimeSetup.md` | D4 schema, D5 API, D8 purpose/visibility/Legal Hold access, D10 acceptance |
| RefundPayoutException state dan proof runtime | D3 owns domain state; D9 — `PayoutExceptions.md` owns runtime integration | D4 schema, D5 route, D8 permission, D10 test ID/acceptance |
| Backup set, CLI create/verify, restore quarantine dan recovery controls | D9 — `BackupRecovery.md` | D10 owns acceptance IDs dan release criteria; T records actual run/evidence |
| Finance reconciliation importer trust boundary, CLI, normalization, transaction, idempotency | D9 — `FinanceImporter.md` | D8 workload identity; D10 parser/SQL acceptance |
| Per-client provisioning, environment, secret/config, health, worker activation, monitoring, incident/runbook | D9 — `RuntimeSetup.md` dan `OperationalReadiness.md`; deployment topology principle D6 | D8 security controls; D10 release gates; T actual environment status/evidence |
| Test ID, test layer, scenario, acceptance, traceability, CI/release criteria | D10 — `TestingStrategy.md` | D1–D9 adalah requirement/contract owners; T menyimpan hasil aktual |
| Progres implementasi, PR/commit/SHA, CI run, blocker, tanggal verifikasi | T — `ImplementationProgress.md` | D9/D10 tidak menyimpan status eksekusi harian |

### 15.1 Runtime dan deployment boundaries yang wajib konsisten

- Local NUN V1 menggunakan persistent local filesystem, ClamAV (`MEDIA_CLAMAV_HOST` default `127.0.0.1`, `MEDIA_CLAMAV_PORT` default `3310`), JPEG/PNG local variants, dan backend public delivery tanpa CDN eksternal.
- Active local media workers: MediaScanWorker, MediaVariantWorker, dan MediaCleanupWorker. MediaCacheInvalidationWorker adalah provider-mode capability; pada local mode public read memeriksa PostgreSQL per request dan menggunakan `no-store`, sehingga cache invalidation gateway/DB URL tidak diperlukan.
- Scanner policy yang terverifikasi: lease 45 detik, batch maksimal 10, retry dengan exponential backoff, dead-letter setelah 8 attempt.
- Variant policy yang terverifikasi: lease 90 detik, batch maksimal 5, exact source object version/checksum, safe variants `PUBLIC_THUMBNAIL` dan `PUBLIC_DISPLAY`.
- Cleanup policy yang terverifikasi: lease 120 detik, batch maksimal 3, maksimal 8 attempt, cleanup hanya setelah reservation, exact version, no association, no active hold, dan MediaAsset retention eligibility.
- MediaAsset retention saat ini hanya MEDIA_ASSET. Jangan membuat generic Booking/Participant retention worker atau Finance archive worker sebagai bagian V1.
- Backup runtime `backup:runtime create` dan `verify` tersedia di main untuk recovery set lokal terenkripsi. Tidak tersedia scheduler, off-site copy, PITR, controlled restore orchestration, snapshot atomik DB/media, atau restore drill.
- Finance importer adalah command `SYSTEM_IMPORT` dengan login PostgreSQL khusus karena trigger memvalidasi `session_user`; bukan worker generik dan bukan HTTP endpoint.
- Production readiness tetap memerlukan populated DB/storage preflight, persistent VPS volume, ClamAV, reverse proxy/no-store, secrets/key recovery, monitoring/alerting, off-site backup, restore drill, operator/incident ownership, dan staging E2E.
## 16. Crosswalk section-level — Testing, Acceptance, dan Release Readiness (D10)

D10 menjadi satu-satunya pemilik test catalog, executable test evidence, CI gates, acceptance criteria, residual risks, readiness/release gates, dan Docs-First sign-off. Status implementasi harian hanya berada di T.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D10 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `backend-testing-specification.md` | §1–§5 | Test layers/IDs/traceability, PostgreSQL integration/schema assertions, concurrency, locking, idempotency | D10 — Testing Strategy |
| `backend-testing-specification.md` | §6–§8 | Authentication/authorization, data protection/audit, CMS/Catalog/Media suites | D10 — Testing Strategy |
| `backend-testing-specification.md` | §9–§14 | Booking/Payment/Scheduling, Finance/Outbox suites, environment/data, CI gates, exception policy, Identity PostgreSQL security | D10 — Testing Strategy |
| `backend-testing-specification.md` | §15–§16 and appended decision/acceptance sections | Owner-confirmed DP/refund/H-3/reschedule/NIK/Midtrans, manifest/roster, cross-domain acceptance, Booking/Private Trip/Scheduling/Payment traceability | D2/D10 | Stable decisions D2; test IDs/scenarios/acceptance and traceability D10. The former “Final sweep batch” heading is renamed by domain in current D10. |
| `backup-and-recovery-v1.md` | §11 manual runtime CLI | Manual encrypted recovery-set create/verify, maintenance confirmation, safe filesystem preflight, integrity and tamper rejection | D9/D10 | Runtime contract ke D9; BACKUP-RUNTIME-001..005 ditambahkan sebagai acceptance specification D10. ID tersebut dipetakan ke executable CI workflow step pada baseline; hasilnya dicatat pada T. ID dan CI step tidak membuktikan restore drill atau backup production. |
| `operational-readiness-specification.md` | §4.3 CI gate; §12–§13 production checklist and deployment decisions | CI quality criteria, per-installation deployment readiness, backup/restore, monitoring, incident ownership, provider and environment prerequisites | D9/D10 | Detail operational/provisioning tetap D9; stable acceptance/release gate D10; exact run/PR/SHA/environment status hanya T. |
| `engineering-quality-strategy.md` | §1–§4 | Quality principles, test layers, mandatory scenarios, automated checks, CI | D6/D10 | Engineering standards ke D6; test/release gates ke D10; hapus duplikasi pipeline. |
| `engineering-quality-strategy.md` | §5–§8 | PR policy, observability, implementation readiness criteria | D6/D9/D10 | PR/code review rules ke D6; observability operations ke D9; release readiness ke D10. |
| `implementation-readiness-matrix.md` | §1–§8 | Baseline, module readiness, implementation dependencies, PR gates, confirmed business decisions, explicit V1 exclusions | D10 | Pertahankan criteria and residual risk; status PR #137/frontend/114-28 adalah snapshot lama dan harus diganti dengan current main evidence. |
| `implementation-readiness-matrix.md` | §9–§13 and append audits | SG-001/SG-008 audit, migration dependencies, source traceability, current readiness matrix, sign-off prerequisites | D4/D8/D10 | Schema/security facts ke D4/D8; release/readiness evidence ke D10; hapus repeated audit appendices setelah dipetakan. |
| `implementation-readiness-planning.md` | §1–§4 | Executive summary, evidence model, baseline/context, readiness assessment per area | D10/T | Stable evidence classes and assessment criteria D10; exact current source/CI/PR/environment status only T. |
| `implementation-readiness-planning.md` | §5–§9 | Workstream readiness, dependency map, critical path, execution sequence, gap/risk register, prerequisites | D10/T | Dependency/entry/exit criteria and risk acceptance D10; live progress/PR/SHA/blocker T. |
| `implementation-readiness-planning.md` | §10–§14 and Current readiness matrix crosswalk | Cross-workstream acceptance, out-of-scope, next-stage recommendation, approvals, canonical references, readiness matrix crosswalk | D10/T | Acceptance/release criteria D10; approval decision owner remains User; current readiness/evidence T. |
| `v1-implementation-workplan.md` | §1–§5 | Docs-First rules, no duplicate schema, V1 invariants, manifest/roster boundary | D10/D2/D3 | Process/release rules to D10; business/domain invariants to D2/D3. |
| `v1-implementation-workplan.md` | §6–§7 | Implementation sequencing, dependencies, current main status, source references | D10/T | Stable sequence and gates to D10; module-by-module progress to T. |
| `departure-crew-roster-specification.md` | §1–§2 journey and roles; §3 logical records; §4 API; §5 permissions/privacy; §6 Departure History; §7 TripExecution; §8 exclusions; §9 acceptance; §10 role labels; appended schema reconciliation | Roster/manifest business workflow, CrewProfile/CrewRoster domain records, Operations API, authorization, Departure History/TripExecution boundaries, and acceptance | D2/D3/D5/D6/D8/D10 | Business workflow to D2; logical owner/lifecycle to D3; route/DTO to D5; use-case/module boundaries to D6; permissions/PII to D8; test IDs/acceptance to D10. Tidak menjadi D9 worker/provisioning subsystem. |
| `documentation-audit-register.md` | All 83 H2 inventory/register headings | Historical 66-document inventory, audit group register, 23 full/43 partial status, prior sign-off and accepted gaps | provenance / delete after crosswalk | Audit register is historical provenance, not a current readiness or progress source. All unique findings are mapped to D1–D10/T; remove after source/section crosswalk and final evidence review. |
| `implementation-progress-checklist.md` | §1–§9, termasuk baseline, history, dependency, module checklist, status awal, gate, dan non-claim | Status/checkbox pekerjaan, dependency implementasi, PR/commit, test/CI evidence, blocker, verification date | T | Status dan evidence aktual dipindahkan ke T `ImplementationProgress.md`; snapshot §2.1 hanya provenance dan tidak dipertahankan sebagai tracker kedua. D10 menyimpan kriteria acceptance/release yang stabil. |
| `documentation-consolidation-assessment.md` | §§1–§18 | Executive assessment, scope/method, repository baseline, 48-file inventory, duplicate/overlap/conflict/orphan registers, canonical candidates, keep/merge/split/archive, progress separation, cross-reference, risk, target architecture, priorities, user decisions, final recommendation | temporary provenance / D1–D10 | Unique findings are transferred to canonical owners and the 48/59 source crosswalk. Assessment is not a second canonical spec; delete after crosswalk and final diff verification. |
| `target-documentation-architecture.md` | §§1–§7 target architecture/source mapping; §8 tracker design; §§9–§15 governance, preservation, execution, risks, acceptance, approval; §6.1–§6.2 appended crosswalk | Target folder/parent structure, source-to-target mapping, tracker requirements, governance, preservation, and approval sequence | D1–D10 / T / temporary provenance | Normative product/domain/runtime/test content is owned by D1–D10; tracker behavior by T; final index by `docs/README.md`. File is temporary architecture/provenance and may be removed only after parent/index structure is verified and Owner approval is obtained. |
| `docs/audits/README.md` | All H2 audit index sections | Legacy audit-report directory index and report descriptions | provenance / delete after transfer | Move any still-relevant report references to `docs/README.md`; keep no independent source-of-truth or progress dashboard. |
| `docs/domain/README.md` | All H2 domain/schema index sections | Legacy D3/D4 domain and schema navigation | provenance / delete after transfer | Move canonical links to `docs/README.md`; no domain decision is owned by this index. |
| `docs/implementation/README.md` | All H2 implementation/transition index sections | Legacy implementation roadmap and transition navigation | provenance / delete after transfer | Move stable D10/T links to `docs/README.md`; current progress belongs only T. |
| `docs/audits/*.md` | audit summary/evidence/acceptance sections | Evidence of cross-domain audits, decisions, source references, accepted gaps | D2–D10 | Move each unique decision/invariant/test gap to the owning parent; preserve only sign-off evidence that has no duplicate source. Remove the audit report files after verification. |

### 16.1 Evidence dan readiness yang wajib konsisten

- Current backend `main`: SHA `65e13f52b537bfb7b213f3952837963a36d6e938`, 120 Prisma models, 37 migration directories, CI #3428 SUCCESS.
- Current test source inventory: 54 TypeScript `.spec.ts`/`.test.ts` files under `apps/api/src`; 25 SQL test files under database tests; 2 dedicated SQL preflight scripts. File counts bukan jumlah acceptance scenario atau bukti setiap test sudah dijalankan secara terpisah.
- CI #3428 SUCCESS pada exact main SHA adalah evidence pipeline backend; tidak membuktikan frontend browser E2E, populated-client DB preflight, staging/production deployment, restore drill, atau seluruh V1 workflow.
- Frontend repository memiliki shell/placeholder; tidak ada test files atau browser E2E runner yang ditemukan pada baseline frontend.
- Route-level CSRF negative tests belum merata: mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, PaymentException belum memasang CsrfGuard; Catalog Media belum memiliki HTTP test khusus; IAM-014, Finance Reconciliation, RefundPayoutException perlu test token khusus.
- Backend tests untuk CMS Page, Team Directory, CMS Media, Media Runtime local E2E, IAM, Finance importer, Backup, schema triggers, concurrency, and Outbox harus ditautkan ke exact source test dan CI run.
- Tidak ada production deployment evidence, populated target DB migration preflight, off-site backup, PITR, controlled restore, restore drill, monitoring/on-call, key recovery, or production provider onboarding evidence.
- Documentation readiness belum PASS: seluruh D1–D10 parent/appendix harus selesai direkonsiliasi, duplicate/stale source docs dibersihkan, README/index diperbarui, dan final Docs-First sign-off diberikan.
- Jangan jalankan CI berulang selama drafting. Satu CI final dijalankan setelah konsolidasi, link/heading checks, test traceability, dan diff review selesai.
### 16.2 Rekonsiliasi identifier D9–D10 terhadap baseline

- Baseline D10 pada main SHA `65e13f52b537bfb7b213f3952837963a36d6e938`: 887 unique identifier dengan pola `<DOMAIN>-<USECASE>-<NNN>`.
- D10 saat ini: 903 unique identifier. Tidak ada satu pun identifier baseline yang hilang.
- Enam belas identifier tambahan seluruhnya terjelaskan: 11 `FEA-IAM-001..011` berasal dari acceptance UI Identity pada sumber D7 dan sekarang dimiliki D10; 5 `BACKUP-RUNTIME-001..005` adalah ID acceptance baru yang memetakan step CI `Exercise encrypted PostgreSQL and media backup runtime` pada CI #3428 exact baseline main SHA. Step tersebut membuktikan CLI create/verify checks, bukan restore drill atau backup production.
- Seluruh 36 ID CMS/Catalog/Media yang sebelumnya ditulis ulang pada tabel test di sumber CMS runtime ditemukan di D10. Tabel test duplikat tersebut sudah dihapus dari D9; D10 menjadi satu-satunya katalog test.
- `PAY-REFUND-020..022` untuk RefundPayoutException ditemukan di D10; D9 hanya mempertahankan state machine, API/runtime integration, dan rujukan ke test owner.
- Selisih identifier terhadap baseline adalah nol untuk ID yang hilang; 16 tambahan di atas adalah penambahan yang teridentifikasi, bukan kehilangan atau rename ID. Test ID yang berupa acceptance specification tidak dianggap bukti test executable atau telah dijalankan.

## 17. Crosswalk section-level — Product Vision dan Scope V1 (D1)

D1 menjadi satu-satunya pemilik product vision, tujuan, persona, value proposition, target deployment model, V1 scope/non-goals, brand direction, dan product-level acceptance. Keputusan operasional yang rinci tetap dimiliki D2.

| Sumber | Heading/section sumber | Konten unik yang wajib dipertahankan | Tujuan D1 | Tindakan rekonsiliasi |
|---|---|---|---|---|
| `product-vision-and-requirements.md` | §1–§2 | Ringkasan, tujuan, value proposition, user outcomes, product success | D1 — Vision and goals | Jadikan bagian pembuka; hindari menyalin business workflow detail. |
| `product-vision-and-requirements.md` | §3–§3.2 | Per-client deployment, one Owner, CMS content ownership, ZiroCraft vs NUN responsibility | D1 — Product ownership model | Pertahankan reusable per-client deployment dengan isolated DB; bukan multi-tenant SaaS/control-plane. NUN memiliki brand/konten dan mengelolanya melalui CMS. |
| `product-vision-and-requirements.md` | §4–§5 | User roles, public visitor/Booker, Admin roles, CMS/Catalog/Booking/Operations/Finance capability map | D1 — Personas and capability map | Pertahankan role-level capability summary; detailed workflow/permission di D2/D8. |
| `product-vision-and-requirements.md` | §6–§8 | Domain principles, architecture boundaries, non-functional requirements | D1/D6 | Product-level constraints ke D1; technical architecture and NFR implementation ke D6/D10. |
| `product-vision-and-requirements.md` | §9 | V1 non-goals and line-of-business boundaries | D1 — Non-goals | Pertahankan no rental/merchandise/transportation/blog/marketplace/participant portal and other out-of-scope lines as approved. |
| `product-vision-and-requirements.md` | §10–§13 | Document acceptance and canonical references | D1/D10 | Product acceptance ke D1; documentation/release sign-off ke D10. |
| `product-vision-and-requirements.md` | §143–§189 | V1 feature scope, feature matrix, capability statuses | D1 — V1 scope | Satukan dengan §5; jangan memiliki dua matriks fitur yang bertentangan. |
| `product-vision-and-requirements.md` | §191–§231 | CMS/catalog/booking/operations/finance scope detail | D1/D2/D7 | Product boundaries ke D1; business flow ke D2; UI behavior ke D7. |
| `product-vision-and-requirements.md` | §232–§257 | Data ownership, module peer boundaries, public/Admin/API origins, release criteria | D1/D6/D7/D9/D10 | Ownership principles ke D1; module boundaries D6; origins/UI D7; deployment D9; release criteria D10. |
| `product-vision-and-requirements.md` | §258–§284 | Confirmed decisions and client onboarding summary | D2/D9 | Decision register ke D2; merchant/domain/hosting onboarding to D9; hapus duplicated decision recap. |
| `tiga-dewa-adventure-analysis.md` | §1–§8 | Public navigation, trip catalogue/detail, trust content, team profiles, FAQ/gallery/legal patterns | D1/D7 | Ambil pola UX yang relevan saja; bukan audit backend atau dasar untuk menyalin content/brand. |
| `tiga-dewa-adventure-analysis.md` | §9–§11 | Applied UX recommendations, pages reviewed, verification limits | D1/D7 | Pertahankan ringkasan pola yang benar-benar digunakan; hapus daftar halaman/URL yang tidak memengaruhi keputusan desain NUN. |
| `README.md` | All H2 project summary and navigation sections | Project positioning, repository entry points, developer setup and canonical documentation navigation | D1/D6/T | Rewrite to concise project overview and source-of-truth index; current progress is linked to T, never duplicated in root README. |

### 17.1 Product scope yang wajib konsisten

- Produk publik bernama NUN ADVENTURE; ZiroCraft hanya identitas teknologi/watermark yang halus, bukan brand utama.
- Open Trip dan Private Trip adalah model partisipasi; Camping dan One Day Trip adalah format/pengalaman perjalanan.
- Public pages, destinations, packages, itineraries, vision/mission, Team Directory, FAQ, gallery, contact, and policy content dimiliki NUN dan CMS-managed; jangan hardcode sebagai sumber kebenaran.
- CMS V1 adalah structured content dengan fixed templates, bukan page builder; blog/article publik tidak termasuk V1.
- Team Directory termasuk scope V1: Guide, Asisten, Porter, Dokumenter, Admin; profil editorial, detail, kategori/filter, dan WhatsApp CTA; bukan HR, rating/review, availability, atau guide assignment.
- Admin Dashboard adalah aplikasi internal dengan modul peer; Finance berada dalam Admin, bukan subdomain/aplikasi terpisah.
- Satu deployment/backend dan database terisolasi per client; bukan shared multi-tenant SaaS/control-plane.
- Tigadewa hanya UX reference; tidak boleh menyalin nama, copy, package, price, destination, policy, logo, photography, atau konten.

## 6.2 Pemeriksaan lanjutan D8–D10

Pemeriksaan heading dan struktur juga menemukan bahwa tiga keluarga terakhir belum siap dinyatakan final:

- **D8 — Identity/Security:** `identity-security-implementation-specification.md` memuat kontrak Identity yang cukup rinci, tetapi materi perlindungan NIK dan rekonsiliasi schema identitas/roster masih ditempel sebagai blok terkonsolidasi di bagian akhir. Materi NIK harus menjadi bagian privacy/data protection yang koheren; materi schema roster harus dipindahkan ke D4/D3 sesuai ownership, bukan dibiarkan menjadi subdokumen schema di D8. Authorization matrix dan CMS media purpose isolation tetap appendix hanya untuk detail unik.
- **D9 — Runtime/Operations:** `media-runtime-implementation-specification.md` memiliki bagian utama bernomor 1–16, lalu tambahan §11.1 dan bagian “Stable Media runtime architecture and acceptance” dengan penomoran internal yang tidak konsisten. Lifecycle, API/Outbox enforcement, cleanup/retention, storage, provider preflight, dan acceptance harus disatukan menjadi satu struktur tanpa menghilangkan konfigurasi operasional yang sudah diverifikasi dari source. Provisioning, backup/recovery, importer, serta operational readiness dapat menjadi appendix runbook bila detailnya memang unik.
- **D10 — Testing/Readiness:** `backend-testing-specification.md` saat ini sangat panjang dan mencampur test suites per domain, batch final sweep, audit snapshots historis, requirement-to-test traceability, dan readiness snapshot. Susun ulang berdasarkan lapisan dan domain pengujian; pertahankan seluruh test ID, skenario, assertion, bukti historis yang masih relevan, dan acceptance criteria. Readiness gate/risk/critical path menjadi bagian D10 yang jelas terpisah dari katalog test. `engineering-quality-strategy.md` hanya appendix bila standar CI/quality yang unik belum tercakup.

Kesimpulan: target D1–D10 sudah terdefinisi, tetapi statusnya masih **konsolidasi berlangsung**. Tidak ada dasar untuk menyatakan sepuluh dokumen induk telah final hanya karena crosswalk atau indeksnya sudah dibuat.

## 6.3 Konsolidasi lanjutan D2 — Business dan Keputusan Klien

Pemeriksaan penuh terhadap business-workflows.md, client-decisions-and-open-items.md, nun-schema-gap-decision-brief.md, dan booking-public-checkout-design.md menghasilkan pemisahan berikut:

| Sumber | Temuan | Tujuan kanonis | Status rekonsiliasi |
|---|---|---|---|
| business-workflows.md §§1–13 | Alur katalog, Team Directory, Open Trip, Private Trip, pembayaran, pembatalan, operasi, CMS, Finance, keamanan, status domain, dan skenario gagal merupakan alur bisnis utama. | D2 — business-workflows.md | Dipertahankan sebagai alur utama. |
| business-workflows.md appended operating model/manifest/PRE_TRIP/roster | Blok tambahan di bagian akhir mengulang batas PRE_TRIP manual, manifest tanpa attendance, roster sederhana, dan kontrak lintas domain yang sudah dijelaskan pada §§2.1, 7, 7.1, 8, dan 11. | D2 §§2.1, 7, 7.1, 8, 11–12; status implementasi ke T/D10 | 148 baris duplikasi dibersihkan pada commit 0f0f53e8f9f645205bd2d755473ffc3b99c51be8; dokumen berubah dari 356 menjadi 208 baris. Detail schema/runtime M2E tetap dilacak pada tracker dan dokumen domain/schema, bukan sebagai aturan bisnis. |
| client-decisions-and-open-items.md §§1–4 | Register keputusan CONFIRMED, batas kewenangan Owner/NUN/ZiroCraft, pembayaran, refund, H-3, identitas, dan tanggung jawab engineering. | D2 — client-decisions-and-open-items.md | Dipertahankan. |
| client-decisions-and-open-items.md appended SG-001/SG-008 | SG-001 mengulang keputusan WNI, usia, gender, Booker, dan tanpa foto KTP yang sudah berada pada §2.4. SG-008 menjelaskan pembagian tanggung jawab media antara NUN dan ZiroCraft. | SG-001 ke §2.4; SG-008 ke §2.2; detail teknis ke D8/D9 | 44 baris duplikasi appendix dibersihkan pada commit 259a07f1267c51c2b18a644bc87c7c593076874f; dokumen berubah dari 255 menjadi 211 baris. Batas tanggung jawab SG-008 dipindahkan ke §2.2. |
| client-decisions-and-open-items.md keputusan tambahan 10 Desember | Team Directory, unpaid share peserta CANCELLED, Departure ABORTED, dan kontak resmi adalah keputusan/konteks unik. | D2 — register keputusan | Dipertahankan; penataan heading dan penempatan ke kelompok keputusan utama masih perlu dirapikan pada pass berikutnya. |
| nun-schema-gap-decision-brief.md §§1–6 | WNI-only, usia, gender, no KTP photo, tanggung jawab media, manifest, PRE_TRIP, roster, dan batas kewenangan engineering. | D2 §§2.2, 2.4, 4; alur operasi di business-workflows.md; teknis ke D3/D4/D8/D9 | Seluruh pokok bisnis telah ditemukan pada dokumen induk. File sumber belum dihapus; penghapusan menunggu crosswalk akhir dan verifikasi referensi. |
| booking-public-checkout-design.md §§1–12 | Mencampur keputusan bisnis dengan detail checkout context/token, access grant, route/API, transaksi, locking/idempotency, privasi, migration, acceptance, dan CI evidence. | Ringkasan policy ke D2; UI/form ke D7; route/DTO ke D5; transaction/ledger ke D3; schema/migration ke D4; privacy ke D8; acceptance/evidence ke D10 | Tidak dipindahkan atau dihapus secara wholesale. Pertahankan sebagai sumber teknis sementara; setiap bagian unik harus direkonsiliasi ke owner sebelum disposition final. |

### 6.3.1 Batas keputusan bisnis yang ditegaskan

- Pilihan pembayaran NUN V1 hanya FULL 100% atau DP tepat 50%; satu PaymentObligation tetap agregat per Booking. Detail alokasi peserta dan algoritme ledger bukan keputusan bisnis baru.
- Semua produk Open Trip dan Private Trip mendukung DP 50%; tidak ada DP persentase lain atau nominal bebas.
- Booker mengisi seluruh data peserta dalam satu checkout; tidak ada akun pelanggan, OTP peserta, participant intake link, atau konfirmasi individual peserta.
- Kebijakan WNI-only dan usia minimum 17 tahun berlaku pada checkout NUN V1; bukan constraint universal shared Core.
- Foto/scan KTP tidak dikumpulkan. NIK diketik sebagai teks dan dilindungi sebagai PII.
- PRE_TRIP dan koordinasi kehadiran tetap manual/offline; manifest adalah daftar peserta terdaftar, bukan attendance/check-in.
- Roster kru V1 adalah catatan administratif sederhana per Departure; availability/confirmation offline, tanpa CrewAssignment handoff.
- Team Directory publik adalah CMS aggregate terpisah dari CrewProfile/CrewRoster operasional.
- Keputusan Team Directory, unpaid share saat peserta CANCELLED, dan batas Departure ABORTED tetap dipertahankan sebagai keputusan/konteks D2 dan tidak boleh hilang ketika register ditata ulang.

Status D2 setelah pass ini: business-workflows.md telah dibersihkan dari lampiran duplikat; keputusan tambahan Team Directory, unpaid share, Departure ABORTED, dan kontak resmi telah dipindahkan ke subseksi 2.11–2.14 pada register. Dua dokumen induk D2 masih memerlukan cross-check akhir terhadap sumber checkout dan konsistensi referensi silang. nun-schema-gap-decision-brief.md serta booking-public-checkout-design.md belum dihapus. Tidak ada file sumber yang dihapus pada pass ini.

## 6.4 Konsolidasi lanjutan D1 — Product Vision dan Scope V1

Dokumen product-vision-and-requirements.md telah direstrukturisasi dari 289 menjadi 179 baris. Matriks fitur yang sebelumnya ditempel sebagai blok kedua dipindahkan menjadi satu matriks kanonis pada §5; kriteria rilis produk dipadukan menjadi §10; bagian cakupan V1 yang mengulang tujuan dan definisi scope dihapus setelah pokoknya dipetakan ke struktur utama.

| Materi sumber D1 | Pemilik akhir | Hasil pass |
|---|---|---|
| Visi, tujuan, model instalasi per klien, bootstrap Owner, tanggung jawab brand/CMS, aktor, prinsip domain, batas arsitektur, NFR, dan non-goals | D1; detail arsitektur ke D6, keamanan ke D8 | Dipertahankan pada §§1–4 dan §§6–9. |
| Matriks fitur dan status V1/V1 terbatas/ditunda/di luar V1 | D1 | Disatukan ke satu matriks pada §5; tidak lagi ada matriks kedua di akhir file. |
| Rincian CMS, katalog, checkout, pembayaran, operasi, kru, Finance | D1 untuk batas produk; alur dan policy ke D2; UI ke D7; kontrak/implementasi ke D3–D9 sesuai ownership | Dirangkum pada matriks §5; rincian operasional tetap dirujuk pada dokumen domain terkait. |
| Data ownership dan module boundaries | D3/D6 | Peta pemilik data telah tersedia pada D3; batas modul dan Admin/Finance architecture menjadi owner D6. D1 mempertahankan ringkasan prinsip produk saja. |
| Kriteria rilis V1 | D1 (product acceptance); release/readiness evidence ke D10 | Dipadukan ke §10 sebagai kriteria penerimaan produk, tidak lagi sebagai kriteria penerimaan dokumen. |
| Keputusan DP, refund, H-3, identitas, roster, dan Team Directory | D2 | Sudah dipetakan ke business workflows dan decision register; D1 hanya menyimpan ringkasan kemampuan/ruang lingkup. |
| Status implementasi, PR, migration, dan evidence runtime | T/D10 | Tidak dipertahankan sebagai status hidup di D1. Tracker menjadi sumber progres; D10 menjadi pemilik acceptance/readiness evidence. |

Perubahan D1 tercatat pada commit 72118de64097b8cbc10dca74e93b6f3353f21055 dan d7ba617dd90be943ad3b321963c19012b718f233. D1 kini mempunyai satu urutan utama §§1–11, satu matriks scope, dan product acceptance yang jelas. D1 belum dinyatakan final: cross-reference, overlap NFR/security/architecture, dan keselarasan akhir dengan D2/D6/D7/D8/D10 masih harus diperiksa setelah parent terkait selesai direkonsiliasi.

## 6.5 Audit awal D3 — Domain Model, Data Ownership, dan Transaksi

Pemeriksaan heading dan isi terhadap domain-model-and-data-ownership.md, transaction-specifications.md, backend-use-case-catalog.md, dan backend-data-traceability.md menunjukkan bahwa keluarga D3 memiliki materi yang sudah bernilai kanonis, tetapi ownership dan level abstraksinya masih bercampur.

| Sumber | Materi yang ditemukan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| domain-model-and-data-ownership.md §§1–§14 awal | Model deployment per instalasi, prinsip data, peta domain/pemilik, katalog entitas, relasi konseptual, aturan PostgreSQL, kriteria model | D3 | Pertahankan sebagai parent; satu pemilik domain untuk setiap aggregate/entity. Peta domain yang ada sudah membedakan Team Profile CMS-owned dari Crew Operations. |
| domain-model-and-data-ownership.md §§15–akhir (Lifecycle) | Katalog state/lifecycle Booking, Payment, Private Trip, Departure, CapacityAllocation, Refund, TripExecution, Crew, CMS, Media, MFA, Finance, Outbox, Legal Hold, access grants, dan exception | D3 | Satukan dengan bagian awal menjadi satu struktur domain/lifecycle yang koheren. Bedakan state domain dari status implementasi runtime. Periksa duplikasi ringkasan keputusan dan heading lifecycle. |
| transaction-specifications.md §§1–16 | Isolation, lock order, transaction boundary, idempotency, Booking, Private Trip, capacity, payment, cancellation/refund, reschedule, manifest/history, expiry, Outbox, rollback, concurrency, pre-migration criteria | D3 appendix transaksi | Pertahankan detail unik transaction/locking/idempotency/rollback sebagai appendix D3. Jangan menyalin ulang aturan bisnis D2; rujuk register untuk policy dan jelaskan implikasi transaksi. |
| transaction-specifications.md appended §§17–21 | Finance source facts, reconciliation identity/atomicity, Finance metrics, Expense lifecycle, FinanceAdjustment, Finance evidence archive/restore | D3/D9/D10 | Aturan source-of-truth, locking, idempotency, atomicity yang unik dapat tetap di appendix transaksi D3. Reporting/export dan operational archive/runbook dipindahkan ke D9; acceptance/evidence ke D10. Hindari membuat Finance archive runtime seolah sudah tersedia. |
| transaction-specifications.md appended §§22–23 dan Cross-audit Retention/Finance locking | MediaAsset lifecycle, API/Outbox gate, retention lock order, source-map completeness, destructive storage boundaries | D3/D9/D10 | Invariant lintas modul dan lock order yang unik dipertahankan pada D3; Media runtime/worker/provider behavior menjadi D9; test IDs dan acceptance ke D10. Tidak boleh menambah worker atau role tanpa kebutuhan yang disetujui. |
| transaction-specifications.md appended Peta Batas Transaksi dan Konsistensi Data | Ringkasan kedua untuk invariant, peta transaksi, concurrency, state ownership, keputusan, dan referensi | D3 | Bandingkan dengan §§1–16; gabungkan hanya informasi yang unik ke bagian utama. Hapus peta kedua jika seluruh isinya sudah terwakili dan tidak menambah detail. |
| backend-use-case-catalog.md | Inventaris use case per domain, actor, command/query, orchestration, keputusan dan status | D6/D3/D5/T | Use-case/application boundary dan dependency ke D6; aggregate/ownership ke D3; route ke D5; status progres ke T. Tidak mempertahankan katalog kedua yang bertentangan dengan D6. |
| backend-data-traceability.md §§1–6 | Data owner, application boundary, API, permission, invariant, evidence per domain | D3/D4/D5/D8/D10 | Data ownership/relasi ke D3; field/schema/migration ke D4; route/DTO ke D5; permission/PII ke D8; test evidence ke D10. |
| backend-data-traceability.md appended SG-001, Finance archive, retention, MediaAsset additions | Snapshot audit, schema facts, cross-domain use-case IDs, acceptance, archive/media lifecycle contract | D3/D4/D8/D9/D10 | Petakan setiap use-case ID dan assertion ke owner. Status historical/runtime harus diganti dengan exact evidence pada T/D10; tidak semua detail traceability harus dipertahankan sebagai dokumen induk terpisah. |

### 6.5.1 Risiko duplikasi dan batas D3

- D2 adalah pemilik keputusan komersial NUN (DP, refund, reschedule, H-3, WNI-only, no KTP photo, PRE_TRIP manual, roster, Team Directory). D3 hanya menyimpan konsekuensi model/invariant yang diperlukan, bukan mengulang register keputusan secara penuh.
- D3 adalah pemilik aggregate, entity, state machine, ownership, invariant, relasi, dan batas data. D4 tetap pemilik physical schema/data dictionary/DDL; D5 pemilik transport/API contract.
- Transaction specifications dapat tetap sebagai appendix D3 karena detail locking, idempotency, concurrency, rollback, dan transaction boundaries terlalu rinci untuk dipaksakan ke parent. Namun bagian Finance/Media/Retention harus dipilah menurut ownership D3/D9/D10.
- Use-case catalog dan data traceability tidak otomatis dipertahankan sebagai appendix permanen. Keduanya harus dipecah menurut ownership, lalu dinilai apakah ada tabel/trace unik yang memang perlu appendix.
- Bukti M1–M3, PR, migration, test run, dan readiness bukan keputusan domain; simpan status terkini di T dan acceptance/evidence di D10.

Status D3: audit struktur dan ownership selesai pada pass awal; belum ada file D3 yang diubah atau dihapus. Rekonsiliasi konten transaction appendix dan pemindahan use-case/data traceability harus dilakukan setelah D4–D10 owner sections siap menerima detailnya.
## 6.6 Audit awal D4 — Database, Data Dictionary, DDL, dan Migration

Pemeriksaan struktur enam dokumen schema menemukan beberapa generasi rekonsiliasi SG yang ditempel berulang ke parent, sehingga D4 belum dapat dinyatakan kanonis hanya dengan mempertahankan seluruh file saat ini.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| postgresql-logical-schema.md (677 baris) | Logical model lintas domain, relasi, constraint, transaksi, keputusan bisnis, lalu appendix SG-001/003/004/008 dan retention/media. Ada overlap dengan D3 domain model dan D4 data dictionary/DDL. | D3 untuk logical entity/aggregate/ERD; D4 untuk implikasi fisik/constraint | Pindahkan/selaraskan logical ERD dan entity relationship ke D3. Pertahankan hanya logical-to-physical mapping yang dibutuhkan D4; keputusan bisnis ke D2, privacy ke D8, media/runtime ke D9. |
| postgresql-data-dictionary.md (614 baris) | Parent data dictionary per domain, lalu beberapa addendum identitas, refund legacy, retention, Finance archive, Media lifecycle, M2E/M3E/M3F, Booker identity, dan salinan penuh SG-001/SG-008. | D4 | Jadikan satu tabel per model/table dengan kolom, tipe, nullability, default, FK, index/constraint, ownership, serta status CURRENT/TARGET yang konsisten dengan main. Gabungkan addenda ke entri model yang tepat; hapus salinan SG setelah crosswalk terverifikasi. |
| postgresql-ddl-design.md (772 baris) | DDL fisik, FK/constraint/index, CHECK, trigger, migration ordering, lalu banyak snapshot historis, addendum IAM, Refund ledger, identity abstraction, Finance archive, MediaAsset destructive boundary, Outbox registry, dan migration execution plan. | D4 appendix DDL; sebagian D8/D9/D10/T | Pertahankan SQL/DDL, trigger, index, constraint, dependency order, rollout/preflight/rollback yang unik. Identity policy ke D8; Media/Finance archive runtime ke D9; historical evidence/status ke T/D10. |
| schema-implementation-status-and-readiness.md (940 baris) | Memuat beberapa executive/readiness snapshot, schema status, audit silang, populated DB gates, dependency DAG, lalu duplikasi blok SG decisions/blueprint dan identity/roster provenance. | D4 untuk migration/schema gate; D10 untuk release/readiness; T untuk status progres | Pisahkan current schema facts/preflight/migration dependencies ke D4; release/readiness/evidence ke D10; progres ke T. Hapus repeated snapshot/blueprint hanya setelah seluruh gap dan evidence dipindahkan. |
| schema-design-reconciliation-identity-and-roster.md (143 baris) | Mencampur identity-document abstraction future, roster persistence M2E, Booker integrity, CI comment correction, dan status acceptance. | D8/D4/D3/D10/T | Identity/privacy ke D8; physical field/constraint/migration ke D4; CrewRoster aggregate/ownership ke D3; test evidence ke D10; implementasi M2E ke T. |
| schema-gap-resolution-blueprint.md (401 baris) | Menggabungkan SG-001 checkout, SG-003 PRE_TRIP, SG-004 roster, SG-005 rate limit, SG-006 MFA index, SG-008 media purpose, invariant lintas modul, dan migration dependency DAG; banyak materi berulang dengan schema readiness dan logical schema. | D2/D3/D4/D5/D7/D8/D9/D10/T | Pecah berdasarkan ownership; pertahankan migration dependency DAG dan preflight hanya pada satu tempat kanonis D4/D10. SG ID menjadi provenance, bukan struktur dokumentasi akhir. |

### 6.6.1 Baseline dan aturan rekonsiliasi D4

- Main baseline yang dipakai saat audit: SHA 65e13f52b537bfb7b213f3952837963a36d6e938, 120 Prisma models, 37 migration directories, CI #3428 SUCCESS. Jangan mencampur status branch/PR atau target design dengan fakta main.
- Setiap model/field/enum/FK/index/unique/check/trigger harus memiliki satu definisi fisik kanonis. DDL dapat menjelaskan implementasi SQL, tetapi tidak boleh menjadi data dictionary kedua yang berisi daftar field berbeda.
- Label CURRENT, TARGET, LEGACY, DEFERRED, dan ENVIRONMENT EVIDENCE REQUIRED harus dipakai konsisten. Migration historis tidak boleh diedit; perubahan schema menggunakan migration additive/forward-only sesuai kontrak.
- Migration DAG, preflight fail-closed, backfill/disposition, rollback boundary, populated-database safety, dan compatibility checks harus tetap ada; ringkasan readiness tidak menggantikan prosedur teknis rinci.
- Schema yang tersedia tidak membuktikan use case/runtime/UI/deployment siap. Exact test/CI evidence dan environment gate dipisahkan ke D10/T.
- Tidak boleh menghidupkan kembali artefak foto KTP/TemporaryRestrictedUpload/KTP_FRONT yang sudah dihapus dari main. NIK tetap teks terenkripsi pada application layer; WNI-only adalah policy NUN, bukan constraint universal Core.
- Finance evidence archive dan generic Booking/Participant retention adalah target yang belum tersedia pada main; jangan menulisnya sebagai schema/runtime implemented. MediaAsset retention yang ada dibatasi sesuai bukti main.

Status D4: audit struktur selesai pada pass ini; belum ada file D4 yang diubah atau dihapus. Rekonsiliasi field-level memerlukan pemeriksaan Prisma schema dan migration yang sesuai sebelum data dictionary/DDL direvisi.
## 6.7 Audit awal D5 — Kontrak API dan Integrasi

Pemeriksaan struktur lima dokumen API menemukan bahwa parent API masih mencampur konvensi, overview, kontrak route detail, kebutuhan integrasi generik, dan beberapa blok tambahan Midtrans/Media/Finance. Dokumen appendix domain sudah menjadi tempat utama route/DTO/error/permission yang rinci, tetapi salinan kontrak harus dipisahkan.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| api-contracts-v1.md (651 baris) | Konvensi response/error dan overview API diikuti kelompok route detail publik/CMS/Catalog/Booking/Operations/Finance/Identity, lalu blok persyaratan peserta/pembayaran, Media/Finance archive, API needs/integration qualities, dan Midtrans. Ada duplikasi dengan empat appendix domain. | D5 parent | Jadikan parent sebagai konvensi, authentication/session overview, API grouping, versioning, standard errors, idempotency/security overview, dan daftar appendix. Pindahkan endpoint/DTO/error/permission detail ke appendix domain. Gabungkan Midtrans hanya pada appendix Booking/Payment. Media/Finance archive gate sesuai ownership D8/D9/D10. |
| api-contracts-booking-payment-v1.md (489 baris) | Kontrak rinci Open Trip, Private Trip, checkout context/slot, Booker access grant, Payment, Midtrans, exception, cancellation/reschedule/refund, izin, error code; bagian akhir mengulang persyaratan peserta/pembayaran dan legacy KTP. | D5 appendix Booking/Payment | Pertahankan seluruh route, DTO, response, error, permission, callback, idempotency, dan access-grant detail. Pindahkan policy ke D2; transaction/ledger ke D3; field/migration ke D4; privacy ke D8; acceptance ke D10. Hapus repeated decision recap/legacy KTP snapshot setelah current main facts terverifikasi. |
| api-contracts-cms-catalog-scheduling-v1.md (559 baris) | Route CMS, SiteConfiguration, Team Directory, Media, Catalog, Pricing, Meeting Point, add-on, itinerary, Scheduling; ada tambahan MediaAsset deletion-reservation/tombstone gate di bagian akhir. | D5 appendix CMS/Catalog/Scheduling | Pertahankan semua endpoint/DTO/permission/error. Integrasikan Media deletion gate pada section Media yang sesuai dan tautkan D9 untuk lifecycle worker; jangan menyimpan blok media terpisah di akhir. Pastikan CMS Page dan TeamMemberProfile tidak tercampur dengan CrewProfile. |
| api-contracts-operations-finance-outbox-v1.md (333 baris) | Manifest, TripExecution, checklist, CrewProfile/roster, Departure History, Finance, Outbox/Notification, Audit, Restricted Evidence, Legal Hold, Finance binary read/archive, Media cleanup. | D5 appendix Operations/Finance/Outbox | Pertahankan route/DTO/read/write scopes/error/permission. Business policy ke D2; state ownership ke D3; schema ke D4; privacy/authorization ke D8; worker/runbook/media lifecycle ke D9; acceptance ke D10. Bedakan route yang tersedia pada main dari target contract. |
| authentication-and-authorization.md (132 baris) | Endpoint autentikasi/MFA yang tersedia, authorization contract, CSRF/Origin, coverage matrix, production gates, business decision boundaries, implementation status. | D5 auth appendix + D8 security parent | API endpoint dan wire contract ke D5; security policy/CSRF/permission enforcement/threat controls ke D8; coverage/test evidence ke D10; runtime status ke T. |

### 6.7.1 Aturan rekonsiliasi API

- Setiap endpoint hanya memiliki satu kontrak kanonis yang mencantumkan method/path, authentication, permission, request DTO, response DTO, error codes, idempotency, side effects, dan acceptance reference yang diperlukan.
- Parent API tidak menyalin kembali endpoint detail yang sudah dimiliki appendix domain. Parent hanya mengarahkan pembaca ke kontrak pemilik.
- Nama route, DTO, enum, permission identifier, dan test ID dipertahankan persis. Jangan menyederhanakan tabel endpoint dengan menghilangkan field, error, atau guard.
- Label CURRENT ON MAIN, TARGET CONTRACT, DEFERRED, dan ENVIRONMENT EVIDENCE REQUIRED harus dibedakan. Endpoint/schema yang tersedia tidak otomatis berarti seluruh workflow atau UI siap.
- Midtrans hanya satu kontrak integrasi pembayaran pelanggan NUN V1; tidak boleh muncul definisi status/payment flow berbeda pada parent dan appendix.
- MediaAsset association/deletion gate harus konsisten dengan D9; RestrictedEvidence tetap terpisah dari MediaAsset dan tidak menjadi alur upload KTP NUN.
- CSRF/Origin/permission policy tidak boleh hanya muncul pada dokumen API; D8 memiliki kontrol security canon, sementara D5 merujuk kontrak wire dan endpoint.

Status D5: audit struktur selesai pada pass ini; belum ada dokumen API yang diubah atau dihapus. Rekonsiliasi route-level akan dilakukan setelah D3/D4 dan D8/D9 canonical owner siap menerima bagian yang bukan kontrak API.
## 6.8 Audit awal D6 — Arsitektur Sistem dan Backend

Pemeriksaan enam dokumen arsitektur/backend menemukan overlap antara arsitektur sistem, deployment, technology decision, blueprint implementasi modul, use-case catalog, dan integration contracts. D6 perlu menjadi satu kontrak arsitektur modular monolith yang konsisten; detail operasional deployment dipisahkan ke D9 dan progres ke T.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| backend-system-architecture.md (277 baris) | Gaya arsitektur, module ownership, cross-domain rules, code map/status, request flow, transaction, engineering gates, lalu blok kedua Public/Admin/Finance application surfaces. | D6 parent | Pertahankan modular monolith, module boundaries, dependency direction, ports/adapters, request flow, transaction coordination, and one Admin Dashboard. Gabungkan §§150–269 ke bagian utama tanpa dua definisi arsitektur surface. Status implementasi ke T. |
| deployment-and-data-isolation.md (89 baris) | Model instalasi, konfigurasi client, provisioning, origins/cookie, backup/restore, migration/release, infrastructure decisions, API edge/workload identity. | D6/D9 | Model DB-per-client dan isolation principle ke D6; provisioning, origin configuration, backup/restore, release, environment, API edge operations ke D9. Pertahankan runbook detail sebagai appendix hanya jika unik. |
| technology-selection.md (156 baris) | Keputusan runtime, language/framework, workspace/monorepo, ORM, PostgreSQL, migration, API, build/quality/testing, dan beberapa open technology items. | D6/D10 | Integrasikan keputusan teknologi final beserta rationale/constraint ke D6. Build/test/CI gates ke D10. Pertahankan decision appendix hanya jika analisis kandidat dan trade-off masih diperlukan sebagai provenance; jangan ada keputusan teknologi tandingan. |
| backend-module-implementation-blueprint.md (417 baris) | Struktur modul NestJS, peta modul dan status, ownership/use case/invariant/test per modul, readiness, sequencing, lalu appended durable module sequencing/workplan dan provenance. | D6/D3/D5/D8/D10/T | Module boundaries, application use case, dependency order, and implementation pattern ke D6; ownership/invariant ke D3; API ke D5; security ke D8; acceptance/readiness ke D10; live progress ke T. Hapus duplicate workplan snapshot setelah seluruh unique sequence/gates dipindahkan. |
| backend-module-integration-contracts.md (441 baris) | Application interfaces, ownership, cross-domain orchestration, transaction context/lock order, Outbox envelope, retry/failure, observability, integration tests, dependency activation, appended MediaAsset lifecycle. | D6/D3/D5/D8/D9/D10 | Pertahankan interface, dependency DAG, orchestration, event envelope, retry/failure and cross-module rules yang unik di D6 atau appendix integrasi. Lock order/transaction invariant ke D3; routes ke D5; authorization/privacy ke D8; Media runtime/worker behavior ke D9; integration tests ke D10. |
| backend-use-case-catalog.md (231 baris) | Use case per domain, actor, command/query, orchestration, confirmed decisions, engineering status. | D6/D3/D5/T | Gunakan sebagai sumber inventaris untuk application/use-case catalog pada D6. Ownership/entity ke D3; route ke D5; status/progres ke T. Hilangkan pengulangan katalog yang sama di blueprint dan parent. |

### 6.8.1 Aturan rekonsiliasi D6

- Arsitektur target tetap modular monolith, deployment dan database terisolasi per klien, tanpa shared multi-tenant operational database atau SaaS control plane.
- Setiap domain memiliki owner; domain lain berkomunikasi melalui application interface/port atau event yang ditetapkan. Tidak ada direct cross-module Prisma writes atau direct object-storage calls.
- Dependency DAG harus satu dan konsisten. Tidak boleh ada circular dependency atau dua daftar sequencing dengan urutan berbeda.
- Backend architecture menjelaskan struktur sistem dan batas modul, bukan menyalin semua route/DTO (D5), field schema (D4), security matrix (D8), atau runbook (D9).
- Semua worker, role, database login, service, adapter, dan infrastructure harus dibuktikan sebagai kebutuhan nyata dan proporsional; pertahankan MediaScanWorker, MediaVariantWorker, dan MediaCleanupWorker sesuai keputusan, jangan menambah komponen tanpa alasan.
- Pisahkan target architecture dari fakta repository/runtime. Code map, PR status, migration status, dan readiness yang berubah harus berada di T/D10 dengan exact SHA.
- Deployment model tetap satu aplikasi Admin internal dengan modul peer termasuk Finance; Finance bukan subdomain/aplikasi terpisah pada V1.

Status D6: audit struktur selesai pada pass ini; belum ada dokumen D6 yang diubah atau dihapus. Konsolidasi parent dan dependency DAG dilakukan setelah D3/D5/D8/D9 ownership selesai dipetakan.
## 6.9 Audit awal D7 — Frontend Experience dan Integrasi UI

Spesifikasi frontend utama berjumlah 807 baris dan sudah memuat hampir seluruh kebutuhan V1, tetapi beberapa capability ditambahkan sebagai blok kedua/ketiga: Identity/Admin, Sitemap/URL, dan Team Directory. Struktur saat ini menyatukan checkout, CMS/media, auth, public site, Admin, dan acceptance, tetapi belum memiliki satu urutan kanonis.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| frontend-integration-specification.md §§1–12 | Otoritas/status evidence, shared UI, checkout Booker/participant, pembayaran, errors, Team Directory, Media Admin, accessibility/privacy, component state, acceptance, references. | D7 parent | Jadikan parent frontend tunggal; gabungkan Identity, Sitemap/URL, dan Team Directory ke section yang tepat. Pertahankan form field, UI state, error recovery, responsive/accessibility, SEO, and browser acceptance. |
| frontend-integration-specification.md §§13–14 dan appended Identity block | Login/MFA, reset/change password, staff directory/invitation, lifecycle/session revoke, RBAC, Owner bootstrap/recovery; ada beberapa preamble/heading yang mengulang. | D7 + D8/D5 | UI flow dan acceptance ke D7; API endpoints ke D5; security policy/permission/step-up/CSRF ke D8. Hapus duplicate preamble/section setelah seluruh unique FEA/IAM acceptance dipindahkan. |
| frontend-integration-specification.md Sitemap/URL sections | Sitemap, public/Admin origins, URL rules, navigation, SEO/share metadata, API mapping, route acceptance ditulis dalam lebih dari satu heading. | D7 | Satukan satu sitemap/URL/route map; pertahankan seluruh route, slug/redirect, canonical metadata, SEO, internal Admin separation, and navigation acceptance. |
| frontend-integration-specification.md Team Directory appended specification | Public list/detail, filters, editorial statistics, WhatsApp CTA, Admin CMS management, API target, privacy/security, acceptance, out-of-scope and status. | D7/D5/D8 | UI/UX, responsive behavior, states, CTA content and browser acceptance ke D7; API DTO/route ke D5; permission/PII/media purpose ke D8. TeamMemberProfile tetap CMS-owned dan terpisah dari CrewProfile/CrewRoster. |
| Repository Youuzzi/ZiroCraft-Travel-Frontend README | Next.js/React/TypeScript/Tailwind; public pages `/`, `/destinations`, `/packages`; dashboard UI foundation; authentication/protected data access not implemented; catalogue empty states until backend data; lint/format/typecheck/build commands. | D7 evidence + T/D10 | Gunakan sebagai evidence frontend runtime aktual. Pisahkan route/code yang sudah ada dari target UX; jangan mengklaim CMS, Booking, protected Admin, Finance, atau browser E2E telah tersedia. |

### 6.9.1 Aturan rekonsiliasi D7

- Public website dan Admin adalah dua experience surface; Admin tetap satu aplikasi internal dengan modul peer, termasuk Finance. Tidak ada login button di navigasi publik.
- Semua konten bisnis NUN—halaman, visi/misi, destinasi, paket, itinerary, FAQ, galeri, Team Directory, kontak, kebijakan—bersumber dari CMS/Catalog, bukan hardcoded sebagai sumber kebenaran.
- CMS V1 adalah structured content dengan fixed template, bukan page builder; artikel/blog publik tetap di luar V1.
- Team Directory publik menggunakan TeamMemberProfile CMS aggregate; CrewProfile/CrewRoster adalah data operasi kru. UI tidak boleh menggabungkan keduanya.
- Checkout Booker mengisi seluruh peserta pada satu sesi; tidak ada customer account, OTP peserta, participant intake link, atau KTP photo upload. NIK hanya teks yang dilindungi sesuai D8.
- Frontend tidak menjadi security boundary: permission, session, CSRF/Origin, PII read, and privileged actions tetap ditegakkan backend dan didefinisikan D8.
- Midtrans UI tetap berada pada website NUN sesuai keputusan bisnis; jangan mengasumsikan hosted redirect/payment link eksternal atau menampilkan metode yang belum diaktifkan/diuji.
- Status repository frontend saat ini harus tetap ditulis sebagai scaffold/UI foundation sesuai bukti README dan source; desain target bukan bukti implementasi.

Status D7: audit struktur dan repository evidence selesai pada pass ini; belum ada dokumen D7 yang diubah atau dihapus. Konsolidasi dilakukan setelah kontrak API D5 dan security D8 stabil agar route/permission/UI acceptance tidak saling bertentangan.
## 6.10 Audit lanjutan D8 — Identity, Privacy, Authorization, dan Media Purpose

Pemeriksaan tiga dokumen D8 menunjukkan parent Identity/Security telah memuat kontrak sesi, MFA, CSRF/Origin, rate limit, encryption, audit, staff lifecycle, dan security tests. Namun materi NIK serta schema identity/roster masih ditempel sebagai blok akhir. Authorization matrix dan Media purpose design memiliki rincian yang unik, tetapi keduanya mencampur beberapa ownership domain.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| identity-security-implementation-specification.md (588 baris) §§1–15 | Session/cookie, TOTP, recovery, step-up, CSRF/Origin/trusted proxy, rate limit, key management, AuditEvent, API identity, staff lifecycle, security tests/evidence, deployment gates; lalu appended NIK/privacy dan identity/roster schema reconciliation. | D8 parent | Integrasikan NIK/PII, encryption, masking, access/redaction, privacy notice/attestation, dan retention policy ke bagian privacy/data protection yang koheren. Pindahkan field/migration/roster schema ke D4/D3. Test evidence ke D10; status ke T. |
| backend-authorization-matrix.md (380 baris) | Actor/context, permission catalog, resource scope, Owner/Admin grants, delegation, step-up matrix, algorithm, negative tests, onboarding, lalu tambahan MFA/CMS/media/Finance/Media lifecycle/API edge. | D8 appendix authorization | Pertahankan permission identifiers, scope, decision algorithm, delegation, step-up, and negative authorization scenarios. Endpoint/API detail ke D5; deployment/workload boundary ke D9; test IDs/evidence ke D10. Hapus pengulangan permission policy setelah parent D8 disatukan. |
| cms-media-purpose-isolation-design.md (606 baris) §§1–12 | Purpose/visibility/scan status, DB model/associations, upload/read/delivery, backfill/preflight/migration, rollback, validation/storage adapter, API/auth, transaction/idempotency, cleanup/retention, Finance evidence handoff. | D8/D4/D5/D9/D10 | Purpose classification, authorization, privacy, association scope ke D8; field/constraint/backfill/migration ke D4; route/wire contract ke D5; storage/scanner/delivery/cleanup/worker behavior ke D9; test/preflight evidence ke D10. Appendix tidak boleh mengklaim seluruh Media runtime atau Finance archive target sudah tersedia. |

### 6.10.1 Batas keamanan dan privasi yang wajib dijaga

- NUN V1 tidak mengumpulkan foto/scan KTP. NIK diketik sebagai teks, divalidasi aplikasi, dienkripsi sebelum persistence, dimasking, dan tidak boleh muncul di log/analytics/tracing. NIK bukan primary key atau universal identity key.
- WNI-only dan usia minimum 17 tahun adalah policy checkout instalasi NUN V1, bukan constraint permanen shared Core/database. Model Core tetap nationality-neutral dan mendukung evolusi identity-document abstraction secara terencana.
- RestrictedEvidence dan MediaAsset adalah capability berbeda. RestrictedEvidence tidak digunakan untuk foto KTP NUN; lampiran Payment/Refund/Finance menggunakan MediaAsset private sesuai purpose/association dan permission yang sah.
- Permission, resource scope, CSRF/Origin, trusted proxy, step-up/MFA, audit, redaction, and Legal Hold controls harus memiliki satu definisi kanonis. Frontend menu visibility bukan enforcement.
- Legal Hold dan retention harus fail closed. Jangan mengarang retention duration atau legal basis; kebijakan peserta NUN minimum 12 bulan kalender setelah trip selesai harus dibedakan dari retensi finansial dan target generic archive.
- Finance evidence archive, generic Booking/Participant retention worker, dan archive-backed read belum boleh ditulis sebagai runtime/schema implemented jika bukti main belum mendukungnya.
- Media purpose/association must not be confused with media storage lifecycle. D8 owns purpose/security; D9 owns runtime/worker/storage; D4 owns physical schema.

Status D8: pemeriksaan struktur selesai; belum ada dokumen D8 yang diubah atau dihapus. Integrasi materi NIK/privacy dan pemisahan schema/runtime dilakukan setelah D4/D5/D9 menerima bagian yang menjadi ownership masing-masing.
## 6.11 Audit awal D9 — Runtime, Operasi, Deployment, dan Recovery

Pemeriksaan tujuh dokumen D9 menunjukkan Media Runtime parent memiliki beberapa blok append dengan penomoran tidak konsisten; CMS Runtime memiliki TeamMemberProfile append; operational readiness mencampur deployment, security, retention, Media, dan Finance archive. Runbook provisioning, backup, dan importer memiliki detail unik yang tidak boleh diringkas sampai hilang.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| media-runtime-implementation-specification.md (420 baris) | Purpose, architecture, provider preflight, file policy, upload/scan/attach, API, public/private delivery, cleanup, security, acceptance; appended Retention/Finance handoff, API/Outbox enforcement, dan blok Stable Media runtime dengan numbering tidak konsisten. | D9 parent | Satukan satu lifecycle dari intent → upload → scan → association → delivery → cleanup/retention. Pertahankan exact local runtime settings, DB roles/URLs, version/checksum, ClamAV, worker lease/batch/retry, and fail-closed rules. Pisahkan target provider/cache/Finance archive dari local behavior yang tersedia pada main. |
| cms-runtime-implementation-specification.md (553 baris) | CMS Page/SiteConfiguration/TeamMemberProfile model, revision lifecycle, Media integration, module/repository boundaries, API/auth, Outbox, tests, deployment gates; appended TeamMemberProfile ownership/admin lifecycle. | D6/D7/D9 | Domain aggregate/revision ownership ke D3; UI workflow ke D7; API DTO/route ke D5; permission/privacy ke D8; runtime/revision transaction/media/outbox behavior ke D9. Integrasikan TeamMemberProfile appendix ke section CMS yang sesuai, jangan ada dua model lifecycle. |
| refund-payout-exception-runtime-specification.md (88 baris) | RefundPayoutException state/invariant, route/authorization, private Media upload/read, acceptance. | D3/D5/D8/D9/D10 | Domain state ke D3; API/permission ke D5/D8; Media private runtime ke D9; acceptance/test evidence ke D10. Pertahankan appendix hanya jika detail runtime unik belum diserap parent. |
| media-runtime-provisioning.md (198 baris) | DB identities, worker roles, upload capability, preview/public delivery, CDN adapter, ClamAV, variants, Outbox scanner, fail-closed. | D9 appendix runbook | Pertahankan exact provisioning commands/identities/env vars and local-vs-provider behavior. Jangan menambah role/worker; role NOLOGIN dan provider-only harus dibedakan. |
| backup-and-recovery-v1.md (166 baris) | Backup scope, automatic/off-site target, verification, Admin export/backup, controlled restore, quarantine, local runtime create/verify, deployment decisions. | D9 appendix runbook | Bedakan yang tersedia pada main (manual local create/verify) dari target scheduler/off-site/atomic DB-media snapshot/restore orchestration/PITR/drill. Pertahankan pre/post-restore controls, Legal Hold, quarantine, key recovery, dan operator requirements. |
| finance-reconciliation-importer.md (78 baris) | SYSTEM_IMPORT trust boundary, dedicated PostgreSQL login, strict CLI configuration, input validation, transaction/idempotency/audit. | D9 appendix runbook | Pertahankan sebagai CLI-only importer. Bukan HTTP endpoint, Admin upload path, atau generic worker. Parser/SQL test evidence ke D10. |
| operational-readiness-specification.md (362 baris) | Topology, environments, secrets, DB identities, migration/release, health, workers, provider callbacks, storage, observability, backup, incident/runbook, production checklist, lalu appended Identity/retention/Finance archive/Media/API edge sections. | D9/D8/D10 | Deployment, runtime, operations, monitoring, backup, incident/runbook ke D9; security policy ke D8; release gate/evidence ke D10. Hapus repeated appended controls setelah pemilik canonical menerima seluruh detail. |

### 6.11.1 Batas runtime yang wajib dipertahankan

- Local NUN V1 menggunakan persistent local filesystem, ClamAV, local variants, dan backend public delivery; jangan mengklaim CDN/provider cache invalidation aktif pada local mode.
- Active local media workers adalah MediaScanWorker, MediaVariantWorker, dan MediaCleanupWorker. MediaCacheInvalidationWorker adalah provider-mode capability, bukan worker local V1.
- Pertahankan konfigurasi source-verified: ClamAV host default 127.0.0.1, port 3310, timeout 30 detik; scanner batch 10/lease 45 detik; variant batch 5/lease 90 detik; cleanup batch 3/lease 120 detik; batas dead-letter 8 attempts pada worker yang diverifikasi.
- MediaAsset retention saat ini hanya untuk MEDIA_ASSET. Jangan membuat generic Booking/Participant retention worker atau Finance archive worker sebagai bagian V1.
- Backup runtime yang tersedia adalah local encrypted create/verify. Scheduler, off-site copy, PITR, atomic DB/media snapshot, controlled restore orchestrator, dan restore drill belum boleh dinyatakan tersedia.
- Finance importer adalah command SYSTEM_IMPORT dengan PostgreSQL login khusus karena trigger memvalidasi session_user; bukan worker generik dan bukan HTTP endpoint.
- Production readiness memerlukan populated DB/storage preflight, persistent VPS volume, ClamAV, reverse proxy/no-store, secret/key recovery, monitoring/alerting, off-site backup, restore drill, operator/incident ownership, dan staging E2E.
- Jangan memperluas worker, role, service, database identity, atau infrastructure tanpa kebutuhan keamanan/operasional yang konkret dan proporsional.

Status D9: audit struktur selesai pada pass ini; belum ada dokumen D9 yang diubah atau dihapus. Penyusunan parent runtime akan dilakukan setelah D3/D5/D8 dan test/acceptance D10 dipetakan sehingga kontrak domain, API, security, dan worker tidak saling mengulang.
## 6.12 Audit awal D10 — Testing, Acceptance, Quality, dan Release Readiness

Pemeriksaan D10 menunjukkan backend-testing-specification.md berisi test catalog yang sangat luas (1.832 baris), tetapi menggabungkan test suites, final sweep batches, requirement-to-test traceability, audit history, dan readiness snapshot. Empat sumber readiness lain masih ada pada main tetapi telah dihapus pada branch saat ini; penghapusan branch tidak boleh dianggap bukti bahwa semua kontennya sudah terserap.

| Sumber | Temuan | Pemilik akhir | Tindakan konsolidasi |
|---|---|---|---|
| backend-testing-specification.md (1.832 baris) | Test strategy/layers/IDs, PostgreSQL integration, concurrency, IAM/security, CMS/Catalog/Media, Booking/Payment, Finance/Outbox, API/deployment security, final sweep batches, traceability/evidence, readiness snapshot. | D10 parent | Susun test catalog berdasarkan test layer dan domain; pertahankan setiap test ID, scenario, assertion, negative case, concurrency condition, source test path, CI evidence, dan environment limitation. Pisahkan readiness/release gates dari katalog test. |
| engineering-quality-strategy.md (91 baris) | Quality principles, test layers, mandatory scenarios, CI checks, PR policy, observability, implementation readiness. | D6/D9/D10 | Engineering/code review standards ke D6; observability operation ke D9; CI/test/release gate ke D10. Pertahankan sebagai appendix hanya jika standar unik belum terintegrasi. |
| implementation-readiness-matrix.md (335 baris pada main; file removed di branch) | Baseline, module readiness, design/order, PR gates, confirmed decisions, exclusions, evidence rules, audit crosswalk, schema migration and security gates, readiness checkpoint. | D10/T | Kriteria, residual risks, release gates, historical evidence ke D10; status modul/PR/CI terkini ke T. Snapshot stale tidak boleh menjadi current status. Konten harus dibuktikan sudah dipindahkan sebelum source removal dianggap final. |
| implementation-readiness-planning.md (487 baris pada main; file removed di branch) | Executive readiness, three-layer evidence model, assessment A–I, workstream readiness, dependency/critical path, risk register, implementation gates, acceptance, nine-step Docs-First/approval sequence, readiness matrix crosswalk. | D10/T | Evidence model, readiness gates, risk/critical path, Docs-First sign-off criteria ke D10; live module progress ke T. Pertahankan aturan explicit user approval sebelum implementation. Verifikasi semua unique decisions dan dependency sebelum menganggap penghapusan branch aman. |
| v1-implementation-workplan.md (101 baris pada main; file removed di branch) | Implementation principles, workstream snapshot, manual PRE_TRIP, manifest, cross-workstream invariants, sequence, source references. | D2/D3/D6/D10/T | Business/operations invariants ke D2/D3; architecture/dependency sequence ke D6/D10; current progress ke T. Hindari tracker atau status kedua. |
| documentation-audit-register.md (2.001 baris pada main; file removed di branch) | Inventory, audit per group, historical findings, cross-audits, decisions, source references, Docs-First checkpoints, final reconciliation, inventory checkpoint. | D10 sementara; kemudian dapat dihapus | Pindahkan hanya audit/sign-off evidence yang masih relevan, accepted gaps, provenance yang tidak ada duplikat, dan final Docs-First closure ke D10. Jangan memindahkan seluruh snapshot historis atau status lama sebagai current truth. Penghapusan branch harus diverifikasi terhadap konten, bukan hanya file status removed. |

### 6.12.1 Aturan rekonsiliasi D10

- Setiap acceptance requirement harus memiliki ID stabil, domain owner, test layer, assertion/negative case, sumber executable test bila tersedia, dan status evidence (executed, manual, target-only, atau environment-dependent).
- Test catalog dan release readiness adalah dua struktur berbeda di dalam D10: test detail tidak boleh tenggelam dalam executive readiness, dan readiness matrix tidak boleh menjadi test catalog kedua.
- CI status harus selalu menyebut exact SHA, workflow/run, event, dan cakupan. CI main tidak membuktikan browser E2E frontend, populated-client migration preflight, production deployment, backup restore drill, atau provider onboarding.
- Status implementasi yang berubah harian hanya berada pada T. D10 menyimpan stable acceptance criteria, release gates, residual risks, and sign-off evidence.
- PR policy dan quality standards tidak boleh duplikat antara D6 dan D10. D6 owns engineering architecture/process constraints; D10 owns test/release verification.
- CI final hanya dijalankan setelah seluruh dokumen induk stabil, link/heading/traceability checks selesai, dan diff final diperiksa. Jangan menjalankan CI berulang selama drafting.
- Final Docs-First sign-off dan persetujuan eksplisit pengguna tetap menjadi gerbang sebelum coding/implementation dimulai.

Status D10: audit struktur awal selesai. backend-testing-specification.md belum diubah. Readiness matrix, planning, workplan, dan audit register telah berstatus removed pada branch dibanding main; konten sumbernya masih harus di-crosswalk terhadap D10/T sebelum deletion dinyatakan aman. Tidak ada file tambahan yang dihapus pada pass ini.
### 6.3.2 Rekonsiliasi aktual D2 pada pass ini

Rekonsiliasi dilakukan langsung pada dua parent D2 setelah membandingkan keduanya dengan `nun-schema-gap-decision-brief.md`, `booking-public-checkout-design.md`, `private-trip-request-offer-lifecycle-audit.md`, `departure-trip-execution-lifecycle-audit.md`, dan `finance-outbox-reconciliation-audit.md`.

- `business-workflows.md` diringkas dari 208 menjadi 168 baris. Langkah checkout kini merujuk satu alur pembayaran kanonis pada §5; paragraf kebijakan pembatalan rinci dirujuk ke register keputusan; ringkasan status domain yang menduplikasi state catalog D3 dihapus; daftar skenario pengujian dipindahkan menjadi rujukan D10. Alur bisnis tetap mempertahankan Team Directory, Open/Private Trip, Midtrans in-website, expiry instruksi awal 15 menit, H-3, manifest, roster sederhana, PRE_TRIP manual, CMS, Finance, dan IAM.
- `client-decisions-and-open-items.md` diringkas dari 208 menjadi 187 baris. Bagian status pasca-pertemuan yang mengulang keputusan CONFIRMED diganti menjadi informasi onboarding/non-blocking; detail checkout Booker yang berulang disatukan; aturan DP 50%/FULL 100% dijadikan satu pernyataan; salinan tabel refund pada bagian H-3 dihilangkan karena policy canon berada di §2.7.
- Seluruh keputusan spesifik NUN dari schema-gap brief telah ditemukan di register: WNI-only sebagai tenant/checkout policy (bukan universal DB constraint), minimum usia 17 tahun, gender MALE/FEMALE, tanpa foto KTP, manifest tanpa attendance, PRE_TRIP manual, dan roster kru sederhana. Keputusan tersebut dipertahankan sebagai keputusan bisnis; detail schema/API/security/runtime tetap dialihkan ke D3–D9.
- Private Trip audit dipakai untuk menjaga pemisahan Request/Offer/Booking, no capacity hold sebelum acceptance, GROUP allocation, Offer snapshot, close/withdraw, dan tidak adanya customer account/OTP/magic link. Invariant, locking, composite FK, API route, dan evidence tetap menjadi owner D3/D4/D5/D10, bukan digandakan di D2.
- Departure lifecycle audit dipakai untuk menjaga pemisahan operator cancellation sebelum trip dan ABORTED setelah TripExecution dimulai, manifest sebagai registered-participant read model, roster sederhana, no attendance/check-in, dan no PRE_TRIP readiness. Detail CapacityAllocation sequence, History snapshot, locking, execution lifecycle, serta acceptance ID tetap milik D3/D4/D5/D10.
- Finance/outbox audit hanya memengaruhi batas bisnis Finance pada D2: operational recordkeeping/reconciliation, bukan ERP/general ledger; Finance tidak mengubah Booking/Payment. Transaction, source facts, lock/idempotency, Outbox, archive, API, dan worker behavior dimiliki D3/D5/D9/D10.

**Status D2:** dua parent telah melalui konsolidasi struktur dan pengurangan duplikasi. Belum dinyatakan final sampai cross-reference seluruh parent D1–D10, terminologi bisnis/domain, serta skenario pengecualian yang dihapus dari alur D2 dipastikan terwakili pada D10. Tidak ada dokumen sumber dihapus pada pass ini.
### 6.5.2 Rekonsiliasi aktual D3 dan appendix transaksi

Rekonsiliasi konten dilakukan langsung pada parent D3 dan appendix transaksi setelah memeriksa ownership, lifecycle, dan transaction map.

- `domain-model-and-data-ownership.md` menyatukan implikasi keputusan bisnis ke satu section yang hanya menyimpan konsekuensi model; nilai policy NUN dirujuk ke D2. Blok panjang yang mengulang Booker/PII/DP/refund/H-3 dan status schema dipangkas karena owner-nya adalah D2/D4/D8/T.
- Katalog Status dan Lifecycle yang sebelumnya didahului heading placeholder `Lifecycle dan transisi status domain` kini memiliki satu heading parent yang kanonis. Katalog aggregate/state tetap di D3; D2 tidak lagi mengulang allowlist status.
- Peta transaksi lintas domain yang sebelumnya ditempel di akhir `transaction-specifications.md` dipindahkan ke D3 sebagai `Batas transaksi lintas domain`. Tabel tersebut mencatat orchestrator, domain owner/command port, dan fakta yang harus commit bersama; lock order, isolation, idempotency, rollback, dan concurrency detail tetap di appendix.
- `transaction-specifications.md` diringkas dari 779 menjadi 664 baris. Ringkasan keputusan pembayaran/pengisian peserta yang sudah dimiliki D2 dihapus; peta transaksi ringkas yang kini dimiliki D3 dihapus dari appendix; section 15 dirapikan menjadi ownership keputusan/invariant/evidence, dengan penegasan bahwa BALANCE tidak mewarisi expiry 15 menit instruksi awal.
- Finance reconciliation source facts, typed source identity, statement-line idempotency, source locking, reversal, reporting metric semantics, Expense lifecycle, FinanceAdjustment, dan archive concurrency tetap dipertahankan pada appendix karena memiliki invariant transaksi yang rinci. Finance archive/media runtime harus disinkronkan lagi dengan D9 sebelum appendix dinyatakan final.
- Lifecycle Private Trip mempertahankan no capacity hold sebelum Offer acceptance, satu Offer ACCEPTED per Request, satu Booking per Offer, snapshot Offer immutable, GROUP allocation, grant revocation saat close/convert, serta penutupan Request yang menarik DRAFT/SENT Offers dan mencabut grants secara atomik. Detail route tetap D5; state/aggregate D3; schema D4.
- Lifecycle Departure mempertahankan perbedaan CANCELLED sebelum trip dan ABORTED setelah TripExecution dimulai; manifest bukan attendance; History adalah snapshot peserta terdaftar; roster operasional tetap terpisah dari TeamMemberProfile. Detail physical FK/index di D4, API di D5, dan acceptance di D10.

**Status D3:** parent domain dan appendix transaksi telah direstrukturisasi dan duplikasi business policy dipangkas. Belum final: crosswalk field-level ke D4 (120 models/37 migrations), route/state consistency ke D5, permission/privacy ke D8, media/Finance archive runtime ke D9, serta seluruh test/acceptance ID ke D10 harus diverifikasi sebelum sumber lama dipindahkan atau dihapus.
### 6.6.2 Rekonsiliasi field-level Data Dictionary terhadap Prisma `main`

Schema Prisma pada `main` (`packages/database/prisma/schema.prisma`, SHA `a7b6ccb257dfa46f53e6fdcfca9416aaaae83dae`) diperiksa secara terprogram terhadap inventory Data Dictionary. Hasil awal mengonfirmasi 120 model; seluruh tabel memiliki representasi pada Data Dictionary, tetapi delapan ketidaksesuaian field ditemukan dan diperbaiki pada `postgresql-data-dictionary.md`.

| Tabel | Ketidaksesuaian yang diperbaiki |
|---|---|
| `team_member_profiles` | Menambahkan `version integer` yang ada pada Prisma. |
| `team_member_profile_revisions` | Mengganti nama kolom dokumentasi `publication_state` menjadi kolom aktual `status`. |
| `team_member_profile_revision_media` | Menambahkan `team_member_profile_id uuid` untuk composite ownership FK. |
| `booking_price_snapshot_lines` | Menambahkan `booking_id`, `participant_id`, dan `allocation_scope` yang ada pada Prisma. |
| `payment_instructions` | Menuliskan `created_at` dan `updated_at` secara eksplisit; field provider tetap ditandai target additive, bukan main. |
| `reconciliation_records` | Memperbaiki tipe dan field eksplisit: source_type varchar(40), empat typed source FK, statement provider/account/line, creation_channel varchar(24), import_payload_hash varchar(128), serta nullability aktual. |
| `legal_hold_subjects` | Mengoreksi baseline main menjadi `subject_type` + `subject_id` polymorphic; `retention_subject_id` tetap target additive yang belum tersedia. |
| `payment_exception_resolutions` | Menambahkan `idempotency_record_id uuid` yang wajib pada Prisma. |

Setelah koreksi, seluruh 120 model Prisma memiliki semua scalar field yang tercantum dalam Data Dictionary. Field target additive yang tidak ada pada Prisma main tetap ditandai terpisah: PaymentInstruction provider fields, PaymentTransaction provider/instruction fields, `finance_report_export_jobs`, serta `retention_duration_value/unit`. Field tersebut tidak boleh dilaporkan sebagai sudah tersedia.

Catatan: pemeriksaan ini membandingkan nama tabel dan scalar field Prisma terhadap Data Dictionary. Pemeriksaan lanjutan tetap diperlukan untuk tipe/nullability/default setiap kolom, raw SQL trigger/constraint, index, migration ordering, dan perbedaan intentional antara Prisma model dan SQL migration. Ini bukan pengganti DDL/preflight review.

**Status D4:** Data Dictionary telah diperbaiki pada level field inventory dan baseline main. DDL Design, Logical Schema, schema readiness, dan blueprint gap masih perlu direkonsiliasi agar tidak ada definisi physical schema kedua, status CURRENT/TARGET yang salah, atau dependency migration yang hilang.
### 6.6.3 Sinkronisasi DDL dengan schema main dan status migration

`postgresql-ddl-design.md` diperbarui untuk menghilangkan klaim bahwa Team Directory dan MediaAsset lifecycle masih berada pada branch PR #137. Koreksi meliputi:

- `team_member_profiles`, `team_member_profile_revisions`, dan `team_member_profile_revision_media` kini dicatat sebagai schema `main`; kolom revision yang benar adalah `status`, bukan `publication_state`; media association memakai composite owner/revision FK yang juga memuat `team_member_profile_id`; TeamMemberProfile memiliki `version` untuk optimistic concurrency.
- `MediaAsset.storage_object_version`, `public_delivery_blocked_at`, `storage_delete_reserved_at`, `storage_delete_started_at`, dan `storage_deleted_at` sudah tersedia pada Prisma/migration `main` setelah PR #137. Kolom tersebut bukan target additive; runtime/provider/production readiness tetap status terpisah.
- `MediaAsset.storage_object_version` didokumentasikan sebagai varchar(500), mengikuti Prisma `main`, bukan varchar(240).
- First Owner bootstrap command kini dicatat sebagai capability yang telah digabung ke `main`; status runtime dan deployment tetap harus dibuktikan terpisah.
- Baseline DDL yang stale 114/28 diperbarui menjadi 120 Prisma models dan 37 migration directories pada SHA main `65e13f52b537bfb7b213f3952837963a36d6e938`, CI #3428 SUCCESS. Snapshot 100/876 dan 114/28 dipertahankan hanya sebagai provenance historis.
- Urutan migration kini menyatakan Team Directory dan MediaAsset/RetentionSubject/RetentionAssignment MediaAsset cleanup telah berada pada main; generic typed Booking/Participant retention, direct Legal Hold FK, dan canonical policy duration masih target additive.

Status D4 saat ini: Data Dictionary scalar-field inventory telah cocok dengan 120 model Prisma; delapan ketidaksesuaian diperbaiki. DDL stale branch/current-status claims juga diperbaiki. Logical Schema, schema readiness, dan schema-gap blueprint masih mengandung duplikasi serta snapshot historis yang perlu dipisahkan; pemeriksaan tipe/default/nullability, SQL trigger/index, dan migration dependency belum final.

## 6.13 Konsolidasi konten D5 — Parent Kontrak API V1

Parent `docs/api/api-contracts-v1.md` telah direstrukturisasi dari 651 menjadi 164 baris. Konten lintas domain yang benar-benar shared dipertahankan pada parent; route, DTO, permission per operasi, domain error, dan alur integrasi rinci diarahkan ke appendix pemiliknya.

| Materi lama | Lokasi kanonis setelah konsolidasi | Hasil |
|---|---|---|
| Konvensi JSON, UUID, timestamp, uang, pagination, requestId/correlation ID, public/private read boundary | D5 §§1–2 | Dipertahankan sebagai satu standar lintas domain. |
| Success envelope, collection envelope, error envelope, HTTP semantics | D5 §§3–4 | Dipertahankan utuh; detail error domain tetap pada appendix. |
| Daftar route Login/MFA/Identity yang berulang pada parent | `authentication-and-authorization.md`; security policy pada D8 | Parent tidak lagi menjadi daftar route autentikasi kedua. |
| Route public Booking/checkout, Private Trip, payment instructions, Midtrans, cancellation/refund | `api-contracts-booking-payment-v1.md`; kebijakan bisnis D2 | Seluruh detail operasi tetap pada appendix Booking/Payment. |
| Route CMS/Media/Catalog/Pricing/Scheduling/Team Directory | `api-contracts-cms-catalog-scheduling-v1.md` | Appendix menjadi satu-satunya pemilik route/DTO domain tersebut. |
| Route Operations/Crew/Finance/Outbox/Audit/Legal Hold | `api-contracts-operations-finance-outbox-v1.md` | Appendix menjadi satu-satunya pemilik route/DTO domain tersebut. |
| Permission catalog lintas domain dan CSRF/Origin/session security | Authorization matrix dan Identity/Security D8; endpoint binding tetap pada appendix D5 | Tidak ada katalog permission kedua pada parent; D5 merujuk policy kanonis D8. |
| Idempotency, hash payload, conflict semantics, optimistic concurrency, database concurrency | D5 §6; lock order dan transaction boundary pada D3 | Shared API semantics dipertahankan, implementasi domain tidak diduplikasi. |
| API consumer, API acceptance, integration qualities, OpenAPI, status runtime | D5 §§7–9 dan D10 | Consumer/domain contract map, operation checklist, evidence boundary, dan OpenAPI gate dipertahankan. |
| Kebijakan H-3, refund, DP, Midtrans, TripExecution ABORTED, kapasitas hangus | D2; D5 §10 hanya menyatakan ownership/reference | Keputusan bisnis tidak lagi didefinisikan ulang di API parent. |

### 6.13.1 Pemeriksaan kehilangan konten

- Seluruh empat appendix telah diperiksa heading dan konten kunci: Booking/Payment mencakup Midtrans, checkout context, participant payload, cancellation/refund; CMS/Catalog mencakup Team Directory, Media wire runtime, deletion/tombstone gate; Operations/Finance mencakup runtime evidence, CSRF gap, Finance, Outbox; Auth appendix mencakup login, MFA, invitation/reset, CSRF token dan coverage.
- Parent mempertahankan standar response/error, HTTP semantics, idempotency, optimistic concurrency, API operation checklist, status runtime boundary, serta link ke seluruh appendix. Detail endpoint tidak dihapus dari keluarga D5; hanya dipindahkan dari parent duplikatif ke appendix pemilik.
- D5 parent tetap menyebut status runtime secara agregat dan menegaskan subset implemented tidak menjadikan satu domain sepenuhnya implemented. Exact route/controller evidence tetap ada pada appendix domain.
- Permission catalog lengkap dikelola D8; endpoint appendix tetap menyebut permission yang diperlukan per operasi. Ini menghindari dua definisi permission yang dapat drift.
- Business policy tidak disalin ke API parent; D2 adalah source of truth. D5 hanya menjelaskan implikasi kontrak transport.

Status D5: parent telah dikonsolidasikan dan link appendix diverifikasi pada branch. Appendix detail belum dihapus; semuanya tetap dibutuhkan sebagai bagian keluarga D5. Perlu final link/heading consistency pass setelah D8 dan D10 stabil.

## 6.14 Konsolidasi konten D6 — Arsitektur Sistem Backend

Parent `docs/architecture/backend-system-architecture.md` telah direstrukturisasi dari 277 menjadi 189 baris. Definisi arsitektur utama kini memiliki satu alur: deployment model → module boundaries/ownership → dependency → request/transaction → application surfaces → technology baseline → code layout → implementation evidence boundary.

| Materi sumber | Lokasi kanonis | Hasil |
|---|---|---|
| Modular monolith, DB-per-client, no shared multi-tenant DB/control plane, deployment per instalasi | D6 §§1–2 | Dipertahankan sebagai keputusan arsitektur inti. |
| Domain responsibility map | D6 §3 ringkasan; aggregate/entity/state rinci D3 | D6 tidak lagi menjadi data dictionary atau domain model kedua. |
| Cross-domain business rules DP/refund/H-3/Booking/Payment/participant allocation | D2 dan D3 | D6 hanya mempertahankan dependency/ownership dan larangan direct cross-module writes. |
| Public/Admin/Finance architecture | D6 §6 | Disatukan menjadi satu keputusan: website publik, satu Admin Dashboard, Finance sebagai modul peer di dalam Admin. Detail route/UX ke D7 dan API ke D5. |
| RBAC permission list, session, CSRF, PII | D8; endpoint contract D5 | D6 tidak lagi menyimpan permission matrix atau security policy kedua. |
| Transaction boundary, idempotency, lock order | D6 §5 ringkasan; detail kanonis D3 Transaction Specifications | Tidak ada duplicate lock-order table di parent. |
| Node.js 26, TypeScript, NestJS 12, ESM, Rush 5.182.1, PNPM 10.27.0, Prisma 7, PostgreSQL 18/18.7, REST/OpenAPI, Vitest, Prettier | D6 §7; rationale/candidate analysis di `technology-selection.md` | Baseline teknologi disatukan tanpa menyalin seluruh evaluasi vendor. |
| Package layout dan code boundary | D6 §8 | Dipertahankan sebagai peta target; tidak mewajibkan membuat seluruh package kosong. |
| Detailed module ownership/use cases/invariants/acceptance per domain | `backend-module-implementation-blueprint.md` | Dipertahankan sebagai appendix D6 karena detail per-modul terlalu rinci untuk parent. Status dinamis harus dibersihkan/dirujuk ke T/D10 pada pass lanjutan. |
| Application interfaces, cross-module orchestration, event envelope, retry/failure, transaction context | `backend-module-integration-contracts.md` | Dipertahankan sebagai appendix D6 karena kontrak teknis integrasi unik dan tidak digandakan pada parent. |
| Full command/query/use-case inventory | `backend-use-case-catalog.md` | Dipertahankan sebagai appendix D6; perlu cross-reference consistency pass terhadap D3/D5 dan blueprint. |
| Deployment provisioning, proxy, secrets, database identities, backup/restore, monitoring | D9 | D6 hanya mempertahankan installation model dan link; operational detail bukan bagian parent architecture. |
| Live runtime/PR/CI/module progress | T dan D10 | Parent tidak menyimpan status progress yang berubah. Exact implementation facts tetap berada pada appendix/evidence register sampai dipindahkan. |

### 6.14.1 Pemeriksaan batas arsitektur

- D6 tetap menetapkan modular monolith dan DB-per-client; tidak ada shared multi-tenant database/control plane.
- CMS TeamMemberProfile, CrewProfile/CrewRoster, dan Identity User ditegaskan sebagai konsep terpisah.
- Scheduling memiliki capacity; Booking menggunakan port resmi Scheduling; Payment memiliki fakta pembayaran dan participant allocation ledger; Finance tidak menulis status Booking/Payment.
- CMS mengelola content/revision; Media memiliki asset lifecycle. Domain lain tidak melakukan direct storage calls.
- Finance berada di dalam satu Admin Dashboard, bukan subdomain/aplikasi terpisah.
- Baseline toolchain mengikuti keputusan pada technology-selection.md: Node.js 26, NestJS 12/TypeScript ESM, Rush + PNPM, Prisma 7, PostgreSQL 18, REST/OpenAPI, Vitest. CI/toolchain evidence harus tetap merujuk exact SHA pada D10/T.
- Tidak ada worker, role, service, adapter, package, atau infrastructure baru yang ditambahkan hanya demi pemisahan abstrak.

Status D6: parent telah dikonsolidasikan pada branch. Tiga appendix backend tetap dipertahankan karena memiliki detail teknis unik; belum ada penghapusan sumber D6. D6 memerlukan final consistency pass setelah D8/D9/D10 diselesaikan.

## 6.15 Konsolidasi konten D8 — Identity, Privacy, dan Authorization

Parent `identity-security-implementation-specification.md` telah direstrukturisasi dari 588 menjadi 504 baris. Materi input NIK yang sebelumnya berada di bagian akhir kini menjadi §16 pada parent D8; blok rekonsiliasi schema/roster yang bercampur ownership telah dikeluarkan dari D8.

| Materi | Pemilik kanonis | Hasil |
|---|---|---|
| Session/cookie, MFA/TOTP/recovery, step-up, anti-replay, CSRF/Origin/trusted proxy, durable rate limit, key management, AuditEvent, staff lifecycle, password reset, First Owner bootstrap | D8 parent §§1–15 | Dipertahankan pada satu struktur security implementation. |
| NIK 16 digit, typed-only/no KTP photo, encryption/masking, no plaintext log/analytics, PII read audit, identity privacy boundary, RestrictedEvidence vs MediaAsset | D8 parent §16 | Diintegrasikan ke parent; sumber temp upload/KTP legacy tidak lagi menjadi blok appendix kedua. |
| Identity document abstraction, target fields, issuer country, registered address ciphertext, identity policy version, migration sequence | D4 Data Dictionary/DDL | D8 tidak lagi menjadi pemilik schema target; field tetap diberi label TARGET bila belum ada pada main. |
| CrewProfile, DepartureCrewRosterEntry, CrewAssignment ownership dan lifecycle | D3 Domain Model | Roster operasional tetap terpisah dari TeamMemberProfile CMS dan Identity User. |
| Permission catalog, actor/resource scope, delegation, step-up matrix, authorization algorithm, negative authorization cases | `backend-authorization-matrix.md` appendix D8 | Tetap menjadi appendix karena rincian permission dan deny matrix unik. |
| CMS Media purpose, visibility, association and access policy | `cms-media-purpose-isolation-design.md` appendix lintas D8/D4/D5/D9/D10 | Tetap menjadi appendix untuk purpose/security matrix; schema/migration ke D4, route ke D5, worker/storage runtime ke D9, test evidence ke D10. |
| Retention/Legal Hold, Finance evidence, media deletion | D8 untuk security/privacy/hold control; D4 untuk schema; D9 untuk worker/runtime; D10 untuk acceptance | Tidak boleh menganggap generic Booking/Participant/Finance retention atau Finance archive sudah tersedia pada main. |
| Threat, incident, privacy legal basis, retention duration | D8 controls; D2/business/legal owner; D9 runbook; D10 gates | Tidak dibuat dokumen baru tanpa kebutuhan. Tidak mengarang legal basis/durasi. |

### 6.15.1 Konsistensi security dan business policy

- NUN V1 meminta NIK 16 digit sebagai string yang diketik peserta; tidak mengumpulkan foto/scan KTP dan tidak mengaktifkan TemporaryRestrictedUpload/KTP_FRONT.
- NIK disimpan terenkripsi, dimasking pada UI, tidak dipakai sebagai primary/public identifier, dan tidak muncul pada log, tracing, analytics, telemetry, atau error payload.
- WNI-only adalah policy instalasi NUN, bukan constraint universal Core. Core tidak boleh menyimpulkan kewarganegaraan dari jenis dokumen atau issuing country.
- RestrictedEvidence dan MediaAsset tetap capability terpisah. Tidak ada foto KTP pada alur checkout NUN V1; bukti Refund/Finance menggunakan MediaAsset private dengan purpose/association yang tepat.
- D8 parent owns security controls and privacy; D2 owns business decision; D3 owns aggregate/roster; D4 owns physical field/migration; D5 owns API wire contract; D9 owns runtime/worker; D10 owns test/release evidence.
- Schema reconciliation identity/roster yang sebelumnya ditempel di D8 telah dipindahkan ke D3/D4. Tidak ada schema field target yang dinyatakan current tanpa bukti Prisma/migration main.

Status D8: parent identity/security telah dikonsolidasikan; authorization matrix dan CMS media purpose design tetap dipertahankan sebagai appendix teknis yang unik. Final review masih perlu memeriksa stale cross-references, permission identifier consistency, dan status runtime/evidence setelah D9/D10 selesai.

## 6.16 Konsolidasi konten D9 — Media Runtime dan CMS Runtime

D9 parent Media Runtime telah direstrukturisasi dari 420 menjadi 340 baris. Tiga blok append yang sebelumnya berada setelah bagian referensi kini dipindahkan ke §11.2–§11.4 dan diberi satu alur lifecycle yang konsisten. Dokumen CMS Runtime juga dikurangi dari 553 menjadi 498 baris dengan menghapus blok TeamMemberProfile yang mengulang kontrak pada §2.5 dan §3.

| Materi sumber | Lokasi kanonis | Hasil |
|---|---|---|
| Purpose/visibility, local storage, ClamAV, image processing, public delivery, file policy, upload intent/completion/scan/attach | D9 Media Runtime §§1–10 | Dipertahankan sebagai lifecycle runtime utama. |
| Orphan cleanup, retention assignment, lock order, grace period, legal hold, exact-version deletion, tombstone, retry | D9 Media Runtime §§11–11.3 | Disatukan dalam satu urutan cleanup. |
| Asset-wide `storage_delete_reserved_at`, `storage_delete_started_at`, `storage_deleted_at` latches; API/Outbox replay guard | D9 Media Runtime §11.2 | Dipindahkan dari append-only subsection berbahasa Inggris ke struktur utama berbahasa Indonesia. |
| Finance evidence archive, typed source map, two-phase archive/original-delete, no-action/quarantine | D9 Media Runtime §11.4; schema target di D4; permission di D8; acceptance di D10 | Dipertahankan sebagai target, tidak diklaim sudah implemented pada main. |
| Exact worker batch/lease/DB role/URL provisioning dan local-vs-provider adapter | `media-runtime-provisioning.md` | Tetap sebagai runbook appendix karena detail konfigurasi/provisioning unik. |
| TeamMemberProfile CMS ownership, schema field, revision lifecycle, media association, permission, public projection | CMS Runtime §§2.5, 3.0, 3.2.1; D3/D4/D5/D7/D8 untuk masing-masing ownership | Blok TeamMemberProfile appended yang mengulang bagian utama telah dihapus setelah pemetaan; CMS runtime tidak lagi punya definisi kedua. |
| CMS Page/Team Directory fixed template, revision, slug redirect, PageRevisionMedia, SiteConfiguration contact | CMS Runtime §§2–4 | Tetap menjadi spesifikasi runtime CMS. |
| RefundPayoutException state/API/proof integration | `refund-payout-exception-runtime-specification.md` | Tetap sebagai appendix kecil karena detail exception runtime unik; domain state D3, route D5, security D8, media runtime D9. |
| VPS deployment, secret, database identity, health, worker activation, observability, backup/restore, incident runbook | `operational-readiness-specification.md`, `backup-and-recovery-v1.md`, `media-runtime-provisioning.md` | Tetap sebagai runbook/operations appendices; status readiness dan bukti release ke D10/T. |
| Finance reconciliation importer | `finance-reconciliation-importer.md` | Tetap sebagai CLI-only operational appendix; bukan HTTP API atau worker generik. |

### 6.16.1 Batas implementasi D9

- Runtime lokal V1 menggunakan persistent filesystem, ClamAV, local variants, dan backend public delivery yang memeriksa PostgreSQL setiap request serta no-store.
- MediaScanWorker, MediaVariantWorker, dan MediaCleanupWorker adalah worker lokal yang disetujui. Cache invalidation provider-only bukan worker lokal aktif.
- RetentionSubject/RetentionAssignment yang tersedia pada main hanya mengaktifkan kategori MEDIA_ASSET. Generic Booking/Participant retention dan Finance evidence archive tetap target.
- Finance proof yang masih CLAIMED tidak boleh dihapus oleh MediaCleanupWorker. Tidak ada worker Finance archive sampai schema, policy, permission, dan acceptance benar-benar tersedia.
- Backup lokal create/verify tidak membuktikan off-site backup, scheduler, PITR, atomic DB/media snapshot, controlled restore, atau restore drill tersedia.
- Finance importer tetap CLI SYSTEM_IMPORT dengan PostgreSQL login khusus, bukan endpoint HTTP, Admin upload, atau worker.
- Tidak ada penambahan worker, role, service, database login, adapter, atau infrastructure hanya demi memisahkan modul secara abstrak.

Status D9: Media Runtime parent dan CMS Runtime telah dirapikan; appendix provisioning, backup/recovery, importer, operational readiness, dan RefundPayoutException tetap dipertahankan karena detail operasional/runtime yang unik. Final D9 review masih harus memeriksa stale links, status CURRENT/TARGET, dan consistency test/evidence dengan D10.

## 6.17 Konsolidasi struktur D7 — Frontend Integration

Dokumen `frontend-integration-specification.md` dirapikan dari 807 menjadi 788 baris. Wrapper source yang hanya mengulang provenance untuk Identity, Sitemap, dan Team Directory dihapus; konten spesifik tetap dipertahankan dalam satu parent dengan section yang dapat dinavigasi.

| Bagian | Struktur setelah pass |
|---|---|
| §6 | Wire integration Team Directory/CMS/Media yang diperlukan frontend. |
| §13 | Ringkasan UI autentikasi, MFA, dan pemulihan akun staf. |
| §14 | Detail Admin Staff Directory, lifecycle staf, session, dan RBAC. |
| §15 | Sitemap, URL, SEO, dan navigasi website. |
| §16 | Pengalaman publik dan Admin Team Directory. |

Batas ownership yang harus dijaga pada final D7 pass:
- D7 owns UI/UX, page/route behavior, responsive/accessibility, loading/error/empty state, frontend API integration, SEO, and browser acceptance.
- D5 owns route/DTO/error/permission binding per endpoint; D8 owns security policy and authorization enforcement; D3/D4 own domain/schema; D9 owns runtime/media delivery.
- TeamMemberProfile adalah CMS editorial profile; CrewProfile/CrewRoster adalah operasi kru; Identity User adalah akun staf. Ketiganya tidak boleh disatukan.
- Public content NUN harus CMS-managed; public website tidak menampilkan login button; Admin tetap aplikasi internal tunggal.
- Checkout Booker mengisi peserta satu sesi; tidak ada customer account, OTP peserta, participant intake link, atau KTP photo upload.

Status D7: struktur dan source provenance telah dirapikan, tetapi isi Team Directory masih memiliki detail API/model yang beririsan dengan D3/D4/D5/D8/D9. D7 memerlukan final ownership trim dan link/acceptance reconciliation setelah appendix teknis stabil; tidak ada keputusan UI atau API yang dihapus pada pass ini.

## 6.18 Konsolidasi konten D10 — Test Catalog dan Release Readiness

Dokumen D10 telah diubah dari sekadar gabungan test catalog + snapshot readiness menjadi dua bagian yang jelas: §17 requirement-to-test traceability/evidence provenance dan §18 stable release-readiness framework. Snapshot status per workstream, blocker aktual, PR/CI, dan tanggal verifikasi diarahkan ke tracker T.

| Materi sumber | Lokasi kanonis | Hasil |
|---|---|---|
| Test strategy, test layers, ID convention, PostgreSQL integration, concurrency, IAM/security, CMS/Media, Booking/Payment, Finance/Outbox, API/deployment security | D10 §§1–16 | Test IDs, scenarios, assertions, negative cases, concurrency requirements, dan source test paths dipertahankan. |
| Final sweep batches untuk Booking/Private Trip/Payment, CMS/Catalog/Pricing/Scheduling, Operations/History/RestrictedEvidence | D10 §§8–16 | Dipertahankan sebagai supplemental acceptance suites; tidak mengklaim scenario telah dieksekusi hanya karena terdokumentasi. |
| Requirement → Business Rule → API/Schema Invariant → Test Case → Test File → Execution Evidence | D10 §17 | Traceability matrix dipertahankan; exact main SHA dan keterbatasan source-test inventory dicatat. |
| Snapshot historis DP sebelum M1B, identity sebelum M1A/M2D, catalog count sebelum M1–M3 | D4 dan D10 test cases terkini | Blok snapshot yang sudah superseded dihapus dari D10; test/catalog assertions terkini tetap menjadi source. |
| Readiness snapshot per workstream dan current blocker | T | Status dinamis tidak lagi berada pada parent test specification. |
| Readiness exit criteria, evidence model, risk register, dependency/critical path, parallelism, production gate, V1 exclusions | D10 §18 | Dipertahankan sebagai framework stabil tanpa current status per modul. |
| Implementation-readiness-matrix.md | D10 §18 untuk criteria/gates; T untuk status; D2/D4/D8/D9 untuk keputusan domain | Baseline/exit criteria/PR gates/exclusions telah dipetakan; snapshot status tidak disalin sebagai current truth. |
| Implementation-readiness-planning.md | D10 §18 dan D6; T untuk status | Evidence model, A–I readiness, critical path, risk, acceptance, dan 9-step approval gate dipertahankan dalam struktur baru. |
| v1-implementation-workplan.md | D2 workflow/SOP; D3 invariant; D6/D10 dependency; T progress | PRE_TRIP manual/WhatsApp dan manifest tetap sebagai prosedur/invariant yang disetujui; tidak menghidupkan subsystem PRE_TRIP atau attendance. |
| documentation-audit-register.md | D1–D9 per ownership; D10 §18.9 untuk sign-off/evidence; assessment untuk crosswalk; T untuk progress | Inventory, confirmed-decision provenance, audit group closure, accepted gaps, dan final sign-off evidence dipetakan. Snapshot historis yang sudah digantikan tidak menjadi current truth. |

### 6.18.1 Batas status dan klaim evidence

- D10 menyimpan acceptance/test requirements dan release criteria yang stabil. Status aktual per modul, PR, commit, CI, blocker, dan tanggal verifikasi hanya berada di T.
- Test ID yang terdokumentasi tidak membuktikan executable test ada. File test yang ada tidak membuktikan test pernah dijalankan. CI success pada clean DB tidak membuktikan populated-client migration, browser E2E, provider, staging, backup/restore, atau production.
- Exact main baseline SHA 65e13f52b537bfb7b213f3952837963a36d6e938 dan CI #3428 dicatat sebagai evidence snapshot, bukan status branch terkini atau production release.
- Historical DP/schema/catalog snapshots yang sudah digantikan oleh M1–M3 current main assertions dihapus dari D10. Keputusan final DP 50%/FULL 100% tetap menjadi source D2 dan test scenarios current.
- Readiness per-workstream statuses dan current CSRF route gaps tidak dihapus dari program: status pindah ke T, security policy/gap inventory ke D8, dan exit tests ke D10.
- Crosswalk sumber readiness sudah ditambahkan ke D10 §18.9; file lama yang berstatus removed pada branch belum boleh dianggap aman dihapus sampai final line/decision-level verification memastikan seluruh materi unik sudah masuk ke parent yang tepat.
- D10 test catalog masih perlu final numbering/heading/link consistency audit; struktur test suites dan test IDs tidak dihapus dalam pass ini.

Status D10: traceability/readiness content telah direstrukturisasi dan source markers dibersihkan. Belum ada final Docs-First sign-off; file lama readiness/audit tetap menunggu crosswalk final sebelum penghapusan dinyatakan selesai.

## 6.19 Rekonsiliasi lintas domain — Expiry pembayaran Midtrans

Audit silang menemukan sisa TTL 15 menit dari rancangan instruksi transfer manual masih tertulis sebagai keputusan V1 pada D2, D3, D5, dan D10, padahal arah pembayaran pelanggan NUN V1 sudah menggunakan Midtrans otomatis dan tidak memakai customer payment-proof upload/manual verification.

Perbaikan dilakukan pada:
- D2 business workflows dan decision register: expiry transaksi awal diklasifikasikan sebagai parameter integrasi Midtrans yang harus mengikuti konfigurasi/response provider setelah merchant onboarding; TTL 15 menit lama bukan kebijakan bisnis V1.
- D3 transaction specifications: PaymentInstruction.valid_until mengikuti expiry provider yang terverifikasi; proses Booking EXPIRED/capacity release hanya setelah provider expiry dikonfirmasi dan Get Status/late callback direkonsiliasi.
- D5 Booking/Payment API appendix: manual destinationName/destinationAccount response dihapus dari public payment instructions; endpoint menampilkan allowlisted Midtrans provider display data. Bagian §12 yang menduplikasi participant/payment/refund decision ke D2/D5 telah dihapus setelah materinya dipetakan ke §2, §4, D2, D3, D8, dan D10.
- D10 test catalog: BKG-LIFECYCLE-001, BKG-LIFECYCLE-007, SG001-EXP-001, dan traceability checklist diperbarui agar menguji provider-configured expiry dan tidak mengunci TTL 15 menit.

H-3 tetap keputusan bisnis terpisah: peserta yang tidak melunasi hingga H-3 kehilangan slot dan seluruh paid-share tanpa refund; unpaid remaining amount tidak lagi ditagih. Expiry provider tidak mengubah kebijakan H-3, dan H-3 tidak menjadi TTL transaksi provider. Tidak ada customer payment-proof upload, PaymentSubmission, atau PAYMENT_PROOF untuk NUN V1.

## 6.20 Konsolidasi konten D4 — Data Dictionary dan DDL

Data Dictionary D4 telah dibersihkan dari blok SG-001/SG-008 yang mengulang field semantics, participant checkout payload, payment/booking workflow, dan Media purpose vocabulary. Bagian Booker full-name integrity yang unik dipindahkan ke §5.1. DDL appendix tetap dipertahankan untuk SQL-only constraint, trigger, index, migration dependency, preflight, dan rollback detail yang tidak tepat dipadatkan ke Data Dictionary.

| Materi yang dikeluarkan dari blok duplikat D4 | Pemilik kanonis setelah crosswalk |
|---|---|
| Booker/participant request payload, field validation, participant count, no customer account, no KTP photo, age/WNI policy | D2 decisions/workflow; D5 Booking API; D8 privacy/security; D7 frontend behavior. |
| PublicBookingAccessGrant token, expiry, cookie/revocation lifecycle | D3 Domain Model; D5 Booking API; D8 session/security control. |
| Booking transaction, capacity reserve/release, payment status, late callback/reconciliation | D3 Domain Model + transaction appendix; D2 business policy; D5 provider/API contract; D10 tests. |
| NIK encryption/masking, identity-document policy, RestrictedEvidence vs MediaAsset | D8 identity/privacy parent; physical target fields remain D4. |
| Physical Booking/Participant/Booker fields and constraints | D4 main Data Dictionary sections 5 and identity target section; SQL-only objects in DDL appendix. |
| Media purpose vocabulary, association paths, purpose triggers, visibility and scan guard | D4 MediaAsset dictionary/DDL sections; D8 purpose/authorization appendix; D9 Media Runtime. |
| Acceptance and test scenarios from SG-001/SG-008 | D10 test catalog and release gate. |
| Booker full-name nonblank constraint | D4 §5.1; unique check constraint remains linked to the physical model. |

D4 Data Dictionary now has one primary schema dictionary; DDL remains a technical appendix because its migration ordering, deferred trigger, SQL-only index, target DDL, and populated-database preflight details are unique. No migration history was edited. The DDL historical baseline explicitly distinguishes 100-model/eight-migration old snapshots from the current 120-model/37-migration main baseline; those old counts are provenance only, not current state.

Final D4 link audit is still required. In particular, source links to removed checkout/schema-reconciliation artifacts must point to D2/D3/D5/D8, and current/target field status must be checked against Prisma schema and all 37 main migrations.

## 6.21 Inventory branch — 48 file Markdown dan section ownership

Snapshot historis inventory branch pada 18 Desember 2026 mencatat 48 file Markdown di bawah `docs/` (termasuk `docs/README.md`) ditambah root `README.md`. Angka ini menggambarkan keadaan branch sebelum restrukturisasi PascalCase lanjutan, bukan baseline main (58 file di `docs/` + root README) dan bukan inventory branch saat ini (33 file di `docs/` + root README). Tabel ini tetap menjadi bukti pemetaan 48 file pada snapshot tersebut. Sepuluh sumber tambahan yang ada pada baseline main tetapi tidak termasuk snapshot ini dipetakan terpisah pada crosswalk 59 entri §3; disposition final harus mengikuti crosswalk exact-source dan verifikasi konten.

| File saat ini | Section/konten utama yang diaudit | Canonical owner / target PascalCase | Disposition |
|---|---|---|---|
| `docs/README.md` | All H2 index/navigation sections | Canonical D1–D10/T index, domain ownership, document purpose, transition/provenance guidance | D1–D10/T | Rebuild after final structure; retain as canonical documentation index. Do not duplicate SHA/count/progress; link to T for live status. |
| `docs/api/api-contracts-booking-payment-v1.md` | §1–11: konvensi, Open Trip, Private Trip, payment/Midtrans, exception, cancellation, refund, akses, error, acceptance | D5 `BookingPaymentAPI.md` | Retain sebagai appendix route/DTO |
| `docs/api/api-contracts-cms-catalog-scheduling-v1.md` | §1–10: CMS, SiteConfiguration, Media/Gallery, Catalog, Pricing, Meeting Point, itinerary, Scheduling, permission, error, acceptance | D5 `CMSCatalogAPI.md` | Retain sebagai appendix route/DTO |
| `docs/api/api-contracts-operations-finance-outbox-v1.md` | §1–11: manifest, TripExecution, crew/roster, history, Finance, Outbox, audit, privacy, error, acceptance | D5 `OperationsFinanceAPI.md` | Retain sebagai appendix route/DTO |
| `docs/api/api-contracts-v1.md` | §1–10: API purpose, common conventions, envelope, errors, auth, idempotency, operation standards, implementation-claim boundary | D5 `APIContracts.md` | Canonical parent; retain |
| `docs/api/authentication-and-authorization.md` | §1–6: Admin authentication, MFA routes, authorization, request security, CSRF route coverage | D5 `AuthenticationAPI.md`; D8 `SecurityRules.md` | Keep endpoint contract; move security policy/matrix to D8 |
| `docs/architecture/backend-system-architecture.md` | §1–10: modular monolith, installation boundary, module ownership, dependency, transactions, surfaces, technology, code structure, release boundary | D6 `SystemArchitecture.md` | Canonical parent; retain |
| `docs/architecture/technology-selection.md` | Runtime/framework, workspace, ORM, PostgreSQL, API, build/quality, infrastructure decision | D6 `SystemArchitecture.md`; D10 `TestingStrategy.md` | Merge unique technology decisions; remove source after crosswalk |
| `docs/audits/cms-publication-versioning-media-audit.md` | §1–6 + addenda: CMS ownership, published snapshot, revision, fixed template, media lifecycle, owner-authorized approval | D3 `DomainModel.md`; D4 `DatabaseDesign.md`; D8 `MediaAccessRules.md`; D9 `CMSRuntime.md`/`MediaRuntime.md`; D10 | Provenance source; merge all unique findings, then delete |
| `docs/audits/departure-trip-execution-lifecycle-audit.md` | Departure/Meeting Point, capacity/manifest, operator cancellation/reschedule, TripExecution, crew history, allocation/resolution addenda | D2 `BusinessRules.md`; D3 `DomainModel.md`/`TransactionRules.md`; D5 API; D6 use cases; D10 | Provenance source; merge all unique invariants, then delete |
| `docs/audits/finance-outbox-reconciliation-audit.md` | §1–14/addenda: Finance ownership, cash facts, expense/adjustment, reconciliation, refund payout, Outbox, notification, lock order, archive/restore | D2 `BusinessRules.md`; D3 `TransactionRules.md`; D5 API; D6 `ModuleContracts.md`; D9 `FinanceImporter.md`/`PayoutExceptions.md`; D10 | Provenance source; merge all unique rules, then delete |
| `docs/audits/identity-access-audit-trail.md` | §1–10 + decision alignment: identity, RBAC, MFA/session, PII, Restricted Evidence, AuditEvent, retention/Legal Hold, onboarding | D8 `SecurityRules.md`/`AccessControl.md`; D9 readiness; D10 acceptance | Provenance source; merge unique security rules, then delete |
| `docs/audits/private-trip-request-offer-lifecycle-audit.md` | Request/Offer schema, lifecycle, atomic conversion, acceptance/expiry race, close/revoke/withdrawal | D2 `BusinessRules.md`; D3 `DomainModel.md`/`TransactionRules.md`; D5 Booking/Payment API; D9 `BookingRuntime.md`; D10 | Provenance source; merge all unique rules, then delete |
| `docs/business/business-workflows.md` | §1–12: public catalog, Open/Private Trip, payment, cancellation, operations, CMS, Finance, actors, exception boundaries | D2 `BusinessRules.md` | Canonical parent; retain |
| `docs/business/client-decisions-and-open-items.md` | §1–5: confirmed Owner decisions, privacy, DP/FULL, refund/H-3, reschedule, roster, onboarding and engineering responsibility | D2 `BusinessDecisions.md` | Canonical decision register; retain |
| `docs/business/nun-schema-gap-decision-brief.md` | SG-001/008, manifest, PRE_TRIP, crew roster, ZiroCraft technical decisions | D2 `BusinessDecisions.md`; D3/D4/D8/D10 | Merge unique decisions/constraints; remove source after crosswalk |
| `docs/domain/domain-model-and-data-ownership.md` | Domain entities/ownership, aggregate relations, lifecycle/status, model acceptance, transaction boundary, payment invariants | D3 `DomainModel.md` | Canonical parent; retain |
| `docs/domain/postgresql-data-dictionary.md` | §1–16: physical models/fields, ownership, schema provenance, Media purpose, retention/Finance target and constraints | D4 `DataDictionary.md` | Canonical parent; remove live status snapshots and retain field/constraint facts |
| `docs/domain/postgresql-ddl-design.md` | §1–12/addenda: DDL, types, FK, table design, indexes, checks, triggers, migration DAG, rollback, target schema | D4 `DatabaseDesign.md` | Canonical DDL/migration companion; retain unique SQL detail |
| `docs/domain/postgresql-logical-schema.md` | §1–16 + appendices: logical schema, relations, business snapshot, constraints, transactions, status decisions | D3 `DomainModel.md`; D4 `DatabaseDesign.md` | Merge logical relations to D3 and physical/constraint details to D4; remove source |
| `docs/domain/schema-implementation-status-and-readiness.md` | Migration inventory, schema gap register, DAG, historical CI/source evidence, per-environment readiness, crosswalk snapshots | D4 `DatabaseDesign.md`; T `ImplementationProgress.md` | Move stable migration dependencies to D4 and implementation evidence to T; remove source after verification |
| `docs/domain/transaction-specifications.md` | §1–9 + addenda: isolation, lock order, idempotency, Booking, Private Trip, capacity, payment, refund, Finance, retention, media locking | D3 `TransactionRules.md` | Canonical transaction appendix; retain |
| `docs/implementation/backend-authorization-matrix.md` | Actor/context, permission catalog, scope, Owner/Admin grants, delegation, step-up, decision algorithm, negative cases | D8 `AccessControl.md` | Canonical security appendix; retain |
| `docs/implementation/backend-data-traceability.md` | Use case → model owner → API/permission, module data access, test ID references, retention/Finance/media cross-domain maps | D6 `DataTraceability.md`; D10 `TestingStrategy.md` | Retain as unique D6 appendix after removing status column/snapshots; move to `architecture/` |
| `docs/implementation/backend-module-integration-contracts.md` | §1–12: module ports, orchestration, transactions/locks, Outbox envelope, retry/failure, observability, integration acceptance | D6 `ModuleContracts.md` | Canonical appendix; retain |
| `docs/implementation/backend-testing-specification.md` | §1–18: test layers/IDs, PostgreSQL, concurrency, IAM, CMS/Catalog/Media, Booking/Payment, Finance, CSRF, backup, retention, release gates | D10 `TestingStrategy.md` | Canonical parent; retain; remove implementation status snapshots |
| `docs/implementation/backend-use-case-catalog.md` | §1–13: use cases by module, orchestration, decision owners, acceptance links | D6 `BackendUseCases.md` | Canonical parent; merge relevant data traceability |
| `docs/implementation/booking-public-checkout-design.md` | §1–12/addenda: Booker/participant, NIK, checkout context/slot/grant, payment/refund, transaction, privacy, schema, acceptance | D2/D3/D5/D7/D8/D9/D10 | Merge unique contract detail into owning domains; remove source after crosswalk |
| `docs/implementation/booking-runtime-implementation-specification.md` | §1–15: checkout context, Booker/participant, NIK, Booking creation, Private Offer conversion, payment, security, failure, observability, acceptance | D9 `BookingRuntime.md` | Canonical runtime spec; retain |
| `docs/implementation/cms-media-purpose-isolation-design.md` | §1–12: purpose/visibility, association matrix, DB guards, upload/read/delivery, backfill, rollback, acceptance, provider boundary | D8 `MediaAccessRules.md`; D4 DDL references | Canonical security/schema appendix; retain unique purpose guard detail |
| `docs/implementation/cms-runtime-implementation-specification.md` | §1–11: CMS model/template, Team Directory, revision/publication, media ports, API/security, Outbox, acceptance, exclusions, deployment gates | D9 `CMSRuntime.md` | Canonical runtime spec; retain |
| `docs/implementation/departure-crew-roster-specification.md` | §1–10 + absorbed schema notes: roster workflow/model/API/permission/history/TripExecution/acceptance | D2 `BusinessRules.md`; D3 model; D5 API; D6 use case; D7 UI; D10 tests | Merge unique roster behavior into owning domains; remove source |
| `docs/implementation/documentation-consolidation-assessment.md` | Inventory, section crosswalk, conflict register, provenance, final audit evidence | Temporary documentation audit artifact | Keep only until final crosswalk/sign-off; then remove if no provenance need remains |
| `docs/implementation/frontend-integration-specification.md` | §1–15: public website, checkout, payment, Team Directory, Media, Admin identity/staff/RBAC, accessibility, route/SEO, acceptance | D7 `FrontendGuide.md` | Canonical parent; retain |
| `docs/implementation/identity-security-implementation-specification.md` | §1–15: session/MFA, recovery, step-up, Origin/CSRF, proxy, rate limit, encryption, audit, staff lifecycle, NIK/PII, security acceptance | D8 `SecurityRules.md` | Canonical parent; move implementation evidence to T |
| `docs/implementation/implementation-progress-checklist.md` | §1–9: module status, dependency, scope, acceptance, evidence, blockers, release gates | T `ImplementationProgress.md` | Sole implementation tracker; retain and rename |
| `docs/implementation/media-runtime-implementation-plan.md` | §1–5: activation preflight, runtime verification, integration sequence, V1 exclusions, canonical references | D9 `MediaRuntime.md` §13; `OperationalReadiness.md`; T | Merge unique sequence/gates; remove duplicate plan after crosswalk |
| `docs/implementation/media-runtime-implementation-specification.md` | §1–16: purpose/visibility, architecture, upload/scan, delivery, cleanup/retention, Finance boundary, activation, infrastructure gates | D9 `MediaRuntime.md` | Canonical runtime parent; retain |
| `docs/implementation/operational-readiness-specification.md` | §1–14: deployment, environments, secrets, migration, workers, media, observability, incident, backup, production requirements | D9 `OperationalReadiness.md` | Canonical operations appendix; retain without progress checkboxes/status |
| `docs/implementation/refund-payout-exception-runtime-specification.md` | §1–5: exception lifecycle, state/invariant, API/permission, private proof, acceptance | D9 `PayoutExceptions.md` | Canonical runtime spec; retain |
| `docs/implementation/schema-design-reconciliation-identity-and-roster.md` | §1–7: identity document policy, NIK/address fields, roster persistence, Booker name, CI notes, migration ordering | D4 `DataDictionary.md`/`DatabaseDesign.md`; D8 security; D6 roster | Merge unique schema/privacy/roster constraints; remove source |
| `docs/implementation/schema-gap-resolution-blueprint.md` | SG-001/003/004/005/006/008, migration sequence, dependency DAG, preflight, invariant, historical implementation snapshots | D2–D4/D8/D9/D10; T | Merge stable schema/migration requirements and current evidence to owners; remove source |
| `docs/implementation/target-documentation-architecture.md` | D1–D10 ownership, naming standard, folder hierarchy, disposition rules | Temporary target architecture | Keep until rename/index complete; then remove if README captures final hierarchy |
| `docs/operations/backup-and-recovery-v1.md` | §1–13: backup scope, off-site, verification, manual export, restore, post-restore, retention/Finance archive | D9 `BackupRecovery.md` | Canonical operations spec; retain |
| `docs/operations/finance-reconciliation-importer.md` | Trust boundary, command/config, input normalization, transactions, idempotency, workload identity, audit | D9 `FinanceImporter.md` | Canonical operations spec; retain |
| `docs/operations/media-runtime-provisioning.md` | Worker identities/privileges, local/provider storage, ClamAV, variants, delivery, cleanup, env configuration | D9 `RuntimeSetup.md` | Canonical provisioning spec; retain |
| `docs/product/product-vision-and-requirements.md` | §1–11: product goals, client isolation, actors, V1 feature matrix, architecture constraints, non-goals, acceptance | D1 `ProductOverview.md` | Canonical parent; retain |
| `docs/reference-research/tiga-dewa-adventure-analysis.md` | §1–11: reference UX/navigation, catalog, team/content, policy, verified source links, applied recommendations | D1/D7 design provenance | Extract visual/UX principles only; NUN content remains independent/CMS-managed; remove source after crosswalk |

### 6.21.1 Aturan disposition lintas file

- **Canonical parent:** sumber kebenaran akhir untuk domain; semua keputusan dan kontrak domain berada di sini.
- **Appendix:** hanya dipertahankan jika tabel/kontrak teknisnya unik, diperlukan, dan memiliki satu owner.
- **Provenance:** temuan audit/historical source dipertahankan sementara sampai setiap detail unik dipetakan dan diverifikasi.
- **Remove:** hanya setelah crosswalk per section, link/reference scan, serta pemeriksaan bahwa tidak ada keputusan, field, route, permission, migration, test ID, atau acceptance yang hilang.
- Tidak ada file yang dihapus hanya karena panjang, nama lama, atau karena ada dokumen dengan judul mirip.


### 6.21.2 Verifikasi cakupan heading H2

- Inventory snapshot 48 file pada §6.21 menghasilkan **650 occurrence heading H2**. Hitungan ini menghitung occurrence, bukan judul unik; heading berulang tetap diperiksa sebagai occurrence terpisah.
- Dari 650 heading, **465 heading bernomor**. Seluruh 465 cocok dengan section range pada crosswalk §§8–17; hasil pemeriksaan terakhir: **0 heading bernomor tanpa mapping**.
- **185 heading tidak bernomor** mendapat disposition dari baris file pada inventory §6.21. Untuk sumber yang membagi konten ke beberapa domain, baris crosswalk content-based §§8–17 menjadi override owner pada bagian terkait. Heading duplicate/addendum dipetakan sebagai merge, provenance, atau sumber yang dihapus setelah verifikasi; bukan sebagai pemilik keputusan kedua.
- Crosswalk section-level memuat **222 baris** dan menyebut seluruh **48 file** pada snapshot. Sepuluh dokumen tambahan pada baseline main memiliki 167 H2 dan semuanya dipetakan; root `README.md` juga memiliki 9 H2 dan dipetakan tersendiri. Dengan demikian seluruh 59 entri baseline (58 dokumen di `docs/` + root README) tercakup dalam crosswalk.
- Disposition berarti satu hasil untuk setiap file/H2: dipertahankan sebagai canonical parent/appendix, dipindahkan ke owner domain lain, disimpan hanya sebagai provenance, atau dihapus setelah konten unik terverifikasi. Keberadaan baris crosswalk tidak otomatis memberi izin menghapus sumber; aturan penghapusan §6.21.1 tetap berlaku.

### 6.21.3 Tabel pemilik keputusan lintas domain

Satu aturan/angka memiliki satu dokumen pemilik normatif. Dokumen lain boleh menjelaskan implementasi, DTO, permission, atau test, tetapi tidak membuat salinan keputusan yang dapat berubah secara independen.

| Keputusan/kontrak | Dokumen pemilik tunggal | Dokumen lain hanya merujuk untuk |
|---|---|---|
| Product purpose, client deployment model, NUN ADVENTURE scope dan V1 non-goals | D1 — `ProductOverview.md` | D2 business workflow, D6 architecture, D7 experience |
| Per-client modular monolith topology, satu backend dan database terisolasi per client, tanpa multi-tenant SaaS/control plane | D6 — `SystemArchitecture.md` | D1 product model, D9 deployment/runbook |
| Open Trip/Private Trip, Camping/One Day Trip, WNI-only, no customer account/OTP/public participant link, no public login CTA | D2 — `BusinessDecisions.md` | D1 scope, D3 model, D5 API, D7 UI, D8 privacy |
| DP hanya 50% atau FULL 100%; Midtrans otomatis; tidak ada customer payment-proof upload | D2 — `BusinessDecisions.md` | D3 aggregate/payment ledger, D5 API, D9 provider runtime, D10 acceptance |
| Refund H-14+ 100%, H-13..H-7 50%, H-6..H-0 0%; reschedule maksimal sekali, minimal H-7, harga sama dan availability-bound | D2 — `BusinessDecisions.md` §2.7 | D3 calculation snapshot/transaction, D5 API, D10 tests |
| Pembatalan peserta sebelum H-3: tidak ada refund, tidak ada sisa balance yang ditagih, dan slot peserta forfeited; operator cancellation mengikuti pilihan Booker yang dicatat Admin | D2 — `BusinessRules.md` | D3 participant allocation/Booking lifecycle, D5 API, D10 acceptance |
| Admin hanya boleh menyetujui hasil kalkulasi refund atau menolak; tidak boleh mengubah nominal hasil kalkulator | D2 — `BusinessRules.md` | D3 immutable `RefundPolicyCalculationSnapshot`, D5 API, D10 test/acceptance |
| H-3 adalah business payment deadline; `provider_expires_at`/expiry instruksi Midtrans mengikuti response/config provider dan bukan asumsi TTL manual 15 menit | D2 — `BusinessRules.md` untuk H-3; D9 — `BookingRuntime.md` untuk provider expiry | D5 API field/DTO, D10 provider callback/expiry tests |
| Private Trip close endpoint harus revoke public access grant dan withdraw DRAFT/SENT offers secara atomik | D3 — `DomainModel.md` | D2 workflow, D4 schema, D5 route, D9 runtime, D10 race/transaction tests |
| NIK diketik, tanpa foto/scan KTP; `RestrictedEvidence` terpisah dari MediaAsset dan tidak menjadi fitur customer upload V1 | D2 — `BusinessDecisions.md` untuk collection policy; D8 — `MediaAccessRules.md` untuk security classification | D3 data ownership, D4 schema/cleanup, D5 API, D9 runtime, D10 security tests |
| Flexible retention representation `retention_duration_value` + `retention_duration_unit` (DAY/MONTH/YEAR); legal basis/duration ditetapkan legal owner dan tidak di-hardcode oleh engineering | D4 — `DataDictionary.md` untuk schema representation; D8 — `SecurityRules.md` untuk privacy/legal policy | D3 retention subject ownership, D9 MediaRuntime enforcement, D10 acceptance |
| Finance importer hanya melalui CLI dengan trusted `SYSTEM_IMPORT` workload identity; tidak ada HTTP import endpoint atau caller-supplied identity | D9 — `FinanceImporter.md` | D8 workload identity/authorization, D3 financial source ownership, D4 persistence, D10 parser/SQL acceptance |
| Backup RPO/RTO, schedule, off-site target, encryption/key custody, restore verification dan recovery drill | D9 — `BackupRecovery.md` | D6 deployment boundary, D8 secret/key controls, D10 production release gate, T actual drill evidence |

| H-3 unpaid balance: slot dan paid share peserta yang belum melunasi forfeited; tidak ada remaining balance yang ditagihkan setelah pembatalan sebelum H-3 | D2 — `BusinessRules.md` | D3 participant allocation/collectible calculation, D5 API, D10 acceptance |
| PRE_TRIP manual, manifest tanpa attendance/check-in, Departure ABORTED sebagai SOP internal Ops | D2 — `BusinessRules.md` | D3 lifecycle/history, D5 Operations API, D6 module boundary, D10 tests |
| Team Directory categories Guide/Asisten/Porter/Dokumenter/Admin dan publish/unpublish/archive workflow | D2 — `BusinessDecisions.md` | D3 TeamMemberProfile model, D5 DTO/API, D7 UI, D9 CMS runtime |
| PaymentObligation agregat per Booking dan Booking CONFIRMED dapat berstatus PARTIALLY_PAID | D3 — `DomainModel.md` | D2 business policy, D4 schema, D5 API, D10 tests |
| Stable largest-remainder participant allocation, append-only adjustment, refund/forfeiture paid-share | D3 — `TransactionRules.md` | D4 persistence, D5 API, D9 Finance/refund runtime, D10 tests |
| Domain aggregate, state machine, immutable snapshot, terminal transition dan source-of-truth ownership | D3 — `DomainModel.md` | D2 policy, D4 fields/constraints, D5 routes, D9 runtime, D10 acceptance |
| PostgreSQL model/field/type/default/FK/index/check/trigger/migration dan migration dependency | D4 — `DataDictionary.md` dan `DatabaseDesign.md` | D3 domain semantics, D8 privacy guard, D9 runtime requirement, D10 migration tests |
| Route, method, request/response DTO, error code, idempotency header dan API compatibility | D5 — `APIContracts.md` beserta domain API appendices | D3/D4 source contract, D7 consumer, D8 permission, D10 API tests |
| Module boundary, application port, dependency direction, transaction orchestration dan Outbox envelope | D6 — `SystemArchitecture.md` dan `ModuleContracts.md` | D3 aggregate/lock owner, D5 API boundary, D9 runtime adapter, D10 integration tests |
| Frontend route, state, form, loading/error/recovery, accessibility, SEO dan CMS consumer behavior | D7 — `FrontendGuide.md` | D1 scope, D5 DTO, D8 security, D10 browser acceptance |
| Session, MFA, CSRF/Origin, permission catalog, resource scope, sensitive data, Media purpose dan RestrictedEvidence boundary | D8 — `AccessControl.md`, `SecurityRules.md`, `MediaAccessRules.md` sesuai subdomain | D4 schema guard, D5 API, D7 consumer, D9 enforcement, D10 security tests |
| Booking/CMS/Media/RefundPayoutException runtime, provisioning, worker identity/default, backup/recovery, Finance importer, monitoring dan runbook | D9 — dokumen runtime/operations yang spesifik pada kontraknya | D3/D4/D5/D8 owner policy/field/API/security; D10 acceptance; T actual execution evidence |
| Test ID, test layer, scenario, acceptance, requirement traceability, CI quality gate dan release criteria | D10 — `TestingStrategy.md` | D1–D9 requirement/contract owners; T actual run results |
| Status implementasi, checkbox, dependency progress, PR/commit/SHA, CI result, blocker dan verification date | T — `ImplementationProgress.md` | Tidak boleh diduplikasi sebagai status aktif di D1–D10 atau README |

## 6.22 Rekonsiliasi fisik D4 — 120 Prisma models, DDL, dan Midtrans provider expiry

Audit dilakukan terhadap `packages/database/prisma/schema.prisma` dan migration SQL pada `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938`. Baseline terverifikasi berisi 120 model Prisma dan 37 direktori migration.

### Hasil coverage

- Seluruh 120 model fisik terpetakan dalam D4 Data Dictionary menggunakan nama tabel aktual/alias `@@map`.
- DDL appendix sebelumnya belum memiliki entri `media_asset_variants`; entri kini ditambahkan dari model Prisma dan migration `20261213100000_safe_media_variants`, termasuk FK RESTRICT, unique asset/profile, private derived key, MIME/size/checksum/dimension checks, dedicated processor guard, dan immutability.
- `user_invitations` dan `password_reset_tokens` dimasukkan ke daftar tabel DDL §4.1 dengan constraint/index aktual dari migration M2B. Addendum runtime invitation/reset yang mengulang lifecycle Identity dikeluarkan dari DDL; perilaku tersebut tetap menjadi domain D8/D3.
- Snapshot katalog 100 tabel dan duplicate historical SG-001 invariant block di DDL dihapus dari bagian aktif. Bukti historis yang masih relevan dipertahankan pada provenance dan migration cleanup M1A; tidak ada klaim exact catalog count terkini tanpa clean deploy assertion.
- DDL residual list dikoreksi: SG-004 roster schema CLOSED melalui M2E; M2A access-grant persistence dan M3B/M3B2 payment-exception persistence tersedia pada main. Route/cookie/provider/runtime/E2E tetap acceptance D5/D8/D9/D10, bukan migration schema yang belum dibuat.
- Tautan internal D3, D4, dan DDL lolos pemeriksaan keberadaan target pada branch saat checkpoint ini.

### Rekonsiliasi expiry dan legacy payment columns

Main schema saat ini masih memiliki kolom legacy `payment_instructions.destination_name`, `destination_account`, dan `valid_until`. Ketiganya tidak boleh dianggap sebagai customer display source atau provider expiry Midtrans. `PaymentInstruction.provider_expires_at`, `provider_code`, `provider_order_reference`, `payment_method`, dan `instruction_snapshot` adalah target additive provider integration yang belum ada pada schema main. Demikian pula `payment_transactions.payment_instruction_id` dan `provider_code` masih target additive; `provider_reference` sudah tersedia pada main dan memiliki unique index non-null.

D5 endpoint/response contract kini menggunakan `providerExpiresAt` yang berasal dari target `provider_expires_at`; D3 lifecycle dan Transaction Specifications menyatakan `valid_until` hanya legacy/general expiry, bukan otoritas Midtrans; D4 dan DDL membedakan kolom existing dan target additive. TTL transfer manual 15 menit dihapus dari DDL §1 dan bukan kebijakan NUN V1. Expiry transaksi mengikuti provider configuration/response terverifikasi setelah merchant onboarding; H-3 tetap business deadline terpisah.

### Payment proof purpose

Schema purpose `PAYMENT_PROOF` dan tabel `payment_submissions`/`payment_verifications` tetap tersedia sebagai generic manual-payment extension untuk reusable Core. Tidak ada customer receipt upload, PaymentSubmission, atau PAYMENT_PROOF asset pada NUN V1 Midtrans. Bukti payout Admin menggunakan `REFUND_PROOF` + RESTRICTED sesuai source payout yang tepat. DDL §7.2 dan D2/D3/D5/D9/D10 kini menggunakan batas yang sama.

### Batas status

Perubahan ini adalah dokumentasi/crosswalk. Tidak ada Prisma model, migration, provider integration, runtime route, atau deployment yang dibuat. Provider-specific fields tetap target additive dan tidak boleh dilaporkan sebagai sudah tersedia pada `main`.

## 6.23 D4–D9 ownership cleanup — hapus duplikasi retention, archive, purpose, dan runtime

Audit lanjutan menemukan D4 Data Dictionary, DDL appendix, dan D9 Media Runtime mengulang uraian panjang yang sama tentang retention/Legal Hold, Finance archive, MediaAsset lock order, Outbox, purpose matrix, dan provider activation. Ownership kini diperjelas:

- D4 §9 hanya menjelaskan batas kepemilikan keputusan: D2 business, D3 domain/transaction, D4 physical schema, D8 identity/privacy, D9 runtime.
- D4 §10 mempertahankan provenance SG-001 yang unik: attestation fields, participant intake schema, no KTP upload, generic RestrictedEvidence FK, dan populated-database preflight; detail tabel kanonis tetap di §5–§7.
- D4 §11 menjadi satu tempat purpose/association physical mapping, allowlist, six purpose-association triggers, typed financial claim distinction, dan RestrictedEvidence boundary. Runtime gate diarahkan ke D9.
- D4 §12–§13 dipadatkan menjadi status fisik SG-003/SG-004 dan manifest/Departure History, tanpa mengulang business workflow.
- D4 target Retention/Finance archive dipadatkan menjadi physical object/field/constraint summary. Minimum 12 calendar months tetap di D2; privacy/erasure di D8; worker, lock order, Legal Hold, exact-version cleanup, dan archive runtime di D9.
- DDL appendix tetap memiliki detail SQL target: archive generation, composite archive/source identity, typed source FK, exactly-one check, deferred same-MediaAsset/completeness guard, database reservation columns, Outbox event registry, dan migration execution/preflight. Uraian lock order/runtime dipindahkan menjadi rujukan D9; purpose matrix rinci dirujuk ke D4 §11.
- Tidak ada schema/migration baru dibuat. Generic RetentionSubject/Assignment Booking/Participant dan Finance evidence archive tetap target additive, belum tersedia pada main.

D4 kini berfungsi sebagai Data Dictionary/physical status; DDL sebagai SQL-specific constraints/migration; D9 sebagai runtime lifecycle. Ini menghindari tiga dokumen menjadi sumber kebenaran paralel.

## 6.24 Konsolidasi D5 API — contract vs readiness/runtime

D5 parent tetap menjadi standar transport/envelope/error/idempotency dan menunjuk appendix domain sebagai satu-satunya pemilik route/DTO/permission. Audit menemukan checklist dan readiness narrative berulang pada appendix, serta Outbox/Media runtime detail yang sebenarnya dimiliki D9.

- Booking/Payment appendix: §11 yang mengulang runtime gap, keputusan refund, provider onboarding, akses capability, dan status acceptance dipadatkan menjadi rujukan D10/T. Endpoint status tetap dibaca per operasi. Keputusan bisnis tetap D2; provider integration runtime D9; acceptance/test ID D10.
- CMS/Catalog/Scheduling appendix: checklist readiness §10 dipindahkan secara ownership ke D10. MediaAsset deletion-reservation/tombstone narrative tidak lagi disalin sebagai subbagian API; runtime lifecycle dimiliki D9. Route, DTO, permission, dan API behavior tetap pada appendix.
- Operations/Finance appendix: stale gap statement yang masih menyebut persistence roster belum dibuat dihapus; M2E roster schema/runtime evidence telah tersedia pada main. Expense attachment upload/claim/binary-read routes ditandai target karena subset runtime main hanya membuktikan Expense void route; D10 tetap memiliki FIN-EXPENSE attachment binding/read acceptance. Outbox/archive worker narrative diarahkan ke D9, sedangkan DDL event schema ke D4. Endpoint Finance attachment tetap menjadi kontrak API di §6.1; tidak ada endpoint archive terpisah.
- Authentication appendix: endpoint login/session/MFA/IAM dan CSRF route coverage tetap dipertahankan karena diperlukan untuk API integration. Detail security policy dan privileged recovery diarahkan ke D8; acceptance ke D10; status progres ke T. Duplicate production-gate/status paragraphs dihapus.
- D5 Ops subset route inventory dipindahkan menjadi §1.1 di bawah §1 Prinsip agar struktur heading tidak menggantung sebelum parent section.
- D10 telah memiliki acceptance untuk CMS/Catalog/Pricing/Scheduling, CSRF/authorization, Expense attachment claim/read, Outbox retry/dead-letter, Finance export, dan provider-channel activation; tidak ada test ID yang dipindahkan tanpa cross-reference.

D5 appendix sekarang lebih fokus pada kontrak API yang stabil. Checklist/production readiness tidak menjadi status harian di appendix; perubahan implementasi dicatat pada T, sedangkan exit criteria dan evidence tetap pada D10.

## 6.25 D5 API integrity pass

- Broken in-document reference pada payload peserta yang sebelumnya menunjuk §9.1 telah diarahkan ke §2.3 (record peserta/checkout).
- D10 expiry traceability diarahkan ke D5 §4.1–§4.3 agar mencakup provider expiry, payment instruction, dan Midtrans callback/reconciliation; checklist lama yang hanya menunjuk §4.1 diperbarui.
- D5 parent dan appendix yang menyebut runtime `main` kini mengikat status pada baseline SHA `65e13f52b537bfb7b213f3952837963a36d6e938` tanggal 18 Desember 2026, bukan tanggal audit yang lebih lama.
- D5 Ops membedakan route Expense M3E yang tersedia (`POST .../void`) dari attachment upload/claim/binary-read yang tetap target; D10 FIN-EXPENSE-009..011 tetap menjadi acceptance untuk binding/read/race.
- Pemeriksaan link internal D5 parent dan empat appendix: tidak ada target link yang hilang pada branch checkpoint ini. Checklist CMS dan gap lists Booking/Operations tidak lagi disimpan sebagai status paralel pada API contract.

## 6.26 Crosswalk dan disposition — Backend Module Implementation Blueprint

`backend-module-implementation-blueprint.md` telah diaudit per kelompok:

| Sumber blueprint | Tujuan kanonis |
|---|---|
| §1–§2 tujuan dan standar struktur NestJS module | D6 §2 prinsip batas modul dan §8 struktur kode target. |
| §3 peta implementasi/status per modul | Tracker T untuk status yang berubah; D10 untuk bukti readiness. Status snapshot tidak dipertahankan sebagai spesifikasi. |
| §4–§13 ownership, use case, invariant, dan acceptance per domain | Ownership/dependency D6; use case stabil pada `backend-use-case-catalog.md`; aggregate/state/invariant D3; physical schema D4; route/DTO D5; security D8; runtime D9; acceptance/test ID D10. |
| §14 transaksi/dependency lintas domain | D3 Transaction Specifications untuk lock order/transaction boundary; D6 Integration Contracts untuk application ports/orchestration. |
| §15–§16 readiness dan definition of done | D10 release gate dan acceptance evidence; progres implementasi T. |
| §17 schema gap snapshot | D4 physical status dan D10 residual risk/readiness. SG-004/SG-005 yang sudah tersedia pada main tidak dipertahankan sebagai gap schema. |
| Embedded durable workplan dan source provenance | Keputusan/workflow D2; domain sequence D3; module architecture D6; deployment/runtime D9; release readiness D10; live status T. Tidak ada daftar progres paralel yang dipertahankan. |

D6 parent telah diperbarui untuk tidak lagi merujuk blueprint. Docs README dan target architecture index juga telah diperbarui; pemeriksaan referensi pada D2/D3/D4/D5/D7/D8/D9/D10 serta D6 appendices tidak menemukan rujukan tersisa. File blueprint dapat dihapus dari branch setelah crosswalk ini tercatat. Use-case catalog tetap dipertahankan sebagai inventaris capability yang tidak memuat status/backlog/keputusan bisnis duplikat.

## 6.27 Crosswalk dan disposition — Engineering Quality Strategy

`engineering-quality-strategy.md` tidak memiliki kontrak quality unik setelah dibandingkan dengan D10 dan D9:

- Lapisan test dan skenario kritis → D10 test catalog.
- Workflow CI aktif, clean migration, catalog assertions, lint/typecheck/test/build, dan batas CI exact-head → D10 §12.
- Contract/E2E/performance/security scanning yang belum aktif → D10 §12 dan release gate.
- Pull request policy, schema migration tests, dependency review, serta waiver/flaky-test policy → D10 quality/release policy.
- Observability/logging/metrics/alert → D9 runtime/operations.
- Kriteria siap implementasi → D10 Docs-First/readiness gate.

D10 dan D9 sudah menjadi owner kanonis; file appendix quality dihapus setelah navigasi diperbarui.

## 6.28 Crosswalk dan disposition — Deployment and Data Isolation

`deployment-and-data-isolation.md` tidak memiliki kontrak arsitektur unik setelah cross-audit:

- Per-client deployment/database/secrets/storage/backup boundary, no shared-database tenant partitioning, no tenant header, dan brand-neutral Core → D6 §1.
- Origin, cookie, CSRF, trusted proxy, dan actor/authorization boundary → D8.
- Provisioning instalasi, Owner bootstrap, database identities, worker principal, provider callback, persistent storage, backup/restore, environment, dan runbook → D9 serta Backup and Recovery appendix.
- Migration sequencing dan production release gate → D9/D10.
- Provider hosting, managed database, RPO/RTO, observability provider, dan provisioning automation yang belum diputuskan → D9 operational readiness.

Docs README, target architecture D6/D10, dan D10 readiness reference telah diperbarui. Tidak ada rujukan tersisa pada D6/D9/D10 parent yang memerlukan file ini.

## 6.29 Konsolidasi D6 — arsitektur, use case, integration contract, dan appendix

- D6 parent mempertahankan modular monolith, DB-per-client, module ownership/dependency, application surfaces, technology baseline, code structure, dan batas klaim runtime. Klaim runtime kini terikat pada main SHA `65e13f52b537bfb7b213f3952837963a36d6e938`.
- `technology-selection.md` dipertahankan sebagai appendix rationale teknologi. Open decision list dikoreksi: Media Runtime V1 local filesystem + ClamAV + safe variants + PostgreSQL-guarded delivery telah dipilih; async work memakai transactional Outbox + in-process worker, bukan external queue. Hosting provider, production managed DB, observability provider, backup RPO/RTO, dan provisioning automation tetap belum ditutup.
- `backend-use-case-catalog.md` dipertahankan sebagai katalog capability. Bagian keputusan/backlog yang mengulang D2/D10 dihapus; BKG-010 diperbaiki agar provider expiry mengikuti konfigurasi/response Midtrans terverifikasi, tidak memakai TTL lokal 15 menit, dan terpisah dari H-3.
- `backend-module-integration-contracts.md` dipertahankan sebagai appendix application port/orchestration. PII checkout dirujuk ke D8; retention worker ke D9; lock order ke D3; observability ke D9; integration tests ke D10; MediaAsset lifecycle ke D9/D4. Duplikasi lock-order, test catalog, observability, activation checklist, dan Media lifecycle dipangkas.
- `backend-module-implementation-blueprint.md` dihapus setelah crosswalk 6.26: standar struktur ke D6, use case ke catalog, invariant ke D3, schema D4, API D5, security D8, runtime D9, acceptance D10, progres T.
- `deployment-and-data-isolation.md` dihapus setelah crosswalk 6.28: architecture DB-per-client ke D6, security boundary ke D8, provisioning/backup/restore/workload/environment ke D9, release gate ke D10.
- `engineering-quality-strategy.md` dihapus setelah crosswalk 6.27: CI/quality/PR/test gates ke D10 dan observability ke D9.
- Docs README, D6 parent, target architecture index, dan D10 readiness references telah diperbarui. Broken crew roster link pada docs README diperbaiki ke `departure-crew-roster-specification.md`.

Tiga appendix D6 yang sudah tidak memiliki konten unik dihapus dari branch. Appendix yang tersisa mempunyai satu owner: technology rationale, use-case catalog, dan application integration contracts.

## 6.30 Konsolidasi struktur D7 dan D10 — 18 Desember 2026

### D7 — Frontend Integration Specification
- Bagian integrasi Admin Identity/Staff Directory dan Sitemap/URL/SEO sebelumnya ditempatkan setelah bagian `Dokumen terkait`, sehingga indeks referensi muncul sebelum spesifikasi selesai.
- Bagian referensi dipindahkan ke akhir dokumen dan diberi nomor §15; materi kontrak, sitemap, dan acceptance tidak diubah.
- Urutan dokumen sekarang berakhir pada §13 Integrasi Admin, §14 Sitemap/URL/SEO, dan §15 Dokumen terkait.
- Baseline frontend tetap dinyatakan sebagai scaffold/placeholder yang belum terintegrasi; perubahan struktur dokumentasi tidak mengubah klaim status implementasi.

### D10 — Backend Testing Specification
- Final sweep batch 3 (CMS, Team Directory, Catalog, Media) dipindahkan berdekatan dengan suite CMS/Catalog utama dan ditempatkan sebelum final sweep authorization batch 7.
- Final sweep batch 4 (Operations, Departure History, Restricted Evidence) dipindahkan ke urutan suite pengujian Operations dan diberi heading §10, sebelum §11 Data dan lingkungan pengujian.
- Snapshot historis menggunakan dua pola inventory berbeda: 674 ID berformat bold test-case dan 895 ID/range token. Angka tersebut bukan hitungan canonical terbaru karena pola lama turut menangkap token non-test dan range.
- Isi acceptance tidak ditulis ulang; perubahan D10 ini adalah restrukturisasi posisi section dan normalisasi heading. Panjang isi berubah terutama karena normalisasi whitespace, bukan penghapusan test case.
- D10 tetap menjadi pemilik katalog pengujian, traceability, acceptance, release gates, dependency, residual risks, dan sign-off evidence. Tracker T tetap menjadi pemilik status progres aktual.

Pemeriksaan ini belum menggantikan crosswalk isi setiap test ID terhadap file test executable dan CI evidence. Kehadiran test ID di D10 tetap merupakan spesifikasi/target pengujian, bukan klaim bahwa test sudah dijalankan atau lulus.
## 6.31 Konsolidasi struktur D8 dan audit ownership D9 — 18 Desember 2026

### D8 — Identity, Privacy, dan Authorization

- Bagian perlindungan NIK/identitas peserta sebelumnya berada setelah bagian security cross-reference, sehingga dokumen menutup daftar referensi sebelum policy NIK selesai.
- Bagian perlindungan NIK dipindahkan menjadi §15 sebelum security cross-reference yang kini menjadi §16; subbagian dinomori ulang konsisten menjadi §15.1–§15.6.
- Matriks authorization memiliki API edge/deployment boundary yang sebelumnya ditempatkan setelah §8 konfigurasi, dengan label §6 yang tidak sesuai urutan. Materi dipindahkan ke posisi setelah actor/context (§2) dan sebelum permission catalog (§3), serta diberi heading eksplisit sebagai batas API edge dan deployment authorization.
- Isi policy, permission, negative cases, dan kontrak boundary dipertahankan; perubahan ini hanya memperbaiki urutan ownership dan navigasi. D8 tetap pemilik policy identity/privacy/security; matriks authorization tetap appendix untuk permission/resource-scope yang rinci.

### D9 — Runtime dan operational appendices: temuan audit lanjutan

- `media-runtime-implementation-specification.md` memiliki urutan section utama §1–§16 yang konsisten; detail cleanup, retention, Legal Hold, Finance archive boundary, serta activation gates terkonsentrasi pada §11–§15.
- `media-runtime-provisioning.md` memegang detail provisioning database workload, direct upload capability, private preview, public delivery, ClamAV, safe variants, dan fail-closed operation. Detail ini bersifat runbook dan tidak boleh diringkas menjadi sekadar ringkasan runtime di parent.
- `backup-and-recovery-v1.md` memegang kontrak backup set, verification, controlled restore, quarantine, dan batas tanpa Recovery Control Journal; jadwal/off-site/RPO/RTO/retensi backup tetap deployment decision, bukan nilai yang boleh diasumsikan.
- `finance-reconciliation-importer.md` memegang kontrak workload database login khusus, trigger trust boundary, normalized input, per-row transaction, idempotency, dan audit. Ini merupakan operational Finance importer appendix, bukan bagian dari Media Runtime.
- `operational-readiness-specification.md` masih memiliki materi tambahan setelah §13: environment security variables, restore-time enforcement/Finance archive reconciliation, MediaAsset lifecycle migration gates, dan API edge/workload/deployment boundary. Materi tersebut memiliki beberapa owner berbeda (D8 security/configuration; D9 recovery/media activation; D6/D8 installation/API boundary). Karena isi tersebut masih menyatu pada satu file, crosswalk section-level dan pemindahan ke owner yang tepat belum selesai; jangan menganggap D9 telah final atau menghapus appendix ini.
- `cms-runtime-implementation-specification.md` tetap menjadi appendix runtime CMS yang memiliki lifecycle revision, Team Directory, publication, API, dan test matrix tersendiri. `refund-payout-exception-runtime-specification.md` tetap menjadi appendix runtime Payment untuk exceptional payout/proof; keduanya hanya dirujuk D9 bila membahas integrasi media, bukan dipindahkan seluruhnya ke D9.

Pemeriksaan ini belum menjalankan CI dan belum menyatakan D8/D9 sign-off. Langkah berikutnya adalah menyelesaikan pemetaan section tambahan Operational Readiness ke owner D6/D8/D9, lalu memeriksa duplikasi teknis antar parent dan appendix terhadap source `main`.
## 6.32 Normalisasi urutan Operational Readiness — 18 Desember 2026

- Materi tambahan yang sebelumnya berada setelah §13 tanpa nomor konsisten dinormalkan menjadi §14 Konfigurasi environment keamanan Identity, §15 Restore-time enforcement, §15.1 Finance evidence archive restore reconciliation, §16 MediaAsset lifecycle migration/worker activation gates, dan §17 API edge/workload/tenant deployment boundary.
- Isi teknis tidak dihapus atau dipadatkan. Perubahan ini memperjelas urutan dan membuat heading dapat dirujuk dalam crosswalk berikutnya.
- Ownership konten tetap perlu dituntaskan: konfigurasi security key/policy berhubungan dengan D8, restore dan Finance archive dengan D9, MediaAsset activation dengan D9/D4/D8, serta API edge/installation boundary dengan D6/D8. Operational Readiness menyimpan prosedur deployment dan bukti go-live, bukan menjadi sumber kebijakan security/domain yang kedua.
- Link check setelah perubahan struktural D8/D9 pada tujuh dokumen terpilih menemukan nol broken relative links. Pemeriksaan ini belum merupakan validasi seluruh repository atau validasi anchor heading.
## 6.33 Pemindahan kontrak deployment dari Operational Readiness ke owner kanonis — 18 Desember 2026

Operational Readiness sebelumnya memiliki empat blok teknis setelah §13 yang mengulang atau memperluas kontrak milik domain lain. Konten dipindahkan tanpa mengubah keputusan teknis:

- Environment Identity (`MFA_ENCRYPTION_KEY_*`, `RATE_LIMIT_*`, `TRUST_PROXY`, key rotation/recovery) dipindahkan ke D8 §14.1.
- Trusted proxy, per-installation host/origin, CSRF capability, dan provider callback security dipindahkan ke D8 §14.2. Go-live evidence tetap berada di Operational Readiness sebagai bukti deployment.
- In-process SYSTEM_WORKER principal dan installation/tenant deployment boundary dipindahkan ke D6 §1.1.
- Restore-time erasure/anonymization enforcement dan FinanceEvidenceArchive restore reconciliation dipindahkan ke Backup & Recovery §13 dan §13.1.
- MediaAsset lifecycle migration dan worker activation gates dipindahkan ke D9 §13.1.
- Operational Readiness kini §14 hanya menjelaskan owner dokumen dan menunjuk ke kontrak kanonis; prosedur readiness, runbook, dan checklist production §1–§13 tetap dipertahankan.

Validasi pasca-pemindahan menemukan satu duplikasi sementara pada proses penyusunan D8; duplikasi tersebut telah dibersihkan. D8 sekarang memiliki tepat satu §14.1, satu §14.2, satu §15 Perlindungan NIK, dan §16 cross-reference. Tidak ada perubahan pada source `main`, runtime, schema, migration, atau test code. CI tidak dijalankan pada tahap audit ini.
## 6.34 Cross-audit D9/D10 — runtime ownership, expiry, dan bukti pengujian

### D9 — pemisahan kontrak runtime dan runbook

- `media-runtime-implementation-specification.md` tetap menjadi kontrak lifecycle/purpose/visibility, upload verification, scan, claim, delivery, cleanup/retention, security, migration gates, dan acceptance Media.
- `media-runtime-provisioning.md` dipertahankan sebagai runbook teknis yang unik: login PostgreSQL per workload, SQL grants, environment, upload capability, private preview, local public delivery, ClamAV, safe variants, dan fail-closed operation. Lima koneksi database request/worker tidak boleh disederhanakan menjadi satu; hanya tiga di antaranya merupakan worker lokal. Cache invalidation tetap provider-only.
- `backup-and-recovery-v1.md` dipertahankan sebagai kontrak recovery tersendiri; restore quarantine, session/identity reconciliation, MediaAsset tombstone, Finance archive source map, dan split-point verification tidak dipindahkan ke Media Runtime.
- `finance-reconciliation-importer.md` adalah kontrak workload importer tersendiri (normalized input, per-row transaction, idempotency, SYSTEM_WORKER audit), bukan bagian dari Media Runtime.
- `cms-runtime-implementation-specification.md` dan `refund-payout-exception-runtime-specification.md` tetap menjadi appendix runtime domain masing-masing. D9 hanya menjadi owner integrasi Media lintas domain; bukan alasan untuk memindahkan seluruh kontrak CMS/Refund.
- Operational Readiness tetap menjadi runbook/production evidence. Subbagian workload identity dan provider callback telah dipadatkan menjadi pemeriksaan aktivasi dan diarahkan ke D6/D8/D9 sebagai owner policy. Detail provisioning Media tetap pada appendix provisioning.
- Media Runtime parent kini menautkan provisioning dan backup/recovery secara langsung. Referensi self-link/duplikasi link test yang menunjuk dokumen itu sendiri telah dihapus.

### Koreksi konsistensi pembayaran

Audit menemukan Operational Readiness masih menyebut TTL lokal 15 menit untuk expiry instruksi pembayaran awal `FULL`/`DEPOSIT`, yang bertentangan dengan keputusan Midtrans terkini dan D5/D10: expiry transaksi harus bersumber dari fakta expiry provider yang diverifikasi, bukan TTL lokal 15 menit dari alur transfer manual lama. Dokumen Operational Readiness telah dikoreksi untuk instruksi awal dan `BALANCE`, serta memisahkan expiry provider dari deadline bisnis H-3. Tidak ada perubahan pada aturan forfeiture H-3 atau keputusan pembayaran NUN lainnya.

### D10 — status audit test catalog vs executable evidence

- D10 secara eksplisit membedakan test ID/acceptance specification dari bukti test executable dan hasil eksekusi; keberadaan ID bukan klaim test lulus.
- Pemeriksaan repository branch menemukan 54 file test backend pada direktori API; subset yang relevan mencakup CMS/Team Directory, Media Runtime (unit, PostgreSQL integration, provider contract, local E2E), Finance reconciliation, dan RefundPayoutException. Pemeriksaan beberapa file menunjukkan assertion nyata dan skenario yang terdefinisi, tetapi inventaris file tersebut belum menjadi crosswalk lengkap setiap test ID D10 ke test source, command, exact SHA, dan CI run.
- Tidak ada CI dijalankan dalam cross-audit ini. Hasil test yang tertulis pada snapshot historis tetap bukan bukti hasil pada HEAD branch saat ini.
- D10 §18 tetap menjadi owner acceptance/release gate/risk; tracker T menjadi satu-satunya owner status progres aktual.

Audit ini merupakan crosswalk dokumentasi dan pemeriksaan keberadaan source test, bukan sign-off D9/D10 atau production readiness.

## 6.35 D10 test-suite hierarchy dan D9 implementation-plan reconciliation

### D10 — struktur suite pengujian

- Tiga suite SG-001/SG-003/SG-004 yang sebelumnya muncul sebagai heading top-level tanpa nomor kini dikelompokkan di bawah §5A.
- PAY-RECON, FIN-RECON, FIN-OVERVIEW, FIN-EXPENSE, FIN-ADJUSTMENT, FIN-REPORT, rangkaian lintas domain, dan API security/deployment acceptance kini dikelompokkan di bawah §15A.
- Perubahan hanya memperbaiki hierarki heading dan menambahkan pengantar kelompok. Isi skenario, assertion, test ID, dan traceability tidak dipindahkan atau dihapus.
- Pemeriksaan historis dengan pola token yang lebih luas menghasilkan 912 unique token sebelum/sesudah perubahan. Hitungan tersebut mencakup identifier non-test; hitungan canonical mengikuti format D10 `<DOMAIN>-<USECASE>-<NNN>`.
- Heading level berubah tanpa mengubah teks heading suite lama, sehingga slug internal suite yang sudah ada tetap stabil.

### D9 — implementation plan dan tracker

- media-runtime-implementation-plan.md masih memuat provenance implementasi SG-008, urutan aktivasi, serta status snapshot PR #137. Tracker T sudah memuat milestone PR #137 dan status workstream Media, sedangkan D9 parent/provisioning memegang kontrak teknis yang stabil.
- Satu kalimat lama pada plan yang menyebut branch PR #137 belum di-merge bertentangan dengan bagian lain yang benar. Kalimat tersebut telah dikoreksi: PR #137 sudah merged dan baseline runtime tersebut tersedia pada main.
- Plan belum dihapus. Disposition finalnya harus menunggu crosswalk baris demi baris terhadap D9 parent, provisioning, D10, dan T; tidak ada penghapusan file tambahan pada batch ini.

### Finance importer — source parity

- finance-reconciliation-importer.md kini mencatat batas validasi dan normalisasi yang diverifikasi terhadap finance-reconciliation-import.ts: batas panjang, format provider/account/statement line, nominal positif dan canonical two-decimal, currency, timestamp tidak di masa depan, workload identity, dan duplikasi row reference.
- Pemeriksaan service test memperlihatkan skenario typed source/filter, bound SQL parameter, actor-bound idempotency, payload conflict, source lock, full reversal, dan audit. Pemeriksaan ini tidak menjalankan test dan tidak menggantikan exact-SHA CI evidence.

## 6.36 D10 scope guard — generic retention bukan V1 release gate

Audit D10 menemukan RETENTION-POLICY/WORKER/AUTH serta race tests generic ditempatkan bersama critical acceptance tanpa batas scope yang cukup tegas. Ini berisiko dibaca sebagai backlog wajib atau otorisasi untuk membangun generic Booking/Participant retention.

- D10 §4.4 dan §5 kini menyatakan secara eksplisit bahwa RETENTION-* generic adalah acceptance design bersyarat untuk kemungkinan typed subject masa depan, bukan implementation/release gate NUN V1.
- Baseline aktif NUN V1 hanya mencakup RetentionSubject/Assignment bertipe MEDIA_ASSET, MediaCleanupWorker, dan SQL behavior tests yang sesuai.
- Generic Booking/Participant retention, Finance evidence archive/source mapping, dan provider propagation tetap tidak aktif serta dikecualikan dari V1 sesuai D10 §18.7 dan D9 §11.3–§11.4.
- Tidak ada worker, role, archive, queue, atau infrastruktur tambahan yang harus dibuat untuk menutup Docs-First. MediaAsset retention/Legal Hold tetap mengikuti kontrak D9 dan policy/approval nyata.

## 6.37 CMS runtime specification maintenance boundary

CMS Runtime previously required every implementation PR to update the spec, API contract, data traceability, authorization matrix, integration contracts, and tests together regardless of whether those contracts changed. This conflicted with the approved governance that stable design documents remain unchanged unless a real decision/contract/design/defect requires correction. The instruction has been narrowed: update only affected canonical documents when their content changes; record progress/PR/CI/environment evidence in T; update D10 only when acceptance or release gates change.

## 6.38 RefundPayoutException dependency status

RefundPayoutException runtime appendix sebelumnya menutup dengan kalimat bahwa M3C, M3D, dan SG-008 completion/scanning tetap merupakan paket terpisah tanpa membedakan statusnya. Ini berpotensi membuat pembaca mengira shared Media Runtime masih merupakan pekerjaan M3B2 yang belum tersedia. Penutup kini membedakan: M3C typed reconciliation sudah memiliki subset persistence/service pada main; M3D Finance export tetap scope terpisah; SG-008 completion/scanning tersedia sebagai shared Media Runtime dan telah terintegrasi pada proof path M3B2 melalui PR #137.

## 6.39 Backup capability boundary dan worker inventory

- Backup command source telah dicocokkan dengan Backup & Recovery: implementasi pada main hanya membuat dan memverifikasi recovery set PostgreSQL + Media Storage terenkripsi secara manual. Tidak ada restore command, scheduler, off-site replication, PITR, CMS backup history/export, atau restore drill yang boleh diklaim tersedia.
- Kalimat pada Backup & Recovery yang sebelumnya dapat dibaca sebagai capability V1 yang sudah aktif kini menyatakan bahwa scheduled/off-site backup, CMS export, dan controlled restore adalah target desain, bukan status implementasi.
- Operational Readiness worker inventory diselaraskan dengan baseline: scanner, safe-variant generation, cleanup; cache invalidation hanya pada provider mode yang memakai external cache.

## 6.40 Runtime route dan executable test-source spot check

- RefundPayoutException controller route inventory cocok dengan D9 appendix: list/create, proof upload-intent, proof completion, verify, reject, dan proof read. Service spec memiliki delapan skenario eksplisit untuk state eligibility, duplicate transfer, CLEAN restricted proof, upload/complete/read, rejection, masking, dan audit; ini membuktikan keberadaan test source, bukan hasil eksekusi.
- CMS Media PostgreSQL integration source memiliki test untuk revision-pinned association, publish gate, dan public delivery; TeamMemberProfile Media PostgreSQL integration source memiliki test untuk private-media publish block, publish, dan safe public variant.
- Tidak ada perubahan runtime/controller/test code dalam cross-audit ini. D9 runtime spec tetap menjadi kontrak; D10 tetap membedakan test source dari execution evidence.

## 6.41 Tracker T — Midtrans expiry drift

Final cross-document search menemukan satu residual stale status pada T §4, workstream 09 Payment & Midtrans: acceptance masih menyebut expiry awal 15 menit dan blocker menyebut BALANCE expiry sebagai keputusan engineering terbuka. Keduanya tidak sesuai dengan keputusan Midtrans terkini yang sudah tercermin pada D2/D5/D6/D10. T kini menyatakan expiry provider terverifikasi tanpa TTL lokal 15 menit, H-3 sebagai deadline bisnis terpisah, dan blocker aktivasi hanya verifikasi kemampuan/konfigurasi expiry provider untuk instruksi awal serta BALANCE bersama onboarding/sandbox evidence.

## 6.42 Final decision sweep — remaining Booking expiry and traceability drift

Cross-document search across Product, Business, Domain, Data Dictionary, DDL, Transactions, API, Use Case Catalog, Booking Runtime, Checkout Design, Data Traceability, Frontend, Security, and T found three remaining stale Booking expiry references that had escaped earlier D2/D5/D6/D10 corrections:

- Booking Runtime masih menyebut TTL awal 15 menit, PaymentInstruction.valid_until sebagai source of truth, dan BALANCE tidak mewarisi TTL.
- Booking Public Checkout Design masih menyebut expiry awal 15 menit.
- Backend Data Traceability BKG-010 masih menyebut worker expiry awal 15 menit dan BALANCE tidak mewarisi expiry tersebut. PAY-010 juga masih menyebut SG-008 completion/scanning menunggu PR #137.

Ketiganya telah diselaraskan: semua stage Midtrans (FULL, DEPOSIT, BALANCE) mengikuti expiry provider yang dikonfigurasi/dikembalikan dan diverifikasi; tidak ada TTL lokal 15 menit; PaymentInstruction.provider_expires_at adalah target additive dan valid_until legacy bukan sumber kebenaran; H-3 tetap deadline bisnis peserta yang terpisah. Traceability juga kini menyatakan shared Media Runtime proof completion/scanning sudah tersedia pada main setelah PR #137, dengan staging/VPS/E2E tetap menjadi gate.

Cross-sweep tambahan mengklarifikasi generic identity-document policy sebagai extensibility Core masa depan, bukan blocker NUN V1, serta generic Booking/Participant retention sebagai future scope yang bukan release gate NUN V1.

## 6.43 D4 schema status source — PR #137 and current-main reconciliation

Cross-audit menemukan schema-implementation-status-and-readiness.md sebagai composite lama yang masih memuat snapshot 6–15 Desember dan beberapa klaim PR #137 unmerged. Bagian current-status di awal dokumen telah direkonsiliasi ke exact main SHA 65e13f52b537bfb7b213f3952837963a36d6e938 (17 Desember 2026): 120 Prisma models/tables, 37 migration directories, CI #3428 SUCCESS, M2F Team Directory, SG-008 MediaAsset lifecycle/runtime, serta MediaAsset-only RetentionSubject/Assignment/cleanup. Finance archive/source map, generic Booking/Participant retention, typed Legal Hold linkage, dan M3D export tetap target terpisah.

D4 status sections yang current juga telah diselaraskan dengan expiry Midtrans terverifikasi tanpa TTL lokal 15 menit dan H-3 sebagai deadline bisnis terpisah. Snapshot sebelum merge dipertahankan hanya sebagai provenance sementara dan diberi supersession notice. File ini masih merupakan kandidat consolidation/removal setelah unique migration DAG, populated-data preflight, dependency, dan historical CI evidence seluruhnya dipetakan ke D4 DDL/Data Dictionary, D10, serta T; tidak ada penghapusan pada batch ini.

## 6.44 Schema gap blueprint — current Media Runtime baseline

schema-gap-resolution-blueprint.md telah direkonsiliasi terhadap main setelah PR #137: shared Media Runtime proof completion/scanning untuk M3B2 dinyatakan tersedia pada source main; status Team Directory/Media/Backup/Identity tidak lagi PR-only. Snapshot 15 Desember (114 models/28 migrations) tetap disebut sebagai snapshot historis, sedangkan baseline setelah merge 17 Desember adalah 120 models/37 migrations. Duplikasi kalimat generic retention pada bagian dependency audit juga dihapus. Generic Booking/Participant retention dan Finance archive tetap target terpisah, bukan V1 activation.

## 6.45 D4 schema-source link check

Targeted relative-link validation of schema-implementation-status-and-readiness.md and schema-gap-resolution-blueprint.md found one broken reference in the blueprint to departure-crew-roster-specification.md. It now points to the existing departure-crew-roster-specification.md. The two checked documents now have no missing relative file targets; cross-document heading anchors remain subject to the final repository-wide link/anchor sweep.

## 6.46 D4 schema status — M2F, M3B/M3B2/M3C and dependency crosswalk

Current D4 schema status table kini membedakan M3B exception runtime, M3B2 RefundPayoutException proof flow melalui shared Media Runtime, dan M3C typed reconciliation/importer command yang tersedia pada main; provider payout integration, production statement mapping, dan environment evidence tetap gate. Migration DAG telah memisahkan MediaAsset-only lifecycle yang tersedia pada main dari generic retention/Finance archive target masa depan. Team Directory sixth purpose-association guard juga dinyatakan tersedia pada main setelah PR #137. Snapshot 6–15 Desember yang masih menyebut PR-only/unmerged tetap berada di appendix provenance dengan supersession notice; tidak ada migration/runtime code yang diubah.

## 6.47 Full documentation decision sweep — 49 Markdown files

Search menyeluruh terhadap 49 file Markdown di branch memeriksa expiry Midtrans/TTL 15 menit, `valid_until`, BALANCE expiry, rentang DP 50–70%, DP 60%/70%, dan wording minimum DP. Tidak ditemukan lagi aturan DP 60%/70% atau rentang 50–70% sebagai pilihan pelanggan. Semua referensi aktif expiry Midtrans yang ditemukan menyatakan provider expiry terverifikasi tanpa TTL lokal 15 menit; H-3 tetap deadline bisnis terpisah. Sisa penyebutan TTL 15 menit di assessment merupakan catatan audit historis yang menjelaskan temuan dan koreksinya, bukan kontrak aktif.

## 6.48 Repository-wide Markdown relative-link sweep

Pemeriksaan relative-link path dilakukan pada seluruh 49 file Markdown di branch. Dua target yang sudah dihapus dari arsitektur lama masih dirujuk: implementation-readiness-matrix.md dari Booking Public Checkout Design dan v1-implementation-workplan.md dari CMS Media Purpose Isolation Design. Keduanya telah diganti dengan D10/T atau D4/D10/T canonical references. Batch link-path checks setelah perbaikan menghasilkan nol missing relative-file targets. Perubahan heading D10 hanya mengubah level, bukan teks/slug heading suite lama; same-document anchors yang diperiksa pada dokumen terkait tetap valid.

## 6.49 Target architecture dan docs index ownership alignment

Target Documentation Architecture dan docs/README.md telah diselaraskan terhadap ownership terkini:
- Logical Schema/ERD ditempatkan pada D3; D4 canonical hanya Data Dictionary dan DDL/physical schema.
- Media Runtime specification menjadi parent D9; media implementation plan hanya provenance, bukan tracker atau kontrak runtime.
- Departure Crew Roster runtime dipindahkan dari daftar D9 ke bahan crosswalk D3/D5/D6/D8/D10 karena isinya domain/API/backend/security/test, bukan deployment operations.
- Schema Implementation Status, Backend Data Traceability, Booking Public Checkout Design, dan beberapa schema/roster source kini ditampilkan sebagai transitional crosswalk sources, bukan parent canonical.
- D10 hanya memiliki Backend Testing Specification sebagai parent; readiness matrix/planning/workplan dan audit register yang sudah dihapus tidak lagi dicantumkan sebagai sumber aktif.
- Docs index pada snapshot 18 Desember mencatat 48 file Markdown di bawah docs/; angka tersebut historis dan telah digantikan oleh inventory current branch pada §7.1.

## 6.50 Admin mutation route-level CSRF coverage gap

Cross-audit atas Departure Crew Roster Specification, controller source, D8, D10, dan T mengonfirmasi:
- Mutating routes CrewProfile: POST /admin/crew, PUT /admin/crew/{crewProfileId}, POST /admin/crew/{crewProfileId}/deactivate.
- Mutating routes CrewRoster: POST /admin/operations/departures/{departureId}/crew-roster, PUT /admin/operations/departures/{departureId}/crew-roster/{entryId}, DELETE /admin/operations/departures/{departureId}/crew-roster/{entryId}.
- Mutating route ExpenseVoid: POST /admin/finance/expenses/{expenseId}/void.
- Mutating route FinanceAdjustment: POST /admin/finance/adjustments.
- Mutating routes PaymentExceptions: POST /admin/payment-exceptions/{exceptionId}/return-payout-attempts, POST /admin/payment-exception-return-payout-attempts/{attemptId}/unknown, /fail, /succeed, dan POST /admin/payment-exceptions/{exceptionId}/resolutions.
- Kelima controller groups memasang SessionAuthGuard/PermissionsGuard/StepUpGuard sesuai domain, tetapi tidak CsrfGuard pada mutation routes tersebut; Origin middleware global memberi mitigasi cross-origin, bukan synchronizer-token. Tidak ditemukan HTTP/browser tests yang membuktikan token valid/invalid untuk seluruh route tersebut. Ini control coverage gap, bukan exploit CSRF terkonfirmasi.
- D8 mencatat route/controller gap; D10 SEC-CSRF-001 dan §18.3 kini mencantumkan exact routes, positive/negative token tests, key configuration/rotation, serta gate sebelum Admin workflows diaktifkan. Tracker T workstream 03 mencatat remediation sebagai blocker. Tidak ada perubahan runtime code.

## 6.51 Tracker T cleanup — progress-only ownership

Tracker T §2.1/§2.2 sebelumnya mengulang tabel histori milestone/source-document crosswalk dan masih merujuk readiness matrix/planning, V1 workplan, documentation audit register, serta backend-module blueprint yang sudah dihapus. Bagian tersebut telah dipadatkan menjadi baseline source evidence (main SHA/CI/PR #137) dan satu referensi ke assessment/docs index untuk crosswalk. Module progress, blockers, dependency, dan evidence aktif tetap berada di §4 dan §6; T tidak lagi memelihara tabel status dokumen kedua. Semua referensi eksplisit ke file lama yang dihapus dibersihkan dari tracker.

## 6.52 Departure Crew Roster source absorption

Departure Crew Roster Specification content has been crosswalked to canonical owners:
- D3 §2.18/§2.20: CrewProfile, DepartureCrewRosterEntry, CrewAssignment separation, roster aggregate/invariants.
- D4 Data Dictionary/DDL: columns, FK RESTRICT, unique expression index, role/version checks, optimistic concurrency.
- D5 Operations API contract §4.1–§4.2: CrewProfile and roster routes, DTOs, permissions, idempotency, expectedVersion, private-contact boundary, and error codes.
- D6 OPS-007: use-case ownership, scope, race/deactivation invariants, and explicit CrewAssignment deferral.
- D7 §13A: Admin CrewProfile page and Departure Crew Roster panel, user flow, fields, errors, privacy, CSRF activation gate, and UI acceptance.
- D8: CrewProfile/CrewRoster mutation CSRF coverage gap and authorization/privacy controls.
- D10: SG-004 acceptance plus SEC-CSRF-001 exact mutation routes and route-level positive/negative tests.
- T row 07/03/13: active workstream progress and security blocker.

The standalone roster spec is now a transitional source/provenance document rather than a canonical D9 artifact. Canonical D5/T references have been redirected to D3/D5/D6/D7/D8/D10; it remains listed in the temporary source index pending final unique-content review and Owner-approved disposition. No runtime code changed.

## 6.53 Booking Public Checkout Design source absorption

Booking Public Checkout Design telah dibandingkan dengan canonical parents:
- D2 business workflows/decisions: Booker/participant requirements, DP 50% atau FULL 100%, H-3, refund/reschedule, no customer account/OTP/participant link, no KTP photo, no attendance.
- D3 domain/transaction: PublicCheckoutContext, CheckoutParticipantSlot, PublicBookingAccessGrant, Booker attestation, participant allocation, transaction/idempotency/concurrency boundaries.
- D4 Data Dictionary/DDL: physical fields, encryption, NIK, participant, context/slot/grant, migration and checks.
- D5 Booking/Payment API: routes, DTO, errors, provider expiry, idempotency, callback, aggregate payment.
- D7 §3–§5 and §11: complete Booker/participant forms, NIK, attestation, Open Trip/Private Trip flow, Midtrans payment UI, error/recovery behavior, accessibility/privacy, and frontend acceptance.
- D8: NIK/PII, no KTP upload, CSRF/session and privacy controls.
- D10: SG-001 acceptance and release gates.

The stale 15-minute payment TTL was corrected in the source before crosswalk. The standalone design is now provenance only; docs index/target architecture mark it absorbed, while no file deletion has been performed without final source disposition approval.

## 6.54 Identity/Roster schema reconciliation source absorption

schema-design-reconciliation-identity-and-roster.md has been compared against D3/D4/D8/D10/T:
- Generic identity-document target fields and extensibility constraints are already present in D4 Data Dictionary and DDL addendum as future Core design, explicitly not a NUN V1 schema/runtime blocker.
- NUN V1 identity handling remains typed NIK only, no KTP photo upload, WNI-only business policy, app-level NIK/age validation, and encrypted typed address; canonical business/security owners are D2/D8.
- Roster aggregate/constraints/permission/CSRF/acceptance/status have been absorbed into D3/D4/D5/D6/D7/D8/D10/T.
- Booker nonblank integrity check is in D4 DDL; CI/status note is provenance, not a new schema contract.
The standalone file contains no identified unique active contract beyond already absorbed D4/D8 target design; it remains only as provenance pending approved source cleanup.

## 6.55 Media Runtime implementation plan consolidation

media-runtime-implementation-plan.md sebelumnya mengulang runtime architecture, API routes, file/storage policy, current PR #137 status, dan outstanding runtime checklist yang sudah dimiliki D9 parent, D5, D10, dan T. Dokumen ini dipadatkan dari 141 menjadi 51 baris menjadi implementation sequence dan per-environment activation gates saja:
- D9 parent menjadi satu-satunya runtime contract.
- D5 menjadi satu-satunya route/DTO contract.
- D10 memiliki acceptance/release evidence.
- T memiliki progress/blocker/PR/commit/test status.
- Implementation plan mempertahankan urutan preflight, local runtime verification, domain integration, Finance/Refund scope, frontend, dan per-environment activation.
- Scope NUN V1 diperjelas: tidak ada customer payment-proof upload/PaymentSubmission, generic Booking/Participant retention, Finance archive/original-delete worker, atau generic Legal Hold runtime. MediaAsset-only RetentionSubject/Assignment, cleanup, dan Legal Hold tetap berlaku sesuai D9 parent.

## 6.56 NUN Schema Gap Decision Brief absorption

nun-schema-gap-decision-brief.md decisions have been verified against D2 Business Workflows and Client Decisions:
- WNI-only V1 policy (not schema-locked), NIK typed input only, no KTP photo, age minimum/app validation, Booker group entry and gender choices.
- Media CMS scope and domain ownership are reflected in D2/D9/D7; no public KTP/evidence upload.
- Departure manifest remains an operational participant snapshot, no attendance/check-in system.
- PRE_TRIP remains manual/WhatsApp; no customer portal or participant link.
- Crew roster is simple Admin-managed CrewProfile + editable free-text role label and notes, with no confirmation/availability/overlap automation.
- Technical decisions (schema, FK/index/trigger, API, permissions, migration, tests) remain ZiroCraft responsibility and are now held by D3–D10.

No unique business decision remains outside D2; the standalone brief is provenance only and is listed as a transitional source pending final approved cleanup.

## 6.57 Schema Gap Resolution Blueprint source absorption

schema-gap-resolution-blueprint.md has been crosswalked against canonical owners:
- SG-001 participant/checkout policy and Booker access: D2, D3, D4, D5, D7, D8, D10.
- SG-003 PRE_TRIP and manifest/no-attendance boundary: D2/D3/D10.
- SG-004 CrewProfile/DepartureCrewRosterEntry: D3/D4/D5/D6/D7/D8/D10/T.
- SG-005 Durable RateLimitBucket and limits: D4/D8/D10/T.
- SG-006 MFA expiry index: D4/D8/D10.
- SG-008 MediaAsset purpose/runtime/retention: D4/D8/D9/D10/T.
- Cross-domain migration DAG, target column gaps, preflight and rollout order: D4 DDL, D9 runtime/operations, D10 release readiness, T active progress.
- PR #137/main baseline and M3B/M3B2/M3C current status were refreshed; 15 December 114/28 is labeled historical, and post-merge main is 120/37.

No unique active schema/business/API/runtime/test contract was identified outside canonical owners. The blueprint remains provenance only pending final source cleanup approval.

## 6.58 Backend Data Traceability promoted to D6 appendix

backend-data-traceability.md is now retained as a unique D10 appendix, not a temporary source:
- It provides cross-domain use case → aggregate/model owner → application boundary → API/entry point → permission/scope/invariant → test evidence mapping, which is distinct from D10's test catalog and release matrix.
- Its status column is explicitly a frozen source-main baseline snapshot, not live progress. T is the sole current progress tracker; D10 remains test execution/release evidence owner.
- Legacy references to Booking Checkout, standalone Crew Roster, Schema Gap Blueprint, and identity/roster reconciliation were replaced by D2/D3/D4/D5/D6/D7/D8/D9 canonical references.
- Generic Booking/Participant retention and Finance archive/original-delete are classified as future scope outside NUN V1; MediaAsset-only retention/Legal Hold remains active D9 scope.
- API-EDGE row now distinguishes implemented session-bound CSRF token service (CSRF_HMAC_KEY, CsrfTokenService/CsrfGuard, OriginPolicyMiddleware), incomplete Admin mutation guard coverage, and future public capability-bound CSRF runtime.
D10 §17 links the appendix; docs index and target architecture assign it exclusively to D10.

## 6.59 Midtrans callback source boundary correction

Source tree audit pada `main` tidak menemukan Midtrans/webhook controller atau callback route. Karena itu API-EDGE traceability row kini menyatakan Midtrans callback endpoint/signature verification belum tersedia pada main; PAY-MIDTRANS-023..026 adalah target test identifiers, bukan bukti runtime. D8 §14.2 dan D10 SG-001 baseline sudah menyatakan callback masih target; merchant webhook URL/secret provisioning, signature/replay/idempotency behavior, dan environment E2E tetap implementation/deployment gates. Tidak diperlukan generic multi-provider adapter untuk NUN V1; implementasi yang dibutuhkan adalah Midtrans-specific.

## 6.51 D4 composite schema-status source — current baseline and historical provenance separation

D4 parent `schema-implementation-status-and-readiness.md` direkonsiliasi terhadap exact `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938` (17 Desember 2026): 120 Prisma models/tables, 37 migration directories; catatan source mencatat CI #3428 SUCCESS, tanpa klaim pemeriksaan populated DB/staging/production.
- Status aktif §1 dan schema gap register §4 kini menyatakan TeamMemberProfile/CMS Team Directory, SG-008 MediaAsset lifecycle/variants, MediaAsset-only RetentionSubject/Assignment, local Media Runtime dan cleanup tersedia pada `main` setelah PR #137 merged.
- M3B/M3B2 persistence/exception runtime dan shared Media Runtime proof completion/scanning dinyatakan tersedia pada `main`; Midtrans provider adapter, payout provider integration, populated-data preflight, VPS/staging, E2E dan restore evidence tetap gate yang sesuai.
- Target masa depan dipisahkan: generic Booking/Participant retention, direct typed Legal Hold linkage, FinanceEvidenceArchive/source-map/original-delete lifecycle, M3D export, serta generic identity-document policy lintas instalasi.
- Snapshot 6–15 Desember dan source composite DDL/readiness/SG/Identity-Roster diberi supersession/provenance notice. Rincian unik tidak dihapus pada batch ini; file sumber lama belum dihapus dan tetap menunggu final unique-content crosswalk/approval.
- Expiry Midtrans aktif tetap mengikuti konfigurasi/response provider terverifikasi tanpa TTL lokal 15 menit; H-3 adalah deadline bisnis terpisah. Booking Runtime, Checkout Design dan BKG-010 traceability telah diperiksa dan konsisten.

## 6.52 D4 supersession and cross-reference verification

Setelah pembaruan D4, baseline aktif di §§1–§4 tidak lagi menyebut 114 models/28 migrations, TeamMemberProfile PR-only, atau SG-008 Media Runtime belum tersedia. Klaim lama dipertahankan hanya dalam provenance bertanggal dengan notice eksplisit pada composite source blocks (DDL audit, readiness audit, identity/roster reconciliation, dan SG blueprint). Heading/anchor tidak berubah; self-anchor checks untuk D4, D10, D8, target architecture, dan schema-gap blueprint menghasilkan nol error. Pemeriksaan relative file-link pada 48 Markdown di bawah `docs/` dilakukan dalam enam batch; semua batch menghasilkan nol missing relative-file targets. Tidak ada source code, Prisma schema, migration, atau database yang diubah.

## 6.53 D9/D10 Media Runtime, CMS, backup, and Finance importer reconciliation

Cross-check terhadap source `main` (exact baseline SHA `65e13f52b537bfb7b213f3952837963a36d6e938`), provisioning, runtime docs, dan D10 menghasilkan:
- Media Runtime lokal (persistent filesystem, ClamAV scanner, JPEG/PNG variants, public delivery, MediaCleanupWorker, MediaAsset-only retention assignment) tersedia pada `main`; readiness deployment masih memerlukan populated DB/storage preflight, secret/role provisioning, persistent VPS filesystem, reverse proxy/no-store, E2E dan restore evidence.
- `MediaCacheInvalidationWorker` dan database identity-nya ada pada source, tetapi sengaja disabled pada `MEDIA_STORAGE_ADAPTER=local`. Local public delivery memeriksa PostgreSQL pada setiap request dan memakai `no-store`; worker hanya diaktifkan pada provider/cache mode. CMS Runtime, Media Runtime provisioning/specification, dan D10 CMS/MEDIA acceptance kini konsisten dengan batas ini.
- CMS Page lima template, TeamMemberProfile Admin/Public backend, First Owner bootstrap, dan CMS/Catalog Media Library backend tersedia pada `main` setelah PR #137. SiteConfiguration/Navigation/FAQ/Gallery management serta Catalog Destination/TravelProduct management tidak boleh disimpulkan tersedia hanya dari blueprint; UI Admin/public dan E2E tetap gate.
- RefundPayoutException proof upload/completion/scanning/private read terhubung ke shared Media Runtime pada `main`; PaymentException RETURN_FUNDS proof integration dan Finance Expense attachment tetap scope domain terpisah. Tidak ada migration duplikat untuk typed proof target.
- Backup Runtime `create`/ `verify` manual lokal tersedia pada `main`, tetapi scheduler, off-site replication, CMS backup history/manual export, restore automation/PITR, dan restore drill belum tersedia; recovery set DB/media belum atomik lintas filesystem. RPO/RTO/jadwal/retensi belum diasumsikan.
- Finance reconciliation importer doc dicocokkan ke `apps/api/src/commands/finance-reconciliation-import.ts`: workload max 160, batch/row max 180, batch 1–1000, UUID/source allowlist, provider 2–80 regex, account/line reference 2–180, amount positive 12 integer + 2 decimal, currency 3 uppercase, timestamp valid/not-future/UTC, duplicate row rejected pre-DB, dedicated `session_user`, per-row transaction, stable idempotency/hash, AuditEvent import/replay. Tidak ditemukan mismatch kontrak pada pemeriksaan ini.
- D10 cache acceptance descriptions diperbarui tanpa mengubah ID existing. Lima ID baru `BACKUP-RUNTIME-001..005` memetakan acceptance CLI create/verify. Snapshot sebelum integrasi acceptance frontend mencatat **893 unique test IDs** sesuai format `<DOMAIN>-<USECASE>-<NNN>`; perbandingan sebelum/sesudah cleanup pada snapshot tersebut menemukan 893 ID pada kedua versi. Setelah 11 ID `FEA-IAM-001..011` diintegrasikan dari D7 ke D10, hitungan strict terbaru pada D10 menjadi **903 unique test IDs**. Hitungan lama 912/917 berasal dari pola token lebih luas yang juga menangkap kode non-test seperti `H-3`, `SG-001`, `IRP-01`, dan `SHA-256`; angka itu tidak boleh disebut jumlah test ID.

## 6.54 Backup Runtime CI checks mapped to D10

Audit workflow `.github/workflows/ci.yml` pada exact `main` SHA menunjukkan step `Exercise encrypted PostgreSQL and media backup runtime`: create tanpa maintenance confirmation harus gagal; symlink preflight harus ditolak; recovery set tidak boleh berisi plaintext DB/media dan harus tepat tiga file; verify memeriksa manifest/checksum/AES-GCM/pg_restore/tar; extra plaintext dan tampered encrypted artifact harus ditolak. Lima skenario tersebut kini dicatat sebagai `BACKUP-RUNTIME-001..005` di D10. Ini adalah CLI artifact checks yang dijalankan CI #3428, bukan restore drill, production backup, off-site, PITR, atau atomic DB/filesystem snapshot. Existing `RETENTION-BACKUP-001..010` tetap khusus restore/quarantine/retention reconciliation.

## 6.55 D10 Finance importer evidence and Media cleanup V1 boundary

- `FIN-RECON-015` kini memetakan CI exact main: dedicated `finance_reconciliation_importer` login, fixture import, exact replay idempotency, altered-amount same-row conflict, dan SQL assertions. Ini tidak mengklaim production credentials atau bank/provider parser.
- D10 cross-domain evidence row Finance diperbarui agar tidak menyatakan tidak ada eksekusi pada SHA baseline: CI #3428 SUCCESS pada exact main SHA memang menjalankan importer fixture dan database assertions.
- D10 Media Cleanup kini membedakan MediaAsset orphan cleanup/MediaAsset-only retention aktif dari Finance archive reservation/copy/source-map/archive-backed proof read/original deletion yang merupakan target masa depan. Tidak ada persetujuan membangun Finance archive worker untuk NUN V1.
- Snapshot D10 sebelum integrasi acceptance frontend memiliki **893 unique test IDs** yang sesuai format resmi. Setelah 11 ID `FEA-IAM-001..011` dipindahkan dari D7 ke D10, inventory strict terbaru berjumlah **903 unique test IDs**. Lima `BACKUP-RUNTIME-001..005` tetap tercakup. Hitungan 917 pada snapshot lama adalah token inventory yang lebih luas, bukan jumlah test ID strict.

## 6.56 Media Runtime worker defaults source verification

Operational defaults pada `media-runtime-provisioning.md` diverifikasi langsung terhadap source `main`:
- Semua worker poll setiap 5 detik.
- MediaScanWorker: batch 10, lease 45 detik, maksimum 8 attempts.
- MediaVariantWorker: batch 5, lease 90 detik, maksimum 8 attempts.
- MediaCleanupWorker: batch 3, lease 120 detik, maksimum 8 attempts.
- MediaCacheInvalidationWorker (provider/cache mode only): batch 3 event, lease 120 detik, maksimal 100 asset per event dan outbound batch 10 asset, maksimum 8 attempts.
- Retry memakai exponential backoff dengan cap 3.600 detik; ClamAV default host `127.0.0.1`, port `3310`, socket timeout 30 detik.
Nilai ini dicatat pada D9 provisioning sebagai default source, bukan environment setting yang diasumsikan configurable. D10 diberi batas eksplisit agar generic Outbox retry default 12 attempts tidak disalahartikan berlaku pada worker Media yang memakai 8 attempts. Tidak ada worker/role tambahan yang disarankan.


## 6.60 Rekonsiliasi akhir D9–D10 — runtime, provisioning, Finance, backup, acceptance, dan release gate

Pemeriksaan ini memisahkan tiga kepemilikan: D9 memiliki kontrak runtime/provisioning/runbook; D10 memiliki test ID, acceptance, traceability, dependency/release gate dan residual risk; T memiliki satu-satunya status implementasi dan evidence aktual. Tabel pemilik keputusan lintas domain yang semula dicatat sebagai bahan audit kini dipindahkan menjadi rujukan kanonis pada D10 §17.2.1; tabel di audit ini hanya provenance pemeriksaan ownership.

### D9 — pemilik kontrak runtime dan operasi

| Kontrak | Pemilik kanonis | Batas yang dikunci dan cross-reference |
|---|---|---|
| Booking checkout, participant intake, Booker grant, Private Trip Offer conversion, PaymentObligation orchestration, provider expiry, late-payment reconciliation | `runtime/BookingRuntime.md` | D2 memiliki aturan komersial; D3 aggregate/state; D4 persistence; D5 route/DTO; D6 module boundary; D10 acceptance. Provider expiry mengikuti fakta Midtrans terverifikasi; tidak ada TTL lokal 15 menit. H-3 tetap business deadline terpisah. |
| CMS Page/Team Directory snapshot, template registry, revision/publish transaction, typed Media ports, public projection dan CMS activation boundary | `runtime/CMSRuntime.md` | CMS hanya memiliki association/revision; Media Runtime memiliki storage/upload/scan/variant/delivery; D5 route; D7 UI; D8 purpose/permission; D10 test IDs. Tidak ada CMS test catalog kedua. |
| Shared MediaStoragePort, upload/scan/variant, purpose-aware delivery, MediaAsset cleanup, Legal Hold dan local/provider runtime boundary | `runtime/MediaRuntime.md` | NUN V1 local filesystem + ClamAV + local JPEG/PNG processing; provider adapter hanya jika deployment memilihnya. Generic Booking/Participant retention dan Finance archive bukan worker V1. SQL preflight `packages/database/prisma/preflight/media_asset_purpose_preflight.sql` dimiliki D4 `DatabaseDesign.md`; D9 hanya meminta hasil preflight database dan object inventory. D10 memiliki test IDs; T evidence aktivasi. |
| Media DB roles, worker configuration, filesystem/scanner/variant/public-read provisioning | `operations/RuntimeSetup.md` | Provisioning detail tidak diulang di Operational Readiness atau MediaRuntime. Role/login per workload dan privilege tetap mengikuti D8/D9 boundary; tidak membentuk service terpisah per worker tanpa keputusan arsitektur. |
| Backup recovery set, encrypted artifacts, HMAC/checksum, local CLI create/verify, maintenance mode, restore quarantine dan post-restore reconciliation | `operations/BackupRecovery.md` | MAIN hanya memiliki manual local create/verify. Scheduler/off-site/PITR/controlled restore/restore drill tetap deployment capability terpisah; bukan klaim dari CLI. D10 memiliki BACKUP-RUNTIME-001..005; production recovery evidence hanya T. |
| Finance statement importer CLI, dedicated DB login, `session_user` boundary, normalized JSON input, source binding, per-row transaction, idempotency, AuditEvent | `operations/FinanceImporter.md` | Code parity diverifikasi pada `finance-reconciliation-import.ts` dan API package script. Batas 1–1000 row/batch; no HTTP/Admin endpoint; no bank/provider parser dan no dry-run contract. FIN-RECON-015 serta SQL fixture/assertions berada di D10. |
| RefundPayoutException lifecycle, exceptional cash-out, proof upload/read melalui shared Media Runtime | `runtime/PayoutExceptions.md` | Route set, permission, CSRF, step-up, Idempotency-Key, masked read dan immutable state cocok dengan controller/service test di main. PAY-REFUND-020..022 serta Finance reconciliation acceptance berada di D10; tidak ada payout kedua atau Media adapter khusus Refund. |
| Deployment topology, environment isolation, config/secret, migration order, health, worker activation, observability, incident/runbook dan production preflight | `operations/OperationalReadiness.md` | D9 parent merangkum activation requirements dan menunjuk appendix kontrak di atas. Nilai hosting/provider/SLO/RPO/RTO ditetapkan per deployment; keputusan NUN V1 Midtrans dan local Media Runtime tidak dibuka kembali sebagai pilihan desain. |

### D10 — test catalog, acceptance, traceability dan release readiness

- D10 memiliki **903 unique IDs** pada pola strict `<DOMAIN>-<USECASE>-<NNN>`; seluruh 887 ID baseline tetap ada dan 16 tambahan terjelaskan sebagai 11 frontend Identity (`FEA-IAM-001..011`) serta 5 backup CLI (`BACKUP-RUNTIME-001..005`). Pemeriksaan lanjutan menemukan satu label definisi ganda `RETENTION-MEDIA-004` untuk skenario Legal Hold race dan restore consistency. Detail restore split-point telah digabung ke definisi yang sama; pemeriksaan ulang menghasilkan 903 ID unik dan tidak menemukan label definisi ganda. Perubahan berada pada commit `71bfc23aecb23509a06a0961741f56c115baa097`.
- `FIN-RECON-015` memverifikasi workload-only importer, dedicated login, normalized fixture, idempotent replay, altered-payload conflict dan SQL assertions. Ini bukan bukti parser statement bank/provider atau credential production.
- `BACKUP-RUNTIME-001..005` mencakup maintenance confirmation, filesystem preflight, encrypted recovery-set contents, artifact verification dan tamper/extra-file rejection. Ini bukan restore drill.
- `PAY-REFUND-020..022` memiliki ownership D10 untuk exceptional payout; Finance reconciliation acceptance menguji hanya VERIFIED exception sebagai cash source dan mencegah double count.
- Bagian §15 sekarang berjudul **Acceptance keputusan bisnis lintas domain**; §17.10 menjadi **Pemetaan acceptance keputusan bisnis lintas domain** dan hanya berfungsi sebagai indeks traceability ke skenario detail, bukan salinan kebijakan.
- IRP-07 dibatasi pada kategori retensi opsional yang kelak diaktifkan; persetujuan legal/duration kategori masa depan bukan gate peluncuran umum NUN V1 dan tidak mengaktifkan generic Booking/Participant/Finance retention worker.
- §18.1 membedakan design/contract, repository/runtime, dan environment/release evidence. §18.2–§18.8 menetapkan gate, dependency, risk, exclusions, dan Docs-First approval; status run aktual tetap T.

### Rekonsiliasi identifier D9 terhadap baseline

Pemeriksaan identifier inline-code pada delapan sumber D9 baseline dibandingkan dengan delapan target D9 dan owner canonical D3–D8/D10. Tidak ada kontrak teknis yang dibiarkan hilang tanpa disposition; perbedaan token berikut merupakan pemindahan owner, normalisasi nama, atau provenance:

| Identifier baseline / keluarga identifier | Disposition pada struktur sekarang |
|---|---|
| PaymentInstruction.valid_until, validUntil, dan expiry instruksi | Physical legacy valid_until tetap dicatat D4; expiry transaksi Midtrans memakai provider_expires_at yang dimiliki D9 Booking Runtime. valid_until Private Trip Offer tetap menjadi expiry Offer, bukan expiry transaksi provider. |
| retention_duration_value, retention_duration_unit, RetentionSubject, subject_type=MEDIA_ASSET, storage_delete_reserved_at, delete_reserved_at | Physical/target schema dan baseline-vs-additive status dimiliki D4; runtime cleanup dan lock/latch behavior dimiliki D9 Media Runtime; privacy/permission dimiliki D8. |
| public_delivery_blocked_at = NULL dan updated_at = created_at | D4 menyatakan latch dengan predicate public_delivery_blocked_at IS NULL; MediaAsset created_at dan updated_at memakai database now() defaults pada INSERT, sementara updated_at menjadi optimistic-concurrency version. Bentuk ekspresi lama bukan identifier/constraint terpisah. |
| PageRevision.contentSnapshot, TeamMemberProfileRevision.contentSnapshot, currentDraftRevisionId, dan CMS snapshot field | API/consumer camelCase dimiliki D5/D7; physical snake_case seperti content_snapshot dan draft_revision_id dimiliki D4; revision/publish runtime dimiliki D9 CMS. Field/allowlist profil tim tetap ada di D5. |
| POST /admin/catalog/media/{mediaAssetId}/make-public, auth.me, dan CMS route/DTO | Route kanonis dimiliki D5; auth.me dipetakan ke GET /api/v1/auth/me pada Authentication API. Catalog make-public dan Team Directory DTO tetap tercantum pada CMS/Catalog API. |
| catalog.product.media.manage, cms.team_member.*, evidence.restricted.*, /webhooks/*, MFA_ENCRYPTION_KEY_*, RATE_LIMIT_* | Permission, CSRF/Origin, provider callback, secret, rate-limit dan RestrictedEvidence boundary dimiliki D8; API route/consumer tetap merujuk D5. |
| MediaStoragePort dan MediaScanPort | Tetap bagian kontrak shared Media Runtime D9; tidak dibuat ulang pada domain CMS, Refund, atau Finance. |
| packages/database/prisma/preflight/media_asset_purpose_preflight.sql | Dipindahkan ke D4 DatabaseDesign.md §11.4 sebagai preflight SQL read-only; D9 hanya menetapkan kebutuhan preflight database dan object inventory. |
| fc641e2, origin/main, PR-ONLY, SHA lama dan baseline branch | Provenance audit historis saja; bukan runtime identifier, status aktif, atau keputusan deployment. |

Dengan disposition tersebut, identifier yang berubah nama tidak dipertahankan sebagai alias kontrak kedua. D4/D5/D8 menjadi owner setelah perpindahan; D9 hanya merujuk. Seluruh perbedaan identifier yang relevan dapat dijelaskan sebagai owner transfer, representasi physical/API, atau provenance; tidak ada identifier runtime D9 yang memerlukan definisi paralel baru.

### Batas klaim dan pekerjaan lanjutan

Keberadaan controller, service, CLI, SQL fixture, migration, atau test specification pada `main` tidak membuktikan seluruh workflow end-to-end atau deployment NUN siap. Local backup CLI bukan production backup/restore; MediaRuntime local configuration bukan bukti staging/VPS; Finance importer command bukan parser bank; RefundPayoutException service bukan bukti UI/payout provider; dan D10 acceptance bukan hasil test run. Tidak ada runtime/schema/code yang diubah dalam rekonsiliasi ini. Status implementasi, PR/SHA, CI, environment evidence, blocker, dan tanggal verifikasi hanya dicatat pada T.

## 7. Bukti eksekusi konsolidasi dan restrukturisasi

| Item | Hasil |
|---|---|
| Branch kerja | `docs/domain-documentation-reconciliation` |
| Konsolidasi struktur | Commit `26edd0eca147e29e787a6d7e5a97e4719604ccf1` |
| Path baru pada branch | 32 path: 30 dokumen canonical + 2 artefak audit sementara |
| Perbandingan path terhadap baseline | 57 path Markdown lama di bawah `docs/` tidak lagi ada pada nama asal; 32 path baru; `README.md` dan `docs/README.md` tetap sama. Perbedaan ini mencakup rename dan penggabungan, bukan 57 penghapusan konten. |
| Disposition penghapusan sumber | Angka lama 15 file tidak didukung oleh perbandingan tree saat ini dan ditarik. Jumlah sumber yang benar-benar aman dihapus belum dinyatakan sampai setiap sumber dan heading selesai diverifikasi pada crosswalk. |
| Nama file | PascalCase untuk seluruh dokumen canonical |
| Folder domain | product, business, domain, database, api, architecture, frontend, security, runtime, operations, testing, implementation, audit |
| Root README dan docs index | Diperbarui pada commit `ae63613bef81a31b2469cef23755eb702005ce47` dan `ceec1814d3bb04dbb100e9f90574bbd8fc826094` |
| Relative Markdown links | 34 file Markdown diperiksa; 0 link file relatif yang rusak |
| Frontend acceptance | 11 ID `FEA-IAM-001..011` dipindahkan dari D7 ke D10; D7 kini hanya memuat UI/consumer contract | 
| D10 test ID inventory | 903 identifier unik dengan pola strict tiga bagian; termasuk 11 ID frontend `FEA-IAM-001..011` | 
| CI | Belum dijalankan; menunggu final diff, heading, content-owner, dan anchor review |
| Main | Tidak diubah; seluruh pekerjaan berada pada branch dokumentasi |

**Catatan:** audit relative link memeriksa keberadaan file target. Anchor/heading fragments dan kelengkapan isi lintas domain tetap menjadi bagian dari final review sebelum CI penutupan dan Docs-First sign-off.


## 7.1 Pemeriksaan pascarestrukturisasi PascalCase — 18 Desember 2026

Snapshot audit sebelum pencatatan hasil ini: `34772a40d36425ef1ffceeec2677bb2769e3ad88`.

- Inventaris aktual: 33 file Markdown di bawah `docs/` (30 dokumen canonical, 2 artefak audit sementara, dan `docs/README.md`), ditambah root `README.md`.
- Pemeriksaan relative Markdown links pada 33 file dokumentasi menemukan seluruh target file tersedia. Pemeriksaan anchor menemukan satu referensi NIK yang masih memakai anchor lama; link di `security/SecurityRules.md` diperbaiki dari `#15-perlindungan-nik-dan-identitas-peserta-nun-v1` menjadi `#14-perlindungan-nik-dan-identitas-peserta-nun-v1`.
- Hitungan strict pola `<DOMAIN>-<USECASE>-<NNN>` pada `testing/TestingStrategy.md` menghasilkan **903 unique test IDs**, termasuk 11 ID `FEA-IAM-001..011`. Snapshot 893 pada §6.53 dan §6.55 adalah hitungan sebelum integrasi acceptance frontend; bukan inventory terbaru.
- Pemeriksaan tidak membuktikan seluruh acceptance sudah diimplementasikan atau lulus CI. Tidak ada CI run/status pada HEAD yang diperiksa.
- Branch tetap `docs/domain-documentation-reconciliation`; `main` tidak diubah. PR/merge dan Docs-First sign-off belum dilakukan.
- `DocumentationAudit.md` dan `DocumentationStructure.md` tetap artefak kerja sementara; keduanya bukan dokumen induk dan disposition finalnya dilakukan setelah seluruh crosswalk serta review diff selesai.

## 7.2 Crosswalk sumber D1–D2 — Product Vision dan Business Workflows

Pemeriksaan dilakukan dengan membandingkan sumber pada baseline 65e13f52b537bfb7b213f3952837963a36d6e938 terhadap seluruh parent/appendix pemilik pada branch, bukan hanya terhadap satu file tujuan.

### Product Vision dan Requirements → D1 serta pemilik lintas domain

Sumber: docs/product/product-vision-and-requirements.md (284 baris).

| Materi sumber | Pemilik target | Hasil pemeriksaan |
|---|---|---|
| Visi, tujuan, model instalasi, bootstrap Owner, aktor, kebutuhan nonfungsional, batas V1 | D1 ProductOverview.md §§1–10 | Dipadatkan menjadi satu parent produk; CMS tetap structured content management, bukan page builder; deployment per instalasi dan CMS-managed content tetap eksplisit. |
| Matriks fitur dan prioritas V1, One Day Trip, Open/Private Trip, Team Directory, batas rental/merchandise/transportasi mandiri | D1 ProductOverview.md §5 dan §9; D2 BusinessDecisions.md §§2.1–2.2, §2.11 | Scope dan nama resmi dipertahankan; rincian keputusan bisnis dimiliki D2, bukan disalin penuh ke D1. |
| DP/FULL, refund, reschedule, H-3, participant allocation, cancellation | D2 BusinessDecisions.md §§2.5–2.9, §2.12; D3 DomainModel.md dan TransactionRules.md; D10 TestingStrategy.md | Aturan komersial dan keputusan Owner berada di D2; model transaksi/ledger di D3; acceptance di D10. D1 hanya merangkum pilihan produk. |
| Manifest, roster, PRE_TRIP manual, batas attendance | D2 §2.10; D3 DomainModel.md; D4 DataDictionary.md/DDL; D5 OperationsFinanceAPI.md; D6 BackendUseCases.md dan ModuleContracts.md; D10 TestingStrategy.md | Detail operasional dan teknis memiliki owner masing-masing; D1 tidak menjadi sumber skema/API atau state machine. |
| NIK, WNI-only V1, umur minimum, no KTP upload, privacy | D2 BusinessDecisions.md §2.4; D8 SecurityRules.md dan AccessControl.md; D5/D7 untuk kontrak transport/UI; D10 untuk acceptance | Detail yang tidak diulang di D1 telah dipindahkan ke pemilik kebijakan, keamanan, UI/API, dan pengujian. Tidak ditemukan bukti kehilangan kebijakan NIK-only atau no-KTP-upload. |
| Finance, Admin Dashboard, domain ownership, integrations | D1 §5/§7; D3; D5; D6; D9; D10 | D1 menyimpan kebutuhan produk; kontrak teknis dan runtime berada di domain pemilik. |

**Koreksi sumber lama yang tidak boleh dipulihkan:** sumber lama memuat asumsi masa berlaku instruksi FULL/DEPOSIT 15 menit dan sejumlah status PR/implementasi historis. Itu bukan lagi kontrak provider expiry. Target D2 memisahkan H-3 sebagai tenggat bisnis; D9 BookingRuntime.md menyimpan provider_expires_at berdasarkan expiry provider yang diverifikasi dan aturan rekonsiliasi callback. Status PR/runtime aktual hanya boleh berasal dari T dan evidence repository, bukan dari paragraf historis D1.

### Business Workflows → D2 serta pemilik lintas domain

Sumber: docs/business/business-workflows.md (356 baris).

| Materi sumber | Pemilik target | Hasil pemeriksaan |
|---|---|---|
| Penjelajahan katalog, Team Directory CTA, Open Trip checkout, Private Trip Request/Offer, Midtrans, pembatalan, CMS, Finance | D2 BusinessRules.md §§2–11; keputusan pada BusinessDecisions.md | Alur end-to-end dipertahankan di D2; keputusan CONFIRMED tidak digandakan sebagai sumber otoritas kedua. |
| Manifest peserta | D2 §7.1; D3 DomainModel.md; D5 OperationsFinanceAPI.md §2; D6 BackendUseCases.md OPS-001 dan ModuleContracts.md; D10 OPS-MANIFEST | Filter Booking CONFIRMED + CapacityAllocation ACTIVE yang cocok + BookingParticipant ACTIVE, field allowlist, serta larangan attendance/check-in ditemukan pada owner target. |
| PRE_TRIP dan koordinasi peserta | D2 BusinessDecisions.md §2.10 dan BusinessRules.md §7.1; D3; D5; D6; D10 | Konten persiapan tetap editorial CMS dan koordinasi manual NUN. Tidak ada DeparturePreparation, readiness state, bukti persiapan, approval/reopen, atau TripExecution READY gate. |
| Roster kru sederhana | D2 §2.10; D3 DomainModel.md §2.20; D4 DataDictionary.md §12; D5 OperationsFinanceAPI.md §4.2; D6 BackendUseCases.md OPS-007 dan ModuleContracts.md; D10 SG-004/CREW-PROFILE | Operasi baca/tambah/ubah/hapus, CrewProfile ACTIVE, role label bebas, catatan opsional, audit, optimistic concurrency, privacy, dan batas scope tercakup. |
| Pemisahan Departure roster dan CrewAssignment | D3 §2.20; D4 entitas departure_crew_roster_entries dan crew_assignments; D5 §4.2; D6 OPS-007; D10 SG-004 | Roster administratif tidak membuat atau mengubah CrewAssignment aktual. CrewAssignment tetap model eksekusi yang deferred/tidak digunakan pada NUN V1. |
| Departure History dan snapshot | D3 lifecycle/relasi; D4 §13; D5 Operations API; D6 OPS-008; D10 OPS-HISTORY | Snapshot peserta/roster dan finalisasi terpisah memiliki owner yang jelas; tidak menyatakan attendance atau actual departure. |
| Schema-gap blueprint yang tertanam sebagai append-only di sumber workflow | D3/D4/D5/D6/D10 sesuai jenis kontrak | Materi unik tidak perlu dipertahankan sebagai salinan business workflow; kontrak dipindahkan ke domain pemilik dan diuji melalui D10. |

**Hasil disposition sementara:** dua sumber di atas memiliki konten yang terpetakan ke target; tidak ada alasan mempertahankan salinan lama sebagai dokumen otoritatif. Namun, penghapusan sumber hanya boleh dilakukan setelah crosswalk seluruh 59 entri dan pemeriksaan anchor/link selesai. Catatan ini bukan pernyataan bahwa semua sumber lama sudah aman dihapus.

**Batas pemeriksaan:** verifikasi ini membuktikan pemetaan materi utama Product Vision dan Business Workflows ke target yang disebutkan. Ini bukan hasil final repository-wide anchor/link sweep, bukan pemeriksaan seluruh 59 sumber, bukan CI, dan bukan Docs-First sign-off.

## 7.3 Crosswalk sumber D6 — Blueprint Modul, Use Case, dan Integrasi Backend

Pemeriksaan membandingkan tiga sumber baseline terhadap parent D6 dan appendix traceability pada branch.

| Sumber baseline | Cakupan sumber | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|---|
| docs/implementation/backend-module-implementation-blueprint.md (417 baris) | Standar struktur NestJS, ownership modul, use case, invariant, acceptance, transaction/dependency, kesiapan/penyelesaian modul, schema gap, sequencing dan workplan append-only | D6 SystemArchitecture.md, BackendUseCases.md, ModuleContracts.md, DataTraceability.md; D3 TransactionRules.md/DomainModel.md; D4 DatabaseDesign.md/DataDictionary.md; D5 API contracts; D8 security; D10 TestingStrategy.md §§17–18; T ImplementationProgress.md | Blueprint implementasi lama dipecah menurut jenis otoritas. Struktur dan dependency berada di SystemArchitecture; capability/use case pada BackendUseCases; orchestration, port, lock/event dan failure contract pada ModuleContracts; data/permission traceability pada DataTraceability; acceptance/readiness pada D10; status implementasi pada T. |
| docs/implementation/backend-module-integration-contracts.md (441 baris) | Batas komunikasi, application interface, orchestration checkout/payment/refund/operations/Finance, lock order, Outbox envelope/retry, observability, integration tests, MediaAsset lifecycle | D6 ModuleContracts.md §§1–12; D3 TransactionRules.md; D5 API; D8 SecurityRules.md/MediaAccessRules.md; D9 MediaRuntime.md/CMSRuntime.md/PayoutExceptions.md; D10 TestingStrategy.md | Orchestration lintas modul dan media integration ownership ditemukan pada target ModuleContracts. Lock order/transaction invariants tetap di D3; transport di D5; security di D8; runtime lifecycle di D9; integration acceptance di D10. |
| docs/implementation/backend-use-case-catalog.md (231 baris) | Katalog capability per domain: bootstrap, Identity, CMS, Catalog/Pricing, Scheduling, Booking/Private Trip, Payment/Refund, Operations/Crew, Finance, Outbox/Notification/Audit | D6 BackendUseCases.md §§1–13; D5 API; D8 permission/security; D10 acceptance | Struktur domain dan capability utama dipertahankan; BackendUseCases menjadi katalog use case dan tidak mengulang DTO/route sebagai kontrak transport atau test catalog sebagai acceptance. |

### Rincian perpindahan yang diverifikasi

- D6 SystemArchitecture.md memiliki gaya modular monolith, deployment per instalasi, installation/workload boundary, module ownership/dependency, application surfaces, technology baseline, target code structure, serta batas klaim implementasi/release.
- D6 BackendUseCases.md memuat katalog capability per domain. Spot check Operations OPS-001 dan OPS-007 cocok dengan kebutuhan manifest dan roster; CMS Team Directory, Booking/Payment, Finance, Outbox, dan Audit memiliki kelompok use case masing-masing.
- D6 ModuleContracts.md memuat alur publikasi konten, Open Trip checkout, Private Trip Offer acceptance, Midtrans payment event, cancellation/refund, Operations/Departure History, Finance, lock ordering, Outbox event envelope, retry/error, observability, acceptance ownership, dependency activation, dan MediaAsset lifecycle integration.
- D6 DataTraceability.md dipertahankan sebagai appendix D6 karena memiliki fungsi unik: pemetaan data owner, permission/consumer access, dan traceability lintas domain. Penempatannya pada target folder architecture telah diselaraskan di commit 6f7c1c8505f7ceeb181a1171d959750d7da41903.
- Kriteria readiness, release gate, dependency sequence, dan risk framework bukan lagi salinan pada blueprint backend; pemiliknya D10 §17–§18. Satu-satunya status implementasi/evidence aktual tetap T.
- Materi schema gap pada blueprint lama tidak boleh dipertahankan sebagai daftar blocker paralel. Baseline schema aktual dimiliki D4 dan readiness/status gap dinilai melalui D10/T.
- Bagian workplan lama memuat status PR, SHA, dan path sumber historis. Informasi tersebut adalah provenance/status yang mudah basi; keputusan arsitektur tetap di D6, sedangkan status runtime/PR hanya T.

**Hasil disposition sementara:** ketiga sumber memiliki pemilik target yang teridentifikasi dan tidak memerlukan duplikasi sebagai dokumen induk. Appendix DataTraceability dipertahankan karena memuat fungsi unik; dua sumber katalog/blueprint lama dapat dipertimbangkan untuk dihapus setelah crosswalk keseluruhan dan link/anchor final selesai. Tidak ada file sumber yang dihapus pada pass ini.

**Batas pemeriksaan:** ini merupakan crosswalk arsitektur/backend terhadap tiga sumber yang disebutkan, bukan validasi seluruh dokumen D6/D9, bukan repository-wide link/anchor pass, bukan CI, dan bukan Docs-First sign-off.

## 7.4 Crosswalk sumber D7–D8 — Frontend, Identity, Authorization, dan Security

Empat sumber baseline diperiksa terhadap D7, D8, D5, dan D10. Sumber-sumber ini memuat materi campuran; acceptance, route/DTO, dan security policy tidak boleh dipaksa masuk ke satu parent.

| Sumber baseline | Cakupan sumber | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|---|
| docs/implementation/frontend-integration-specification.md (797 baris) | Checkout Booker/peserta, NIK, Private Trip Offer, pembayaran, Team Directory public/Admin, media SG-008, staff Identity/MFA/RBAC, sitemap/URL/SEO, acceptance frontend | D7 FrontendGuide.md §§1–15; D5 API contracts; D8 SecurityRules.md/AccessControl.md/MediaAccessRules.md; D10 TestingStrategy.md §§5, 8–10, 16, 19 | D7 memuat consumer journey, wire behavior, media UI, Team Directory, staff UX, Crew Roster UX, sitemap, dan acceptance ownership. Route/DTO tetap D5; security policy D8; test IDs dan acceptance matrix D10. |
| docs/implementation/booking-public-checkout-design.md (225 baris) | Booker/participant data, NIK, checkout context/slot, Booker grant, checkout API, payment confirmation, refund/reschedule, transaction/concurrency, schema history | D2 BusinessDecisions.md; D3 DomainModel.md/TransactionRules.md; D4 DatabaseDesign.md/DataDictionary.md; D5 BookingPaymentAPI.md; D7 FrontendGuide.md §§3–5; D8 SecurityRules.md; D10 TestingStrategy.md §§5, 15–17 | Detail checkout dipisahkan menurut owner. D7 hanya consumer behavior; D5 route/DTO; D3 transaksi dan aggregate; D4 physical schema; D8 PII/CSRF/capability; D10 acceptance. Materi schema/migration historis tidak menjadi gap aktif tanpa verifikasi D4 terhadap main. |
| docs/implementation/identity-security-implementation-specification.md (588 baris) | Session/cookie, MFA TOTP/replay, recovery code, step-up, Origin/CORS/CSRF, durable rate limit, key custody, audit, staff lifecycle, password recovery, Owner bootstrap, NIK privacy dan schema reconciliation | D8 SecurityRules.md §§1–15; D8 AccessControl.md; D5 AuthenticationAPI.md; D4 DatabaseDesign.md/DataDictionary.md; D7 FrontendGuide.md §11; D10 TestingStrategy.md §§6–7, 9, 14–15, 19 | Policy, cryptographic/security boundary, permission dan deployment control dimiliki D8; HTTP contract D5; physical facts D4; UX D7; acceptance D10. Materi NIK disatukan di SecurityRules §14, tidak diulang sebagai dokumen security kedua. |
| docs/implementation/backend-authorization-matrix.md (380 baris) | Actor/principal, installation boundary, public capability access, permission catalog, resource scope, delegation, step-up, decision algorithm, negative authorization, Legal Hold/Retention, Media purpose, Finance | D8 AccessControl.md; D8 SecurityRules.md/MediaAccessRules.md; D5 API; D9 MediaRuntime.md/CMSRuntime.md/PayoutExceptions.md; D10 TestingStrategy.md | Permission/resource scope dan decision algorithm ada pada AccessControl; session/CSRF/MFA/audit pada SecurityRules; media purpose pada MediaAccessRules; route/consumer contract D5/D9; negative acceptance D10. |

### Detail pemeriksaan frontend, checkout, dan security

- FrontendGuide mencakup checkout context dan slot, Booker/participant form, NIK text-only/no KTP upload, Booker attestation, Open Trip submit, Private Trip Offer acceptance, Midtrans payment journey, error/recovery, Team Directory public/Admin, CMS/Media UI, staff Identity/MFA/RBAC, CrewProfile/Departure Roster, dan sitemap/URL/SEO.
- D7 secara eksplisit memisahkan consumer behavior dari otoritas API/security dan menempatkan acceptance ownership pada D10. D10 §19 memuat acceptance frontend SG-001, Team Directory, SG-008, Admin Identity, CrewProfile/Roster, dan sitemap.
- SecurityRules memuat session/MFA_PENDING, TOTP anti-replay, recovery code, step-up, Origin/CSRF, durable rate limit, key custody, audit/redaction, staff lifecycle, password recovery/change, First Owner bootstrap, serta perlindungan NIK dan larangan upload KTP NUN V1.
- AccessControl memuat actor, installation/workload boundary, capability Booking/Private Trip, permission catalog, delegation, step-up matrix, decision algorithm, negative authorization dan resource scope.
- MediaAccessRules tetap appendix D8 karena purpose isolation dan akses media memiliki kontrak khusus yang tidak tepat digabung ke parent Identity/Security atau D9 runtime.
- D5 AuthenticationAPI.md menjaga route, response, CSRF synchronizer token, dan route coverage sebagai kontrak transport; D8 tetap pemilik policy dan D10 pemilik acceptance.
- Materi schema identity/roster dalam sumber identity lama tidak menjadi otoritas schema kedua; physical state dan migration status berada pada D4.

**Hasil disposition sementara:** keempat sumber memiliki pemilik target yang jelas. MediaAccessRules dipertahankan sebagai appendix karena kontrak purpose/access media bersifat khusus. Sumber frontend/checkout/identity/authorization dapat dipertimbangkan untuk dihapus setelah crosswalk keseluruhan dan final link/anchor validation; tidak ada penghapusan dilakukan pada pass ini.

**Batas pemeriksaan:** ini bukan pemeriksaan lengkap seluruh route, permission, schema field, atau acceptance ID satu per satu; bukan repository-wide link/anchor pass, bukan CI, dan bukan Docs-First sign-off.

## 7.5 Crosswalk sumber D9 — Runtime, Provisioning, Backup, Finance, dan Deployment

Delapan sumber baseline diperiksa terhadap target D9 dan owner lintas domain. Operational Readiness berada pada sumber baseline di docs/implementation/operational-readiness-specification.md, bukan pada folder operations.

| Sumber baseline | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|
| docs/implementation/media-runtime-implementation-specification.md (420 baris) | D9 runtime/MediaRuntime.md; D4 DatabaseDesign.md/DataDictionary.md; D5 API; D8 MediaAccessRules.md; D10 TestingStrategy.md | Purpose/visibility, upload intent, pinned object version, scan, attach/claim, public/private delivery, cleanup, Legal Hold dan lock gates terpetakan. Generic Booking/Participant retention dan Finance archive tetap target masa depan, bukan worker V1. |
| docs/implementation/media-runtime-implementation-plan.md (141 baris) | D9 MediaRuntime.md, RuntimeSetup.md, OperationalReadiness.md; D10 acceptance; T status | Rencana eksekusi dan snapshot PR/SHA tidak dipertahankan sebagai kontrak kedua. Detail provisioning/runtime dipindah ke D9; test IDs ke D10; status implementasi ke T. |
| docs/operations/media-runtime-provisioning.md (198 baris) | D9 RuntimeSetup.md; D9 MediaRuntime.md; D8 AccessControl.md; D10 | Lima koneksi DB worker/request, role boundary, direct upload, preview/public delivery, ClamAV, safe variants, Outbox worker dan fail-closed tetap tercakup. Default worker diverifikasi pada target RuntimeSetup. |
| docs/implementation/cms-runtime-implementation-specification.md (553 baris) | D9 CMSRuntime.md; D5 CMSCatalogAPI.md; D7 FrontendGuide.md; D8 SecurityRules.md/MediaAccessRules.md; D4; D10 | Fixed template, Page vs Catalog boundary, TeamMemberProfile, revision/publish transaction, SiteConfiguration, media association, public/preview cache, Outbox/audit dan exclusions dipertahankan menurut owner. |
| docs/implementation/refund-payout-exception-runtime-specification.md (88 baris) | D9 PayoutExceptions.md; D5 OperationsFinanceAPI.md/BookingPaymentAPI.md; D3; D4; D8; D10 | Exception lifecycle, payout attempt state, proof upload/read melalui shared Media Runtime, permission/step-up/CSRF, dan acceptance owner tetap jelas. Tidak ada adapter storage khusus Refund. |
| docs/operations/backup-and-recovery-v1.md (166 baris) | D9 BackupRecovery.md; D10 TestingStrategy.md; T | Recovery set, encryption, manifest, verification, manual local CLI, controlled restore/quarantine, post-restore security/provider reconciliation, dan batas tanpa independent journal dipertahankan. Automatic schedule, off-site, PITR dan restore drill tidak diklaim tersedia hanya karena target requirement tertulis. |
| docs/operations/finance-reconciliation-importer.md (78 baris) | D9 FinanceImporter.md; D4; D8; D10 | Dedicated login finance_reconciliation_importer, session_user trigger boundary, 1–1000 rows, normalized input, per-row transaction, idempotency dan audit tercakup. Tidak mengklaim bank/provider parser atau HTTP endpoint. |
| docs/implementation/operational-readiness-specification.md (362 baris) | D9 OperationalReadiness.md; D9 RuntimeSetup/BackupRecovery/MediaRuntime/BookingRuntime; D8; D10; T | Topologi, environment/secret, DB credentials, migration/release, health, workers, provider callback, storage, observability, backup/restore, incident/runbook dan production gates dipertahankan. Detail kontrak khusus dirujuk ke appendices D9, acceptance ke D10, status/evidence ke T. |

### Detail pemeriksaan runtime, provisioning, dan operations

- MediaRuntime.md mempertahankan lifecycle media dan kontrak cleanup, asset deletion latch, RetentionSubject/Assignment, Legal Hold, Finance archive boundary, serta gerbang aktivasi. RuntimeSetup.md memegang identitas DB/privilege dan nilai default worker; OperationalReadiness.md tidak mengulang konfigurasi worker per detail.
- Default Media Runtime yang dicatat pada RuntimeSetup adalah source-derived: MediaScanWorker batch 10/lease 45 detik, MediaVariantWorker batch 5/lease 90 detik, MediaCleanupWorker batch 3/lease 120 detik, maksimum 8 attempts; ClamAV default 127.0.0.1:3310 dengan timeout 30 detik. Nilai tersebut tidak boleh dicampur dengan generic Outbox retry default.
- CMSRuntime.md memisahkan CMS Page, SiteConfiguration, TeamMemberProfile, dan Catalog TravelProduct; revision/publish transaction serta media integration berada pada runtime owner. D7 memiliki consumer/UI, D5 memiliki transport, D8 memiliki permission/purpose.
- PayoutExceptions.md mempertahankan satu RefundPayout canonical per Refund. RefundPayoutException VERIFIED adalah exceptional cash-out evidence yang terpisah, bukan payout canonical kedua; proof tetap memakai shared Media Runtime.
- BackupRecovery.md membedakan kontrak target backup terjadwal/off-site dan restore drill dari kemampuan CLI lokal create/verify yang sudah didefinisikan. Tidak ada klaim automatic backup, off-site replication, PITR, atau restore drill telah berjalan.
- FinanceImporter.md membatasi importer pada command, dedicated workload login, normalized statement input dan source binding. Tidak ada parser bank/provider, dry-run, atau Admin HTTP endpoint yang boleh disimpulkan.
- OperationalReadiness.md menjadi parent deployment/runbook dan menunjuk D9 appendices untuk kontrak spesifik. D10 memiliki quality/acceptance/release gate; T satu-satunya sumber status aktual.
- Booking expiry source boundary tetap D9 BookingRuntime.md: provider_expires_at berdasarkan provider expiry terverifikasi; H-3 adalah deadline bisnis D2. Legacy valid_until tidak dipulihkan sebagai fixed 15-minute Midtrans TTL.

**Hasil disposition sementara:** seluruh delapan sumber memiliki pemilik target. MediaRuntime, CMSRuntime, PayoutExceptions, BackupRecovery, FinanceImporter, RuntimeSetup dan OperationalReadiness tetap dokumen kanonis/appendix sesuai fungsi; media-runtime-implementation-plan dapat dihapus setelah crosswalk dan link/anchor final karena isinya merupakan urutan/status eksekusi yang sudah dimiliki D9/D10/T. Tidak ada sumber dihapus pada pass ini.

**Batas pemeriksaan:** ini bukan verifikasi setiap environment variable, route, worker, migration, dan runtime line-by-line; bukan repository-wide link/anchor pass, bukan CI, dan bukan Docs-First sign-off.

## 7.6 Crosswalk sumber D3–D4 — Domain, Transaksi, Data Dictionary, dan DDL

Sembilan sumber baseline diperiksa terhadap D3, D4, D6 DataTraceability, D2 keputusan bisnis, serta D10 acceptance. Rincian fisik schema tetap dibedakan dari makna domain dan aturan transaksi.

| Sumber baseline | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|
| docs/domain/domain-model-and-data-ownership.md (663 baris) | D3 DomainModel.md; D4 DataDictionary.md/DatabaseDesign.md; D5 API; D6 DataTraceability.md; D8 security ownership | Aggregate, entity, relationship, owner domain, state lifecycle, serta konsekuensi keputusan bisnis dipertahankan pada D3. Field fisik dan constraint dipindahkan ke D4; route/permission/consumer traceability tetap pada owner terkait. |
| docs/domain/transaction-specifications.md (779 baris) | D3 TransactionRules.md; D3 DomainModel.md; D4 DatabaseDesign.md; D5 API; D6 ModuleContracts.md; D9 BookingRuntime.md/MediaRuntime.md; D10 TestingStrategy.md | Isolation/lock order, idempotency, transaction boundaries, rollback, Booking/Private Trip, payment, refund, reschedule, manifest, expiry, Outbox, Finance dan media destructive boundary tetap terpetakan. Detail provider/runtime bukan otoritas D3. |
| docs/domain/postgresql-data-dictionary.md (613 baris) | D4 DataDictionary.md; D4 DatabaseDesign.md; D3 untuk makna aggregate; D9 untuk runtime | Physical table/column/type/default/FK/index/constraint dan status baseline vs target extension dikonsolidasikan ke DataDictionary dan DDL parent D4. |
| docs/domain/postgresql-ddl-design.md (772 baris) | D4 DatabaseDesign.md; D4 DataDictionary.md; D3 TransactionRules.md; D10 | DDL contract, type, FK, index, CHECK, immutable/audit, migration order dan batas Prisma/SQL tetap di D4; transaction semantics tetap D3; test/acceptance di D10. |
| docs/domain/postgresql-logical-schema.md (677 baris) | D3 DomainModel.md/TransactionRules.md; D4 DataDictionary.md/DatabaseDesign.md | Logical entity relationship dan invariant dipisah dari physical DDL. Materi transaksi/locking tidak dipertahankan sebagai salinan skema logis. |
| docs/implementation/backend-data-traceability.md (235 baris) | D6 DataTraceability.md; D5 API; D8 AccessControl.md; D10 | Permission/data-owner matrix dan consumer access dipertahankan pada appendix D6 DataTraceability; route dan API consumer tetap D5, policy D8, acceptance D10. |
| docs/implementation/schema-design-reconciliation-identity-and-roster.md (143 baris) | D3 DomainModel.md; D4 DataDictionary.md/DatabaseDesign.md; D2 BusinessDecisions.md; D5 OperationsFinanceAPI.md; D8 SecurityRules.md; D10 | Identity-neutral Core vs NUN policy, NIK-only/no KTP upload, registered address field, roster persistence, CrewAssignment separation, Booker name integrity dan evidence status dipindah ke owner domain. |
| docs/implementation/schema-gap-resolution-blueprint.md (401 baris) | D2 BusinessDecisions.md; D3 DomainModel.md/TransactionRules.md; D4 DataDictionary.md/DatabaseDesign.md; D5 API; D8; D9; D10 | SG-001/003/004/005/006/008 decision and implementation history dipisahkan: keputusan bisnis D2, domain/transaksi D3, schema baseline D4, API D5, security D8, runtime D9, acceptance/readiness D10. Status aktual tidak lagi hidup di blueprint. |
| docs/business/nun-schema-gap-decision-brief.md (75 baris) | D2 BusinessDecisions.md §§2.4/2.10/2.11; D3; D4; D5; D6; D8; D10 | Keputusan WNI-only, usia minimum 17, gender, no KTP upload, PRE_TRIP manual, manifest dan roster tetap berada pada register keputusan serta spesifikasi pemilik. Tidak ada keputusan teknis yang perlu ditanyakan ulang kepada NUN. |

### Rincian ownership dan gap yang diperiksa

- D3 DomainModel.md menyimpan aggregate/relationship serta lifecycle konseptual, termasuk BookingParticipant, PaymentObligation agregat Booking, participant allocation, CrewProfile, DepartureCrewRosterEntry, CrewAssignment yang deferred, TeamMemberProfile, MediaAsset dan retention/Legal Hold boundary.
- D3 TransactionRules.md memiliki canonical lock order, transaction/command-port boundary, idempotency, rollback, Open/Private Trip, capacity, Midtrans recognition, participant collectible balance, refund, reschedule, manifest/Departure History, expiry, Outbox, Finance reconciliation dan destructive MediaAsset operation.
- D4 DataDictionary.md menyajikan physical schema yang ada pada baseline secara terpisah dari target extensions. D4 DatabaseDesign.md menjadi pemilik DDL, migration sequencing, SQL constraints/indexes, dan Prisma-vs-SQL boundary.
- Legacy TemporaryRestrictedUpload/KTP_FRONT tidak boleh muncul kembali sebagai kebutuhan checkout NUN. Target D4 mencatat legacy/history secara eksplisit dan D8/D7 menegaskan tidak ada KTP upload pada NUN V1.
- Identity-policy abstraction lintas instalasi adalah target masa depan, bukan schema yang telah tersedia pada main dan bukan pengunci NUN V1. D2 tetap menetapkan WNI-only + NIK 16 digit + minimum age 17 sebagai application policy NUN.
- Retention Booking/Participant dan Finance evidence archive adalah target additive masa depan. NUN V1 retention aktif dibatasi pada MediaAsset sesuai baseline dan keputusan yang telah disepakati; D4 tidak boleh menyajikan target DDL sebagai migration yang sudah ada.
- SG-004 roster persistence sudah tercermin pada D4, sedangkan CrewAssignment aktual tetap terpisah dan tidak diaktifkan pada NUN V1.
- backend-data-traceability.md tidak hilang; appendix DataTraceability.md dipertahankan dan kini tercantum pada struktur folder D6.
- Blueprint schema lama berisi status migration/PR historis dan sequencing yang sudah basi. Status schema saat ini harus diverifikasi dari main dan dicatat pada D4/T; tidak disalin sebagai status aktif di D3.

**Hasil disposition sementara:** sembilan sumber memiliki target owner. DataTraceability.md dipertahankan sebagai appendix D6 karena fungsi traceability-nya unik. D3/D4 canonical parents dipertahankan; source schema/domain lama dapat dipertimbangkan untuk dihapus setelah seluruh 59 crosswalk selesai dan link/anchor final tervalidasi. Tidak ada file dihapus pada pass ini.

**Batas pemeriksaan:** ini merupakan crosswalk ownership dan struktur utama, bukan audit setiap kolom/constraint pada seluruh 120 model, bukan full migration parity verification, bukan repository-wide link/anchor pass, bukan CI, dan bukan Docs-First sign-off.

## 7.7 Crosswalk sumber D10 dan T — Testing, Readiness, Schema Status, dan Workplan

Lima sumber baseline dibandingkan dengan D10, D4, D6, D9, dan tracker T. Pemisahan utama: D10 memiliki desain acceptance dan release gate; T memiliki status/evidence implementasi aktual; D4 memiliki baseline/target schema facts.

| Sumber baseline | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|
| docs/implementation/backend-testing-specification.md (1.731 baris) | D10 TestingStrategy.md §§1–19; D5 API; D8 security; D9 runtime; D7 frontend | Test layers, PostgreSQL/integration, concurrency, SG-001/003/004/008, Identity, audit, CMS/Catalog, Booking/Payment, Operations, Finance, backup, retention boundaries, traceability, frontend acceptance dan release gate tersusun ulang ke D10. ID test strict terbaru sebelumnya diverifikasi 903 unique IDs; acceptance design bukan bukti CI/runtime lulus. |
| docs/implementation/implementation-readiness-matrix.md (335 baris) | D10 TestingStrategy.md §§17–18; D4 schema baseline; T ImplementationProgress.md | Readiness criteria, dependency, risk, release gate dan Docs-First approval menjadi D10; status schema aktual dibuktikan D4; progress workstream/evidence saat ini menjadi T. Snapshot PR/SHA/status historis tidak boleh dianggap status aktif. |
| docs/implementation/implementation-readiness-planning.md (487 baris) | D10 §§17–18; D6 SystemArchitecture.md/BackendUseCases.md; D9 OperationalReadiness.md; T | Area readiness, dependency/critical path, risk dan tahap approval dipetakan ke D10; architecture/module order ke D6; deployment prerequisites ke D9; progress/evidence ke T. Tahapan konsolidasi dokumentasi historis tidak dipertahankan sebagai workplan implementasi. |
| docs/domain/schema-implementation-status-and-readiness.md (940 baris) | D4 DatabaseDesign.md/DataDictionary.md; D10 §§17–18; T; D9 untuk environment gates | Physical schema/migration provenance dan baseline-vs-target berada di D4; acceptance/readiness dan release risk di D10; exact branch/PR/CI/environment status di T. Konten historis yang mengulang blueprint/schema crosswalk tidak menjadi parent tambahan. |
| docs/implementation/v1-implementation-workplan.md (101 baris) | D6 SystemArchitecture.md/BackendUseCases.md; D10 §18; T | Prinsip modular implementation dan dependency arsitektur dipindahkan ke D6; dependency/release critical path di D10; status workstream di T. Snapshot status PR/schema dan tautan sumber lama tidak dipertahankan sebagai workplan aktif kedua. |

### Detail pemeriksaan governance, tracker, dan referensi

- TestingStrategy.md mengelompokkan acceptance menjadi 19 bagian: otoritas dan lapisan test, ID/traceability, PostgreSQL, concurrency, Identity/security, data/audit, CMS/Catalog/Media, Booking/Payment/Scheduling, Operations/History, release quality, Finance dan keputusan bisnis, traceability, release readiness, serta frontend acceptance.
- Materi acceptance yang dahulu tersebar sebagai append-only SG/final-sweep sections telah dipetakan ke suite D10 berdasarkan domain dan layer. Test ID tidak boleh diduplikasi di parent D1–D9.
- D10 §17 memiliki document-owner map dan requirement-to-test traceability; §18 memiliki release readiness, dependency, risk, scope exclusion, dan Docs-First approval. Ini bukan status implementasi.
- D4 DataDictionary.md §16–17 membedakan schema baseline dari target extension; DatabaseDesign.md §§9–14 memegang batas verifikasi, migration/deployment safety, target DDL, dan execution plan yang memang masih future target.
- ImplementationProgress.md adalah satu tracker T yang mencatat baseline evidence, status workstream, dependency, gate implementasi/production, dan format evidence. Jangan memelihara status implementasi kedua di D4/D10 atau appendix.
- Sumber readiness lama memuat baseline count, branch SHA, PR state, dan schema count yang berubah sepanjang waktu. Angka/status tersebut hanya dipertahankan bila merupakan provenance historis; nilai aktif wajib diverifikasi ulang pada main dan dicatat pada T.
- Sumber schema status lama juga memuat konteks PR #137 dan target Media Runtime. Target D4/D9 membedakan main, PR-only, future target, dan environment evidence; tidak boleh mengubah desain target menjadi klaim sudah diimplementasikan.
- Tidak ada perubahan status kesiapan atau klaim CI yang dibuat hanya dari keberadaan test ID atau dokumen acceptance.

**Hasil disposition sementara:** kelima sumber memiliki target owner. TestingStrategy.md dan ImplementationProgress.md adalah target kanonis; D4/D6/D9 mempertahankan kontrak domain masing-masing. Sumber readiness lama dan schema-status lama dapat dipertimbangkan untuk dihapus setelah seluruh 59 sumber dan anchor/link final diverifikasi; tidak ada sumber dihapus pada pass ini.

**Batas pemeriksaan:** jumlah 903 ID merujuk pada strict inventory sebelumnya yang tercatat dalam audit; hitungan regex spot-check yang tidak menggunakan parser strict tidak menggantikannya. Ini bukan eksekusi CI, bukan verifikasi environment, bukan repository-wide link/anchor pass, dan bukan Docs-First sign-off.

## 7.8 Crosswalk audit-domain sources dan dokumen operasional khusus

Lima audit sumber dan tiga spesifikasi komposit tambahan diperiksa berdasarkan invariant/kontrak yang benar-benar dikandungnya. Laporan audit bukan sumber kebenaran kedua setelah temuan dan keputusan dipindahkan ke parent domain.

| Sumber baseline | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|
| docs/audits/cms-publication-versioning-media-audit.md (95 baris) | D3 DomainModel.md; D4 DataDictionary.md/DatabaseDesign.md; D5 CMSCatalogAPI.md; D8 MediaAccessRules.md; D9 CMSRuntime.md/MediaRuntime.md; D10 TestingStrategy.md | Revision/publication, TeamMemberProfile, MediaAsset purpose/visibility, owner-authorized MakeMediaPublic, latch/version/event, dan acceptance telah terpetakan. Tidak perlu audit report duplikat. |
| docs/audits/departure-trip-execution-lifecycle-audit.md (130 baris) | D2 BusinessRules.md/BusinessDecisions.md; D3 DomainModel.md/TransactionRules.md; D4 DataDictionary.md/DatabaseDesign.md; D5 OperationsFinanceAPI.md; D10 TestingStrategy.md | CapacityAllocation history, manifest, operator cancellation/reschedule, TripExecution, Departure History finalization, checklist/roster snapshot, dan ABORTED boundary memiliki owner. |
| docs/audits/finance-outbox-reconciliation-audit.md (245 baris) | D2 BusinessDecisions.md; D3 TransactionRules.md; D4 DatabaseDesign.md/DataDictionary.md; D5 OperationsFinanceAPI.md/BookingPaymentAPI.md; D8 AccessControl.md; D9 FinanceImporter.md/PayoutExceptions.md/ModuleContracts.md; D10 TestingStrategy.md | Finance source facts, reconciliation/reversal, import provenance, Expense/Adjustment, payout exception, Outbox, report/export, archive future target, authorization, locking dan acceptance dipisah menurut owner. |
| docs/audits/identity-access-audit-trail.md (118 baris) | D3 DomainModel.md; D4 DataDictionary.md; D8 SecurityRules.md/AccessControl.md; D10 TestingStrategy.md | User/RBAC/session/MFA, participant identity reference, Restricted Evidence boundary, AuditEvent, retensi/Legal Hold, dan privacy policy telah ditempatkan pada pemilik domain. |
| docs/audits/private-trip-request-offer-lifecycle-audit.md (84 baris) | D2 BusinessDecisions.md/BusinessRules.md; D3 DomainModel.md/TransactionRules.md; D4 DataDictionary.md; D5 BookingPaymentAPI.md; D9 BookingRuntime.md; D10 TestingStrategy.md | Request/Offer lifecycle, group capacity, accepted-offer uniqueness, public request grant, expiry, close/withdraw, atomicity dan race tests telah terpetakan. |
| docs/implementation/booking-runtime-implementation-specification.md (277 baris) | D9 BookingRuntime.md; D2; D3; D4; D5; D6; D8; D10 | Checkout context/slot, Booker access, participant validation, payment plan, provider expiry, late-payment reconciliation, PII, transaction/failure, observability dan readiness dipisahkan menurut owner. |
| docs/implementation/cms-media-purpose-isolation-design.md (606 baris) | D4 DatabaseDesign.md/DataDictionary.md; D8 MediaAccessRules.md; D9 MediaRuntime.md/RuntimeSetup.md; D5 CMSCatalogAPI.md/OperationsFinanceAPI.md; D10 | Physical purpose enum/association/guard, preflight/backfill, upload/delivery, cleanup, lock/idempotency, Finance proof, dan acceptance tetap pada parent pemilik. Tidak membuat media worker/service tambahan. |
| docs/implementation/departure-crew-roster-specification.md (150 baris) | D2 §2.10; D3 DomainModel.md; D4 DataDictionary.md; D5 OperationsFinanceAPI.md; D6 BackendUseCases.md/ModuleContracts.md; D8 AccessControl.md; D10 | Roster CRUD, CrewProfile eligibility, role label, permission/privacy, Departure History snapshot, no attendance dan no CrewAssignment lifecycle tercakup. |

**Disposition:** audit report lama dapat dihapus setelah link/anchor final karena keputusan dan invariant unik telah dipindahkan ke parent/appendix terkait. Tidak ada laporan audit yang dipertahankan sebagai sumber kebenaran normatif.

## 7.9 Crosswalk sumber arsitektur, quality strategy, dan technology selection

| Sumber baseline | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|
| docs/architecture/backend-system-architecture.md (277 baris) | D6 SystemArchitecture.md; D3 DomainModel.md/TransactionRules.md; D6 BackendUseCases.md/ModuleContracts.md | Modular monolith, deployment-per-client, module ownership, dependency, request/transaction flow, application surfaces, Admin/Finance boundary, dan implementation claim telah dikonsolidasikan ke D6. |
| docs/architecture/deployment-and-data-isolation.md (89 baris) | D6 SystemArchitecture.md; D9 OperationalReadiness.md/RuntimeSetup.md/BackupRecovery.md; D8 SecurityRules.md | Installation isolation dan prinsip deployment berada di D6; environment, secrets, workload, backup/recovery, network/proxy dan runbook berada di D9; security controls di D8. |
| docs/architecture/engineering-quality-strategy.md (91 baris) | D10 TestingStrategy.md §§1–2, §12, §§17–18; T untuk hasil aktual | Quality principle, test layers, CI/release gate, PR policy, observability acceptance dan readiness criteria berada di D10; status exact CI/evidence dicatat T. |
| docs/architecture/technology-selection.md (156 baris) | D6 SystemArchitecture.md §7; D9 untuk provisioning/environment | Runtime, TypeScript/NestJS, Rush/PNPM, Prisma/PostgreSQL, REST/OpenAPI, Vitest/Prettier, version pinning dan technology rationale berada di D6. D9 memegang konfigurasi environment/provisioning; T memegang status aktual. |

Verifikasi repository saat crosswalk: exact main SHA 65e13f52b537bfb7b213f3952837963a36d6e938 memiliki rush.json dan konfigurasi PNPM/Rush di common/config/rush. Karena toolchain tersebut memang ada pada main, dokumentasi teknologi tidak boleh menggambarkannya sebagai ide masa depan yang belum tersedia; tetapi keberadaan konfigurasi tetap bukan bukti seluruh command/workflow atau CI quality gate telah berjalan.

## 7.10 Crosswalk sumber governance, tracker, indeks, dan referensi UX

| Sumber baseline | Pemilik target | Hasil pemeriksaan dan disposition |
|---|---|---|
| docs/documentation-audit-register.md (2.001 baris) | D10 TestingStrategy.md §§17–18 untuk traceability/readiness; parent D1–D9 untuk temuan substantif; audit sementara untuk crosswalk/provenance | Audit historis, status sumber, dan checkpoint lama bukan tracker implementasi. Keputusan, invariant, kontrak, serta accepted gap yang masih berlaku dipindahkan ke parent terkait; status implementasi hanya T. |
| docs/implementation/implementation-progress-checklist.md (198 baris) | T ImplementationProgress.md; D10 §§17–18 untuk acceptance dan release gate | Snapshot SHA/PR/CI historis tidak dipertahankan sebagai status aktif. Workstream 01–16, dependency, checkbox, blocker dan evidence fields dipertahankan dalam satu tracker T; acceptance teknis tetap D10. |
| docs/implementation/documentation-consolidation-assessment.md (370 baris) | Audit sementara DocumentationAudit.md dan DocumentationStructure.md; canonical owner pada D1–D10 | Inventory, duplicate/overlap/conflict register, keep/merge/split/move recommendations dan consolidation priority adalah bahan kerja konsolidasi. Tidak ada kebutuhan mempertahankannya sebagai dokumen produk setelah hasil crosswalk dipindahkan. |
| docs/implementation/target-documentation-architecture.md (2.159 baris) | Audit sementara DocumentationStructure.md; docs/README.md; parent D1–D10/T | Target folder, canonical source matrix, naming/governance, preservation mapping, dan execution crosswalk telah diterjemahkan ke struktur aktual, indeks, dan crosswalk. Dokumen target lama bukan parent permanen. |
| docs/audits/README.md | docs/README.md | Navigasi audit lama digantikan indeks D1–D10/T; audit report tidak lagi memiliki folder/indeks tersendiri. |
| docs/domain/README.md | docs/README.md | Indeks domain/schema lama digantikan peta D3/D4 di docs/README.md. |
| docs/implementation/README.md | docs/README.md | Indeks implementation lama digantikan peta D6/D9/D10 dan T di docs/README.md. |
| docs/reference-research/tiga-dewa-adventure-analysis.md (132 baris) | D1 ProductOverview.md §3.3/§5/§9; D7 FrontendGuide.md §§6/13 | Hanya pola UX/navigasi/katalog yang relevan dapat menjadi referensi. Konten, copy, identitas merek, paket, destinasi, dan kebijakan NUN tetap milik NUN dan CMS; rental/merchandise/transportasi mandiri tetap di luar V1. |
| README.md | Root README.md | Ringkasan proyek, prinsip Modular Monolith, database-per-client, repository frontend terpisah, teknologi, serta langkah local development diperbarui. Tidak boleh memuat progress dashboard atau status PR yang stale. |
| docs/README.md | docs/README.md | Peta canonical D1–D10/T, dokumen parent/appendix, dan hierarchy sumber kebenaran telah disusun ulang. |
| docs/domain/README.md, docs/audits/README.md, docs/implementation/README.md | docs/README.md | Ketiga indeks lama tidak dibutuhkan setelah seluruh link masuk diarahkan ke satu indeks canonical. |

**Disposition governance:** DocumentationAudit.md dan DocumentationStructure.md adalah dua artefak audit sementara; keduanya bukan bagian permanen dari D1–D10/T. documentation-consolidation-assessment.md, target-documentation-architecture.md, documentation-audit-register.md, audit reports, dan indeks lama dapat dibersihkan setelah crosswalk, preservation check, serta link/anchor validation final lulus. Sumber lama tidak dihapus pada pass ini.

**Batas pemeriksaan:** pemetaan di atas menyelesaikan owner-level disposition untuk kelompok yang disebut, tetapi belum membuktikan semua heading, internal anchor, link masuk, dan konten unik pada 59 entri sudah diverifikasi satu per satu. Final repository-wide validation masih wajib.

## 7.11 Hasil link, anchor, dan heading sweep — 18 Desember 2026

Pemeriksaan dilakukan terhadap 34 file Markdown pada tree branch, dengan fenced code block dikeluarkan dari pemindaian tautan.

| Pemeriksaan | Hasil |
|---|---:|
| File Markdown pada tree branch | 34 |
| Inline relative Markdown links | 333 |
| Target file relatif yang tidak ditemukan | 0 |
| Link dengan fragment/anchor | 1 |
| Fragment yang tidak cocok dengan heading target | 0 |
| Reference-style link definitions | 0 |
| HTML href lokal | 0 |
| Duplicate heading slug setelah koreksi | 0 |

Satu fragment yang ditemukan adalah tautan self-reference ke heading “14. Perlindungan NIK dan identitas peserta NUN V1” di SecurityRules.md; slug yang dirujuk cocok dengan heading. Pemeriksaan duplicate heading menemukan tiga heading identik “Hasil pemeriksaan detail” di artefak audit ini; ketiganya telah diberi nama yang spesifik agar tidak menghasilkan anchor suffix yang bergantung pada urutan.

**Batas pemeriksaan:** hasil ini memvalidasi target file dan fragment pada inline Markdown links yang dipindai serta mendeteksi reference definition/HTML href sederhana. Ini bukan pengganti Markdown renderer/linter penuh, tidak memvalidasi URL eksternal, dan tidak menjalankan CI. Perubahan heading setelah pemeriksaan link tidak mengubah target tautan; link/anchor final tetap perlu masuk final diff review.
