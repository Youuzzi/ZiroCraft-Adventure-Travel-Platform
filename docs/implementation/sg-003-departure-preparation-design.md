# SG-003 — Departure PRE_TRIP Preparation Design V1

> **SUPERSEDED FOR V1 — HISTORICAL BASELINE.** This detailed checklist/readiness design is retained for traceability only. The current NUN operating model has no internal PRE_TRIP checklist, DeparturePreparation aggregate, readiness state, evidence workflow, or mandatory TripExecution readiness gate. Follow [SG-003/SG-004 Controlled Operational Simplification Amendment](./sg-003-sg-004-operational-simplification-amendment.md).


> Status: **DESIGN DOCUMENTATION PACKAGE COMPLETE — DESIGN HOLD FOR THREE NUN POLICY GATES.** SG-003 design, API, authorization, transaction, schema-dictionary, traceability, testing, integration, and frontend specifications are cross-linked. The three NUN decisions remain explicit gates; this does not authorize Prisma models, SQL migrations, API runtime, worker code, or production activation. Current main continues to store ChecklistRecord only under TripExecution.

## 1. Tujuan dan keputusan utama

SG-003 menyediakan persiapan Departure sebelum perjalanan benar-benar dimulai. PRE_TRIP adalah readiness workflow yang memiliki parent sendiri pada Departure; bukan TripExecution palsu dan bukan ChecklistRecord yang dibuat sebelum execution.

Keputusan desain:
- `DeparturePreparation` adalah satu aggregate untuk satu Departure.
- `DeparturePreparationChecklistRecord` menyimpan item snapshot yang dapat dikerjakan sebelum TripExecution.
- Hanya template `OperationalChecklist.scope = PRE_TRIP` yang boleh disalin ke Preparation.
- `ChecklistRecord` yang sekarang tetap dipakai untuk ON_TRIP/POST_TRIP setelah TripExecution dimulai.
- Template master bersifat mutable, tetapi perubahan template tidak mengubah snapshot Departure yang sudah dibuat.
- READY adalah fakta kesiapan, bukan perintah memulai perjalanan.
- TripExecution hanya dibuat ketika Departure benar-benar dimulai.
- Setelah TripExecution ada (termasuk jika kemudian ABORTED), preparation tidak dapat diedit/reopen; koreksi readiness setelah start tidak boleh mengubah fakta persiapan historis.

## 2. Verified physical baseline

Audit pada `packages/database/prisma/schema.prisma`, `20261205080000_initial_schema/migration.sql`, `20261205090000_integrity_constraints/migration.sql`, [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md), dan API Operations contract.

### 2.1 Existing models

- `OperationalChecklist`: `id`, `name`, `scope`, `is_active`, timestamps. Belum memiliki version number atau applicability by product/Departure.
- `ChecklistItem`: `operational_checklist_id`, `label`, `sort_order`, `is_required`. Tidak memiliki version, evidence requirement, atau active flag.
- `ChecklistRecord`: wajib `trip_execution_id`; menyimpan `checklist_name_snapshot`, `scope_snapshot`, `item_label_snapshot`, `sort_order_snapshot`, `is_required_snapshot`, status, notes, actor/time. UNIQUE `(trip_execution_id, checklist_item_id)`.
- `TripExecution`: UNIQUE per Departure; status IN_PROGRESS/COMPLETED/ABORTED; `started_at` wajib; `completed_at >= started_at`; terminal state memerlukan completed_at.
- `DepartureHistoryRecord`: revisioned immutable snapshot dengan `snapshot_data Json`; dapat dibuat tanpa TripExecution jika Departure terminal sebelum start.

### 2.2 Existing PostgreSQL constraints

Migration integrity sudah:
- CHECK `operational_checklists.scope IN ('PRE_TRIP','ON_TRIP','POST_TRIP')`.
- CHECK ChecklistRecord status PENDING/COMPLETED/SKIPPED.
- CHECK SKIPPED requires non-empty notes.
- CHECK COMPLETED requires completed_at.
- CHECK TripExecution lifecycle/timestamps.

Belum ada `DeparturePreparation` atau `DeparturePreparationChecklistRecord`, belum ada DB gate yang dapat memeriksa readiness sebelum TripExecution dibuat, dan belum ada immutable preparation lock after execution start.

## 3. Domain model proposal

### 3.1 `DeparturePreparation`

Satu row per Departure:
- `id uuid PK`
- `departure_id uuid UNIQUE NOT NULL`
- `status varchar(24) NOT NULL`: `DRAFT`, `READY`, `CANCELLED`
- `version integer NOT NULL` untuk optimistic concurrency
- `template_set_hash varchar(128) NOT NULL` — lowercase SHA-256 hex digest (64 characters) of the canonical ordered template/item snapshot; not a replacement for snapshot data
- `snapshot_captured_at timestamptz`, `snapshot_captured_by_user_id uuid`
- `no_checklist_reason text NULL` — wajib jika tidak ada item snapshot dan preparation tetap ditandai READY.
- `ready_at timestamptz NULL`, `ready_by_user_id uuid NULL`
- `reopened_at timestamptz NULL`, `reopened_by_user_id uuid NULL`, `reopen_reason text NULL`
- `cancelled_at timestamptz NULL`, `cancel_reason text NULL`
- timestamps.

Constraints:
- UNIQUE `departure_id`; FK ke Departure.
- `version > 0`.
- READY iff ready_at/ready_by_user_id terisi; jika tidak ada child item, READY juga memerlukan no_checklist_reason yang eksplisit. DRAFT tidak memiliki current ready marker; CANCELLED iff cancelled_at/cancel_reason terisi.
- CANCELLED terminal.
- Parent and child mutations use optimistic expectedVersion; every accepted parent/child mutation increments parent version and state changes are audited.
- `template_set_hash` is computed from canonical UTF-8 JSON with fixed field order (sourceChecklistId, sourceChecklistItemId, checklistNameSnapshot, scopeSnapshot, itemLabelSnapshot, sortOrderSnapshot, isRequiredSnapshot), templates ordered by UUID and items by sort_order then item UUID. Empty applicable set hashes the canonical empty array.
- Appending a new item recomputes the hash over the complete ordered snapshot set and clears no_checklist_reason; existing child snapshot rows remain unchanged.
- `reopened_*` menyimpan reopen terakhir; seluruh event reopen/ready tetap berada di AuditEvent (append-only).

### 3.1.1 ChecklistItem retirement support

Tambahkan `ChecklistItem.is_active boolean NOT NULL DEFAULT true`. OperationalChecklist.is_active mengaktifkan/menonaktifkan seluruh template; ChecklistItem.is_active mengaktifkan/menonaktifkan satu item tanpa destructive delete. Preparation baru hanya menyalin item aktif. Perubahan is_active/label/order/required setelah snapshot tidak mengubah Preparation lama. Source rows yang sudah direferensikan tetap RESTRICT-protected.

### 3.2 `DeparturePreparationChecklistRecord`

Satu row per item snapshot:
- `id uuid PK`
- `departure_preparation_id uuid NOT NULL`
- `source_checklist_id uuid NOT NULL`, `source_checklist_item_id uuid NOT NULL`
- `checklist_name_snapshot varchar(160)`, `scope_snapshot varchar(32)`
- `item_label_snapshot varchar(240)`, `sort_order_snapshot integer`, `is_required_snapshot boolean`
- `status varchar(24) NOT NULL`: `PENDING`, `COMPLETED`, `SKIPPED`
- `notes text NULL`
- `completed_by_user_id uuid NULL`, `completed_at timestamptz NULL`
- `created_at`, `updated_at`.

Constraints:
- FK parent Preparation, source Checklist, source ChecklistItem.
- Tambahkan UNIQUE target `(ChecklistItem.id, ChecklistItem.operational_checklist_id)` dan composite FK `(source_checklist_item_id, source_checklist_id)` agar pasangan template/item tidak dapat dipalsukan.
- UNIQUE `(departure_preparation_id, source_checklist_item_id)`.
- scope_snapshot must be PRE_TRIP.
- sort_order_snapshot >= 0.
- COMPLETED requires completed_by_user_id + completed_at.
- SKIPPED requires is_required_snapshot=false and non-empty notes.
- Required item cannot be SKIPPED; it must be COMPLETED before READY.
- Source template/item rows remain RESTRICT-protected; deleting/changing master data cannot erase snapshot fields.

The snapshot stores both source references for traceability and snapshot text/flags for historical truth. Template edits/deactivation do not rewrite existing records. If an additional requirement must be added to an existing preparation, it must be an explicit append operation with reopen reason/audit; existing snapshot rows are never overwritten or deleted. Appending recomputes the parent template_set_hash and clears no_checklist_reason.

## 4. Template selection and snapshot policy

The current template schema has only scope and is_active; it cannot determine product-specific applicability. Therefore the engineering baseline is:
- Admin explicitly selects one or more active PRE_TRIP templates when creating a DeparturePreparation.
- Server rejects template IDs that are inactive, wrong-scope, duplicated, or outside the installation; inactive ChecklistItem rows are not copied. A selected template must contain at least one active ChecklistItem; an empty/no-applicable preparation is represented by no selected template and a no_checklist_reason at READY, avoiding loss of selected-template provenance.
- In one transaction, lock selected active templates and their active ChecklistItems in deterministic UUID order; sort selected templates by template UUID and each template's active items by sort_order then item UUID. Snapshot template name/scope and item label/order/required flags. Compute template_set_hash using the canonical SHA-256 rule above, create parent/child records, and commit.
- Template edits after snapshot affect only future preparations.
- No free-form template fields or raw HTML are copied into checklist records.
- ON_TRIP/POST_TRIP templates are never copied into preparation.

This is preferable to silently applying every active PRE_TRIP template to every Departure because the current schema has no product/package/applicability mapping. Whether Admin selection is the intended NUN operating policy remains a NUN gate in §10.

## 5. Lifecycle and state machine

### 5.1 Preparation

| Current | Event | Next | Rule |
|---|---|---|---|
| absent | Create + snapshot templates | DRAFT | Departure must be eligible for preparation; one parent per Departure |
| DRAFT | Mark READY | READY | All required snapshot items COMPLETED; if no items, noChecklistReason required; expectedVersion matches |
| READY | Reopen | DRAFT | operations.preparation.manage + non-empty reason + AuditEvent; only before TripExecution exists |
| DRAFT/READY | Departure cancelled | CANCELLED | System/operator transaction; reason and audit |
| CANCELLED | Any mutation | unchanged | Terminal |
| DRAFT/READY | TripExecution starts | unchanged but locked | Preparation becomes read-only after start |
| locked after execution | Any edit/reopen | rejected | No preparation mutation after start, including after ABORTED |

READY does not automatically start TripExecution. TripExecution start is a separate operator action and transaction.

### 5.2 Checklist item

| Current | Event | Next | Rule |
|---|---|---|---|
| PENDING | Complete | COMPLETED | Actor/time captured server-side; notes optional |
| PENDING | Skip | SKIPPED | Only if optional; non-empty notes carry the skip reason |
| COMPLETED | Correct/reopen item | PENDING | Preparation must be DRAFT; reason/audit; preserve change history in AuditEvent |
| SKIPPED | Reopen item | PENDING | Preparation must be DRAFT; reason/audit |
| Any | Edit after TripExecution exists | unchanged | Reject |

A READY transition is rejected if any `is_required_snapshot=true` row is not COMPLETED. Optional items may remain PENDING or become SKIPPED with non-empty notes as the skip reason. Optional SKIPPED is not interpreted as completion of a required task.

## 6. Departure and TripExecution integration

### 6.1 Readiness gate on execution start

If NUN approves the recommended mandatory-preparation policy, the TripExecution start use case requires a READY DeparturePreparation for every applicable Departure, including an explicit no-checklist acknowledgement when no items apply. Until approval, this remains a design recommendation and must not be enforced as a confirmed business rule. When the gate is active, the use case must:
1. Lock Departure first, following the existing Scheduling/Operations lock order.
2. Validate Departure is in a startable status and has no existing TripExecution.
3. Lock DeparturePreparation (if required by the applicable template policy).
4. When the mandatory-preparation gate is active, validate Preparation READY, expected version, all required rows COMPLETED, no cancelled state, and no-checklist reason when child count is zero. When the gate is not approved, do not block start solely because Preparation is absent or not READY.
5. Create TripExecution IN_PROGRESS with server timestamp; do not trust client startedAt.
6. No redundant locked_at field is required. The application and DB trigger/constraint-trigger check whether a TripExecution row exists for the Departure; once it exists, all Preparation parent/child INSERT/UPDATE/DELETE operations are rejected, including after ABORTED.
7. Continue SG-004 planned crew snapshot handoff in the same transaction once that design is closed.
8. Write AuditEvent and OutboxMessage; commit.

A DB trigger/constraint-trigger on Preparation and its child records must reject INSERT/UPDATE/DELETE when a TripExecution exists for the Departure. The application check provides a clear domain error; DB guard closes direct-write/concurrency gaps.

### 6.2 Material Departure changes

Before TripExecution start, material changes to Departure schedule/route (starts_at, ends_at, selected itinerary, or Meeting Point assignment) invalidate READY and return Preparation to DRAFT with system actor/reason and audit. The required items remain snapshot records and must be revalidated/recompleted as appropriate. Non-material display edits do not reopen readiness.

If Departure is cancelled, preparation becomes CANCELLED. A rescheduled trip is represented by a new Departure and receives a new Preparation; do not repurpose the old Departure preparation.

### 6.3 Departure History

When DepartureHistoryRecord is finalized, `snapshot_data` includes:
- Preparation status and version.
- Template set hash and snapshot captured timestamp.
- Per-item snapshot label/scope/required/status and completion actor/time (no unnecessary personal data).
- Whether preparation reached READY before execution start.

History revision is immutable. Later corrections create a new DepartureHistoryRecord revision; never update a previous snapshot. Do not copy participant PII, medical notes, or evidence documents into preparation/history.

## 7. Permissions, audit, and privacy

- `operations.preparation.read`: Departure-scoped read; no global list without scope.
- `operations.preparation.manage`: create preparation, complete/skip items, mark READY, reopen, append new item snapshot.
- Reopen READY requires non-empty reason and audit; READY/REOPENED/CANCELLED transitions record actor/time/version.
- Checklist notes are operational notes, not a place for NIK, KTP, health details, or unrelated PII.
- No photo/file evidence attachment is included in this V1 design. If NUN requires proof per checklist item, it must use a separate purpose-bound evidence contract and not generic CMS MediaAsset.
- Template management remains `operations.checklist.manage`; editing a template never changes existing DeparturePreparation snapshots.

## 8. Concurrency and failure handling

- Unique DeparturePreparation.departure_id prevents duplicate preparation.
- Create operation is idempotent by Departure + idempotency key; concurrent create returns the same Preparation or a conflict if template selection differs.
- Completion/reopen/ready use expectedVersion; stale clients receive 409 and reload.
- Snapshot creation locks selected template and item rows; concurrent template edit is serialized or the create captures one consistent committed template version.
- Two simultaneous READY operations: one commits; the other returns the same READY result or version conflict.
- Execution start races with preparation update/reopen: both lock Departure then Preparation; exactly one valid order commits. Once TripExecution exists, later preparation mutation fails.
- If readiness check fails, no TripExecution is created.
- If TripExecution creation or audit/outbox critical write fails, transaction rolls back and preparation remains READY/unlocked.
- Departure cancellation and execution start serialize on Departure lock; terminal cancellation prevents execution start.
- Material Departure schedule change and READY operation serialize on Departure then Preparation; schedule change invalidates readiness.
- Template update after snapshot does not alter current preparation. New template items require explicit append/reopen workflow or apply only to future preparations.

## 9. Migration and compatibility plan

No Prisma/SQL change is authorized by this design. Before implementation:
1. Re-read current schema and all migrations; confirm no parallel table/model was added on main.
2. Add `departure_preparations` and `departure_preparation_checklist_records` in one migration after typed FKs/indexes are designed.
3. Existing PRE_TRIP templates remain master records. No historical TripExecution ChecklistRecord is moved to Preparation.
4. Existing `checklist_records` remains ON_TRIP/POST_TRIP only for new runtime; any old PRE_TRIP ChecklistRecord attached to TripExecution must be inventoried and retained as historical execution data, not silently moved.
5. Add DB constraints for status/time/required skip/snapshot scope and DB lock guard after TripExecution start.
6. Add partial/unique indexes and FK rules; use SQL migration for trigger/constraint trigger.
7. Data backfill: do not create fake Preparation rows for old Departures unless a valid snapshot can be reconstructed from audit/source. Historical readiness unknown remains unknown; do not mark READY.
8. Migration verification: one Preparation per Departure; every child has matching parent/source template item; no non-PRE_TRIP scope; required skip count zero; no mutation after execution start; history snapshot counts match.
9. Rollback preserves existing ChecklistRecord/TripExecution/DepartureHistory. New preparation rows can be archived only before any execution/history depends on them.

## 10. Open gates and non-decisions

### PENDING NUN — operational policy
1. **Template applicability:** apakah Admin memilih template PRE_TRIP yang berlaku untuk setiap Departure (rekomendasi teknis V1), atau seluruh template PRE_TRIP aktif otomatis berlaku ke semua Departure?
2. **Preparation mandatory:** rekomendasi engineering adalah setiap Departure wajib memiliki Preparation READY sebelum TripExecution. Jika tidak ada item applicable, Admin harus memberi no-checklist acknowledgement + reason. NUN perlu mengonfirmasi apakah kebijakan ini berlaku untuk semua trip.
3. **Evidence per item:** apakah ada item PRE_TRIP yang wajib menyertakan foto/dokumen bukti? Rekomendasi V1: checklist hanya status + notes; evidence memerlukan kontrak storage/retention terpisah.

### ENGINEERING — ZiroCraft
- Exact DB trigger strategy for no edits after TripExecution start.
- Exact material Departure field list that invalidates READY.
- Optimistic versioning and append-only audit mapping.
- PostgreSQL concurrency/migration test implementation.
- API error mapping and idempotency retention.

## 11. Acceptance criteria

- Cannot create more than one Preparation per Departure.
- Only active PRE_TRIP templates can be snapshotted; ON_TRIP/POST_TRIP rejected.
- Template edit/deactivation after snapshot does not mutate preparation records.
- Every item snapshot stores template name/scope, label/order/required and source IDs.
- Required item cannot be SKIPPED; optional SKIPPED requires non-empty notes as the skip reason.
- READY rejected when any required item is not COMPLETED.
- Optional PENDING/SKIPPED does not block READY.
- READY requires expectedVersion; stale update returns conflict.
- Reopen READY requires permission + reason + AuditEvent and only before TripExecution.
- No preparation/checklist update after TripExecution exists, including ABORTED.
- If NUN approves mandatory preparation, TripExecution start is rejected when Preparation is missing or not READY; no fake TripExecution row is created. Empty applicable preparation requires an explicit no-checklist reason.
- Schedule/route/Meeting Point material change invalidates READY.
- Departure cancellation makes Preparation terminal CANCELLED.
- History snapshot records preparation state and item snapshots; old history revisions remain immutable.
- SQL rollback on start failure leaves Preparation READY and no partial TripExecution.
- All lock-order/concurrency scenarios pass real PostgreSQL tests.

## 12. Design closure verdict

The core domain model, snapshot semantics, required/optional rules, readiness gate, execution handoff, audit/privacy, concurrency, migration/backfill, API semantics, authorization, transaction lock order, data dictionary/logical schema, test traceability, module integration, frontend behavior, and readiness gates are documented and cross-linked. The documentation package is **COMPLETE**. SG-003 remains **DESIGN HOLD** until the three NUN policy gates in §10.1 are answered; the pending choices are not to be inferred from the engineering recommendations. This document does not authorize implementation.

## 13. Related documents

- [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md)
- [Operations, Crew, and Finance API Contract](../api/api-contracts-operations-finance-outbox-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Module Integration Contracts](./backend-module-integration-contracts.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Schema Gap Design Closure Workplan](./schema-gap-design-closure-workplan.md)
- [SG-003 PRE_TRIP Frontend Integration Specification](./sg-003-frontend-integration-specification.md)
- [SG-003 Documentation Closure Review](./sg-003-documentation-closure-review.md)
