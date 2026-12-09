# Kontrak API Detail V1 — Operations, Kru, Finance, Outbox, dan Audit

> **Cakupan Operations V1:** manifest peserta, TripExecution, checklist ON_TRIP/POST_TRIP, roster kru Departure sederhana, Departure History, Finance, Outbox, dan Audit. Konfirmasi kehadiran peserta serta koordinasi PRE_TRIP tetap menjadi tanggung jawab operasional NUN di luar Core.

> Status: kontrak endpoint rancangan. Endpoint/permission di sini belum dianggap tersedia sampai controller, DTO, authorization, PostgreSQL integration tests dan OpenAPI ada pada main. Dokumen ini juga menandai schema gap yang harus diselesaikan sebelum Operations/Crew runtime dibangun.

## 1. Prinsip

- Operations mengelola pelaksanaan Departure; Booking dan Payment tetap menjadi source of truth untuk pemesanan dan uang.
- Manifest mengagregasi BookingParticipant per Departure. Manifest hanya menyatakan peserta yang terdaftar melalui Booking CONFIRMED.
- Departure History adalah snapshot historis; bukan AuditEvent dan bukan Restricted Evidence Archive.
- CrewProfile adalah data kru operasional, bukan akun User/Admin.
- Finance read-only terhadap source Booking/Payment/Refund. Finance hanya menulis Expense, FinanceAdjustment, dan ReconciliationRecord.
- Outbox dan Notification berjalan sebagai workload worker; external provider dipanggil setelah source transaction commit.
- AuditEvent append-only. Restricted Evidence dan Legal Hold memakai akses terpisah, purpose-bound, dan diaudit.
- Full NIK, token, secret, evidence binary, dan PII tidak boleh masuk log atau payload Outbox.

## 2. Operations — Manifest Peserta

### 2.1 Manifest

| Method / endpoint | Permission | Request | Response / rules |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/manifest` | `operations.manifest.read` + `participant.pii.read` sesuai field | Departure scope | Departure summary, Booking reference, participant reference, masked/minimal participant fields, registered count, intake completeness |

Manifest rules:
- Manifest mengagregasi peserta dari Booking `CONFIRMED` pada Departure terkait dan CapacityAllocation yang masih eligible.
- Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, atau allocation `RELEASED` tidak masuk manifest aktif.
- Manifest adalah daftar peserta terdaftar, bukan absensi atau bukti kehadiran fisik.
- Core V1 tidak menyediakan check-in, hadir/tidak hadir, actual-departure status, QR/GPS attendance, atau attendance correction.
- Konfirmasi kehadiran, pengingat, keterlambatan, dan koordinasi peserta dilakukan NUN secara personal melalui kanal operasional seperti WhatsApp.
- Manifest tidak menampilkan full NIK atau Restricted Evidence secara default.


## 3. TripExecution dan checklist eksekusi

### 3.1 TripExecution

| Method & path | Permission | Request | Response |
|---|---|---|---|
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up sesuai kebijakan | `Idempotency-Key`, ringkasan awal opsional; timestamp server | TripExecution IN_PROGRESS; tidak ada gerbang kesiapan PRE_TRIP atau handoff kru terencana |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | — | Execution state, ON_TRIP/POST_TRIP checklist, actual crew, notes |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `summary?`; server timestamp | COMPLETED |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + step-up | `reason`; server timestamp | ABORTED |

Lifecycle TripExecution: IN_PROGRESS → COMPLETED atau ABORTED. Satu TripExecution untuk setiap Departure. Operasi start/complete/abort bersifat idempoten; status terminal tidak dapat kembali menjadi aktif. Timestamp dari client tidak diterima. Memulai eksekusi tidak terhalang oleh ketiadaan checklist/readiness PRE_TRIP atau roster kru yang kosong/belum dikonfirmasi.

### 3.2 Template dan record checklist eksekusi

ChecklistRecord hanya digunakan untuk ON_TRIP/POST_TRIP. Panduan perlengkapan peserta PRE_TRIP merupakan konten editorial CMS; V1 tidak memiliki pemilihan template checklist PRE_TRIP atau aggregate DeparturePreparation.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | Query scope/isActive | OperationalChecklist + ChecklistItem (ON_TRIP/POST_TRIP only for V1 use) |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `name`, scope ON_TRIP/POST_TRIP, `items[]` | Checklist template |
| PUT `/admin/operations/checklist-templates/{id}` | `operations.checklist.manage` | Mutable template fields | Updated template |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | — | ChecklistRecord snapshots |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | `status` COMPLETED/SKIPPED, `notes?` | Updated ChecklistRecord |

### 3.3 Catatan operasional

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/notes` | `operations.execution.read` | Filter category | Operational notes |
| POST `/admin/operations/departures/{departureId}/notes` | `operations.execution.manage` | `category`, `content` | Created note |

OperationalNote harus terikat pada TripExecution dan kategori allowlist. Catatan ini tidak boleh digunakan untuk menyimpan data kesehatan/PII berlebihan atau dokumen bukti.

## 4. Kru

### 4.1 CrewProfile

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/crew` | `crew.read` | Query status/search/pagination | CrewProfile list; private phone masked/omitted |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?` | CrewProfile ACTIVE; does not create User |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | Mutable profile fields, `expectedVersion` | CrewProfile; private phone response separately permissioned |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason | INACTIVE/ARCHIVED, subject to existing execution-assignment integrity |

### 4.2 Roster kru Departure — SG-004

Admin Dashboard mencatat roster kru saat ini untuk setiap Departure. Konfirmasi, ketersediaan, koordinasi penggantian, dan komunikasi kru tetap dilakukan secara offline melalui WhatsApp/telepon. Roster ini bukan alur penerimaan penugasan kru atau perpindahan planned-to-actual.

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/crew-roster` | scoped crew roster read | — | Current Departure roster; public CrewProfile fields only |
| POST `/admin/operations/departures/{departureId}/crew-roster` | scoped crew roster manage | `crewProfileId`, `roleLabel`, `notes?`, `Idempotency-Key` | Roster entry; CrewProfile must be ACTIVE |
| PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | scoped crew roster manage | `crewProfileId?`, `roleLabel?`, `notes?`, `expectedVersion` | Updated current roster entry |
| DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | scoped crew roster manage | — | Removes current roster entry; AuditEvent required |

Label peran merupakan teks bebas yang dapat diedit; NUN dapat mengubah istilahnya sendiri melalui Admin tanpa perlu menetapkan katalog baku. Tidak diperlukan katalog CrewRole tetap, status konfirmasi kru, validasi multi-peran, mesin overlap/buffer lintas Departure, atau handoff ke TripExecution. Lihat [Spesifikasi Roster Kru Departure Sederhana](../implementation/sg-004-minimal-departure-crew-roster-specification.md).

### 4.3 Kru aktual selama eksekusi

Jika partisipasi kru aktual dicatat selama TripExecution berstatus IN_PROGRESS, catatan tersebut tetap menjadi fakta eksekusi yang terpisah dan tidak disalin otomatis dari roster Departure. Permission dan lifecycle kru aktual yang sudah ada hanya berlaku jika dipertahankan dan diimplementasikan secara terpisah. SG-004 V1 tidak menambahkan tautan sumber planned atau transisi ACTUALIZED.

## 5. Riwayat Departure

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/history` | `operations.departure_history.read` | — | Immutable history revisions |
| GET `/admin/operations/departure-history/{historyId}` | `operations.departure_history.read` | — | Snapshot + participant roster |
| POST `/admin/operations/departures/{departureId}/history/finalize` | `operations.departure_history.finalize` + step-up | `expectedUpdatedAt`, reason | New immutable DepartureHistoryRecord revision |

Snapshot riwayat mencakup produk/gunung terkait, jadwal, Departure, Meeting Point, itinerary, kru, referensi Booking, dan referensi peserta terdaftar. Snapshot ini tidak merepresentasikan kehadiran fisik atau verifikasi keberangkatan aktual. Jangan menyalin NIK lengkap, bukti pembayaran, Restricted Evidence, atau PII yang tidak diperlukan.

Riwayat tidak dapat diubah setelah finalisasi. Koreksi membuat revision baru dengan actor/alasan dan mempertahankan revision sebelumnya. Tautan identitas peserta dapat di-null/anonymize di kemudian hari, sementara snapshot referensi peserta tetap dipertahankan untuk traceability historis.

## 6. Finance

Finance merupakan pencatatan keuangan operasional sederhana, bukan General Ledger/ERP penuh. Modul ini tidak menetapkan pengakuan pendapatan formal, akuntansi akrual/kas, pelaporan pajak, chart of accounts, atau periode tutup buku.

### 6.1 Ringkasan dan pengeluaran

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

### 6.2 Penyesuaian dan rekonsiliasi

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/adjustments` | `finance.adjustment.read` | Filters/pagination | Adjustment list |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` | `referenceType`, `referenceId`, `amount`, `currency`, `reason` | Append-only FinanceAdjustment |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` | Payment transaction/date filters | Reconciliation list |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` + step-up per policy | `paymentTransactionId`, `reconciledAmount`, `reconciledAt`, `referenceNote?` | ReconciliationRecord |

FinanceAdjustment and ReconciliationRecord are append-only. Reconciliation is tied to source PaymentTransaction and cumulative reconciled amount cannot exceed source amount. Finance never updates PaymentTransaction/Booking/Refund source rows.

### 6.3 Laporan dan ekspor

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

The schema/API channel vocabulary is EMAIL, WHATSAPP, SMS, IN_APP, but this allowlist does not mean every channel is enabled in V1. Email/in-app are the initial automated channels; WhatsApp coordination is manual for NUN and WhatsApp/SMS provider delivery requires a separately approved implementation and configuration.

## 8. Audit, Restricted Evidence, Legal Hold, dan retensi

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

### 8.3 Legal Hold dan kebijakan retensi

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

## 9. Penambahan katalog permission

- Finance: `finance.expense_category.read`, `finance.expense_category.manage`, `finance.expense.attachment.read`, `finance.expense.attachment.upload`.
- Outbox/Notification: `outbox.read`, `outbox.replay`, `notification.delivery.read`, `notification.template.read`, `notification.template.manage`.
- Audit/evidence/retention: `evidence.intake`, `legal_hold.read`, `legal_hold.manage`, `retention_policy.read`, `retention_policy.manage`.
- Existing `operations.manifest.read`, `operations.execution.manage`, `operations.checklist.read/manage`, `operations.crew.roster.read/manage`, `finance.*`, `audit.read`, `evidence.restricted.search`, `evidence.restricted.metadata.read`, `evidence.restricted.file.read`, and `evidence.disclose` remain as defined in Authorization Matrix.

Permission codes are capabilities; NUN role mapping remains installation configuration.

## 10. Kesalahan domain

| Error code | HTTP | When |
|---|---:|---|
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

## 11. Kesenjangan penghambat sebelum Operations/Kru/Finance/Outbox digunakan di production

1. Implementasikan read-only participant manifest dari Booking CONFIRMED dan CapacityAllocation yang eligible; tidak ada attendance subsystem.
2. Implementasikan minimal Departure crew roster persistence per SG-004 specification when the Operations runtime is authorized.
3. Tetapkan model dan provider adapter untuk Restricted Evidence encrypted storage.
4. Implementasikan retention/Legal Hold worker dan deletion propagation.
5. Definisikan operational alerting/ownership untuk Outbox dead-letter, retry exhaustion, provider outage, dan queue lag.
6. Tetapkan provider email/WhatsApp/SMS, sender identity, template and consent policy.
7. Tetapkan Finance metric definitions dan export policy; jangan mengasumsikan accounting formal.


SG-003 has no PRE_TRIP persistence; checklist templates are ON_TRIP/POST_TRIP only. SG-004's simple Departure roster contract is documented, but its roster persistence migration remains pending. See [Schema Gap Resolution Blueprint](../implementation/schema-gap-resolution-blueprint.md).
