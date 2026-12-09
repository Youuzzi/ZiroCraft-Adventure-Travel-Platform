# Blueprint Resolusi Schema Gaps V1

> **SG-003/SG-004 current scope:** SG-003 requires no PRE_TRIP operational persistence. SG-004 requires only the minimal Departure crew roster defined in [the controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md) and [roster specification](./sg-004-minimal-departure-crew-roster-specification.md).


> Status per 9 Desember 2026: SG-001 dan SG-008 database/schema changes sudah merged ke main; SG-003/SG-004 documentation closure merged via PR #60 dan SG-003 scope CHECK via PR #61. Main memiliki 100 model/tabel, 876 scalar columns, dan delapan migrations. Blueprint ini membedakan persistence yang sudah ada dari schema proposal yang belum dimigrasikan. Baseline Prisma/SQL harus selalu diverifikasi terhadap migration aktual, bukan proposal historis. Setiap perubahan harus direview terhadap PostgreSQL DDL, foreign keys, indexes, constraints, lifecycle, dan integration tests sebelum migration dibuat.

## 1. Ringkasan schema gaps

| ID | Domain | Gap saat ini | Target proposal | Blocking |
|---|---|---|---|---|
| SG-001 | Booking | Persistence peserta, Booker-level attestation, checkout context/slot, dan temporary KTP upload sudah tersedia di main | Tidak ada schema extension tambahan; gunakan BookingParticipant dan checkout/upload models yang sudah dimigrasikan. WNI-only tetap eligibility policy, bukan field nationality | Schema selesai via PR #40; runtime checkout, storage, dan scanner masih memerlukan implementasi terpisah |
| SG-002 | Operations | Attendance hanya tersimpan pada DepartureHistoryParticipant snapshot | DepartureParticipantAttendance | Ya, sebelum live manifest/attendance |
| SG-003 | Operations | Tidak ada kebutuhan persistence PRE_TRIP; panduan peserta adalah CMS editorial content | Existing CMS content only | Tidak |
| SG-004 | Crew | Belum ada pencatatan roster sederhana per Departure | Minimal DepartureCrewRosterEntry | Ya, sebelum Admin crew roster runtime |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai pada PR #29; PostgreSQL multi-client test passed |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; challenge expiry tetap diverifikasi melalui unique session token lookup | Selesai pada PR #29; catalog assertions passed |
| SG-008 | CMS/Media | Purpose/domain classification dan association guards sudah tersedia di main | Five-purpose immutable classification, typed upload intents, eight association guards, publication/claim protections; RestrictedEvidence tetap terpisah | Database implemented via PR #46; runtime and target-environment gates remain |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, rollback strategy, dan ownership tetap jelas.

## 2. SG-001 — Participant data on public checkout (re-scope)

> Detailed engineering contract: [SG-001 — Booking dan Public Checkout Design V1](./sg-001-booking-public-checkout-design.md). This blueprint remains the high-level gap map; field-level persistence, checkout session security, upload limits, lock order, migration compatibility, and acceptance criteria are specified in the linked design. SG-001 design is closed and merged to main via PR #40; CI/clean PostgreSQL validation passed in run #47816998631; runtime remains blocked until storage/scanner adapters, application security tests, and operational go-live gates pass.

### 2.1 Temuan dan keputusan alur

Desain SG-001 sebelumnya mengusulkan `BookingParticipantIntake` dengan token, delivery channel, expiry, revocation, dan reissue. Proposal tersebut tidak sesuai dengan alur pelanggan yang ditetapkan: seluruh data peserta diisi langsung pada halaman checkout website publik, bukan melalui tautan intake terpisah.

Alur yang menjadi baseline:
1. Pengunjung memilih trip, paket, Departure, Meeting Point, jumlah peserta, dan add-on pada website publik.
2. Checkout menampilkan Data Pemesan dan satu form Data Peserta untuk setiap orang.
3. Setiap peserta mempunyai record tersendiri; Booker dapat mengisi seluruh form dalam satu checkout dan memberikan satu persetujuan untuk seluruh pengajuan.
4. Seluruh data peserta dikirim bersama checkout Booking dalam satu request; server membuat BookingParticipant records dalam transaksi Booking.
5. Setelah Booking dibuat, pelanggan tetap berada di website NUN pada halaman pembayaran yang terikat ke Booking. Tidak ada payment link terpisah, external hosted checkout redirect, participant invitation link, OTP, atau reissue link dalam baseline V1.

### 2.2 Dampak schema

**SG-001 token-intake model dibatalkan.** Jangan membuat tabel `BookingParticipantIntake` untuk menyimpan token atau workflow undangan. Lakukan audit terhadap model `BookingParticipant` yang sudah ada dan cocokkan seluruh field dengan confirmed participant requirements pada [Client Decision Register](../business/client-decisions-and-open-items.md).

Main baseline before the SG-001 feature branch contained these existing fields: `full_name`, `identity_reference_ciphertext`, `phone`, `emergency_contact_name`, `emergency_contact_phone`, `special_notes`, `status`, serta relasi ke `RestrictedEvidenceRecord`. Field wajib yang belum tersedia: date of birth, gender, KTP address, official hiking/SIMAKSI booking code, emergency contact relationship, dan Booker-level checkout attestation. V1 hanya menerima peserta minimal 17 tahun saat checkout; tidak ada guardian attestation. KTP evidence hanya sisi depan. WNI-only adalah checkout eligibility policy V1, bukan field peserta yang dipersist. NIK/KTP tidak otomatis membuktikan kewarganegaraan; prosedur verifikasi operasional yang diperlukan harus ditutup sebelum go-live. Karena itu SG-001 menggunakan migration perluasan `BookingParticipant` dan tiga model checkout/upload sementara — bukan `BookingParticipantIntake` token table. Migration tersebut sudah merged ke main melalui PR #40. KTP image dapat direlasikan melalui `RestrictedEvidenceRecord` dengan evidence type yang sesuai; jangan menaruh storage key atau file publik pada BookingParticipant.

Data identitas NIK/KTP tetap harus dienkripsi/dibatasi sesuai restricted evidence contract; perubahan UX ini tidak mengurangi kewajiban perlindungan data.

### 2.3 SG-001 main persistence mapping

| Kebutuhan checkout | Prisma/SQL main representation | Status |
|---|---|---|
| Full name | `full_name` tersedia | Gunakan field existing |
| NIK | `identity_reference_ciphertext` tersedia nullable | Pastikan kontrak field ini memang NIK; wajibkan pada validasi Booking baru dan jangan menyimpan plaintext |
| Phone peserta | `phone` tersedia nullable | Wajibkan pada validasi Booking baru |
| Emergency contact name/phone | Keduanya tersedia nullable | Wajibkan pada validasi Booking baru |
| Kebijakan identitas V1 | WNI-only diputuskan; tidak ada field region/nationality di payload V1 | Komunikasikan eligibility WNI-only; jangan klaim NIK/KTP membuktikan kewarganegaraan; tutup prosedur verifikasi operasional sebelum go-live; desain identity-document abstraction untuk ekspansi WNA sebagai perubahan additive |
| Date of birth | `BookingParticipant.date_of_birth DATE` | Present on main via PR #40; server enforces age >=17 at checkout |
| Gender | `gender_code varchar(24)` | Added; CHECK `MALE`/`FEMALE` |
| KTP address | `ktp_address_ciphertext bytea` | Added; encryption occurs in application layer |
| Official hiking/SIMAKSI booking code | `hiking_booking_code varchar(100)` | Added; required for V1 checkout |
| Emergency contact relationship | `emergency_contact_relationship varchar(80)` | Added; required for V1 checkout |
| Health/allergy notes | Legacy `special_notes` retained | New optional `health_notes_ciphertext bytea` |
| KTP image | Relasi ke `RestrictedEvidenceRecord` tersedia | Gunakan restricted archive dengan evidence type `KTP_FRONT` saja pada V1; bukan public MediaAsset |
| Booker checkout attestation | `Booking` fields `data_attested_by_booker`, `data_attested_at`, `attestation_text_version`, `checkout_intake_version` | Added; no participant-level attestation field |

WNI-only untuk V1 telah diputuskan product owner; NUN operational sign-off tetap dicatat sebagai follow-up. Peserta harus minimal 17 tahun pada saat checkout; tidak ada parent/guardian attestation. KTP evidence hanya sisi depan (`KTP_FRONT`). Keputusan produk: satu Booker boleh mengisi seluruh data peserta dalam satu checkout; tidak ada konfirmasi individual peserta. Booker memberikan satu attestation pada level checkout. Gender menggunakan controlled code `MALE`/`FEMALE` dengan label UI `Laki-laki`/`Perempuan`; panduan eRinjani TNGR yang ditinjau memakai `Male`/`Female`. Migration is merged to main via PR #40. Legacy rows remain version 0 and nullable; V1 rows are version 1 and guarded by conditional CHECK constraints plus deferred Booking/participant/KTP completeness triggers. These fields and tables are present in the main Prisma schema/migration; they are not yet deployed to production. Lihat [SG-001 Design V1](./sg-001-booking-public-checkout-design.md) untuk field contract dan failure/security detail.

### 2.4 Transaction dan API requirements

- `POST /public/bookings` memerlukan active checkout context cookie yang cocok dengan Departure target; `participantCount` dan `participants[]` harus sama. Private Trip Offer acceptance memakai context yang terikat pada Offer yang tepat.
- Setiap elemen peserta berisi field wajib sesuai register keputusan, attestation Booker pada checkout, dan referensi opaque ke temporary KTP upload milik slot peserta yang sama. Upload mengikuti [Restricted Evidence dan Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md); KTP tidak masuk MediaAsset/CMS.
- Backend memvalidasi semua peserta dan satu CLEAN upload intent per slot sebelum commit; tidak membuat Booking dengan placeholder participant yang belum memiliki data wajib. NIK dikirim sebagai string 16 digit dan dienkripsi server-side.
- Booking, seluruh BookingParticipant, snapshot, add-ons, PaymentObligation, CapacityAllocation, history, audit, outbox, dan idempotency result harus mengikuti transaction boundary Booking.
- Checkout harus idempotent. Retry request yang sama tidak boleh menggandakan Booking atau participant records.
- Jika kapasitas tidak tersedia atau satu peserta gagal validasi, seluruh transaksi checkout gagal secara atomik; jangan meninggalkan Booking/slot peserta parsial.
- Participant PII tidak boleh dikembalikan ke Booker melebihi kebutuhan tampilan dan access scope. Masking dan backend authorization tetap berlaku.
- Satu attestation Booker pada checkout menyatakan data seluruh peserta yang dikirim benar; ini bukan OTP atau bukti verifikasi identitas terpisah.

### 2.5 Policy boundary

Kebutuhan field peserta dan alur checkout langsung sudah menjadi baseline. Tidak ada akun pelanggan, OTP pelanggan, participant invitation link, atau endpoint intake terpisah. Engineering menetapkan semua field wajib dan bukti KTP yang diwajibkan harus lengkap serta lolos validasi sebelum Booking dibuat. Temporary upload context bukan akun pelanggan dan bukan bukti verifikasi identitas.

### 2.6 Acceptance tests

- Checkout satu peserta membuat satu BookingParticipant.
- Checkout beberapa peserta membuat tepat satu record per peserta dan jumlahnya sama dengan participantCount.
- Data Peserta tampil langsung pada checkout; satu Booker boleh mengisi semua bagian, dan satu attestation Booker mencakup seluruh pengajuan.
- Tidak ada participant-intake token, invitation link, OTP, atau endpoint intake terpisah.
- Checkout gagal atomik bila field wajib salah/tidak lengkap atau kapasitas tidak tersedia.
- Retry dengan Idempotency-Key sama tidak menggandakan Booking maupun peserta.
- NIK/KTP tidak muncul pada log/audit biasa dan evidence tidak dapat diakses publik.
- Upload authorization hanya dapat menulis satu object privat dan tidak memberi read/list access.
- Scanner error/unavailable tidak fail-open; checkout tidak dapat claim evidence selain CLEAN.
- Retry/rollback/idempotency dan expiry cleanup mengikuti Restricted Evidence contract.

### 2.7 Temporary upload persistence — SG-001 main schema

SG-001 includes three ephemeral models in addition to the BookingParticipant field extension. These Prisma models and SQL tables are merged to main via PR #40; runtime storage/scanner integration is not yet implemented:

- **PublicCheckoutContext**: anonymous website checkout state; context_token_hash, checkout_kind, typed Departure/PrivateTripOffer target, participant_count, status ACTIVE/COMPLETED/EXPIRED/REVOKED, idle/absolute expiry and timestamps. No User/Booker account relation.
- **CheckoutParticipantSlot**: checkout_context_id, slot_number, opaque ID, created_at; UNIQUE(checkout_context_id, slot_number). One slot per participant. `BookingParticipant.checkout_participant_slot_id` persists the exact slot binding.
- **TemporaryRestrictedUpload**: context + participant_slot binding, evidence_type, opaque storage_key, expected/verified MIME/size/checksum, encryption key reference, scanner completion/engine/version/result code, and pinned object version, upload_status AUTHORIZED/UPLOADED/CLAIMED/EXPIRED/REVOKED/DELETING/DELETED, scan_status PENDING/CLEAN/REJECTED/ERROR, expires_at, claimed_at, delete_reserved_at, deleted_at, claimed_evidence_record_id UNIQUE, timestamps.

A slot may have rejected/expired historical attempts, but only one active or CLEAN-unclaimed upload may exist per `(slot, evidence_type)`; V1 evidence type is `KTP_FRONT` only. Partial unique indexes enforce one active and one claimed upload per slot/evidence type; unique claimed_evidence_record_id prevents reusing a claimed object. Claimed upload rows are immutable and intake schema versions are monotonic. The Booking transaction creates the participant-specific RestrictedEvidenceRecord and changes TemporaryRestrictedUpload to CLAIMED atomically. The permanent BookingParticipant stores its unique checkout_participant_slot_id; a deferred DB guard checks the KTP evidence and claimed upload point to the same participant slot. The object remains private; SQL rollback leaves the upload temporary/retryable. Cleanup first reserves an expired/revoked, unclaimed row as DELETING under a DB row lock, deletes the pinned object version outside the SQL transaction, then marks DELETED. Claim and cleanup contend on the same row; no automatic bucket lifecycle deletion may bypass DB state. The checkout attestation records the Booker's declaration, server timestamp, and confirmation-text version at Booking/checkout level; it does not claim participant self-confirmation. There is no guardian attestation in V1. Engineering baseline proposal: 10 MiB per image with JPEG/PNG only; HEIC is disabled until the selected decoder/scanner capability is verified. Other proposed limits are 5-minute write authorization, context 30-minute idle/2-hour absolute, upload intent max 30 minutes, and 24-hour cleanup grace. These values must be verified against infrastructure and deployed from one configuration source; they are not current runtime behavior.

## 3. SG-002 — DepartureParticipantAttendance

> Detailed model, registration timing, two-axis state machine, history revision behavior, composite FK, correction permissions, migration, and tests: [SG-002 — Departure Participant Attendance Design V1](./sg-002-departure-participant-attendance-design.md). The detailed design supersedes older shorthand in this section and is the reference for the proposed attendance schema delta.

### 3.1 Verified gap

DepartureHistoryParticipant stores only immutable finalized booleans/timestamps. No live attendance record exists for check-in/correction. Booking starts PENDING_PAYMENT; attendance must not be created during checkout. It is registered only when Booking becomes CONFIRMED through Booking confirmation's Operations application port in the same transaction.

### 3.2 Proposed model

- `DepartureParticipantAttendance`: one row per BookingParticipant + Departure, with composite FKs proving participant→Booking and Booking→Departure.
- Separate registrationStatus (ACTIVE/CANCELLED/RESCHEDULED), attendanceStatus (PENDING/PRESENT/ABSENT), and departureStatus (PENDING/DEPARTED/NOT_DEPARTED).
- Valid combinations: PENDING/PENDING, PRESENT/PENDING, PRESENT/DEPARTED, PRESENT/NOT_DEPARTED, ABSENT/NOT_DEPARTED. ABSENT atomically implies NOT_DEPARTED.
- Add `registration_status_snapshot` and `departure_recorded_at` to DepartureHistoryParticipant; add `revision_reason` to DepartureHistoryRecord for revisions >1.

### 3.3 Lifecycle and finalization

1. Booking CONFIRMED creates ACTIVE/PENDING/PENDING attendance rows atomically; PENDING_PAYMENT checkout creates none.
2. Booking cancellation/reschedule before check-in marks registration CANCELLED/RESCHEDULED; rows are retained and excluded from active manifest.
3. Check-in and actual departure are separate decisions. Corrections before finalization require reason, expectedVersion, actor/time, AuditEvent.
4. Finalization blocks while any ACTIVE participant remains PENDING; history maps two axes to booleans and stores registration status.
5. After finalization, live attendance and old history revisions are immutable; corrections create a new DepartureHistoryRecord revision with reason/actor/time.
6. Attendance records must reference an existing BookingParticipant through the owning Booking and Departure relationship. Whether NUN accepts walk-ins/on-site sales is NUN SOP; Core does not decide it.

### 3.4 Open gates

Booking confirmation timing is decided: a verified aggregate Booking-level DP payment selected at 50%, 60%, or 70%, or verified FULL (100%) changes Booking to CONFIRMED. No participant-level payment allocation/status is tracked. Remaining NUN decisions are late-arrival handling, walk-in policy, and cancellation after check-in/empty-manifest approval. Engineering owns composite integrity, lock order, idempotency, state guards, and history revision implementation.

## 4. SG-003 — simplified PRE_TRIP operating model

SG-003 no longer creates an internal PRE_TRIP checklist/readiness subsystem. NUN publishes participant packing/equipment guidance through the existing CMS package-content capability and coordinates participants/crew offline. No DeparturePreparation tables, checklist snapshots, readiness state, evidence workflow, or TripExecution READY gate are required. See [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md).

## 5. SG-004 — minimal Departure crew roster

SG-004 retains a simple Admin-maintained crew roster per Departure. The proposed persistence record and CRUD contract are defined in [Minimal Departure Crew Roster Specification](./sg-004-minimal-departure-crew-roster-specification.md). No CrewRole catalogue, planned-assignment lifecycle, overlap/buffer triggers, or automatic TripExecution handoff is required. Crew confirmation and availability remain offline. This minimal roster model is the only remaining SG-004 schema gap; no migration/runtime implementation is authorized yet.

## 6. SG-005 — Durable RateLimitBucket (implemented on main via PR #29)

### 6.1 Implemented schema and service contract

Model: RateLimitBucket  
Table: rate_limit_buckets

| Field | Type proposal | Rule |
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
- HMAC key is a separate secret from MFA encryption key. Current V1 uses one active key; rotation resets active buckets and must occur after the maximum block window, or after a dual-key transition is implemented.
- No raw email, phone, IP address, session token, or recovery code stored.

Rate limit policy defines account + IP buckets, action, fixed window, threshold, block duration, and Retry-After. Current defaults are 5 requests per 300-second window with a 300-second block; values are bounded/configurable via `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_MAX_ATTEMPTS`, and `RATE_LIMIT_BLOCK_SECONDS`. It counts all requests for each action, not only failed attempts.

### 6.2 Tests

- Parallel increments cannot lose attempts.
- Two API instances observe same bucket.
- Window rollover resets safely.
- Expired cleanup does not remove active blocked bucket.
- HMAC key rotation is currently single-key; do not rotate during an active block window. Dual-key rotation is a future hardening item.
- Rate limit DB outage follows explicit fail-safe policy.

## 7. SG-006 — MFA challenge expiry index decision (resolved)

PR #17 awal menambahkan `sessions_pending_challenge_expiry_idx`, tetapi query challenge mencari Session melalui unique `token_hash` dan memeriksa `challenge_expires_at` pada row yang sama. Tidak ada cleanup worker yang menggunakan index tambahan tersebut.

PR #29 memilih untuk **menghapus index yang tidak digunakan**. Field `challenge_expires_at` dan server-side expiry checks tetap dipertahankan. Catalog assertions memastikan index tersebut tidak ada dan expiry index rate-limit yang benar-benar digunakan cleanup job tersedia.


## 8. SG-008 — MediaAsset purpose/domain classification

> Detailed canonical design: [SG-008 — CMS Media Purpose and Domain Isolation Design V1](./sg-008-cms-media-purpose-isolation-design.md). This section is a high-level summary; the linked design owns the full association inventory, purpose map, migration stages, DB trigger strategy, access permissions, failure handling, and tests.

### 8.1 Implemented schema baseline

Prisma and SQL migration 20261207150000_sg008_media_asset_purpose_isolation add MediaAsset.purpose, MediaAssetUploadIntent, the five-purpose allowlist, typed financial targets, immutable identity/purpose enforcement, eight association-purpose guards, financial claim binding, and purpose-aware publication checks. RestrictedEvidenceRecord remains a separate encrypted storage subsystem and must never become MediaAsset.

### 8.2 Proposed V1 purpose vocabulary

| Purpose | Owner and association paths |
|---|---|
| `CMS_CONTENT` | GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia |
| `CATALOG_CONTENT` | ProductMedia, TravelProductRevisionMedia |
| `PAYMENT_PROOF` | PaymentSubmission.proof_media_asset_id |
| `REFUND_PROOF` | RefundPayout.proof_media_asset_id |
| `EXPENSE_ATTACHMENT` | Expense.attachment_media_asset_id |

CMS and Catalog are intentionally separate. Same binary needed by both domains must be copied to a distinct MediaAsset/storage key; one asset cannot be shared cross-purpose. `OPERATIONAL_PRIVATE` is not included in V1 because no Operations/Crew MediaAsset association exists in the audited schema. Add it only with a concrete future association.

Purpose is server-assigned and immutable. Visibility and scan_status remain independent. Financial proof/attachment asset references are one-to-one to prevent reusing the same file across PaymentSubmission, RefundPayout, or Expense; CMS_CONTENT/CATALOG_CONTENT may be reused within their own purpose. Public delivery accepts CMS_CONTENT or CATALOG_CONTENT only when CLEAN + PUBLIC + attached to the currently published revision owned by the corresponding domain.

### 8.3 Runtime and environment gates

- Run read-only preflight against each populated target DB/storage; record zero-row proof or a signed/versioned classification manifest. Stop on ambiguous provenance, missing objects, checksum mismatch, or unresolved cross-purpose reuse.
- Implement domain-scoped upload/complete/claim/read/delivery flows and cleanup workers using the schema already merged to main; do not recreate the SG-008 migration or purpose fields.
- Select and verify storage/scanner/CDN/KMS adapters and staging capabilities before activation.
- CMS list/read/attach sees CMS_CONTENT only; Catalog sees CATALOG_CONTENT only. Financial evidence remains RESTRICTED.
- RestrictedEvidenceRecord/KTP is outside this matrix and never becomes MediaAsset.

See SG-008 Runtime Implementation Specification for provider-neutral adapter and release requirements.

## 9. Schema implementation status and consistency sequence

SG-001 and SG-008 database/schema baselines are merged to main. SG-003/SG-004 documentation closure was merged via PR #60, and the SG-003 checklist-scope CHECK was merged via PR #61. SG-003 has no PRE_TRIP persistence; main restricts operational checklist templates to ON_TRIP/POST_TRIP. SG-004 has a minimal roster schema proposal but no roster migration. SG-002 attendance remains a separate schema proposal and is not represented in the current Prisma schema. Runtime implementation and new migrations require their own reviewed sequence; this blueprint is not implementation authorization.

Review sequence:
1. Complete the repository-wide documentation audit by document group.
2. Reconcile each schema proposal against the current Prisma models, migration chain, API contracts, and approved V1 decisions.
3. Run a final cross-workstream consistency/readiness review after the documentation audit.
4. Derive any later runtime or migration work as a separately reviewed and authorized sequence.

SG-005/SG-006 remain resolved on main via PR #29.

## 10. Cross-cutting invariants

- No hard delete of BookingParticipant/crew/attendance facts while transaction/history references exist.
- Tidak ada participant intake token pada checkout V1. Rate-limit scope hashes tetap merupakan identifier teknis, bukan business identity.
- DepartureHistory is immutable; live attendance is not stored by editing history rows.
- TripExecution means actual execution has started; it is not a pre-trip planning container.
- The Departure crew roster is an administrative record; any separate execution-bound crew fact remains independent.
- AuditEvent stores actor/action/reason/outcome, not raw PII/secrets.
- Legal Hold/retention rules govern erasure; backups are not indefinite archives.
- Every schema change needs PostgreSQL integration tests, concurrency tests where relevant, catalog assertions, and docs update.

## 11. Remaining schema review items

1. SG-004: derive the exact Departure crew roster migration (field names, foreign keys, uniqueness, indexes, and optional version handling) from the approved minimal roster specification. Do not add CrewRole catalogue, confirmation state, overlap/buffer automation, or TripExecution handoff.
2. SG-002: the proposed operational attendance table and related history snapshot extensions are not present in the current Prisma schema. The existing SG-002 design document remains the reference for its schema shape and integrity rules; this blueprint does not introduce additional attendance policy.

No customer OTP, customer account, participant invitation link, or participant intake delivery decision is open for V1.

## Sequencing dependency

Blueprint ini memetakan persistence yang sudah tersedia dan schema gap yang masih tersisa; dokumen ini bukan izin untuk membuat migration atau runtime. Setiap perubahan schema harus direview terhadap domain ownership, API contracts, Prisma schema, migration chain, DDL constraints/indexes/triggers, dan PostgreSQL integration/concurrency tests sebelum diusulkan ke main.