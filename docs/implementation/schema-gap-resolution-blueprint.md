# Blueprint Resolusi Schema Gaps V1

> Status: SG-005 dan SG-006 sudah diterapkan/ditutup melalui PR #29 pada main. SG-001 sampai SG-004 dan SG-008 masih proposal dan belum diterapkan pada Prisma/migration. Setiap proposal tersisa harus direview terhadap schema main, PostgreSQL DDL, foreign keys, indexes, constraints, lifecycle, dan integration tests sebelum migration dibuat.

## 1. Ringkasan schema gaps

| ID | Domain | Gap saat ini | Target proposal | Blocking |
|---|---|---|---|---|
| SG-001 | Booking | Tidak ada per-participant intake slot/token; BookingParticipant.full_name NOT NULL | BookingParticipantIntake | Ya, sebelum Booking participant intake |
| SG-002 | Operations | Attendance hanya tersimpan pada DepartureHistoryParticipant snapshot | DepartureParticipantAttendance | Ya, sebelum live manifest/attendance |
| SG-003 | Operations | PRE_TRIP checklist tidak dapat disimpan sebelum TripExecution | DeparturePreparation + preparation checklist records | Ya, sebelum PRE_TRIP checklist |
| SG-004 | Crew | CrewAssignment wajib TripExecution; planned assignment sebelum start tidak dapat direpresentasikan | DepartureCrewAssignment | Ya, sebelum planned crew scheduling |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai pada PR #29; PostgreSQL multi-client test passed |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; challenge expiry tetap diverifikasi melalui unique session token lookup | Selesai pada PR #29; catalog assertions passed |
| SG-008 | CMS/Media | MediaAsset tidak memiliki purpose/domain classification padahal direferensikan CMS/Catalog dan Payment/Refund/Expense | Tambah immutable MediaAsset.purpose, scoped list/attach/delivery, dan DB purpose guards | Blocking sebelum CMS/Media runtime; migration belum dibuat |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, rollback strategy, dan ownership tetap jelas.

## 2. SG-001 — BookingParticipantIntake

### 2.1 Masalah

Booking memiliki participant_count, sedangkan BookingParticipant.full_name wajib terisi. Schema saat ini tidak mendukung placeholder slot atau akses terpisah agar setiap peserta mengisi data miliknya sendiri. Menerima satu array participants[] dari Booker akan melanggar requirement bahwa Booker tidak mengisi PII peserta lain.

### 2.2 Model proposal

Model: BookingParticipantIntake  
Table: booking_participant_intakes

| Field | Type proposal | Rule |
|---|---|---|
| id | UUID PK | Opaque internal identifier |
| booking_id | UUID FK | Booking owner, ON DELETE RESTRICT |
| slot_number | INT | 1..participant_count |
| token_hash | VARCHAR(128) | Hash token high-entropy; UNIQUE; plaintext never stored |
| status | VARCHAR(24) | PENDING, COMPLETED, EXPIRED, REVOKED |
| expires_at | TIMESTAMPTZ | Required |
| revoked_at | TIMESTAMPTZ nullable | Set saat reissue/revoke |
| consumed_at | TIMESTAMPTZ nullable | Set setelah participant submission sukses |
| participant_id | UUID nullable FK | UNIQUE; diisi setelah BookingParticipant dibuat |
| created_at / updated_at | TIMESTAMPTZ | Audit timestamps |

Constraints/indexes:
- UNIQUE(booking_id, slot_number).
- UNIQUE(token_hash).
- UNIQUE(participant_id) ketika tidak NULL.
- FK participant_id ke BookingParticipant dengan ON DELETE RESTRICT/SET NULL sesuai retention/anonymization decision.
- Index untuk PENDING + expires_at agar expiry/reissue worker efisien.
- Status CHECK allowlist; COMPLETED mensyaratkan participant_id dan consumed_at; PENDING tidak boleh memiliki consumed_at.
- Tidak ada raw token, full NIK, identity document, atau participant PII di tabel intake.
- Service transaction memastikan jumlah intake slots sama dengan Booking.participant_count. Ini invariant lintas-row yang tidak dapat dijamin CHECK sederhana.

### 2.3 Lifecycle dan transaction

1. POST /public/bookings menerima participantCount, bukan data PII participants[].
2. Dalam satu transaksi, Booking, snapshot, add-ons, PaymentObligation, capacity allocation, status history, Outbox, idempotency record, dan N intake slots dibuat.
3. Setiap peserta menerima token berbeda melalui delivery channel yang nanti diputuskan. Token plaintext hanya disampaikan sekali; DB menyimpan hash.
4. Participant mengirim data ke /public/participant-intake/current dengan Authorization scheme ParticipantIntake.
5. Server hash token, lock intake row, validasi PENDING + belum expired/revoked, lalu membuat satu BookingParticipant dan mengubah intake menjadi COMPLETED dalam transaksi yang sama.
6. Reuse token, token expired, token revoked, atau token untuk slot lain ditolak.
7. Admin dapat reissue token; token lama direvoke atomik sebelum token baru dibuat.
8. Sebelum TripExecution dimulai/final roster difinalisasi, semua required intake slots harus COMPLETED.

Token possession tidak membuktikan identitas peserta. Jika NUN ingin memastikan hanya pemilik nomor/email yang dapat mengisi, dibutuhkan verified delivery channel/OTP. Keputusan delivery channel dan identity verification tetap open; jangan menganggap shared link setara dengan verifikasi identitas.

### 2.4 Policy gates

- Apakah Booking boleh dibuat/dibayar ketika participant intake belum lengkap?
- Apakah Booking CONFIRMED mensyaratkan semua participant intake lengkap?
- Batas waktu intake dan perilaku ketika peserta tidak mengisi.
- Siapa yang boleh reissue token dan apakah reissue memerlukan alasan.
- Delivery channel: email, WhatsApp, atau link yang dibagikan Booker.
- Apakah OTP/identity verification diwajibkan.
- Field participant wajib dan dokumen tambahan per product/mountain; minimum necessary, bukan full NIK secara global.

### 2.5 Security tests

- Token disimpan sebagai hash dan tidak muncul pada logs.
- Token valid hanya untuk satu Booking/slot.
- Dua concurrent submissions dengan token sama menghasilkan satu BookingParticipant.
- Token tidak dapat membaca/mengubah slot lain.
- Expiry/revocation/reissue atomik.
- participant_id tidak dapat terikat ke dua intake slots.
- Booking participantCount dan intake slot count konsisten.
- Participant intake belum lengkap memblokir departure finalization/start sesuai invariant.

## 3. SG-002 — DepartureParticipantAttendance

### 3.1 Masalah

DepartureHistoryParticipant menyimpan was_present, actually_departed, attendance_recorded_at, tetapi merupakan child dari immutable DepartureHistoryRecord. Tidak ada operational attendance record untuk check-in/correction sebelum history difinalisasi.

### 3.2 Model proposal

Model: DepartureParticipantAttendance  
Table: departure_participant_attendances

| Field | Type proposal | Rule |
|---|---|---|
| id | UUID PK | Opaque identifier |
| departure_id | UUID FK | Departure owner |
| booking_participant_id | UUID FK | Participant yang terdaftar |
| was_present | BOOLEAN | Required, default false |
| actually_departed | BOOLEAN | Required, default false |
| recorded_at | TIMESTAMPTZ nullable | Waktu attendance dicatat |
| recorded_by_user_id | UUID nullable FK User | Actor |
| correction_reason | TEXT nullable | Wajib untuk koreksi setelah initial record |
| version | INT | Optimistic concurrency |
| created_at / updated_at | TIMESTAMPTZ | Audit timestamps |

Constraints/indexes:
- UNIQUE(departure_id, booking_participant_id).
- actually_departed = true mensyaratkan was_present = true.
- Composite FK/constraint memastikan BookingParticipant benar-benar milik Booking pada Departure yang sama; jangan hanya mengandalkan client input.
- Index departure_id untuk manifest.
- ON DELETE RESTRICT untuk participant/departure historis.
- Perubahan attendance menulis AuditEvent dan menggunakan expected version.

### 3.3 Transaction dan history snapshot

- Attendance update lock row dan validate Departure/Booking/participant membership.
- Correction wajib menyertakan reason dan actor.
- DepartureHistory finalization membaca registered roster + attendance table dalam satu konsisten snapshot transaction.
- DepartureHistoryParticipant dibuat dari fakta tersebut; snapshot menjadi immutable.
- Historical participant_id boleh kemudian di-null-kan sesuai retention/anonymization policy, tetapi participant_reference_snapshot dan booking_reference_snapshot tetap ada.

### 3.4 Tests

- Participant dari Departure lain ditolak.
- Duplicate row untuk participant/Departure ditolak.
- actually_departed tanpa was_present ditolak.
- Concurrent attendance updates tidak lost update.
- Correction selalu memiliki reason/actor/audit.
- Final history snapshot konsisten dengan attendance source pada waktu finalization.

## 4. SG-003 — DeparturePreparation dan PRE_TRIP checklist

### 4.1 Masalah

ChecklistRecord saat ini wajib memiliki trip_execution_id. TripExecution hanya dibuat saat Departure benar-benar dimulai. PRE_TRIP checklist tidak boleh dipaksa masuk ke TripExecution IN_PROGRESS palsu.

### 4.2 Model proposal

Parent: DeparturePreparation (departure_id UNIQUE)  
Child: DeparturePreparationChecklistRecord

DeparturePreparation minimal:
- id UUID PK.
- departure_id UUID FK UNIQUE.
- status: DRAFT, READY, STARTED, CLOSED.
- prepared_at, prepared_by_user_id, ready_at, closed_at.
- created_at, updated_at.

DeparturePreparationChecklistRecord minimal:
- id UUID PK.
- departure_preparation_id FK.
- checklist_item_id nullable FK (source template item; nullable untuk preserve snapshot after source archive).
- checklist_name_snapshot, scope_snapshot, item_label_snapshot, sort_order_snapshot, is_required_snapshot.
- status PENDING, COMPLETED, SKIPPED.
- notes, completed_by_user_id, completed_at.
- unique (departure_preparation_id, stable checklist item identity/snapshot key).

Only PRE_TRIP checklist templates are instantiated into DeparturePreparationChecklistRecord. ON_TRIP/POST_TRIP remain attached to TripExecution ChecklistRecord.

### 4.3 Lifecycle

- Admin creates/updates preparation for Departure.
- Active PRE_TRIP checklist templates are snapshotted; later template edits do not rewrite existing preparation.
- Required items must be COMPLETED before preparation READY.
- SKIPPED requires reason and explicit permission.
- TripExecution start validates preparation readiness and snapshots relevant preparation state.
- DepartureHistory captures preparation outcome.
- No fake TripExecution is created before actual start.

### 4.4 Tests

- PRE_TRIP records exist before TripExecution.
- Template edit does not rewrite existing snapshot.
- Required incomplete items block READY/start.
- SKIPPED requires reason.
- TripExecution start is idempotent and copies correct preparation snapshot.

## 5. SG-004 — DepartureCrewAssignment

### 5.1 Masalah

CrewAssignment currently requires trip_execution_id. Crew planning happens before trip start, so the schema cannot represent planned crew without creating a false IN_PROGRESS TripExecution.

### 5.2 Model proposal

Model: DepartureCrewAssignment  
Table: departure_crew_assignments

Fields:
- id UUID PK.
- departure_id UUID FK.
- crew_profile_id UUID FK.
- assignment_role VARCHAR(64).
- status: PLANNED, CONFIRMED, CANCELLED.
- notes nullable.
- assigned_by_user_id nullable FK User.
- created_at, updated_at.

Constraints:
- Unique (departure_id, crew_profile_id, assignment_role) or unique (departure_id, crew_profile_id) if NUN wants one role per crew; final cardinality is a business configuration choice.
- Only ACTIVE CrewProfile can receive new PLANNED/CONFIRMED assignment.
- Assignment to another client/installation is impossible by database isolation.
- CrewProfile deactivation must not erase historical assignments.

### 5.3 Execution transition

- Planned assignments are managed on Departure before start.
- At TripExecution start, active CONFIRMED assignments are copied into CrewAssignment for actual execution snapshot.
- Changes after start are recorded against execution with actor/reason.
- DepartureHistory snapshots planned and actual crew separately if the distinction is operationally needed.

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


## 8. SG-008 — MediaAsset purpose classification

### 8.1 Masalah

MediaAsset dipakai lintas domain: PageRevisionMedia, SiteConfigurationRevisionMedia, TravelProductRevisionMedia, ProductMedia/GalleryItem, PaymentSubmission proof, RefundPayout proof, dan Expense attachment. RestrictedEvidenceRecord TIDAK memakai MediaAsset; record tersebut menyimpan storage_key dan encryption_key_reference sendiri pada encrypted evidence archive. Schema saat ini membedakan visibility dan scan_status, tetapi tidak menyimpan purpose/domain ownership. Akibatnya CMS media list/read/attach berisiko menampilkan metadata private evidence kepada actor yang hanya memiliki cms.media.read. Visibility PRIVATE saja tidak menjelaskan domain pemilik atau siapa yang boleh mengelola metadata.

### 8.2 Model proposal

Tambahkan field immutable:

| Field | Type proposal | Rule |
|---|---|---|
| purpose | VARCHAR(32) NOT NULL | Server-assigned; client tidak boleh memilih atau mengubah |
| Allowed values | CHECK allowlist | PUBLIC_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, OPERATIONAL_PRIVATE |

Purpose mapping:
- PUBLIC_CONTENT: Page, SiteConfiguration, TravelProduct, ProductMedia, GalleryItem, dan revision-media associations. Dapat PUBLIC/PRIVATE saat draft, tetapi hanya CLEAN + PUBLIC + published association yang dapat dikirim public.
- PAYMENT_PROOF: PaymentSubmission proof; private, tidak dapat diakses CMS.
- REFUND_PROOF: RefundPayout proof; private, tidak dapat diakses CMS.
- EXPENSE_ATTACHMENT: Expense attachment; private, hanya Finance scope.
- OPERATIONAL_PRIVATE: file private lain yang belum memiliki domain publik; deny by default.

Purpose tidak menggantikan visibility atau scan_status. Ketiganya adalah kontrol terpisah:
- purpose = domain/purpose owner;
- visibility = PUBLIC/PRIVATE/RESTRICTED;
- scan_status = PENDING_SCAN/CLEAN/REJECTED/QUARANTINED.

### 8.3 API/service rules

- CMS upload-intent route menetapkan purpose PUBLIC_CONTENT di server; request client tidak menerima field purpose.
- Catalog product media upload juga menetapkan PUBLIC_CONTENT.
- Payment/Refund/Finance upload routes menetapkan purpose sesuai domain. RestrictedEvidenceRecord tidak memakai MediaAsset dan tetap menggunakan encrypted evidence storage terpisah.
- GET /admin/cms/media hanya mengembalikan purpose PUBLIC_CONTENT dan metadata aman; tidak boleh query semua MediaAsset.
- CMS attachment service hanya menerima PUBLIC_CONTENT. Payment/Refund/Expense services hanya menerima purpose miliknya; Restricted Evidence memakai evidence-specific storage/access service.
- Purpose immutable setelah create. Cross-purpose association ditolak; satu MediaAsset tidak boleh dipakai sekaligus sebagai public content dan financial evidence.
- Public delivery mensyaratkan purpose PUBLIC_CONTENT + visibility PUBLIC + scan_status CLEAN + association ke revision yang sedang published.
- Media delivery service tidak menerima arbitrary asset ID tanpa memeriksa purpose, owner/revision association, dan published pointer.

### 8.4 Association-purpose guards

A CHECK constraint on MediaAsset.purpose cannot validate a foreign row in another table. Enforce association compatibility with PostgreSQL constraint triggers (or equivalent DB-enforced guard functions), not application-only checks:

| Association table / FK owner | Required MediaAsset purpose |
|---|---|
| PageRevisionMedia | PUBLIC_CONTENT |
| SiteConfigurationRevisionMedia | PUBLIC_CONTENT |
| TravelProductRevisionMedia | PUBLIC_CONTENT |
| ProductMedia | PUBLIC_CONTENT |
| GalleryItem | PUBLIC_CONTENT |
| PaymentSubmission.proof_media_asset_id | PAYMENT_PROOF |
| RefundPayout.proof_media_asset_id | REFUND_PROOF |
| Expense.attachment_media_asset_id | EXPENSE_ATTACHMENT |

Triggers must validate both INSERT and UPDATE of media_asset_id/proof_media_asset_id/attachment_media_asset_id. A purpose update is rejected once the asset exists; changing purpose requires creating a new MediaAsset and reattaching through the owning domain workflow. MediaAsset deletion remains RESTRICTed while referenced. RestrictedEvidenceRecord is intentionally absent from this matrix because it has its own storage_key + encryption_key_reference and is not backed by MediaAsset.

### 8.5 Migration/backfill

1. Tambahkan nullable purpose sementara.
2. Backfill berdasarkan relation tables:
   - PageRevisionMedia, SiteConfigurationRevisionMedia, TravelProductRevisionMedia, ProductMedia, GalleryItem → PUBLIC_CONTENT.
   - PaymentSubmission → PAYMENT_PROOF.
   - RefundPayout → REFUND_PROOF.
   - Expense → EXPENSE_ATTACHMENT.
   - RestrictedEvidenceRecord is a separate encrypted storage subsystem, not a MediaAsset relation; do not backfill it into MediaAsset.purpose.
   - Tidak memiliki relation → OPERATIONAL_PRIVATE.
3. Jika satu asset memiliki referensi dari lebih dari satu purpose group, migration harus gagal dengan daftar conflicting asset IDs; jangan memilih purpose secara otomatis. Asset harus di-split dan setiap domain diarahkan ke asset yang benar.
4. Set NOT NULL + CHECK allowlist.
5. Tambahkan immutable-purpose trigger dan DB constraint triggers untuk seluruh association table pada §8.4; application services juga memvalidasi sebelum write agar error dapat dipetakan ke domain response.
6. Catalog assertion memeriksa kolom, CHECK, dan purpose mismatch guards.

### 8.6 Acceptance tests

- CMS list/read tidak mengembalikan PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, atau OPERATIONAL_PRIVATE. RestrictedEvidenceRecord tetap terpisah dan hanya dapat diakses melalui evidence scope.
- CMS attach menolak asset non-PUBLIC_CONTENT.
- Payment/Refund/Expense attach menolak PUBLIC_CONTENT.
- Purpose tidak dapat diubah setelah asset dibuat.
- Asset yang dirujuk dua domain purpose berbeda membuat migration/backfill gagal dan memerlukan split.
- Public delivery menolak non-PUBLIC_CONTENT meskipun visibility PUBLIC dan scan_status CLEAN.
- Cross-domain permission tests membuktikan CMS Editor tidak dapat enumerate atau download bukti Finance/Payment.

## 9. Migration and implementation sequence

Suggested order:
1. PR #29 sudah menutup SG-005/SG-006, termasuk TOTP replay CAS, challenge enforcement, Origin, durable rate limit, recovery rotation, dan tests.
2. Schema PR for SG-008 MediaAsset purpose classification and purpose-mismatch guards. This must merge before CMS media runtime.
3. Schema PR for SG-001 BookingParticipantIntake, including FK/index/check design and PostgreSQL migration/catalog assertions.
4. Schema PR for SG-002 DepartureParticipantAttendance.
5. Schema PR for SG-003/SG-004 DeparturePreparation and DepartureCrewAssignment.
6. Update Prisma model, SQL migration, schema DDL audit, logical schema, data dictionary, data traceability, API contracts, use-case tests and transaction specs in the same PR as each remaining schema change.

Do not combine all schema gaps into one large migration unless migration ordering/foreign keys make that safer and the review remains bounded.

## 10. Cross-cutting invariants

- No hard delete of BookingParticipant/crew/attendance facts while transaction/history references exist.
- Participant intake tokens and rate-limit scope hashes are secrets/identifiers, not business identity.
- DepartureHistory is immutable; live attendance is not stored by editing history rows.
- TripExecution means actual execution has started; it is not a pre-trip planning container.
- Planned crew assignment and actual execution assignment are distinct facts.
- AuditEvent stores actor/action/reason/outcome, not raw PII/secrets.
- Legal Hold/retention rules govern erasure; backups are not indefinite archives.
- Every schema change needs PostgreSQL integration tests, concurrency tests where relevant, catalog assertions, and docs update.

## 11. Decisions still required before schema implementation

1. Participant intake token delivery and identity verification (share link vs verified email/WhatsApp/OTP).
2. Whether payment/Booking confirmation is allowed before all participant intake slots complete.
3. Intake expiry, reminder, reissue and incomplete participant handling.
4. Required participant fields and per-product additional documents.
5. Attendance correction authority and whether a second approver is needed.
6. Whether crew may hold multiple assignment roles on one Departure.
7. Whether pre-trip checklist skipped items require one or two approvals.
8. Rate-limit HMAC dual-key rotation is a future engineering hardening item; current single-key operational limits are documented in the Identity Security Specification.
9. SG-008 purpose backfill must fail on cross-domain reference conflicts; do not auto-share or silently reclassify sensitive evidence.


## Sequencing dependency

Urutan penerapan migration SG-001..SG-006 dan ketergantungan setiap module harus mengikuti [Implementation Readiness Matrix V1](./implementation-readiness-matrix.md). Schema gap blueprint tidak memberi izin untuk mengimplementasikan semua proposal sekaligus tanpa bounded PR review.