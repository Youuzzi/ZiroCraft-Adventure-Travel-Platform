# Status Implementasi Prisma Schema dan Migration

  > Status diperbarui 12 Desember 2026 setelah verifikasi final sweep. Main tetap memiliki delapan migration, 100 tabel/model, dan 876 scalar columns; PR #82, #83, #84, #85, #87, #88, #91, #92, #93, #94, #95, #96, dan #97 hanya mengubah dokumentasi dan tidak mengubah Prisma schema atau migration. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4`; clean PostgreSQL CI bukan bukti populated production upgrade, runtime domain, atau deployment readiness. Dokumen ini membedakan persistence yang benar-benar tersedia dari runtime domain yang belum dibangun.

## 1. Baseline schema

Main memiliki 100 model/tabel dan 876 scalar columns. Persistence checkout SG-001 digabung melalui PR #40; isolasi purpose media SG-008 melalui PR #46; constraint scope checklist eksekusi SG-003 melalui PR #61. Main memiliki delapan migration, 187 foreign key (33 komposit), 122 unique index non-primary (25 partial/expression), 48 indeks operasional, 198 CHECK constraint, dan 53 trigger. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4` setelah final-sweep docs-only merges; CI tersebut memvalidasi Prisma, clean PostgreSQL migration/catalog, lint, typecheck, tests, dan build, tetapi tidak membuktikan populated production upgrade atau restore. PR #82, #83, #84, #85, #87, #88, #91, #92, #93, #94, #95, #96, dan #97 tidak mengubah Prisma schema atau migration. Belum ada deployment production. Manifest peserta V1 diturunkan dari peserta Booking yang terkonfirmasi dan CapacityAllocation yang eligible; tidak diperlukan tabel attendance.
- Logical Schema dan Data Dictionary dipelihara sebagai dokumen desain kanonis dan direkonsiliasi terhadap Prisma schema main yang berisi 100 tabel/model dan 876 kolom, termasuk SG-001, penutupan scope SG-003, dan SG-008.
- Delapan migration berada pada main setelah SG-003 scope closure:
  1. `20261205080000_initial_schema`
  2. `20261205090000_integrity_constraints`
  3. `20261205100000_mfa_replay_and_challenge_expiry`
  4. `20261206100000_durable_rate_limit_buckets`
  5. `20261206110000_recovery_code_rotation`
  6. `20261207100000_booking_public_checkout`
  7. `20261207150000_media_asset_purpose_isolation`
  8. `20261208100000_execution_checklist_scopes`

- Migration SG-003 membatasi scope checklist ke ON_TRIP/POST_TRIP dan fail-closed bila menemukan scope legacy/tidak dikenal.
- SG-005 durable rate limit dan SG-006 MFA challenge expiry telah direkonsiliasi pada main. SG-008 MediaAsset purpose classification and MediaAssetUploadIntent are now implemented in Prisma/migration via PR #46; media runtime remains unimplemented.
- Delapan migration menjadi baseline CI pada main. Main CI #47932644722 berhasil pada baseline schema; PR #62–#68 kemudian kembali menjalankan clean PostgreSQL migration/catalog assertions, Prisma validation, lint, typecheck, tests, dan build dengan hasil sukses; CI PR #66 #48249622594, PR #67 #48251404074, dan PR #68 #48252201934 juga lulus. Clean migration/catalog checks tidak membuktikan runtime domain atau production readiness.

## 2. Cakupan migration dan CI

CI memvalidasi Prisma schema/client generation, clean PostgreSQL migration deployment, catalog assertions, lint, typecheck, tests, dan build. CI green berarti artefak yang diperiksa lolos pada pipeline tersebut. CI tidak membuktikan:
- semua use case domain sudah tersedia;
- concurrency behavior pada seluruh workflow bisnis;
- semua integration/provider berfungsi;
- production secret provisioning, object storage/scanning, backup/restore, monitoring, dan incident response siap;
- kebijakan bisnis NUN telah diputuskan.

## 3. Status implementasi runtime

Main memiliki NestJS API bootstrap, Health module, shared request context, dan fondasi Identity/Access. Identity/Access mencakup login/logout/me, server-side sessions, password hashing, authorization guards, audit, MFA/TOTP, replay protection, recovery codes, step-up, dan durable rate limiting sesuai implementasi yang merged.

Domain CMS, Catalog, Pricing, Scheduling, Booking, Payment, Cancellation/Refund, Operations, Crew, Finance, Notification, dan Outbox belum tersedia sebagai runtime use case lengkap hanya karena model/schema/API design sudah ada. Kontrak endpoint tetap Rancangan sampai controller, DTO, authorization, OpenAPI, integration tests, dan runtime evidence tersedia pada main.

## 4. Kesenjangan schema yang diketahui

| Gap | Status pada main | Consequence |
|---|---|---|
| SG-001 direct checkout participant persistence | Merged to main via PR #40; migration and Prisma schema passed PR CI #47816998631 and main CI #47817463800 | Main saat ini masih memiliki PublicCheckoutContext, CheckoutParticipantSlot, TemporaryRestrictedUpload, dan guard KTP_FRONT dari rancangan lama. Keputusan Owner 9 Desember 2026 menghapus upload foto KTP dari NUN V1; migration additive harus menghapus TemporaryRestrictedUpload dan guard KTP yang tidak lagi diperlukan sebelum runtime checkout. Booker tetap mengisi seluruh peserta; NIK dikirim sebagai teks terenkripsi. Tidak ada akun pelanggan, OTP, atau participant intake link. |
| REFUND-PAYOUT-001 one successful payout per Refund | Main hanya memiliki UNIQUE (refund_id, payout_sequence), belum membatasi satu payout sukses per Refund | Target DDL menambah UNIQUE (refund_id); retry/failure tetap dicatat pada RefundPayoutAttempt. Migration additive dan constraint/concurrency test belum dibuat |
| PARTICIPANT-LIFECYCLE-001 | Main membatasi `BookingParticipant.status` ke ACTIVE; `BookingCancellationRequest` belum memiliki `scope_type`/`participant_id` dan hanya satu request aktif per Booking | Target menambah CANCELLED/FORFEITED, scope BOOKING/PARTICIPANT, participant composite FK, partial unique index terpisah per scope, serta mutual exclusion di bawah Booking lock; migration additive dan tests belum tersedia |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | Main belum memiliki ledger alokasi per peserta; Refund belum memiliki `booking_participant_id`, `payment_transaction_id` masih wajib, dan sumber multi-transaksi belum tersedia | Tambahkan allocation/adjustment ledger, `Refund.booking_participant_id`, pointer legacy nullable, dan `refund_payment_transaction_sources`; migration additive, runtime, locking, serta tests belum tersedia |
| API-ACCESS-001 Booker access after checkout | `PublicBookingAccessGrant` belum ada pada Prisma/migration main | Target DDL/Data Dictionary menetapkan grant hash-only per Booking dengan expiry/revocation; migration additive dan runtime cookie access belum tersedia |
| API-ACCESS-002 Private Trip Request access | `PublicPrivateTripRequestAccessGrant` belum ada pada Prisma/migration main | Target schema menetapkan grant hash-only per Request, maksimal 180 hari dan dicabut saat Request CLOSED/CONVERTED; migration additive dan runtime belum tersedia |
| PAY-EXCEPTION-001 payment receipt exception | `PaymentException`, `PaymentExceptionApplication`, dan `PaymentExceptionResolution` belum ada pada Prisma/migration main; `MediaAssetUploadIntent.payment_exception_return_payout_attempt_id` juga belum tersedia | Target DDL/API telah ditetapkan; migration harus membuat exception tables, menambah typed financial-claim target pada upload intent, FK/CHECK, dan validasi claim terhadap PaymentException RETURN_FUNDS; ini bukan purpose-association guard baru. Runtime belum tersedia |
| SG-003 PRE_TRIP readiness/persistence | Dihapus dari scope V1; migration main membatasi CHECK ke ON_TRIP/POST_TRIP only | Tidak ada DeparturePreparation atau PRE_TRIP checklist template; migration menolak legacy/unknown scope tanpa menghapus data |
| SG-004 minimal Departure crew roster | Belum dimigrasikan | Kontrak roster sederhana per Departure sudah ditetapkan; persistence migration dan runtime CRUD belum diimplementasikan. Execution-bound CrewAssignment tetap terpisah |
| TEAM-PROFILE-001 public team/guide directory | Belum ada pada Prisma/migration main | Docs-First 10 Desember 2026 menetapkan target TeamMemberProfile, TeamMemberProfileRevision, dan TeamMemberProfileRevisionMedia untuk direktori publik, halaman detail, filter, urutan, dan CMS management. Ini terpisah dari CrewProfile/DepartureCrewRosterEntry; additive migration, constraints, media purpose guard, API, Admin UI, dan public UI belum tersedia. CTA WhatsApp tidak membuat Booking/PrivateTripRequest. |
| SG-005 DurableRateLimitBucket | Selesai dan merged | Digunakan oleh durable multi-instance rate limiting |
| SG-006 MFA challenge expiry index | Selesai/reconciled | Index yang tidak dipakai query dihapus; expiry check tetap berjalan |
| SG-008 MediaAsset purpose | Main: schema/migration baseline merged via PR #46; runtime not started on main. PR #137: additive lifecycle migration and local Media Runtime implementation are present on the branch, not merged | Main has immutable purpose, MediaAssetUploadIntent, purpose/claim guards, and existing scan/publication baseline. The following API/Outbox/archive lifecycle fields and tables remain target additive and are NOT present on main: MediaAsset.storage_object_version, public_delivery_blocked_at, storage_delete_reserved_at, storage_delete_started_at, storage_deleted_at, updated_at; UploadIntent.delete_reserved_at/deleted_at and DELETING/DELETED target lifecycle; RetentionSubject/RetentionAssignment typed MEDIA_ASSET link; FinanceEvidenceArchive + typed FinanceEvidenceArchiveSource; and the three internal Outbox event producers/consumers. No destructive media/Finance archive worker may be enabled before forward-only migration, complete source/Legal Hold preflight, exact-version storage verification (local filesystem proof for NUN V1; provider versioning/encryption proof only for provider mode), exact-version restore reconciliation, and concurrency/security tests. `OPERATIONAL_PRIVATE` stays excluded from V1 |

RestrictedEvidenceRecord merupakan subsistem terpisah dari MediaAsset. Tidak ada KTP RestrictedEvidence untuk NUN V1 setelah keputusan Owner 9 Desember 2026; jangan mengaktifkan storage/scanner KTP atau membuat data bukti identitas yang tidak diperlukan.

## 5. Keputusan bisnis bukan nilai bawaan schema

Keputusan berikut tidak boleh disimpulkan dari schema:
- Booking menjadi CONFIRMED otomatis setelah pembayaran DP agregat pada tingkat Booking tepat 50% diverifikasi, atau pembayaran FULL 100%;
- kebijakan refund/cancellation peserta, reschedule, dan forfeiture per peserta telah dikonfirmasi pada register keputusan; schema tidak boleh menjadi sumber tunggal policy atau mengubah aturan tersebut;
- aktivasi paid checkout production tetap mensyaratkan policy/refund terms yang telah disetujui dipublikasikan, ditampilkan kepada Booker, dan disimpan sebagai snapshot Booking;
- Refund parsial diperbolehkan sesuai policy snapshot, tetapi satu Refund hanya memiliki satu payout sukses; percobaan gagal dicatat terpisah dan tidak menjadi fakta uang keluar;
- masa berlaku instruksi BALANCE merupakan keputusan engineering; expiry 15 menit untuk instruksi awal FULL/DEPOSIT, tenggat H-3, dan rekonsiliasi pembayaran terlambat telah ditetapkan;
- durasi retensi kategori yang belum memiliki dasar hukum/operasional.

Keputusan yang sudah dikonfirmasi — DP tepat 50%, FULL 100%, DP terverifikasi atau FULL terverifikasi mengubah Booking menjadi CONFIRMED, peserta minimal 17 tahun saat checkout, NIK 16 digit diketik tanpa unggah foto/scan KTP dan dilindungi sebagai PII, semua Open/Private Trip mendukung DP, balance H-3, participant required fields, satu bootstrap Owner, dan operator cancellation choice — tercatat pada [Client Decision Register](../business/client-decisions-and-open-items.md). Jangan tanyakan ulang item CONFIRMED.

**Perubahan schema SG-001 pada main, 7 Desember 2026 (PR #40):** migration `20261207100000_booking_public_checkout` mempertahankan guard database legacy minimal 50% dan di bawah 100%; kontrak application/API V1 hanya mengizinkan DP tepat 50% dan migration additive berikutnya wajib memperketat CHECK database menjadi tepat 50%; serta menambahkan field peserta berversi, attestation Booker tingkat Booking, tabel checkout/slot peserta, dan TemporaryRestrictedUpload legacy beserta guard KTP yang harus dibersihkan melalui migration additive; migration juga menambahkan FK bertipe/komposit, indeks, conditional check, dan deferred completeness trigger. Perubahan ini sudah digabung ke main tetapi belum diterapkan ke production. Kalkulasi Payment service dan runtime checkout merupakan pekerjaan implementasi terpisah.

## 6. Gerbang kesiapan production

Masih diperlukan provisioning/invitation/password reset Owner, DB runtime grants, peninjauan enkripsi dan authorization untuk seluruh PII/Restricted Evidence, peninjauan redaction audit dan sensitive read, integration/concurrency/security tests, object storage dan scanning, backup/restore, deployment/monitoring, serta latihan rollback.

**Kesimpulan:** Prisma schema dan delapan migration pada main merupakan persistence baseline, bukan bukti bahwa Adventure Travel Platform V1 runtime telah selesai atau siap production.


| RETENTION-MEDIA-ARCHIVE-001 MediaAsset archive/source-map lifecycle | Not present on Prisma/migration main; target only in Data Dictionary/DDL/docs-first contracts | Additive migration must create typed RetentionSubject/Assignment linkage, FinanceEvidenceArchive generations, FinanceEvidenceArchiveSource typed map + composite MediaAsset identity, LegalHoldSubject direct RetentionSubject FK, Outbox payload/state support, and exact source-version constraints. Must preflight every live Finance FK consumer and legacy Legal Hold; unknown/unresolved rows quarantine and block worker activation. |
| MEDIA-OUTBOX-001 three lifecycle commands | Outbox table baseline exists; event producers/consumers not implemented on main | Add producers/consumers for `media.asset.orphan_cleanup.requested.v1`, `finance.evidence.archive.requested.v1`, and `finance.evidence.original_delete.requested.v1` only after atomic reservation/schema gates; payload opaque IDs/version metadata only; DB reload, deterministic deduplication, DB-time lease/fencing, bounded retry/dead-letter, guarded replay; no external I/O under locks. |


## 7. Cross-domain migration dependency status — 11 Desember 2026

The canonical target work-package DAG is in [Schema Gap Resolution Blueprint §11](../implementation/schema-gap-resolution-blueprint.md). Main critical edges:

- Participant Lifecycle → participant allocation/refund-source ledger.
- One successful RefundPayout per Refund → participant refund and Payment Exception payout semantics.
- Payment Exception/Resolution + Payment-owned RefundPayoutException → typed Finance reconciliation and Finance archive source map.
- Typed Retention/Legal Hold + MediaAsset lifecycle + all four Finance source tables → Finance archive/source map.
- Verified archive + exact provider-version and restore evidence → original-delete worker activation.
- Team Directory and SG-004 Departure roster are independent; neither depends on or replaces the other.
- SG-003 PRE_TRIP and attendance/check-in are not V1 schema gaps.

This is target dependency audit only. No migration IDs, Prisma schema, SQL migration, database or runtime implementation were created by this documentation update.


## 8. Exact migration dependency verification — 11 Desember 2026

The eight migration directories listed in §1 and the full Prisma schema on `main` were inspected directly. Exact verified edges and names:

- CapacityAllocation correction removes `capacity_allocations_booking_departure_fkey` before its supporting `bookings_id_departure_id_key`, after catalog dependency preflight; independent Booking and Departure FKs remain.
- SG-001 KTP cleanup targets `temporary_restricted_uploads`, `restricted_evidence_records_ktp_front_pair_ck`, `restricted_evidence_records_one_ktp_front_per_participant_uq`, and the KTP-dependent portions of `enforce_v1_booking_checkout_completeness()` / `enforce_public_checkout_context_completion()`. Checkout contexts/slots, identity/version guards, encrypted typed address, and generic RestrictedEvidence remain.
- SG-008 has five existing CMS/Catalog association triggers; `CMS_CONTENT` and SiteConfigurationRevision media already exist. Team Directory adds a sixth association guard. Existing MediaAsset identity/visibility, UploadIntent lifecycle, and Finance claim/source guards must be preserved.
- RefundPayout, RefundPayoutAttempt, Expense, OutboxMessage, DataRetentionPolicy, LegalHoldCase, and polymorphic LegalHoldSubject already exist. PaymentException/Resolution/return-payout-attempt, Payment-owned `refund_payout_exceptions`, typed RetentionSubject/Assignment, direct typed Legal Hold linkage, FinanceEvidenceArchive/source-map, and MediaAsset lifecycle columns are target additions absent from the eight migrations.
- `users.status=INVITED` is present. `user_invitations` and `password_reset_tokens` are fully specified target tables but absent from Prisma/migrations. TeamMemberProfile/revision/media and DepartureCrewRosterEntry are absent; CrewProfile and Departure exist, while CrewAssignment remains TripExecution-bound.
- Typed reconciliation (including SYSTEM_IMPORT provenance and `reconciliation_reversals`) and Finance export `finance_report_export_jobs` are fully specified target DDL, but not present in Prisma/migrations. Export lifecycle is a separate M3D package after M3C; it does not depend on MediaAsset proof archive.

This confirms schema dependencies only. It does not claim production database deployment or populated-data compatibility, and it does not authorize migration/runtime implementation. No Prisma schema, migration SQL, database, or runtime code was changed/run by this documentation update.

## 9. Target DDL contract status correction — 11 Desember 2026

The Logical Schema, target DDL, Data Dictionary, API, Transaction Specification, and Identity Security docs now align on the following complete design targets:
- `user_invitations` and `password_reset_tokens`;
- Payment-owned `refund_payout_exceptions` separately from PAY-EXCEPTION-001;
- four-source typed `reconciliation_records` refinement and append-only `reconciliation_reversals`, including internal SYSTEM_IMPORT provenance;
- `finance_report_export_jobs` with requester-only access, immutable scope/filter/metric snapshot, REPEATABLE READ `data_as_of`, database-time lease/fencing, private encrypted artifact, expiry and cleanup.

These are contract-complete design targets, not existing Prisma models or deployed tables. M3D Finance export follows M3C reconciliation and is independent of M4C Finance proof archive. No migration/runtime implementation is claimed.

## 10. Final sweep baseline confirmation — 12 Desember 2026

PR #82, #83, #84, #85, #87, #88, #91, #92, #93, #94, #95, #96, dan #97 hanya menyentuh dokumentasi dan telah merged. Verifikasi source `main` setelah final sweep tetap menunjukkan 100 Prisma models/tables, 876 scalar columns, dan delapan migration directories. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4`; run tersebut memvalidasi clean PostgreSQL 18.7 migration/catalog, Prisma, lint, typecheck, tests, dan build. Tidak ada populated-client preflight, production deployment, runtime workflow, provider integration, atau restore evidence yang disimpulkan dari CI ini. Tidak ada Prisma schema atau migration yang diubah oleh final sweep.

- PR #98 merupakan docs-only; Main CI #2201 SUCCESS pada exact main commit `d675549aaffba592c9bc03fd79923d2fa11698a4`. Baseline schema tetap 100 model/tabel, 876 scalar columns, dan delapan migration.
