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
- T tidak memberi izin implementasi, perubahan scope, atau production release.

## 2. Baseline evidence

| Evidence | Snapshot terverifikasi | Batas klaim |
|---|---|---|
| Backend `main` | SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; 120 Prisma models; 37 migration directories; CI #3428 SUCCESS | Source dan CI pada exact SHA saja. Tidak membuktikan populated-client DB preflight, staging/production, restore drill, atau seluruh workflow V1. |
| Dokumentasi | Branch `docs/domain-documentation-reconciliation`; HEAD dicatat pada checkpoint verifikasi terpisah di histori branch | Perubahan dokumentasi belum menjadi runtime dan belum merged ke `main`. |
| Environment | Belum ada evidence staging/production yang diterima dalam baseline ini | Provider, secret, backup/restore, monitoring, recovery, dan release tetap memerlukan evidence per environment. |

## 3. Tracker workstream

Kolom checkbox menandai pekerjaan implementasi yang belum memiliki evidence selesai. Tanggal verifikasi diisi hanya saat pemeriksaan benar-benar dilakukan.

| ID / workstream | Status baseline | Depends on | Checklist pekerjaan | PR / SHA | Test dan evidence aktual | Blocker | Tanggal verifikasi |
|---|---|---|---|---|---|---|---|
| **01 — Repository & Delivery Foundation** | PARTIALLY READY | — | [ ] Setup bersih dan package boundaries diverifikasi; [ ] checks kandidat SHA lulus | — | — | Owner delivery dan baseline CI exact-head perlu dikonfirmasi setelah implementasi diotorisasi. | — |
| **02 — Database & Migration Safety** | READY WITH CONDITIONS | 01; dependency schema tiap modul | [ ] Clean migration/catalog checks; [ ] populated-client preflight; [ ] rollback/recovery review | — | Baseline: 120 Prisma models dan 37 migration directories pada SHA di §2; CI #3428 SUCCESS mencakup backup runtime CLI create/verify checks (maintenance confirmation, safe filesystem preflight, encrypted recovery-set contents, artifact verification, dan tamper/extra-file rejection). | Inventory/preflight database tiap client dan persetujuan schema owner. | — |
| **03 — Identity, Access & Security** | PARTIALLY READY | 01–02 | [ ] Route/permission coverage; [ ] CSRF/origin/session/MFA tests; [ ] key custody dan bootstrap/recovery evidence | — | IAM-014, First Owner bootstrap, invitation/password-reset dan session-bound token service tersedia pada baseline `main`; cakupan runtime yang belum lengkap tetap menjadi blocker. | Trusted proxy, `CSRF_HMAC_KEY` provisioning/custody/recovery, password change, staff lifecycle/revoke-all; CsrfGuard dan positive/negative route tests untuk mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException; dedicated HTTP/token tests untuk Catalog Media, IAM-014, Finance Reconciliation, dan RefundPayoutException; serta capability-bound token sebelum public checkout/PrivateTrip runtime. | — |
| **04 — CMS & Media Runtime** | PARTIALLY READY | 01–03 | [ ] Populated DB/storage preflight; [ ] UI integration; [ ] staging lifecycle dan restore evidence | — | Baseline `main`: CMS Page dengan lima template tetap, Team Directory Admin/Public, Media Library CMS/Catalog, local Media Runtime, ClamAV, safe variants, public delivery guard, dan MediaCleanupWorker. | SiteConfiguration/navigation/FAQ/Gallery management API, Catalog product management, frontend CMS UI, populated-data/Legal Hold preflight, provisioning, dan staging E2E. | — |
| **05 — Catalog & Pricing** | NOT READY | 01–04 | [ ] Catalog/product API dan persistence; [ ] pricing/quote; [ ] publication dan snapshot tests | — | Target contract/schema; subset Catalog Media API tersedia, bukan runtime Catalog/Pricing lengkap. | Product/destination/package, pricing, quote, dan publication runtime belum tersedia secara lengkap. | — |
| **06 — Meeting Point & Itinerary** | NOT READY | 02, 05 | [ ] Configuration dan compatibility; [ ] Booking snapshot tests | — | Target design/contract saja. | Source of truth dan compatibility contract harus selaras dengan Catalog. | — |
| **07 — Departure & Capacity** | NOT READY | 02, 05–06 | [ ] Atomic availability/hold/allocation/release; [ ] expiry, locking, concurrency tests | — | Sebagian persistence scheduling/CapacityAllocation tersedia pada `main`; atomic runtime flow belum lengkap. | Transaction/lock order dan capacity owner; expiry provider memakai callback + Get Status Admin reconciliation tanpa worker khusus V1; migration preflight tiap client. | — |
| **08 — Booking & Participant** | NOT READY | 01–03, 05–07 | [ ] Anonymous checkout end-to-end; [ ] participant/PII security; [ ] allocation dan rollback tests | — | Sebagian persistence checkout, grant, participant lifecycle, dan allocation-ledger dependencies tersedia pada `main`; checkout runtime lengkap belum terbukti. | Catalog/Departure API, key custody/encryption config, policy snapshot, H-3 participant forfeiture processor (bounded in-process job), dan populated legacy-data preflight. | — |
| **09 — Payment & Midtrans** | NOT READY | 02–03, 08 | [ ] Midtrans adapter/callback/Get Status; [ ] signature/replay/idempotency tests; [ ] sandbox evidence | — | PaymentObligation/persistence dan sebagian exception lifecycle tersedia; Midtrans adapter/orchestration belum menjadi runtime lengkap. | Merchant onboarding/credentials/webhook, provider expiry verification untuk instruksi awal dan BALANCE, booking contract, dan sandbox evidence. | — |
| **10 — Refund, Payout & Finance** | PARTIALLY READY | 02, 04, 08–09 | [ ] Refund calculator/policy snapshot; [ ] payout workflow; [ ] Finance UI/export dan reconciliation evidence | — | Typed Finance reconciliation/importer, adjustment/expense void, participant allocation, PaymentException, serta sebagian RefundPayoutException proof lifecycle tersedia pada `main`. | Midtrans adapter, full payout orchestration, refund calculator, Finance export/UI, RETURN_FUNDS proof flow, Expense attachment flow, dan provider evidence. | — |
| **11 — Private Trip** | NOT READY | 03, 05–08 | [ ] Request/Offer lifecycle; [ ] grant revocation/expiry/close race tests; [ ] Booking conversion evidence | — | Request access-grant persistence tersedia menurut baseline schema; route/offer runtime lengkap belum diverifikasi. | Pricing, availability, Booking ports, dan grant-cookie security contract. | — |
| **12 — Public Website & Checkout** | SCAFFOLD ONLY — NOT READY | 04–09; 11 bila masuk scope | [ ] CMS/Catalog/Booking/checkout integration; [ ] browser E2E, accessibility, SEO | — | Repository frontend terpisah ditemukan; halaman utama masih scaffold/static/empty-state pada baseline yang diaudit. | API integration, browser E2E, accessibility, SEO/CTA, dan design reconciliation. | — |
| **13 — Admin Frontend & Operator UX** | SCAFFOLD ONLY — NOT READY | 03–08, 10 | [ ] Protected session/MFA; [ ] role-scoped workflows; [ ] browser E2E | — | Dashboard shell dan Login page tersedia; workflow Admin belum lengkap. | Protected session/MFA, CMS/Team Directory UI, role-scoped screens, API integration, browser E2E, accessibility, dan visual alignment. | — |
| **14 — Operations, Crew & Coordination** | PARTIALLY READY | 01–03, 07–08; Admin UI 13 | [ ] Manifest dan TripExecution flow; [ ] roster/authorization tests; [ ] SOP evidence | — | CrewProfile/CrewRoster CRUD, history, dan concurrency evidence tersedia pada `main`; manifest/TripExecution V1 belum lengkap. | Booking runtime dan scope TripExecution owner/UI. Jangan membangun ulang roster persistence atau mengaktifkan CrewAssignment. | — |
| **15 — Cross-module Quality, Security & Observability** | PARTIALLY READY | 01–14 sesuai scope | [ ] Requirement-to-test coverage; [ ] integration/security/concurrency tests; [ ] observability evidence | — | Test/trace specification dan sebagian CI/runtime controls tersedia; evidence integrasi V1 belum lengkap. | Implementation candidate, environment, monitoring ownership, dan alert thresholds. | — |
| **16 — Deployment, Recovery & Production Gate** | NOT READY | 01–15 dan otorisasi release | [ ] Per-client install/preflight; [ ] provider/secrets; [ ] backup/restore drill; [ ] release approval | — | Main memiliki CLI backup lokal manual `backup:runtime create/verify` untuk recovery set terenkripsi. | Populated DB/storage preflight, off-site backup, PITR, controlled restore/drill, key recovery, monitoring/on-call, provider owner, dan release authorization. | — |

## 4. Dependency implementasi

Urutan dependency lintas workstream:

`01 → 02/03 → 04/05 → 06 → 07 → 08 → 09 → 10`

- 04 dan 05 dapat berjalan paralel setelah API/read-port, publication, dan snapshot contract disepakati.
- 11 bergantung pada 03 dan 05–08; implementasi paralel hanya setelah port, transaction owner, dan grant/security contract stabil.
- 12 bergantung pada CMS/Catalog/Booking/payment API yang masuk scope. 13 bergantung pada Identity dan workflow Admin yang stabil.
- 14 bergantung pada Departure dan Booking; koordinasi offline tetap di luar runtime.
- 15 menguji workstream sesuai dependency dan menjadi prasyarat release.
- 16 adalah gate operasional setelah scope 01–15 yang relevan selesai.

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


## 7. Gerbang penutupan dokumentasi

Bagian ini mencatat pekerjaan konsolidasi sebelum dokumentasi disahkan. Ini bukan perubahan requirement atau status runtime. Setelah sign-off, bagian ini dapat ditutup; tracker selanjutnya hanya mencatat progres implementasi.

| Pekerjaan | Status | Evidence / catatan |
|---|---|---|
| Tetapkan struktur akhir 10 dokumen induk + tracker ini | DISETUJUI | Nama final: `ProductRequirements.md`, `BusinessRules.md`, `DomainModel.md`, `DatabaseSchema.md`, `APIContracts.md`, `SystemArchitecture.md`, `FrontendSpecification.md`, `SecuritySpecification.md`, `RuntimeOperations.md`, dan `TestingAndRelease.md`. |
| Konsolidasi aturan dan keputusan bisnis | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `BusinessRules.md` telah memuat alur bisnis serta keputusan Owner yang sebelumnya terpisah. Commit `da6feb67fd87bfef242654eb063c50574042c3db`. `BusinessDecisions.md` dan ringkasan keputusan terkait masih dipertahankan sementara untuk audit tautan dan kelengkapan; belum dihapus. |
| Konsolidasi kebutuhan produk | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `ProductRequirements.md` dibuat dari seluruh isi `ProductOverview.md`. Commit `e8d18027dbd951b77659ca9305ffc8c5fd02eeac`. Sumber lama masih dipertahankan sementara untuk audit tautan dan kelengkapan; belum dihapus. |
| Konsolidasi model domain dan transaksi | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `DomainModel.md` kini memuat model, lifecycle, ownership, relasi, transaksi, locking, idempotency, rollback, dan concurrency. Commit `dca17e9fdc165d10ef5fa03eb76ae25a33613068`. `TransactionRules.md` dipertahankan sementara sebagai sumber pembanding; verifikasi silang dan pembaruan tautan belum selesai. |
| Konsolidasi schema dan database | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `DatabaseSchema.md` telah menggabungkan Data Dictionary dan desain fisik database, termasuk field, relasi, constraint, index, trigger, migration, preflight, backfill, dan target masa depan. Commit terakhir `35697aac1c224f2eb27cf6160af7f4a193f28433`. Kedua sumber lama masih dipertahankan untuk audit silang; belum dihapus. |
| Konsolidasi kontrak API | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `APIContracts.md` kini memuat standar API lintas domain dan seluruh kontrak Autentikasi, Booking/Payment, CMS/Catalog/Scheduling, Operations/Finance/Outbox. Commit terakhir `2483d2cccc69e9962fc103c8eeb55217f6361c9c`. Empat dokumen sumber endpoint tetap dipertahankan sementara untuk audit kelengkapan dan tautan; belum dihapus. |
| Konsolidasi arsitektur | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `SystemArchitecture.md` kini memuat arsitektur, kontrak integrasi modul, katalog use case backend, dan keterlacakan kepemilikan data. Commit terakhir `e1f524e608f988f8ff3ad14849f9f9ce20260d4b`. Tiga sumber lama masih dipertahankan sementara untuk audit silang; belum dihapus. |
| Konsolidasi frontend | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `FrontendSpecification.md` telah dibuat dari seluruh isi panduan frontend, termasuk checkout, pembayaran, CMS/Media, Team Directory, Staff/RBAC, Crew Roster, sitemap, SEO, aksesibilitas, dan perilaku UI. Commit terakhir `c9c6256bdbfdc49b0ff5398c40224aeaaa7b7262`. `FrontendGuide.md` tetap dipertahankan sementara untuk audit silang; belum dihapus. |
| Konsolidasi keamanan | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `SecuritySpecification.md` kini memuat Identity, session, MFA, CSRF, rate limiting, audit, perlindungan identitas, matriks otorisasi, serta isolasi tujuan media. Commit file induk `7852457d1eca37891290aa49b060cc976b07b121`; sumber `SecurityRules.md` telah dikonsolidasikan sebelumnya pada commit `612265267cae4947556106b6eeb08d06593128c8`. `AccessControl.md` dan `MediaAccessRules.md` tetap dipertahankan sementara untuk audit silang; belum dihapus. |
| Konsolidasi runtime dan operasi | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `RuntimeOperations.md` kini memuat Booking, CMS, Media, Refund/Payout Exceptions, provisioning, backup/recovery, Finance importer, serta kesiapan deployment. Commit terakhir `72382d55e1ace28e394ada69accefeca6b676998`. Delapan sumber lama tetap dipertahankan sementara untuk audit silang; belum dihapus. |
| Konsolidasi pengujian dan rilis | BERJALAN — KONSOLIDASI ISI SELESAI, AUDIT LANJUTAN DIPERLUKAN | `TestingAndRelease.md` telah memuat strategi pengujian, seluruh skenario penerimaan lintas domain, PostgreSQL/concurrency, security, frontend, readiness, dependency, risk, dan release gate. Kode kelompok/skema pengujian internal telah diganti dengan judul skenario deskriptif; standar teknis seperti SHA-256 dan AES-GCM tetap dipertahankan. Commit terakhir `8f64b525b982f5eb8c250e5231125e155403847f`. `TestingStrategy.md` tetap dipertahankan sementara untuk audit silang; belum dihapus. Kriteria readiness stabil dipertahankan di dokumen induk, sedangkan status aktual dan evidence per workstream menjadi milik tracker ini. `implementation-readiness-matrix.md` dan `v1-implementation-workplan.md` masih harus dicross-check terhadap tracker sebelum dihapus. |
| Bersihkan istilah dan penamaan internal yang tidak membantu audit | BERJALAN | Kode kelompok pekerjaan lama tidak digunakan sebagai struktur dokumen induk. Istilah teknis yang memang bagian kontrak sistem tetap dipertahankan. |
| Audit tautan, duplikasi, konflik, dan kelengkapan | BELUM DIMULAI | Tidak ada sumber lama yang dihapus sebelum semua isi unik dipetakan dan diverifikasi pada dokumen induk. |
| Hapus sumber sementara setelah verifikasi | MENUNGGU AUDIT | Penghapusan hanya dilakukan setelah seluruh konten terverifikasi dan dokumentasi final disetujui. |
| README dan indeks 10 dokumen induk | BERJALAN — PEMBARUAN AWAL SELESAI | `docs/README.md` kini mengindeks 10 dokumen induk + tracker, commit `0a40e26f8b39ad87f90523cd1d1c4f6b758a71c7`; root `README.md` diselaraskan pada commit `a7e3ecc465e66040edb734ea38b455625444c494`. Link audit menyeluruh masih diperlukan. |
| Final review dan sign-off Owner | BELUM DIMULAI | Setelah persetujuan, 10 dokumen induk dibekukan. Perubahan selanjutnya hanya melalui persetujuan khusus; tracker ini menjadi satu-satunya dokumen progres yang rutin diperbarui. |
