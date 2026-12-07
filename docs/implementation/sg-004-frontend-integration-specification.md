# SG-004 — Planned/Actual Crew Frontend Integration Specification

> **SUPERSEDED FOR V1 — HISTORICAL BASELINE.** Do not build the role-catalogue management, planned/actual workflow, confirmation actions, overlap warnings, or handoff UI described below. The replacement V1 UI is only the simple Departure roster CRUD described in [Minimal Departure Crew Roster Specification](./sg-004-minimal-departure-crew-roster-specification.md). This document is retained for audit history only.


> Status: Documentation specification only. Admin Dashboard implementation has not started. This document does not resolve NUN policy gates or authorize runtime work.

## 1. Scope and ownership

Crew management is an internal Operations/Admin workflow. CrewProfile is a professional profile, not a User account; CrewRole is a controlled operational role catalogue. Neither creates credentials, User rows, RoleGrant, or Dashboard sessions.

- Operations owns CrewRole, DepartureCrewAssignment, and CrewAssignment persistence/lifecycle.
- Scheduling owns Departure intervals and calls the Operations application port for schedule changes that require crew-overlap revalidation.
- TripExecution start owns the atomic planned-to-actual handoff.
- The UI never writes database tables directly and never treats hidden controls as authorization.

## 2. Information architecture

Admin Dashboard pages:
- **Crew Directory:** CrewProfile list/create/edit/deactivate. Private phone is masked/omitted unless actor has crew.pii.read and the resource scope permits it.
- **Crew Roles:** active/inactive role-code catalogue. Code is immutable; a renamed business role uses a new code and deactivates the old code.
- **Departure Detail → Planned Crew:** assignments before TripExecution.
- **Departure Detail → Actual Crew:** assignments during TripExecution, separate from the plan.
- **Departure History:** immutable snapshot of planned and actual crew facts, replacement/removal reasons, role display-name snapshots, and CrewProfile display-name snapshots. Never show phone_private.

## 3. Planned Crew workflow

A planned assignment row shows CrewProfile display name, CrewRole code/display name, status, notes, creator/confirmation actor/time, version, and overlap state.

- Create only with an ACTIVE CrewProfile and active CrewRole; one row per Departure/CrewProfile/role baseline.
- `PLANNED` is not confirmed. Confirm, withdraw, cancel, and replace are explicit actions; terminal rows remain visible in assignment history.
- Confirm captures actor/time and expectedVersion. Whether this is Admin confirmation after offline contact or crew self-acceptance remains a NUN policy gate. Do not invent a Crew login or self-service acceptance link.
- Withdraw/cancel require a reason. Replace atomically marks the old row SUPERSEDED and creates a new PLANNED row with a reason; never delete the old row.
- Multiple roles for the same CrewProfile on one Departure and the final role vocabulary remain NUN decisions. The UI must not invent a role list or bypass the approved catalogue.
- An inactive CrewRole prevents new planned/actual assignment creation but does not invalidate an existing planned assignment or erase history.

## 4. Overlap and schedule conflicts

- Display a pre-check warning when a CrewProfile appears on another overlapping Departure, but treat the PostgreSQL trigger/row-lock result as authoritative.
- On 409 CREW_SCHEDULE_CONFLICT, preserve form input, refresh assignments/schedules, identify the conflict within the actor's authorized scope, and require a new explicit decision.
- Baseline overlap uses half-open absolute TIMESTAMPTZ intervals and 0-minute before/after buffer until NUN approves another policy.
- Material Departure schedule changes revalidate all affected planned and in-progress actual crew. A change after TripExecution exists is rejected.
- An IN_PROGRESS actual assignment reserves the CrewProfile until TripExecution becomes COMPLETED or ABORTED; an overrun must block conflicting future assignments.

## 5. TripExecution start and handoff

The start workflow shows a pre-start crew summary:
- CONFIRMED planned rows will be copied to ACTIVE actual rows and marked ACTUALIZED in the same transaction.
- Any remaining PLANNED row blocks start. Admin must confirm it or transition it to WITHDRAWN/CANCELLED/SUPERSEDED with reason; there is no NOT_ACTUALIZED state.
- Already terminal planned rows are not copied.
- The client displays server result only; it never creates local actual rows or marks source rows ACTUALIZED optimistically.
- The SG-003 READY gate blocks start only if NUN approves mandatory preparation. Until then, the UI must not present mandatory readiness as a confirmed business rule.
- Retry the start command only with the same Idempotency-Key and payload; never create a second TripExecution after a lost response.

## 6. Actual Crew workflow

Actual Crew is visible/editable only while TripExecution is IN_PROGRESS.

- Planned-to-actual rows show source planned assignment and role; the source link is read-only.
- Ad-hoc actual addition requires an ACTIVE CrewProfile, active CrewRole, operations.crew.actual.manage, a non-empty `reason`, and overlap validation. The API persists that reason in `CrewAssignment.notes`; the source planned link is null.
- Removal requires a reason and expectedVersion; it changes ACTIVE to REMOVED with actor/time/audit. No hard delete.
- COMPLETED/ABORTED TripExecution is read-only for actual crew.
- Do not allow actual rows to rewrite or delete planned history.

## 7. Crew Directory and privacy

- CrewProfile status is ACTIVE, INACTIVE, or ARCHIVED. Only ACTIVE profiles can receive new planned or ad-hoc actual assignments.
- Deactivation is blocked while PLANNED/CONFIRMED planned rows or ACTIVE assignments on IN_PROGRESS executions remain.
- Crew phone is private; crew.read does not expose phonePrivate. Access requires crew.pii.read and resource scope and must be audited.
- CrewProfile/CrewRole are not login identities and never receive dashboard sessions, passwords, OTP, or RoleGrant.
- Notes/reasons must not contain credentials, NIK/KTP, health information, or unnecessary personal data.

## 8. Concurrency, idempotency, and errors

- Every POST state-changing crew/role command uses one stable Idempotency-Key per user-intended action; retain it across retries. Same key/same payload returns the original result; same key/different payload conflicts.
- PUT mutations send expectedVersion. On 409 version conflict, refresh canonical state and require explicit resubmission.
- On CREW_SCHEDULE_CONFLICT, CREW_ASSIGNMENT_VERSION_CONFLICT, UNRESOLVED_PLANNED_CREW, or CREW_ASSIGNMENT_NOT_MUTABLE, show the exact safe next step and refresh state.
- On 401/403/404, follow standard session/permission/resource-scope behavior without disclosing out-of-scope crew or Departure records.
- The UI must never infer a successful confirmation, replacement, handoff, or removal from a network timeout.

## 9. Accessibility and responsive behavior

- All crew rows/actions are keyboard-operable with visible focus.
- Assignment status, active/inactive role, overlap conflict, and private-field masking are communicated with text/icon, not color alone.
- Confirmation/replacement/removal dialogs show the affected crew, role, Departure, and irreversible/audit consequence.
- On narrow screens, crew identity, role, status, and actions remain readable without horizontal table scrolling.
- Loading, empty, conflict, locked, permission-denied, and error states have explicit text.

## 10. API mapping

- Crew directory: GET/POST/PUT `/admin/crew`; deactivate via POST `/admin/crew/{crewProfileId}/deactivate`.
- Role catalogue: GET/POST/PUT `/admin/operations/crew-roles`.
- Planned crew: GET/POST `/admin/operations/departures/{departureId}/planned-crew-assignments`; confirm/withdraw/cancel/replace via the corresponding command routes.
- Actual crew: GET/POST `/admin/operations/departures/{departureId}/execution/crew-assignments`; remove via the corresponding command route.
- TripExecution start remains a separate operation with atomic crew handoff.

## 11. NUN decisions and implementation gates

1. Multiple roles for one CrewProfile on one Departure or one role only.
2. Crew confirmation: Admin confirmation after offline contact or a defined crew self-acceptance process.
3. Overlap buffer before/after a Departure interval; baseline is 0 minutes only until decided.
4. Exact CrewRole vocabulary and display labels.

These decisions remain open. Engineering recommendations are not NUN approval. Affected policy must be feature-gated until the client decision register is updated.

## 12. Acceptance references

See [SG-004 Design V1](./sg-004-planned-crew-assignment-design.md), [Operations API Contract](../api/api-contracts-operations-finance-outbox-v1.md), [Transaction Specifications](../domain/transaction-specifications.md), [Backend Testing Specification](./backend-testing-specification.md) scenarios `SG004-CREW-001..023`, [Data Dictionary](../domain/postgresql-data-dictionary.md), and [Authorization Matrix](./backend-authorization-matrix.md).
