# Kontrak API Detail V1 — Operations, Crew, Finance, Outbox, dan Audit

> **Current SG-003/SG-004 authority:** The superseded PRE_TRIP preparation and planned-crew routes are not part of this API contract. Current V1 Operations API includes only ON_TRIP/POST_TRIP execution checklists and the minimal Departure-scoped crew roster. TripExecution start has no PRE_TRIP readiness or crew-roster confirmation dependency and performs no roster handoff. See [controlled amendment](../implementation/sg-003-sg-004-operational-simplification-amendment.md) and [minimal roster specification](../implementation/sg-004-minimal-departure-crew-roster-specification.md).
>
> **SG-002 hold:** The attendance routes and state rules in §2.2 are retained as future design material only. SG-002 is ON HOLD at the product owner's request; do not implement attendance schema, endpoints, authorization/UI, or Booking-to-Operations registration until explicitly resumed. The Booking `CONFIRMED` payment trigger remains approved, but live attendance registration is not part of the current deliverable and remains a dependency/blocker for the affected confirmation runtime path.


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

### 2.2 Attendance recording — SG-002 (FUTURE DESIGN ONLY — ON HOLD)

Do not build or extend these routes while SG-002 is held. The endpoint shapes and state axes below are not a current runtime commitment; retain them only for the future resumption review.

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| PUT `/admin/operations/departures/{departureId}/attendance/{attendanceId}` | `operations.attendance.manage` | One state axis (`attendanceStatus` or `departureStatus`), `expectedVersion` | Updated operational state; actor/time server-side |
| POST `/admin/operations/departures/{departureId}/attendance/{attendanceId}/correct` | `operations.attendance.correct` | corrected axis/value, `expectedVersion`, non-empty `reason` | Corrected operational state + AuditEvent; only before history finalization |
| POST `/admin/operations/departures/{departureId}/attendance/finalize` | `operations.departure_history.finalize` + step-up per policy | `expectedDepartureVersion`, reason | Immutable DepartureHistoryRecord revision + participant snapshots |

Attendance row has separate registrationStatus (ACTIVE/CANCELLED/RESCHEDULED), attendanceStatus (PENDING/PRESENT/ABSENT), and departureStatus (PENDING/DEPARTED/NOT_DEPARTED). Valid combinations: PENDING/PENDING; PRESENT/PENDING; PRESENT/DEPARTED; PRESENT/NOT_DEPARTED; ABSENT/NOT_DEPARTED. ABSENT atomically sets NOT_DEPARTED. DEPARTED requires PRESENT. CANCELLED/RESCHEDULED is terminal and excluded from active manifest. Same-state duplicate is idempotent; conflicting changes require correction permission, reason, expectedVersion, and AuditEvent.

**Blocking schema gap:** DepartureHistoryParticipant only stores nullable was_present/actually_departed/attendance_recorded_at as an immutable history snapshot. Add operational DepartureParticipantAttendance. Create one row per BookingParticipant only when Booking becomes CONFIRMED (not during PENDING_PAYMENT checkout), through Booking confirmation's Operations application port in the same transaction; the confirmation trigger is settled: verified selected DP payment (minimum 50%, below 100%) or verified FULL payment (100%) transitions Booking to CONFIRMED. Late-arrival and other attendance policies remain separate NUN decisions. Booking confirmation retry must not duplicate attendance rows. Booking cancellation/reschedule before check-in updates registrationStatus through the Operations port.

Before history finalization, every ACTIVE participant must have terminal attendance/departure decisions; CANCELLED/RESCHEDULED registrations are excluded from active completeness but retained in snapshot with registrationStatus. Snapshot maps status axes into was_present/actually_departed and includes registration_status_snapshot/departure_recorded_at. After finalization, attendance rows and old history revisions are immutable; corrections create a new DepartureHistoryRecord revision using `operations.departure_history.revise`.



| POST `/admin/operations/departure-history/{historyId}/revisions` | `operations.departure_history.revise` + fresh step-up | `reason`, participant correction set, `expectedRevision` | New immutable history revision; old revisions untouched |

## 3. TripExecution and execution checklists

### 3.1 TripExecution

| Method & path | Permission | Request | Response |
|---|---|---|---|
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up per policy | `Idempotency-Key`, optional initial summary; server timestamp | TripExecution IN_PROGRESS; no PRE_TRIP readiness gate and no planned-crew handoff |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | — | Execution state, ON_TRIP/POST_TRIP checklist, actual crew, notes |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `summary?`; server timestamp | COMPLETED |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + step-up | `reason`; server timestamp | ABORTED |

TripExecution lifecycle: IN_PROGRESS → COMPLETED or ABORTED. One TripExecution per Departure. Start/complete/abort are idempotent; terminal state cannot return to active. No client timestamp is accepted. Starting execution is not blocked by the absence of PRE_TRIP checklist/readiness or an empty/unconfirmed crew roster.

### 3.2 Execution checklist templates and records

ChecklistRecord is used only for ON_TRIP/POST_TRIP. PRE_TRIP participant packing guidance is editorial CMS content; there is no PRE_TRIP checklist template selection or DeparturePreparation aggregate in V1.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | Query scope/isActive | OperationalChecklist + ChecklistItem (ON_TRIP/POST_TRIP only for V1 use) |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `name`, scope ON_TRIP/POST_TRIP, `items[]` | Checklist template |
| PUT `/admin/operations/checklist-templates/{id}` | `operations.checklist.manage` | Mutable template fields | Updated template |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | — | ChecklistRecord snapshots |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | `status` COMPLETED/SKIPPED, `notes?` | Updated ChecklistRecord |

### 3.3 Operational notes

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/notes` | `operations.execution.read` | Filter category | Operational notes |
| POST `/admin/operations/departures/{departureId}/notes` | `operations.execution.manage` | `category`, `content` | Created note |

OperationalNote must be tied to TripExecution, category allowlist, and must not be used to store excessive health/PII or evidence documents.

## 4. Crew

### 4.1 CrewProfile

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/crew` | `crew.read` | Query status/search/pagination | CrewProfile list; private phone masked/omitted |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?` | CrewProfile ACTIVE; does not create User |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | Mutable profile fields, `expectedVersion` | CrewProfile; private phone response separately permissioned |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason | INACTIVE/ARCHIVED, subject to existing execution-assignment integrity |

### 4.2 Departure crew roster — SG-004

The Admin Dashboard records the current roster for each Departure. Crew confirmation, availability, replacement coordination, and communication remain offline through WhatsApp/phone. This roster is not a crew acceptance or planned-to-actual workflow.

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/crew-roster` | scoped crew roster read | — | Current Departure roster; public CrewProfile fields only |
| POST `/admin/operations/departures/{departureId}/crew-roster` | scoped crew roster manage | `crewProfileId`, `roleLabel`, `notes?`, `Idempotency-Key` | Roster entry; CrewProfile must be ACTIVE |
| PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | scoped crew roster manage | `crewProfileId?`, `roleLabel?`, `notes?`, `expectedVersion` | Updated current roster entry |
| DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | scoped crew roster manage | — | Removes current roster entry; AuditEvent required |

Role labels are editable text pending confirmation of NUN's actual vocabulary. No fixed CrewRole catalogue, crew confirmation status, multi-role validation, cross-Departure overlap/buffer engine, or TripExecution handoff is required. See [Minimal Departure Crew Roster Specification](../implementation/sg-004-minimal-departure-crew-roster-specification.md).

### 4.3 Actual crew during execution

If actual crew participation is recorded during an IN_PROGRESS TripExecution, it remains a separate execution fact and is not copied automatically from the Departure roster. Existing actual-crew permissions and lifecycle apply only where separately retained and implemented. No planned source link or ACTUALIZED transition is introduced by SG-004 V1.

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

- Operations: `operations.attendance.manage`, `operations.attendance.correct`, `operations.departure_history.read`, `operations.departure_history.finalize`, `operations.departure_history.revise`, `operations.crew.roster.read`, `operations.crew.roster.manage`, `operations.crew.actual.manage` (only if the separate execution-only workflow is retained), `crew.manage`, `crew.read`, `crew.pii.read`.
- Finance: `finance.expense_category.read`, `finance.expense_category.manage`, `finance.expense.attachment.read`, `finance.expense.attachment.upload`.
- Outbox/Notification: `outbox.read`, `outbox.replay`, `notification.delivery.read`, `notification.template.read`, `notification.template.manage`.
- Audit/evidence/retention: `evidence.intake`, `legal_hold.read`, `legal_hold.manage`, `retention_policy.read`, `retention_policy.manage`.
- Existing `operations.manifest.read`, `operations.execution.manage`, `operations.checklist.read/manage`, `operations.crew.roster.read/manage`, `finance.*`, `audit.read`, `evidence.restricted.search`, `evidence.restricted.metadata.read`, `evidence.restricted.file.read`, and `evidence.disclose` remain as defined in Authorization Matrix.

Permission codes are capabilities; NUN role mapping remains installation configuration.

## 10. Domain errors

| Error code | HTTP | When |
|---|---:|---|
| `ATTENDANCE_SCHEMA_NOT_READY` | 409 | Operational attendance table/contract belum tersedia |
| `PARTICIPANT_NOT_ON_DEPARTURE` | 404 | Participant bukan anggota Departure |
| `EXECUTION_ALREADY_TERMINAL` | 409 | TripExecution sudah COMPLETED/ABORTED |
| `CHECKLIST_REQUIRED_INCOMPLETE` | 409 | Required checklist belum selesai |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile tidak ACTIVE atau assignment scope invalid |
| `CREW_ROSTER_ENTRY_ALREADY_EXISTS` | 409 | Duplicate current Departure/CrewProfile/role-label roster entry |
| `CREW_ROSTER_ENTRY_NOT_FOUND` | 404 | Roster entry is not within the authorized Departure scope |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile is not ACTIVE for a new/changed roster assignment |
| `IDEMPOTENCY_KEY_REUSED` | 409 | Same key used with different request payload |
| `HISTORY_ALREADY_FINALIZED` | 409 | History revision sudah immutable |
| `FINANCE_SOURCE_CEILING_EXCEEDED` | 409 | Reconciliation melampaui PaymentTransaction |
| `OUTBOX_NOT_REPLAYABLE` | 409 | Outbox status bukan DEAD_LETTER |
| `LEGAL_HOLD_ACTIVE` | 409 | Record masih ditahan active legal hold |
| `RETENTION_POLICY_NOT_APPROVED` | 409 | Policy belum ACTIVE/approved |

## 11. Blocking gaps sebelum Operations/Crew/Finance/Outbox production use

1. Tambahkan operational attendance record terpisah dari DepartureHistoryParticipant snapshot (SG-002, currently on hold).
2. Implementasikan minimal Departure crew roster persistence per SG-004 specification when the Operations runtime is authorized.
3. Tetapkan model dan provider adapter untuk Restricted Evidence encrypted storage.
4. Implementasikan retention/Legal Hold worker dan deletion propagation.
5. Definisikan operational alerting/ownership untuk Outbox dead-letter, retry exhaustion, provider outage, dan queue lag.
6. Tetapkan provider email/WhatsApp/SMS, sender identity, template and consent policy.
7. Tetapkan Finance metric definitions dan export policy; jangan mengasumsikan accounting formal.


SG-002 live attendance remains a schema/runtime gap. SG-003 has no PRE_TRIP persistence; checklist templates are ON_TRIP/POST_TRIP only. SG-004's simple Departure roster contract is documented, but its roster persistence migration remains pending. See [Schema Gap Resolution Blueprint](../implementation/schema-gap-resolution-blueprint.md).
