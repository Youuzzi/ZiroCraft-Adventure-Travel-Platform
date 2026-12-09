# Kontrak API Detail V1 — Operations, Crew, Finance, Outbox, dan Audit

> V1 Operations scope: participant manifest, TripExecution, ON_TRIP/POST_TRIP checklists, simple Departure crew roster, Departure History, Finance, Outbox, and Audit. Participant attendance confirmation and PRE_TRIP coordination remain NUN operating responsibilities.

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

## 2. Operations — Participant Manifest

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
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up per policy | `Idempotency-Key`, optional initial summary; server timestamp | TripExecution IN_PROGRESS; no PRE_TRIP readiness gate and no planned-crew handoff |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | — | Execution state, ON_TRIP/POST_TRIP checklist, actual crew, notes |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `summary?`; server timestamp | COMPLETED |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + step-up | `reason`; server timestamp | ABORTED |

Lifecycle TripExecution: IN_PROGRESS → COMPLETED atau ABORTED. Satu TripExecution untuk setiap Departure. Start/complete/abort bersifat idempotent; state terminal tidak dapat kembali menjadi aktif. Timestamp dari client tidak diterima. Memulai eksekusi tidak terhalang oleh tidak adanya checklist/readiness PRE_TRIP atau roster kru yang kosong/belum dikonfirmasi.

### 3.2 Execution checklist templates and records

ChecklistRecord hanya digunakan untuk ON_TRIP/POST_TRIP. Panduan packing peserta PRE_TRIP merupakan konten editorial CMS; V1 tidak memiliki pemilihan template checklist PRE_TRIP atau aggregate DeparturePreparation.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | Query scope/isActive | OperationalChecklist + ChecklistItem (hanya ON_TRIP/POST_TRIP untuk penggunaan V1) |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `name`, scope ON_TRIP/POST_TRIP, `items[]` | Checklist template |
| PUT `/admin/operations/checklist-templates/{id}` | `operations.checklist.manage` | Mutable template fields | Updated template |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | — | ChecklistRecord snapshots |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | `status` COMPLETED/SKIPPED, `notes?` | Updated ChecklistRecord |

### 3.3 Operational notes

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/notes` | `operations.execution.read` | Filter category | Operational notes |
| POST `/admin/operations/departures/{departureId}/notes` | `operations.execution.manage` | `category`, `content` | Created note |

OperationalNote harus terikat pada TripExecution, menggunakan category allowlist, dan tidak boleh digunakan untuk menyimpan data kesehatan/PII berlebihan atau dokumen bukti.

## 4. Crew

### 4.1 CrewProfile

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/crew` | `crew.read` | Query status/search/pagination | CrewProfile list; private phone masked/omitted |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?` | CrewProfile ACTIVE; does not create User |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | Mutable profile fields, `expectedVersion` | CrewProfile; private phone response separately permissioned |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason | INACTIVE/ARCHIVED, subject to existing execution-assignment integrity |

### 4.2 Roster kru Departure — SG-004

Admin Dashboard mencatat roster saat ini untuk setiap Departure. Konfirmasi kru, ketersediaan, koordinasi pengganti, dan komunikasi tetap dilakukan di luar sistem melalui WhatsApp/telepon. Roster ini bukan workflow penerimaan penugasan kru atau perubahan dari rencana menjadi penugasan aktual.

| Method & path | Permission | Request | Response / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/crew-roster` | scoped crew roster read | — | Current Departure roster; public CrewProfile fields only |
| POST `/admin/operations/departures/{departureId}/crew-roster` | scoped crew roster manage | `crewProfileId`, `roleLabel`, `notes?`, `Idempotency-Key` | Roster entry; CrewProfile must be ACTIVE |
| PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | scoped crew roster manage | `crewProfileId?`, `roleLabel?`, `notes?`, `expectedVersion` | Updated current roster entry |
| DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | scoped crew roster manage | — | Removes current roster entry; AuditEvent required |

Label peran berupa teks yang dapat diedit sambil menunggu konfirmasi kosakata operasional NUN. Tidak diperlukan katalog CrewRole tetap, status konfirmasi kru, validasi multi-role, overlap/buffer engine lintas Departure, atau handoff ke TripExecution. Lihat [Spesifikasi Roster Kru Departure Minimal](../implementation/sg-004-minimal-departure-crew-roster-specification.md).

### 4.3 Actual crew during execution

Jika partisipasi kru aktual dicatat selama TripExecution berstatus IN_PROGRESS, record tersebut tetap menjadi fakta eksekusi terpisah dan tidak disalin otomatis dari roster Departure. Permission dan lifecycle kru aktual yang sudah ada hanya berlaku pada bagian yang memang dipertahankan dan diimplementasikan secara terpisah. SG-004 V1 tidak memperkenalkan planned source link atau transisi ACTUALIZED.

## 5. Departure History

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/history` | `operations.departure_history.read` | — | Immutable history revisions |
| GET `/admin/operations/departure-history/{historyId}` | `operations.departure_history.read` | — | Snapshot + participant roster |
| POST `/admin/operations/departures/{departureId}/history/finalize` | `operations.departure_history.finalize` + step-up | `expectedUpdatedAt`, reason | New immutable DepartureHistoryRecord revision |

History snapshot mencakup produk/gunung terkait, jadwal, Departure, Meeting Point, itinerary, kru, referensi Booking, dan referensi peserta terdaftar. Snapshot ini bukan catatan kehadiran fisik atau verifikasi keberangkatan aktual. Jangan menyalin NIK lengkap, bukti pembayaran, Restricted Evidence, atau PII yang tidak diperlukan.

History bersifat immutable setelah finalisasi. Koreksi membuat revision baru beserta aktor/alasan dan mempertahankan revision sebelumnya. Tautan identitas peserta dapat di-null-kan/dianonimkan di kemudian hari, sementara snapshot referensi peserta tetap dipertahankan untuk keterlacakan historis.

## 6. Finance

Finance merupakan pencatatan keuangan operasional sederhana (finance-lite), bukan General Ledger/ERP penuh. Modul ini tidak mendefinisikan pengakuan pendapatan formal, akuntansi akrual/kas, pelaporan pajak, chart of accounts, atau penutupan periode.

### 6.1 Overview and expenses

| Method & path | Permission | Request | Response | Rule |
|---|---|---|---|---|
| POST `/admin/finance/expenses/{expenseId}/attachment-upload-intents` | `finance.expense.attachment.upload` | File metadata | `mediaAssetId`, `uploadIntentId`, short-lived upload target, `uploadExpiresAt` | Server assigns EXPENSE_ATTACHMENT + RESTRICTED; no client purpose |
| PUT `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.upload` | `uploadIntentId` | Expense dengan lampiran | Intent harus CLEAN, memiliki purpose EXPENSE_ATTACHMENT, terikat pada Expense ini, dan belum di-claim |
| GET `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.read` | Purpose/alasan | Akses baca saja berumur singkat | Cakupan Expense + AuditEvent; hak baca metadata tidak berarti akses binary |


| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/overview` | `finance.read` | Date range/filter allowlist | Booking value, recognized cash, outstanding, successful refund payout, expense totals as separate measures |
| GET `/admin/finance/expense-categories` | `finance.expense_category.read` | — | Expense categories |
| POST `/admin/finance/expense-categories` | `finance.expense_category.manage` | `code`, `name` | Category |
| PUT `/admin/finance/expense-categories/{id}` | `finance.expense_category.manage` | `name`, `isActive` | Updated category |
| GET `/admin/finance/expenses` | `finance.expense.read` | Date/category/status filters | Expense list |
| POST `/admin/finance/expenses` | `finance.expense.create` | `expenseCategoryId`, `amount`, `currency`, `occurredAt`, `description?` | RECORDED expense |
| POST `/admin/finance/expenses/{id}/void` | `finance.expense.void` + step-up per policy | `reason` | VOIDED expense + AuditEvent |

Lampiran Expense harus berupa MediaAsset dengan purpose EXPENSE_ATTACHMENT dan visibility RESTRICTED, ditetapkan oleh alur unggah Finance serta diikat ke Expense melalui MediaAssetUploadIntent; buat Expense terlebih dahulu, lalu unggah/pasang lampiran. Asset CMS/Catalog/payment/refund tidak dapat digunakan ulang. Hak baca metadata tidak berarti akses binary: gunakan `finance.expense.attachment.read` dengan cakupan Expense dan audit. Nominal harus positif, currency harus eksplisit, dan kategori harus aktif. VOIDED memerlukan alasan dan audit; tidak ada hard delete.

### 6.2 Adjustments and reconciliation

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/adjustments` | `finance.adjustment.read` | Filters/pagination | Adjustment list |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` | `referenceType`, `referenceId`, `amount`, `currency`, `reason` | Append-only FinanceAdjustment |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` | Payment transaction/date filters | Reconciliation list |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` + step-up per policy | `paymentTransactionId`, `reconciledAmount`, `reconciledAt`, `referenceNote?` | ReconciliationRecord |

FinanceAdjustment dan ReconciliationRecord bersifat append-only. Reconciliation terikat pada PaymentTransaction sumber dan total nominal yang direkonsiliasi tidak boleh melebihi nominal sumber. Finance tidak pernah mengubah baris sumber PaymentTransaction/Booking/Refund.

### 6.3 Reports and exports

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/finance/reports/{reportKey}` | `finance.report.read` | Date range and allowlisted filters | Report projection |
| POST `/admin/finance/reports/{reportKey}/exports` | `finance.report.export` + step-up/approval per policy | Same filters + export format | Export job/reference |

Report merupakan read model turunan. Setiap metrik harus memiliki definisi tertulis; jangan menyebut nilai Booking sebagai revenue atau payment submission sebagai uang diterima. Akses dan unduhan export diaudit; PII diminimalkan.

## 7. Outbox dan Notification

### 7.1 Worker boundary

Outbox worker menggunakan workload identity, bukan session Admin. Worker melakukan hal berikut:
1. Claim eligible OutboxMessage rows using lease/locking (e.g. `FOR UPDATE SKIP LOCKED`).
2. Process outside source transaction.
3. Call provider adapter with event/delivery idempotency.
4. Record NotificationDelivery and append-only NotificationDeliveryAttempt.
5. Set Outbox status PROCESSED, RETRY_WAIT, or DEAD_LETTER according to result.
6. Alert on poison/dead-letter and lease starvation.

Semantik pengiriman adalah at-least-once. Timeout provider setelah pengiriman berhasil dapat memicu retry; deduplication/idempotency harus mencegah efek duplikat jika provider mendukungnya.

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

Replay tidak mengubah payload, identitas event, referensi aggregate, atau deduplication key. Replay diaudit dan hanya diizinkan untuk DEAD_LETTER. Jangan mengekspos payload PII mentah, kredensial, bukti, atau rahasia provider pada tampilan antrean Admin.

Kosakata channel pada schema/API adalah EMAIL, WHATSAPP, SMS, IN_APP, tetapi allowlist ini tidak berarti semua channel aktif pada V1. Email/in-app merupakan channel otomatis awal; koordinasi WhatsApp untuk NUN dilakukan manual. Pengiriman melalui provider WhatsApp/SMS memerlukan implementasi dan konfigurasi terpisah yang disetujui.

## 8. Audit, Restricted Evidence, Legal Hold, and Retention

### 8.1 AuditEvent

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/audit-events` | `audit.read` | Filter actor/action/entity/outcome/date/requestId; pagination | Sanitized immutable events |

AuditEvent bersifat append-only. Tidak ada endpoint create/update/delete yang diekspos kepada Admin; aplikasi menulis melalui AuditRecordPort. Kegagalan audit pada operasi sensitif yang menerapkan fail-closed membatalkan aksi bisnis. Akses baca AuditEvent sendiri dicatat melalui security telemetry terpisah jika didukung.

### 8.2 Restricted Evidence

| Method & path | Permission | Request | Response |
|---|---|---|---|
| GET `/admin/restricted-evidence/search` | `evidence.restricted.search`; `participant.pii.read` juga diperlukan untuk filter nama/telepon | Cakupan Booking/peserta/Departure + jenis bukti; nama/telepon peserta opsional hanya dalam cakupan yang diizinkan | Metadata minimum sesuai cakupan; tanpa storage key/binary/pencarian NIK |
| GET `/admin/restricted-evidence/{id}` | `evidence.restricted.metadata.read` | — | One evidence metadata record; PII masked by default |
| POST `/admin/restricted-evidence/{id}/access` | `evidence.restricted.file.read` + fresh MFA step-up | Purpose/reason, subject scope | Short-lived authorized file access | Access is re-authorized and audited; no permanent URL |
| POST `/admin/restricted-evidence/{id}/disclosures` | `evidence.disclose` + fresh MFA step-up | Recipient, authority/legal basis reference, scope, purpose | Disclosure audit result |

Binary Restricted Evidence dienkripsi di restricted storage dan tidak pernah disajikan melalui URL MediaAsset publik. Akses dibatasi berdasarkan case/subject dan purpose. Jangan mengekspos storage key atau URL permanen. Verifikasi kewenangan dan dasar hukum sebelum disclosure; disclosure tidak pernah dilakukan otomatis. Pencarian Admin harus dimulai dari konteks Booking, peserta, atau Departure; V1 tidak menyediakan daftar KTP global, pencarian NIK, atau bulk export. Search, pembacaan metadata, dan akses file merupakan grant yang terpisah. Akses file memerlukan step-up terbaru, alasan/purpose eksplisit, cakupan subject, dan AuditEvent. Unggahan KTP checkout publik menggunakan endpoint checkout-context pada kontrak API Booking & Payment dan baru di-claim menjadi RestrictedEvidenceRecord setelah Booking berhasil.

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

- Finance: `finance.expense_category.read`, `finance.expense_category.manage`, `finance.expense.attachment.read`, `finance.expense.attachment.upload`.
- Outbox/Notification: `outbox.read`, `outbox.replay`, `notification.delivery.read`, `notification.template.read`, `notification.template.manage`.
- Audit/evidence/retention: `evidence.intake`, `legal_hold.read`, `legal_hold.manage`, `retention_policy.read`, `retention_policy.manage`.
- Existing `operations.manifest.read`, `operations.execution.manage`, `operations.checklist.read/manage`, `operations.crew.roster.read/manage`, `finance.*`, `audit.read`, `evidence.restricted.search`, `evidence.restricted.metadata.read`, `evidence.restricted.file.read`, and `evidence.disclose` remain as defined in Authorization Matrix.

Permission codes are capabilities; NUN role mapping remains installation configuration.

## 10. Domain errors

| Error code | HTTP | When |
|---|---:|---|
| `PARTICIPANT_NOT_ON_DEPARTURE` | 404 | Participant bukan anggota Departure |
| `EXECUTION_ALREADY_TERMINAL` | 409 | TripExecution sudah COMPLETED/ABORTED |
| `CHECKLIST_REQUIRED_INCOMPLETE` | 409 | Required checklist belum selesai |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile tidak ACTIVE atau assignment scope invalid |
| `CREW_ROSTER_ENTRY_ALREADY_EXISTS` | 409 | Duplicate current Departure/CrewProfile/role-label roster entry |
| `CREW_ROSTER_ENTRY_NOT_FOUND` | 404 | Baris roster tidak berada dalam cakupan Departure yang diizinkan |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile tidak berstatus ACTIVE untuk penugasan roster baru/perubahan |
| `IDEMPOTENCY_KEY_REUSED` | 409 | Same key used with different request payload |
| `HISTORY_ALREADY_FINALIZED` | 409 | History revision sudah immutable |
| `FINANCE_SOURCE_CEILING_EXCEEDED` | 409 | Reconciliation melampaui PaymentTransaction |
| `OUTBOX_NOT_REPLAYABLE` | 409 | Outbox status bukan DEAD_LETTER |
| `LEGAL_HOLD_ACTIVE` | 409 | Record masih ditahan active legal hold |
| `RETENTION_POLICY_NOT_APPROVED` | 409 | Policy belum ACTIVE/approved |

## 11. Blocking gaps sebelum Operations/Crew/Finance/Outbox production use

1. Implementasikan read-only participant manifest dari Booking CONFIRMED dan CapacityAllocation yang eligible; tidak ada attendance subsystem.
2. Persistensi roster kru Departure minimal ditambahkan melalui migration SG-004 pada branch kandidat PR #80; API/runtime Operations tetap menunggu tahap implementasi yang diotorisasi.
3. Tetapkan model dan provider adapter untuk Restricted Evidence encrypted storage.
4. Implementasikan retention/Legal Hold worker dan deletion propagation.
5. Definisikan operational alerting/ownership untuk Outbox dead-letter, retry exhaustion, provider outage, dan queue lag.
6. Tetapkan provider email/WhatsApp/SMS, sender identity, template and consent policy.
7. Tetapkan Finance metric definitions dan export policy; jangan mengasumsikan accounting formal.


SG-003 tidak memiliki persistensi PRE_TRIP; template checklist hanya ON_TRIP/POST_TRIP. Kontrak roster Departure sederhana SG-004 telah didokumentasikan. Migration persistensinya tersedia pada branch kandidat PR #80, tetapi belum menjadi bagian dari `main`. Lihat [Blueprint Penyelesaian Schema Gap](../implementation/schema-gap-resolution-blueprint.md).
