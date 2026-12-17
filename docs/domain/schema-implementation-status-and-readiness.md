# Status Implementasi dan Kesiapan Schema

> Status bukti: pembacaan source pada `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938`; 120 Prisma models, 37 migration directories, CI #3428 SUCCESS. PR #137 sudah merged dan seluruh schema/runtime yang dibawanya dinilai sebagai bagian `main`. Tidak ada pemeriksaan populated-client database, staging, atau production environment yang dilakukan dalam konsolidasi ini.

## 1. Otoritas dan kelas bukti

Dokumen ini mempertahankan provenance migration dan batas readiness schema. [Logical Schema](./postgresql-logical-schema.md) memiliki relasi/invariant logis; [Data Dictionary](./postgresql-data-dictionary.md) memiliki semantik field; [DDL Design](./postgresql-ddl-design.md) memiliki physical contract. Status implementasi aktual dicatat pada tracker T; test/release evidence dimiliki D10. Bagian pembuka ini adalah baseline source terkini; snapshot bertanggal di bawah hanya bukti historis dan tidak boleh menggantikan status terkini. Keberadaan source tidak membuktikan migration diterapkan ke database klien/production.

Tracker progres implementasi lintas modul berada pada [Implementation Progress Checklist](../implementation/implementation-progress-checklist.md). D4 Data Dictionary dan DDL tetap menjadi sumber kanonis untuk semantik field dan physical contract; bagian ini hanya mempertahankan migration provenance, dependency crosswalk, dan batas readiness source. T tetap satu-satunya tracker progres implementasi.

| Lapisan | Status yang dapat dinyatakan | Bukti/batas |
|---|---|---|
| `origin/main` source | 120 Prisma models/tables dan 37 migration directories pada exact SHA `65e13f52b537bfb7b213f3952837963a36d6e938` (17 Desember 2026) | Baseline source setelah PR #137 merged; bukan hasil pemeriksaan database live. |
| PR #137 | Merged ke `main` pada 17 Desember 2026 | Perubahan PR #137 bukan lagi PR-only; runtime tersedia pada source `main`, tetapi tidak membuktikan staging/VPS/production. |
| CI | CI #3428 SUCCESS pada exact SHA `65e13f52b537bfb7b213f3952837963a36d6e938` | Hanya task dan exact SHA yang tercakup run tersebut; bukan populated database, production, provider, runtime E2E atau restore proof. |
| Environment database | NOT VERIFIED | Tidak ada environment-specific migration ledger, catalog, preflight atau owner attestation yang diperiksa pada konsolidasi. |
| Production | NOT VERIFIED / NOT READY berdasarkan bukti dokumen | Tidak ada klaim migration production, populated-database compatibility, backup/restore drill, atau runtime deployment. |

## 2. Paket migration dan persistence yang tercatat pada `main`

Ringkasan ini mempertahankan cakupan paket dari audit Prisma/schema. Setiap baris menyatakan ketersediaan persistence pada source `main`, bukan kelengkapan workflow runtime.

| Paket | Cakupan persistence yang tercatat | Bukti lanjutan yang tetap diperlukan |
|---|---|---|
| M1A | Fail-closed KTP cleanup; `TemporaryRestrictedUpload`, guard/index KTP_FRONT dan dependency deferred checkout dihapus; `ktp_address_ciphertext` menjadi `registered_address_ciphertext` dengan ciphertext dipertahankan. | Preflight dan object-storage/historical-data disposition per environment. Migration source tidak membuktikan environment sudah dibersihkan. |
| M1B | DP `DEPOSIT_AND_BALANCE` tepat 50%; Booker `full_name` nonblank. | Populated-data preflight; tidak mengubah fakta nominal historis. |
| M1C | Koreksi FK CapacityAllocation agar allocation RELEASED dapat menunjuk Departure historis; FK Booking dan Departure independen tetap ada. | Perilaku runtime harus memastikan allocation ACTIVE cocok dengan `Booking.departure_id`. |
| M1D | Maksimal satu `RefundPayout` sukses per Refund. | Duplicate-success preflight pada data lama. |
| M2A | `PublicBookingAccessGrant` dan `PublicPrivateTripRequestAccessGrant` hash-only. | Cookie/route runtime, revoke, security dan E2E. |
| M2B | Invitation/password reset lifecycle, token hash-only, session revocation. | Provider delivery configuration dan environment proof. |
| M2D | Participant `ACTIVE/CANCELLED/FORFEITED`, cancellation scope BOOKING/PARTICIPANT dan constraint terkait. | Runtime transaction/locking/idempotency/E2E. |
| M2E | `CrewProfile`, `DepartureCrewRosterEntry`, version safeguards dan history snapshot. | Frontend Admin UI dan environment acceptance; bukan `CrewAssignment`. |
| M2F | `TeamMemberProfile`, revision/media associations, CMS Page `TEAM_DIRECTORY`, dan Admin/Public backend routes tersedia pada `main` setelah PR #137. | Admin/public frontend integration, role mapping deployment, populated-data preflight, publication/media E2E dan staging validation. Bukan `CrewProfile` atau `DepartureCrewRosterEntry`. |
| M2G | Audit actor provenance HUMAN/SYSTEM_WORKER/PROVIDER/BOOTSTRAP. | Pemakaian konsisten pada use case runtime. |
| M3A | Immutable participant allocation, append-only zero-sum adjustment, Refund participant/source pointers dan DP/BALANCE sources. | Runtime allocation/refund orchestration, lock dan legacy attribution preflight. |
| M3B | `PaymentException`, applications, return-payout attempts dan resolution persistence/lifecycle tersedia pada `main`; exception service/runtime routes tersedia sesuai M3B scope. | Midtrans provider adapter, production payout provider, staging/VPS, dan end-to-end deployment evidence tetap terpisah. |
| M3B2 | Payment-owned `RefundPayoutException`, one-to-one attempt binding, verified-only exceptional cash-out, dan proof lifecycle melalui shared Media Runtime tersedia pada `main`. | Provider payout integration/sandbox, staging/VPS, dan E2E deployment evidence tetap gate. |
| M3C | Typed Finance reconciliation sources, append-only reversal, service/importer command, dan importer fixture tersedia pada `main`. | Production statement-source mapping/credentials, populated-data reconciliation, dan deployment evidence tetap gate. |
| M3E/M3F | Expense void, FinanceAdjustment reversal/idempotency. | UI/operational integration evidence. |
| M3D | Finance report export persistence belum dinyatakan tersedia pada baseline yang diaudit. | Paket implementasi dan migration tersendiri setelah dependency ditetapkan. |

`PaymentObligation` tetap agregat per Booking. Participant allocation merupakan ledger internal dan tidak mengubah transaksi provider menjadi transaksi per peserta. M1A tidak menghidupkan kembali upload KTP; `RestrictedEvidence` tetap berbeda dari `MediaAsset`.

## 3. Schema gap register dan keputusan desain

| ID | Keputusan/status persistence | Sisa readiness / batas klaim |
|---|---|---|
| SG-001 | Checkout langsung membuat peserta dalam Booking; Booker-level attestation, checkout context/slot, field identitas, dan M1A cleanup tercatat pada `main`. Tidak ada participant intake token atau upload foto KTP. | Runtime checkout, grant cookie, validasi, transaction, concurrency dan E2E belum dibuktikan hanya oleh persistence. NIK 16 digit diketik dan dienkripsi; alamat canonical `registered_address_ciphertext`. |
| IDENTITY-001 / M2C | Generic identity-document policy lintas instalasi tetap target Core terpisah. NUN V1 policy WNI-only menggunakan NIK; bukan constraint universal shared schema. | Jangan infer kewarganegaraan dari NIK. Tidak ada legal basis/duration yang dikarang atau identity file upload NUN. |
| API-ACCESS-001/002 | Grant persistence tersedia melalui M2A. | Cookie, routes, expiry/revocation and security runtime remain separate. No participant account, OTP, magic link or public portal. |
| PAYMENT-PLAN-001 | M1B menegakkan DP tepat 50%; FULL 100%. | Populated history preflight; client hanya mengirim `paymentPlan`, backend menghitung nominal. |
| PARTICIPANT-LIFECYCLE-001 | M2D persistence cancellation/forfeiture per peserta tersedia. | Runtime policy, transaction, locking dan tests tetap terpisah. |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | M3A ledger participant dan sources tersedia pada source `main`. | Runtime largest-remainder allocation, adjustment, participant refund dan reconciliation harus dibuktikan per use case. |
| REFUND-PAYOUT-001 | M1D unique successful payout per Refund tersedia. | Legacy duplicate check dan payout integration per environment. |
| SG-003 | PRE_TRIP readiness/checklist persistence bukan scope V1; migration scope ON_TRIP/POST_TRIP fail-closed. | Tidak menambah PRE_TRIP workflow/model. Panduan peserta CMS dan koordinasi offline. |
| SG-004 | Roster Departure sederhana M2E tersedia; `CrewAssignment` tetap deferred dan terikat TripExecution. | Frontend/Admin integration dan environment-specific release evidence terpisah. |
| SG-005 | Durable rate-limit persistence dicatat tersedia pada `main`. | Runtime/configuration evidence mengikuti Identity/Access readiness. |
| SG-006 | MFA expiry index decision dicatat resolved; index tak terpakai dihapus, expiry check tetap. | Tidak membuat kembali index yang tidak digunakan. |
| SG-008 | Purpose isolation, immutable MediaAsset lifecycle fields/latches, MediaAssetVariant, typed RetentionSubject/Assignment untuk `MEDIA_ASSET`, local filesystem/ClamAV, safe variants, MediaCleanupWorker, dan backend public delivery tersedia pada `main` setelah PR #137. | V1 hanya mengaktifkan MediaAsset cleanup sesuai assignment/policy/Legal Hold fail-closed. FinanceEvidenceArchive/source map, generic Booking/Participant retention, typed Legal Hold linkage, dan Finance archive/original-delete worker tetap target terpisah; staging/VPS, populated-data/storage preflight, restore dan E2E tetap gate. Cache invalidation hanya provider mode. |
| TEAM-PROFILE-001 | TeamMemberProfile/CMS Directory schema, revision/media associations, CMS Page `TEAM_DIRECTORY`, dan Admin/Public backend routes tersedia pada `main` setelah PR #137. | Bukan `CrewProfile`; Admin/public frontend UI, role mapping deployment, publication/media E2E, dan staging validation tetap gate. CTA WhatsApp tidak membuat Booking/PrivateTripRequest. |
| RETENTION-MEDIA-ARCHIVE-001 | RetentionSubject/Assignment dan MediaAsset lifecycle/cleanup tersedia pada `main` hanya untuk typed subject `MEDIA_ASSET`. | Generic Booking/Participant retention, Finance archive/source map, direct typed Legal Hold linkage, dan Finance archive/original-delete lifecycle bukan V1 runtime. Legal basis/duration kategori dan populated-data/restore preflight tetap diperlukan sebelum destructive policy/worker tambahan di masa depan. |
| MEDIA-OUTBOX-001 | Outbox baseline serta Media scan/variant/cleanup lifecycle yang digunakan oleh runtime PR #137 tersedia pada `main`. | Finance archive/original-delete producers/consumers dan generic cross-domain retention propagation tetap target terpisah; jangan membangun atau mengaktifkannya untuk NUN V1. |
| FINANCE-EXPORT-001 / M3D | `finance_report_export_jobs` belum menjadi baseline persistence yang dinyatakan tersedia. | Separate from Media archive; requester-only access, immutable scope, private artifact, expiry dan lease/fencing masuk desain sebelum implementasi. |

## 4. Batas `main`, PR #137 dan target design

### `origin/main`

Baseline source terkini adalah `65e13f52b537bfb7b213f3952837963a36d6e938` (17 Desember 2026), dengan 120 Prisma models/tables dan 37 migration directories setelah PR #137 merged. Status paket M1A–M1D, M2A/M2B/M2D/M2E/M2F/M2G, M3A/M3B/M3B2/M3C/M3E/M3F dan SG-008 di atas mengikuti source `main`. Ketersediaan schema/runtime tidak membuktikan seluruh workflow Booking/Payment, UI, provider onboarding, atau environment deployment siap.

### PR #137

Branch `origin/feat/sg008-media-runtime-rush-main` pada snapshot `1e3beda2e99f022da22f2becea964529cd656029` adalah provenance branch sebelum merge. PR #137 telah merged ke `main` pada 17 Desember 2026; perubahan yang dibawanya kini termasuk baseline source `main` SHA `65e13f52b537bfb7b213f3952837963a36d6e938`. Merge/CI tidak membuktikan populated-client compatibility, staging/VPS, production, frontend, provider onboarding, atau restore readiness.

### Target design

Logical schema, Data Dictionary dan DDL memuat target contracts yang mungkin belum ada pada `main`. Target-only yang tersisa mencakup generic Booking/Participant retention dan typed Legal Hold linkage, FinanceEvidenceArchive/source map/original-delete, serta M3D export. MediaAsset lifecycle columns/latches dan MediaAsset-only RetentionSubject/Assignment bukan lagi target-only; semuanya tersedia pada `main` setelah PR #137. Setiap target masa depan harus memiliki source/migration commit dan approval sebelum disebut implemented.

## 5. Migration dependency DAG dan urutan

Urutan di bawah mempertahankan ID/package serta dependency dari blueprint schema. Panah menyatakan dependency, bukan status baru atau izin migration:

```text
M0 baseline/preflight
├─ M1A–M1D integrity packages
├─ M2A grants ─┐
├─ M2B identity lifecycle
├─ M2C generic identity policy (after M1A; separate Core work)
├─ M2D participant lifecycle ──> M3A participant allocations/refund sources
├─ M2E Departure roster (independent)
├─ M2F Team Directory (merged to main through PR #137)
├─ M2G audit provenance
└─ M1D ──> M3B PaymentException ──┐
      └──> M3B2 RefundPayoutException ──> M3C typed reconciliation ──> M3D export
M0 + retained sources ──> M4A generic typed Retention/Legal Hold (future scope; not NUN V1)
SG-008 MediaAsset RetentionSubject/Assignment + lifecycle/cleanup ──> available on main through PR #137
M3B + M3B2 + M4A + M4B + four typed Finance sources ──> M4C Finance archive/source map (future scope)
M4C ──> M4D Finance archive Outbox workers; original deletion is last
```

Dependency details:

- CapacityAllocation M1C preflight checks dependencies on `bookings_id_departure_id_key` before dropping only the blocking composite FK and supporting unique key; independent Booking/Departure FKs remain.
- M1A preflights zero `temporary_restricted_uploads` and KTP_FRONT evidence, replaces deferred completion functions, removes only KTP-specific table/check/index/dependencies, and renames address ciphertext forward-only without decrypting or re-encrypting. Preserve checkout context/slots, generic RestrictedEvidence, identity/version/slot guards and intake-version monotonicity. Populated database/object inventory requires independent disposition.
- SG-008 baseline has five association guards for gallery, PageRevision, SiteConfigurationRevision, Product and TravelProductRevision. Team Directory adds a sixth purpose-association guard, now available on `main` after PR #137; do not re-count existing guards.
- M1D precedes M3B/M3B2 and M3A payout source invariants; M3B and M3B2 precede M3C. M3C → M3D. M4A + M4B + all required typed Finance sources → M4C; M4C → M4D. M3D export is independent from Media archive.
- M2E roster and M2F Team Directory are independent. TeamMemberProfile does not replace CrewProfile/DepartureCrewRosterEntry.
- No migration package exists for PRE_TRIP or attendance/check-in in NUN V1.

## 6. Historical migration and evidence provenance

| Record | Evidence retained | Interpretation |
|---|---|---|
| M1A–M1D PR #112 / merged through #128 | Historical branch `feat/m1-schema-integrity-foundation`, head `6f7639444d986bf68ad7c3cc4503aca195ade359`; CI #2269 / run `48892320412` SUCCESS, as recorded by audit. | Snapshot 99 models/852 scalar fields and 12 migrations is historical, not current baseline. Clean CI is not customer DB migration proof. |
| Main CI #2659 | Recorded SUCCESS at SHA `0845c0eb2359f99bc289b1cbee798f85748bb57d`. | Run not re-fetched in this consolidation. Scope is only the recorded CI pipeline; not populated DB, production or provider proof. |
| Prior exact 8-migration snapshot | Recorded in schema audit at `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`, CI #2242. | Snapshot preceded later M1–M3 merges; do not present its eight-migration count as current. |
| PR #137 | Historical branch/head snapshot `1e3beda2e99f022da22f2becea964529cd656029`; merged to `main` 17 December 2026. | Source implementation is part of `main`; no environment/production claim. |

Historical counts of 100 tables/876 columns/eight migrations and FK/index/CHECK/trigger totals stay historical. The D4 crosswalk has matched 120 Prisma models/tables and 37 migration directories on `main` against Data Dictionary and DDL. This source-level parity does not prove migration ledger/catalog state on a populated client database or production environment.

## 7. Per-environment readiness gates

Before applying any migration to a populated client database, capture exact application SHA, database/environment identity, current migration ledger, schema/catalog and data preflight result; preserve backup/restore evidence and object-storage inventory where relevant. Non-zero/ambiguous preflight counts require an explicit disposition; never synthesize or delete identity, financial, Legal Hold or object-version facts. Record migration execution result, post-migration catalog, verification date, operator and rollback/forward-fix decision. A source migration, clean-database CI, or PR state alone does not satisfy these gates.

## 8. Historical source crosswalk

| Source | Informasi yang dipertahankan di dokumen ini | Canonical target lain |
|---|---|---|
| `architecture/prisma-schema-implementation-status.md` | Baseline main/PR, paket M1–M3, runtime/environment caveats, schema gaps dan migration history | DDL target: [PostgreSQL DDL Design](./postgresql-ddl-design.md); field ownership: [Data Dictionary](./postgresql-data-dictionary.md). |
| `domain/schema-ddl-audit.md` | Invariant dan main/PR boundary, cross-audit findings, evidence gaps, batas CI | Business rules: [Client Decisions](../business/client-decisions-and-open-items.md); logical owner: [Logical Schema](./postgresql-logical-schema.md). |
| `domain/ddl-readiness-and-open-decisions.md` | Populated DB, provider/key, Legal Hold, Finance/media readiness gates dan historical audit provenance | Deployment operations: [Operational Readiness](../implementation/operational-readiness-specification.md); backup: [Backup and Recovery](../operations/backup-and-recovery-v1.md). |
| `implementation/schema-gap-resolution-blueprint.md` | Semua SG IDs, source/main/PR facts, migration package DAG, preflight, supersession dan provenance | Field/logical/DDL rules tetap pada schema canonical docs; API/use-case acceptance pada canonical API/implementation specs. |
| `implementation/schema-design-reconciliation-identity-and-roster.md` | Identity abstraction history, M1A/M2E exact persistence/guard detail, actor/field requirements dan acceptance | Security boundary: [Identity Security](../implementation/identity-security-implementation-specification.md); roster runtime: [Departure Crew Roster](../implementation/departure-crew-roster-specification.md). |

**Kriteria penerimaan status schema:** setiap klaim menyebut source class/SHA/tanggal; source `main` terpisah dari PR-only dan target; setiap migration package mempertahankan ID/rationale/preflight/dependency; target logical/field/DDL tetap pada dokumen pemiliknya; tidak ada klaim environment tanpa bukti ledger/catalog/operator; riwayat supersession tetap dapat ditelusuri.

## Main dan PR schema implementation evidence

<!-- consolidated-source: docs/architecture/prisma-schema-implementation-status.md -->

> Provenance dipertahankan dari `docs/architecture/prisma-schema-implementation-status.md`. Isi identik persis dengan target dilewati; source tetap ada sampai crosswalk AC-MAP/AC-REM ditinjau.

## Status Implementasi Prisma Schema dan Migration

> **Supersession notice:** bagian setelah heading ini mempertahankan snapshot audit bertanggal 6–15 Desember 2026, termasuk status sebelum PR #137 merge. Klaim historis `114 models / 28 migrations`, PR #137 unmerged, TeamMemberProfile/Media Runtime PR-only, serta expiry lokal 15 menit tidak menggambarkan baseline saat ini. Gunakan bagian 1–6 di atas dan dokumen D4 canonical untuk status source terkini; gunakan T untuk progres aktif dan D10 untuk test/release evidence.

> Status baseline `origin/main`: **114 Prisma models/tables dan 28 migration directories** pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`. Catatan terdahulu merekam CI post-merge #2659 SUCCESS pada SHA tersebut; log run tidak tersedia di working tree dan tidak diverifikasi ulang pada checkpoint ini. Status branch PR #137 yang sedang diaudit: **120 Prisma models dan 37 migration directories**. Angka branch PR tidak boleh ditulis sebagai kondisi `main` sebelum merge. Bagian historis di bawah masih memuat snapshot 100 tabel/876 kolom/delapan migration dan status sebelum PR #112–#138; seluruh klaim tersebut harus dibaca sebagai histori pada tanggal yang disebut, bukan baseline terkini.

### 1. Baseline schema terkini — 17 Desember 2026

`main` pada exact commit `65e13f52b537bfb7b213f3952837963a36d6e938` memiliki **120 Prisma models/tables dan 37 migration directories** setelah PR #137 merged pada 17 Desember 2026. Catatan source mencatat CI #3428 SUCCESS pada baseline tersebut; pemeriksaan ini tidak mengulang CI atau memeriksa database populated/staging/production. Hitungan rinci FK/index/CHECK/trigger dari snapshot 100 model sebelumnya tidak dipakai sebagai katalog terkini sampai audit katalog ulang dilakukan.

Paket schema/backend yang telah tersedia pada `main` sesuai scope masing-masing:

- **M1A–M1D:** cleanup artefak upload KTP legacy, guard DP tepat 50% + Booker name, koreksi relasi historis CapacityAllocation, dan satu payout sukses per Refund.
- **M2B:** invitation/password-reset lifecycle dan session revocation.
- **M2E:** CrewProfile, DepartureCrewRosterEntry, dan Departure History roster snapshot.
- **M3A:** participant payment allocation ledger dan sumber pembayaran DP/BALANCE.
- **M3B:** PaymentException, applications, return payout attempts, dan resolutions.
- **M3B2:** RefundPayoutException dengan verified-only exceptional cash-out.
- **M3C:** typed Finance reconciliation, SYSTEM_IMPORT provenance, idempotency, dan reversal.

Paket yang tetap menjadi gap terpisah pada baseline ini antara lain generic identity-document policy lintas instalasi, generic Booking/Participant RetentionSubject/Assignment dan direct typed Legal Hold linkage, M3D export, serta FinanceEvidenceArchive/source-map dan original-delete lifecycle M4. TeamMemberProfile/CMS Team Directory serta SG-008 MediaAsset lifecycle/Media Runtime bukan gap source `main` lagi setelah PR #137 merged. Public access grants, participant lifecycle, allocation ledger, PaymentException, RefundPayoutException, typed reconciliation, dan MediaAsset-only retention/cleanup sudah tersedia pada schema/runtime `main`. Status environment dan deployment tetap harus dibuktikan terpisah.

**Catatan histori:** bagian 2–10 di bawah mempertahankan catatan audit bertanggal dan snapshot sebelum PR #128–#136. Pernyataan 100 model/876 kolom/delapan migration atau gap yang saat itu belum tersedia adalah fakta historis pada tanggal tersebut, bukan status terkini. Gunakan bagian 1 ini dan Schema Gap Resolution Blueprint untuk status `main` terbaru.

### 2. Cakupan migration dan CI

CI memvalidasi Prisma schema/client generation, clean PostgreSQL migration deployment, catalog assertions, lint, typecheck, tests, dan build. CI green berarti artefak yang diperiksa lolos pada pipeline tersebut. CI tidak membuktikan:
- semua use case domain sudah tersedia;
- concurrency behavior pada seluruh workflow bisnis;
- semua integration/provider berfungsi;
- production secret provisioning, object storage/scanning, backup/restore, monitoring, dan incident response siap;
- kebijakan bisnis NUN telah diputuskan.

### 3. Status implementasi runtime

Main memiliki NestJS API bootstrap, Health module, shared request context, dan fondasi Identity/Access. Identity/Access mencakup login/logout/me, server-side sessions, password hashing, authorization guards, audit, MFA/TOTP, replay protection, recovery codes, step-up, dan durable rate limiting sesuai implementasi yang merged.

Domain CMS, Catalog, Pricing, Scheduling, Booking, Payment, Cancellation/Refund, Operations, Crew, Finance, Notification, dan Outbox belum tersedia sebagai runtime use case lengkap hanya karena model/schema/API design sudah ada. Kontrak endpoint tetap Rancangan sampai controller, DTO, authorization, OpenAPI, integration tests, dan runtime evidence tersedia pada main.

### 4. Kesenjangan schema yang diketahui

| Gap | Status pada main | Consequence |
|---|---|---|
| SG-001 direct checkout participant persistence | Checkout context/slot dan field peserta tersedia di `main`; M1A–M1D telah digabung melalui PR #128 dan migration tersedia pada baseline `main` | M1A telah menghapus `TemporaryRestrictedUpload` dan guard KTP-specific, mempertahankan `PublicCheckoutContext`, `CheckoutParticipantSlot`, serta RestrictedEvidence generik; alamat terdaftar disimpan pada `registered_address_ciphertext`. M1B menegakkan DP tepat 50% dan Booker name; M1C memperbaiki relasi historis CapacityAllocation; M1D menegakkan satu payout sukses per Refund. Tidak ada upload foto KTP pada NUN V1. Runtime checkout/payment dan populated-database preflight tetap gerbang terpisah. |
| REFUND-PAYOUT-001 one successful payout per Refund | M1D telah menerapkan UNIQUE (`refund_id`) pada `RefundPayout` di `main` | Satu payout sukses per Refund ditegakkan oleh database; percobaan gagal/ambigu tetap dicatat pada `RefundPayoutAttempt`. Populated-database preflight tetap diperlukan sebelum deployment. |
| PARTICIPANT-LIFECYCLE-001 | M2D telah menambahkan lifecycle peserta dan scope pembatalan per BOOKING/PARTICIPANT pada `main` | `BookingParticipant` mendukung lifecycle CANCELLED/FORFEITED dan `BookingCancellationRequest` menyimpan `scope_type`/`participant_id` dengan relasi composite ke peserta dan Booking. Runtime use case, concurrency, dan populated-database preflight tetap harus dinilai terpisah. |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | M3A telah menambahkan ledger alokasi peserta, adjustment append-only, relasi Refund ke peserta, pointer legacy nullable, dan sumber multi-transaksi pada `main` | Persistence tersedia; runtime read/adjustment/refund orchestration, locking, dan populated-database preflight tetap perlu diverifikasi |
| API-ACCESS-001 Booker access after checkout | M2A telah menambahkan `PublicBookingAccessGrant` ke schema/migration `main` | Grant hash-only per Booking tersedia; cookie/route runtime dan E2E masih harus diverifikasi |
| API-ACCESS-002 Private Trip Request access | M2A telah menambahkan `PublicPrivateTripRequestAccessGrant` ke schema/migration `main` | Grant hash-only per Request tersedia; cookie/route runtime dan E2E masih harus diverifikasi |
| PAY-EXCEPTION-001 payment receipt exception | M3B/M3B2 telah menambahkan PaymentException, Application, Resolution, return-payout attempt, RefundPayoutException, dan typed proof target ke schema/migration `main` | Persistence dan exception runtime yang termasuk M3B/M3B2 tersedia; shared Media Runtime lokal pada `main` menyediakan proof completion/scanning. Midtrans provider adapter dan end-to-end deployment tetap merupakan gerbang terpisah |
| SG-003 PRE_TRIP readiness/persistence | Dihapus dari scope V1; migration main membatasi CHECK ke ON_TRIP/POST_TRIP only | Tidak ada DeparturePreparation atau PRE_TRIP checklist template; migration menolak legacy/unknown scope tanpa menghapus data |
| SG-004 minimal Departure crew roster | M2E telah menambahkan DepartureCrewRosterEntry dan CrewProfile schema/migration ke `main` | Backend CRUD, private-contact audit, Departure History snapshot, dan concurrency tests telah tersedia; CrewAssignment tetap deferred. UI tetap terpisah |
| TEAM-PROFILE-001 public team/guide directory | TeamMemberProfile schema/migration, lifecycle, CMS Page `TEAM_DIRECTORY`, dan Admin/Public backend routes tersedia pada `main` setelah PR #137 merged | Ini terpisah dari CrewProfile/DepartureCrewRosterEntry yang tersedia melalui M2E. Sisa gerbang: integrasi UI Admin/website, role mapping deployment, E2E publication/media/delivery, dan staging validation. CTA WhatsApp tidak membuat Booking/PrivateTripRequest. |
| SG-005 DurableRateLimitBucket | Selesai dan merged | Digunakan oleh durable multi-instance rate limiting |
| SG-006 MFA challenge expiry index | Selesai/reconciled | Index yang tidak dipakai query dihapus; expiry check tetap berjalan |
| SG-008 MediaAsset purpose | Immutable purpose, typed upload intents, association guards, MediaAsset lifecycle/latches, MediaAssetVariant, MediaAsset-only RetentionSubject/Assignment, local filesystem/ClamAV, public delivery, dan MediaCleanupWorker tersedia pada `main` setelah PR #137 merged | NUN V1 mengaktifkan MediaAsset cleanup secara terbatas sesuai assignment/policy/Legal Hold fail-closed. FinanceEvidenceArchive/source-map, generic Booking/Participant retention, direct typed Legal Hold linkage, dan Finance archive/original-delete lifecycle tetap target terpisah. Preflight populated DB/storage, VPS/reverse proxy, role mapping, backup/restore, UI, E2E deployment, dan restore proof tetap wajib; provider/CDN eksternal bukan prasyarat NUN V1. `OPERATIONAL_PRIVATE` tetap dikecualikan dari V1 |

RestrictedEvidenceRecord merupakan subsistem terpisah dari MediaAsset. Tidak ada KTP RestrictedEvidence untuk NUN V1 setelah keputusan Owner 9 Desember 2026; jangan mengaktifkan storage/scanner KTP atau membuat data bukti identitas yang tidak diperlukan.

### 5. Keputusan bisnis bukan nilai bawaan schema

Keputusan berikut tidak boleh disimpulkan dari schema:
- Booking menjadi CONFIRMED otomatis setelah pembayaran DP agregat pada tingkat Booking tepat 50% diverifikasi, atau pembayaran FULL 100%;
- kebijakan refund/cancellation peserta, reschedule, dan forfeiture per peserta telah dikonfirmasi pada register keputusan; schema tidak boleh menjadi sumber tunggal policy atau mengubah aturan tersebut;
- aktivasi paid checkout production tetap mensyaratkan policy/refund terms yang telah disetujui dipublikasikan, ditampilkan kepada Booker, dan disimpan sebagai snapshot Booking;
- Refund parsial diperbolehkan sesuai policy snapshot, tetapi satu Refund hanya memiliki satu payout sukses; percobaan gagal dicatat terpisah dan tidak menjadi fakta uang keluar;
- expiry transaksi Midtrans untuk FULL/DEPOSIT/BALANCE mengikuti konfigurasi/response provider yang diverifikasi; tidak ada TTL lokal 15 menit. H-3 adalah deadline bisnis peserta yang terpisah; jangan mengarang expiry bila provider tidak memberikannya;
- durasi retensi kategori yang belum memiliki dasar hukum/operasional.

Keputusan yang sudah dikonfirmasi — DP tepat 50%, FULL 100%, DP terverifikasi atau FULL terverifikasi mengubah Booking menjadi CONFIRMED, peserta minimal 17 tahun saat checkout, NIK 16 digit diketik tanpa unggah foto/scan KTP dan dilindungi sebagai PII, semua Open/Private Trip mendukung DP, balance H-3, participant required fields, satu bootstrap Owner, dan operator cancellation choice — tercatat pada [Client Decision Register](../business/client-decisions-and-open-items.md). Jangan tanyakan ulang item CONFIRMED.

**Riwayat SG-001 pada main:** migration awal `20261207100000_booking_public_checkout` pernah membawa guard DP dan artefak upload KTP legacy. PR #128 kemudian menerapkan M1A–M1D secara additive: membersihkan artefak KTP, menegakkan DP tepat 50%, memperbaiki relasi CapacityAllocation, dan membatasi satu payout sukses per Refund. Kondisi lama tidak lagi menggambarkan schema `main` saat ini. Checkout/payment runtime dan populated-database preflight tetap terpisah dari ketersediaan schema.

### 6. Gerbang kesiapan production

Masih diperlukan provisioning/invitation/password reset Owner, DB runtime grants, peninjauan enkripsi dan authorization untuk seluruh PII/Restricted Evidence, peninjauan redaction audit dan sensitive read, integration/concurrency/security tests, object storage dan scanning, backup/restore, deployment/monitoring, serta latihan rollback.

**Kesimpulan:** Prisma schema dan 28 direktori migration pada main merupakan persistence baseline, bukan bukti bahwa Adventure Travel Platform V1 runtime telah selesai atau siap production.

| RETENTION-MEDIA-ARCHIVE-001 MediaAsset archive/source-map lifecycle | Not present on Prisma/migration main; target only in Data Dictionary/DDL/docs-first contracts | Additive migration must create typed RetentionSubject/Assignment linkage, FinanceEvidenceArchive generations, FinanceEvidenceArchiveSource typed map + composite MediaAsset identity, LegalHoldSubject direct RetentionSubject FK, Outbox payload/state support, and exact source-version constraints. Must preflight every live Finance FK consumer and legacy Legal Hold; unknown/unresolved rows quarantine and block worker activation. |
| MEDIA-OUTBOX-001 three lifecycle commands | Outbox table baseline exists; event producers/consumers not implemented on main | Add producers/consumers for `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, and `finance.evidence.original_delete.requested.v1` only after atomic reservation/schema gates; payload opaque IDs/version metadata only; DB reload, deterministic deduplication, DB-time lease/fencing, bounded retry/dead-letter, guarded replay; no external I/O under locks. |

### 7. Cross-domain migration dependency status — 11 Desember 2026

The canonical target work-package DAG is in [Schema Gap Resolution Blueprint §11](../implementation/schema-gap-resolution-blueprint.md). Main critical edges:

- Participant Lifecycle → participant allocation/refund-source ledger.
- One successful RefundPayout per Refund → participant refund and Payment Exception payout semantics.
- Payment Exception/Resolution + Payment-owned RefundPayoutException → typed Finance reconciliation and Finance archive source map.
- Typed Retention/Legal Hold + MediaAsset lifecycle + all four Finance source tables → Finance archive/source map.
- Verified archive + exact provider-version and restore evidence → original-delete worker activation.
- Team Directory and SG-004 Departure roster are independent; neither depends on or replaces the other.
- SG-003 PRE_TRIP and attendance/check-in are not V1 schema gaps.

This is target dependency audit only. No migration IDs, Prisma schema, SQL migration, database or runtime implementation were created by this documentation update.

### 8. Exact migration dependency verification — 11 Desember 2026

The 28 migration directories listed in §1 and the full Prisma schema on `main` were inspected directly. Exact verified edges and names:

- CapacityAllocation correction removes `capacity_allocations_booking_departure_fkey` before its supporting `bookings_id_departure_id_key`, after catalog dependency preflight; independent Booking and Departure FKs remain.
- M1A telah menghapus `temporary_restricted_uploads`, constraint/index KTP_FRONT, dan dependency KTP pada deferred checkout functions dari `main`; checkout contexts/slots, identity/version guards, `registered_address_ciphertext`, dan RestrictedEvidence generik tetap dipertahankan.
- SG-008 has five existing CMS/Catalog association triggers; `CMS_CONTENT` and SiteConfigurationRevision media already exist. Team Directory adds a sixth association guard. Existing MediaAsset identity/visibility, UploadIntent lifecycle, and Finance claim/source guards must be preserved.
- RefundPayout, RefundPayoutAttempt, Expense, OutboxMessage, DataRetentionPolicy, LegalHoldCase, polymorphic LegalHoldSubject, PaymentException/Application/Resolution/return-payout-attempt, Payment-owned `refund_payout_exceptions`, typed reconciliation sources/reversals, participant allocation/refund source ledger, and public access grants sudah tersedia pada `main`. Gap persistence yang tersisa meliputi typed RetentionSubject/Assignment, direct typed Legal Hold linkage, FinanceEvidenceArchive/source-map, MediaAsset lifecycle columns, dan M3D report export.
- `users.status=INVITED`, `user_invitations`, dan `password_reset_tokens` tersedia pada Prisma/migration `main` melalui M2B. TeamMemberProfile/revision/media masih belum tersedia pada `main` dan berada pada PR #137; DepartureCrewRosterEntry tersedia melalui M2E. CrewProfile dan Departure tersedia; CrewAssignment (bila tercatat pada schema legacy) tetap merupakan target deferred yang terikat pada TripExecution dan tidak digunakan/dibuat/dibaca/diubah/diekspose pada NUN V1.
- Typed reconciliation empat sumber canonical (termasuk SYSTEM_IMPORT provenance dan `reconciliation_reversals`) tersedia pada `main` melalui M3C. Finance export `finance_report_export_jobs` belum tersedia dan tetap menjadi paket M3D setelah M3C; export lifecycle tidak bergantung pada MediaAsset proof archive.

This confirms schema dependencies only. It does not claim production database deployment or populated-data compatibility, and it does not authorize migration/runtime implementation. No Prisma schema, migration SQL, database, or runtime code was changed/run by this documentation update.

### 9. Target DDL contract status correction — 11 Desember 2026

The Logical Schema, target DDL, Data Dictionary, API, Transaction Specification, and Identity Security docs now align on the following complete design targets:
- `user_invitations` and `password_reset_tokens`;
- Payment-owned `refund_payout_exceptions` separately from PAY-EXCEPTION-001;
- four-source typed `reconciliation_records` refinement and append-only `reconciliation_reversals`, including internal SYSTEM_IMPORT provenance;
- `finance_report_export_jobs` with requester-only access, immutable scope/filter/metric snapshot, REPEATABLE READ `data_as_of`, database-time lease/fencing, private encrypted artifact, expiry and cleanup.

These are contract-complete design targets, not existing Prisma models or deployed tables. M3D Finance export follows M3C reconciliation and is independent of M4C Finance proof archive. No migration/runtime implementation is claimed.

### 10. Final sweep baseline confirmation — 12 Desember 2026

PR #82, #83, #84, #85, #87, #88, #91, #92, #93, #94, #95, #96, dan #97 hanya menyentuh dokumentasi dan telah merged. Verifikasi source `main` pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` menunjukkan 114 Prisma models/tables dan 28 migration directories; angka 100/876/delapan adalah snapshot historis sebelum PR #128–#136. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4`; run tersebut memvalidasi clean PostgreSQL 18.7 migration/catalog, Prisma, lint, typecheck, tests, dan build. Tidak ada populated-client preflight, production deployment, runtime workflow, provider integration, atau restore evidence yang disimpulkan dari CI ini. Tidak ada Prisma schema atau migration yang diubah oleh final sweep.

- PR #98 merupakan docs-only; Main CI #2201 SUCCESS pada exact main commit `d675549aaffba592c9bc03fd79923d2fa11698a4`. Baseline schema terkini adalah 114 model/tabel dan 28 migration directories; angka 100/876/delapan merupakan snapshot historis.

## Schema audit dan catalog evidence

<!-- consolidated-source: docs/domain/schema-ddl-audit.md -->

> Provenance dipertahankan dari `docs/domain/schema-ddl-audit.md`. Isi identik persis dengan target dilewati; source tetap ada sampai crosswalk AC-MAP/AC-REM ditinjau.

## Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> **Provenance historis — status 15 Desember 2026.** Snapshot ini dipertahankan untuk jejak audit dan bukan baseline `main` terkini. Pernyataan PR #137 unmerged/PR-only serta hitungan 114 models/28 migrations telah disupersede oleh §1–§4 di atas (main 17 Desember 2026: 120 models/37 migrations). Gunakan Data Dictionary/DDL untuk physical contract dan T untuk progres aktif.

> Status audit 15 Desember 2026. `main` pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memiliki 114 Prisma models/tables dan 28 migration directories; CI post-merge #2659 SUCCESS. Branch PR #137 memiliki 120 models dan 37 migration directories, tetapi PR masih Draft/Open dan belum digabung. Perubahan PR #137 tidak boleh dianggap sebagai bagian dari `main`.

### 1. Tujuan dan sumber kebenaran

Dokumen ini memeriksa konsistensi Logical Schema, Data Dictionary, DDL Design, Prisma Schema, dan migration SQL. Dokumen ini tidak menggantikan keputusan bisnis, kontrak API, atau bukti runtime.

- Keputusan bisnis NUN: [Register Keputusan Bisnis](../business/client-decisions-and-open-items.md) dan [Alur Bisnis](../business/business-workflows.md).
- Relasi dan invariant domain: [Logical Schema](./postgresql-logical-schema.md) dan [Spesifikasi Transaksi](./transaction-specifications.md).
- Tipe, nullability, dan objek fisik: [Data Dictionary](./postgresql-data-dictionary.md), [DDL Design](./postgresql-ddl-design.md), Prisma Schema, dan migration SQL.
- Allowlist status/transisi: [Katalog Status dan Lifecycle](domain-model-and-data-ownership.md).

Jika ada perbedaan, status schema harus ditentukan dari Prisma dan migration `main` yang benar-benar tersedia; desain target atau dokumen PR yang belum digabung tidak boleh disebut sebagai implementasi `main`.

### 2. Baseline schema dan status paket

| Paket | Status pada `main` | Batas yang masih perlu dibuktikan |
|---|---|---|
| M1A — SG-001 cleanup | Menghapus `TemporaryRestrictedUpload`, upload KTP, guard `KTP_FRONT`, dan dependency deferred checkout terhadap evidence. Nama alamat menjadi `registered_address_ciphertext` dengan ciphertext dipertahankan. | Populated-database dan inventaris object historis sebelum deployment klien; runtime checkout tetap terpisah. |
| M1B — DP/Booker integrity | DP `DEPOSIT_AND_BALANCE` tepat 50%; Booker `full_name` wajib nonblank. | Preflight kewajiban historis; tidak boleh mengubah nominal uang lama secara otomatis. |
| M1C — CapacityAllocation | FK komposit historis yang menghalangi reschedule telah dihapus; FK Booking dan Departure independen dipertahankan. | Runtime wajib memastikan allocation ACTIVE cocok dengan `Booking.departure_id`; allocation RELEASED boleh menunjuk Departure historis. |
| M1D — Refund payout | Satu payout sukses per Refund ditegakkan oleh unique constraint. | Preflight data lama untuk duplikasi payout sukses. |
| M2A — Public access grants | Persistence grant akses Booker dan Private Trip Request tersedia pada `main`. | Cookie issuance, public read/accept/decline, revocation runtime, dan E2E harus dinilai terpisah. |
| M2D — Participant lifecycle | Status `ACTIVE/CANCELLED/FORFEITED`, scope cancellation `BOOKING/PARTICIPANT`, relasi peserta, dan constraint aktif tersedia pada `main`. | Runtime transaction, locking, idempotency, dan E2E pembatalan/forfeiture. |
| M2E — Departure crew roster | `CrewProfile` dan `DepartureCrewRosterEntry` tersedia pada `main`; roster administratif sederhana tidak memiliki workflow konfirmasi kru. | Bukti UI Admin dan E2E; tidak ada handoff ke `CrewAssignment`. |
| M2G — Audit provenance | Perubahan actor provenance AuditEvent tersedia pada `main`. | Konsistensi pemakaian actor provenance pada setiap use case runtime. |
| M3A — Participant allocation | Ledger alokasi immutable per peserta, adjustment append-only, Refund peserta, dan sumber transaksi DP/BALANCE tersedia pada `main`. | Orchestration runtime, locking, adjustment operations, attribution preflight, dan E2E. |
| M3B — PaymentException | Persistence dan lifecycle receipt, application, resolution, serta return-payout attempt tersedia pada `main`. | Adapter Midtrans, alur Admin exception, proof upload, dan E2E. |
| M3B2 — RefundPayoutException | Persistence/lifecycle exceptional payout cash-out tersedia pada `main` dan tetap Payment-owned. | Integrasi provider, proof runtime, dan E2E. |
| M3C — Typed reconciliation | Typed source refinement dan lifecycle rekonsiliasi tersedia pada `main`. | Importer/exporter, rekonsiliasi statement nyata, dan E2E deployment. |
| M3E/M3F | Expense void dan FinanceAdjustment reversal/idempotency tersedia pada `main`. | Integrasi UI/operasional dan bukti E2E sesuai readiness. |

### 3. Invariant bisnis yang harus tercermin pada schema

- Satu Booking memiliki satu `PaymentObligation` agregat. Pilihan pembayaran pelanggan NUN V1 hanya FULL 100% atau DP tepat 50% lalu satu pelunasan seluruh sisa.
- Transaksi provider tetap agregat per Booking. `PaymentTransactionParticipantAllocation` adalah ledger internal untuk paid-share, remaining amount, refund, dan forfeiture; bukan transaksi provider atau status pembayaran publik per peserta.
- `PaymentSubmission` dan `PaymentVerification` adalah ekstensi generik pembayaran manual untuk instalasi lain; keduanya bukan alur pembayaran NUN V1 Midtrans. NUN V1 tidak memiliki upload bukti pembayaran pelanggan atau `PAYMENT_PROOF` pada checkout.
- Peserta memiliki lifecycle `ACTIVE`, `CANCELLED`, dan `FORFEITED`. Peserta terminal dikeluarkan dari manifest dan collectible balance; pembatalan satu peserta tidak otomatis membatalkan peserta lain atau melepas CapacityAllocation.
- Refund peserta memakai policy snapshot H-14+ 100%, H-13 sampai H-7 50%, dan di bawah H-7 sampai H-0 0% dari paid-share peserta. Satu Refund memiliki satu payout sukses; attempt gagal tetap dicatat.
- Pelunasan yang belum selesai sampai H-3 menyebabkan peserta terkait `FORFEITED`; paid-share hangus tanpa refund dan unpaid remainder tidak lagi ditagih. Status Booking dan gross PaymentObligation tidak ditulis ulang untuk menyamarkan fakta historis.
- NUN V1 tidak memiliki attendance/check-in, present/absent, actual-departure, atau PRE_TRIP readiness persistence. Kolom nullable attendance historis pada Departure History dipertahankan hanya untuk kompatibilitas schema dan tidak diisi.
- Foto/scan KTP tidak dikumpulkan. NIK diketik sebagai teks dan dienkripsi sebelum persistence; `registered_address_ciphertext` adalah alamat terdaftar yang diketik, bukan file KTP.

### 4. Batas `main` dan PR #137

> Snapshot audit ini direfresh pada 17 Desember 2026: PR #137 telah merged. Setiap paragraf setelah subheading historis di bagian ini yang menyebut branch PR-only/unmerged harus dibaca sebagai provenance 6–15 Desember, bukan status terkini. Status terkini hanya pada §§1–3 dan register T.

#### Sudah tersedia pada `main`

- Baseline 114 Prisma models/tables dan 28 migration directories.
- M1A–M1D, M2A, M2D, M2E, M2G, M3A, M3B, M3B2, M3C, M3E, dan M3F sesuai cakupan paket masing-masing.
- SG-008 purpose isolation baseline: purpose MediaAsset, association-purpose guard, publication guard, dan financial claim guard yang sudah ada pada `main`.
- M3D Finance export, typed RetentionSubject/Assignment dan direct Legal Hold subject linkage, Finance evidence archive/source map, serta archive/worker lifecycle bukan bagian dari paket yang dinyatakan tersedia pada `main` dalam audit ini.

#### Hanya pada branch PR #137 sampai PR digabung

- Penambahan Media Runtime termasuk lifecycle/latch/tombstone dan runtime filesystem lokal dengan ClamAV.
- Team Directory: schema, migration, API backend, CMS/public read backend, dan media association profil.
- Branch memiliki 120 Prisma models dan 37 migration directories. Angka ini bukan baseline `main`.
- CI clean migration pada PR tidak menggantikan populated-database preflight, provider/object inventory, staging E2E, atau deployment evidence.

### 5. Temuan rekonsiliasi lintas dokumen

1. DDL Design masih memuat beberapa inventaris historis 100 tabel. Pemindaian token menunjukkan nama seluruh 114 model/tabel `main` disebut di Data Dictionary dan DDL Design, tetapi ini bukan bukti bahwa setiap field, tipe, nullability, constraint, index, dan migration sudah dipetakan; pemeriksaan field-level penuh tetap terbuka. Schema tambahan PR #137 harus dipetakan terpisah sebagai PR-ONLY.
2. Data Dictionary dan Logical Schema harus mempertahankan status M2A/M2D/M2E/M3A/M3B/M3B2/M3C/M3E/M3F yang tersedia pada `main`; jangan menghidupkan kembali klaim bahwa migration tersebut belum ada.
3. Referensi KTP legacy hanya boleh menjelaskan nama/artefak historis. Tidak boleh ada instruksi migration cleanup KTP tambahan pada `main`; M1A sudah menyelesaikannya.
4. FK komposit CapacityAllocation yang lama tidak lagi menjadi blocker reschedule setelah M1C. Jangan menambahkan kembali unique/FK komposit yang menghalangi allocation RELEASED menyimpan Departure historis.
5. `PAYMENT_PROOF` dan `PaymentSubmission` hanya boleh dijelaskan sebagai capability generik instalasi manual-payment; jangan memetakannya sebagai jalur pembayaran pelanggan NUN V1.
6. Kolom `was_present`, `actually_departed`, dan `attendance_recorded_at` pada snapshot historis adalah kolom kompatibilitas nullable; bukan kontrak attendance V1.

### 6. Gap schema dan bukti yang masih diperlukan

- Tuntaskan cross-check field-level 114 Prisma models/tables `main` terhadap Logical Schema, Data Dictionary, DDL Design, dan migration SQL; daftar nama model/tabel saja tidak menutup gap.
- Rekonsiliasi final schema/migration Media Runtime dan Team Directory pada branch PR #137; jalankan clean migration/catalog assertion dan populated-database preflight sebelum deployment.
- Runtime Booking/checkout dan Private Trip belum dapat dinyatakan siap hanya karena persistence M1/M2 tersedia. Perlu validasi NIK/usia, grant cookie, transaksi kapasitas, PaymentObligation, dan E2E.
- Integrasi Midtrans, callback/Get Status, exception handling, refund orchestration, dan rekonsiliasi provider tetap merupakan gerbang runtime/provider terpisah.
- Finance export M3D, generic typed RetentionSubject/Assignment untuk Booking/Participant, direct typed Legal Hold linkage, Finance evidence archive/source map, serta generic Booking/Participant worker/archive/delete lifecycle memerlukan paket schema/runtime terpisah dan preflight yang sesuai. PR #137 hanya menambahkan RetentionSubject/Assignment polymorphic serta cleanup worker untuk `MEDIA_ASSET`.
- Populated database, storage provider, KMS/key recovery, staging, production deployment, backup/restore drill, dan monitoring belum dibuktikan oleh clean CI migration.

### 7. Batas bukti

CI #2659 SUCCESS pada baseline `main` membuktikan jalur migration/catalog yang diuji pada database kosong dan task CI terkait. CI tidak membuktikan populated production upgrade, data lama, object storage provider, browser E2E, Midtrans merchant/webhook, backup/restore production, atau deployment.

Status PR #137 harus selalu dibaca dari head dan CI run yang sama. Pada saat audit ini, PR masih Draft/Open/Unmerged dan CI untuk head terbaru belum dinyatakan SUCCESS.

### 8. Keputusan audit

Schema `main` telah memiliki fondasi M1–M3 yang disebutkan di atas, tetapi hal tersebut bukan persetujuan production atau klaim seluruh runtime Booking/Payment siap. PR #137 tetap terpisah sampai review diff, CI exact-head, populated-database preflight, dan bukti runtime/deployment yang relevan selesai. Tidak ada migration production yang diklaim telah dijalankan.

## Populated database dan deployment readiness

<!-- consolidated-source: docs/domain/ddl-readiness-and-open-decisions.md -->

> Provenance dipertahankan dari `docs/domain/ddl-readiness-and-open-decisions.md`. Isi identik persis dengan target dilewati; source tetap ada sampai crosswalk AC-MAP/AC-REM ditinjau.

## Kesiapan DDL dan Keputusan Terbuka

> **Provenance historis — audit 6–15 Desember 2026.** Snapshot 114 models/28 migrations dan CI lama di bawah tidak mewakili baseline setelah PR #137. Keputusan bisnis tetap merujuk D2; status source schema terkini merujuk §§1–§4 di atas; populated database/environment tetap NOT VERIFIED tanpa bukti per instalasi.

> Status: verifikasi source `main` setelah PR #138 menunjukkan 114 Prisma models/tables dan 28 migration directories pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Perbandingan source pada branch dokumentasi PR #98 hanya menunjukkan perubahan dokumentasi dan tidak mengubah Prisma/schema/migration pada PR tersebut. Ini adalah catatan historis dan tidak menggambarkan migration M1–M3 yang kemudian digabung ke `main` melalui PR #128–#138. PostgreSQL 18.7 clean migration/catalog assertion, SG-008/SG-003 behavior probes, Prisma validation/generation, lint, typecheck, tests, dan build lulus pada CI tersebut. Belum ada deployment production. Dokumen ini memisahkan fondasi teknis dari keputusan bisnis NUN dan gerbang runtime/provider.

### 1. Kondisi desain saat ini

- Prisma `main` memiliki **114 models dan 28 migration directories** pada baseline terbaru. Logical Schema dan Data Dictionary telah direkonsiliasi terhadap banyak perubahan M1–M3; pemetaan DDL 100 tabel adalah snapshot historis dan cakupan seluruh 114 model belum boleh dinyatakan lengkap sebelum cross-audit DDL selesai.
- DDL Design masih membawa pemetaan historis 100 tabel; cakupan terhadap 114 Prisma models/tables pada `main` terkini harus direkonsiliasi ulang sebelum dianggap lengkap. Main memiliki 28 migration directories; migration penutupan scope SG-003 tidak menambah tabel/kolom dan hanya menambahkan CHECK scope ON_TRIP/POST_TRIP yang fail-closed.
- Angka katalog 187 foreign key, 122 unique index non-primary, 48 indeks operasional, 198 CHECK, dan 53 trigger berasal dari snapshot historis 100 tabel. Setelah migration M1–M3 pada `main`, hitungan katalog rinci belum diverifikasi ulang; jangan gunakan angka historis tersebut sebagai baseline saat ini.
- Workflow CI menjalankan Prisma validation/client generation, migration deploy, PostgreSQL catalog assertions, lint, typecheck, tests, dan build. Status setiap perubahan harus mengacu pada run CI yang spesifik.
- Tidak ada production deployment. Lulus CI membuktikan migration dapat diterapkan pada database kosong dan katalog yang diharapkan tersedia, bukan bahwa seluruh perilaku runtime/concurrency atau kesiapan produksi sudah tervalidasi.
- Scope NUN ADVENTURE V1 tetap mengecualikan merchandise, penyewaan alat mandiri, dan transportasi/armada mandiri.
- Add-on hanya layanan pelengkap perjalanan. Transportasi boleh menjadi fasilitas/komponen paket atau quotation untuk semua format perjalanan jika sesuai itinerary; penginapan boleh menjadi komponen quotation Private Trip Camping. Tidak ada rental/transportasi mandiri.

### 2. Keputusan yang sudah cukup untuk menjadi baseline desain

| Area | Baseline yang dipakai | Catatan |
|---|---|---|
| Arsitektur aplikasi | Modular monolith, satu backend API per instalasi klien | Public website dan Admin Dashboard adalah frontend/origin berbeda |
| Admin dan Finance | Satu Admin Dashboard; Finance modul tersendiri dengan permission independen | Tidak ada subdomain Finance pada V1 |
| Database | PostgreSQL 18.7 sebagai baseline V1; satu database per instalasi klien | Pin image mayor 18 dan patch yang diuji; evaluasi upgrade patch terjadwal |
| PK | UUID dengan `gen_random_uuid()` bila tersedia pada versi target | Tidak menambah extension hanya untuk UUID pada versi yang mendukung fungsi bawaan |
| Waktu | `timestamptz` untuk waktu absolut, `date` untuk tanggal kalender | Simpan dan bandingkan waktu secara konsisten |
| Uang | `numeric(14,2)` dan kode mata uang eksplisit | Hindari floating point |
| Persentase | `numeric(7,4)` | Batas nilai tetap diperiksa domain/constraint |
| Status | `varchar` dengan CHECK allowlist | Tidak menggunakan PostgreSQL ENUM pada V1 |
| FK/delete | RESTRICT sebagai default; tidak ada CASCADE global | Penghapusan hanya melalui use case dan relasi yang aman |
| Transaksi | READ COMMITTED + conditional UPDATE/row-level lock | SERIALIZABLE bukan default; retry hanya untuk kasus yang dirancang |
| Kapasitas | Alokasi dan Booking atomik; operasi idempoten | Open Trip per peserta; Private Trip mengikuti capacity unit Departure |
| Immutable | Snapshot, payment facts, history, audit, dan finance adjustment append-only | Runtime DB role tidak diberi UPDATE/DELETE pada tabel append-only |
| Integrasi eksternal | Transactional outbox setelah commit | Jangan panggil email/webhook saat transaksi utama belum commit |

### 3. Keputusan bisnis yang dapat dikonfigurasi dan tidak memblokir bentuk dasar DDL

Nilai berikut tidak boleh di-hardcode atau dibuat sebagai default aktif. Struktur dapat menyimpannya sebagai konfigurasi/policy dan snapshot.

| Keputusan | Perlakuan skema | Gerbang sebelum produksi |
|---|---|---|
| Payment plan | FULL 100% atau DEPOSIT_AND_BALANCE dengan satu DP agregat per Booking tepat 50%; balance adalah seluruh sisa kewajiban | Semua Open Trip dan Private Trip mendukung DP; FULL juga tersedia. Pelunasan wajib H-3 sebelum keberangkatan |
| Tenggat DP/pelunasan | Timestamp deadline nullable pada kewajiban/tahap yang relevan | Deadline H-3 dan forfeiture peserta telah ditetapkan. Expiry semua tahap transaksi Midtrans mengikuti konfigurasi/response provider yang diverifikasi; tidak ada TTL lokal 15 menit. Late-payment direkonsiliasi tanpa auto-reactivation. |
| Kebijakan refund | Persentase/policy pembatalan peserta yang telah dikonfirmasi disimpan sebagai policy berversi dan snapshot Booking; jangan seed angka contoh | NUN menyediakan/menyetujui redaksi konten final untuk dipublikasikan dan ditampilkan sebelum checkout; persentase bisnis tidak menunggu keputusan ulang |
| Pembatalan dan forfeiture | Pembatalan peserta mengikuti jadwal refund/forfeiture yang telah dikonfirmasi; pembatalan Departure oleh NUN mengikuti 100% refund atau reschedule tanpa biaya; remedy setelah TripExecution ABORTED adalah SOP offline | Pertahankan policy/snapshot dan lifecycle terpisah; tidak ada persentase biaya pembatalan baru yang menunggu keputusan NUN untuk V1 |
| Pilihan FULL/DP | Payment plan tersimpan pada kewajiban | CONFIRMED: semua produk Open Trip dan Private Trip mendukung DP; FULL tetap tersedia |
| Booking/payment-instruction expiry | Target additive `PaymentInstruction.provider_expires_at` menyimpan expiry Midtrans yang diverifikasi; `valid_until` legacy bukan sumber kebenaran provider | Implementasikan persistence expiry provider, Get Status/callback reconciliation, expiry/kapasitas/revoke atomik hanya setelah provider expiry terkonfirmasi, tanpa TTL lokal; kebijakan H-3 tetap dipisahkan |
| Private Trip temporary hold | Tidak ada hold default; request/offer tidak menahan kapasitas | Jika ingin hold, tentukan durasi, trigger, pelepasan, dan expiry sebelum fitur diaktifkan |
| Laporan Finance | Finance V1 adalah finance-lite: catatan biaya, penyesuaian, rekonsiliasi, dan sumber transaksi dipisahkan; bukan general ledger atau mesin akuntansi/pajak | Jangan menyebut output V1 sebagai laporan akuntansi formal; kas/akrual, pengakuan pendapatan, pajak, dan format akuntansi formal berada di luar scope V1 |

### 4. Rekonsiliasi baseline dan gerbang engineering sebelum go-live

#### 4.1 Model Departure Private Trip
- [x] Model mendukung satu atau beberapa rombongan per Departure tanpa kardinalitas hardcoded.
- `capacity_unit=GROUP`; `capacity_total=1` untuk jadwal khusus satu rombongan, atau lebih besar bila beberapa rombongan boleh berbagi jadwal. Satu Booking mengalokasikan satu unit GROUP dan participant_count menyimpan jumlah orang.
- [x] PrivateTripOffer menyimpan snapshot jadwal yang ditawarkan, Meeting Point (referensi + snapshot bila dipilih), itinerary khusus, line, harga, dan terms. Detail dapat disusun NUN; perubahan setelah SENT membuat revisi baru.

#### 4.2 Komponen transportasi dan penginapan dalam paket/quotation
- [x] Transportasi sebagai fasilitas/komponen paket atau quotation dapat digunakan untuk semua format perjalanan jika sesuai itinerary.
- [x] Penginapan dapat dicatat sebagai komponen quotation Private Trip Camping.
- Konten rincian komponen paket/quotation disediakan NUN melalui CMS/Catalog; pengelompokan laporan Finance menggunakan kategori generik yang dirancang ZiroCraft.
- [x] Kategori baris quotation sudah terstruktur sebagai `TRIP_SERVICE`, `TRANSPORT`, atau `LODGING`; baris menyimpan deskripsi, kuantitas, dan harga.
- NUN mengisi rincian biaya/komponen Camping melalui CMS/Catalog atau quotation; tidak memerlukan perubahan schema khusus untuk setiap jenis biaya.
- [x] Pastikan transportasi dalam paket tidak berubah menjadi rental kendaraan mandiri; tidak ada armada, sopir, rental, atau inventaris penginapan mandiri.
- Batas tetap: tidak ada modul armada, kendaraan, pengemudi, rental kendaraan, inventaris penginapan, atau transaksi sewa mandiri.

#### 4.3 Penyesuaian harga titik kumpul
- [x] Kolom `price_adjustment` memakai numeric bertanda agar dapat menyimpan nilai positif, nol, atau negatif tanpa mengunci arti bisnis.
- Default V1 adalah nol; tidak ada biaya tambahan yang diasumsikan. Jika NUN kelak mengonfigurasi penyesuaian, nilai dan cakupan per peserta/Booking disimpan pada snapshot harga saat checkout. Ini tidak menghambat desain V1.

#### 4.4 Peserta dan PII
- [x] Field peserta dan emergency contact ditetapkan: nama sesuai KTP, tanggal lahir, NIK 16 digit, gender, WhatsApp peserta, alamat sesuai KTP untuk SIMAKSI, kode booking pendakian/SIMAKSI, tanpa upload foto KTP, emergency contact name/relationship/phone. WNI-only adalah eligibility policy V1 dan tidak dikirim sebagai field nationality/region. Health/allergy notes optional.
- [x] Setiap peserta memiliki record individual; Data Pemesan terpisah dari data peserta. Satu Booker dapat mengisi seluruh form peserta dalam satu sesi checkout website; tidak ada konfirmasi individual, participant intake link, delivery channel, atau OTP.
- [x] Participant Reference stabil terpisah dari Booking/Payment/Departure Reference; identitas sensitif terenkripsi dan tidak menjadi primary key.
- [x] Akses participant PII dibatasi melalui backend permission; manifest/history tidak menyalin NIK penuh atau dokumen.
- [x] Baseline DataRetentionPolicy versioned dan LegalHoldCase/subject sudah dimodelkan pada main. Generic RetentionSubject + RetentionAssignment, typed FK, policy-version provenance, per-target propagation, dan Legal Hold race contract merupakan target desain yang terdokumentasi pada branch dokumentasi; schema `main` belum memiliki model generik tersebut. PR #137 hanya menambah RetentionSubject/Assignment polymorphic untuk MediaAsset cleanup, bukan generic Booking/Participant retention. Durasi dan dasar hukum per kategori tetap menunggu NUN/legal owner.
- [x] Field peserta baseline telah ditetapkan berdasarkan referensi Tiga Dewa Adventure dan keputusan user; kebutuhan dokumen tambahan spesifik gunung/izin tetap hanya ditambahkan bila ada persyaratan resmi baru.

#### 4.5 Pembayaran, pembatalan kapasitas, dan refund

- [x] FULL = 100%; DEPOSIT_AND_BALANCE = DP tepat 50% (nominal dihitung server-side dan dibulatkan ke dua desimal) dan balance adalah seluruh sisa kewajiban.
- [x] M1B pada main sudah menegakkan CHECK DP tepat 50%. Guard legacy rentang 50% sampai kurang dari 100% telah disupersede; tidak diperlukan migration tambahan untuk batas DP.
- [x] Nominal tahap divalidasi server-side; DP tepat 50%, balance adalah seluruh sisa kewajiban.
- [x] Policy bisnis hanya DP tepat 50%; CHECK M1B pada main sudah membatasi DP tepat 50%; tidak ada migration tambahan untuk memperketat batas DP. Migration wajib preflight kewajiban lama dan berhenti bila menemukan DP bukan 50%; jangan mengubah riwayat nominal secara otomatis. Client hanya memilih payment plan dan application service menghitung DP otomatis.
- [x] Ledger alokasi immutable per peserta, adjustment append-only, relasi Refund ke peserta, dan sumber multi-transaksi DP/BALANCE telah tersedia pada schema/migration `main` melalui M3A. Runtime orchestration, adjustment operations, locking, dan acceptance evidence tetap harus dinilai terpisah.
- [x] PaymentException, PaymentExceptionApplication, PaymentExceptionResolution, dan return-payout attempt telah tersedia pada schema/migration `main` melalui M3B. Ketersediaan persistence tidak otomatis menyatakan seluruh alur API/provider runtime selesai.
- [x] Setiap payout sukses wajib memiliki payout_reference dan proof_media_asset_id; M1D pada `main` menegakkan satu payout sukses per Refund dengan UNIQUE (`refund_id`) dan amount tepat sama dengan approved_amount.
- [x] Payout parsial terhadap approved_amount dan multiple successful payout dinonaktifkan pada baseline V1. Nilai Refund boleh parsial terhadap paid-share peserta sesuai policy; satu payout sukses harus sama dengan approved_amount. M1D telah menegakkan UNIQUE (`refund_id`) pada `main`; percobaan gagal tetap dicatat terpisah.
- [x] Kebijakan pembatalan peserta mengikuti Tigadewa: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait.
- Mekanisme pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering ZiroCraft; tidak perlu meminta NUN menentukan urutan lock atau mekanisme database.
- [x] Dampak pembatalan per peserta telah ditetapkan dan persistence lifecycle peserta serta scope BOOKING/PARTICIPANT tersedia pada `main` melalui M2D. Runtime transaction/locking dan populated-database preflight tetap merupakan gerbang terpisah.
- [x] Pembatalan oleh NUN dipisahkan dari pembatalan peserta. Pilihan pelanggan adalah refund 100% dari dana yang telah diterima tanpa potongan atau reschedule ke tanggal lain tanpa biaya tambahan.
- [x] Refund V1 dikelola Admin melalui Dashboard setelah pelanggan menghubungi kanal resmi; tidak ada public refund request form. Refund payout dilakukan melalui API Midtrans hanya bila metode mendukung; jika tidak, Admin mencatat pengembalian manual dengan bukti transfer dan reference.
- [x] Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, tanpa biaya tambahan, harga sama, mengikuti ketersediaan.
- [x] Forfeiture H-3: peserta yang tidak melunasi sampai tenggat, slot, dan seluruh paid-share peserta hangus tanpa refund; tidak ada toleransi otomatis karena masih berkomunikasi.
- [x] Pembatalan H-0 termasuk rentang di bawah H-7 dan menghasilkan refund 0% serta slot peserta hangus.
- SLA refund publik tidak dijanjikan pada V1; proses pengembalian dana dicatat Admin dan dapat ditangani manual sesuai kemampuan metode pembayaran.
- [ ] NUN menetapkan durasi retensi data per kategori dan dasar hukum/operasional khusus yang wajib dipenuhi.
- [x] Gerbang paid checkout adalah tanggung jawab engineering: checkout berbayar production wajib diblokir sampai kebijakan refund resmi tersedia, dipublikasikan, ditampilkan, disetujui pelanggan, dan disimpan sebagai snapshot versi. Isi kebijakan tetap disediakan dan disetujui NUN.
- Aktor/permission untuk menyetujui pembatalan dan refund ditetapkan melalui desain RBAC dan separation of duties oleh ZiroCraft; tidak menjadi pertanyaan desain untuk NUN.
- Aturan uang dan aturan kapasitas tetap terpisah. Status DP hangus tidak otomatis menentukan status CapacityAllocation.

#### 4.6 Profil Tim dan Pemandu — tambahan scope 10 Desember 2026

- [x] Keputusan scope V1 disetujui Owner dan termasuk nilai proyek Rp7.800.000; profil dikelola Admin sebagai konten CMS terstruktur.
- [x] Bentuk aggregate konseptual ditetapkan: `TeamMemberProfile`, `TeamMemberProfileRevision`, dan `TeamMemberProfileRevisionMedia`; terpisah dari `CrewProfile` dan `DepartureCrewRosterEntry`.
- [x] Field editorial, kategori, slug, status aktif/arsip, draft/published pointer, revision immutable, dan asosiasi media `CMS_CONTENT` terdokumentasi pada Logical Schema, Data Dictionary, dan DDL Design.
- [x] Kontrak target Admin/public API, permission, audit, WhatsApp CTA, dan acceptance test tersedia pada dokumen terkait.
- [x] Schema/migration, FK komposit owner-revision, status/constraint publikasi, indeks, relasi media, serta TeamMemberProfile Admin/Public backend tersedia pada branch PR #137; belum tersedia pada `main` sebelum merge.
- [ ] Sebelum merge/deployment, lakukan diff review, populated-database/storage preflight, verifikasi role mapping, dan bukti staging.
- [ ] Integrasi Admin UI dan public directory/detail UI pada repository frontend, serta browser E2E lintas backend/frontend, tetap pekerjaan terpisah.
- [ ] CTA hanya membuka WhatsApp dengan nomor resmi SiteConfiguration dan template NUN; tidak membuat Booking, PrivateTripRequest, Offer, kapasitas, pembayaran, atau assignment.

### 5. Verifikasi teknis setelah baseline migration

| Area | Kondisi aktual | Pekerjaan tersisa |
|---|---|---|
| PostgreSQL | PostgreSQL 18.7 dipakai pada CI | Pastikan provider produksi mendukung major 18 dan tetapkan patch upgrade |
| Migration | 28 migration directories pada `main` berhasil divalidasi melalui clean PostgreSQL migration/catalog CI | Uji upgrade path dari versi schema sebelumnya dan populated-target preflight sebelum deployment klien |
| Schema catalog | Main CI catalog assertions menegakkan minimum pasca-M3B2: 113 application tables/PK, 232 FK (49 composite), 151 non-primary unique indexes (29 partial/expression), 66 operational indexes, 234 CHECK constraints, dan 84 user triggers | Audit ulang hitungan katalog aktual setelah migration tambahan; jangan gunakan snapshot historis 100 tabel sebagai angka terkini |
| Prisma | Validate dan generate lulus di CI | Pertahankan schema/client sinkron pada setiap perubahan |
| Locking kapasitas | Desain memakai conditional update/row-level lock pada Departure | Tambahkan integration/concurrency tests pada kuota terakhir dan reconciliation counter |
| Locking pembayaran/refund | Urutan lock kanonis terdokumentasi | Tambahkan parallel submission, verification, refund-ceiling, satu payout sukses per Refund (UNIQUE refund_id), dan payout-attempt retry tests |
| Immutable | Migration menambahkan trigger untuk snapshot/fakta historis dan one-time attempt finalization | Uji privilege runtime role tanpa UPDATE/DELETE untuk tabel append-only |
| Status allowlist | CHECK teknis dibuat dari katalog status/lifecycle | Uji transisi, aktor, permission, deadline, dan terminal-state behavior di application layer |
| Query/index | Partial/functional dan operational indexes sudah dibuat | Jalankan EXPLAIN ANALYZE pada query kritis dengan data representatif |
| Deployment | Belum ada production deployment | Seed/reference data, backup/restore, rollout, monitoring, rollback, dan incident runbook |

### 6. Informasi NUN yang masih diperlukan sebelum aktivasi tertentu

Tidak ada keputusan bisnis yang saat ini menunggu konfirmasi untuk desain sistem Core V1. Penanganan peserta dan remedy komersial bila TripExecution ABORTED setelah perjalanan dimulai merupakan SOP/internal NUN di luar workflow Core; Core hanya mencatat lifecycle ABORTED dan Departure History, tanpa refund/kompensasi/reschedule otomatis atau perubahan Booking, Payment, Refund, maupun CapacityAllocation. Perlakuan unpaid remainingAmount peserta CANCELLED sebelum H-3 telah dikonfirmasi pada 10 Desember 2026: unpaid remainder dikeluarkan dari collectibleBalance, tidak dialihkan ke peserta lain, dan paid-share mengikuti refund policy snapshot. Hal lain di bawah ini merupakan materi onboarding atau gerbang operasional sebelum aktivasi, bukan alasan untuk mengulang discovery:

1. **Retensi data:** NUN perlu memasok durasi dan dasar hukum/operasional per kategori sebelum production retention policy diaktifkan. ZiroCraft tetap menentukan mekanisme konfigurasi, Legal Hold, penghapusan, dan propagasi ke backup.
2. **Persyaratan dokumen per tujuan/izin:** hanya ditambahkan bila NUN menunjukkan ketentuan resmi spesifik dari otoritas tujuan. Tidak ada upload foto KTP pada NUN V1; checkout cukup meminta NIK.
3. **Kebijakan refund yang ditampilkan:** aturan bisnis sudah ditetapkan mengikuti Tigadewa dan disimpan sebagai snapshot saat Booking. NUN menyediakan/menyetujui redaksi konten final untuk ditampilkan melalui CMS; ini bukan keputusan ulang atas persentase refund.
4. **Materi onboarding:** kontak resmi, identitas visual/logo final, dan dokumen pendaftaran merchant Midtrans. Domain dan hosting dibeli terpisah oleh NUN.

SLA refund publik tidak dijanjikan pada V1. Penyesuaian harga Meeting Point default nol; bila kelak NUN mengonfigurasi nilai non-nol, perubahan dilakukan melalui konfigurasi dan snapshot harga, bukan pertanyaan yang menghalangi rancangan saat ini.

Pelepasan CapacityAllocation, urutan transaksi/locking, model exception under/overpayment, alokasi pembayaran internal per peserta, provider integration, serta kontrol audit merupakan tanggung jawab engineering ZiroCraft. Tidak perlu menanyakan mekanisme tersebut kepada NUN.

DP tepat 50%, FULL 100%, deadline pelunasan H-3, expiry Midtrans berdasarkan konfigurasi/response provider terverifikasi tanpa TTL lokal 15 menit, rekonsiliasi pembayaran terlambat, konfirmasi Booking setelah pembayaran awal terverifikasi, refund Tigadewa, reschedule, forfeiture H-3/H-0, dan input NIK tanpa upload KTP sudah CONFIRMED. Penanganan peserta/remedy setelah TripExecution ABORTED adalah SOP internal NUN di luar Core; unpaid share peserta CANCELLED sebelum H-3 telah CLOSED pada 10 Desember 2026. Pembayaran provider tetap agregat per Booking dan ledger alokasi internal per peserta menjadi dasar paid-share/refund/forfeiture. Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md).

### 7. Gerbang kesiapan database

- [x] Scope merchandise, rental alat, dan transportasi mandiri dikeluarkan.
- [x] Topologi Public Website, Admin Dashboard, API, dan posisi Finance didokumentasikan.
- [x] Baseline Logical Schema, Data Dictionary, DDL, dan Prisma pada main selaras pada snapshot historis sebelum PR #128–#136: 100 tabel / 876 kolom dan delapan migration; baseline `main` terkini memiliki 114 model dan 28 direktori migration, termasuk CHECK scope SG-003. Angka ini hanya baseline main; target design baru (termasuk RetentionSubject/RetentionAssignment) belum termasuk hitungan dan belum diimplementasikan.
- [ ] Pemetaan field, constraint, index, dan urutan migration pada DDL/Data Dictionary perlu dituntaskan terhadap baseline `main` terkini yang memiliki 114 Prisma models dan 28 direktori migration; hitungan nama tabel saja bukan bukti pemetaan field-level lengkap. `DepartureCrewRosterEntry` SG-004 dan `PublicBookingAccessGrant` M2A sudah memiliki persistence pada `main`; route/runtime, UI, dan E2E terkait tetap terpisah. Pelacakan kehadiran fisik bukan bagian V1.
- [x] Baseline tipe data, FK, delete policy, composite FK, CHECK, partial index, dan locking konseptual terdokumentasi.
- [x] Keputusan bisnis yang belum final dipisahkan sebagai konfigurasi/policy dan tidak dipaksakan menjadi default schema.
- [x] Katalog status/lifecycle teknis dikonsolidasikan.
- [x] Prisma baseline migration 0001 dibuat dan berhasil diterapkan.
- [x] SQL integrity migration 0002 dibuat dan berhasil diterapkan.
- [x] CI menjalankan PostgreSQL 18.7 clean migration deploy dan schema catalog assertions.
- [x] Prisma validation/client generation, lint, typecheck, tests, dan build lulus di CI.
- [ ] Integration/concurrency tests khusus kapasitas, konversi Offer, pembayaran, refund, expiry, Outbox, dan retention worker.
- [ ] Uji privilege runtime role untuk tabel append-only dan akses data sensitif.
- [ ] Upgrade-path test, seed/reference-data strategy, EXPLAIN ANALYZE, backup/restore, serta rollout/rollback production.

### 8. Urutan kerja berikutnya

1. Implementasikan backend modules berdasarkan ownership, API contracts, transaction boundaries, authorization, and acceptance tests yang sudah ditetapkan.
2. Setelah gerbang Docs-First dan otorisasi implementasi, prioritaskan alur Booking/Payment, CMS/Catalog termasuk TeamMemberProfile, manifest read model, dan Scheduling sesuai dependency. Restricted Evidence bukan kebutuhan aktif NUN V1; lifecycle hanya dibangun bila instalasi lain mengaktifkannya berdasarkan policy yang sah.
3. Implementasikan roster kru sederhana setelah schema/API contract dan migration disetujui.
4. Lengkapi integration/concurrency/security tests, provider/storage adapters, observability, backup/restore, dan deployment gates.
5. Jangan membangun attendance/check-in workflow; konfirmasi kehadiran dan koordinasi peserta tetap SOP NUN.

### Batas implementasi schema

- Persistence checkout SG-001, `RestrictedEvidenceRecord` generik, dan `PublicBookingAccessGrant` M2A tersedia pada schema `main`. Tidak ada unggahan foto KTP atau dependency evidence identitas pada intake NUN V1. Keberadaan persistence tidak membuktikan route checkout/grant, provider, atau E2E runtime telah tersedia.
- Persistence purpose MediaAsset dan upload intent SG-008 tersedia pada schema main.
- Persistence kesiapan PRE_TRIP bukan bagian dari V1.
- Manifest peserta diturunkan dari peserta Booking yang telah dikonfirmasi dan record CapacityAllocation yang eligible; tidak diperlukan tabel attendance atau API attendance.
- Persistence roster kru Departure sederhana SG-004 tersedia pada `main`; UI/admin integration dan bukti E2E tetap merupakan pekerjaan runtime terpisah.

### 9. Rekonsiliasi keputusan klien (6 Desember 2026)

- DP ditetapkan tepat 50%; FULL 100% tetap tersedia. Semua Open Trip dan Private Trip mendukung DP.
- Pelunasan paling lambat H-3 sebelum Departure.
- Data Pemesan dan data peserta dipisahkan; satu Booker dapat mengisi seluruh data peserta dalam satu sesi checkout, tanpa konfirmasi individual peserta. Field wajib dan perlindungan NIK/KTP dijelaskan pada register keputusan.
- Satu bootstrap Owner nyata per instalasi; tidak ada dummy accounts.
- Pembatalan oleh NUN: 100% refund dana yang telah diterima tanpa potongan atau reschedule tanpa biaya tambahan.
- Status keputusan yang belum selesai hanya mengikuti daftar pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Jangan menganggap item engineering sebagai PENDING NUN atau mengubah keputusan CONFIRMED menjadi default baru.

Lihat [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md) sebagai indeks keputusan canonical.

### 10. MediaAsset lifecycle migration readiness — snapshot sebelum PR #137 merged (superseded)

The target schema is not migration-ready merely because the clean baseline migration succeeds. Before implementation/activation, the following gates must be completed in order:

1. **Read-only inventory:** enumerate every MediaAsset/UploadIntent row, every CMS/Catalog/Finance reference, all four typed Finance source consumers, all Outbox pending/leased/dead-letter rows, Retention/Legal Hold subjects, provider object versions, and backup/version metadata. Produce stable disposition counts and quarantine identifiers.
2. **Expand-only migration:** add nullable MediaAsset version/latch/tombstone fields and UploadIntent deletion timestamps/state values; reuse existing `outbox_messages`. Keep all API/worker feature flags OFF. No default version or fabricated deletion timestamp.
3. **Retention/Legal Hold mapping:** create typed RetentionSubject/Assignment target and direct LegalHoldSubject FK only after deterministic legacy subject mapping. Unresolved legacy holds block affected targets; retain legacy columns until full verification. Legacy `retention_days` positive values alone backfill to canonical value + DAY; NULL/0/invalid on ACTIVE policies are quarantined and block worker activation until explicitly corrected or retired. Preflight reports migrated-positive, retained legacy, quarantined, and manually resolved counts.
4. **Finance source dependency:** verify that RefundPayout, RefundPayoutException, PaymentExceptionResolution RETURN_FUNDS, and Expense attachment relations exist before creating archive-source FKs. If any source relation depends on a separate PaymentException/Finance schema migration, this lifecycle migration must depend on it rather than invent a stub relation.
5. **Archive/source-map constraints:** enforce archive generation uniqueness, immutable exact source version, required archive metadata, same-MediaAsset composite identity, exactly one typed source, complete mapping of every live Finance FK consumer, and ON DELETE RESTRICT. An exactly-one CHECK by itself is insufficient.
6. **Guard/trigger sequencing:** preflight old references; add nullable fields/indexes; install new source/association guards only after referenced relations exist; replace dependent functions before dropping obsolete triggers; validate FK/CHECK after deterministic data disposition; assert both new guards and removal of obsolete KTP/upload-only guards when relevant.
7. **Version proof:** populate `storage_object_version` only from verified provider version metadata. Null/unverifiable legacy objects remain quarantined/no-action; never derive a provider version from key, checksum, timestamp, or current object listing alone.
8. **Worker gates:** Outbox producers first; orphan cleanup and Finance archive copy separately allowlisted; original-object deletion remains OFF until archive VERIFIED, source map complete, Legal Hold rechecked, exact-version restore reconciliation and all race/security tests pass.
9. **Upgrade/restore proof:** CI must cover clean deploy and supported populated upgrade; catalog assertions include types/nullability/defaults/FK delete actions/partial indexes/trigger dependencies. Restore drill must cover DB/object-store split points and resurrected object versions before traffic.
10. **No rollback by clearing state:** committed deletion reservation/start latches are irreversible. Disable workers and recover forward; never clear latches or delete archive/tombstone data as rollback.

This is an engineering gate, not a NUN client decision. No production activation until provider/versioning/encryption/key recovery, legal basis and category retention policy, source inventory, and restore evidence are approved.

#### Cross-audit Retention/Finance readiness confirmation — 12 Desember 2026

- Logical Schema, Data Dictionary, DDL Design, and Transaction Specifications agree on the target RetentionAssignment/Legal Hold and Finance archive/source-map contracts within the reviewed scope. No new client business decision was introduced; legal basis and category retention durations remain NUN/legal-owner inputs before policy activation.
- Clean migration CI is not populated-client preflight, provider object-version proof, encryption/key-recovery validation, runtime behavior, or split-point restore evidence. M4A–M4D and M3B–M3D remain gated target work; no production deletion/archive worker may be enabled from documentation/CI alone.

## ZiroCraft schema dan implementation responsibilities

> **Sumber keputusan/provenance historis.** Prinsip pembagian tanggung jawab tetap relevan; setiap keputusan bisnis aktif harus dibaca dari D2 dan status schema/runtime dari parent D4 §§1–§4, bukan dari snapshot lama pada bagian gabungan ini.

<!-- consolidated-sections: docs/business/nun-schema-gap-decision-brief.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 6. Keputusan teknis yang menjadi tanggung jawab ZiroCraft

ZiroCraft menetapkan, merancang, dan mendokumentasikan:

- Skema Prisma/SQL, foreign key, CHECK constraint, trigger, index, serta strategi migration/rollback.
- Bentuk API, kepemilikan modul, application port, batas transaksi, urutan locking, idempotency, dan penanganan concurrency.
- Otorisasi unggahan, penyimpanan privat, pemindaian, pengikatan versi/checksum objek, pembersihan, dan pemulihan kegagalan.
- Penegakan RBAC/permission, redaksi audit, enkripsi, minimisasi data, dan observability operasional.
- Strategi pengujian, migration preflight, release gate, dan prosedur rollback.

NUN menetapkan makna bisnis, kebijakan operasional yang memang memengaruhi hasil bisnis, informasi peserta yang diwajibkan, serta orang yang perlu memperoleh akses. Jawaban yang benar-benar diperlukan harus dicatat dalam Register Keputusan Bisnis sebelum kontrak terkait difinalisasi. Jangan meminta NUN mengambil keputusan teknis atau mengulang keputusan yang sudah CONFIRMED.

## Identity dan roster reconciliation evidence

> **Provenance konsolidasi Identity/Roster.** Bagian ini mempertahankan detail audit M1A/M1B/M2E dan kriteria teknis sumber. Status implementasi saat ini mengikuti D4 §§1–§4; kontrol keamanan mengikuti D8; route/test coverage mengikuti D5/D10. Jangan gunakan checklist historis di sini sebagai progress tracker.

<!-- consolidated-sections: docs/implementation/schema-design-reconciliation-identity-and-roster.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 6. Status implementasi dan penerimaan

Status berikut membedakan pekerjaan yang sudah diterapkan pada `main` dari target identity abstraction yang masih terpisah. Jangan membuat ulang migration M1A/M2E atau menganggap desain identity generik sudah diimplementasikan.

1. Migration additive M1A pada PR #128 telah menghapus dependency KTP_FRONT/TemporaryRestrictedUpload, mempertahankan alamat terenkripsi dan RestrictedEvidence generik, serta menyediakan migration/catalog behavior probes. Populated-database preflight tetap wajib sebelum deployment; runtime checkout commit tanpa evidence tetap acceptance gate terpisah.
2. Setelah kontrak identity policy generik disetujui, implementasikan field/policy kompatibilitas secara terpisah; jangan menganggap generic identity policy sebagai alasan mempertahankan temporary upload atau menunda cleanup NUN.
3. **M2E roster Departure telah tersedia pada `main`** melalui Prisma model, SQL migration, catalog assertions, backend CRUD/private-contact/history snapshot, dan behavior tests. Tidak diperlukan migration roster tambahan; sisa UI Admin tetap di repository frontend.
4. Verifikasi constraint M1B `bookers_full_name_nonblank_ck` terhadap catalog dan perilaku database; jangan membuat migration duplikat. Preflight deployment untuk data historis tetap menjadi gate.
5. Rekonsiliasi spesifikasi SG-001/SG-004, logical schema, data dictionary, register keputusan, dan matriks kesiapan.
6. Jalankan Prisma validate/generate, migration pada PostgreSQL bersih, catalog/behavior assertions, lint, typecheck, unit/integration tests, dan build.

Kriteria penerimaan:

- NUN V1 mewajibkan NIK 16 digit dan alamat terdaftar; tidak ada unggahan foto KTP dan tidak ada checkout WNA.
- Instalasi terpisah dapat menetapkan policy referensi identitas paspor tanpa constraint NIK/KTP pada schema bersama; jika memerlukan file paspor, upload capability harus dirancang dan diotorisasi terpisah.
- Evidence tidak dapat tertukar antar peserta, Booking, atau checkout slot.
- Roster terikat pada Departure, dapat diaudit, aman terhadap privasi, dan terpisah dari CrewAssignment eksekusi.
- Roster kosong tidak menghalangi TripExecution.
- Nama Booker kosong ditolak oleh CHECK M1B tanpa mengubah baris legacy secara diam-diam.

## SG decisions, dependency DAG, dan migration provenance

> **Provenance historis Blueprint SG — audit 6–12 Desember 2026.** Tabel status dan paragraf yang menyebut PR #137 belum merge di bawah adalah snapshot pada tanggal sumber, bukan fakta terkini. PR #137 telah merged; status source saat ini mengikuti D4 §§1–§4 dan schema-gap blueprint yang telah direkonsiliasi. Rationale/dependency detail dipertahankan sampai crosswalk unik selesai.

<!-- consolidated-sections: docs/implementation/schema-gap-resolution-blueprint.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 1. Ringkasan kesenjangan schema

| ID | Domain | Kesenjangan saat ini | Target desain | Penghambat |
|---|---|---|---|---|
| SG-001 | Booking | Persistence peserta, Booker-level attestation, checkout context/slot tersedia pada main; M1A telah menghapus TemporaryRestrictedUpload dan guard KTP-specific | Gunakan checkout context/slot tanpa upload KTP; NIK disimpan sebagai PII terenkripsi. M1A telah menyelesaikan penghapusan TemporaryRestrictedUpload dan guard KTP-specific. | Tidak ada migration cleanup KTP yang tersisa pada schema main; runtime checkout dan akses Booker pasca-checkout tetap memerlukan implementasi |
| IDENTITY-001 | Identity / Restricted Evidence | Abstraksi identity-document policy berversi per instalasi belum tersedia; baseline main menggunakan `registered_address_ciphertext` setelah M1A | NUN V1 meminta NIK 16 digit dan alamat terdaftar yang diketik; tidak ada upload KTP atau RestrictedEvidenceRecord identitas. M1A pada PR #112 menghapus TemporaryRestrictedUpload/KTP_FRONT dependency dan mengganti nama kolom alamat menjadi `registered_address_ciphertext` tanpa mengubah ciphertext; generic RestrictedEvidence tetap tersedia. Generic document policy tetap paket terpisah | Upload KTP bukan blocker lagi setelah M1A digabung dan deployment preflight selesai; generic identity policy tetap gap Core lintas instalasi |
| API-ACCESS-001 | Booking | Persistence `PublicBookingAccessGrant` tersedia melalui M2A | Gunakan grant hash-only satu per Booking, cookie capability terbatas, expiry/revocation, dan rotasi idempotent | Route/cookie runtime, security, dan E2E tetap harus diverifikasi sebelum checkout publik siap |
| API-ACCESS-002 | Private Trip | Persistence `PublicPrivateTripRequestAccessGrant` tersedia melalui M2A | Grant hash-only berscope satu Request, cookie HttpOnly; public read Request/Offer dan accept/decline tanpa akun/OTP/link | Route/cookie runtime, security, dan E2E tetap harus diverifikasi |
| PAY-EXCEPTION-001 | Payment | `PaymentException`, `PaymentExceptionApplication`, dan `PaymentExceptionResolution` sudah tersedia di `main` melalui PR #123 | Receipt tepercaya, penggabungan receipt ke tahap tepat, return funds, close duplicate/invalid, serta upload bukti `REFUND_PROOF` melalui target `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` | M3B dan M3B2 (`RefundPayoutException`/exceptional payout) telah tersedia pada schema/migration `main`; Media Runtime lokal untuk proof upload tersedia pada PR #137, belum merge/staging. Upload completion/scanning menggunakan shared Media Runtime lokal yang tersedia pada PR #137; belum masuk `main`/staging |
| PARTICIPANT-LIFECYCLE-001 | Booking | M2D telah menambahkan lifecycle peserta dan scope cancellation BOOKING/PARTICIPANT ke schema/migration `main` | Tambahkan status `CANCELLED` dan `FORFEITED`; `scope_type` BOOKING/PARTICIPANT; `participant_id` nullable dengan composite FK; dua partial unique index terpisah (satu request BOOKING aktif per Booking, satu request PARTICIPANT aktif per peserta); larang dua scope aktif bersamaan melalui transaksi yang mengunci Booking; slot tidak dialihkan otomatis | Persistence untuk pembatalan satu peserta dan forfeiture H-3 tersedia; runtime transaction/locking, test, dan populated-database preflight tetap perlu diverifikasi |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | Payment / Refund | Ledger alokasi immutable peserta, adjustment append-only, `Refund.booking_participant_id`, nullable legacy pointer, dan sumber DP/BALANCE sudah tersedia pada `main` melalui M3A | Transaksi provider tetap agregat per Booking; refund/forfeiture dihitung dari paid-share peserta dan sumber transaksi yang terikat | Persistence dan invariant M3A tersedia; orchestration refund per peserta, Midtrans provider runtime, serta verifikasi alur end-to-end tetap merupakan pekerjaan implementasi terpisah |
| PAYMENT-PLAN-001 | Payment | Constraint DP tepat 50% telah tersedia pada `main` melalui M1B; opsi selain FULL 100% atau DP 50% tidak diizinkan untuk NUN V1 | Pilihan pelanggan hanya FULL 100% atau DP tepat 50%; backend menghitung nominal; historical obligation nonconforming ditangani tanpa mengubah fakta uang | Migration + PostgreSQL behavior/catalog probes telah lulus pada integrasi M1B; populated-database preflight tetap wajib sebelum deployment |
| REFUND-PAYOUT-001 | Refund | Guard satu payout sukses per Refund telah tersedia pada `main` melalui M1D | Satu RefundPayout sukses per Refund; retry/kegagalan tetap dicatat pada `refund_payout_attempts` | Migration M1D dan PostgreSQL catalog/behavior tests telah terintegrasi; duplicate legacy payout preflight tetap wajib sebelum deployment |
| SG-003 | Operations | Tidak ada kebutuhan persistence PRE_TRIP; panduan peserta merupakan konten editorial CMS | Gunakan konten CMS yang sudah ada | Tidak |
| SG-004 | Crew | Kontrak roster sederhana dan backend M2E tersedia pada `main` melalui PR #128; PR #129 menambahkan private-contact, Departure History snapshot, dan concurrency tests | DepartureCrewRosterEntry, CrewProfile version safeguards, private-contact audit, snapshot trigger, dan API CRUD roster/profile | Installation-scoped permission + exact Departure/entry binding sesuai isolated client DB; tidak ada per-user Departure ACL V1. UI tetap terpisah |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai melalui PR #29; pengujian PostgreSQL multi-client lulus |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; expiry challenge tetap diverifikasi melalui pencarian unique session token | Selesai melalui PR #29; catalog assertion lulus |
| SG-008 | CMS/Media | Purpose/domain classification dan association guards tersedia di `main`; migration lifecycle tambahan dan backend Media Runtime lokal tersedia pada PR #137 (belum merge) | Five-purpose immutable classification, typed upload intents, purpose-association triggers, typed financial-claim target, serta lifecycle object-version/delivery/cleanup; RestrictedEvidence tetap terpisah | PR #137 menyediakan persistent filesystem, ClamAV, local variants, backend public delivery, dan cleanup worker. Preflight target data, VPS/reverse proxy, role mapping, backup/restore, UI, dan E2E deployment tetap wajib; provider/CDN eksternal bukan prasyarat NUN V1 |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, strategi rollback, dan ownership tetap jelas.

### 5. SG-005 — Durable RateLimitBucket (implemented on main via PR #29)

#### 5.1 Implemented schema and service contract

Model: RateLimitBucket
Table: rate_limit_buckets

| Field | Defined target type | Rule |
|---|---|---|
| id | UUID PK | Internal |
| action | VARCHAR(64) | LOGIN, MFA_TOTP, MFA_RECOVERY, MFA_STEP_UP, etc. |
| scope_hash | VARCHAR(128) | HMAC hash of action/account/IP/session scope; no raw PII |
| window_started_at | TIMESTAMPTZ | Fixed window start |
| attempt_count | INT | Non-negative |
| blocked_until | TIMESTAMPTZ nullable | Current block end |
| expires_at | TIMESTAMPTZ | Cleanup boundary |
| created_at / updated_at | TIMESTAMPTZ | Timestamps |

Constraints/indexes:
- UNIQUE(action, scope_hash, window_started_at).
- Index expires_at for cleanup.
- CHECK attempt_count >= 0.
- Atomic UPSERT/increment; concurrent API instances share the same counters.
- HMAC key harus menjadi secret terpisah dari MFA encryption key. V1 saat ini menggunakan satu key aktif; rotasi mereset bucket aktif dan hanya boleh dilakukan setelah maximum block window berlalu atau setelah transisi dual-key diimplementasikan.
- No raw email, phone, IP address, session token, or recovery code stored.

Rate limit policy defines account + IP buckets, action, fixed window, threshold, block duration, and Retry-After. Current defaults are 5 requests per 300-second window with a 300-second block; values are bounded/configurable via `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_MAX_ATTEMPTS`, and `RATE_LIMIT_BLOCK_SECONDS`. It counts all requests for each action, not only failed attempts.

#### 5.2 Tests

- Parallel increments cannot lose attempts.
- Two API instances observe same bucket.
- Window rollover resets safely.
- Expired cleanup does not remove active blocked bucket.
- HMAC key rotation is currently single-key; do not rotate during an active block window. Dual-key rotation is a future hardening item.
- Rate limit DB outage follows explicit fail-safe policy.

### 8. Status implementasi schema dan urutan konsistensi


Urutan pekerjaan setelah Docs-First ditutup dan implementasi diotorisasi:
1. Verifikasi baseline schema/migration terhadap Data Dictionary dan Logical Schema kanonis.
2. Implementasikan hanya kontrak domain/API yang telah disetujui beserta transaction boundary-nya.
3. Tambahkan PostgreSQL integration test, concurrency test, authorization test, dan pengujian jalur kegagalan.
4. Ajukan setiap perubahan migration/runtime berikutnya melalui PR implementasi terpisah yang ditinjau.

Rate limiting PostgreSQL yang persisten dan perilaku expiry MFA challenge merupakan bagian dari baseline Identity/Security saat ini.

### 11. Cross-domain migration dependency graph — audit 11 Desember 2026

#### 11.1 Baseline and rules

This is a dependency history and remaining-target graph, not a list of all migrations currently present. **Snapshot historis setelah PR #129:** `main` memiliki 17 migrations / 110 models. Baseline terkini `main` pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memiliki 28 migration directories / 114 Prisma models/tables. No new migration ID/timestamp is assigned here unless a remaining schema gap is approved. One work package may require multiple migrations; keep bounded-context ownership and do not combine unrelated modules merely to reduce migration count.

All work packages require M0 read-only inventory, clean-deploy and populated-upgrade tests, catalog assertions, and feature flags OFF until application compatibility is proven. Independent branches may proceed in parallel after M0, but hard FK/trigger dependencies below must be respected.

#### 11.2 Dependency DAG

```text
MAIN BASELINE: Identity, Booking, Payment, CMS, Crew, Finance,
               MediaAsset + MediaAssetUploadIntent + SG-008 purpose guards,
               OutboxMessage + LegalHold/DataRetentionPolicy foundations
                              |
                              v
M0  READ-ONLY INVENTORY + EXPLICIT LEGACY DISPOSITION
 |
 +--> M1A SG-001 KTP upload cleanup (preserve encrypted address/context/slots)
 +--> M1B exact 50% DP + Booker nonblank CHECK
 +--> M1C CapacityAllocation composite-FK correction
 +--> M1D one successful RefundPayout per Refund
 |
 +--> M2A API-ACCESS-001/002 public capability grants
 +--> M2B User invitation/password-reset token persistence
 +--> M2C IDENTITY-001 generic document policy (after M1A)
 +--> M2D PARTICIPANT-LIFECYCLE-001
 +--> M2E SG-004 DepartureCrewRosterEntry
 +--> M2F TEAM-PROFILE-001 (CMS revision + CMS_CONTENT media)
 |
 +--> M3A participant payment allocation/refund source ledger (M2D + M1D)
 +--> M3B PAY-EXCEPTION-001 (M1D + SG-008)
 +--> M3B2 REFUND-PAYOUT-EXCEPTION (M1D + RefundPayout/attempts)
 +--> M3C typed Finance reconciliation sources (M1D + M3B + M3B2)
  +--> M3D Finance report export jobs (M3C + source read models + Idempotency/Audit)
 |
 +--> M4A typed RetentionSubject/Assignment + LegalHold mapping
 +--> M4B MediaAsset lifecycle fields + UploadIntent delete states
 +--> M4C FinanceEvidenceArchive/source map (M3B/M3B2 + M4A/M4B)
 +--> M4D Outbox producers/workers and proof-read/archive/delete gates
```

#### 11.3 Work-package dependencies and preflight

| Package | Hard predecessor | Migration and historical-data gate | Runtime gate |
|---|---|---|---|
| M1A SG-001 KTP cleanup | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: fail-closed preflight for TemporaryRestrictedUpload/KTP_FRONT rows; replace deferred functions; drop only upload/KTP-specific table/constraints/triggers/indexes; preserve checkout context/slots, encrypted address and generic RestrictedEvidence | CI #2269 SUCCESS on original PR #112 head; populated customer DB preflight and historical object disposition remain deployment gates |
| M1B fixed DP + Booker name | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: exact 50% CHECK and `bookers_full_name_nonblank_ck`; historical nonconforming obligations/blank names stop for explicit disposition | CI #2269 SUCCESS on original PR #112 head; populated DB preflight remains deployment gate |
| M1C CapacityAllocation correction | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: verify ACTIVE allocation and catalog dependencies; drop only composite FK/supporting unique; preserve independent FKs and RELEASED history | CI #2269 SUCCESS; populated DB dependency preflight remains deployment gate |
| M1D one successful payout | M0 | Implemented on PR #112 branch and merged to `main` through PR #128: unique `refund_id`; duplicate successful payout rows stop for reconciliation; attempts remain separate | CI #2269 SUCCESS on original PR #112 head; populated DB duplicate preflight remains deployment gate |
| M2A public access grants | M0 | Hash-only grants scoped to existing Booking or PrivateTripRequest; expiry/revocation and uniqueness; no account/OTP. Persistence merged to `main` through M2A. | Route/cookie runtime, security, expiry/revocation behavior, and E2E remain required before public post-checkout/Request routes are ready |
| M2B identity invitation/reset | M0 | Implemented in PR #131: `user_invitations` and `password_reset_tokens`, hash-only 32-byte random tokens, expiry, single-use, revoke/resend, one outstanding per User, FK/unique/partial-unique/index/trigger guards. Invitation only for INVITED; reset only for ACTIVE + verified email; password reset atomically revokes every session; no plaintext token/password in DB/logs. Runtime includes Admin invitation lifecycle, public acceptance/reset, CSRF/step-up/rate-limit/audit, encrypted outbox and retrying HTTPS delivery worker. | Backend scope implemented; email provider URL/key remain deployment configuration before live delivery |
| M2C generic identity policy | M1A, M0 | Separate reusable Core abstraction from NUN NIK-only input. Preserve ciphertext; generic address rename is additive. No nationality inference or evidence upload. | Not a NUN V1 blocker after M1A; required for multi-document Core claims |
| M2D participant lifecycle | M0 | CANCELLED/FORFEITED, BOOKING/PARTICIPANT cancellation scope, participant composite FK, and partial unique indexes merged to `main` through M2D. Preserve history; reject mutually conflicting active requests. | Persistence is available; participant cancellation/forfeiture runtime transaction, locking, and E2E remain to be verified |
| M2E SG-004 roster | M0 | Departure + CrewProfile FKs; uniqueness normalized by Departure/Profile/role; optimistic version merged to `main` through M2E. No CrewAssignment/attendance/overlap automation. | Persistence and backend CRUD are available; Admin UI/frontend integration and deployment acceptance remain separate |
| M2F Team Directory | M0 | Profile/revision/revision-media after confirming CMS revision/site config and MediaAsset CMS_CONTENT targets. Add the sixth CMS/Catalog purpose-association guard for TeamMemberProfileRevisionMedia and profile publication/revision guards; preserve all existing SG-008 guards and their ordering. | Only Team Profile Admin/public runtime |
| M3A participant allocation/refund sources | M2D, M1D | Immutable participant allocation, zero-sum adjustments, Refund participant FK, nullable legacy transaction pointer and typed source join merged to `main` through M3A. Preflight historical Refund attribution; unresolved rows retain legacy pointer/quarantine; never infer participant/source_amount. | Persistence is available; runtime adjustment/refund orchestration and populated-data preflight remain separate gates |
| M3B Payment Exception | M1D, M0 | Implemented and merged to `main`: PaymentException, applications, return payout attempts and resolutions in FK order; typed UploadIntent RETURN_FUNDS proof target; UNKNOWN is not cash. | Schema/runtime lifecycle available; provider and Media Runtime integration evidence remain separate gates |
| M3B2 RefundPayoutException | M1D, SG-008, M0 | Implemented in PR #133 and merged to `main`:  `refund_payout_exceptions`, one-to-one payout attempt, composite attempt/Refund/currency identity, unique external transfer identity, positive amount, one-way PENDING_REVIEW→VERIFIED/REJECTED, typed REFUND_PROOF binding, and UNKNOWN→EXTERNAL_DUPLICATE guard. VERIFIED requires PAID Refund + canonical RefundPayout, CLEAN/RESTRICTED proof, external reference/time, verifier and reason; no second RefundPayout is created. Storage upload target is provider-neutral; completion/scanning remains SG-008 Media runtime. | Backend source lifecycle implemented; provider/scanner runtime remains separate SG-008 gate |
| M3C Finance reconciliation | M1D, M3B, M3B2, M0 | Implemented and merged to `main`: four typed source/FK pairs; stable unique statement-line tuple; ADMIN vs internal SYSTEM_IMPORT provenance; required idempotency; amount/currency/source ceiling; source-row locking; append-only `reconciliation_reversals` with one full reversal and permanently reserved statement-line identity. SYSTEM_IMPORT is workload-only, never HTTP/Admin. | Schema/runtime available; populated-data and production import/deployment evidence remain separate gates |
| M3D Finance report exports | M3C, source read models, existing IdempotencyRecord/AuditEvent | Add `finance_report_export_jobs` with immutable requester/tenant/filter/metric snapshots, idempotency, expiry, QUEUED/RUNNING/SUCCEEDED/FAILED/EXPIRED state, database-time lease/fencing, snapshot `data_as_of`, row count/checksum, private encrypted storage reference, requester-only access and idempotent artifact cleanup. No persistent/public URL; worker does not reuse MediaAsset or Finance proof archive. | Required before Finance report export runtime; private storage/provider and worker restore gates apply |
| M4A Retention + Legal Hold | M0 and retained source tables | Typed RetentionSubject/Assignment and policy composite identity; deterministic mapping of every polymorphic LegalHoldSubject. Positive legacy retention_days maps to value + DAY; NULL/0/invalid ACTIVE policy is quarantined and blocks activation; report migrated/retained/quarantined/manually resolved counts. Keep legacy representation until verified; ambiguous hold blocks target. No invented basis/duration/start event. | Worker OFF until policy/legal basis, duration backfill, and mapping gates pass |
| M4B MediaAsset lifecycle | M0, existing SG-008 | Add nullable object-version/lifecycle latches and UploadIntent delete states/timestamps; reuse OutboxMessage. No inferred object version. | API latch only after compatible app + race tests |
| M4C Finance archive | M3B, M3B2, M4A, M4B | Four source relations must exist: RefundPayout, RefundPayoutException, PaymentExceptionResolution, Expense. Enforce archive/media composite identity, deferred same-asset proof, complete source map. Typed Finance reconciliation is a separate consumer and is not a prerequisite unless it adds a new MediaAsset source FK. | Archive-copy only after provider encryption/version/read-back readiness |
| M4D Outbox/workers | M4A–M4C | Three event families; reservation+Outbox atomic; DB reload, dedup, lease/fencing, retry/dead-letter, I/O outside locks. Archive-copy and original-delete separate. | Original deletion last after VERIFIED archive, Legal Hold race and split-point restore drill |

#### 11.4 Parallel branches and hard ordering

- After M0, M1A–M1D and independent M2A/M2B/M2E/M2F branches may proceed in parallel. M1B and M1C remain separate integrity fixes, not bundled into unrelated table creation.
- M2C follows M1A so generic identity design cannot preserve KTP upload dependencies. It is a reusable Core enhancement, not a blocker for NUN's NIK-only checkout after M1A.
- M2D → M3A and M1D → M3A/M3B are hard dependencies.
- M3B and M3B2 → M3C → M3D; M3B + M3B2 + M4A + M4B → M4C because PaymentExceptionResolution and RefundPayoutException are typed Finance sources. M3D export is a separate artifact lifecycle and does not depend on MediaAsset proof archive.
- M4A + M4B + all four Finance source relations → M4C; M4C → M4D.
- M2E roster and M2F Team Directory are independent aggregates. TeamMemberProfile does not replace CrewProfile or DepartureCrewRosterEntry.
- SG-003 PRE_TRIP, attendance/check-in, participant coordination, and CrewAssignment workflows are not missing schema work for NUN V1.

#### 11.5 Open engineering verification

> **Snapshot historis 11 Desember 2026 — superseded.** Daftar berikut merekam kondisi branch/PR sebelum PR #137 merged dan sebelum baseline 120 models/37 migrations. Rincian migration dependencies dan preflight tetap berguna sebagai provenance; status aktual Media/Team Directory/Identity harus mengikuti D4 §§1–§4. Jangan menganggap klaim PR-only/unmerged di bawah sebagai status sekarang.

1. **CapacityAllocation correction implemented on PR #112 branch:** M1C checks ACTIVE allocation ownership and all constraints referencing `bookings_id_departure_id_key`, then removes only `capacity_allocations_booking_departure_fkey` and its supporting unique index. Independent `booking_id → bookings.id` and `departure_id → departures.id` FKs remain. Clean PostgreSQL 18.7 migration/catalog CI passes; populated production catalog preflight is still required.
2. **SG-001 KTP cleanup implemented on PR #112 branch:** M1A preflights zero `temporary_restricted_uploads` and `KTP_FRONT` RestrictedEvidence rows; replaces both deferred completion functions without upload dependencies; drops the upload table, KTP-only check/index, and only the dependent triggers. It renames `booking_participants.ktp_address_ciphertext` to `registered_address_ciphertext` without decrypting/re-encrypting bytes. `public_checkout_contexts`, `checkout_participant_slots`, participant completeness/slot binding, generic `restricted_evidence_records`, identity immutability, slot immutability, and intake-version monotonic triggers remain. Production deployment additionally requires independent provider-side object inventory and populated DB preflight.
3. **Verified SG-008 media foundation:** `MediaAsset.purpose` allowlist already includes `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, and `EXPENSE_ATTACHMENT`; `media_assets_id_purpose_key` supports composite FK `media_asset_upload_intents_media_asset_purpose_fkey`. `media_asset_upload_intents` already has typed Booking, `refund_payout_attempt_id`, and Expense targets. Existing CMS/Catalog association guards are `zz_gallery_items_media_purpose_guard`, `zz_page_revision_media_purpose_guard`, `zz_site_configuration_revision_media_purpose_guard`, `zz_product_media_purpose_guard`, and `zz_travel_product_revision_media_purpose_guard` (five, not nine). Team Directory therefore adds a sixth purpose-association guard for `team_member_profile_revision_media`; do not describe it as a tenth association guard. Preserve existing identity/visibility/upload-intent lifecycle guards and financial claim/deferred-source guards, including `media_assets_identity_immutable`, `media_assets_visibility_change_guard`, `media_asset_upload_intents_lifecycle_guard`, `payment_submissions_proof_intent_claim`, `refund_payouts_proof_intent_claim`, `refund_payouts_proof_attempt_binding`, `expenses_attachment_intent_claim`, and `media_asset_upload_intents_claimed_source_guard`.
4. **Verified Finance target contracts:** `refund_payouts`, `refund_payout_attempts`, and `expenses` already exist. M1D now enforces one successful `RefundPayout` per Refund with the unique `refund_payouts_one_success_per_refund_uq` index on `main`; `(refund_id,payout_sequence)` remains a separate sequence key. M3B PaymentException dan M3B2 RefundPayoutException beserta binding typed proof telah tersedia pada schema/migration `main`; M3B2 tetap Payment-owned dan VERIFIED adalah satu-satunya exceptional cash-out source. M3C typed reconciliation refinement dan `reconciliation_reversals` juga telah tersedia pada `main`. Pertahankan hard dependency M1D → M3B/M3B2 → M3C. Jangan membuat FK archive sebelum typed source table yang dibutuhkan tersedia.
5. **Verified Retention/Legal Hold and Outbox baseline:** `data_retention_policies`, `legal_hold_cases`, dan `outbox_messages` tersedia pada `main`; `legal_hold_subjects` pada `main` masih memakai `subject_type`/`subject_id` polymorphic tanpa FK ke RetentionSubject. Branch PR #137 menambahkan `retention_subjects`/`retention_assignments` khusus `MEDIA_ASSET`, guard Legal Hold/cleanup, MediaAsset lifecycle/latches, dan worker cleanup; seluruhnya belum merge. RetentionSubject generik untuk Booking/Participant, direct typed LegalHoldSubject linkage, Finance archive schema/source map, serta lifecycle producer/consumer lintas kategori tetap merupakan target terpisah.
6. **Verified CMS/Crew/Identity gaps:** `site_configuration_revisions` and `site_configuration_revision_media` exist and `CMS_CONTENT` is already a supported purpose. `TeamMemberProfile` dan tabel revision/media belum tersedia pada `main` dan ditambahkan oleh PR #137. `DepartureCrewRosterEntry` tersedia melalui M2E; `departures` dan `crew_profiles` ada, sedangkan `CrewAssignment` tetap terikat TripExecution dan bukan pengganti roster Departure. Tabel Identity M2B `user_invitations` dan `password_reset_tokens` tersedia pada `main` melalui PR #131 dengan token hash-only, encrypted Outbox delivery, single-use/revocation, dan session revocation atomik saat reset. Command First Owner bootstrap dan IAM-014 role delegation terbatas (baca katalog/assignment serta grant/revoke role ADMIN dengan delegation ceiling, self-target denial, fresh step-up, idempotency, dan AuditEvent) ditambahkan pada branch PR #137; keduanya belum tersedia pada `main` sampai PR di-merge. Eksekusi First Owner bootstrap production tetap deployment gate satu kali. Password change self-service dan staff lifecycle/session revoke-all tetap gap terpisah; URL/key provider M2B adalah konfigurasi deployment.
7. **Verified Finance contract coverage:** DDL/Data Dictionary/API/Transaction Specification/traceability define four-source reconciliation, ADMIN vs SYSTEM_IMPORT provenance, and full append-only reversal; M3C typed persistence/runtime is already merged to `main`. M3D `finance_report_export_jobs` remains an implementation gap with no target persistence/worker on `main`. Keep provider-specific private-storage, key recovery, and restore evidence as deployment gates.
8. Every backfill needs explicit migrated/retained-legacy/quarantined/manually-resolved dispositions and counts. Never fabricate financial, identity, Legal Hold, or object-version facts.

This is a dependency audit. The explicitly authorized PR #137 foundation scope (CMS, Media, Backup, Identity) is a limited exception and remains Draft/unmerged; it does not authorize new Booking, Payment, or Operations business modules before Docs-First closure and separate implementation approval.


#### 11.6 M1A–M1D implementation history — PR #112 (merged through PR #128)

**Snapshot historis pada PR #112:** empat paket schema-integrity diuji pada branch `feat/m1-schema-integrity-foundation`, exact head `6f7639444d986bf68ad7c3cc4503aca195ade359`. CI run #2269 (`48892320412`) SUCCESS pada head tersebut: Prisma validate/generate, 12 migration saat itu pada PostgreSQL 18.7, catalog assertions, SG-008 preflight/behavior, M1 behavior probes, lint, typecheck, tests, dan build. Angka 99 model/tabel dan 852 scalar fields adalah baseline historis sebelum migration lanjutan; bukan baseline `main` terkini.

Ini adalah hasil CI clean-database pada PR #112, bukan bukti bahwa database pelanggan/production siap. PR #128 kemudian menggabungkan M1A–M1D ke `main`; baseline terkini memiliki 28 migration directories. Sebelum menerapkan migration pada lingkungan populated, jalankan `packages/database/prisma/preflight/schema_integrity_preflight.sql` terhadap versi target yang sesuai dan verifikasi object provider secara independen. Setiap hitungan nonzero memerlukan disposition eksplisit; migration berhenti alih-alih menulis ulang/menghapus fakta historis. PR #112 bukan lagi PR aktif; tidak ada klaim bahwa database production pelanggan telah dimigrasikan. Runtime checkout/Payment/refund tidak otomatis tersedia hanya karena migration schema telah digabung.

#### 11.6 Exact baseline verification against `main` — refreshed 12 Desember 2026

The source-level object verification above was performed against `main` using `packages/database/prisma/schema.prisma` and all eight migration SQL files. After docs-only changes following PR #98, current `main` is `0e8c335654c8563dd3d3dd2a12e7cb2a908a43e2`; Main CI #2242 SUCCESS on that exact commit. The intervening changes did not alter Prisma or migration files. The migration sequence is exactly:

1. `20261205080000_initial_schema`
2. `20261205090000_integrity_constraints`
3. `20261205100000_mfa_replay_and_challenge_expiry`
4. `20261206100000_durable_rate_limit_buckets`
5. `20261206110000_recovery_code_rotation`
6. `20261207100000_booking_public_checkout`
7. `20261207150000_media_asset_purpose_isolation`
8. `20261208100000_execution_checklist_scopes`

This confirms the dependency graph's existing-object assumptions and corrects the Team Directory association-guard count. It does not validate production data, provider object versions, deployed database state, or runtime behavior. All proposed changes remain additive/forward-only with fail-closed preflight; no migration is created or authorized by this audit.

#### Cross-audit schema target dependency confirmation — 12 Desember 2026

- Reconciled the Retention and Finance archive target definitions against Logical Schema, Data Dictionary, DDL Design, and Transaction Specifications. M4A typed Retention/Legal Hold and M4B MediaAsset lifecycle precede M4C archive/source map; M3B/M3B2 provide the typed Finance source tables; M4D Outbox workers remain last.
- Retention duration remains policy-owned and no-action without trusted lifecycle start/legal basis. Finance proof binaries remain no-action until approved source eligibility, exact provider version, verified archive, complete source map, Legal Hold, and restore gates pass.
- PR #128 sudah membawa M1/M2/M3A/M3B/M3E/M3F schema ke `main`; paket lain pada DAG tetap mengikuti status implementasi masing-masing. Bagian ini adalah peta dependensi historis, bukan pernyataan bahwa seluruh target belum dimigrasikan.


#### 11.7 Target column gaps not yet assigned to a migration package — 12 Desember 2026

Direct comparison of Data Dictionary target fields with `packages/database/prisma/schema.prisma` found three existing-table column groups that are designed in Data Dictionary/DDL but are not currently represented as a named work package in the M0–M4 dependency DAG:

| Existing baseline table | Target-only columns | Required disposition before implementation |
|---|---|---|
| `expenses` | `voided_at`, `voided_by_user_id`, `void_reason` | M3E telah menambahkan lifecycle void Expense dan provenance fields pada Prisma/migration `main`; UI Finance dan integrasi operasional tetap terpisah. |
| `finance_adjustments` | `reversal_of_adjustment_id`, `idempotency_record_id` | M3F telah menambahkan reversal/idempotency persistence dan guard pada Prisma/migration `main`; UI Finance dan integrasi operasional tetap terpisah. |
| `audit_events` | `actor_type`, `actor_reference` | M2G telah menambahkan actor provenance HUMAN vs SYSTEM_WORKER/PROVIDER/BOOTSTRAP beserta nullability/CHECK pada Prisma/migration `main`; field ini bukan gap persistence aktif. |

M3E Expense void dan M3F FinanceAdjustment reversal/idempotency telah tersedia pada Prisma/migration `main`; jangan menyatakan kolom tersebut masih gap persistence. `audit_events.actor_type/actor_reference` sudah tersedia melalui M2G. Jangan bundel dua gap Finance tersebut ke M3C/M4 atau menganggapnya tercakup oleh Retention/Finance archive. Sebelum migration diajukan, catat package ID, hard predecessors, legacy-row disposition, API/runtime consumers, catalog assertions, dan executable tests. `booking_cancellation_requests.scope_type/participant_id` tersedia melalui M2D; `refunds.booking_participant_id/refund_policy_snapshot_id` dan legacy `payment_transaction_id` nullability tersedia melalui M3A.

## SG decisions, dependency DAG, dan migration provenance

> **Snapshot addendum Blueprint — superseded.** Tabel gap di bagian ini merupakan duplikasi status 6–12 Desember dan masih memuat PR #137 unmerged. Pertahankan hanya sebagai provenance teknis sampai unique-content crosswalk selesai; status kini mengikuti D4 §§1–§4.

<!-- consolidated-sections: docs/implementation/schema-gap-resolution-blueprint.md-status-addendum -->

> Bagian status, keputusan implementasi, dependency, dan histori SG dipindahkan ke owner bukti schema. Checklist/progress detail tetap berada pada source sampai tahap checklist yang disetujui.

### 1. Ringkasan kesenjangan schema

| ID | Domain | Kesenjangan saat ini | Target desain | Penghambat |
|---|---|---|---|---|
| SG-001 | Booking | Persistence peserta, Booker-level attestation, checkout context/slot tersedia pada main; M1A telah menghapus TemporaryRestrictedUpload dan guard KTP-specific | Gunakan checkout context/slot tanpa upload KTP; NIK disimpan sebagai PII terenkripsi. M1A telah menyelesaikan penghapusan TemporaryRestrictedUpload dan guard KTP-specific. | Tidak ada migration cleanup KTP yang tersisa pada schema main; runtime checkout dan akses Booker pasca-checkout tetap memerlukan implementasi |
| IDENTITY-001 | Identity / Restricted Evidence | Abstraksi identity-document policy berversi per instalasi belum tersedia; baseline main menggunakan `registered_address_ciphertext` setelah M1A | NUN V1 meminta NIK 16 digit dan alamat terdaftar yang diketik; tidak ada upload KTP atau RestrictedEvidenceRecord identitas. M1A pada PR #112 menghapus TemporaryRestrictedUpload/KTP_FRONT dependency dan mengganti nama kolom alamat menjadi `registered_address_ciphertext` tanpa mengubah ciphertext; generic RestrictedEvidence tetap tersedia. Generic document policy tetap paket terpisah | Upload KTP bukan blocker lagi setelah M1A digabung dan deployment preflight selesai; generic identity policy tetap gap Core lintas instalasi |
| API-ACCESS-001 | Booking | Persistence `PublicBookingAccessGrant` tersedia melalui M2A | Gunakan grant hash-only satu per Booking, cookie capability terbatas, expiry/revocation, dan rotasi idempotent | Route/cookie runtime, security, dan E2E tetap harus diverifikasi sebelum checkout publik siap |
| API-ACCESS-002 | Private Trip | Persistence `PublicPrivateTripRequestAccessGrant` tersedia melalui M2A | Grant hash-only berscope satu Request, cookie HttpOnly; public read Request/Offer dan accept/decline tanpa akun/OTP/link | Route/cookie runtime, security, dan E2E tetap harus diverifikasi |
| PAY-EXCEPTION-001 | Payment | `PaymentException`, `PaymentExceptionApplication`, dan `PaymentExceptionResolution` sudah tersedia di `main` melalui PR #123 | Receipt tepercaya, penggabungan receipt ke tahap tepat, return funds, close duplicate/invalid, serta upload bukti `REFUND_PROOF` melalui target `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` | M3B dan M3B2 (`RefundPayoutException`/exceptional payout) telah tersedia pada schema/migration `main`; Media Runtime lokal untuk proof upload tersedia pada PR #137, belum merge/staging. Upload completion/scanning menggunakan shared Media Runtime lokal yang tersedia pada PR #137; belum masuk `main`/staging |
| PARTICIPANT-LIFECYCLE-001 | Booking | M2D telah menambahkan lifecycle peserta dan scope cancellation BOOKING/PARTICIPANT ke schema/migration `main` | Tambahkan status `CANCELLED` dan `FORFEITED`; `scope_type` BOOKING/PARTICIPANT; `participant_id` nullable dengan composite FK; dua partial unique index terpisah (satu request BOOKING aktif per Booking, satu request PARTICIPANT aktif per peserta); larang dua scope aktif bersamaan melalui transaksi yang mengunci Booking; slot tidak dialihkan otomatis | Persistence untuk pembatalan satu peserta dan forfeiture H-3 tersedia; runtime transaction/locking, test, dan populated-database preflight tetap perlu diverifikasi |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | Payment / Refund | Ledger alokasi immutable peserta, adjustment append-only, `Refund.booking_participant_id`, nullable legacy pointer, dan sumber DP/BALANCE sudah tersedia pada `main` melalui M3A | Transaksi provider tetap agregat per Booking; refund/forfeiture dihitung dari paid-share peserta dan sumber transaksi yang terikat | Persistence dan invariant M3A tersedia; orchestration refund per peserta, Midtrans provider runtime, serta verifikasi alur end-to-end tetap merupakan pekerjaan implementasi terpisah |
| PAYMENT-PLAN-001 | Payment | Constraint DP tepat 50% telah tersedia pada `main` melalui M1B; opsi selain FULL 100% atau DP 50% tidak diizinkan untuk NUN V1 | Pilihan pelanggan hanya FULL 100% atau DP tepat 50%; backend menghitung nominal; historical obligation nonconforming ditangani tanpa mengubah fakta uang | Migration + PostgreSQL behavior/catalog probes telah lulus pada integrasi M1B; populated-database preflight tetap wajib sebelum deployment |
| REFUND-PAYOUT-001 | Refund | Guard satu payout sukses per Refund telah tersedia pada `main` melalui M1D | Satu RefundPayout sukses per Refund; retry/kegagalan tetap dicatat pada `refund_payout_attempts` | Migration M1D dan PostgreSQL catalog/behavior tests telah terintegrasi; duplicate legacy payout preflight tetap wajib sebelum deployment |
| SG-003 | Operations | Tidak ada kebutuhan persistence PRE_TRIP; panduan peserta merupakan konten editorial CMS | Gunakan konten CMS yang sudah ada | Tidak |
| SG-004 | Crew | Kontrak roster sederhana dan backend M2E tersedia pada `main` melalui PR #128; PR #129 menambahkan private-contact, Departure History snapshot, dan concurrency tests | DepartureCrewRosterEntry, CrewProfile version safeguards, private-contact audit, snapshot trigger, dan API CRUD roster/profile | Installation-scoped permission + exact Departure/entry binding sesuai isolated client DB; tidak ada per-user Departure ACL V1. UI tetap terpisah |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai melalui PR #29; pengujian PostgreSQL multi-client lulus |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; expiry challenge tetap diverifikasi melalui pencarian unique session token | Selesai melalui PR #29; catalog assertion lulus |
| SG-008 | CMS/Media | Purpose/domain classification dan association guards tersedia di `main`; migration lifecycle tambahan dan backend Media Runtime lokal tersedia pada PR #137 (belum merge) | Five-purpose immutable classification, typed upload intents, purpose-association triggers, typed financial-claim target, serta lifecycle object-version/delivery/cleanup; RestrictedEvidence tetap terpisah | PR #137 menyediakan persistent filesystem, ClamAV, local variants, backend public delivery, dan cleanup worker. Preflight target data, VPS/reverse proxy, role mapping, backup/restore, UI, dan E2E deployment tetap wajib; provider/CDN eksternal bukan prasyarat NUN V1 |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, strategi rollback, dan ownership tetap jelas.

### 5. SG-005 — Durable RateLimitBucket (implemented on main via PR #29)

#### 5.1 Implemented schema and service contract

Model: RateLimitBucket
Table: rate_limit_buckets

| Field | Defined target type | Rule |
|---|---|---|
| id | UUID PK | Internal |
| action | VARCHAR(64) | LOGIN, MFA_TOTP, MFA_RECOVERY, MFA_STEP_UP, etc. |
| scope_hash | VARCHAR(128) | HMAC hash of action/account/IP/session scope; no raw PII |
| window_started_at | TIMESTAMPTZ | Fixed window start |
| attempt_count | INT | Non-negative |
| blocked_until | TIMESTAMPTZ nullable | Current block end |
| expires_at | TIMESTAMPTZ | Cleanup boundary |
| created_at / updated_at | TIMESTAMPTZ | Timestamps |

Constraints/indexes:
- UNIQUE(action, scope_hash, window_started_at).
- Index expires_at for cleanup.
- CHECK attempt_count >= 0.
- Atomic UPSERT/increment; concurrent API instances share the same counters.
- HMAC key harus menjadi secret terpisah dari MFA encryption key. V1 saat ini menggunakan satu key aktif; rotasi mereset bucket aktif dan hanya boleh dilakukan setelah maximum block window berlalu atau setelah transisi dual-key diimplementasikan.
- No raw email, phone, IP address, session token, or recovery code stored.

Rate limit policy defines account + IP buckets, action, fixed window, threshold, block duration, and Retry-After. Current defaults are 5 requests per 300-second window with a 300-second block; values are bounded/configurable via `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_MAX_ATTEMPTS`, and `RATE_LIMIT_BLOCK_SECONDS`. It counts all requests for each action, not only failed attempts.

#### 5.2 Tests

- Parallel increments cannot lose attempts.
- Two API instances observe same bucket.
- Window rollover resets safely.
- Expired cleanup does not remove active blocked bucket.
- HMAC key rotation is currently single-key; do not rotate during an active block window. Dual-key rotation is a future hardening item.
- Rate limit DB outage follows explicit fail-safe policy.

### 6. SG-006 — MFA challenge expiry index decision (resolved)

PR #17 awal menambahkan `sessions_pending_challenge_expiry_idx`, tetapi query challenge mencari Session melalui unique `token_hash` dan memeriksa `challenge_expires_at` pada row yang sama. Tidak ada cleanup worker yang menggunakan index tambahan tersebut.

PR #29 memilih untuk **menghapus index yang tidak digunakan**. Field `challenge_expires_at` dan server-side expiry checks tetap dipertahankan. Catalog assertions memastikan index tersebut tidak ada dan expiry index rate-limit yang benar-benar digunakan cleanup job tersedia.

### 10. Item review schema yang masih tersisa

1. SG-004: turunkan migration roster kru Departure yang tepat (nama field, foreign key, uniqueness, indeks, dan penanganan version opsional) dari spesifikasi roster minimal yang disetujui. Jangan menambahkan katalog CrewRole, status konfirmasi, otomasi overlap/buffer, atau handoff TripExecution.
2. IDENTITY-001: matangkan policy dokumen identitas generik, model/version persistence, migration kompatibilitas, dan acceptance tests sesuai [Rekonsiliasi Desain Schema Identity dan Roster](../implementation/schema-design-reconciliation-identity-and-roster.md).
3. API-ACCESS-001: persistence `PublicBookingAccessGrant` telah tersedia melalui M2A; selesaikan route/cookie runtime, security, dan E2E sebelum checkout publik dinyatakan siap.
4. API-ACCESS-002: persistence `PublicPrivateTripRequestAccessGrant` telah tersedia melalui M2A; selesaikan route/cookie runtime, expiry/revocation behavior, security, dan E2E.
5. PAY-EXCEPTION-001: persistence M3B/M3B2 telah tersedia pada `main`, termasuk `payment_exception_return_payout_attempt_id` dan binding REFUND_PROOF. Pastikan route/service runtime, upload completion/scanning melalui Media Runtime, security, dan E2E sesuai readiness matrix.

Tidak ada keputusan OTP pelanggan, akun pelanggan, participant invitation link, atau pengiriman participant intake yang masih terbuka untuk V1.

### Sequencing dependency

Blueprint ini memetakan persistence yang sudah tersedia dan schema gap yang masih tersisa; dokumen ini bukan izin untuk membuat migration atau runtime. Setiap perubahan schema harus direview terhadap domain ownership, kontrak API, Prisma schema, migration chain, DDL constraints/indexes/triggers, serta PostgreSQL integration/concurrency test sebelum diusulkan ke main. Implementasi tetap menunggu penutupan audit Docs-First seluruh modul.

### Status realisasi batch M1/M2/M3 pada PR #128 — 12 Desember 2026

Paket berikut tidak lagi berstatus sekadar target desain pada branch integrasi `integration/m2e-m3e-m3f-complete`:

- M1A–M1D: cleanup artefak upload KTP, exact 50% DP + Booker name, koreksi FK CapacityAllocation agar alokasi RELEASED dapat menyimpan Departure historis, dan unique satu RefundPayout sukses per Refund.
- M2G: AuditEvent actor provenance.
- M2A: PublicBookingAccessGrant dan PublicPrivateTripRequestAccessGrant berbasis hash.
- M2D: participant CANCELLED/FORFEITED dan scope cancellation BOOKING/PARTICIPANT.
- M2E: CrewProfile Admin serta DepartureCrewRosterEntry per Departure; CrewProfile.version dan roster version safeguards.
- M3A: participant payment allocation ledger.
- M3B: PaymentException dan state guards.
- M3E: Expense void lifecycle, provenance, immutable terminal state, serta AuditEvent HUMAN atomik.
- M3F: FinanceAdjustment reversal penuh satu kali, append-only, actor/reason, dan IdempotencyRecord.

**Snapshot historis setelah PR #129:** `main` memuat 17 migration directories dan 110 Prisma models; CI exact-head #48974477328 SUCCESS pada merge commit `e5c54cb7d47b97282095d742d95d73d23635a704`. Baseline `main` terkini setelah PR #128–#138 adalah 114 Prisma models/tables dan 28 migration directories. CI clean migration/catalog/behavior tidak menggantikan populated-database preflight, provider object inventory, atau deployment evidence.

Dependensi lanjutan tetap dipisahkan: M3C typed reconciliation telah tersedia pada `main`; M3D export, adapter Midtrans, dan runtime orchestration Booking/Payment/Finance yang belum tersedia tetap menjadi gap terpisah, serta deployment/storage workers. Jangan menandai paket tersebut selesai berdasarkan keberhasilan batch ini.

## Context and provenance migrated from Rekonsiliasi Desain Schema — Dokumen Identitas, Roster Kru Departure, dan Penjagaan Integritas

> **Sumber rekonsiliasi historis.** Detail keputusan field/constraint dan acceptance dipertahankan untuk crosswalk. Klaim status dan daftar kerja historis tidak menggantikan D4 §§1–§4 atau tracker T.

<!-- consolidated-preamble: docs/implementation/schema-design-reconciliation-identity-and-roster.md -->

# Rekonsiliasi Desain Schema — Dokumen Identitas, Roster Kru Departure, dan Penjagaan Integritas

> Status: **rekonsiliasi desain dan status implementasi.** M1A KTP cleanup, M1B Booker non-blank CHECK, dan M2E Departure Crew Roster telah tersedia pada `main`; bagian roster mendokumentasikan model/kontrak yang sudah diterapkan, bukan migration target baru. Generic identity-document policy lintas instalasi tetap menjadi target engineering terpisah. Dokumen ini tidak mengubah Prisma model, SQL migration, API runtime, atau database production.

## Context and provenance migrated from Blueprint Resolusi Schema Gaps V1

> **Sumber blueprint historis — snapshot 15 Desember 2026.** Angka 114 models/28 migrations dan pernyataan PR #137 belum merge di preamble lama adalah histori, bukan status `main` terkini. Gunakan D4 §§1–§4 untuk baseline source, D10 untuk acceptance/release gate, dan T untuk progres.

<!-- consolidated-preamble: docs/implementation/schema-gap-resolution-blueprint.md -->

# Blueprint Resolusi Schema Gaps V1

> **Cakupan SG-003/SG-004 saat ini:** SG-003 tidak memerlukan persistence operasional PRE_TRIP. SG-004 hanya memerlukan roster kru Departure sederhana sesuai [Alur Bisnis dan batas operasi](../business/business-workflows.md) dan [Spesifikasi Roster Kru](../implementation/departure-crew-roster-specification.md).


> Status per 15 Desember 2026: `main` berada pada commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` setelah PR #138; CI post-merge #2659 SUCCESS. `main` memuat 114 Prisma models/tables dan 28 migration directories. M1A–M1D, M2A, M2B, M2D, M2E, M2G, M3A, M3B, M3B2, M3C, M3E, dan M3F telah tersedia pada scope backend masing-masing. PR #137 masih membawa migration additive dan Media Runtime lokal; belum di-merge. Populated DB, staging, dan deployment preflight tetap wajib.
