# Kontrak API Detail V1 — Operations, Crew, Finance, Outbox, dan Audit

> **SG-003/SG-004 amendment notice (current authority):** For SG-003, PRE_TRIP DeparturePreparation endpoints, permissions, schema, readiness gate, and PRE_TRIP checklist workflow below are superseded and out of V1 scope. TripExecution start has no PRE_TRIP readiness dependency. For SG-004, planned crew lifecycle/role-catalogue/overlap/handoff routes below are superseded; V1 uses the minimal Departure-scoped crew roster described in [the controlled amendment](../implementation/sg-003-sg-004-operational-simplification-amendment.md). Existing CrewProfile privacy and execution-bound actual CrewAssignment boundaries remain. The detailed replacement API/schema shape is pending contract reconciliation; do not implement the superseded routes.


> Status: kontrak endpoint rancangan. Endpoint/permission di sini belum dianggap tersedia sampai controller, DTO, authorization, PostgreSQL integration tests dan OpenAPI ada pada main. Dokumen ini juga menandai schema gap yang harus diselesaikan sebelum Operations/Crew runtime dibangun.

## 1. Prinsip

- Operations mengelola pelaksanaan Departure; Booking dan Payment tetap menjadi source of truth untuk pemesanan dan uang.
- Manifest mengagregasi BookingParticipant per Departure. Registered, present, dan actually departed adalah fakta yang berbeda.
- Departure History adalah snapshot historis; bukan AuditEvent dan bukan Restricted Evidence Archive.
- CrewProfile adalah data kru operasional, bukan akun User/Admin.
- Finance read-only terhadap source Booking/Payment/Refund. Finance hanya menulis Expense, FinanceAdjustment, dan ReconciliationRecord.
- Outbox dan Notification berjalan sebagai workload worker; external provider dipanggil setelah source transaction commit.
- AuditEvent append-only. Restricted Evidence dan Legal Hold memakai akses terpisah, purpose-bound, dan diaudit.
- Full NIK, token, secret, evidence binary, dan PII tidak boleh masuk log atau payload Outbox.

## 2. Operations — Manifest dan attendance

### 2.1 Manifest

| Method & path | Permission | Response | Notes |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/manifest` | `operations.manifest.read` + `participant.pii.read` sesuai field | Departure summary, Booking reference, participant reference, masked/minimal participant fields, registered count, intake completeness | Admin-only; scope Departure |
| GET `/admin/operations/departures/{departureId}/attendance` | `operations.attendance.read` | registrationStatus, attendanceStatus, departureStatus, version per participant | Active manifest excludes CANCELLED/RESCHEDULED; no public access |

Manifest rules:
- Satu Departure dapat berisi banyak Booking; active manifest mengagregasi hanya Booking CONFIRMED dengan CapacityAllocation eligible. PENDING_PAYMENT/CANCELLED/EXPIRED/RELEASED tidak masuk active roster.
- Satu Booking memiliki banyak BookingParticipant records.
- Registered roster tidak sama dengan attendance dan tidak sama dengan actually departed.
- Manifest tidak menampilkan full NIK atau Restricted Evidence secara default.
- Data peserta dikumpulkan langsung pada checkout website. Booking tidak boleh dibuat dengan participant record fiktif atau placeholder untuk memenuhi jumlah; validasi kelengkapan `participants[]` dilakukan sebelum commit.

### 2.2 Attendance recording — SG-002

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| PUT `/admin/operations/departures/{departureId}/attendance/{attendanceId}` | `operations.attendance.manage` | One state axis (`attendanceStatus` or `departureStatus`), `expectedVersion` | Updated operational state; actor/time server-side |
| POST `/admin/operations/departures/{departureId}/attendance/{attendanceId}/correct` | `operations.attendance.correct` | corrected axis/value, `expectedVersion`, non-empty `reason` | Corrected operational state + AuditEvent; only before history finalization |
| POST `/admin/operations/departures/{departureId}/attendance/finalize` | `operations.departure_history.finalize` + step-up per policy | `expectedDepartureVersion`, reason | Immutable DepartureHistoryRecord revision + participant snapshots |

Attendance row has separate registrationStatus (ACTIVE/CANCELLED/RESCHEDULED), attendanceStatus (PENDING/PRESENT/ABSENT), and departureStatus (PENDING/DEPARTED/NOT_DEPARTED). Valid combinations: PENDING/PENDING; PRESENT/PENDING; PRESENT/DEPARTED; PRESENT/NOT_DEPARTED; ABSENT/NOT_DEPARTED. ABSENT atomically sets NOT_DEPARTED. DEPARTED requires PRESENT. CANCELLED/RESCHEDULED is terminal and excluded from active manifest. Same-state duplicate is idempotent; conflicting changes require correction permission, reason, expectedVersion, and AuditEvent.

**Blocking schema gap:** DepartureHistoryParticipant only stores nullable was_present/actually_departed/attendance_recorded_at as an immutable history snapshot. Add operational DepartureParticipantAttendance. Create one row per BookingParticipant only when Booking becomes CONFIRMED (not during PENDING_PAYMENT checkout), through Booking confirmation's Operations application port in the same transaction; the confirmation trigger is settled: verified selected DP payment (minimum 50%, below 100%) or verified FULL payment (100%) transitions Booking to CONFIRMED. Late-arrival and other attendance policies remain separate NUN decisions. Booking confirmation retry must not duplicate attendance rows. Booking cancellation/reschedule before check-in updates registrationStatus through the Operations port.

Before history finalization, every ACTIVE participant must have terminal attendance/departure decisions; CANCELLED/RESCHEDULED registrations are excluded from active completeness but retained in snapshot with registrationStatus. Snapshot maps status axes into was_present/actually_departed and includes registration_status_snapshot/departure_recorded_at. After finalization, attendance rows and old history revisions are immutable; corrections create a new DepartureHistoryRecord revision using `operations.departure_history.revise`.



| POST `/admin/operations/departure-history/{historyId}/revisions` | `operations.departure_history.revise` + fresh step-up | `reason`, participant correction set, `expectedRevision` | New immutable history revision; old revisions untouched |

## 3. TripExecution dan DeparturePreparation

### 3.1 TripExecution

| Method & path | Permission | Request | Response |
|---|---|---|---|
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up per policy | `Idempotency-Key`, optional `expectedPreparationVersion` when the approved mandatory-preparation policy applies, optional initial summary; server timestamp | TripExecution IN_PROGRESS; conditional SG-003 READY gate; rejects unresolved PLANNED crew rows; atomically snapshots CONFIRMED planned crew into actual CrewAssignment and marks sources ACTUALIZED |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | — | Execution state, ON_TRIP/POST_TRIP checklist, actual crew, notes |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `summary?`; server timestamp | COMPLETED |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + step-up | `reason`; server timestamp | ABORTED |

TripExecution lifecycle: IN_PROGRESS → COMPLETED atau ABORTED. Satu TripExecution per Departure. Start/complete/abort idempotent; terminal state tidak kembali aktif. If NUN approves the recommended mandatory-preparation policy, start requires a READY DeparturePreparation for every applicable Departure; if no checklist items apply, READY requires an explicit no-checklist reason. Until approval, do not enforce the recommended gate as a confirmed business rule. No client timestamp is accepted.

### 3.2 DeparturePreparation — SG-003

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/preparation` | `operations.preparation.read` | — | Preparation status/version, noChecklistReason, template hash, checklist snapshots |
| POST `/admin/operations/departures/{departureId}/preparation` | `operations.preparation.manage` | `Idempotency-Key`, `templateIds[]` (may be empty only if no applicable checklist is confirmed) | One DRAFT preparation + immutable snapshots of selected active PRE_TRIP items; one per Departure; duplicate same-key/same-payload returns original result |
| PUT `/admin/operations/departures/{departureId}/preparation/checklist/{recordId}` | `operations.preparation.manage` | `status` PENDING/COMPLETED/SKIPPED, `notes?`, `reason?`, `expectedVersion` | PENDING reopens a prior item only while parent is DRAFT and requires non-empty reason/audit; COMPLETED captures actor/time server-side; SKIPPED only for optional item and requires non-empty notes (the skip reason); every mutation increments parent version |
| POST `/admin/operations/departures/{departureId}/preparation/checklist` | `operations.preparation.manage` | `Idempotency-Key`, `sourceChecklistId`, `sourceChecklistItemId`, `expectedVersion`, `reason` | Append one new active PRE_TRIP item snapshot to a DRAFT preparation; reason/audit required; existing snapshot rows are never overwritten/deleted |
| POST `/admin/operations/departures/{departureId}/preparation/ready` | `operations.preparation.manage` | `Idempotency-Key`, `expectedVersion`, `noChecklistReason?` | READY only if all required items COMPLETED; if no snapshot items, non-empty noChecklistReason required |
| POST `/admin/operations/departures/{departureId}/preparation/reopen` | `operations.preparation.manage` | `Idempotency-Key`, `expectedVersion`, `reason` | DRAFT; only before TripExecution exists; AuditEvent required |

**Blocking schema gap:** current ChecklistRecord requires trip_execution_id and cannot persist before trip start. Add DeparturePreparation + DeparturePreparationChecklistRecord and ChecklistItem.is_active. Only PRE_TRIP templates are snapshotted into preparation; ON_TRIP/POST_TRIP remain attached to TripExecution ChecklistRecord. Required items cannot be SKIPPED; optional SKIPPED requires non-empty notes/reason. Template edits must not rewrite an existing preparation snapshot. Reopening READY requires permission/reason/audit. No fake IN_PROGRESS TripExecution is allowed.

The three unresolved policy choices remain explicit NUN gates: (1) Admin-selected templates versus all active PRE_TRIP templates, (2) whether every Departure must be READY before execution start, and (3) whether any checklist item requires photo/document evidence. Until decided, keep the affected template-selection/readiness/evidence behavior disabled behind configuration/feature gates; the engineering baseline is Admin-selected active templates, mandatory READY, and status+notes only with no evidence attachments.

Expected domain errors include PREPARATION_ALREADY_EXISTS, PREPARATION_NOT_FOUND, PREPARATION_NOT_READY, PREPARATION_VERSION_CONFLICT, PREPARATION_LOCKED_BY_EXECUTION, REQUIRED_ITEM_INCOMPLETE, NO_CHECKLIST_REASON_REQUIRED, TEMPLATE_NOT_ACTIVE_OR_PRE_TRIP, CHECKLIST_ITEM_NOT_ACTIVE, CHECKLIST_ITEM_ALREADY_SNAPSHOTTED, IDEMPOTENCY_KEY_REUSED, and DEPARTURE_NOT_STARTABLE. All POST state-changing commands with Idempotency-Key return the original result for the same key/payload and reject key reuse with a different payload. PUT item updates use expectedVersion; after a lost response the client reads canonical state rather than issuing a blind duplicate mutation. Return generic scoped not-found/forbidden responses where disclosure of Departure existence would violate authorization.

### 3.3 TripExecution checklist templates and records

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | Query scope/isActive | OperationalChecklist + ChecklistItem |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `name`, scope PRE_TRIP/ON_TRIP/POST_TRIP, `items[]` with `isActive?` (default true) | Checklist template |
| PUT `/admin/operations/checklist-templates/{id}` | `operations.checklist.manage` | Mutable template fields including item isActive; source edits do not mutate existing preparation snapshots | Updated template |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | — | ChecklistRecord snapshots |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | `status` COMPLETED/SKIPPED, `notes?` | Updated ChecklistRecord |

ChecklistRecord is only for ON_TRIP/POST_TRIP. PRE_TRIP is exclusively DeparturePreparation.

### 3.4 Operational notes

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/notes` | `operations.execution.read` | Filter category | Operational notes |
| POST `/admin/operations/departures/{departureId}/notes` | `operations.execution.manage` | `category`, `content` | Created note |

OperationalNote must be tied to TripExecution, category allowlist, and must not be used to store excessive health/PII or evidence documents.



## 4. Crew

> Planned/actual separation, overlap lock protocol, source linkage, role catalogue, and history contract: [SG-004 Design V1](../implementation/sg-004-planned-crew-assignment-design.md).

### 4.1 CrewProfile and role catalogue

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/crew` | `crew.read` | Query status/search/pagination | CrewProfile list; private phone masked/omitted |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?` | CrewProfile ACTIVE; does not create User |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | Mutable profile fields, `expectedVersion` | CrewProfile; private phone response separately permissioned |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason | INACTIVE/ARCHIVED; rejected while active planned or in-progress actual assignments exist |
| GET `/admin/operations/crew-roles` | `crew.read` | Query isActive | CrewRole code/displayName list |
| POST `/admin/operations/crew-roles` | `operations.crew.roles.manage` | `Idempotency-Key`, `code`, `displayName`, `sortOrder` | Active CrewRole; code immutable after creation |
| PUT `/admin/operations/crew-roles/{code}` | `operations.crew.roles.manage` | `displayName?`, `sortOrder?`, `isActive?`, `expectedVersion` | Updated role; code remains immutable; deactivation does not rewrite historical assignment |

### 4.2 Planned crew assignments (before TripExecution)

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/planned-crew-assignments` | `crew.read` | — | Departure-level plan and assignment history |
| POST `/admin/operations/departures/{departureId}/planned-crew-assignments` | `operations.crew.assign` | `crewProfileId`, `assignmentRole`, `notes?`, `Idempotency-Key` | PLANNED; CrewProfile and role must be ACTIVE; overlap checked |
| POST `/admin/operations/departures/{departureId}/planned-crew-assignments/{assignmentId}/confirm` | `operations.crew.assign` | `Idempotency-Key`, `expectedVersion` | CONFIRMED + actor/time; semantics of crew self-acceptance remains a NUN gate |
| POST `/admin/operations/departures/{departureId}/planned-crew-assignments/{assignmentId}/withdraw` | `operations.crew.assign` | `Idempotency-Key`, `expectedVersion`, `reason` | WITHDRAWN; reason/audit; releases overlap reservation |
| POST `/admin/operations/departures/{departureId}/planned-crew-assignments/{assignmentId}/cancel` | `operations.crew.assign` | `Idempotency-Key`, `expectedVersion`, `reason` | CANCELLED; reason/audit |
| POST `/admin/operations/departures/{departureId}/planned-crew-assignments/{assignmentId}/replace` | `operations.crew.assign` | `Idempotency-Key`, `newCrewProfileId`, `assignmentRole`, `expectedVersion`, `reason` | Old row SUPERSEDED + new PLANNED row atomically; no hard delete |

### 4.3 Actual crew assignments (after TripExecution start)

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/execution/crew-assignments` | `crew.read` | — | Actual CrewAssignment rows; includes ACTIVE/REMOVED and source planned link |
| POST `/admin/operations/departures/{departureId}/execution/crew-assignments` | `operations.crew.actual.manage` | `Idempotency-Key`, `crewProfileId`, `assignmentRole`, `reason`, `expectedVersion` | Ad-hoc ACTIVE actual assignment; only while TripExecution IN_PROGRESS; overlap checked |
| POST `/admin/operations/departures/{departureId}/execution/crew-assignments/{assignmentId}/remove` | `operations.crew.actual.manage` | `Idempotency-Key`, `reason`, `expectedVersion` | REMOVED actual assignment + actor/time/reason; soft state only while TripExecution IN_PROGRESS; terminal execution is immutable |

TripExecution start copies all CONFIRMED planned assignments into actual CrewAssignment rows in the same transaction as TripExecution creation. Source rows become ACTUALIZED and are linked through source_planned_assignment_id. Start is rejected while any planned row remains PLANNED; Admin must confirm or transition it to WITHDRAWN/CANCELLED/SUPERSEDED with reason. No NOT_ACTUALIZED state is added. For ad-hoc actual crew add, request `reason` is persisted to the existing `CrewAssignment.notes` field and is mandatory when source_planned_assignment_id is NULL. Retry with the same Idempotency-Key/payload returns the same TripExecution and actual crew rows.

CrewProfile lifecycle: ACTIVE, INACTIVE, ARCHIVED. Only ACTIVE can receive new PLANNED/CONFIRMED or actual assignments. Crew phone is private; crew.read does not expose phonePrivate. Reading it requires crew.pii.read and assignment/Departure scope. CrewProfile does not create User/Admin login or Dashboard access.

**Overlap enforcement:** API pre-check improves error messages, but PostgreSQL trigger + CrewProfile row-lock protocol is authoritative across planned/actual tables and Departure schedule changes. Conflict returns 409 `CREW_SCHEDULE_CONFLICT`. The same crew may have multiple roles on one Departure only if the confirmed NUN policy allows it. All POST state-changing crew/role commands require Idempotency-Key; same key/same payload returns original result, same key/different payload returns 409. PUT updates to CrewProfile/CrewRole require the resource's expectedVersion; stale versions return 409 and clients refresh canonical state before explicit resubmission.

## 5. Departure History

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/history` | `operations.departure_history.read` | — | Immutable history revisions |
| GET `/admin/operations/departure-history/{historyId}` | `operations.departure_history.read` | — | Snapshot + participant roster |
| POST `/admin/operations/departures/{departureId}/history/finalize` | `operations.departure_history.finalize` + step-up | `expectedUpdatedAt`, reason | New immutable DepartureHistoryRecord revision |

History snapshot includes relevant product/mountain, schedule, Departure, guide/crew, Booking references, participant reference, attendance, actually departed and operational facts. Do not copy full NIK, payment evidence, Restricted Evidence, or unnecessary PII.

History is immutable after finalization. Correction creates a new revision with actor/reason and preserves previous revision. Participant identity link may later be nulled/anonymized while participant reference snapshot remains for historical traceability.

## 6. Finance

Finance is operational finance-lite, not full General Ledger/ERP. It does not define formal revenue recognition, accrual/cash accounting, tax filing, chart of accounts, or closing periods.

### 6.1 Overview and expenses

| Method & path | Permission | Request | Response | Rule |
|---|---|---|---|---|
| POST `/admin/finance/expenses/{expenseId}/attachment-upload-intents` | `finance.expense.attachment.upload` | File metadata | `mediaAssetId`, `uploadIntentId`, short-lived upload target, `uploadExpiresAt` | Server assigns EXPENSE_ATTACHMENT + RESTRICTED; no client purpose |
| PUT `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.upload` | `uploadIntentId` | Expense with attachment | Intent must be CLEAN, EXPENSE_ATTACHMENT, bound to this Expense, and unclaimed |
| GET `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.read` | Purpose/reason | Short-lived read-only access | Expense scope + AuditEvent; metadata read does not imply binary access |


| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/overview` | `finance.read` | Date range/filter allowlist | Booking value, recognized cash, outstanding, successful refund payout, expense totals as separate measures |
| GET `/admin/finance/expense-categories` | `finance.expense_category.read` | — | Expense categories |
| POST `/admin/finance/expense-categories` | `finance.expense_category.manage` | `code`, `name` | Category |
| PUT `/admin/finance/expense-categories/{id}` | `finance.expense_category.manage` | `name`, `isActive` | Updated category |
| GET `/admin/finance/expenses` | `finance.expense.read` | Date/category/status filters | Expense list |
| POST `/admin/finance/expenses` | `finance.expense.create` | `expenseCategoryId`, `amount`, `currency`, `occurredAt`, `description?` | RECORDED expense |
| POST `/admin/finance/expenses/{id}/void` | `finance.expense.void` + step-up per policy | `reason` | VOIDED expense + AuditEvent |

Expense attachment must be MediaAsset purpose EXPENSE_ATTACHMENT with visibility RESTRICTED, assigned by the Finance upload workflow and bound to the Expense through MediaAssetUploadIntent; create the Expense first, then upload/attach. It cannot reuse CMS/Catalog/payment/refund assets. Metadata read does not imply binary access: use `finance.expense.attachment.read` with Expense scope and audit. Amount must be positive, currency explicit, category active. VOIDED requires reason and audit; no hard delete.

### 6.2 Adjustments and reconciliation

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/adjustments` | `finance.adjustment.read` | Filters/pagination | Adjustment list |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` | `referenceType`, `referenceId`, `amount`, `currency`, `reason` | Append-only FinanceAdjustment |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` | Payment transaction/date filters | Reconciliation list |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` + step-up per policy | `paymentTransactionId`, `reconciledAmount`, `reconciledAt`, `referenceNote?` | ReconciliationRecord |

FinanceAdjustment and ReconciliationRecord are append-only. Reconciliation is tied to source PaymentTransaction and cumulative reconciled amount cannot exceed source amount. Finance never updates PaymentTransaction/Booking/Refund source rows.

### 6.3 Reports and exports

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/reports/{reportKey}` | `finance.report.read` | Date range and allowlisted filters | Report projection |
| POST `/admin/finance/reports/{reportKey}/exports` | `finance.report.export` + step-up/approval per policy | Same filters + export format | Export job/reference |

Reports are derived read models. Every metric needs a written definition; do not label Booking value as revenue or payment submission as cash received. Export access and download are audited; PII minimized.

## 7. Outbox dan Notification

### 7.1 Worker boundary

Outbox workers are workload identities, not Admin sessions. They:
1. Claim eligible OutboxMessage rows using lease/locking (e.g. `FOR UPDATE SKIP LOCKED`).
2. Process outside source transaction.
3. Call provider adapter with event/delivery idempotency.
4. Record NotificationDelivery and append-only NotificationDeliveryAttempt.
5. Set Outbox status PROCESSED, RETRY_WAIT, or DEAD_LETTER according to result.
6. Alert on poison/dead-letter and lease starvation.

Delivery semantics are at-least-once. Provider timeout after a successful send may cause retry; deduplication/idempotency must prevent duplicate effects where provider supports it.

### 7.2 Admin monitoring and template endpoints

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/integrations/outbox` | `outbox.read` | Status/event/date filters | Sanitized queue metadata |
| GET `/admin/integrations/outbox/{messageId}` | `outbox.read` | — | Event metadata and sanitized error; payload redacted |
| POST `/admin/integrations/outbox/{messageId}/replay` | `outbox.replay` + fresh MFA step-up | `reason` | Message moved DEAD_LETTER → RETRY_WAIT |
| GET `/admin/notifications/deliveries` | `notification.delivery.read` | Recipient hash/channel/status/date filters | Delivery metadata |
| GET `/admin/notifications/templates` | `notification.template.read` | Channel/status filters | Template list |
| POST `/admin/notifications/templates` | `notification.template.manage` | `code`, `channel`, `subjectTemplate?`, `bodyTemplate` | Template |
| PUT `/admin/notifications/templates/{id}` | `notification.template.manage` | Template content/active state | Updated template |

Replay does not edit payload, event identity, aggregate reference, or deduplication key. Replay is audited and only allowed for DEAD_LETTER. Do not expose raw PII payload, credentials, evidence, or provider secrets to Admin queue views.

Channels: EMAIL, WHATSAPP, SMS, IN_APP. Provider selection, sender identities, template policy and consent remain deployment/client configuration decisions.

## 8. Audit, Restricted Evidence, Legal Hold, and Retention

### 8.1 AuditEvent

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/audit-events` | `audit.read` | Filter actor/action/entity/outcome/date/requestId; pagination | Sanitized immutable events |

AuditEvent is append-only. No create/update/delete endpoint is exposed to Admin; application writes through AuditRecordPort. Audit failure on sensitive fail-closed operations rolls back the business action. Read access to AuditEvent itself is logged through separate security telemetry where supported.

### 8.2 Restricted Evidence

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/restricted-evidence/search` | `evidence.restricted.search`; `participant.pii.read` additionally for name/phone filters | Booking/participant/Departure scope + evidence type; optional participant name/phone only within authorized scope | Scoped minimal metadata only; no storage key/binary/NIK search |
| GET `/admin/restricted-evidence/{id}` | `evidence.restricted.metadata.read` | — | One evidence metadata record; PII masked by default |
| POST `/admin/restricted-evidence/{id}/access` | `evidence.restricted.file.read` + fresh MFA step-up | Purpose/reason, subject scope | Short-lived authorized file access | Access is re-authorized and audited; no permanent URL |
| POST `/admin/restricted-evidence/{id}/disclosures` | `evidence.disclose` + fresh MFA step-up | Recipient, authority/legal basis reference, scope, purpose | Disclosure audit result |

Restricted Evidence binary is encrypted in restricted storage, never public MediaAsset URL. Access is case/subject scoped and purpose-bound. Do not expose storage key or permanent URL. Verify legal authority and legal basis before disclosure; disclosure is never automatic. Admin search must be initiated from a Booking, participant, or Departure context; V1 does not provide global KTP listing, NIK search, or bulk export. Search, metadata read, and file access are separate grants. File access requires fresh step-up, explicit reason/purpose, subject scope, and an AuditEvent. Public checkout KTP uploads use the checkout-context endpoints in the Booking & Payment API contract and are claimed into RestrictedEvidenceRecord only after Booking succeeds.

### 8.3 Legal Hold and retention policy

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/legal-holds` | `legal_hold.read` | Status/subject filters | Case list |
| POST `/admin/legal-holds` | `legal_hold.manage` + step-up | `caseReference`, `reason`, `authorityReference?`, `subjects[]` | OPEN LegalHoldCase |
| POST `/admin/legal-holds/{id}/close` | `legal_hold.manage` + step-up | `reason` | CLOSED case |
| GET `/admin/data-retention-policies` | `retention_policy.read` | Category/status | Policy versions |
| POST `/admin/data-retention-policies` | `retention_policy.manage` + step-up | `dataCategory`, `retentionBasis`, `retentionDays?`, `retentionAction`, `effectiveFrom` | DRAFT policy |
| POST `/admin/data-retention-policies/{id}/approve` | `retention_policy.manage` + step-up | Approval reason | ACTIVE policy with approver |
| POST `/admin/data-retention-policies/{id}/retire` | `retention_policy.manage` + step-up | Reason/effective date | RETIRED policy |

LegalHoldCase OPEN menahan hanya subject yang ditautkan. CLOSED melepas hold setelah proses penutupan tercatat. DataRetentionPolicy ACTIVE memerlukan basis, approver, effective period, retention action dan duration sesuai kategori. Tidak ada default universal retention duration.

Retention worker harus:
- memilih records yang masa retensinya selesai dan tidak memiliki active Legal Hold;
- menghapus/menganonimkan sesuai policy dan data classification;
- memproses deletion propagation ke object storage/index/cache;
- mencatat AuditEvent tanpa menyalin PII;
- menghormati backup retention yang terpisah dan tidak menjanjikan restore data yang telah dihapus secara permanen.

## 9. Permission catalog additions

- Operations: `operations.attendance.manage`, `operations.attendance.correct`, `operations.departure_history.read`, `operations.departure_history.finalize`, `operations.departure_history.revise`, `operations.crew.assign`, `operations.crew.actual.manage`, `operations.crew.roles.manage`, `crew.manage`, `crew.read`, `crew.pii.read`.
- Finance: `finance.expense_category.read`, `finance.expense_category.manage`, `finance.expense.attachment.read`, `finance.expense.attachment.upload`.
- Outbox/Notification: `outbox.read`, `outbox.replay`, `notification.delivery.read`, `notification.template.read`, `notification.template.manage`.
- Audit/evidence/retention: `evidence.intake`, `legal_hold.read`, `legal_hold.manage`, `retention_policy.read`, `retention_policy.manage`.
- Existing `operations.manifest.read`, `operations.execution.manage`, `operations.checklist.read/manage`, `operations.crew.assign`, `finance.*`, `audit.read`, `evidence.restricted.search`, `evidence.restricted.metadata.read`, `evidence.restricted.file.read`, and `evidence.disclose` remain as defined in Authorization Matrix.

Permission codes are capabilities; NUN role mapping remains installation configuration.

## 10. Domain errors

| Error code | HTTP | When |
|---|---:|---|
| `ATTENDANCE_SCHEMA_NOT_READY` | 409 | Operational attendance table/contract belum tersedia |
| `PARTICIPANT_NOT_ON_DEPARTURE` | 404 | Participant bukan anggota Departure |
| `EXECUTION_ALREADY_TERMINAL` | 409 | TripExecution sudah COMPLETED/ABORTED |
| `CHECKLIST_REQUIRED_INCOMPLETE` | 409 | Required checklist belum selesai |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile tidak ACTIVE atau assignment scope invalid |
| `CREW_ROLE_INACTIVE` | 422 | CrewRole tidak aktif atau tidak valid |
| `CREW_SCHEDULE_CONFLICT` | 409 | Planned/actual crew interval overlap after lock/revalidation |
| `CREW_ASSIGNMENT_ALREADY_EXISTS` | 409 | Unique Departure/CrewProfile/role assignment already exists |
| `CREW_ASSIGNMENT_VERSION_CONFLICT` | 409 | expectedVersion stale |
| `CREW_ASSIGNMENT_NOT_MUTABLE` | 409 | Planned/actual assignment terminal or TripExecution terminal |
| `CREW_SOURCE_ASSIGNMENT_MISMATCH` | 422 | Planned source does not match Departure/CrewProfile/role |
| `UNRESOLVED_PLANNED_CREW` | 409 | PLANNED rows remain when TripExecution start is requested |
| `CREW_HAS_ACTIVE_ASSIGNMENTS` | 409 | CrewProfile deactivation blocked by active planned/actual assignment |
| `IDEMPOTENCY_KEY_REUSED` | 409 | Same key used with different request payload |
| `HISTORY_ALREADY_FINALIZED` | 409 | History revision sudah immutable |
| `FINANCE_SOURCE_CEILING_EXCEEDED` | 409 | Reconciliation melampaui PaymentTransaction |
| `OUTBOX_NOT_REPLAYABLE` | 409 | Outbox status bukan DEAD_LETTER |
| `LEGAL_HOLD_ACTIVE` | 409 | Record masih ditahan active legal hold |
| `RETENTION_POLICY_NOT_APPROVED` | 409 | Policy belum ACTIVE/approved |

## 11. Blocking gaps sebelum Operations/Crew/Finance/Outbox production use

1. Tambahkan operational attendance record terpisah dari DepartureHistoryParticipant snapshot.
2. Rancang pre-trip checklist parent/records sebelum TripExecution IN_PROGRESS.
3. Rancang planned Departure-level CrewAssignment sebelum TripExecution dimulai.
4. Tetapkan model dan provider adapter untuk Restricted Evidence encrypted storage.
5. Implementasikan retention/Legal Hold worker dan deletion propagation.
6. Definisikan operational alerting/ownership untuk Outbox dead-letter, retry exhaustion, provider outage, dan queue lag.
7. Tetapkan provider email/WhatsApp/SMS, sender identity, template and consent policy.
8. Tetapkan Finance metric definitions dan export policy; jangan mengasumsikan accounting formal.


Schema proposals and blockers for live attendance, PRE_TRIP checklist, and planned crew assignment are consolidated in [Blueprint Resolusi Schema Gaps V1](../implementation/schema-gap-resolution-blueprint.md), SG-002 through SG-004.
