# Blueprint Resolusi Schema Gaps V1

> Status: SG-005 dan SG-006 sudah diterapkan/ditutup melalui PR #29 pada main. SG-001 sampai SG-004 dan SG-008 masih proposal dan belum diterapkan pada Prisma/migration. SG-001 mengikuti public checkout tanpa akun, OTP, atau participant link; upload KTP memakai temporary private storage yang diikat ke checkout context dan slot peserta. SG-008 memisahkan purpose MediaAsset dari Restricted Evidence. Lihat [Restricted Evidence dan Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md). Setiap proposal harus direview terhadap schema main, PostgreSQL DDL, foreign keys, indexes, constraints, lifecycle, dan integration tests sebelum migration dibuat.

## 1. Ringkasan schema gaps

| ID | Domain | Gap saat ini | Target proposal | Blocking |
|---|---|---|---|---|
| SG-001 | Booking | BookingParticipant saat ini belum menyimpan region, tanggal lahir, gender, alamat KTP, kode booking pendakian, hubungan kontak darurat, dan konfirmasi per peserta; identity ciphertext, phone, emergency name/phone, special_notes, serta relasi RestrictedEvidenceRecord sudah ada | Perluasan BookingParticipant + validasi checkout; tanpa token-intake model | Ya, migration field/constraint diperlukan sebelum Booking runtime menerima seluruh data peserta |
| SG-002 | Operations | Attendance hanya tersimpan pada DepartureHistoryParticipant snapshot | DepartureParticipantAttendance | Ya, sebelum live manifest/attendance |
| SG-003 | Operations | PRE_TRIP checklist tidak dapat disimpan sebelum TripExecution | DeparturePreparation + preparation checklist records | Ya, sebelum PRE_TRIP checklist |
| SG-004 | Crew | CrewAssignment wajib TripExecution; planned assignment sebelum start tidak dapat direpresentasikan | DepartureCrewAssignment | Ya, sebelum planned crew scheduling |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai pada PR #29; PostgreSQL multi-client test passed |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; challenge expiry tetap diverifikasi melalui unique session token lookup | Selesai pada PR #29; catalog assertions passed |
| SG-008 | CMS/Media | MediaAsset belum memiliki purpose/domain classification dan association guards untuk relasi lintas CMS, Catalog, Payment, Refund, dan Finance | Immutable purpose + scoped list/attach/delivery + DB guards; RestrictedEvidence tetap jalur terpisah | Blocking sebelum CMS/Media runtime; migration belum dibuat |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, rollback strategy, dan ownership tetap jelas.

## 2. SG-001 — Participant data on public checkout (re-scope)

> Detailed engineering contract: [SG-001 — Booking dan Public Checkout Design V1](./sg-001-booking-public-checkout-design.md). This blueprint remains the high-level gap map; field-level persistence, checkout session security, upload limits, lock order, migration compatibility, and acceptance criteria are specified in the linked design. SG-001 remains DESIGN HOLD until its explicit gates close.

### 2.1 Temuan dan keputusan alur

Desain SG-001 sebelumnya mengusulkan `BookingParticipantIntake` dengan token, delivery channel, expiry, revocation, dan reissue. Proposal tersebut tidak sesuai dengan alur pelanggan yang ditetapkan: seluruh data peserta diisi langsung pada halaman checkout website publik, bukan melalui tautan intake terpisah.

Alur yang menjadi baseline:
1. Pengunjung memilih trip, paket, Departure, Meeting Point, jumlah peserta, dan add-on pada website publik.
2. Checkout menampilkan Data Pemesan dan satu form Data Peserta untuk setiap orang.
3. Setiap peserta mempunyai record tersendiri dan mengonfirmasi kebenaran data pada bagian form masing-masing.
4. Seluruh data peserta dikirim bersama checkout Booking dalam satu request; server membuat BookingParticipant records dalam transaksi Booking.
5. Setelah Booking dibuat, pelanggan tetap berada di website NUN pada halaman pembayaran yang terikat ke Booking. Tidak ada payment link terpisah, external hosted checkout redirect, participant invitation link, OTP, atau reissue link dalam baseline V1.

### 2.2 Dampak schema

**SG-001 token-intake model dibatalkan.** Jangan membuat tabel `BookingParticipantIntake` untuk menyimpan token atau workflow undangan. Lakukan audit terhadap model `BookingParticipant` yang sudah ada dan cocokkan seluruh field dengan confirmed participant requirements pada [Client Decision Register](../business/client-decisions-and-open-items.md).

Audit langsung terhadap `packages/database/prisma/schema.prisma` pada main menunjukkan field yang tersedia saat ini: `full_name`, `identity_reference_ciphertext`, `phone`, `emergency_contact_name`, `emergency_contact_phone`, `special_notes`, `status`, serta relasi ke `RestrictedEvidenceRecord`. Field wajib yang belum tersedia: region/kewarganegaraan, date of birth, gender, KTP address, official hiking/SIMAKSI booking code, emergency contact relationship, dan per-participant confirmation timestamp/flag. Karena itu SG-001 tetap memerlukan migration, tetapi bentuknya adalah perluasan `BookingParticipant` dan constraint/validasi yang diperlukan — bukan `BookingParticipantIntake` token table. KTP image dapat direlasikan melalui `RestrictedEvidenceRecord` dengan evidence type yang sesuai; jangan menaruh storage key atau file publik pada BookingParticipant.

Data identitas NIK/KTP tetap harus dienkripsi/dibatasi sesuai restricted evidence contract; perubahan UX ini tidak mengurangi kewajiban perlindungan data.

### 2.3 Proposed persistence mapping (belum diterapkan)

| Kebutuhan checkout | Kondisi schema main | Arah perubahan |
|---|---|---|
| Full name | `full_name` tersedia | Gunakan field existing |
| NIK | `identity_reference_ciphertext` tersedia nullable | Pastikan kontrak field ini memang NIK; wajibkan pada validasi Booking baru dan jangan menyimpan plaintext |
| Phone peserta | `phone` tersedia nullable | Wajibkan pada validasi Booking baru |
| Emergency contact name/phone | Keduanya tersedia nullable | Wajibkan pada validasi Booking baru |
| Region/kewarganegaraan | Belum ada | Tambahkan field terstruktur |
| Date of birth | Belum ada | Tambahkan field tipe DATE |
| Gender | Belum ada | Tambahkan field dengan allowlist yang ditentukan kontrak |
| KTP address | Belum ada | Tambahkan penyimpanan terlindungi/encrypted sesuai klasifikasi PII |
| Official hiking/SIMAKSI booking code | Belum ada | Tambahkan field dengan batas panjang/format yang ditentukan API |
| Emergency contact relationship | Belum ada | Tambahkan field |
| Health/allergy notes | `special_notes` tersedia tetapi semantiknya terlalu umum | Gunakan field khusus terenkripsi (`health_notes_ciphertext`) atau migrasi semantik secara eksplisit; batasi akses |
| KTP image | Relasi ke `RestrictedEvidenceRecord` tersedia | Gunakan restricted archive dan evidence type khusus; bukan public MediaAsset |
| Participant data confirmation | Belum ada | Tambahkan timestamp/record konfirmasi per peserta |

Makna `region` (kewarganegaraan atau asal wilayah) dan aturan attestation peserta minor/tidak hadir masih PENDING NUN. Nama kolom final, enum/allowlist, panjang field, encryption boundary, migration/backfill, dan CHECK/index harus direview sebelum migration dibuat. Tabel di atas adalah mapping kebutuhan, bukan klaim bahwa kolom baru sudah ada. Lihat [SG-001 Design V1](./sg-001-booking-public-checkout-design.md) untuk field contract dan failure/security detail.

### 2.4 Transaction dan API requirements

- `POST /public/bookings` memerlukan active checkout context cookie yang cocok dengan Departure target; `participantCount` dan `participants[]` harus sama. Private Trip Offer acceptance memakai context yang terikat pada Offer yang tepat.
- Setiap elemen peserta berisi field wajib sesuai register keputusan, konfirmasi per peserta, dan referensi opaque ke temporary KTP upload milik slot peserta yang sama. Upload mengikuti [Restricted Evidence dan Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md); KTP tidak masuk MediaAsset/CMS.
- Backend memvalidasi semua peserta dan satu CLEAN upload intent per slot sebelum commit; tidak membuat Booking dengan placeholder participant yang belum memiliki data wajib. NIK dikirim sebagai string 16 digit dan dienkripsi server-side.
- Booking, seluruh BookingParticipant, snapshot, add-ons, PaymentObligation, CapacityAllocation, history, audit, outbox, dan idempotency result harus mengikuti transaction boundary Booking.
- Checkout harus idempotent. Retry request yang sama tidak boleh menggandakan Booking atau participant records.
- Jika kapasitas tidak tersedia atau satu peserta gagal validasi, seluruh transaksi checkout gagal secara atomik; jangan meninggalkan Booking/slot peserta parsial.
- Participant PII tidak boleh dikembalikan ke Booker melebihi kebutuhan tampilan dan access scope. Masking dan backend authorization tetap berlaku.
- Konfirmasi pada form adalah attestation bahwa data yang dimasukkan benar; ini bukan OTP atau bukti verifikasi identitas terpisah.

### 2.5 Policy boundary

Kebutuhan field peserta dan alur checkout langsung sudah menjadi baseline. Tidak ada akun pelanggan, OTP pelanggan, participant invitation link, atau endpoint intake terpisah. Engineering menetapkan semua field wajib dan bukti KTP yang diwajibkan harus lengkap serta lolos validasi sebelum Booking dibuat. Temporary upload context bukan akun pelanggan dan bukan bukti verifikasi identitas.

### 2.6 Acceptance tests

- Checkout satu peserta membuat satu BookingParticipant.
- Checkout beberapa peserta membuat tepat satu record per peserta dan jumlahnya sama dengan participantCount.
- Data Peserta tampil langsung pada checkout dan setiap bagian memiliki konfirmasi data.
- Tidak ada participant-intake token, invitation link, OTP, atau endpoint intake terpisah.
- Checkout gagal atomik bila field wajib salah/tidak lengkap atau kapasitas tidak tersedia.
- Retry dengan Idempotency-Key sama tidak menggandakan Booking maupun peserta.
- NIK/KTP tidak muncul pada log/audit biasa dan evidence tidak dapat diakses publik.
- Upload authorization hanya dapat menulis satu object privat dan tidak memberi read/list access.
- Scanner error/unavailable tidak fail-open; checkout tidak dapat claim evidence selain CLEAN.
- Retry/rollback/idempotency dan expiry cleanup mengikuti Restricted Evidence contract.

### 2.7 Temporary upload persistence proposal

SG-001 includes three ephemeral models in addition to the confirmed BookingParticipant field extension. These are proposed schema names, not implemented models:

- **PublicCheckoutContext**: anonymous website checkout state; context_token_hash, checkout_kind, typed Departure/PrivateTripOffer target, participant_count, status ACTIVE/COMPLETED/EXPIRED/REVOKED, idle/absolute expiry and timestamps. No User/Booker account relation.
- **CheckoutParticipantSlot**: checkout_context_id, slot_number, opaque ID, created_at; UNIQUE(checkout_context_id, slot_number). One slot per participant.
- **TemporaryRestrictedUpload**: context + participant_slot binding, evidence_type, opaque storage_key, expected/verified MIME/size/checksum/object version, upload_status AUTHORIZED/UPLOADED/CLAIMED/EXPIRED/REVOKED, scan_status PENDING/CLEAN/REJECTED/ERROR, expires_at, claimed_at, claimed_evidence_record_id UNIQUE, timestamps.

A slot may have rejected/expired historical attempts, but only one active or CLEAN-unclaimed upload may exist per `(slot, evidence_type)`; KTP_FRONT is baseline and KTP_BACK is conditional on confirmed requirement. Partial unique index and unique claimed_evidence_record_id enforce this. The Booking transaction creates the participant-specific RestrictedEvidenceRecord and changes TemporaryRestrictedUpload to CLAIMED atomically. The object remains private; SQL rollback leaves the upload temporary/retryable. Cleanup deletes only expired unclaimed uploads after reconciliation/grace period. Engineering baseline proposal: 10 MiB per image (JPEG/PNG/HEIC subject to decoder support), 5-minute write authorization, context 30-minute idle/2-hour absolute, upload intent max 30 minutes, 24-hour cleanup grace. These values must be verified against infrastructure and deployed from one configuration source; they are not current runtime behavior.

## 3. SG-002 — DepartureParticipantAttendance

### 3.1 Masalah yang diverifikasi pada schema main

DepartureHistoryParticipant sudah menyimpan snapshot nullable untuk was_present, actually_departed, dan attendance_recorded_at, tetapi row tersebut dimiliki oleh DepartureHistoryRecord yang merupakan snapshot historis. Tidak ada row operasional untuk check-in/correction ketika Departure masih berjalan. Mengubah DepartureHistoryParticipant secara langsung akan merusak prinsip history immutable.

Departure dan Booking sudah terhubung: Booking memiliki departure_id; BookingParticipant memiliki booking_id. TripExecution unik per Departure dan dibuat saat eksekusi dimulai. Attendance tidak boleh dipaksakan masuk ke TripExecution atau history snapshot.

### 3.2 Model proposal

Model: DepartureParticipantAttendance  
Table: departure_participant_attendances

| Field | Type proposal | Rule |
|---|---|---|
| id | UUID PK | Opaque identifier |
| departure_id | UUID FK | Departure scope |
| booking_id | UUID FK | Booking parent untuk composite integrity |
| booking_participant_id | UUID FK | Peserta terdaftar |
| attendance_status | VARCHAR(24) | PENDING, PRESENT, ABSENT |
| departure_status | VARCHAR(24) | PENDING, DEPARTED, NOT_DEPARTED |
| attendance_recorded_at / attendance_recorded_by_user_id | TIMESTAMPTZ / UUID nullable | Waktu dan actor keputusan PRESENT/ABSENT |
| departure_recorded_at / departure_recorded_by_user_id | TIMESTAMPTZ / UUID nullable | Waktu dan actor keputusan aktual berangkat |
| correction_reason | TEXT nullable | Wajib untuk perubahan setelah status awal dicatat |
| version | INT | Optimistic concurrency |
| created_at / updated_at | TIMESTAMPTZ | Audit timestamps |

Rows dibuat untuk setiap BookingParticipant saat Booking finalization melalui Operations application port dalam transaction context yang sama; tidak ada cross-module direct table write. Default attendance_status/departure_status adalah PENDING. Dengan demikian manifest dapat membedakan belum diperiksa dari ABSENT. Booking rollback juga rollback attendance rows.

### 3.3 Constraints dan integrity

- UNIQUE(departure_id, booking_participant_id).
- Composite FK memastikan booking_id memang milik departure_id dan booking_participant_id memang milik booking_id. Rekomendasi: unique pair pada Booking(id, departure_id) dan BookingParticipant(id, booking_id), lalu FK composite dari attendance; bila Prisma relation mapping tidak memadai, enforce melalui SQL constraint/trigger yang diuji catalog.
- CHECK allowlist untuk kedua status.
- departure_status = DEPARTED mensyaratkan attendance_status = PRESENT.
- attendance_status = ABSENT tidak boleh berpasangan dengan departure_status = DEPARTED.
- Setiap perubahan status memerlukan actor. Transisi dari PENDING tidak memerlukan correction_reason; perubahan atas keputusan yang sudah tercatat wajib reason.
- UPDATE memakai expected version/optimistic concurrency; perubahan menghasilkan AuditEvent. Tidak ada hard delete selama Booking/Departure/history masih direferensikan.
- Index manifest pada departure_id + attendance_status + departure_status; index subject pada booking_participant_id untuk query scoped.

### 3.4 Lifecycle dan history snapshot

1. Booking berhasil; Operations membuat satu row PENDING per participant melalui application port dalam transaction yang sama.
2. Petugas membuka manifest berdasarkan Departure; default PENDING ditampilkan sebagai belum diperiksa, bukan absent.
3. Check-in mengubah attendance_status menjadi PRESENT dan mencatat actor/time. No-show yang telah dipastikan diubah menjadi ABSENT.
4. Setelah proses boarding, petugas mencatat DEPARTED atau NOT_DEPARTED. DEPARTED hanya valid bila PRESENT.
5. Sebelum finalisasi manifest/history, semua peserta dalam active/eligible Departure roster harus memiliki keputusan terminal: PRESENT/ABSENT dan DEPARTED/NOT_DEPARTED. Booking yang dibatalkan/expired/released dikecualikan dari active roster berdasarkan Booking/CapacityAllocation source of truth; attendance rows historis tetap dipertahankan dan tidak dihapus. PENDING pada active roster memblokir finalization.
6. DepartureHistory finalization membaca active roster dan attendance dalam snapshot transaction. Mapping dilakukan independen: attendance_status PRESENT → was_present=true; ABSENT → was_present=false; departure_status DEPARTED → actually_departed=true; NOT_DEPARTED → actually_departed=false. Dengan demikian peserta yang hadir tetapi tidak ikut berangkat tetap was_present=true dan actually_departed=false. History revision lama immutable; koreksi historis menghasilkan revision baru dengan reason/actor, bukan update snapshot lama.

V1 tidak membutuhkan dual approval untuk koreksi attendance: satu role operasional yang memiliki permission correction dapat mengubah dengan reason wajib dan audit. Dual control dapat ditambahkan jika kebijakan NUN kelak memerlukannya.

### 3.5 Tests

- Participant dari Booking/Departure lain ditolak oleh composite integrity.
- Participant dari Booking cancelled/expired/released tidak muncul pada active manifest/finalization; attendance history tidak dihapus.
- Row attendance otomatis dibuat satu kali untuk setiap BookingParticipant pada Booking finalization; retry/idempotency tidak menggandakan row.
- Duplicate row untuk participant/Departure ditolak.
- PENDING dibedakan dari ABSENT; manifest tidak menganggap peserta belum dicek sebagai no-show.
- DEPARTED tanpa PRESENT ditolak.
- ABSENT + DEPARTED ditolak.
- Concurrent attendance updates tidak lost update; stale version ditolak.
- Koreksi status setelah initial decision wajib reason, actor, dan AuditEvent.
- History finalization memblokir PENDING dan membuat snapshot konsisten.
- History revision lama tidak dapat diubah setelah correction revision dibuat.

## 4. SG-003 — DeparturePreparation dan PRE_TRIP checklist

### 4.1 Masalah yang diverifikasi pada schema main

OperationalChecklist memiliki scope dan active flag; ChecklistItem memiliki label, sort_order, is_required. Namun ChecklistRecord wajib memiliki trip_execution_id. TripExecution unik per Departure dan hanya dibuat ketika perjalanan benar-benar dimulai. Karena itu PRE_TRIP checklist tidak memiliki parent persistence yang tepat sebelum keberangkatan. Membuat TripExecution IN_PROGRESS palsu hanya untuk menyimpan checklist melanggar lifecycle.

### 4.2 Model proposal

Parent: DeparturePreparation (departure_id UNIQUE)

- id UUID PK; departure_id UUID FK UNIQUE.
- status: DRAFT, READY, STARTED, CLOSED.
- trip_execution_id nullable UNIQUE FK, prepared_at, prepared_by_user_id, ready_at, ready_by_user_id, started_at, closed_at, closed_by_user_id.
- version, created_at, updated_at.

Child: DeparturePreparationChecklistRecord

- id UUID PK; departure_preparation_id FK.
- checklist_item_id FK ke template item sumber.
- checklist_name_snapshot, scope_snapshot, item_label_snapshot, sort_order_snapshot, is_required_snapshot.
- status: PENDING, COMPLETED, SKIPPED.
- notes; skipped_reason nullable; completed_by_user_id/completed_at; status_recorded_by_user_id/status_recorded_at; updated_by_user_id/updated_at; version.
- UNIQUE(departure_preparation_id, checklist_item_id).

Only active OperationalChecklist.scope = PRE_TRIP templates and active ChecklistItem rows are instantiated. Add ChecklistItem.is_active BOOLEAN NOT NULL DEFAULT true so individual items can be retired without deletion; OperationalChecklist.is_active controls the whole template. Snapshot fields preserve checklist name, label/order/required state at creation. Source rows are deactivated rather than destructively deleted while referenced.

### 4.3 Lifecycle

1. Departure preparation is created when the Departure is scheduled/activated, not when TripExecution starts.
2. System instantiates active PRE_TRIP templates into immutable checklist-item snapshots. Changes to source templates do not rewrite existing DeparturePreparationChecklistRecord rows.
3. Required items must become COMPLETED before parent status READY. Optional items may remain PENDING or be SKIPPED with reason. Required items cannot be skipped in V1; an incomplete required item blocks READY.
4. READY transition records actor/time and validates all required snapshots in one transaction. Reopen from READY to DRAFT requires explicit permission, reason, and audit; it clears readiness timestamp but does not delete item history.
5. TripExecution start requires READY when active required PRE_TRIP items exist. If no required PRE_TRIP templates are configured, the system may mark an empty preparation READY through the same validated transition. No fake TripExecution is created.
6. At actual TripExecution start, preparation state is snapshotted/linked to execution. Once TripExecution has started, preparation checklist rows are read-only; operational changes are recorded in execution notes/events, not by rewriting pre-trip facts.
7. DepartureHistory captures preparation status and required-item outcomes.

V1 does not require dual approval to skip optional checklist items. Required checklist items cannot be skipped. A future exception process would need a separate explicit policy and audit.

### 4.4 Tests

- PRE_TRIP records exist before TripExecution; ON_TRIP/POST_TRIP remain under TripExecution ChecklistRecord.
- DeparturePreparation is unique per Departure.
- Template edit/deactivation does not rewrite existing snapshot.
- Required incomplete item blocks READY and TripExecution start.
- Optional SKIPPED requires reason.
- Reopen READY requires permission/reason/audit and cannot erase previous change history.
- TripExecution start is idempotent and captures the correct preparation snapshot.
- Started/closed preparation cannot be silently edited.
- No code path creates TripExecution merely to host pre-trip records.

## 5. SG-004 — DepartureCrewAssignment

### 5.1 Masalah yang diverifikasi pada schema main

CrewProfile adalah identitas operasional kru (full_name, public_bio, phone_private, status), bukan User/staff account. CrewAssignment saat ini wajib trip_execution_id sehingga hanya merepresentasikan assignment saat eksekusi sudah dimulai. Planned crew untuk Departure sebelum start tidak dapat disimpan tanpa membuat TripExecution palsu.

### 5.2 Model proposal

Model: DepartureCrewAssignment  
Table: departure_crew_assignments

| Field | Type proposal | Rule |
|---|---|---|
| id | UUID PK | Opaque identifier |
| departure_id | UUID FK | Departure yang direncanakan |
| crew_profile_id | UUID FK | Kru yang ditugaskan |
| assignment_role | VARCHAR(64) | Role code yang tervalidasi |
| status | VARCHAR(24) | PLANNED, CONFIRMED, CANCELLED |
| notes | TEXT nullable | Catatan operasional |
| assigned_by_user_id | UUID FK User | Actor yang membuat assignment |
| confirmed_by_user_id / confirmed_at | UUID / TIMESTAMPTZ nullable | Confirmation actor/time |
| cancelled_by_user_id / cancelled_at | UUID / TIMESTAMPTZ nullable | Cancellation actor/time |
| cancellation_reason | TEXT nullable | Wajib saat CANCELLED |
| created_at / updated_at | TIMESTAMPTZ | Timestamps |

Constraints and rules:

- UNIQUE(departure_id, crew_profile_id, assignment_role). Satu kru boleh memegang lebih dari satu role pada Departure bila ditugaskan eksplisit; role yang sama tidak boleh diduplikasi untuk kru yang sama.
- Only ACTIVE CrewProfile may receive new PLANNED/CONFIRMED assignments. Deactivation does not delete past assignment facts.
- Departure/crew relation must belong to the same installation/database.
- Assignment time window comes from Departure.starts_at/ends_at. Active PLANNED/CONFIRMED assignments for the same CrewProfile must not overlap another Departure. Enforce with PostgreSQL exclusion constraint on a tstzrange where practical; otherwise serialize assignment changes by CrewProfile and check overlap inside transaction.
- CANCELLED requires actor, timestamp, and reason. Cancellation is a state transition, not physical deletion.
- Changes require AuditEvent and expected version/optimistic concurrency.

### 5.3 Execution transition

1. Admin plans crew on Departure before TripExecution exists.
2. Planned assignments are confirmed by an authorized actor. Planning does not imply that the crew member has started actual work.
3. At TripExecution start, the orchestrator copies CONFIRMED assignments into CrewAssignment as actual execution assignments. Extend CrewAssignment with unique nullable departure_crew_assignment_id source FK, assigned_by_user_id, status ACTIVE/REMOVED, removed_at, removed_by_user_id, removal_reason, plus unique execution/crew/role key so retries cannot duplicate actual assignments.
4. Existing CrewAssignment remains the actual execution fact; it may also gain assigned_by_user_id/source link for traceability. Ad-hoc additions after start create actual rows; removals are state transitions with actor/reason/AuditEvent, never physical deletes. Planned assignments are immutable after TripExecution starts.
5. DepartureHistory snapshots planned and actual crew separately. CrewProfile remains distinct from User/staff identity; crew does not gain Admin access by being assigned.

### 5.4 Tests

- Planned assignment can be created before TripExecution exists.
- Inactive CrewProfile cannot receive new assignment; existing history remains readable.
- Duplicate departure/crew/role is rejected; one crew may have multiple distinct roles on the same Departure.
- Overlapping confirmed/planned assignments for one CrewProfile are rejected under concurrent requests.
- Cancelled assignment requires actor/time/reason and is retained.
- TripExecution start copies confirmed plan exactly once; retries do not duplicate CrewAssignment.
- Actual execution assignment changes are auditable and do not rewrite the planned snapshot.
- CrewProfile is not automatically mapped to User or staff permissions.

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

### 8.1 Masalah yang diverifikasi pada schema main

MediaAsset dipakai lintas domain melalui GalleryItem, ProductMedia, PageRevisionMedia, TravelProductRevisionMedia, SiteConfigurationRevisionMedia, PaymentSubmission.proof_media_asset_id, RefundPayout.proof_media_asset_id, dan Expense.attachment_media_asset_id. MediaAsset memiliki storage_key, original_filename, mime_type, size_bytes, checksum, visibility, scan_status, dan uploaded_by_user_id, tetapi belum memiliki purpose/domain ownership.

RestrictedEvidenceRecord menyimpan storage_key dan encryption_key_reference sendiri pada encrypted evidence archive dan tidak menggunakan relasi MediaAsset. Pemisahan ini wajib dipertahankan. Visibility PRIVATE saja tidak menjelaskan domain pemilik atau siapa yang boleh mengelola metadata; CMS media list/read/attach berisiko mengembalikan metadata asset Payment/Refund/Finance kepada actor yang hanya memiliki cms.media.read.

### 8.2 Model proposal

Tambahkan field purpose immutable pada MediaAsset:

| Field | Type proposal | Rule |
|---|---|---|
| purpose | VARCHAR(32) NOT NULL | Server-assigned; client tidak boleh memilih atau mengubah |
| Allowed values | CHECK allowlist | PUBLIC_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, OPERATIONAL_PRIVATE |

Purpose mapping:

- PUBLIC_CONTENT: Page, SiteConfiguration, TravelProduct, ProductMedia, GalleryItem, dan revision-media associations. Asset dapat PRIVATE selama draft; public delivery hanya jika CLEAN + PUBLIC + attached ke revision published yang valid.
- PAYMENT_PROOF: PaymentSubmission proof; private dan hanya Payment scope.
- REFUND_PROOF: RefundPayout proof; private dan hanya Refund/Payment scope.
- EXPENSE_ATTACHMENT: Expense attachment; private dan hanya Finance scope.
- OPERATIONAL_PRIVATE: MediaAsset private operasional lain yang tidak memiliki public purpose; default deny dan tidak dapat diakses CMS/public API.
- KTP/Restricted Evidence tidak memiliki MediaAsset row dan tidak masuk purpose enum ini.

Purpose tidak menggantikan visibility atau scan_status:
- purpose = domain/purpose owner;
- visibility = PUBLIC/PRIVATE/RESTRICTED;
- scan_status = PENDING_SCAN/CLEAN/REJECTED/QUARANTINED.

### 8.3 API/service rules

- CMS upload-intent menetapkan purpose PUBLIC_CONTENT di server; request client tidak menerima field purpose.
- Catalog product media upload menetapkan PUBLIC_CONTENT.
- Payment/Refund/Finance upload routes menetapkan purpose sesuai domain.
- GET /admin/cms/media hanya mengembalikan PUBLIC_CONTENT dan metadata aman; tidak boleh query seluruh MediaAsset.
- CMS attachment service hanya menerima PUBLIC_CONTENT. Payment/Refund/Expense services hanya menerima purpose miliknya.
- Purpose immutable setelah create. Cross-purpose association ditolak; satu MediaAsset tidak boleh dipakai sekaligus sebagai public content dan financial evidence.
- Public delivery mensyaratkan PUBLIC_CONTENT + visibility PUBLIC + scan_status CLEAN + association ke revision yang sedang published.
- Media delivery service tidak menerima arbitrary asset ID tanpa memeriksa purpose, owner/revision association, dan published pointer.

### 8.4 Database association-purpose guards

CHECK pada MediaAsset.purpose tidak dapat memvalidasi row di tabel relasi lain. Enforce kompatibilitas melalui PostgreSQL constraint triggers atau equivalent DB-enforced guard functions, bukan application-only checks:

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

Trigger memvalidasi INSERT dan UPDATE pada media_asset_id/proof_media_asset_id/attachment_media_asset_id. Purpose update ditolak setelah asset dibuat; perubahan purpose harus membuat MediaAsset baru dan reattach melalui owning domain workflow. MediaAsset delete tetap RESTRICT ketika direferensikan. RestrictedEvidenceRecord tidak termasuk matrix ini karena memakai storage_key + encryption_key_reference sendiri.

### 8.5 Migration/backfill

1. Tambahkan purpose nullable sementara.
2. Backfill berdasarkan relation tables:
   - PageRevisionMedia, SiteConfigurationRevisionMedia, TravelProductRevisionMedia, ProductMedia, GalleryItem → PUBLIC_CONTENT.
   - PaymentSubmission → PAYMENT_PROOF.
   - RefundPayout → REFUND_PROOF.
   - Expense → EXPENSE_ATTACHMENT.
   - Tidak memiliki relation → OPERATIONAL_PRIVATE.
   - RestrictedEvidenceRecord tidak di-backfill ke MediaAsset karena merupakan encrypted storage subsystem terpisah.
3. Jika satu asset direferensikan lebih dari satu purpose group, migration harus gagal dengan daftar conflicting asset IDs. Jangan memilih purpose otomatis; asset harus di-split dan tiap domain diarahkan ke asset yang benar.
4. Asset tanpa relation tidak otomatis diberi OPERATIONAL_PRIVATE. Purpose hanya ditetapkan dari relation yang terverifikasi atau provenance/upload workflow yang dapat dibuktikan. Asset tanpa klasifikasi tetap NULL/unclassified selama tahap review dan tidak boleh di-list/deliver; lakukan manual classification, quarantine/retire, atau migration harus gagal dengan daftar unresolved asset IDs.
5. Asset yang terhubung lintas purpose group membuat migration gagal; split asset dan reattach melalui workflow pemilik domain sebelum lanjut.
6. Set NOT NULL + CHECK allowlist hanya setelah tidak ada conflicting/unclassified asset.
7. Tambahkan immutable-purpose trigger dan DB association-purpose triggers untuk seluruh relasi di §8.4; application services juga memvalidasi agar error dapat dipetakan ke domain response.
8. Catalog assertion memeriksa kolom, CHECK, immutability, dan purpose mismatch guards.

### 8.6 Acceptance tests

- CMS list/read tidak mengembalikan PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT, atau OPERATIONAL_PRIVATE; RestrictedEvidenceRecord tetap terpisah.
- CMS attach menolak asset non-PUBLIC_CONTENT.
- Payment/Refund/Expense attach menolak PUBLIC_CONTENT dan purpose domain lain.
- Purpose tidak dapat diubah setelah asset dibuat.
- Asset yang dirujuk dua domain purpose berbeda membuat migration/backfill gagal dan memerlukan split.
- Asset tanpa relation/provenance tidak otomatis menjadi OPERATIONAL_PRIVATE; tetap unclassified/blocked sampai ditinjau atau migration gagal.
- Public delivery menolak non-PUBLIC_CONTENT meskipun visibility PUBLIC dan scan_status CLEAN.
- Cross-domain permission tests membuktikan CMS Editor tidak dapat enumerate atau download bukti Finance/Payment.

## 9. Design closure gate — no implementation yet

**SG-001, SG-008, SG-002, SG-003, and SG-004 remain design-only. Do not create migrations, Prisma changes, runtime endpoints, workers, or storage/scanner adapters until each design is complete and the readiness matrix explicitly releases the hold.**

Close design in dependency-aware order:
1. **SG-001 Booking/checkout:** verify all required participant fields against main; finalize field types/nullability/constraints, per-participant confirmation, anonymous checkout context/slot/upload-intent persistence, upload size/formats/TTL/retry/cleanup, private storage/scanner trust boundary, claim transaction and all failure/abandonment paths.
2. **SG-008 CMS/Media:** complete the full MediaAsset relation inventory; finalize immutable purpose, provenance-based backfill, conflict/unclassified handling, DB association-purpose guards, scoped query/delivery, and rollback strategy. RestrictedEvidence stays separate.
3. **SG-002 attendance:** finalize state transitions, correction authority, eligibility, audit, and mapping to immutable DepartureHistoryParticipant.
4. **SG-003 preparation:** finalize PRE_TRIP template/version snapshots, required/optional item semantics, READY/reopen behavior, audit, and TripExecution handoff.
5. **SG-004 crew:** finalize role cardinality, overlap prevention, assignment confirmation/cancellation, actual execution snapshot, and history.
6. Reconcile all dependent API, authorization, traceability, integration, transaction, testing, DDL, logical-schema, and data-dictionary documents.
7. After design review, derive implementation ordering from the dependency graph and readiness matrix. This sequence is a design checklist, not authorization to implement.

SG-005/SG-006 are already resolved on main through PR #29 and remain closed.

## 10. Cross-cutting invariants

- No hard delete of BookingParticipant/crew/attendance facts while transaction/history references exist.
- Tidak ada participant intake token pada checkout V1. Rate-limit scope hashes tetap merupakan identifier teknis, bukan business identity.
- DepartureHistory is immutable; live attendance is not stored by editing history rows.
- TripExecution means actual execution has started; it is not a pre-trip planning container.
- Planned crew assignment and actual execution assignment are distinct facts.
- AuditEvent stores actor/action/reason/outcome, not raw PII/secrets.
- Legal Hold/retention rules govern erasure; backups are not indefinite archives.
- Every schema change needs PostgreSQL integration tests, concurrency tests where relevant, catalog assertions, and docs update.

## 11. Decisions still required before schema implementation

1. Engineering audit: exact field/constraint mapping for participant requirements and current NIK ciphertext semantics.
2. Engineering design: one-vs-two ephemeral persistence models for checkout context and temporary upload intents; TTL, object-size limit, retry/grace period, and provider-neutral scanner/storage adapter.
3. Engineering audit: full MediaAsset relation inventory, purpose enum, and safe backfill mapping.
4. Attendance correction authority and whether a second approver is needed.
5. Whether crew may hold multiple assignment roles on one Departure.
6. Whether pre-trip checklist skipped items require one or two approvals.
7. Rate-limit HMAC dual-key rotation is a future engineering hardening item; current single-key operational limits are documented in the Identity Security Specification.

No customer OTP, customer account, participant invitation link, or participant intake delivery decision is open for V1.

## Sequencing dependency

Setiap implementasi SG-001/SG-008/SG-002/SG-003/SG-004 tetap ditahan sampai desain dan seluruh kontrak lintas dokumen selesai direkonsiliasi. Setelah itu, urutan implementasi harus diturunkan dari dependency graph dan [Implementation Readiness Matrix V1](./implementation-readiness-matrix.md); blueprint ini bukan izin implementasi.