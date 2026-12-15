# Status Implementasi Prisma Schema dan Migration

  > Status baseline `main`: **114 Prisma models/tables dan 28 migration directories** pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d`; CI post-merge #2659 SUCCESS. Status branch PR #137 yang sedang diaudit: **120 Prisma models dan 37 migration directories**. Angka branch PR tidak boleh ditulis sebagai kondisi `main` sebelum merge. Bagian historis di bawah masih memuat snapshot 100 tabel/876 kolom/delapan migration dan status sebelum PR #112–#138; seluruh klaim tersebut harus dibaca sebagai histori pada tanggal yang disebut, bukan baseline terkini.

## 1. Baseline schema terkini — 15 Desember 2026

`main` pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` memiliki **114 Prisma models/tables dan 28 migration directories**. CI post-merge #2659 SUCCESS. Hitungan rinci FK/index/CHECK/trigger dari snapshot 100 model sebelumnya tidak dipakai sebagai katalog terkini sampai audit katalog ulang dilakukan.

Paket schema/backend yang telah tersedia pada `main` sesuai scope masing-masing:

- **M1A–M1D:** cleanup artefak upload KTP legacy, guard DP tepat 50% + Booker name, koreksi relasi historis CapacityAllocation, dan satu payout sukses per Refund.
- **M2B:** invitation/password-reset lifecycle dan session revocation.
- **M2E:** CrewProfile, DepartureCrewRosterEntry, dan Departure History roster snapshot.
- **M3A:** participant payment allocation ledger dan sumber pembayaran DP/BALANCE.
- **M3B:** PaymentException, applications, return payout attempts, dan resolutions.
- **M3B2:** RefundPayoutException dengan verified-only exceptional cash-out.
- **M3C:** typed Finance reconciliation, SYSTEM_IMPORT provenance, idempotency, dan reversal.

Paket yang tetap menjadi gap terpisah pada baseline ini antara lain generic identity-document policy lintas instalasi, TeamMemberProfile/CMS Team Directory additive schema, SG-008 Media Runtime pada PR #137 (belum merge ke `main`), RetentionSubject/Assignment dan typed Legal Hold linkage, M3D export, serta M4 archive/worker. Public access grants, participant lifecycle, allocation ledger, PaymentException, RefundPayoutException, dan typed reconciliation sudah tersedia pada schema/migration `main`. Status tiap paket harus mengikuti Schema Gap Resolution Blueprint dan Implementation Readiness Matrix, bukan asumsi bahwa semua target design telah dimigrasikan.

**Catatan histori:** bagian 2–10 di bawah mempertahankan catatan audit bertanggal dan snapshot sebelum PR #128–#136. Pernyataan 100 model/876 kolom/delapan migration atau gap yang saat itu belum tersedia adalah fakta historis pada tanggal tersebut, bukan status terkini. Gunakan bagian 1 ini dan Schema Gap Resolution Blueprint untuk status `main` terbaru.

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
| SG-001 direct checkout participant persistence | Checkout context/slot dan field peserta tersedia di `main`; M1A–M1D telah digabung melalui PR #128 dan migration tersedia pada baseline `main` | M1A telah menghapus `TemporaryRestrictedUpload` dan guard KTP-specific, mempertahankan `PublicCheckoutContext`, `CheckoutParticipantSlot`, serta RestrictedEvidence generik; alamat terdaftar disimpan pada `registered_address_ciphertext`. M1B menegakkan DP tepat 50% dan Booker name; M1C memperbaiki relasi historis CapacityAllocation; M1D menegakkan satu payout sukses per Refund. Tidak ada upload foto KTP pada NUN V1. Runtime checkout/payment dan populated-database preflight tetap gerbang terpisah. |
| REFUND-PAYOUT-001 one successful payout per Refund | M1D telah menerapkan UNIQUE (`refund_id`) pada `RefundPayout` di `main` | Satu payout sukses per Refund ditegakkan oleh database; percobaan gagal/ambigu tetap dicatat pada `RefundPayoutAttempt`. Populated-database preflight tetap diperlukan sebelum deployment. |
| PARTICIPANT-LIFECYCLE-001 | M2D telah menambahkan lifecycle peserta dan scope pembatalan per BOOKING/PARTICIPANT pada `main` | `BookingParticipant` mendukung lifecycle CANCELLED/FORFEITED dan `BookingCancellationRequest` menyimpan `scope_type`/`participant_id` dengan relasi composite ke peserta dan Booking. Runtime use case, concurrency, dan populated-database preflight tetap harus dinilai terpisah. |
| PARTICIPANT-PAYMENT-ALLOCATION-001 | M3A telah menambahkan ledger alokasi peserta, adjustment append-only, relasi Refund ke peserta, pointer legacy nullable, dan sumber multi-transaksi pada `main` | Persistence tersedia; runtime read/adjustment/refund orchestration, locking, dan populated-database preflight tetap perlu diverifikasi |
| API-ACCESS-001 Booker access after checkout | M2A telah menambahkan `PublicBookingAccessGrant` ke schema/migration `main` | Grant hash-only per Booking tersedia; cookie/route runtime dan E2E masih harus diverifikasi |
| API-ACCESS-002 Private Trip Request access | M2A telah menambahkan `PublicPrivateTripRequestAccessGrant` ke schema/migration `main` | Grant hash-only per Request tersedia; cookie/route runtime dan E2E masih harus diverifikasi |
| PAY-EXCEPTION-001 payment receipt exception | M3B/M3B2 telah menambahkan PaymentException, Application, Resolution, return-payout attempt, RefundPayoutException, dan typed proof target ke schema/migration `main` | Persistence dan exception runtime yang termasuk M3B/M3B2 tersedia; Midtrans provider adapter, shared Media Runtime lokal pada PR #137, dan end-to-end deployment tetap merupakan gerbang terpisah |
| SG-003 PRE_TRIP readiness/persistence | Dihapus dari scope V1; migration main membatasi CHECK ke ON_TRIP/POST_TRIP only | Tidak ada DeparturePreparation atau PRE_TRIP checklist template; migration menolak legacy/unknown scope tanpa menghapus data |
| SG-004 minimal Departure crew roster | M2E telah menambahkan DepartureCrewRosterEntry dan CrewProfile schema/migration ke `main` | Backend CRUD, private-contact audit, Departure History snapshot, dan concurrency tests telah tersedia; CrewAssignment tetap deferred. UI tetap terpisah |
| TEAM-PROFILE-001 public team/guide directory | Belum tersedia pada `main`; schema/migration, TeamMemberProfile lifecycle, CMS Page `TEAM_DIRECTORY`, dan Admin/Public backend routes telah tersedia pada branch PR #137 (belum merge) | Ini terpisah dari CrewProfile/DepartureCrewRosterEntry yang sudah tersedia pada `main` melalui M2E. Sisa gerbang PR #137: integrasi UI Admin/website, role mapping deployment, E2E publication/media/delivery, dan staging validation. CTA WhatsApp tidak membuat Booking/PrivateTripRequest. |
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

**Riwayat SG-001 pada main:** migration awal `20261207100000_booking_public_checkout` pernah membawa guard DP dan artefak upload KTP legacy. PR #128 kemudian menerapkan M1A–M1D secara additive: membersihkan artefak KTP, menegakkan DP tepat 50%, memperbaiki relasi CapacityAllocation, dan membatasi satu payout sukses per Refund. Kondisi lama tidak lagi menggambarkan schema `main` saat ini. Checkout/payment runtime dan populated-database preflight tetap terpisah dari ketersediaan schema.

## 6. Gerbang kesiapan production

Masih diperlukan provisioning/invitation/password reset Owner, DB runtime grants, peninjauan enkripsi dan authorization untuk seluruh PII/Restricted Evidence, peninjauan redaction audit dan sensitive read, integration/concurrency/security tests, object storage dan scanning, backup/restore, deployment/monitoring, serta latihan rollback.

**Kesimpulan:** Prisma schema dan 28 direktori migration pada main merupakan persistence baseline, bukan bukti bahwa Adventure Travel Platform V1 runtime telah selesai atau siap production.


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

The 28 migration directories listed in §1 and the full Prisma schema on `main` were inspected directly. Exact verified edges and names:

- CapacityAllocation correction removes `capacity_allocations_booking_departure_fkey` before its supporting `bookings_id_departure_id_key`, after catalog dependency preflight; independent Booking and Departure FKs remain.
- M1A telah menghapus `temporary_restricted_uploads`, constraint/index KTP_FRONT, dan dependency KTP pada deferred checkout functions dari `main`; checkout contexts/slots, identity/version guards, `registered_address_ciphertext`, dan RestrictedEvidence generik tetap dipertahankan.
- SG-008 has five existing CMS/Catalog association triggers; `CMS_CONTENT` and SiteConfigurationRevision media already exist. Team Directory adds a sixth association guard. Existing MediaAsset identity/visibility, UploadIntent lifecycle, and Finance claim/source guards must be preserved.
- RefundPayout, RefundPayoutAttempt, Expense, OutboxMessage, DataRetentionPolicy, LegalHoldCase, polymorphic LegalHoldSubject, PaymentException/Application/Resolution/return-payout-attempt, Payment-owned `refund_payout_exceptions`, typed reconciliation sources/reversals, participant allocation/refund source ledger, and public access grants sudah tersedia pada `main`. Gap persistence yang tersisa meliputi typed RetentionSubject/Assignment, direct typed Legal Hold linkage, FinanceEvidenceArchive/source-map, MediaAsset lifecycle columns, dan M3D report export.
- `users.status=INVITED`, `user_invitations`, dan `password_reset_tokens` tersedia pada Prisma/migration `main` melalui M2B. TeamMemberProfile/revision/media masih belum tersedia pada `main` dan berada pada PR #137; DepartureCrewRosterEntry tersedia melalui M2E. CrewProfile dan Departure tersedia; CrewAssignment (bila tercatat pada schema legacy) tetap merupakan target deferred yang terikat pada TripExecution dan tidak digunakan/dibuat/dibaca/diubah/diekspose pada NUN V1.
- Typed reconciliation empat sumber canonical (termasuk SYSTEM_IMPORT provenance dan `reconciliation_reversals`) tersedia pada `main` melalui M3C. Finance export `finance_report_export_jobs` belum tersedia dan tetap menjadi paket M3D setelah M3C; export lifecycle tidak bergantung pada MediaAsset proof archive.

This confirms schema dependencies only. It does not claim production database deployment or populated-data compatibility, and it does not authorize migration/runtime implementation. No Prisma schema, migration SQL, database, or runtime code was changed/run by this documentation update.

## 9. Target DDL contract status correction — 11 Desember 2026

The Logical Schema, target DDL, Data Dictionary, API, Transaction Specification, and Identity Security docs now align on the following complete design targets:
- `user_invitations` and `password_reset_tokens`;
- Payment-owned `refund_payout_exceptions` separately from PAY-EXCEPTION-001;
- four-source typed `reconciliation_records` refinement and append-only `reconciliation_reversals`, including internal SYSTEM_IMPORT provenance;
- `finance_report_export_jobs` with requester-only access, immutable scope/filter/metric snapshot, REPEATABLE READ `data_as_of`, database-time lease/fencing, private encrypted artifact, expiry and cleanup.

These are contract-complete design targets, not existing Prisma models or deployed tables. M3D Finance export follows M3C reconciliation and is independent of M4C Finance proof archive. No migration/runtime implementation is claimed.

## 10. Final sweep baseline confirmation — 12 Desember 2026

PR #82, #83, #84, #85, #87, #88, #91, #92, #93, #94, #95, #96, dan #97 hanya menyentuh dokumentasi dan telah merged. Verifikasi source `main` pada exact commit `0845c0eb2359f99bc289b1cbee798f85748bb57d` menunjukkan 114 Prisma models/tables dan 28 migration directories; angka 100/876/delapan adalah snapshot historis sebelum PR #128–#136. Main CI #2201 SUCCESS pada exact commit `d675549aaffba592c9bc03fd79923d2fa11698a4`; run tersebut memvalidasi clean PostgreSQL 18.7 migration/catalog, Prisma, lint, typecheck, tests, dan build. Tidak ada populated-client preflight, production deployment, runtime workflow, provider integration, atau restore evidence yang disimpulkan dari CI ini. Tidak ada Prisma schema atau migration yang diubah oleh final sweep.

- PR #98 merupakan docs-only; Main CI #2201 SUCCESS pada exact main commit `d675549aaffba592c9bc03fd79923d2fa11698a4`. Baseline schema terkini adalah 114 model/tabel dan 28 migration directories; angka 100/876/delapan merupakan snapshot historis.
