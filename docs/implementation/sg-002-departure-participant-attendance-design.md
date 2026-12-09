# SG-002 — Departure Participant Attendance Design V1

> Status: Design proposal retained; live attendance is not present in the current Prisma schema or runtime. The existing technical proposal requires a ZiroCraft Core contract review before implementation. Late arrival, walk-in acceptance, cancellation after check-in, and zero-participant finalization are NUN operating SOPs, not Core design decisions; do not encode them as tenant-neutral defaults or treat them as blockers to the Core mechanism. Current main stores participant presence/departure only in finalized DepartureHistoryParticipant snapshots.

## 1. Tujuan dan keputusan utama

SG-002 adds live, correctable attendance records for each confirmed BookingParticipant on a Departure. It distinguishes three facts that must not be conflated:
1. Registration eligibility on this Departure.
2. Whether the participant physically attended/check-in.
3. Whether the participant actually departed.

A person may be PRESENT but NOT_DEPARTED. An absent person cannot be marked DEPARTED. A cancelled/rescheduled registration is not the same as an ABSENT participant.

Core decisions:
- Add `DepartureParticipantAttendance` as one operational row per BookingParticipant + Departure.
- Create attendance rows when Booking becomes CONFIRMED, not when anonymous checkout first creates a PENDING_PAYMENT Booking.
- Booking confirmation use case invokes the Operations registration port in the same PostgreSQL transaction as Booking status CONFIRMED. Payment does not write Operations tables directly.
- Live attendance is mutable before history finalization with expectedVersion and AuditEvent.
- Finalized DepartureHistory is immutable. Corrections after finalization create a new history revision; they do not rewrite old snapshots or live attendance.
- Every attendance row must reference an existing BookingParticipant and its owning Booking/Departure through composite referential integrity. This prevents orphan attendance data; it does not decide whether NUN accepts walk-ins or how NUN handles on-site sales.
- No customer account/OTP/invite link is introduced.

## 2. Verified physical baseline

Audit pada `packages/database/prisma/schema.prisma`, `20261205080000_initial_schema/migration.sql`, `20261205090000_integrity_constraints/migration.sql`, [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md), and Booking/Operations API contracts.

### 2.1 Existing models

- `Booking`: has `departure_id`, `status`, `participant_count`, `confirmed_at`, `cancelled_at`; unique target `(id, departure_id)` already exists.
- `BookingParticipant`: belongs to Booking; has `participant_reference`, full name, encrypted identity reference, phone, emergency contact, special notes, and status. It has UNIQUE `participant_reference`, but no composite unique target `(id, booking_id)`.
- `DepartureHistoryParticipant`: finalized snapshot with nullable `participant_id`, `participant_reference_snapshot`, `booking_reference_snapshot`, nullable `was_present`, `actually_departed`, and `attendance_recorded_at`.
- `DepartureHistoryRecord`: revisioned per Departure with immutable `snapshot_data Json`, `revision_number`, captured actor/time; trip_execution_id nullable for a Departure cancelled before execution.
- No `DepartureParticipantAttendance` model exists. There is no live manifest attendance state to update.

### 2.2 Existing SQL behavior

Migration integrity enforces unique history revision per Departure and append-only history snapshots. It does not provide operational attendance state, per-participant/Departure uniqueness, or the two-axis attendance/departure state machine. The existing historical booleans cannot represent every live transition or cancellation/reschedule registration status.

## 3. Data model proposal

### 3.1 `DepartureParticipantAttendance`

Proposed fields:
- `id uuid PK`
- `departure_id uuid NOT NULL`
- `booking_id uuid NOT NULL`
- `booking_participant_id uuid NOT NULL`
- `registration_status varchar(24) NOT NULL`: `ACTIVE`, `CANCELLED`, `RESCHEDULED`
- `attendance_status varchar(24) NOT NULL`: `PENDING`, `PRESENT`, `ABSENT`
- `departure_status varchar(24) NOT NULL`: `PENDING`, `DEPARTED`, `NOT_DEPARTED`
- `attendance_recorded_at timestamptz NULL`, `attendance_recorded_by_user_id uuid NULL`
- `departure_recorded_at timestamptz NULL`, `departure_recorded_by_user_id uuid NULL`
- `version integer NOT NULL`
- `created_at`, `updated_at`.

Constraints:
- Add UNIQUE target `BookingParticipant(id, booking_id)`; existing Booking already has UNIQUE `(id, departure_id)`.
- Composite FK `(booking_participant_id, booking_id)` → `BookingParticipant(id, booking_id)`.
- Composite FK `(booking_id, departure_id)` → `Booking(id, departure_id)`.
- UNIQUE `(departure_id, booking_participant_id)`; one participant has at most one current attendance registration per Departure.
- CHECK valid status combinations (see §4.2).
- ACTIVE registration is eligible for check-in/departure. CANCELLED/RESCHEDULED is terminal for this Departure and cannot be checked in.
- A registration can be cancelled/rescheduled only before check-in (PENDING/PENDING). If already PRESENT/ABSENT, resolve via an audited operational correction/policy; never silently clear attendance.
- `version > 0`; all mutations use expectedVersion.

This composite FK chain proves the attendance row's participant belongs to the referenced Booking and the Booking belongs to the same Departure. Do not rely on three independent FKs alone.

### 3.2 `DepartureHistoryRecord` revision metadata

Add `revision_reason text NULL`. Revision 1 may omit it; revision_number > 1 requires a non-empty reason. Captured actor/time remain server-generated. This makes post-finalization correction reason queryable without parsing arbitrary snapshot JSON.

### 3.2 `DepartureHistoryParticipant` extension

Add:
- `registration_status_snapshot varchar(24) NOT NULL` — ACTIVE/CANCELLED/RESCHEDULED.
- `departure_recorded_at timestamptz NULL` — actual departure outcome timestamp.
- Preserve `was_present`, `actually_departed`, `attendance_recorded_at`, and opaque reference snapshots.

Mapping:
- ACTIVE + PRESENT + DEPARTED → was_present=true, actually_departed=true.
- ACTIVE + PRESENT + NOT_DEPARTED → true/false.
- ACTIVE + ABSENT + NOT_DEPARTED → false/false.
- CANCELLED/RESCHEDULED → false/false plus registration_status_snapshot so it is not confused with ABSENT.
- ACTIVE + PENDING statuses are not eligible for finalization.

History contains references and operational booleans/timestamps only; never copy name, NIK, KTP, health notes, or Restricted Evidence binary into DepartureHistoryParticipant.

## 4. State machine

### 4.1 Registration status

| Current | Event | Next | Rule |
|---|---|---|---|
| absent | Booking becomes CONFIRMED | ACTIVE | Create one row per BookingParticipant through Operations port |
| ACTIVE | Booking cancelled before check-in | CANCELLED | Reason/audit; no hard delete |
| ACTIVE | Booking rescheduled before check-in | RESCHEDULED | Old row retained; create new ACTIVE row for target Departure |
| CANCELLED/RESCHEDULED | Any attendance mutation | unchanged | Terminal for this Departure |

Booking confirmation policy is decided: a successfully verified aggregate Booking-level DP payment selected at 50%, 60%, or 70%, or FULL payment (100%), changes Booking to CONFIRMED. Payment is not allocated to individual participants. SG-002 consumes the CONFIRMED lifecycle event and does not duplicate payment-policy logic.

### 4.2 Two independent operational axes

Allowed combinations:

| attendance_status | departure_status | Meaning |
|---|---|---|
| PENDING | PENDING | Not yet checked in |
| PRESENT | PENDING | Present, departure decision not recorded |
| PRESENT | DEPARTED | Present and actually departed |
| PRESENT | NOT_DEPARTED | Present but did not depart |
| ABSENT | NOT_DEPARTED | Absent; cannot have departed |

All other combinations are invalid:
- PENDING cannot have DEPARTED/NOT_DEPARTED.
- ABSENT must have NOT_DEPARTED.
- ABSENT + DEPARTED is impossible.
- PRESENT may remain PENDING until the departure decision is recorded.

### 4.3 Transitions

- Initial state after Booking confirmation: ACTIVE / PENDING / PENDING.
- Check-in: PENDING → PRESENT or ABSENT. Marking ABSENT sets departure_status=NOT_DEPARTED atomically.
- Departure outcome: PRESENT/PENDING → DEPARTED or NOT_DEPARTED.
- Duplicate same-state scan/request is idempotent and returns existing state.
- Conflicting repeat state is rejected unless the caller uses explicit correction with reason.
- Before history finalization, corrections update the current row, increment version, and append AuditEvent with before/after statuses, actor, reason, and timestamp.
- After history finalization, attendance rows are read-only. Correction creates a new DepartureHistoryRecord revision with corrected DepartureHistoryParticipant snapshots and revision reason; prior revisions and operational attendance rows remain unchanged.

## 5. Booking and Operations integration

### 5.1 Registration timing

1. Public checkout creates Booking in PENDING_PAYMENT with participants; no attendance rows are created yet.
2. Payment verification automatically changes Booking to CONFIRMED when an aggregate Booking-level DP payment selected at 50%, 60%, or 70%, or verified FULL payment (100%) is recognized.
3. Booking confirmation use case reads `departure_id` without locking, locks Departure first, then Booking and revalidates that `Booking.departure_id` still matches the locked Departure. If it changed, rollback and retry with the latest Departure. It then locks payment records as applicable, validates participant set, and invokes `Operations.RegisterDepartureParticipants` in the same transaction context.
4. Operations creates one ACTIVE/PENDING/PENDING row for every BookingParticipant; unique constraint makes retries idempotent.
5. Booking status CONFIRMED, confirmed_at, status history, AuditEvent/OutboxMessage, and attendance registration commit together.
6. Booking cancellation/reschedule before check-in invokes Operations port to mark old registration CANCELLED/RESCHEDULED; no direct cross-module table write.
7. A participant correction after confirmation uses a Booking-owned use case plus Operations port; no participant row is silently deleted/replaced.

Payment owns payment verification; Booking owns Booking status transition; Operations owns DepartureParticipantAttendance. Payment never writes Operations tables directly.

### 5.2 Manifest and finalization

- Manifest query returns only registration_status ACTIVE rows for the Departure; cancelled/rescheduled rows remain available in history/audit but not active check-in list.
- Each active participant must reach PRESENT or ABSENT before finalization.
- Each PRESENT participant must reach DEPARTED or NOT_DEPARTED before finalization.
- ABSENT auto-maps to NOT_DEPARTED.
- History finalization locks Departure and attendance rows in stable order, validates completeness, creates immutable DepartureHistoryRecord + DepartureHistoryParticipant snapshot rows, and commits.
- If Departure is cancelled before execution, registration rows become CANCELLED; history may be finalized with no active attendance roster and trip_execution_id NULL.
- The Core contract must not impose a minimum participant count as an invariant. Whether NUN permits finalization with zero active participants, and any reason/approval requirement, belongs to NUN's operating SOP.

## 6. Corrections and audit

### Before history finalization
- `operations.attendance.manage` can mark PRESENT/ABSENT/DEPARTED/NOT_DEPARTED.
- Any correction that changes a non-PENDING state requires `operations.attendance.correct`, expectedVersion, non-empty reason, and AuditEvent.
- AuditEvent before_data/after_data contains only opaque IDs, registration/attendance/departure states, actor, and reason; no PII.

### After history finalization
- Live attendance rows and prior DepartureHistoryRecord/Participant rows are immutable.
- `operations.departure_history.revise` + fresh step-up/reason creates a new revision by copying the prior snapshot and applying explicit corrections.
- The new revision stores correction reason, actor, timestamp, and updated booleans/registration status. Old revisions remain unchanged.
- The latest history revision is the authoritative corrected historical view; original live attendance remains the original operational record.

## 7. Permissions, concurrency, and failure handling

- `operations.attendance.read`: Departure-scoped manifest/attendance read; PII remains masked.
- `operations.attendance.manage`: initial attendance and departure outcome marking.
- `operations.attendance.correct`: corrections before finalization; reason + expectedVersion + AuditEvent.
- `operations.departure_history.finalize`: finalize; completeness gate and immutable revision.
- `operations.departure_history.revise`: after-finalization correction; fresh step-up + reason + new revision.
- All writes lock Departure first, then attendance rows ordered by participant_reference/id. Booking confirmation reads departure_id, then locks Departure first, then Booking/payment records, then attendance rows according to the global lock order.
- Optimistic version prevents stale check-in clients overwriting each other.
- Registration port is idempotent by Booking + participant; duplicate booking confirmation cannot duplicate rows.
- Capacity/booking changes and attendance registration are separate invariants; attendance never changes capacity.
- If Operations registration fails, Booking CONFIRMED transaction rolls back; no confirmed Booking without required attendance rows.
- If history snapshot insert fails, finalization rolls back; live attendance remains correctable.
- If response is lost after commit, Idempotency-Key returns the same state/revision.

## 8. Migration and compatibility

No Prisma/SQL change is authorized by this design. Before implementation:
1. Re-read latest schema/migrations; confirm no attendance model was added elsewhere.
2. Add composite unique target `BookingParticipant(id, booking_id)`; preserve existing participant_reference unique.
3. Add `departure_participant_attendances` with typed composite FKs and state checks.
4. Extend `departure_history_participants` with registration_status_snapshot and departure_recorded_at; existing history rows need safe deterministic backfill.
5. Legacy history backfill: if only booleans/time are known, map true/false to the closest status only when unambiguous; if nullable/unknown, keep unknown as legacy snapshot version rather than fabricate PRESENT/ABSENT/DEPARTED. Add history_schema_version if needed.
6. Add unique/indexes and state guard triggers; append-only triggers remain on history tables.
7. Add a DB trigger that rejects INSERT/UPDATE/DELETE on live attendance once any DepartureHistoryRecord exists for that Departure; post-finalization correction only creates a new history revision.
8. New Booking confirmation writes attendance rows through Operations port. Existing CONFIRMED Bookings at deployment need a backfill from current BookingParticipant/Departure relationships; use idempotent upsert and record backfill actor/source.
9. Backfill must not create rows for PENDING_PAYMENT, CANCELLED, or RESCHEDULED Bookings unless policy explicitly requires a non-active historical registration.
10. Migration validation: every confirmed eligible participant has exactly one ACTIVE attendance row; no participant/booking/departure FK mismatch; all state combinations legal; history revisions immutable; no duplicate registration.
11. Rollback preserves all DepartureHistoryRecord/Participant rows and does not delete BookingParticipant or evidence.

## 9. Core contract review — ZiroCraft responsibility

The items below are engineering decisions to reconcile against the full repository before implementation. They are not NUN SOP questions and should not be delegated to the client:

1. **Minimal record model:** confirm whether one current row per (Departure, BookingParticipant) is sufficient, and whether the separate registration, attendance, and departure state axes are all necessary for a reusable Core attendance mechanism.
2. **Attendance facts:** define the minimum recorded facts (e.g. present/absent, server-recorded timestamp, actor) and whether actual departure is part of SG-002 or remains a separate Operations fact.
3. **Correction semantics:** define who may correct a recorded fact, required reason, optimistic concurrency/version behavior, and append-only audit evidence.
4. **Timestamp semantics:** server-generated event time, timezone/display behavior, and whether any correction may represent an earlier observed event without falsifying the original recorded time.
5. **Authorization and privacy:** minimum read/manage/correct permissions, Departure scoping, PII minimization, and audit payload rules.
6. **History boundary:** define the exact mapping from live attendance into immutable Departure History and how corrections after finalization are represented without rewriting prior history.
7. **Booking integration:** preserve the confirmed SG-001 boundary—registration only after Booking becomes CONFIRMED, through an Operations port in the same transaction; no Payment-to-Operations table writes.
8. **Idempotency and integrity:** unique participant/Departure registration, composite ownership FKs, duplicate request behavior, and transaction/lock order.

### NUN operating SOP — outside Core design

NUN owns the operational handling of late arrivals, walk-ins/on-site sales, cancellation after check-in, and whether/how a Departure with zero active participants may be finalized. Core records authorized attendance facts and provides generic controls; it does not choose the business outcome, cutoff, exception, or approval policy.

## 10. Acceptance criteria

- Booking PENDING_PAYMENT creates no attendance rows; Booking CONFIRMED creates exactly one per participant in the same transaction.
- Booking confirmation retry cannot duplicate attendance; failed Operations port rolls back Booking confirmation.
- Composite FKs reject participant from Booking A paired with Booking B or Departure C.
- Registration CANCELLED/RESCHEDULED does not appear in active manifest and cannot be checked in.
- Valid state combinations accepted; all invalid attendance/departure combinations rejected by DB.
- ABSENT atomically becomes NOT_DEPARTED; PRESENT can become DEPARTED or NOT_DEPARTED.
- Duplicate same-state check-in is idempotent; conflicting state requires correction permission/reason.
- Corrections before finalization write AuditEvent with old/new states, actor, reason, timestamp.
- Finalization rejects ACTIVE/PENDING attendance or PRESENT/PENDING departure state.
- Finalized history and live attendance are immutable; post-finalization correction creates a new revision without modifying old rows. DB trigger must reject direct attendance mutation after finalization.
- History snapshot maps booleans and registration status correctly and contains no participant PII/evidence.
- Cancellation/reschedule registration lifecycle is preserved.
- Concurrent attendance updates use expectedVersion and cannot overwrite each other silently.
- All migration, history immutability, and concurrency tests pass on PostgreSQL.

## 11. Design closure verdict

The live data model, two-axis state machine, Booking confirmation integration, history mapping, correction semantics, permissions, concurrency, migration, and acceptance tests are specified as a proposal. The Core contract review items in §9 must be reconciled with API/authorization/traceability/transaction/data dictionary/DDL/readiness. NUN operating SOPs listed separately in §9 are outside the Core design. SG-002 consumes the settled SG-001 Booking confirmation semantics and shares the SG-003/SG-004 TripExecution/Departure finalization contract. Implementation has not started.

## 12. Related documents

- [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md)
- [Booking and Payment API Contract](../api/api-contracts-booking-payment-v1.md)
- [Operations, Crew, and Finance API Contract](../api/api-contracts-operations-finance-outbox-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Module Integration Contracts](./backend-module-integration-contracts.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Schema Gap Design Closure Workplan](./schema-gap-design-closure-workplan.md)
