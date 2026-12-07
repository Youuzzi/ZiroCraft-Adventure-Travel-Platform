# SG-003 — PRE_TRIP Frontend Integration Specification

> **SUPERSEDED FOR V1 — HISTORICAL BASELINE.** Do not build the Preparation tab, checklist UI, READY/reopen actions, or PRE_TRIP evidence controls described below. Participant packing guidance is ordinary existing CMS editorial content; operational coordination is offline. Follow [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md).


> Status: Documentation specification only. Admin Dashboard implementation has not started. This document does not resolve NUN policy gates or authorize runtime work.

## 1. Scope and ownership

The PRE_TRIP interface lives inside the Admin Dashboard on the Departure detail/workspace. It is not a public website feature and is not a substitute for TripExecution.

- Operations owns DeparturePreparation and its checklist snapshots.
- Scheduling owns Departure lifecycle and material schedule/route/Meeting Point changes; it calls the Operations application port to invalidate READY or cancel a pre-start Preparation.
- TripExecution starts only through the Operations use case after the approved readiness policy is satisfied.
- Crew handoff remains the SG-004 integration contract.
- The interface never writes database tables directly and never treats a hidden/disabled button as authorization.

## 2. Information architecture

Departure detail includes a **Preparation** section/tab, separate from Manifest / Attendance (SG-002), Planned Crew (SG-004), TripExecution / ON_TRIP / POST_TRIP checklist, and Departure History.

The Preparation view displays Departure identity, schedule, itinerary/route, Meeting Point, current Preparation status/version, selected template summary/hash, checklist item counts, and the last readiness/reopen actor/time where authorized.

## 3. State presentation

| Backend state | UI treatment | Available actions |
|---|---|---|
| No Preparation | Not created; explain template selection/required policy state | Create only when actor has `operations.preparation.manage` and Departure is eligible |
| DRAFT | In progress; show required/optional completion counts | Update item, append item, mark READY |
| READY | Ready for execution; show ready actor/time and version | Reopen with reason while no TripExecution exists |
| CANCELLED | Terminal; read-only with cancellation reason | None |
| Any state after TripExecution exists | Locked/read-only; show execution reference/status | None |

READY is not a start command. The user must invoke the separate TripExecution start action. If the NUN mandatory-preparation policy is not approved, do not enable a hard start block or present the recommended policy as a confirmed NUN rule.

## 4. Template selection and snapshot creation

- Show only active `OperationalChecklist` templates with scope `PRE_TRIP`.
- Show active `ChecklistItem` rows only; display required/optional flags and item order.
- Reject wrong-scope, inactive, duplicate, foreign-installation, or selected-empty templates with a clear non-sensitive error.
- Admin explicitly selects templates under the engineering baseline; this remains a NUN gate versus applying all active PRE_TRIP templates automatically.
- If no template applies, the no-template path is available only when the approved applicability policy confirms none apply. The Preparation may be marked READY only with a non-empty no-checklist reason.
- Once created, show snapshot values, not live master template labels/flags. Template edits/deactivation must not change an existing Preparation.

## 5. Checklist interaction

Each row shows immutable snapshot label, template name, required/optional marker, current state, notes, and completion actor/time.

- `PENDING` → `COMPLETED`: capture actor/time from server; notes optional.
- `PENDING` → `SKIPPED`: only for optional items; require non-empty notes as the skip reason.
- `COMPLETED` or `SKIPPED` → `PENDING`: only while parent is DRAFT; require reason and audit. The UI must not offer item correction while parent is READY; reopen the parent first.
- Adding a requirement is append-only: reopen READY with reason, then append an active PRE_TRIP source item with reason. Never edit/delete existing snapshot rows.
- No image/file attachment control is shown in V1. Evidence per item remains a NUN policy gate and requires a separate purpose-bound evidence contract before any UI is added.
- Notes are operational checklist notes only; never enter participant NIK, KTP details, health/allergy notes, or unrelated PII.

## 6. READY and reopen

Mark READY is enabled only when every required snapshot item is COMPLETED, every optional skipped item has a non-empty reason, the client has the current parent `expectedVersion`, and (when the snapshot has zero items) a non-empty `noChecklistReason` is provided.

On success, render server-provided status/version/ready actor/time. The browser does not assign timestamps or infer READY from local checkbox state.

Reopen requires `operations.preparation.manage`, a non-empty reason, current expectedVersion, and no TripExecution row for the Departure. After reopen, status is DRAFT, the current READY marker is cleared, the last reopen metadata is shown, and an AuditEvent is recorded.

## 7. Material Departure changes and execution handoff

When a material schedule/route/itinerary/Meeting Point change invalidates READY, refresh Preparation from the API and show a notice that readiness returned to DRAFT and the checklist must be reviewed again. Preserve original snapshot rows; do not silently replace them with current template values. Do not locally mark Preparation READY or restore the prior state.

After TripExecution exists (including ABORTED), Preparation is locked and read-only. A READY Preparation does not automatically create TripExecution. Execution start is a separate operation; the mandatory READY gate remains conditional on NUN approval.

## 8. Concurrency and errors

- Every mutation sends `expectedVersion`; successful parent or child mutation increments the parent version.
- On HTTP 409/version conflict, preserve unsaved user input where safe, reload canonical server state, explain that another Admin changed the Preparation, and require explicit resubmission.
- On `PREPARATION_LOCKED_BY_EXECUTION`, switch to read-only state and refresh execution status.
- On `REQUIRED_ITEM_INCOMPLETE` or `NO_CHECKLIST_REASON_REQUIRED`, point to incomplete required items or the missing reason.
- On `TEMPLATE_NOT_ACTIVE_OR_PRE_TRIP` / `CHECKLIST_ITEM_NOT_ACTIVE`, refresh available templates/items; never silently substitute a different template.
- On 401/403/404, follow standard session/permission/resource-scope handling without disclosing whether an out-of-scope Departure exists.
- Generate one stable Idempotency-Key per user-intended POST command and retain it across network retries. Retry only POST commands that define Idempotency-Key (create, append, READY, reopen, and execution start) with the same key and payload. For PUT item updates, read canonical state after a lost response and reconcile expectedVersion; never blindly duplicate an update or create a second Preparation.

## 9. Accessibility and responsive behavior

- Checklist controls are keyboard-operable with visible focus.
- Required/optional and state are conveyed by text/icon plus color, never color alone.
- State changes announce the updated item and parent version to assistive technology.
- Confirmation dialogs for READY/reopen/cancel display the exact consequence and require explicit confirmation for irreversible transitions.
- On narrow screens, checklist item label/state/actions remain readable without horizontal table scrolling; long notes wrap safely.
- Loading, empty, conflict, locked, and error states have explicit text; avoid silent button disablement.

## 10. API mapping

- Read: `GET /admin/operations/departures/{departureId}/preparation`.
- Create: `POST /admin/operations/departures/{departureId}/preparation` with `Idempotency-Key`.
- Update/reopen item: `PUT /admin/operations/departures/{departureId}/preparation/checklist/{recordId}`.
- Append item: `POST /admin/operations/departures/{departureId}/preparation/checklist` with `Idempotency-Key`, expectedVersion, and reason.
- Mark READY: `POST /admin/operations/departures/{departureId}/preparation/ready` with `Idempotency-Key` and expectedVersion.
- Reopen: `POST /admin/operations/departures/{departureId}/preparation/reopen` with `Idempotency-Key`, expectedVersion, and reason.
- Execution start remains a separate endpoint and use case.

## 11. NUN decisions and implementation gates

The following are not frontend defaults and must not be silently assumed:
1. Admin-selected PRE_TRIP templates versus all active PRE_TRIP templates.
2. Mandatory READY for every Departure before TripExecution.
3. Whether any PRE_TRIP item requires photo/document evidence.

Until each decision is approved, the affected feature must remain gated. This specification uses the ZiroCraft engineering recommendation only to describe the proposed interaction.

## 12. Acceptance references

See [SG-003 Design V1](./sg-003-departure-preparation-design.md), [Operations API Contract](../api/api-contracts-operations-finance-outbox-v1.md), [backend testing specification](./backend-testing-specification.md) scenarios `SG003-PREP-001..019`, [transaction specifications](../domain/transaction-specifications.md), and [authorization matrix](./backend-authorization-matrix.md).
