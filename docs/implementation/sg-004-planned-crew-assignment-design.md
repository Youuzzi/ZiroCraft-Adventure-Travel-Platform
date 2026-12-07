# SG-004 — Planned Crew Assignment and Actual Crew Handoff Design V1

> **SUPERSEDED FOR V1 — HISTORICAL BASELINE.** The planned/actual lifecycle, CrewRole catalogue, overlap triggers/buffers, confirmation state machine, and atomic TripExecution handoff described below are not V1 requirements. Current V1 retains only a simple Admin-maintained crew roster per Departure; offline confirmation/availability/coordination remain NUN responsibilities. Follow [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md).


> Status: **DESIGN DOCUMENTATION PACKAGE COMPLETE — DESIGN HOLD FOR FOUR NUN POLICY GATES.** SG-004 domain, API, authorization, transaction, overlap, schema-dictionary, lifecycle, test traceability, integration, frontend, and readiness specifications are cross-linked. The four NUN decisions remain explicit gates; this does not authorize Prisma models, SQL migration, runtime API, trigger, worker, or production activation. Current main still stores CrewAssignment only under TripExecution.

## 1. Tujuan dan keputusan utama

SG-004 memisahkan dua fakta:
- **Planned crew**: siapa yang direncanakan bertugas pada Departure sebelum TripExecution.
- **Actual crew**: siapa yang benar-benar ditugaskan selama TripExecution.

Planned assignment tidak boleh dibuat dengan TripExecution palsu. Actual assignment tidak boleh menimpa atau menghapus rencana sebelumnya. CrewProfile adalah profil kru operasional, bukan User/staff account; penugasan tidak memberikan akses Admin Dashboard.

Rekomendasi engineering:
- Tambahkan `DepartureCrewAssignment` sebagai rencana kru pada Departure.
- Pertahankan `CrewAssignment` untuk fakta kru aktual di TripExecution, tetapi tambahkan source linkage dan soft-removal metadata.
- Enforce no-overlap secara concurrency-safe melalui PostgreSQL trigger + row-lock protocol pada CrewProfile, karena waktu interval berada di Departure dan perlu memeriksa dua tabel assignment. Tidak perlu membuat fake execution atau denormalisasi jadwal ke setiap assignment.
- Copy confirmed plan menjadi actual rows satu kali pada transaksi TripExecution start bersama SG-003 preparation gate.

## 2. Verified physical baseline

Audit pada `packages/database/prisma/schema.prisma`, `20261205080000_initial_schema/migration.sql`, `20261205090000_integrity_constraints/migration.sql`, [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md), dan Operations API contract.

### 2.1 Existing models

- `Departure`: `starts_at`, `ends_at` (TIMESTAMPTZ), booking window, status, capacity. SQL CHECK `ends_at > starts_at`. Jadwal sudah berupa absolute instant; tidak perlu timezone field kedua untuk overlap check.
- `CrewProfile`: `full_name`, `public_bio`, `phone_private`, status ACTIVE/INACTIVE/ARCHIVED. Tidak memiliki relasi ke User.
- `CrewAssignment`: `trip_execution_id`, `crew_profile_id`, `assignment_role varchar(64)`, notes, timestamps. Wajib TripExecution; belum ada status, planned source link, removal reason, atau unique constraint yang menutup duplikasi assignment.
- `TripExecution`: UNIQUE per Departure; IN_PROGRESS/COMPLETED/ABORTED.
- `DepartureHistoryRecord.snapshot_data`: JSON snapshot dapat menyimpan planned/actual crew facts saat finalisasi.

### 2.2 Existing PostgreSQL enforcement

Migration integrity memiliki CHECK CrewProfile status ACTIVE/INACTIVE/ARCHIVED dan Departure time range. Tidak ditemukan:
- tabel planned crew assignment;
- status/removal lifecycle pada CrewAssignment;
- uniqueness per Departure/crew/role;
- exclusion/trigger/transaction guard untuk crew overlap;
- source linkage antara planned assignment dan actual assignment.

## 3. Domain model proposal

### 3.1 `CrewRole` — controlled operational role catalogue

Add `CrewRole` with `code varchar(64) PK`, `display_name varchar(120)`, `is_active boolean NOT NULL DEFAULT true`, `sort_order integer`, and timestamps. Role code is immutable; use a new code and deactivate the old code for a renamed business role. NUN defines the role vocabulary; new planned/ad-hoc actual assignments may use only active role codes. Deactivation does not invalidate existing planned/actual rows or rewrite history; inactive codes remain readable. Departure History snapshots role code and display name.

### 3.2 `DepartureCrewAssignment` — planned fact

Proposed fields:
- `id uuid PK`
- `departure_id uuid NOT NULL`, `crew_profile_id uuid NOT NULL`
- `assignment_role varchar(64) NOT NULL` FK to CrewRole.code
- `status varchar(24) NOT NULL`: `PLANNED`, `CONFIRMED`, `WITHDRAWN`, `CANCELLED`, `SUPERSEDED`, `ACTUALIZED`
- `notes text NULL`
- `created_by_user_id uuid NOT NULL`
- `status_changed_by_user_id uuid NULL`, `status_changed_at timestamptz NULL`, `status_reason text NULL`
- `confirmed_by_user_id uuid NULL`, `confirmed_at timestamptz NULL`
- `version integer NOT NULL DEFAULT 1`, timestamps.

Constraints:
- FK Departure and CrewProfile; actor FKs to User.
- UNIQUE `(departure_id, crew_profile_id, assignment_role)` as baseline; add composite unique target `(id, departure_id, crew_profile_id, assignment_role)` for actual-source validation. If NUN decides one crew may hold only one role per Departure, tighten to UNIQUE `(departure_id, crew_profile_id)`.
- CHECK status allowlist; CONFIRMED requires confirmation actor/time; WITHDRAWN/CANCELLED/SUPERSEDED require reason + status actor/time; ACTUALIZED is terminal.
- Only ACTIVE CrewProfile may receive new PLANNED/CONFIRMED assignments.
- Planned assignment changes are versioned and audited; no hard delete.
- PLANNED/CONFIRMED reserve the crew schedule. WITHDRAWN/CANCELLED/SUPERSEDED/ACTUALIZED no longer count as planned reservations.

A replacement creates a new assignment row. The old row becomes SUPERSEDED with reason; do not update its crew_profile_id to the replacement person.

### 3.3 `CrewAssignment` — actual fact

Keep existing `trip_execution_id`, `crew_profile_id`, `assignment_role`, `notes`; add `departure_id uuid NOT NULL` (validated against TripExecution) and:
- `source_planned_assignment_id uuid NULL UNIQUE` FK to DepartureCrewAssignment.
- `status varchar(24) NOT NULL DEFAULT 'ACTIVE'`: `ACTIVE`, `REMOVED`.
- `removed_by_user_id uuid NULL`, `removed_at timestamptz NULL`, `removal_reason text NULL`.
- `version integer NOT NULL DEFAULT 1`.

Constraints:
- UNIQUE `(trip_execution_id, crew_profile_id, assignment_role)` to prevent duplicate actual role assignment.
- Add composite unique target `TripExecution(id, departure_id)`; FK `CrewAssignment(trip_execution_id, departure_id)` → `TripExecution(id, departure_id)`.
- Composite FK `(source_planned_assignment_id, departure_id, crew_profile_id, assignment_role)` → `DepartureCrewAssignment(id, departure_id, crew_profile_id, assignment_role)`; this proves the planned source is the same Departure/CrewProfile/role. NULL source is allowed only for audited ad-hoc actual assignment, where the API `reason` is persisted as non-empty `notes`.
- REMOVED requires removed actor/time/reason; ACTIVE has no removal metadata.
- No hard delete. Actual add/remove is a separate auditable fact. Add/remove is allowed only while TripExecution is IN_PROGRESS; COMPLETED/ABORTED freezes actual assignment rows.
- A planned assignment can produce at most one actual assignment (UNIQUE source link). Ad-hoc actual assignment has source_planned_assignment_id NULL and requires reason.

### 3.4 Planned-to-actual mapping

| Planned status at execution start | Actual result |
|---|---|
| CONFIRMED | Create one ACTIVE CrewAssignment linked to source planned row; planned becomes ACTUALIZED |
| PLANNED (not confirmed) | Not copied; TripExecution start is rejected until Admin confirms it or transitions it to WITHDRAWN/CANCELLED/SUPERSEDED with reason. No extra NOT_ACTUALIZED state is introduced. |
| WITHDRAWN/CANCELLED/SUPERSEDED | Not copied |
| Crew absent from plan but added after start | Create ad-hoc ACTIVE CrewAssignment with reason; no source link |
| Planned crew replaced by different actual crew | Old planned row becomes SUPERSEDED; create actual assignment for replacement with reason and no source link (unless replacement has its own confirmed planned row) |

The plan remains immutable after TripExecution start except the one-time ACTUALIZED/SUPERSEDED transition performed by the start transaction. Actual rows are never used to rewrite planned rows.

## 4. Crew overlap prevention — selected technical approach

### 4.1 Why a plain constraint is insufficient

Departure time interval lives in `departures.starts_at/ends_at`, while planned and actual crew assignments live in two separate tables. A normal CHECK cannot query Departure or the other assignment table. A PostgreSQL exclusion constraint also cannot directly use a joined Departure interval without denormalizing it into a reservation table.

**V1 recommendation:** keep one canonical schedule interval on Departure and enforce cross-table overlap through database triggers that serialize all assignment writes on the CrewProfile row. This avoids a third schedule-reservation aggregate and avoids stale duplicated timestamps.

### 4.2 Required lock protocol

Lock sequences by use case:
- Planned assignment create/replacement: Departure → active CrewRole rows sorted by code → affected CrewProfile rows sorted by UUID → planned assignment rows.
- Confirm/withdraw/cancel: Departure → CrewProfile rows sorted → planned assignment rows.
- Departure schedule change: Departure → DeparturePreparation if present → CrewProfile rows sorted → planned/actual assignment rows.
- Actual assignment add/remove: Departure → TripExecution → active CrewRole rows sorted → CrewProfile rows sorted → actual assignment rows.
- TripExecution start: Departure → DeparturePreparation only when the approved SG-003 mandatory-preparation policy applies → TripExecution insert → referenced CrewRole rows sorted → CrewProfile rows sorted → planned/actual assignment rows.

Validate status and overlap after acquiring locks; write state, AuditEvent, and OutboxMessage in the same transaction.

The DB trigger must use the same protocol, not rely only on application pre-checks. All writes for the same CrewProfile serialize on the CrewProfile row; after a waiting transaction obtains the lock under READ COMMITTED, it re-queries active assignments and sees the committed reservation.

Do not run these write paths under REPEATABLE READ without a serializable retry strategy; a stale snapshot after waiting on CrewProfile lock can miss a just-committed assignment. Use READ COMMITTED with row-lock protocol or SERIALIZABLE + bounded retry, and test the selected isolation level.

### 4.3 Overlap rule

For two different Departures A and B assigned to the same CrewProfile, reject when their effective intervals overlap:
`[starts_at - buffer_before, ends_at + buffer_after)`.

- Baseline without a confirmed NUN buffer policy: buffer_before = 0 and buffer_after = 0.
- Half-open intervals allow exact back-to-back boundaries when no buffer is configured.
- The same crew may have multiple role rows on the same Departure without creating a cross-Departure conflict; whether multiple roles are allowed is a NUN gate.
- All comparisons use TIMESTAMPTZ absolute instants; browser-local timezone never participates in overlap calculation.
- Active planned statuses PLANNED/CONFIRMED count as reservations for Departure.starts_at/ends_at. Actual assignments count only while their TripExecution is IN_PROGRESS; their effective end is unbounded until COMPLETED/ABORTED so an overrun cannot permit a conflicting future assignment. Terminal execution assignments remain historical but no longer reserve future schedule.
- WITHDRAWN/CANCELLED/SUPERSEDED/ACTUALIZED planned rows and REMOVED actual rows do not count.
- CrewProfile status change to INACTIVE/ARCHIVED is rejected while PLANNED/CONFIRMED or ACTIVE assignments remain; remove/withdraw assignments first.

### 4.4 Trigger coverage

- Before INSERT/UPDATE of DepartureCrewAssignment: lock Departure → CrewRole → CrewProfile; validate new assignment role is active, CrewProfile ACTIVE, assignment uniqueness, and overlap with other Departures' planned + actual active assignments. Existing planned rows remain valid if their role code is later deactivated; role deactivation prevents new rows only.
- Before INSERT/UPDATE of CrewAssignment: validate departure_id against TripExecution and require TripExecution IN_PROGRESS; lock Departure → TripExecution → CrewRole → CrewProfile, then validate overlap with other planned + IN_PROGRESS actual assignments. Reject mutation after COMPLETED/ABORTED.
- Before UPDATE of Departure.starts_at/ends_at: reject if TripExecution already exists; otherwise lock active assigned CrewProfile rows in sorted order, validate the new interval against other Departures, and reject schedule update if any active planned assignment conflict results.
- Before UPDATE CrewProfile.status to INACTIVE/ARCHIVED: lock CrewProfile; reject if active planned/actual assignments exist.
- Direct SQL writes from application DB role are covered by triggers. Trigger bypass requires elevated owner/superuser and is outside application-role threat model.

If later the product requires long travel/rest buffers, cross-day multi-shift calendars, or availability calendars, revisit a dedicated CrewScheduleReservation table with GiST exclusion constraint. Do not add that third model in V1 unless the business policy needs it.

## 5. Lifecycle

### 5.1 Planned assignment

| Current | Event | Next | Rule |
|---|---|---|---|
| absent | Admin assigns crew/role | PLANNED | CrewProfile ACTIVE; overlap guard |
| PLANNED | Confirm assignment | CONFIRMED | Actor/time; whether crew acceptance is required is a NUN gate |
| PLANNED/CONFIRMED | Crew withdraws | WITHDRAWN | Reason, actor/time, audit; release schedule reservation |
| PLANNED/CONFIRMED | Admin cancels | CANCELLED | Reason, actor/time, audit |
| PLANNED/CONFIRMED | Replacement | SUPERSEDED | Preserve old row; create replacement row |
| CONFIRMED | TripExecution starts | ACTUALIZED | Actual CrewAssignment created atomically |
| Any active planned state | Departure cancelled | CANCELLED | System reason/audit; release overlap reservation |
| ACTUALIZED/WITHDRAWN/CANCELLED/SUPERSEDED | Any planned mutation | unchanged | Terminal |

### 5.2 Actual assignment

- Created only after TripExecution starts.
- Confirmed planned assignment copy occurs in the TripExecution start transaction; idempotent through unique source link.
- Ad-hoc actual add requires actor permission and reason.
- Removal sets status REMOVED + actor/time/reason; never hard delete. Actual add/remove is rejected once TripExecution is COMPLETED or ABORTED.
- Actual crew changes after start do not mutate the original plan; DepartureHistory records both planned and actual facts.

## 6. TripExecution start transaction and dependencies

Start use case order:
1. Lock Departure.
2. Validate Departure startable and no existing TripExecution.
3. If NUN approves the SG-003 mandatory-preparation policy, lock and validate DeparturePreparation READY and expected version. Until approval, do not block start solely because Preparation is absent/not READY.
4. Insert TripExecution IN_PROGRESS inside the same uncommitted transaction (unique Departure guard prevents a competing start).
5. Lock referenced CrewRole rows by code and CrewProfile IDs sorted.
6. Revalidate planned assignment statuses and no overlap; reject inactive crew and reject start if any planned assignment remains PLANNED (Admin must confirm or withdraw/cancel/supersede it with reason).
7. Create one CrewAssignment per CONFIRMED planned assignment, with source_planned_assignment_id; mark source rows ACTUALIZED.
8. Create/retain actual schedule reservation semantics through the trigger-protected active assignment rows.
9. Write AuditEvent/OutboxMessage and commit.

If any actual assignment copy fails, TripExecution and all copies roll back; preparation remains READY. A retry returns the same TripExecution/actual crew rows. No direct copy job after commit is allowed because it could leave an execution without its planned crew snapshot.

If actual crew differs from plan, the difference is handled by explicit post-start remove/add operations with reason/audit. The start transaction does not silently substitute a different CrewProfile.

## 7. Departure and history integration

- Departure schedule changes run the overlap trigger and reject conflicts; Operations must resolve planned assignments before accepting the schedule change.
- Departure cancellation marks active planned assignments CANCELLED and releases their overlap reservations.
- TripExecution complete/abort leaves actual assignments as historical rows; no hard delete.
- DepartureHistoryRecord finalization locks Departure → DeparturePreparation when applicable → TripExecution → CrewRole rows by code → CrewProfile rows by UUID → participant attendance rows → planned/actual assignment rows → history rows. Snapshot planned and actual crew separately, including role code/display-name, CrewProfile display-name, status, source link, replacement/removal reasons. Never snapshot private phone or grant dashboard access.
- History revision is immutable; later corrections create a new revision.

## 8. Permissions, audit, and privacy

- `operations.crew.assign`: create/update planned assignments, confirm/cancel/replace; Departure scope.
- `operations.crew.read`: read planned/actual roster.
- `operations.crew.actual.manage`: add/remove actual crew after start; reason required for ad-hoc add/remove.
- `crew.read`: CrewProfile public operational fields only.
- `crew.pii.read`: phone_private only with assignment/Departure scope and audit.
- Assignment never creates User, Role, PermissionGrant, login credential, or Dashboard session.
- All status transitions record actor/time/reason and expectedVersion; no PII in notes.

Role assignment permissions are not equivalent to crew identity verification. A CrewProfile being CONFIRMED means assignment workflow state, not that a crew member has a User account.

## 9. Migration and compatibility

No schema change is authorized by this design. Before implementation:
1. Re-read latest Prisma and all migrations; confirm no parallel crew changes.
2. Add DepartureCrewAssignment and its indexes/FKs/checks.
3. Add CrewAssignment departure_id, composite FK to TripExecution, source planned link/composite FK, ACTIVE/REMOVED state, removal metadata, version, and unique constraints.
4. Add CrewRole lookup table and FK from planned/actual assignment role codes.
5. Add composite unique targets/FKs to prove source planned row belongs to the same Departure/CrewProfile/role.
6. Add DB trigger functions for overlap validation and CrewProfile status changes; deploy trigger and application lock protocol together.
7. Add required extensions only if a later approved design uses GiST exclusion; V1 trigger strategy does not require btree_gist.
8. Backfill: no planned assignments can be reconstructed for historic Departures from actual CrewAssignment; do not invent planned rows. Existing CrewAssignment rows are legacy actual facts; preserve them as ACTIVE unless existing audit proves removal.
9. Migration validation: no duplicate actual assignment triples, no invalid CrewProfile status, source link same Departure/crew/role, no overlapping active planned/actual assignment pairs, and all time ranges valid.
10. Rollback preserves all actual CrewAssignment rows. Planned rows can be archived/disabled only before TripExecution references them; never drop actual history.

## 10. Open gates

### PENDING NUN — operational policy
1. **Multiple roles:** apakah satu CrewProfile boleh memegang lebih dari satu role pada Departure yang sama? Baseline DB uses unique (Departure, CrewProfile, role); if not allowed, enforce unique (Departure, CrewProfile).
2. **Availability confirmation:** apakah CONFIRMED berarti Admin mengunci penugasan, atau kru harus menyatakan menerima/available? V1 has no Crew login; if crew self-confirmation is required, a separate secure channel/process must be decided.
3. **Overlap buffer:** berapa buffer sebelum/sesudah jadwal untuk perjalanan, mobilisasi, dan istirahat? Baseline 0 minutes until NUN confirms.
4. **Role catalogue:** daftar role operasional apa yang berlaku? Engineering will store controlled codes; NUN confirms role vocabulary.

### ENGINEERING — ZiroCraft
- Lock protocol, trigger query, isolation/retry behavior, and schedule-change revalidation.
- Exact planned/actual status transition authorization and audit event names.
- Accepted ZiroCraft baseline: every POST state-changing crew/role command uses Idempotency-Key; same key/same payload returns the original result, same key/different payload conflicts. PUT updates use expectedVersion.
- Exact step-up policy for ad-hoc actual crew additions follows the global sensitive-action matrix; do not invent a separate Crew login or self-service channel.

## 11. Acceptance criteria

- Planned crew can be assigned before TripExecution exists.
- CrewProfile INACTIVE/ARCHIVED cannot receive new assignment.
- Planned assignment replacement preserves old row with SUPERSEDED reason; no hard delete.
- One CrewProfile cannot have overlapping active assignments across Departures under the confirmed interval/buffer policy.
- Concurrent assignments on two Departures for the same CrewProfile serialize and exactly one conflicting assignment commits.
- Departure schedule update that creates overlap is rejected until assignments are resolved.
- Multiple-role rule follows confirmed NUN policy.
- TripExecution start copies CONFIRMED planned assignments once; retry creates no duplicate actual assignment.
- Source planned link matches same Departure/CrewProfile/role; wrong-source link rejected.
- Actual crew differing from plan requires explicit reason/audit; planned facts remain intact.
- Actual removal is soft-state REMOVED with actor/time/reason.
- TripExecution start + crew handoff is atomic; failure rolls back execution and all copies.
- DepartureHistory contains planned/actual crew facts and replacement/removal history without private phone.
- Crew assignment does not create or grant Admin Dashboard access.
- All overlap and handoff races pass PostgreSQL concurrency tests.

## 12. Design closure verdict

The separation of planned/actual facts, source linkage, overlap guard strategy, lifecycle, handoff transaction, audit/privacy, migration/backfill, API/idempotency, authorization, transaction lock ordering, schema/data dictionary, test traceability, and frontend behavior are documented and cross-linked. The documentation package is **COMPLETE**. SG-004 remains **DESIGN HOLD** until the four NUN gates in §10 are answered; it depends on SG-003's TripExecution start contract. This document does not authorize implementation.

## 13. Related documents

- [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md)
- [Operations, Crew, and Finance API Contract](../api/api-contracts-operations-finance-outbox-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Module Integration Contracts](./backend-module-integration-contracts.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Schema Gap Design Closure Workplan](./schema-gap-design-closure-workplan.md)
- [SG-004 Planned Crew Frontend Integration Specification](./sg-004-frontend-integration-specification.md)
- [SG-004 Documentation Closure Review](./sg-004-documentation-closure-review.md)
