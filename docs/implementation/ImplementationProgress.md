# Progress Implementasi NUN ADVENTURE V1

Dokumen ini adalah satu-satunya tracker progres implementasi. Requirement, keputusan, invariant, kontrak, dan acceptance dimiliki 10 dokumen induk; dokumen ini hanya mencatat progres, dependency, PR/commit, hasil pemeriksaan, evidence aktual, dan blocker.

## 1. Aturan pencatatan

- Satu baris untuk setiap workstream; pecah menjadi PR yang dapat ditinjau bila implementasi diotorisasi.
- Status harus membedakan source yang tersedia di `main`, target design, pekerjaan yang belum dimulai, dan bukti environment/deployment.
- `AVAILABLE ON MAIN` hanya membuktikan artefak tersedia pada source, bukan seluruh use case selesai atau sudah dideploy.
- `TARGET DESIGN` berarti kontrak/desain tersedia, tetapi runtime atau persistence yang dibutuhkan belum terbukti.
- `NOT VERIFIED` berarti source, repository, atau environment belum diperiksa. `NOT STARTED` berarti belum ada evidence pekerjaan selesai.
- Setiap evidence mencantumkan tanggal, exact SHA atau PR, test/check, environment, hasil, dan reviewer bila relevan. Jangan menandai selesai hanya dari model, migration source, dokumen, atau workflow CI.
- Perubahan keputusan atau acceptance tidak dicatat sebagai perubahan status; perubahan tersebut harus lebih dulu disetujui dan diperbarui pada dokumen pemilik domain.
- `ImplementationProgress.md` tidak memberi izin implementasi, perubahan scope, atau production release.

## 2. Baseline evidence

| Evidence | Snapshot terverifikasi | Batas klaim |
|---|---|---|
| Backend `main` | Audit Pricing terbaru menggunakan SHA `eff9818a12695bb6a30c979328026c48ab617d81`; PR #159 dan perubahan setelahnya sudah menjadi bagian baseline. CI #3665 SUCCESS pada exact main SHA menurut evidence PR #162. | Source dan CI membuktikan baseline repository; tidak membuktikan populated-client DB preflight, staging/production, restore drill, provider onboarding, browser acceptance, atau seluruh workflow V1. |
| Dokumentasi | PR #139, #153, #154, #155 dan perubahan dokumentasi terkait telah merged. Audit pricing 2026-12-20 menemukan kontradiksi full-price override vs biaya Meeting Point tambahan serta belum tegasnya optionality Add-on. | Koreksi kontrak dan audit source diajukan pada PR #164; belum menjadi main sampai PR ditinjau dan di-merge. |
| Frontend `apps/web` dalam monorepo | Terintegrasi melalui PR #159; PR head `9d04d6e1ed5b3c03ecfbc8c79a788bb3e75e8902`; CI #3646 SUCCESS dan post-merge CI #3649 SUCCESS pada main `cdfdb977f95877a60ef7057676e35149b19742aa`. | Public FAQ/Policy dan CMS FAQ/Policy editor sudah memakai CMS API. Destination/Package repositories masih empty-state adapter; halaman Booking belum menjalankan checkout; order lookup masih demo; sebagian dashboard masih preview. Browser acceptance dan deployment belum dibuktikan. |

## 2.1. Current-state correction — 2026-12-20

The historical entries below retain their original checkpoint context. They must not be interpreted as the current repository state when they predate PR #159.

- Current baseline is main SHA `cdfdb977f95877a60ef7057676e35149b19742aa`; PR #159 is MERGED, not Draft/Open. Post-merge CI #3649 succeeded on that exact main SHA.
- SiteConfiguration runtime and CMS Admin UI are available on main. Remaining Workstream 04 gaps are acceptance/environment evidence and the security correction recorded in Workstream 03—not missing SiteConfiguration source implementation.
- PR #160 remains an open Draft. Its first CI #3650 failed at TypeScript compilation; fix commit `b9d8d082fefa0a8285b4127228e01b1833861a8a` omits undefined optional query properties. The corrected head `b9d8d082fefa0a8285b4127228e01b1833861a8a` passed CI #3651 SUCCESS.
- DatabaseSchema.md and APIContracts.md now agree that `PackageMeetingPointPrice.amount` is the additive per-participant Meeting Point fee. `DepartureMeetingPoint.price_adjustment` is legacy and is not a second V1 pricing input; schema cleanup/reconciliation remains pending.
- The audit security fixes for SiteConfiguration publish/unpublish step-up and CrewProfile private-contact no-store are on fix/audit-security-docs and are not merged or CI-verified yet.
## 3. Tracker workstream

Kolom checkbox menandai pekerjaan implementasi yang belum memiliki evidence selesai. Tanggal verifikasi diisi hanya saat pemeriksaan benar-benar dilakukan.

| ID / workstream | Status baseline | Depends on | Checklist pekerjaan | PR / SHA | Test dan evidence aktual | Blocker | Tanggal verifikasi |
|---|---|---|---|---|---|---|---|
| **01 — Repository & Delivery Foundation** | READY WITH CONDITIONS | — | [x] Baseline `main` dan toolchain diperiksa; [ ] clean local workspace/working tree diverifikasi sebelum implementasi lokal; [ ] checks kandidat SHA lulus | main pada verifikasi 2026-12-18: `af16bd87296b520a6662d0855b566d08785275b3` | CI backend #50376800284 SUCCESS pada exact `main` SHA; Rush/toolchain dan pipeline repository berjalan. | Clean working tree lokal dan isolasi perubahan lokal belum dapat dibuktikan dari GitHub. | 2026-12-18 |
| **02 — Database & Migration Safety** | READY WITH CONDITIONS | 01; dependency schema tiap modul | [x] Clean migration/catalog assertions pada CI; [ ] populated-client preflight per client; [ ] rollback/recovery review | main pada verifikasi 2026-12-18: `af16bd87296b520a6662d0855b566d08785275b3` | 120 Prisma models; 39 migration directories. CI #50376800284 pada PostgreSQL 18.7 SUCCESS: migration/catalog assertions, domain behavior, Finance Importer, dan encrypted backup runtime. | Belum ada evidence populated DB tiap client, migration rehearsal pada data klien, off-site backup, atau restore drill. | 2026-12-18 |
| **03 — Identity, Access & Security** | PARTIALLY READY — SECURITY DEFECTS UNDER FIX | 01–02 | [x] Session/MFA/CSRF/origin primitives; [x] permissions guard and step-up primitives; [ ] complete route-to-permission negative acceptance; [ ] trusted proxy/key custody/recovery evidence; [ ] verify every PII response cache policy | Existing PRs #29, #131, #137, #142, #143; audit fix branch `fix/audit-security-docs` (not merged) | Audit found SiteConfiguration publish/unpublish on main had CSRF and permission but lacked fresh same-session TOTP step-up; CrewProfile private-contact lacked `Cache-Control: no-store`. Fixes and controller metadata tests were committed on audit branch; CI not yet verified. | Full route coverage, key custody, trusted proxy, staff lifecycle/revoke-all, capability-bound public access and environment recovery remain unverified. | 2026-12-20 |
| **04 — CMS & Media Runtime** | IMPLEMENTED ON MAIN — ACCEPTANCE PARTIAL | 01–03 | [x] Media local runtime/scan/variants/delivery/cleanup; [x] CMS Page and fixed templates; [x] Team Directory Admin/Public; [x] Navigation/FAQ/Gallery source APIs; [x] SiteConfiguration fixed registry, draft/preview/publish/unpublish/public read; [x] explicit starter provisioning; [x] CMS Admin FAQ/Policy editor integrated; [ ] route-level negative authorization tests; [ ] fresh step-up fix for SiteConfiguration publish/unpublish merged and CI-verified; [ ] browser/staging/populated-client evidence | PR #137, #144, #147, #149, #153–#159; PR #159 merge commit `cdfdb977f95877a60ef7057676e35149b19742aa`; PR #159 CI #3646 SUCCESS on exact head `9d04d6e1ed5b3c03ecfbc8c79a788bb3e75e8902`; post-merge CI #3649 SUCCESS on exact main SHA | Main now contains SiteConfiguration registry, source capture/draft revision, preview, publication workflow, published-only public projection, transactional one-time provisioning and CMS Admin UI. FAQ and policy frontend consume CMS public APIs. Source/CI do not prove Owner bootstrap, provisioning on client deployment, legal publication, browser acceptance, or staging lifecycle. Audit found SiteConfiguration publish/unpublish missing step-up on current main; fix is on unmerged audit branch. | Negative permission tests, browser acceptance, legal placeholders `[Tanggal publikasi]`, `[Nomor resmi]`, `[Email resmi]`, populated client/Legal Hold preflight, VPS deployment, staging E2E, backup/restore drill. | 2026-12-20 |
| **05 — Catalog & Pricing** | IN PROGRESS — PR #160 OPEN/DRAFT | 01–04 | [x] Destination/ExperienceCategory Admin source API slice implemented on PR branch; [ ] CI green after TypeScript fix; [ ] role-permission grants verified; [ ] TravelProduct revision lifecycle; [ ] content registry/snapshot/media association/public publication; [ ] PricePackage/MeetingPoint/AddOn CRUD and quote calculator after contract/schema reconciliation; [ ] snapshot/authorization/concurrency tests | PR #160 `feat/catalog-destination-api`; original head `668cbdd6e22d832d03e0941658c3735f5860f464`; fix commit `b9d8d082fefa0a8285b4127228e01b1833861a8a` | Initial CI #3650 failed on `exactOptionalPropertyTypes` for optional query filters in `catalog-source.controller.ts`; conditional property spreads were pushed as a correction. CI #3651 SUCCESS on exact corrected head `b9d8d082fefa0a8285b4127228e01b1833861a8a` (lint, build, typecheck, all Rush tests, Prisma/PostgreSQL migrations and domain assertions). No new migration grant for Catalog permissions in PR #160; role mapping remains unverified. | Pricing remains blocked: Add-on pricing unit and quantity rules are now approved; remaining Pricing blockers are the package/Departure Add-on eligibility schema, legacy Meeting Point amount backfill/NOT NULL migration, and `DepartureMeetingPoint.priceAdjustment` legacy cleanup/reconciliation. DB supports signed numeric storage, but non-zero adjustment must fail closed until the per-participant/per-Booking basis and sign rules are approved. Do not implement quote calculation by guessing. | 2026-12-20 |
| **06 — Meeting Point & Itinerary** | NOT READY | 02, 05 | [ ] Configuration dan compatibility; [ ] Booking snapshot tests | — | Target design/contract saja. | Source of truth dan compatibility contract harus selaras dengan Catalog. | — |
| **07 — Departure & Capacity** | NOT READY | 02, 05–06 | [ ] Atomic availability/hold/allocation/release; [ ] expiry, locking, concurrency tests | — | Sebagian persistence scheduling/CapacityAllocation tersedia pada `main`; atomic runtime flow belum lengkap. | Transaction/lock order dan capacity owner; expiry provider memakai callback + Get Status Admin reconciliation tanpa worker khusus V1; migration preflight tiap client. | — |
| **08 — Booking & Participant** | NOT READY | 01–03, 05–07 | [ ] Anonymous checkout end-to-end; [ ] participant/PII security; [ ] allocation dan rollback tests | — | Sebagian persistence checkout, grant, participant lifecycle, dan allocation-ledger dependencies tersedia pada `main`; checkout runtime lengkap belum terbukti. | Catalog/Departure API, key custody/encryption config, policy snapshot, H-3 participant forfeiture processor (bounded in-process job), dan populated legacy-data preflight. | — |
| **09 — Payment & Midtrans** | NOT READY | 02–03, 08 | [ ] Midtrans adapter/callback/Get Status; [ ] signature/replay/idempotency tests; [ ] sandbox evidence | — | PaymentObligation/persistence dan sebagian exception lifecycle tersedia; Midtrans adapter/orchestration belum menjadi runtime lengkap. | Merchant onboarding/credentials/webhook, provider expiry verification untuk instruksi awal dan BALANCE, booking contract, dan sandbox evidence. | — |
| **10 — Refund, Payout & Finance** | PARTIALLY READY | 02, 04, 08–09 | [x] FinanceAdjustment/ExpenseVoid, PaymentException, RefundPayoutException, typed Finance reconciliation/import tersedia; [ ] refund calculator/policy snapshot; [ ] payout orchestration/provider evidence; [ ] Finance UI/export | PR #128/#129, #123, #133, #136; main `af16bd87296b520a6662d0855b566d08785275b3` | M3E Expense Void, M3F FinanceAdjustment, M3B PaymentException, M3B2 RefundPayoutException, M3C typed Finance reconciliation/importer tersedia pada main; CI #50376800284 SUCCESS pada exact main SHA. | Midtrans adapter/orchestration; refund calculator dan immutable policy snapshot; full payout workflow/provider evidence; Finance UI/export; RETURN_FUNDS proof dan Expense attachment end-to-end; bukti merchant/provider. | 2026-12-18 |
| **11 — Private Trip** | NOT READY | 03, 05–08 | [ ] Request/Offer lifecycle; [ ] grant revocation/expiry/close race tests; [ ] Booking conversion evidence | — | Request access-grant persistence tersedia menurut baseline schema; route/offer runtime lengkap belum diverifikasi. | Pricing, availability, Booking ports, dan grant-cookie security contract. | — |
| **12 — Public Website & Checkout** | PARTIALLY IMPLEMENTED — CMS CONTENT INTEGRATED; CATALOG/CHECKOUT NOT READY | 04–09; 11 bila masuk scope | [x] FAQ/Policy CMS public integration; [x] FAQ links to `/refund`; [ ] dynamic Destination/TravelProduct public projection; [ ] booking/checkout API integration; [ ] browser E2E, accessibility, SEO and legal publication acceptance | PR #159 merged; main `cdfdb977f95877a60ef7057676e35149b19742aa`; CI #3646 and post-merge #3649 SUCCESS | Public FAQ combines FAQ Page metadata with published SiteConfiguration FAQ snapshot; Privacy/Terms/Refund pages consume published POLICY CMS pages. Destination/Package API adapters intentionally return empty results; Booking page does not create a Booking; order-reference lookup remains demo. | Catalog public projection, Booking/checkout/payment runtime, legal placeholder confirmation/publication, browser E2E, accessibility and SEO acceptance. | 2026-12-20 |
| **13 — Admin Frontend & Operator UX** | PARTIALLY IMPLEMENTED — CMS UI INTEGRATED; OTHER DOMAINS SCAFFOLD | 03–08, 10 | [x] CMS FAQ/Policy editor at `/dashboard/cms`; [x] CMS page draft/publish/unpublish UI; [ ] verify protected session/MFA/CSRF browser flow; [ ] Destination/ExperienceCategory admin UI; [ ] TravelProduct/Pricing/Booking/Finance operator workflows; [ ] browser E2E/accessibility | PR #159 merged; main `cdfdb977f95877a60ef7057676e35149b19742aa`; CI #3646 and post-merge #3649 SUCCESS | CMS editor uses the integrated admin APIs and gates FAQ editing until SiteConfiguration provisioning exists. Other dashboard sections remain previews/fixtures; no claim that all Admin domains are operational. | Authenticated browser acceptance, role-scoped screens, Catalog and business API workflows, MFA/CSRF interaction, accessibility and operator UAT. | 2026-12-20 |
| **14 — Operations, Crew & Coordination** | PARTIALLY READY | 01–03, 07–08; Admin UI 13 | [x] CrewProfile/CrewRoster CRUD, history snapshot, authorization, CSRF protection dan concurrency evidence tersedia; [ ] Manifest/TripExecution flow sesuai scope V1; [ ] SOP evidence | PR #128/#129, #142; main `af16bd87296b520a6662d0855b566d08785275b3` | M2E CrewProfile/CrewRoster backend dan audit completion gaps telah merged; PR #142 menambahkan CSRF guard pada operasi CrewProfile/CrewRoster. CI main #50376800284 SUCCESS. | Booking runtime sebagai dependency manifest; TripExecution V1 belum lengkap; Admin Crew UI dan SOP/evidence operasional. Jangan membangun ulang roster persistence atau mengaktifkan CrewAssignment. | 2026-12-18 |
| **15 — Cross-module Quality, Security & Observability** | PARTIALLY READY | 01–14 sesuai scope | [ ] Requirement-to-scenario coverage; [ ] integration/security/concurrency checks; [ ] observability evidence | — | Schema Outbox/Notification dan worker email Identity tersedia; generic Outbox consumers lintas domain belum terbukti tersedia. Spesifikasi pengujian dan sebagian CI/runtime controls tersedia; evidence integrasi V1 belum lengkap. | Generic Outbox worker/consumer untuk event Booking/Payment/Finance/Media, lease/retry/dead-letter/replay end-to-end, Notification Admin workflow, implementation candidate, environment, monitoring ownership, dan alert thresholds. Jangan menganggap schema Outbox atau worker email Identity membuktikan seluruh event worker sudah tersedia. | — |
| **16 — Deployment, Recovery & Production Gate** | NOT READY | 01–15 dan otorisasi release | [ ] Per-client install/preflight; [ ] provider/secrets; [ ] backup/restore drill; [ ] release approval | — | Main memiliki CLI backup lokal manual `backup:runtime create/verify` untuk recovery set terenkripsi. | Populated DB/storage preflight, off-site backup, PITR, controlled restore/drill, key recovery, monitoring/on-call, provider owner, dan release authorization. | — |

## 4. Dependency implementasi dan critical path

Dependency aktual per workstream tetap mengacu pada tabel §3. Jalur berikut menetapkan urutan integrasi; status selesai, blocker, evidence, dan perubahan dependency diperbarui hanya pada tracker ini.

| Jalur | Urutan dependency | Gerbang utama |
|---|---|---|
| Fondasi | Repository/toolchain → schema/migration verification → Identity/Security | Build reproducible, populated DB preflight, CSRF/authorization, key/proxy boundary. |
| Katalog publik | CMS Page/Media → Catalog content/product → Pricing/Meeting Point/Itinerary → Public Frontend → E2E | Published snapshot, Media purpose/variant, product/price snapshot, public API contract. |
| Booking berbayar | Fondasi → Catalog/Pricing → Meeting Point/Itinerary → Departure/Capacity → Booking/Participant → Payment/Midtrans → Public Frontend → Integration/Security/E2E → Deployment | Atomic capacity, Booking transaction, access grant, provider signature/replay/idempotency, participant allocation, browser E2E. |
| Private Trip | Identity/Security + Pricing/Meeting Point/Capacity contracts → Request/Offer → acceptance to Booking → Admin/Public UI → race/security E2E | Offer revision, expiry, grant revoke, atomic close, no capacity hold before acceptance. |
| Refund dan Finance | Booking/Payment facts → participant allocation/refund calculation → payout exception/provider → Finance reconciliation → Admin UI → E2E | Immutable calculation snapshot, one successful payout, no duplicate cash recognition, private evidence access. |
| Operasional Admin | Identity/MFA/CSRF → CMS/Team Directory → Crew/Departure/Finance APIs → Admin UI → permission-negative E2E | Permission per action/resource, CSRF token, fresh step-up, audit, sensitive-data masking. |
| Rilis produksi | Candidate SHA + critical E2E → populated DB/storage preflight → staging → backup/restore/monitoring → Owner bootstrap → production | Isolated per-client environment, secret/key recovery, provider onboarding, off-site backup dan restore drill. |

**Critical path Booking berbayar:** Fondasi/Database → Identity/Security → Catalog/Pricing → Meeting Point/Itinerary → Departure/Capacity → Booking → Payment/Midtrans → Public Frontend → Integration/Security/E2E → Deployment. Refund penuh menambah participant allocation/refund calculation dan payout workflow sebelum refund dapat ditawarkan. Private Trip memakai shared Pricing/Capacity/Identity ports dan tidak boleh membuat duplicate Booking/Capacity ownership.

### Paralelisme yang aman

- Frontend scaffolding/design exploration boleh memakai mock/versioned contract, tetapi tidak boleh mengklaim integrated atau mengunci DTO yang belum final.
- Catalog content dan CMS UI dapat berjalan paralel setelah publication/read ports dan versioned product snapshot stabil.
- Crew UI dapat menggunakan CrewProfile/CrewRoster API setelah CSRF/authorization gates; Team Directory bukan dependency Crew UI.
- Schema work lintas modul tidak diparalelkan tanpa dependency, lock order, migration ordering, dan ownership review.
- Payment tidak dimulai sebelum Booking/participant allocation contract stabil; refund tidak dimulai sebelum paid-share ledger dan provider transaction facts stabil.
- Tidak menambah service, worker, queue, role, archive, cache, atau infrastructure tanpa kebutuhan terukur dan review least-privilege.
- Dokumentasi induk tetap stabil setelah sign-off; pembaruan status, dependency, critical path, evidence, dan blocker dilakukan pada tracker ini.

## 5. Gate pekerjaan

### Sebelum implementasi

- [ ] User memberi otorisasi scope implementasi secara eksplisit.
- [ ] Owner backend, database, frontend, security, operations, dan reviewer ditentukan.
- [ ] Exact baseline branch/SHA dan working tree implementasi diverifikasi; perubahan lokal yang tidak terkait dilindungi.
- [ ] API/domain/schema owner dan migration dependency/lock order untuk slice pertama disepakati.
- [ ] Key custody, trusted proxy, CSRF/origin, audit redaction, environment config, serta data preflight yang relevan memiliki owner.

### Sebelum production

- [ ] Acceptance, negative, concurrency, dan security checks untuk release scope lulus pada exact candidate SHA.
- [ ] Populated client DB preflight, migration rehearsal, data/object disposition, dan rollback/recovery diterima.
- [ ] Merchant/provider, webhook, storage/scanner/proxy, secret rotation, TLS, dan role mapping diverifikasi.
- [ ] Backup/restore drill, key recovery, monitoring/alert, incident response, on-call, dan Owner bootstrap dibuktikan.
- [ ] Frontend browser E2E, accessibility, privacy/security, dan API compatibility lulus bila frontend masuk scope.
- [ ] Residual gaps ditulis dan diterima eksplisit oleh approver release.

## 6. Format evidence

`YYYY-MM-DD | status | PR/commit + base..head SHA | tests/checks + hasil | environment | reviewer/approval | blocker tersisa`

Gunakan kata `merged` hanya bila merge tercatat pada branch target. PR, commit, migration, CI, dan deployment adalah jenis evidence berbeda dan tidak saling menggantikan.


## 7. Checkpoint kelanjutan dari implementasi terakhir

Bagian ini menggantikan catatan gerbang dokumentasi yang sudah selesai. Riwayat konsolidasi dokumentasi tetap berada di Git/PR #139; bagian ini hanya menyimpan checkpoint implementasi yang berguna.

| Urutan | Modul / pekerjaan | Evidence pada `main` | Status |
|---|---|---|---|
| Fondasi database dan audit | M1 Schema Integrity, M2G actor provenance, PaymentException foundation | PR #121, #122, #123; seluruhnya merged sebelum integrasi modul lanjutan. | Tersedia pada source; tetap tunduk pada acceptance per workstream. |
| Kru dan Finance operations | M2E CrewProfile/CrewRoster, M3E Expense Void, M3F FinanceAdjustment | PR #128 + audit/fix PR #129; merge commit #129 `e5c54cb7d47b97282095d742d95d73d23635a704`. | Backend scope yang diaudit selesai; jangan implementasikan ulang. |
| Identity lifecycle | M2B Invitation dan Password Reset | PR #131; merge commit `1b1eae5d6ad0b97d53106c0ce98eee5159ed441a`. | Backend scope PR tersedia; environment/key custody dan UI tetap terpisah. |
| Refund payout exception | M3B2 RefundPayoutException | PR #133; merge commit `444358a4490cb15959ccecf316f4416cd3962812`. | Backend lifecycle tersedia; provider/full payout orchestration belum selesai. |
| Finance reconciliation | M3C typed Finance reconciliation/importer | PR #136; merge commit `430fcbf2dd978dcee890fa11dc56c3ac9a8e8729`. | Backend scope PR tersedia; export/UI dan provider integrations tetap terpisah. |
| CMS dan Media Runtime | CMS Page fixed templates, Team Directory, Media Runtime lokal, ClamAV, variants, delivery, cleanup, bootstrap/IAM-014 | PR #137; merge commit `65e13f52b537bfb7b213f3952837963a36d6e938`; CI #3427 SUCCESS pada exact PR head. | Fondasi backend tersedia; SiteConfiguration, Navigation/FAQ/Gallery source APIs, CMS UI, dan environment gates belum selesai. |
| Dokumentasi kanonis | 10 dokumen induk + tracker + indeks | PR #139 merged; merge commit `1384751d753b97967a7e7d828abe2d637be38367`; CI #3431 dan post-merge CI #3432 SUCCESS. | Gerbang dokumentasi ditutup; dokumen induk stabil. |

### Hasil pemeriksaan lokal 2026-12-18

Repository lokal terverifikasi pada `main`, HEAD `127d46339b70457927e206ff1952ec44a5f78e95`; working tree bersih sebelum pemeriksaan. Prisma models/tabel SiteConfiguration, FAQ, Navigation, dan Gallery tersedia, tetapi `CmsModule` belum mendaftarkan runtime untuk resource tersebut. Tidak ada source atau migration diubah dan tidak ada test dijalankan dalam pemeriksaan ini.

Catatan historis pemeriksaan awal 2026-12-18: kontrak SiteConfiguration saat itu belum cukup terurai untuk memulai runtime. Kesenjangan kontrak produk/struktur Header/Footer kini ditutup melalui keputusan Owner yang disetujui dan didokumentasikan pada PR #155 (ProductRequirements, BusinessRules, DomainModel, DatabaseSchema, APIContracts, RuntimeOperations, FrontendSpecification, SecuritySpecification, dan TestingAndRelease). Blocker keputusan Owner/schema produk tersebut CLOSED; SiteConfiguration runtime, route acceptance, dan bukti PostgreSQL/staging tetap pekerjaan implementasi yang belum selesai.

Tidak ada pertanyaan atau keputusan Owner yang masih tertunda untuk kontrak Header/Footer/CTA V1. Dokumen induk menjadi baseline stabil; jangan membuka ulang keputusan tersebut. Perubahan selanjutnya hanya untuk koreksi faktual atau keputusan/kontrak baru yang secara eksplisit disetujui.

### Hasil implementasi lokal Workstream 04 — CMS source management

| Resource | Status lokal | Acceptance yang tersedia pada source | Gap / dependency |
|---|---|---|---|
| Navigation | PARTIALLY READY | Admin read dan transactional replacement daftar datar; validasi ID/order, PAGE/HTTPS; ID lama dipertahankan dan UUID baru menjadi item mandiri; payload legacy `parentId` ditolak; replay snapshot lama menghapus field parent dan hash request parentless tetap kompatibel; migration mempertahankan seluruh item serta menormalkan urutan berdasarkan `sort_order,id`. Prisma validation, PostgreSQL migration/catalog assertions, Rush lint/typecheck/test, dan CMS Source PostgreSQL integration lulus pada PR CI #50462933872. | Menu provisioning, public grouping/publication, target missing, dan HTTP route acceptance masih pending. |
| FAQ | PARTIALLY READY | Admin list/filter/create/update/reorder; response snapshot create/update; reorder response deterministik; audit transaksional; sortOrder unik untuk create/update dan reorder memvalidasi set lengkap; OWNER/ADMIN source grants tersedia; CMS Source PostgreSQL integration teruji pada CI #50462933872. | Public publication dan HTTP route-level acceptance masih pending. |
| Gallery | PARTIALLY READY | Admin paginated list/filter dan album/item source management; Gallery create menyimpan response snapshot, item replacement deterministic; CMS_CONTENT+CLEAN tanpa deletion latch; duplicate media/order ditolak; replacement atomik; camelCase projection; OWNER/ADMIN source grants tersedia. | Publication melalui revision owner masih pending; HTTP route-level acceptance dan staging evidence belum lengkap. |
| CMS Page / Media Runtime yang telah ada | PARTIALLY READY (baseline) | Pemeriksaan source dan regression suite CMS/Media tetap lulus; tidak ada perubahan pada lifecycle yang telah tersedia. | 3 CMS integration files dan 2 Media integration files ter-skip; PostgreSQL integration tidak dapat dijalankan karena `DATABASE_URL` tidak dikonfigurasi. Environment storage/scanner tetap terpisah. |

Evidence lokal `2026-12-18` pada source kerja di atas baseline `main` SHA `127d46339b70457927e206ff1952ec44a5f78e95` (perubahan lokal belum merged): CMS suite 8 files passed/3 skipped, 90 tests passed/8 skipped; Media suite 16 files passed/2 skipped, 107 tests passed/3 skipped; API typecheck, seluruh API lint, dan API build berhasil; `git diff --check` berhasil. Unit suite baru mencakup 4 input-boundary tests. Skips adalah integration tests karena `DATABASE_URL` tidak tersedia; belum ada HTTP/PostgreSQL acceptance evidence untuk route baru. Workstream 04 tetap PARTIALLY READY; SiteConfiguration belum selesai. CRUD Navigation/FAQ/Gallery lokal tidak membuktikan public publication.

### Rekonsiliasi keputusan Owner — 2026-12-18

Keputusan Owner untuk kebutuhan Header/Footer/CMS dan navbar V1 flat berstatus **APPROVED**; rincian normatif berada di [D1 §3.4](../product/ProductRequirements.md) dan [D7 §§13.5.1–13.5.2](../frontend/FrontendSpecification.md). Teknologi frontend yang dipakai dipertahankan, dengan audit repository frontend menunggu stabilisasi backend/API.

**CMS HEADER/FOOTER CONTRACT — APPROVED AND DOCUMENTED:** one-time atomic provisioning only when SiteConfiguration PRIMARY is absent; retries after initialization are no-op and never reseed/recreate Owner-deleted items; exactly two stable menu groups (HEADER and FOOTER); editable flat items; internal target Page published / external absolute HTTP/HTTPS; optional separate headerCta; missing Page returns HTTP 404; unavailable navigation target is retained in CMS with Owner warning and omitted publicly; Draft → Preview → validation → atomic Publish; prior published snapshot remains active on fatal failure. Rincian normatif berada pada ProductRequirements §3.4, BusinessRules §8, DomainModel bagian CMS, APIContracts §2.2/§2.6, DatabaseSchema §4.2.1, RuntimeOperations §3.4, FrontendSpecification §13.5, TestingAndRelease §8.1, dan SecuritySpecification §3.1. Ini bukan keputusan Owner yang masih pending.

**RBAC V1 — TWO ACTIVE HUMAN ROLES:** hanya `OWNER` dan `ADMIN` yang menjadi role keamanan manusia aktif. Semua akun `ADMIN` memakai mapping permission yang sama; tidak ada per-user override. Finance, Content Editor, dan Operations adalah area kerja/aktor fungsional, bukan role aktif V1; Guide/Assistant/Porter/Documenter adalah kategori tim/penugasan, bukan role keamanan. `SYSTEM_WORKER` tetap principal workload non-manusia. Schema role/permission tetap generik untuk kemungkinan role spesialis masa depan, tetapi role baru tidak diprovision tanpa keputusan scope dan migration versioned. Baseline dokumentasi menetapkan OWNER memiliki CMS SiteConfiguration + CMS/media management, identity user lifecycle permissions, dan `identity.role.read/manage`; ADMIN memiliki CMS Page/Team Member/Navigation/FAQ/Gallery management, CMS media read/upload, dan `identity.role.read`, tanpa `cms.site_configuration.*`, `cms.media.manage`, atau identity user-administration grants secara default. **Mapping migration OWNER untuk `identity.user.*`/`identity.session.revoke` dan negative tests Admin harus diverifikasi terhadap source sebelum dinyatakan tersedia.** Role grant V1 hanya dapat mendelegasikan `ADMIN`; OWNER hanya melalui bootstrap. Permission domain lain tidak diwariskan berdasarkan nama area kerja; bila dibutuhkan pada V1, grant harus ditambahkan eksplisit ke OWNER atau ADMIN melalui migration dan berlaku sama bagi semua pengguna role tersebut. Positive/negative authorization tests wajib membuktikan batas ini.

**OTHER TECHNICAL CONTRACTS STILL OPEN:** allowlist/response metadata SEO Catalog/Destination dan ownership metadata harus ditetapkan oleh domain schema/API owner. Detail responsive desktop/tablet/mobile navbar tetap pekerjaan fase frontend; struktur data tetap flat.

### Audit idempotency CMS - 2026-12-19

Audit bersama menemukan `idempotency_records` dipakai CMS Source, CMS Page, Team Member, Media, Finance Adjustment, Payment Exception Resolution, Reconciliation create/reversal/import, Expense Void, Refund/Payout exceptions, dan Crew Roster. `response_reference` dipakai sebagai pointer/relasi operasional oleh beberapa modul dan trigger; tipe, makna, constraint, dan relasinya dipertahankan.

Migration additive `20261219120000_idempotency_response_snapshot` menambahkan `response_snapshot JSONB NULL` dan mempersempit SELECT/INSERT restricted DB roles menjadi column-level grants tanpa akses ke snapshot. CMS Source menyimpan hanya DTO hasil operasi yang diperlukan pada transaksi bisnis yang sama. CMS Page create dan Team Member create turut menyimpan snapshot karena hasil replay sebelumnya tidak lengkap/dibaca ulang. FAQ reorder, Team Member reorder, dan Gallery item replacement replay dari request kanonis yang deterministik tanpa mengubah response shape. Record lama tanpa snapshot yang dibutuhkan gagal dengan `IDEMPOTENCY_RESULT_UNAVAILABLE`; tidak membaca latest state dan tidak menjalankan mutasi lagi. Modul Finance, reconciliation, payment, expense, media dan roster tetap memakai `response_reference` dan tidak diubah.

**Bukti test:** GitHub Actions CI run [#50373645670](https://github.com/Youuzzi/ZiroCraft-Adventure-Travel-Platform/actions/runs/50373645670) pada commit `3b27f278` berstatus SUCCESS. CI memvalidasi dan menerapkan seluruh migration ke PostgreSQL 18.7 sementara, lalu meluluskan seluruh pemeriksaan SQL schema/constraint, Media Runtime lifecycle dan concurrency, Team Directory, CMS Page, CMS/Media role permissions, retention, domain integrity, Finance reconciliation/importer, serta backup. `rush lint`, `rush build`, `rush typecheck`, dan `rush test` juga SUCCESS. PR #144 telah merged melalui commit `3b27f278`; perbaikannya mencakup column-level grant assertions untuk kedua restricted roles dan query advisory lock yang mengembalikan tipe integer yang didukung Prisma.

Desain dipilih: kolom JSONB nullable pada tabel bersama adalah additive dan mempertahankan seluruh konsumen lama. `response_reference` tidak berubah. Hanya respons DTO yang di-allowlist disimpan; tidak menyimpan raw request, token, credential, storage locator, atau PII sensitif. Snapshot, mutation, idempotency record, dan audit commit/rollback bersama.

Migration idempotency snapshot dan flat Navigation telah diaplikasikan serta diuji pada PostgreSQL 18.7 sementara di CI; keduanya belum dijalankan pada database deployment klien. PR #153 CI #50462933872 SUCCESS pada exact PR head `3cb9c7195100fa91a1703027cfe83a97c0034112`, mencakup Prisma validation, migration/catalog assertions, Rush lint, typecheck, dan seluruh test termasuk CMS Source PostgreSQL integration. CMS Source Management tetap PARTIALLY READY karena provisioning Navigation, public publication, HTTP route acceptance, dan staging evidence masih pending; permission source Admin/FAQ/Gallery sudah memiliki grant OWNER/ADMIN pada main.
### Slice implementasi berikutnya

**Lanjutkan dari Workstream 04 — CMS & Media Runtime.** Kontrak produk Header/Footer/CTA dan prinsip RBAC V1 telah disetujui serta didokumentasikan. Tidak ada perubahan dokumen induk tambahan yang direncanakan; lanjutkan implementasi terhadap baseline stabil dan catat progres/evidence hanya pada tracker ini.

Urutan delivery yang disetujui Owner:
1. Implementasikan dan uji kontrak CMS Header/Footer yang telah disetujui serta stabilkan SiteConfiguration runtime/public projection, provisioning, dan publication/snapshot; SEO Catalog/Destination tetap mengikuti kontrak domain owner.
2. Implementasikan dan uji CMS backend terhadap kontrak induk yang sudah disahkan; jika menemukan gap teknis nyata, catat dan selesaikan sebagai pekerjaan engineering tanpa membuka kembali keputusan Owner yang sudah disepakati.
3. Verifikasi endpoint dan public API projection terhadap kontrak yang sudah terdokumentasi, termasuk evidence test yang relevan.
4. Setelah itu audit repository frontend untuk memastikan stack aktual dan rencana integrasi; repository tersebut bukan ruang lingkup pekerjaan saat ini.
5. Integrasikan frontend dengan backend, lalu kembangkan modul frontend bertahap satu per satu sebagai pekerjaan terpisah.

Workstream 05 Catalog & Pricing baru dievaluasi setelah dependency CMS diselesaikan.

Batas implementasi slice ini: tidak membangun page builder, Article/blog, standalone gallery publication, cache/provider infrastructure baru, atau worker baru tanpa kebutuhan V1 yang terbukti. Tidak mengulang MediaAsset storage/scanner/variant/cleanup/Team Directory/CMS Page lifecycle yang sudah tersedia pada main.

### Audit branch integrasi frontend — 2026-12-20

Snapshot kandidat yang diaudit: branch `feat/frontend-rush-integration`, PR #159, exact HEAD `5018b64a4db546271d2bdd396f9909a0c480f0bf`. Perubahan local-development environment pada commit ini telah lulus GitHub Actions run [#50513816124](https://github.com/Youuzzi/ZiroCraft-Adventure-Travel-Platform/actions/runs/50513816124) pada exact SHA tersebut: Rush lint/build/typecheck/test, Prisma validation/generation, migration PostgreSQL 18.7, schema/domain assertions, dan backup runtime SUCCESS. Ini adalah bukti source/CI kandidat branch; belum membuktikan local runtime, browser E2E, staging, atau production.

Audit source pada branch kandidat menemukan:
- Root `.env` sebelumnya tidak dimuat secara konsisten ketika API dan Prisma CLI dijalankan dari working directory package masing-masing. Commit `5018b64a` menambahkan satu loader root-env untuk API dan path eksplisit root-env pada Prisma config; README dan `.env.example` diperbarui.
- Media worker kini paused secara default pada local setup bila adapter/credentials belum diprovisikan. Local Media Runtime belum dinyatakan siap; konfigurasi local storage tetap membutuhkan absolute persistent root, HTTPS public base URL, dan dedicated worker DB identities. ClamAV tidak disediakan oleh PostgreSQL-only Compose.
- `RateLimitService` dan `PublicAccessGrantService` mendekode `RATE_LIMIT_HMAC_KEY` serta `PUBLIC_ACCESS_TOKEN_HMAC_KEY` sebagai Base64 32-byte. Nilai hex 64 karakter bukan format yang valid untuk kedua key tersebut. Nilai secret aktual tidak dicatat di tracker/Git.
- `AppModule` mendaftarkan CMS Page, Team Directory, dan CMS source Navigation/FAQ/Gallery, tetapi belum ada SiteConfiguration controller/service/public projection/provisioning runtime. Tabel Prisma SiteConfiguration dan revision/media tersedia; kontrak endpoint telah ditulis. Migration grant `cms.site_configuration.read/manage` belum ditemukan pada branch ini.
- `CatalogModule` saat ini hanya mendaftarkan Catalog Media controller. Belum ada runtime Destination/TravelProduct/Pricing API; repository frontend API untuk Destination dan Package secara eksplisit mengembalikan koleksi kosong dan menolak write.
- Belum ada runtime module/route Booking checkout, Midtrans adapter/callback, Private Trip Request/Offer, atau refund calculator/policy snapshot lengkap. Keberadaan schema/persistence dan UI scaffold tidak dihitung sebagai workflow selesai.
- Frontend yang tergabung pada branch ini masih scaffold untuk katalog, checkout, dan Admin workflows. Team Directory dan homepage CMS memiliki pembacaan API; integrasi itu tidak membuktikan seluruh public website/Admin operasional.

Urutan engineering berikutnya tetap mengikuti dependency yang disetujui:
1. Workstream 04: SiteConfiguration schema registry, initial provisioning yang idempotent, draft/preview/publish/unpublish, public published projection, media association gates, role grants OWNER-only sesuai baseline, dan route/PostgreSQL acceptance. Sebelum implementasi, lengkapi technical field schema Header/Footer dan media usage-role mapping dari kategori konten yang sudah disetujui; jangan membuat arbitrary JSON/page builder atau mengubah keputusan produk.
2. Verifikasi seluruh CMS/Media authorization dan route-level negative tests; lakukan local PostgreSQL/runtime verification setelah environment lokal siap.
3. Baru mulai Workstream 05 Catalog & Pricing. Booking/Payment/Private Trip dan integrasi frontend tetap menunggu dependency domain tersebut.

Tidak ada perubahan pada `main`, merge PR, bootstrap Owner, atau deployment pada snapshot audit ini.


### SiteConfiguration permission dan contract audit — 2026-12-20

Migration `20261220100000_cms_site_configuration_permissions` telah diterapkan pada branch `feat/frontend-rush-integration` melalui commit `fb7465223937027e12241ae6666bf998cd1b9f45`. GitHub Actions run [#50515589564](https://github.com/Youuzzi/ZiroCraft-Adventure-Travel-Platform/actions/runs/50515589564) berstatus SUCCESS pada exact SHA tersebut. Migration menambahkan `cms.site_configuration.read/manage` dan hanya memberikan keduanya kepada system role OWNER; migration tidak membuat Owner account. System OWNER role dibuat oleh migration CMS/Media role sebelumnya, sehingga urutan dependency migration terpenuhi.

Audit lanjutan mengonfirmasi tabel `site_configurations`, `site_configuration_revisions`, `site_configuration_revision_media`, Navigation, dan FAQ sudah tersedia. `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` juga sudah tersedia dan memeriksa published pointer, purpose CMS_CONTENT, scan CLEAN, visibility PUBLIC, delivery latch, object version, checksum, serta public variants. Runtime SiteConfiguration controller/service/projection/provisioning tetap belum tersedia.

**Technical contract gap yang harus ditutup sebelum implementasi runtime (tanpa mengubah keputusan produk):** APIContracts.md menetapkan kelompok field SiteConfiguration, aturan Header/Footer/CTA, target navigasi, kontak/sosial, serta media association table, tetapi belum memberikan satu schemaVersion 1 field-level snapshot definition yang lengkap dan allowlist usageRole SiteConfiguration. Jangan menebak schema key, media role, atau menyimpan storage locator dalam snapshot. Existing frontend header/footer hard-coded arrays dapat menjadi input audit, bukan kontrak backend otomatis. FAQ hard-coded frontend juga memuat pilihan DP 60%/70% yang bertentangan dengan keputusan pembayaran final DP 50% atau FULL; jangan menyalinnya sebagai starter FAQ.

Urutan berikutnya: tetapkan mapping teknis fixed snapshot dan media role dari kontrak kategori konten yang telah disetujui; setelah mapping terverifikasi, implementasikan registry + explicit one-time provisioning (transactional, retry no-op), lalu draft/preview/publish/unpublish dan public published-only projection. Tidak ada endpoint create menu dan provisioning tidak dijalankan otomatis saat API startup. PR #159 tetap OPEN/DRAFT, base main; tidak ada merge, perubahan main, Owner bootstrap, atau deployment.


**Koreksi batas keputusan SiteConfiguration:** penelusuran riwayat keputusan Owner pada 2026-12-18 mengonfirmasi bahwa schema field-level, DTO/projection publik, menu identity/code, starter navigation items, FAQ seed, provisioning mechanics, dan allowlist media usageRole memang belum disetujui. Contoh logo/brand/CTA/footer/SEO yang pernah dibahas hanya ilustrasi, bukan schema yang disahkan. Tidak ada menu code/name atau starter content yang boleh diasumsikan dari frontend statis. Implementasi SiteConfiguration runtime/provisioning tetap BLOCKED sampai spesifikasi teknis tersebut diajukan dan mendapat persetujuan Owner. Keputusan produk yang sudah disetujui (Header/Footer navigation terpisah, Header CTA, Footer identity/contact/social/policy links, global SEO fallback, dan publikasi melalui immutable published snapshot) tetap dipertahankan; jangan membuka ulang keputusan tersebut.

### Draft technical specification SiteConfiguration — 2026-12-20

Draft proposal dibuat pada `docs/proposals/SiteConfigurationTechnicalSpecification.md`, commit `4fead84e3f87640bfb6e6235618a8737692b750a`. Dokumen memisahkan keputusan produk yang telah disahkan dari detail teknis yang masih memerlukan persetujuan Owner. Isinya mencakup usulan fixed `schemaVersion: 1`, capture Navigation/FAQ source ke immutable revision, lifecycle draft/preview/publish/unpublish, public published-only projection, media delivery gate, authorization Owner-only, acceptance tests, serta daftar keputusan terbuka.

Belum ada runtime SiteConfiguration yang diimplementasikan. Keputusan terbuka mencakup fixed snapshot field schema, brand logo/media role, FAQ target/template, starter Page slugs/content, menu identity codes, Footer starter items, initial Header CTA, FAQ seed, provisioning trigger, dan public unavailable response. Draft secara eksplisit menolak menyalin FAQ frontend yang stale karena masih memuat DP 60%/70%, tidak memperluas SYSTEM_ROUTE allowlist secara diam-diam, dan tidak menambah page builder. Perlu review/persetujuan Owner sebelum implementasi. PR #159 tetap OPEN/DRAFT, base `main`; tidak ada merge, Owner bootstrap, atau deployment.


### Owner approval — SiteConfiguration V1 direction — 2026-12-20

Owner approved the baseline direction: fixed `schemaVersion: 1` snapshot; exactly one Header and one Footer menu; navigation targets `PAGE`, `URL`, and allowlisted `SYSTEM_ROUTE=TRIP_CATALOG`; FAQ starter content follows the approved business rules; reuse an existing media `usageRole` only if compatible and never invent one; explicit one-time transactional provisioning, retry no-op, no startup auto-provisioning, and no reseeding/overwriting Owner changes. Frontend is a UI/UX and content-depth reference only; its business logic is not authoritative. Payment remains DP exactly 50% or FULL 100%; stale frontend DP 60%/70% FAQ copy is excluded.

Remaining work is engineering reconciliation, not reopening these decisions: resolve FAQ destination against the fixed CMS Page templates, inspect existing starter Page prerequisites and Footer source contract, determine whether any SiteConfiguration media association is actually needed, and complete the exact DTO/validator from the signed-off API contract. Do not create new media usage roles or expand SYSTEM_ROUTE allowlist. Runtime remains unimplemented until these checks are complete.

## SiteConfiguration FAQ Page decision — 2026-12-20

- Owner approved the fixed CMS Page template `FAQ` at slug `faq`.
- Page revision owns only page-level `title` and optional `intro`; it does not duplicate FAQ questions/answers.
- FAQ entries remain in FAQ source records and are exposed publicly only through the published SiteConfiguration snapshot.
- Public page composition: `GET /public/pages/faq` supplies page title/intro; `GET /public/site` supplies published `faqs[]`. Frontend must not read FAQ source records.
- Header/Footer FAQ navigation uses `PAGE` target slug `faq`; no new `SYSTEM_ROUTE` key.
- Initial provisioning creates the FAQ Page with starter content. Provisioning retry after PRIMARY exists remains a no-op and never recreates an intentionally deleted Page.
- Canonical contract update: `docs/api/APIContracts.md`; technical decision record: `docs/proposals/SiteConfigurationTechnicalSpecification.md`.
- Documentation commits: `26f221e788c23755983f1d13e83a8ef199dfb0c9` and `e6546d80a26a0022347a69695c970da5f84be0ff`. CI result for these exact commits is pending verification.
- Scope boundary: frontend contributes UI/UX and informational depth only. Existing frontend FAQ wording with DP 60%/70% is stale and excluded; approved payment choices remain DP 50% or FULL 100%.
- Runtime implementation remains not started until remaining provisioning details are reconciled with the canonical contracts and existing schema.

### FAQ template implementation slice — 2026-12-20

- Added `FAQ` to the fixed `CmsTemplateRegistry` allowlist.
- FAQ Page snapshot accepts only `content.title` (required) and `content.intro` (optional), matching the fixed page-level editorial pattern. Unknown `faqs` fields are rejected so FAQ entries cannot be duplicated in Page revisions.
- Added registry unit coverage for valid FAQ page metadata and rejection of embedded FAQ arrays.
- Source commits: registry `9b782f2add1bb64eb8873305e7f29790c104bbec`; unit test `4745cd6b19fa42ba411b93a5be528d86ca16678e`.
- CI run #50519112718 is running against exact test/source commit `4745cd6b19fa42ba411b93a5be528d86ca16678e`; no success claim until completed.
- Proposal alignment commit: `0daf0beb464ae2fa4da53b98db2def08251a3e98`.
- This slice does not yet implement SiteConfiguration revision/publication endpoints, FAQ provisioning, or frontend consumption. Frontend FAQ remains static until the backend public contracts are implemented and verified.

## 4. Approved SiteConfiguration V1 decisions (2026-12-20)

- SiteConfiguration is the single publication boundary for public Header/Footer navigation, Header CTA, FAQ content, global SEO defaults, contact, social links, and brand identity.
- Header and Footer share one brand-logo media association with application allowlist role `BRAND_LOGO`; do not create separate Header/Footer logo uploads, a new media table, or a media service/worker.
- The association belongs to a SiteConfiguration revision and resolves only through the existing media delivery path. Publication requires the referenced CMS media asset to be `CLEAN`, `PUBLIC`, and have `public_delivery_blocked_at IS NULL`; required public variants must match the current asset version/checksum.
- Fixed snapshot schema remains `schemaVersion: 1`. Provisioning is explicit, one-time, transactional, idempotent, and a no-op when PRIMARY already exists; it must not recreate removed starter content or overwrite Owner edits.
- Header/Footer each use one flat menu. The only V1 `SYSTEM_ROUTE` is `TRIP_CATALOG`. FAQ page template `FAQ` at `/faq` renders FAQ entries from the published SiteConfiguration snapshot only; do not duplicate FAQ content in PageRevision or revive legacy frontend FAQ business rules.

### SiteConfiguration implementation slice — in progress (2026-12-20)

- Added the code-owned `SiteConfigurationRegistry` for fixed `schemaVersion: 1` snapshot validation, unknown-key rejection, navigation target allowlists, FAQ/contact/social/SEO field checks, and markup rejection. Added unit coverage in `site-configuration.registry.spec.ts`.
- Added `SiteConfigurationMediaAssociationDto` with the approved single `BRAND_LOGO` role and required alt text, plus DTO validation tests. Registered the snapshot registry in `CmsModule`.
- Updated the SiteConfiguration technical specification and API contract: the shared logo is exposed as `brandLogo: PublicMediaRef | null` and uses the existing revision-media association and media delivery path.
- Relevant source commits: registry `ba1fcd9d791341f25a48c5839c5427ed15193a42`; DTO/tests `2bb1f1fb42ae6146f4c0fb11d385f4e8bde4b93c8` / `28964350335d6527f687fedf8e4d58059581df06`; module registration `868f213ef0ccd1893181c2e529089d35fd9b8499`; API contract `037a5121137fdaba75cc02f69d5fb9294becda3b`; approved media specification `2ef2caa3df5f147878e49ed27e278f43b1403491`.
- **Not yet verified:** CI/unit tests have not been observed for this latest source slice; SiteConfiguration controller/service, provisioning, revision workflow, publish/unpublish, and public projection are not implemented yet. Do not mark Workstream 04 complete.

### SiteConfiguration read runtime — in progress (2026-12-20)

- Added `SiteConfigurationService.getAdmin()` to read the PRIMARY aggregate, revision pointers, immutable revision snapshots, and revision media associations for the authorized CMS admin endpoint.
- Added `SiteConfigurationService.getPublic()` and `GET /public/site`. Public reads are restricted to the published PRIMARY pointer and PUBLISHED revision; source Navigation/FAQ records are not read on public requests. Unavailable PAGE navigation targets and the Header CTA are filtered at projection time.
- The optional shared `BRAND_LOGO` is resolved through the existing `MediaDeliveryService.resolveCmsSiteConfigurationMedia()` and exposed only as `PublicMediaRef | null`. Added service tests for published-only projection, PAGE target filtering, logo resolution, and admin revision/media reads.
- Source commits: public/admin controllers `300acb50b43b919b4821dbcf7dc1490d7f4733f2` / `13d40021547c8c090fe14db08054558fa4269ae2`; service `68ebdae3aa307c14ed8dffc2227cf4a13e7c38f8`; module wiring `61da2832c0573506e9dbb5fd5d22611869a658a8`; tests `0c0f2ac4b9eb821e1e98f7f751a2ae4c5ff7c7ad`; projection invariant fix `260c83b5c5da6af2bb71e4e4f90aa8545c5a37e4`.
- CI on previous head `ea54506be6d5b8e1329272134641dd0f6656097e` failed three registry tests because root canonical path `/` was rejected. Fixed by `94b227bf6a3320d1a4b1a7d53d6056fdcf4f9e70`. A workflow run for the current head has not yet appeared; current changes remain unverified by CI.
- **Not implemented yet:** draft save/source capture, preview, publish/unpublish, provisioning, and end-to-end PostgreSQL tests. Do not mark SiteConfiguration complete.

### SiteConfiguration publication workflow — in progress (2026-12-20)

- Added Owner-permission admin routes for `GET /admin/cms/site-configuration`, `POST .../preview`, `POST .../publish`, and `POST .../unpublish`, plus the public `GET /public/site` route.
- Preview reads only the current DRAFT revision, reports unavailable PAGE targets and media readiness warnings, and records an AuditEvent.
- Publish locks PRIMARY, verifies the expected draft pointer, validates the fixed snapshot and published POLICY pages, checks BRAND_LOGO eligibility and current public variants, then changes revision and published pointers with the AuditEvent in one transaction.
- Unpublish requires a reason, changes only aggregate status, retains the last published pointer, and records the AuditEvent in the same transaction.
- Added unit tests for published-only read, admin read, preview warning, atomic publish path, and unpublish pointer retention.
- Relevant commits: workflow service `59a954e3ba76ff6accfd894261c7d329af2822db`; DTOs `3bbdc29f1e898d7622b4d1833848ba32491acb23`; controller `34334edb1ca0fbd0eb09a2ff5c5cb4dcfcef0adc`; controller cleanup `899f199dad3b1c5225724dc6b3994b6d76b8ae49`; test setup `183f5dec74197b760aa3984b77f445ea2eaa36da`; workflow tests `8c8b0882ca8b0139925b1d2f4539ba9b50a97888`.
- **CI status:** the previous head failed three registry tests due the root canonical path case; fixed in `94b227bf6a3320d1a4b1a7d53d6056fdcf4f9e70`. GitHub Actions has not yet reported a run for the current branch head, so this workflow slice is not CI-verified.
- **Still pending:** draft save/source capture, initial provisioning, and PostgreSQL integration tests. The technical specification still has unresolved starter menu codes/content and initial CTA details; do not invent them or mark SiteConfiguration complete.

### Owner-confirmed starter Footer menu detail (2026-12-20)

- Retrieved the earlier Owner-approved Footer Navigation order: `Kebijakan Privasi`, `Syarat & Ketentuan`, `Kebijakan Refund`, `Kontak`. Recorded it in the SiteConfiguration technical specification.
- The earlier discussion also used the manageable Header CTA label `Pesan Trip`, but did not establish its initial destination. Do not invent a PAGE/URL target. FAQ starter Q&A and policy page legal content are still not confirmed.
- Added negative publication tests for stale expectedRevisionId and a non-PUBLIC BRAND_LOGO; both assert no publication writes and no success audit.


### CI failure diagnosis and correction — 2026-12-20

- GitHub Actions run #50526810801 on head `ac2eeae5ba0354c6686ef5eb7958c067f3b43bdf` completed with failure in the Rush test operation. Install, Prisma validation/generation, PostgreSQL migration/catalog checks, lint, build dependency graph, backup runtime exercise, and typecheck all completed successfully.
- The only reported failed test was `SiteConfigurationService > publishes atomically after policy and media invariants pass`: its mock expected three `$executeRaw` calls but the test fixture has no previous published revision, so the correct path executes two updates (publish revision + update PRIMARY pointer). Production logic already conditionally executes the third update only when a previous published revision exists.
- Corrected the test expectation from 3 to 2 in commit `3f64505e7011b6913380713010f2afedbb4255e9`. This is a test expectation correction; no production behavior was changed.
- A new CI run for the correction has not yet been observed. Keep this slice CI-unverified until the workflow for the corrected head completes successfully.

### Starter FAQ wording draft — 2026-12-20

- Added a proposed four-entry FAQ draft to `docs/proposals/SiteConfigurationTechnicalSpecification.md`: payment options (DP 50% or FULL 100%), H-3 unpaid-balance forfeiture, the approved refund bands, and Open Trip/Private Trip with Camping/official One Day Trip.
- The wording is explicitly marked as a draft for Owner review. It is not yet provisioned, saved as starter source records, or published. No legacy 60%/70% payment wording was copied and no additional refund or payment promises were introduced.


### CI verification after test correction — 2026-12-20

- GitHub Actions CI run #50527296253 (run number 3613) completed **SUCCESS** on exact head `8ba9529e5032d7afa068ca2f0b28ae0346b2a0a8`.
- The corrected SiteConfiguration publish unit test passed with the full Rush workflow, including lint, build, typecheck, test, PostgreSQL migration/catalog checks, and existing backend validation steps.
- This confirms the test correction and source state at the exact commit above. It does not prove local Windows runtime, browser E2E, full SiteConfiguration provisioning/draft-save, or production readiness.


### SiteConfiguration draft-save runtime — in progress (2026-12-20)

- Added `PUT /admin/cms/site-configuration/draft` with Owner permission `cms.site_configuration.manage`, SessionAuthGuard, CSRF, and no-store response.
- Request accepts only editable fixed-schema fields (`header`, `footer`, nullable `headerCta`, `seo`, `contact`, `social`) plus zero or one approved `BRAND_LOGO` media association. Client-supplied navigation and FAQ snapshots are rejected.
- Within one PostgreSQL transaction, the service locks PRIMARY, checks `expectedRevisionId` against the current draft (or last published revision when no draft exists), captures active Header/Footer Navigation items and published FAQ records, validates the complete schemaVersion 1 snapshot, creates a new immutable DRAFT revision, carries forward or replaces the optional media association, advances the draft pointer, and records the AuditEvent.
- A prior DRAFT revision is marked SUPERSEDED; published pointer/status are not changed. A stale expected revision causes a conflict before source reads or writes.
- Source menu codes are treated as stable internal identifiers `HEADER_PRIMARY` and `FOOTER_PRIMARY`; initial provisioning must create them exactly once. The endpoint returns an explicit not-provisioned conflict until that prerequisite exists.
- Unit tests cover source capture/new revision and stale revision rejection. PostgreSQL integration and CI for this exact commit remain pending; this is not yet local-runtime or production evidence.


### Frontend FAQ and policy pages — CMS integration in progress (2026-12-20)

- Added a public content reader for the existing published CMS endpoints: `GET /public/pages/:slug` and `GET /public/site`.
- Replaced the hard-coded public FAQ with the fixed FAQ Page metadata (`/public/pages/faq`) plus published SiteConfiguration `faqs[]` (`/public/site`). The frontend no longer carries the stale FAQ payment wording (DP 60%/70%) or duplicates FAQ source content in the Page.
- FAQ entries whose question concerns refund/cancellation link to the dedicated `/refund` policy page.
- Replaced hard-coded Privacy, Terms, and Refund page content with published CMS POLICY Page reads using slugs `privacy`, `terms`, and `refund`. The shared policy renderer now supports optional intro/date metadata and preserves line breaks in section bodies.
- This is consumer integration only. It does not seed or publish the approved legal text, create starter FAQ source records, provision the three POLICY Pages, or provide a CMS editing UI. Until those Pages and SiteConfiguration are provisioned and published, the frontend correctly returns not-found rather than presenting stale hard-coded content.
- Source commits: public reader `1e9f4b631810068499b973685451d312be77a51e`; FAQ `9b81c9997c96b825605a1d5d670435f2aa70050f` / typing correction `30e3201aa3dddf61cac0067b41ba45af5be2b2de`; policy renderer `17a304f217a17c1881c75772af486fb2f0711afe`; Refund `bbb8f952598e4036d4160c1e7e6b1041fc0b012d`; Terms `ec54ebf9d4ed9900d87bb8c697c0e091089b6e33`; Privacy `3713768c2db9b159ac19bbd976bbade4a83b854e`.
- CI run #50532866123 is pending for exact head `30e3201aa3dddf61cac0067b41ba45af5be2b2de`; do not claim validation until it completes.
- Next dependency: implement and test explicit, transactional, one-time CMS starter provisioning for the FAQ Page, three POLICY Pages, initial FAQ source records, Header/Footer navigation, and SiteConfiguration PRIMARY, without overwriting existing Owner content. Then add final approved FAQ/policy copy to the seed, reconcile placeholder publication date and official contact details, and verify through public endpoints.


### CMS starter content provisioning and legal copy — 2026-12-20

- Added Owner-authorized, CSRF-protected `POST /admin/cms/site-configuration/provision`, gated by `cms.site_configuration.manage`; it is an explicit operation and is not run during API startup.
- Provisioning executes in one PostgreSQL transaction under installation advisory lock. It returns a no-op immediately when SiteConfiguration `PRIMARY` already exists; it does not inspect, repair, recreate, or overwrite any Owner-managed records after initialization.
- First provisioning creates fixed FAQ Page `faq`, POLICY Pages `refund`, `terms`, `privacy`, eight FAQ source records, exactly one Header Menu and one Footer Menu with the approved initial entries, and SiteConfiguration PRIMARY with a DRAFT revision containing the initial public snapshot. It does not publish any page or site configuration.
- If a starter page slug (case-insensitive), menu code, or any FAQ source record already exists while PRIMARY is absent, provisioning aborts with a conflict and rolls back; it does not merge or overwrite partial data.
- FAQ seed follows the approved copy: DP 50% or FULL 100%; H-3 settlement; Midtrans payment without manual transfer proof; one concise refund/cancellation question linking to `/refund`; concise multiple-participant answer; and the other approved trip information questions. No internal V1 terminology or legacy DP 60%/70% wording is seeded.
- Refund POLICY seed contains the approved refund bands, calculation/process/review/payout sections, and the Owner's exact NUN-cancellation wording under the heading `Bagaimana jika NUN ADVENTURE membatalkan keberangkatan?`. Terms and Privacy use the text supplied by Owner.
- POLICY Page schema now accepts optional `lastUpdated` metadata and frontend policy pages render it. Initial legal drafts intentionally retain `[Tanggal publikasi]`, `[Nomor resmi]`, and `[Email resmi]` placeholders; no content is auto-published. Replace those placeholders with confirmed publication/contact details before publishing.
- Added unit coverage for provisioning no-op, atomic starter creation path, collision abort, and policy publication-date validation.
- Provisioning implementation commit: `e128b5c0d5af7ec15226a79492115e0e2d6d8e36`; API contract documentation commit: `4f1e26b61c396aae1f1d010593feeaa9fe64ec8e`. CI run #50533772204 was pending for the API-contract commit at checkpoint time; no CI success is claimed here.
- Remaining: inspect CI results; verify provisioning and CMS Page/SiteConfiguration publication against PostgreSQL; reconcile public Home/About/Contact destinations (not created by this provisioning slice) before expecting all initial navigation targets to appear; replace legal placeholders; then verify public FAQ and policy routes from published API responses.


## 14. CMS Admin — FAQ dan halaman kebijakan

| Workstream | Status | Evidence | Batas klaim |
|---|---|---|---|
| CMS Admin FAQ & Policy editor | IMPLEMENTED ON PR — LATEST FOLLOW-UP CI PENDING | PR #159, branch `feat/frontend-rush-integration`; UI editor tersedia di `apps/web/src/modules/website-content/cms-content-editor.tsx`, route `/dashboard/cms`, dan navigasi dashboard. Commit awal editor: `530521904923f861cb1deac8ab203e414ac1fa18`; follow-up untuk mencegah FAQ diedit sebelum SiteConfiguration provisioning: `06732af0f13cb2a1e6db1c1be2b8889871b03337`. | CI run #3646 SUCCESS pada head sebelumnya `9d04d6e1ed5b3c03ecfbc8c79a788bb3e75e8902`; follow-up terbaru belum diverifikasi CI. Browser acceptance dan deployment tetap belum dibuktikan. |
| FAQ | IMPLEMENTED ON PR — NOT RUNTIME VERIFIED | UI membaca dan mengubah FAQ melalui endpoint admin yang tersedia; snapshot SiteConfiguration menangkap FAQ aktif dari sumber database. Akses editor FAQ dikunci sampai SiteConfiguration terdeteksi sudah diprovisikan agar tidak membuat konflik dengan provisioning satu kali. | Tidak ada FAQ yang diubah atau dipublikasikan pada environment klien oleh pekerjaan ini; browser acceptance belum dilakukan. |
| Halaman FAQ dan kebijakan | IMPLEMENTED ON PR — NOT RUNTIME VERIFIED | UI mengedit draft halaman FAQ, Refund, Terms, dan Privacy; save draft, publish, serta unpublish menggunakan API yang sudah tersedia. Publish halaman mengikuti MFA step-up. | Tidak ada halaman yang diterbitkan. Placeholder tanggal publikasi, nomor resmi, dan email resmi tetap harus diganti sebelum kebijakan dapat dipublikasikan. |
| Starter CMS provisioning | UI AVAILABLE ON PR — NOT EXECUTED | Tombol provisioning eksplisit memanggil endpoint satu kali yang sudah tersedia; hasil provisioning tetap DRAFT. | Tidak menjalankan provisioning, tidak membuat akun Owner, tidak melakukan publikasi, dan tidak mengubah data deployment. |
| Dashboard routing | MERGED ON MAIN — CI VERIFIED | Navigasi `CMS Website` menuju `/dashboard/cms`; konten homepage tetap terpisah. | PR #159 merged; post-merge CI #3649 SUCCESS pada main SHA `cdfdb977f95877a60ef7057676e35149b19742aa`. Browser acceptance dan deployment tetap belum dibuktikan. |


### Audit ulang Pricing, Meeting Point, dan Add-on — 2026-12-20

Audit dilakukan terhadap `main` pada SHA `eff9818a12695bb6a30c979328026c48ab617d81` dan source tree aktual.

**Keputusan bisnis yang telah direkonsiliasi:**
- Harga paket adalah harga dasar per peserta; biaya Meeting Point merupakan biaya tambahan per peserta, bukan full-price override.
- Add-on opsional. Request tanpa `addOns` atau `addOns: []` berarti tidak ada Add-on yang dibeli dan tidak boleh menambah harga.
- Hanya Add-on yang dipilih yang disimpan sebagai `BookingAddOn` dan masuk kalkulasi. Satuan V1 disetujui: PER_PARTICIPANT (quantity 0..participantCount), PER_BOOKING (quantity 1), PER_UNIT dan PER_GUIDE (quantity mengikuti min/max Admin); customer tidak perlu memilih nama peserta tertentu.
- Add-on harus aktif dan eligible untuk kombinasi product/package/Departure; backend memvalidasi ulang quantity dan menyimpan unit, quantity, unit amount, currency, serta subtotal pada snapshot Booking. Schema saat ini belum secara eksplisit memodelkan eligibility package/Departure pada ProductAddOn dan perlu direkonsiliasi sebelum runtime.

**Temuan source aktual pada `main`:**
- `apps/api/src/modules/catalog/catalog-source.*` hanya mengimplementasikan CRUD Destination dan ExperienceCategory. Tidak ditemukan runtime Catalog/Pricing API untuk PricePackage, MeetingPoint, AddOn, ProductAddOn, quote, maupun Booking checkout.
- Tidak ditemukan backend Booking/checkout runtime atau calculator harga pada source tree `apps/api/src`.
- `apps/web/src/modules/packages/*` masih memakai mock/local repository untuk pengelolaan dan pembacaan paket; model menyimpan biaya tambahan Meeting Point per peserta, sedangkan Admin form menampilkannya terpisah dari harga paket dan daftar Add-on masih berupa teks editorial. Model frontend belum menyediakan `PricePackage.base_amount` untuk harga Paket A. Sebelumnya kartu katalog dan pengurutan harga keliru memakai biaya Meeting Point sebagai harga mulai; PR #164 menghapus tampilan/pengurutan harga tersebut sampai harga Paket A yang benar diintegrasikan. Ini bukan integrasi backend atau customer Add-on selection.
- Prisma schema sudah memiliki PricePackage, PackageMeetingPointPrice, AddOn, ProductAddOn, BookingAddOn, BookingPriceSnapshot, dan DepartureMeetingPoint, tetapi keberadaan schema bukan bukti workflow runtime.
- Schema masih mengizinkan `package_meeting_point_prices.amount` NULL dengan makna legacy full-price fallback, dan `departure_meeting_points.price_adjustment` masih ada. Keduanya harus direkonsiliasi melalui migration forward-only sebelum quote runtime; migration historis tidak diubah.
- **Keputusan Owner disetujui (2026-12-20):** satuan penagihan ditentukan per Add-on sesuai jenisnya, bukan satu satuan universal. Admin/Owner menetapkan satuan dan nominal harga; snapshot Booking menyimpan pilihan, kuantitas, harga satuan, dan subtotal Add-on terpilih. Nilai allowlist teknis yang persis serta aturan basis kuantitas/customer selection per satuan masih terbuka; jangan mengaktifkan kalkulator/CRUD Add-on sebelum rincian kontrak tersebut diselesaikan.
- Private Trip publik juga masih memiliki gap schema: PricePackage unique `(travel_product_id, code)` belum mendukung tier harga per group-size untuk satu slot paket; Booking PRIVATE_TRIP masih terkait ke PrivateTripOffer. Ini perlu desain terpisah dan tidak diselesaikan dengan mengubah jalur Open Trip.

**Status:** Workstream Catalog & Pricing belum siap implementasi end-to-end. Perubahan UI pada slice audit ini hanya memperjelas makna biaya Meeting Point sebagai tambahan per peserta dan Add-on sebagai daftar opsional pada mock admin; UI tersebut tidak dianggap sebagai runtime pricing/booking. Tidak ada klaim bahwa backend calculator, checkout, atau customer Add-on selection telah selesai.

**Urutan sebelum implementasi runtime:** rincikan allowlist teknis dan basis kuantitas/customer selection untuk satuan Add-on per jenis; rekonsiliasi `PackageMeetingPointPrice.amount` dan legacy `DepartureMeetingPoint.price_adjustment`; selesaikan tier harga Private Trip publik; kemudian implementasikan backend Catalog/Pricing dan quote validation, Booking snapshot/checkout, lalu integrasi frontend terhadap API.