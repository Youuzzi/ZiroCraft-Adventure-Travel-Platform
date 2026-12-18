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
| Backend `main` | SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; 120 Prisma models; 37 migration directories; CI #3428 SUCCESS | Source dan CI pada exact SHA saja. Tidak membuktikan populated-client DB preflight, staging/production, restore drill, atau seluruh workflow V1. |
| Dokumentasi | Branch `docs/domain-documentation-reconciliation`; PR #139 menuju `main`; checkpoint sebelum pembaruan tracker ini `127482f13e332ce802250d854366a85fead86848`. | Perubahan dokumentasi hanya berada di branch ini; belum menjadi runtime dan belum merged ke `main`. CI penutupan berjalan melalui PR dan wajib diverifikasi pada exact HEAD terbaru sebelum merge. |
| Environment | Belum ada evidence staging/production yang diterima dalam baseline ini | Provider, secret, backup/restore, monitoring, recovery, dan release tetap memerlukan evidence per environment. |

## 3. Tracker workstream

Kolom checkbox menandai pekerjaan implementasi yang belum memiliki evidence selesai. Tanggal verifikasi diisi hanya saat pemeriksaan benar-benar dilakukan.

| ID / workstream | Status baseline | Depends on | Checklist pekerjaan | PR / SHA | Test dan evidence aktual | Blocker | Tanggal verifikasi |
|---|---|---|---|---|---|---|---|
| **01 — Repository & Delivery Foundation** | PARTIALLY READY | — | [ ] Setup bersih dan package boundaries diverifikasi; [ ] checks kandidat SHA lulus | — | — | Owner delivery dan baseline CI exact-head perlu dikonfirmasi setelah implementasi diotorisasi. | — |
| **02 — Database & Migration Safety** | READY WITH CONDITIONS | 01; dependency schema tiap modul | [ ] Clean migration/catalog checks; [ ] populated-client preflight; [ ] rollback/recovery review | — | Baseline: 120 Prisma models dan 37 migration directories pada SHA di §2; CI #3428 SUCCESS mencakup backup runtime CLI create/verify checks (maintenance confirmation, safe filesystem preflight, encrypted recovery-set contents, artifact verification, dan tamper/extra-file rejection). | Inventory/preflight database tiap client dan persetujuan schema owner. | — |
| **03 — Identity, Access & Security** | PARTIALLY READY | 01–02 | [ ] Route/permission coverage; [ ] CSRF/origin/session/MFA checks; [ ] key custody dan bootstrap/recovery evidence | — | First Owner bootstrap, invitation/password-reset, dan session-bound token service tersedia pada baseline `main`; cakupan runtime yang belum lengkap tetap menjadi blocker. | Trusted proxy; provisioning/custody/recovery `CSRF_HMAC_KEY`; password change; staff lifecycle/revoke-all; positive/negative route coverage untuk mutasi CrewProfile, CrewRoster, ExpenseVoid, FinanceAdjustment, dan PaymentException; dedicated HTTP/token coverage untuk Catalog Media, Finance Reconciliation, dan RefundPayoutException; capability-bound token sebelum public checkout/Private Trip runtime. | — |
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


## 7. Gerbang penutupan dokumentasi

Bagian ini mencatat pekerjaan konsolidasi sebelum dokumentasi disahkan. Ini bukan perubahan requirement atau status runtime. Setelah sign-off, bagian ini dapat ditutup; tracker selanjutnya hanya mencatat progres implementasi.

| Pekerjaan | Status | Evidence / catatan |
|---|---|---|
| Tetapkan struktur akhir 10 dokumen induk + tracker ini | DISETUJUI | Nama final: `ProductRequirements.md`, `BusinessRules.md`, `DomainModel.md`, `DatabaseSchema.md`, `APIContracts.md`, `SystemArchitecture.md`, `FrontendSpecification.md`, `SecuritySpecification.md`, `RuntimeOperations.md`, dan `TestingAndRelease.md`. |
| Konsolidasi aturan dan keputusan bisnis | SELESAI — MENUNGGU SIGN-OFF OWNER | `BusinessRules.md` telah menggabungkan alur dan keputusan Owner dalam satu struktur; detail pembayaran/pembatalan berulang telah diringkas agar setiap kebijakan memiliki satu tempat. Commit terakhir `329071927e731b00de70bec4df59a9a107c47d2d`. Isi alur dan keputusan telah dikonsolidasikan; pemeriksaan akhir istilah dan konsistensi lintas dokumen masih berjalan. |
| Konsolidasi kebutuhan produk | SELESAI — MENUNGGU SIGN-OFF OWNER | `ProductRequirements.md` memuat kebutuhan produk, scope V1, non-goals, UX, brand, dan kriteria penerimaan. Commit terakhir `89cf14b61271016710c2c0689e305feb4fc3d552`. Konten kebutuhan produk telah dikonsolidasikan; pemeriksaan akhir istilah dan konsistensi lintas dokumen masih berjalan. |
| Konsolidasi model domain dan transaksi | SELESAI — MENUNGGU SIGN-OFF OWNER | `DomainModel.md` kini memuat model, lifecycle, ownership, relasi, transaksi, locking, idempotency, rollback, concurrency, serta batas snapshot kru dan peserta. Commit terakhir `62a5d1eba4332fe37ce7c9dcba6008ab05c9e85b`. Model domain, transaksi, locking, idempotency, dan snapshot kru/peserta telah digabung; pemeriksaan akhir invariant lintas dokumen masih berjalan. |
| Konsolidasi schema dan database | SELESAI — MENUNGGU SIGN-OFF OWNER | `DatabaseSchema.md` telah menggabungkan Data Dictionary dan desain fisik database, termasuk field, relasi, constraint, index, trigger, migration, preflight, backfill, dan target masa depan. Commit terakhir `eebe45cf1f40d97cd614d305c6ca5a083fec497d`. Data dictionary dan desain fisik telah digabung; pemeriksaan akhir DDL, migrasi, dan target masa depan masih berjalan. |
| Konsolidasi kontrak API | SELESAI — MENUNGGU SIGN-OFF OWNER | `APIContracts.md` kini memuat standar API lintas domain dan seluruh kontrak Autentikasi, Booking/Payment, CMS/Catalog/Scheduling, Operations/Finance/Outbox. Commit terakhir `ba8b48c0b0fcc9ec5d2fb31b60e28a05676e66cd`. Seluruh route, DTO, permission, error, dan integrasi domain telah digabung; pemeriksaan akhir konsistensi endpoint dan rujukan masih berjalan. |
| Konsolidasi arsitektur | SELESAI — MENUNGGU SIGN-OFF OWNER | `SystemArchitecture.md` kini memuat arsitektur, kontrak integrasi modul, katalog use case backend, dan keterlacakan kepemilikan data. Commit terakhir `1c27753ff04ac2ed83261c41fe6bf670dc91717e`. Arsitektur, kontrak modul, katalog use case, dependency, dan kepemilikan data telah digabung; pemeriksaan akhir struktur tabel dan konsistensi istilah masih berjalan. |
| Konsolidasi frontend | SELESAI — MENUNGGU SIGN-OFF OWNER | `FrontendSpecification.md` telah dibuat dari seluruh isi panduan frontend, termasuk checkout, pembayaran, CMS/Media, Team Directory, Staff/RBAC, Crew Roster, sitemap, SEO, aksesibilitas, dan perilaku UI. Commit terakhir `fbdc4697f0ef87be73219a350e6dcf847a673fcf`. Seluruh halaman, alur, state UI, aksesibilitas, SEO, dan integrasi API telah digabung; pemeriksaan akhir konsistensi istilah dan rujukan masih berjalan. |
| Konsolidasi keamanan | SELESAI — MENUNGGU SIGN-OFF OWNER | `SecuritySpecification.md` kini memuat Identity, session, MFA, CSRF, rate limiting, audit, perlindungan identitas, matriks otorisasi, serta isolasi tujuan media. Commit terakhir `00b070eb18b9ad9985dbd0f71fb76816941f8272`. Identity, kontrol akses, privasi, dan keamanan media telah digabung; pemeriksaan akhir kontrol lintas API/runtime masih berjalan. |
| Konsolidasi runtime dan operasi | SELESAI — MENUNGGU SIGN-OFF OWNER | `RuntimeOperations.md` kini memuat Booking, CMS, Media, Refund/Payout Exceptions, provisioning, backup/recovery, Finance importer, serta kesiapan deployment. Commit terakhir `09da43282f15b42c163ec783f7a5eb5b924e80c5`. Seluruh runtime, provisioning, backup/recovery, Finance importer, dan runbook telah digabung; pemeriksaan akhir konfigurasi serta rujukan masih berjalan. |
| Konsolidasi pengujian dan rilis | SELESAI — MENUNGGU SIGN-OFF OWNER | `TestingAndRelease.md` telah memuat strategi pengujian, skenario penerimaan lintas domain, PostgreSQL/concurrency, security, frontend, readiness, dependency, risiko, dan release gate. Kode skenario internal telah diganti judul deskriptif; detail teknis seperti SHA-256 dan AES-GCM tetap dipertahankan. Commit terakhir `00ca255926757077acb351d412a233d92fe2d5e3`. Strategi dan skenario penerimaan telah digabung; readiness/release gate berada di dokumen ini, sedangkan status/evidence, dependency, critical path, dan paralelisme aman berada di tracker ini. Pemeriksaan akhir bahasa, istilah, format, dan konsistensi lintas dokumen masih berjalan. |
| Bersihkan istilah dan penamaan internal yang tidak membantu audit | SELESAI | Kode kelompok pekerjaan lama tidak digunakan sebagai struktur dokumen induk. Istilah teknis yang memang bagian kontrak sistem tetap dipertahankan. |
| Audit tautan, duplikasi, konflik, dan kelengkapan | LULUS — AUDIT STRUKTUR, BAHASA, DAN KONSISTENSI UTAMA | Pemeriksaan 13 file Markdown: 0 tautan file rusak, 0 anchor tidak cocok, 0 ketidaksesuaian jumlah kolom tabel, 0 baris tabel yatim, 0 paragraf panjang identik, 0 kode kelompok/skenario lama, dan 0 kandidat kalimat prosa bahasa Inggris. Pemeriksaan silang aturan utama, status Midtrans expiry, kepemilikan D3/D4/API/runtime, serta baseline 120 Prisma models/37 migrations juga telah dilakukan. Pemeriksaan CI dan diff PR tetap menjadi gate penutupan. |
| Hapus sumber sementara setelah verifikasi | DIHAPUS — CROSSWALK KONSOLIDASI DAN PEMERIKSAAN AKHIR SELESAI | Seluruh sumber sementara telah dihapus dari dokumentasi aktif setelah konten unik dipetakan ke dokumen induk/appendix yang tepat; riwayat tetap tersedia melalui Git. Audit akhir terhadap 10 dokumen induk memeriksa keputusan Owner, kontrak, field, skenario, evidence, kepemilikan informasi, dan konsistensi lintas domain. |
| README dan indeks 10 dokumen induk | SELESAI | `docs/README.md` mengindeks 10 dokumen induk + tracker (commit `0a40e26f8b39ad87f90523cd1d1c4f6b758a71c7`); root `README.md` selaras (commit `a7e3ecc465e66040edb734ea38b455625444c494`). Seluruh link menuju dokumen kanonis diverifikasi kembali setelah cleanup; tidak ada link rusak. |
| Penghapusan sumber sementara dan audit struktur | SELESAI — STRUKTUR TERVERIFIKASI | Commit cleanup `61bf2d87e6cab4fd6b965f79d8d94dfa8e5c5c65` menghapus 43 file dalam satu commit: 18 file yang sebelumnya ada pada `main` dan 25 file sementara yang hanya pernah dibuat pada branch rekonsiliasi. Perbandingan keseluruhan `main...docs/domain-documentation-reconciliation` menunjukkan 57 path berstatus removed karena 39 path lain telah dihapus pada commit konsolidasi yang lebih awal; angka 57 bukan jumlah file yang dihapus oleh commit cleanup tersebut. Struktur `docs/` berisi 10 dokumen induk + `ImplementationProgress.md` + `README.md` indeks (12 file Markdown); root README menjadi file ke-13 yang ikut diperiksa. Riwayat lama tetap tersedia melalui Git. Pemeriksaan struktur terbaru tidak menemukan tautan, anchor, tabel, atau paragraf duplikat yang rusak. |
| Final review dan sign-off Owner | INSTRUKSI AUDIT DAN MERGE DITERIMA — GATE AKHIR BERJALAN | Owner telah memberi instruksi eksplisit untuk menuntaskan audit, membuat PR, menjalankan CI penutupan, dan merge ke `main` setelah seluruh gate lulus. Instruksi merge tidak digunakan untuk mengklaim bahwa audit isi sudah selesai sebelum pemeriksaan terbukti. Setelah merge, 10 dokumen induk dibekukan; perubahan selanjutnya hanya melalui persetujuan khusus dan `ImplementationProgress.md` menjadi satu-satunya tracker progres rutin. |
