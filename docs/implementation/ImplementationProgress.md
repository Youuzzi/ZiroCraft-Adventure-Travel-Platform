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
| Backend `main` | SHA kode terakhir diverifikasi: `1384751d753b97967a7e7d828abe2d637be38367`; 120 Prisma models; 37 migration directories; CI #3432 SUCCESS pada exact SHA (pasca-merge PR #139). | Source dan CI membuktikan baseline repository pada exact SHA; tidak membuktikan populated-client DB preflight, staging/production, restore drill, provider onboarding, atau seluruh workflow V1. |
| Dokumentasi | PR #139 MERGED; merge commit `1384751d753b97967a7e7d828abe2d637be38367`; 10 dokumen induk + tracker + indeks aktif. | Dokumen induk telah disahkan melalui audit dan merge. Dokumen induk stabil; hanya tracker ini yang diperbarui untuk progres/evidence implementasi. |
| Frontend `YouUzzi/ZiroCraft-Travel-Frontend` | `main` SHA `2f1201ed1ccfa298602e6f9f37af457de4df3ae4`; CI #58 SUCCESS pada exact SHA. | Website publik masih memakai empty-state untuk katalog; dashboard merupakan shell dengan placeholder; API client masih minimal. Belum ada bukti autentikasi/protected session, CMS UI, katalog dinamis, atau checkout terintegrasi. |

## 3. Tracker workstream

Kolom checkbox menandai pekerjaan implementasi yang belum memiliki evidence selesai. Tanggal verifikasi diisi hanya saat pemeriksaan benar-benar dilakukan.

| ID / workstream | Status baseline | Depends on | Checklist pekerjaan | PR / SHA | Test dan evidence aktual | Blocker | Tanggal verifikasi |
|---|---|---|---|---|---|---|---|
| **01 — Repository & Delivery Foundation** | READY WITH CONDITIONS | — | [x] Baseline `main` dan toolchain diperiksa; [ ] clean local workspace/working tree diverifikasi sebelum implementasi lokal; [ ] checks kandidat SHA lulus | Main `1384751d753b97967a7e7d828abe2d637be38367` | CI backend #3432 SUCCESS pada exact `main` SHA; Rush/toolchain dan pipeline repository berjalan. | Clean working tree lokal dan isolasi perubahan lokal belum dapat dibuktikan dari GitHub. | 2026-12-18 |
| **02 — Database & Migration Safety** | READY WITH CONDITIONS | 01; dependency schema tiap modul | [x] Clean migration/catalog assertions pada CI; [ ] populated-client preflight per client; [ ] rollback/recovery review | Main `1384751d753b97967a7e7d828abe2d637be38367` | 120 Prisma models; 37 migration directories. CI #3432 SUCCESS pada exact main SHA mencakup pipeline backend; CI #3427/#3431 dan #3432 memvalidasi schema/behavior serta backup runtime checks pada baseline terkait. | Belum ada evidence populated DB tiap client, migration rehearsal pada data klien, off-site backup, atau restore drill. | 2026-12-18 |
| **03 — Identity, Access & Security** | PARTIALLY READY | 01–02 | [x] Core Owner bootstrap, invitation/password reset, MFA/session/CSRF primitives tersedia; [ ] tutup route/permission coverage yang tersisa; [ ] key custody dan environment recovery evidence | PR #29, #131, #137; main `1384751d753b97967a7e7d828abe2d637be38367` | First Owner bootstrap, invitation/password-reset, session-bound CSRF, MFA/recovery hardening, role delegation/IAM-014, audit provenance, dan Owner permission gating tersedia di source; CI main #3432 SUCCESS. | Trusted proxy dan custody/recovery `CSRF_HMAC_KEY`; password change dan staff lifecycle/revoke-all sesuai kontrak; coverage khusus route/token Catalog Media, Finance, RefundPayoutException; capability-bound token sebelum public checkout/Private Trip; bukti provisioning per environment. | 2026-12-18 |
| **04 — CMS & Media Runtime** | PARTIALLY READY — LATEST MERGED WORKSTREAM | 01–03 | [x] Media local runtime, CMS Page, Team Directory, upload/library/delivery/cleanup tersedia; [ ] SiteConfiguration publication + source CRUD Navigation/FAQ/Gallery; [ ] Admin CMS UI; [ ] populated DB/storage + staging lifecycle evidence | PR #137; merge `65e13f52b537bfb7b213f3952837963a36d6e938`; CI #3427 SUCCESS | CMS Page lima template tetap, Team Directory Admin/Public, CMS/Catalog Media Library, local filesystem, ClamAV, safe variants, public delivery guard, MediaCleanupWorker, dan First Owner bootstrap/IAM-014 tersedia pada main. CI #3427 exact PR head dan CI #3432 exact current main SUCCESS. | CMS module pada source belum memiliki SiteConfiguration runtime, Navigation/FAQ/Gallery source-management controllers; Frontend repo belum memiliki CMS UI. Populated client/Legal Hold preflight, VPS provisioning, staging E2E, backup/restore drill belum dibuktikan. Gallery tetap source records yang disajikan melalui published Page/SiteConfiguration/TravelProduct snapshot; tidak ada standalone gallery publication. | 2026-12-18 |
| **05 — Catalog & Pricing** | NOT READY — AFTER CMS SITE CONFIGURATION SLICE | 01–04 | [ ] Destination/TravelProduct lifecycle API; [ ] revision draft/preview/publish; [ ] PricePackage/MeetingPoint/AddOn and quote calculation; [ ] snapshot/authorization/concurrency tests | — | Schema dan API contracts tersedia; `catalog` backend saat ini hanya memiliki `catalog-media.controller.ts` dan `catalog.module.ts`. Tidak ada TravelProduct/Destination management API atau Pricing runtime yang terverifikasi pada main. | Selesaikan CMS SiteConfiguration + Navigation/FAQ/Gallery source management dari workstream 04 terlebih dahulu; lalu implementasikan Catalog dan Pricing sesuai kontrak, tanpa mengaktifkan merchandise/rental/inventory. | — |
| **06 — Meeting Point & Itinerary** | NOT READY | 02, 05 | [ ] Configuration dan compatibility; [ ] Booking snapshot tests | — | Target design/contract saja. | Source of truth dan compatibility contract harus selaras dengan Catalog. | — |
| **07 — Departure & Capacity** | NOT READY | 02, 05–06 | [ ] Atomic availability/hold/allocation/release; [ ] expiry, locking, concurrency tests | — | Sebagian persistence scheduling/CapacityAllocation tersedia pada `main`; atomic runtime flow belum lengkap. | Transaction/lock order dan capacity owner; expiry provider memakai callback + Get Status Admin reconciliation tanpa worker khusus V1; migration preflight tiap client. | — |
| **08 — Booking & Participant** | NOT READY | 01–03, 05–07 | [ ] Anonymous checkout end-to-end; [ ] participant/PII security; [ ] allocation dan rollback tests | — | Sebagian persistence checkout, grant, participant lifecycle, dan allocation-ledger dependencies tersedia pada `main`; checkout runtime lengkap belum terbukti. | Catalog/Departure API, key custody/encryption config, policy snapshot, H-3 participant forfeiture processor (bounded in-process job), dan populated legacy-data preflight. | — |
| **09 — Payment & Midtrans** | NOT READY | 02–03, 08 | [ ] Midtrans adapter/callback/Get Status; [ ] signature/replay/idempotency tests; [ ] sandbox evidence | — | PaymentObligation/persistence dan sebagian exception lifecycle tersedia; Midtrans adapter/orchestration belum menjadi runtime lengkap. | Merchant onboarding/credentials/webhook, provider expiry verification untuk instruksi awal dan BALANCE, booking contract, dan sandbox evidence. | — |
| **10 — Refund, Payout & Finance** | PARTIALLY READY | 02, 04, 08–09 | [x] FinanceAdjustment/ExpenseVoid, PaymentException, RefundPayoutException, typed Finance reconciliation/import tersedia; [ ] refund calculator/policy snapshot; [ ] payout orchestration/provider evidence; [ ] Finance UI/export | PR #128/#129, #123, #133, #136; main `1384751d753b97967a7e7d828abe2d637be38367` | M3E Expense Void, M3F FinanceAdjustment, M3B PaymentException, M3B2 RefundPayoutException, M3C typed Finance reconciliation/importer tersedia pada main; CI #3432 SUCCESS pada exact main SHA. | Midtrans adapter/orchestration; refund calculator dan immutable policy snapshot; full payout workflow/provider evidence; Finance UI/export; RETURN_FUNDS proof dan Expense attachment end-to-end; bukti merchant/provider. | 2026-12-18 |
| **11 — Private Trip** | NOT READY | 03, 05–08 | [ ] Request/Offer lifecycle; [ ] grant revocation/expiry/close race tests; [ ] Booking conversion evidence | — | Request access-grant persistence tersedia menurut baseline schema; route/offer runtime lengkap belum diverifikasi. | Pricing, availability, Booking ports, dan grant-cookie security contract. | — |
| **12 — Public Website & Checkout** | SCAFFOLD ONLY — NOT READY | 04–09; 11 bila masuk scope | [ ] CMS public pages/SiteConfiguration integration; [ ] Catalog/Booking/checkout integration; [ ] browser E2E, accessibility, SEO | Frontend main `2f1201ed1ccfa298602e6f9f37af457de4df3ae4`; CI #58 SUCCESS | Public Home presentational; Destinations/Packages masih empty-state; API client minimal. CI frontend #58 SUCCESS hanya membuktikan lint/typecheck/build pada exact frontend SHA. | Integrasi API CMS/Catalog/Booking, published data rendering, checkout, browser E2E, accessibility, SEO/CTA, dan design reconciliation. | 2026-12-18 |
| **13 — Admin Frontend & Operator UX** | SCAFFOLD ONLY — NOT READY | 03–08, 10 | [ ] Protected session/MFA; [ ] CMS/Team Directory and module workflows; [ ] role-scoped screens; [ ] browser E2E | Frontend main `2f1201ed1ccfa298602e6f9f37af457de4df3ae4`; CI #58 SUCCESS | Login page dan dashboard shell tersedia; dashboard sections masih placeholder. Tidak ada evidence session-protected data access atau workflow Admin terintegrasi. | Protected session/MFA, CSRF integration, CMS UI, role-scoped workflows, API integration, browser E2E, accessibility, dan visual alignment. | 2026-12-18 |
| **14 — Operations, Crew & Coordination** | PARTIALLY READY | 01–03, 07–08; Admin UI 13 | [x] CrewProfile/CrewRoster CRUD, history snapshot, authorization dan concurrency evidence tersedia; [ ] Manifest/TripExecution flow sesuai scope V1; [ ] SOP evidence | PR #128/#129; main `1384751d753b97967a7e7d828abe2d637be38367` | M2E CrewProfile/CrewRoster backend dan audit completion gaps telah merged; CI main #3432 SUCCESS. | Booking runtime sebagai dependency manifest; TripExecution V1 belum lengkap; Admin Crew UI dan SOP/evidence operasional. Jangan membangun ulang roster persistence atau mengaktifkan CrewAssignment. | 2026-12-18 |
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

### Slice implementasi berikutnya

**Lanjutkan dari workstream 04 — CMS & Media Runtime, bukan mengulang Media Runtime yang sudah merged.** Slice pertama adalah SiteConfiguration publication runtime beserta source management Navigation dan FAQ, karena API contract dan schema sudah didefinisikan tetapi controller/service/runtime belum ditemukan pada `main`.

Urutan slice:
1. SiteConfiguration: read published snapshot, create/update draft dengan expected revision, preview sesuai kontrak, publish atomik dengan validasi template/media dan AuditEvent/Outbox.
2. Navigation dan FAQ: source CRUD/reorder yang hanya memengaruhi website setelah SiteConfiguration revision dipublikasikan.
3. Gallery: source management sesuai kontrak; galeri hanya dikonsumsi melalui published Page/SiteConfiguration/TravelProduct snapshot, tanpa standalone public publication.
4. Integrasi CMS Admin/Public pada repository frontend terpisah setelah endpoint stabil; tetap menggunakan session, CSRF, permission, step-up, dan public published-read contract.
5. Setelah workstream 04 memiliki evidence yang cukup, lanjutkan workstream 05 Catalog & Pricing.

Batas implementasi slice ini: tidak membangun page builder, Article/blog, standalone gallery publication, cache/provider infrastructure baru, atau worker baru tanpa kebutuhan V1 yang terbukti. Tidak mengulang MediaAsset storage/scanner/variant/cleanup/Team Directory/CMS Page lifecycle yang sudah tersedia pada main.

