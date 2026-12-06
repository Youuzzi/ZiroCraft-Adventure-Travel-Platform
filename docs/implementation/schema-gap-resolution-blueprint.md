# Blueprint Resolusi Schema Gaps V1

> Status: SG-005 dan SG-006 sudah diterapkan/ditutup melalui PR #29 pada main. SG-001 sampai SG-004 masih proposal dan belum diterapkan pada Prisma/migration. Setiap proposal tersisa harus direview terhadap schema main, PostgreSQL DDL, foreign keys, indexes, constraints, lifecycle, dan integration tests sebelum migration dibuat.

## 1. Ringkasan schema gaps

| ID | Domain | Gap saat ini | Target proposal | Blocking |
|---|---|---|---|---|
| SG-001 | Booking | BookingParticipant saat ini belum menyimpan region, tanggal lahir, gender, alamat KTP, kode booking pendakian, hubungan kontak darurat, dan konfirmasi per peserta; identity ciphertext, phone, emergency name/phone, special_notes, serta relasi RestrictedEvidenceRecord sudah ada | Perluasan BookingParticipant + validasi checkout; tanpa token-intake model | Ya, migration field/constraint diperlukan sebelum Booking runtime menerima seluruh data peserta |
| SG-002 | Operations | Attendance hanya tersimpan pada DepartureHistoryParticipant snapshot | DepartureParticipantAttendance | Ya, sebelum live manifest/attendance |
| SG-003 | Operations | PRE_TRIP checklist tidak dapat disimpan sebelum TripExecution | DeparturePreparation + preparation checklist records | Ya, sebelum PRE_TRIP checklist |
| SG-004 | Crew | CrewAssignment wajib TripExecution; planned assignment sebelum start tidak dapat direpresentasikan | DepartureCrewAssignment | Ya, sebelum planned crew scheduling |
| SG-005 | Identity | Durable multi-instance rate limiter | `rate_limit_buckets` + HMAC account/IP scopes, atomic UPSERT and cleanup | Selesai pada PR #29; PostgreSQL multi-client test passed |
| SG-006 | MFA | Index challenge expiry tidak dipakai query aktif | Index dihapus; challenge expiry tetap diverifikasi melalui unique session token lookup | Selesai pada PR #29; catalog assertions passed |

Tidak semua gap harus berada dalam satu migration. Pisahkan migration per bounded context agar review, rollback strategy, dan ownership tetap jelas.

## 2. SG-001 — Participant data on public checkout (re-scope)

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
| Health/allergy notes | `special_notes` tersedia | Gunakan hanya untuk catatan opsional yang memang diperlukan; batasi akses |
| KTP image | Relasi ke `RestrictedEvidenceRecord` tersedia | Gunakan restricted archive dan evidence type khusus; bukan public MediaAsset |
| Participant data confirmation | Belum ada | Tambahkan timestamp/record konfirmasi per peserta |

Nama kolom final, enum/allowlist, panjang field, encryption boundary, migration/backfill, dan CHECK/index harus direview sebelum migration dibuat. Tabel di atas adalah mapping kebutuhan, bukan klaim bahwa kolom baru sudah ada.

### 2.4 Transaction dan API requirements

- `POST /public/bookings` menerima `participantCount` dan `participants[]`; jumlah elemen harus sama dengan participantCount.
- Setiap elemen peserta berisi field wajib sesuai register keputusan, termasuk relasi/upload evidence KTP melalui alur storage privat dan konfirmasi kebenaran data.
- Backend memvalidasi semua peserta sebelum commit; tidak membuat Booking dengan placeholder participant yang belum memiliki data wajib.
- Booking, seluruh BookingParticipant, snapshot, add-ons, PaymentObligation, CapacityAllocation, history, audit, outbox, dan idempotency result harus mengikuti transaction boundary Booking.
- Checkout harus idempotent. Retry request yang sama tidak boleh menggandakan Booking atau participant records.
- Jika kapasitas tidak tersedia atau satu peserta gagal validasi, seluruh transaksi checkout gagal secara atomik; jangan meninggalkan Booking/slot peserta parsial.
- Participant PII tidak boleh dikembalikan ke Booker melebihi kebutuhan tampilan dan access scope. Masking dan backend authorization tetap berlaku.
- Konfirmasi pada form adalah attestation bahwa data yang dimasukkan benar; ini bukan OTP atau bukti verifikasi identitas terpisah.

### 2.5 Policy boundary

Kebutuhan field peserta sudah dikonfirmasi dan tidak perlu ditanyakan ulang. Tidak ada keputusan NUN yang diperlukan untuk delivery channel, OTP, expiry token, atau reissue karena mekanisme tersebut tidak menjadi bagian dari flow.

Satu keputusan bisnis yang mungkin masih relevan adalah apakah Booking boleh dibuat jika data peserta belum lengkap. Baseline engineering yang direkomendasikan: semua field wajib peserta harus lengkap pada checkout sebelum Booking dibuat. Jangan mengubahnya menjadi link follow-up tanpa keputusan baru.

### 2.6 Acceptance tests

- Checkout satu peserta membuat satu BookingParticipant.
- Checkout beberapa peserta membuat tepat satu record per peserta dan jumlahnya sama dengan participantCount.
- Data Peserta tampil langsung pada checkout dan setiap bagian memiliki konfirmasi data.
- Tidak ada participant-intake token, invitation link, OTP, atau endpoint intake terpisah.
- Checkout gagal atomik bila field wajib salah/tidak lengkap atau kapasitas tidak tersedia.
- Retry dengan Idempotency-Key sama tidak menggandakan Booking maupun peserta.
- NIK/KTP tidak muncul pada log/audit biasa dan evidence tidak dapat diakses publik.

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


## 8. Migration and implementation sequence

Suggested order:
1. PR #29 sudah menutup SG-005/SG-006, termasuk TOTP replay CAS, challenge enforcement, Origin, durable rate limit, recovery rotation, dan tests.
2. Schema PR untuk memperluas BookingParticipant sesuai kebutuhan direct checkout, termasuk mapping field, FK/index/CHECK, restricted KTP evidence association, dan PostgreSQL migration/catalog assertions. Jangan membuat BookingParticipantIntake atau token model.
3. Schema PR for SG-002 DepartureParticipantAttendance.
4. Schema PR for SG-003/SG-004 DeparturePreparation and DepartureCrewAssignment.
5. Update Prisma model, SQL migration, schema DDL audit, logical schema, data dictionary, data traceability, API contracts, use-case tests and transaction specs in the same PR as each remaining schema change.

Do not combine all schema gaps into one large migration unless migration ordering/foreign keys make that safer and the review remains bounded.

## 9. Cross-cutting invariants

- No hard delete of BookingParticipant/crew/attendance facts while transaction/history references exist.
- Tidak ada participant intake token pada checkout V1. Rate-limit scope hashes tetap merupakan identifier teknis, bukan business identity.
- DepartureHistory is immutable; live attendance is not stored by editing history rows.
- TripExecution means actual execution has started; it is not a pre-trip planning container.
- Planned crew assignment and actual execution assignment are distinct facts.
- AuditEvent stores actor/action/reason/outcome, not raw PII/secrets.
- Legal Hold/retention rules govern erasure; backups are not indefinite archives.
- Every schema change needs PostgreSQL integration tests, concurrency tests where relevant, catalog assertions, and docs update.

## 10. Decisions still required before schema implementation

1. Audit field/constraint coverage for participant forms submitted directly in public checkout.
2. Whether Booking creation requires all participant forms to be complete (engineering baseline recommendation: yes; only ask NUN if operational exception is genuinely required).
3. Whether any official mountain/permit requirement adds fields beyond the confirmed participant baseline.
4. Required participant fields and per-product additional documents.
5. Attendance correction authority and whether a second approver is needed.
6. Whether crew may hold multiple assignment roles on one Departure.
7. Whether pre-trip checklist skipped items require one or two approvals.
8. Rate-limit HMAC dual-key rotation is a future engineering hardening item; current single-key operational limits are documented in the Identity Security Specification.


## Sequencing dependency

Urutan penerapan migration SG-001..SG-006 dan ketergantungan setiap module harus mengikuti [Implementation Readiness Matrix V1](./implementation-readiness-matrix.md). Schema gap blueprint tidak memberi izin untuk mengimplementasikan semua proposal sekaligus tanpa bounded PR review.