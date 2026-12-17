# Kontrak API Operations, Finance, dan Outbox

> **Cakupan Operations V1:** manifest peserta, TripExecution, checklist ON_TRIP/POST_TRIP, roster kru Departure sederhana, Departure History, Finance, Outbox, dan Audit. Konfirmasi kehadiran peserta serta koordinasi PRE_TRIP tetap menjadi tanggung jawab operasional NUN di luar Core.

> Dokumen ini menetapkan kontrak API Operations, Crew, Finance, Outbox, dan Audit untuk instalasi per klien. M2E memakai installation-scoped permissions pada database terisolasi per client dengan exact Departure/entry binding; M3F memakai allowlist source context dan source existence guard.

Semua cookie-authenticated mutation wajib mengikuti synchronizer-token CSRF contract pada D8 dan acceptance D10. Origin middleware adalah kontrol tambahan dan bukan pengganti CSRF token.

## 1. Prinsip

- Semua mutasi yang pada [Kontrak API V1](./APIContracts.md) ditandai `Wajib` harus mengirim `Idempotency-Key` dengan scope operasi/resource dan hash payload kanonis. Key sama + payload sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`.
- `expectedVersion`/`expectedUpdatedAt` tetap wajib pada update yang mensyaratkannya; idempotency tidak menggantikan optimistic concurrency.
- Operations mengelola pelaksanaan Departure; Booking dan Payment tetap menjadi source of truth untuk pemesanan dan uang.
- Manifest mengagregasi BookingParticipant per Departure. Manifest hanya menyatakan peserta yang terdaftar melalui Booking CONFIRMED.
- Departure History adalah snapshot historis; bukan AuditEvent dan bukan Restricted Evidence Archive.
- CrewProfile adalah data kru operasional, bukan akun User/Admin.
- Finance read-only terhadap source Booking/Payment/PaymentException/Refund. Finance hanya menulis Expense, FinanceAdjustment, dan ReconciliationRecord; `PaymentExceptionResolution RETURN_FUNDS` finalized adalah fakta cash-out milik Payment yang dibaca Finance, bukan row yang ditulis Finance. Finance read models hanya mengembalikan agregat/field operasional yang diizinkan; akses `finance.*` tidak memberi `participant.pii.read`, `participant.identity.read_full`, atau `evidence.*`. Query/join Booking atau peserta tidak boleh menyertakan nama, kontak, NIK, identitas penuh, metadata evidence sensitif, storage key, atau binary; kebutuhan identitas harus melalui use case dan permission peserta terpisah, bukan melalui Finance.
- Outbox dan Notification berjalan sebagai workload worker; external provider dipanggil setelah source transaction commit.
- AuditEvent append-only. Restricted Evidence dan Legal Hold memakai akses terpisah, purpose-bound, dan diaudit.
- Full NIK, token, secret, evidence binary, dan PII tidak boleh masuk log atau payload Outbox.


## 2. Operations — Manifest Peserta

### 2.1 Manifest

| Metode / endpoint | Permission | Permintaan | Respons / aturan |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/manifest` | `operations.manifest.read` + `participant.pii.read` | Departure scope | Departure summary, Booking reference, participant reference, participant full name, masked participant phone (last 4 digits only), registered count, intake completeness |

Aturan manifest:
- Manifest mengagregasi hanya Booking `CONFIRMED` pada Departure terkait, CapacityAllocation `ACTIVE` yang `departure_id`-nya sama dengan `Booking.departure_id`, dan BookingParticipant berstatus `ACTIVE`.
- Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, atau allocation `RELEASED` tidak masuk manifest aktif.
- Manifest adalah daftar peserta terdaftar, bukan absensi atau bukti kehadiran fisik.
- Core V1 tidak menyediakan check-in, hadir/tidak hadir, actual-departure status, QR/GPS attendance, atau attendance correction.
- Konfirmasi kehadiran, pengingat, keterlambatan, dan koordinasi peserta dilakukan NUN secara personal melalui kanal operasional seperti WhatsApp.
- Manifest response field allowlist V1 hanya `participantReference`, `bookingReference`, `fullName`, `phoneMasked` (last 4 digits), dan non-PII intake completeness; nomor telepon mentah hanya tersedia melalui scoped participant PII use case terpisah. DOB, gender, NIK/ciphertext, registered address, hiking/SIMAKSI code, emergency-contact name/relationship/phone, health/allergy notes, dan free-text special notes tidak boleh muncul pada manifest, list projection, export operasi, atau cache manifest.
- Full NIK/identity untuk verifikasi offline tidak menjadi field manifest; gunakan use case identitas terpisah dengan `participant.identity.read_full`, fresh MFA step-up, reason, scope Booking/Participant, dan AuditEvent. Manifest tidak menampilkan Restricted Evidence.


## 3. TripExecution dan checklist eksekusi

### 3.1 TripExecution

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| POST `/admin/operations/departures/{departureId}/execution/start` | `operations.execution.manage` + step-up sesuai kebijakan | `Idempotency-Key`, ringkasan awal opsional; timestamp server | TripExecution IN_PROGRESS; tidak ada gerbang kesiapan PRE_TRIP atau handoff kru terencana |
| GET `/admin/operations/departures/{departureId}/execution` | `operations.execution.read` | — | Execution state, ON_TRIP/POST_TRIP checklist, operational notes; tidak menyajikan CrewAssignment aktual pada V1 |
| POST `/admin/operations/departures/{departureId}/execution/complete` | `operations.execution.manage` | `Idempotency-Key`, `summary?`; server timestamp | COMPLETED; Operations command orchestration updates Scheduling.Departure and Booking via command ports; BookingStatusHistory appended |
| POST `/admin/operations/departures/{departureId}/execution/abort` | `operations.execution.manage` + fresh MFA step-up | `Idempotency-Key`, `reason`; server timestamp | ABORTED; Operations calls Scheduling.AbortDeparture in same transaction; no Booking/payment side effect |

Lifecycle TripExecution: IN_PROGRESS → COMPLETED atau ABORTED. Satu TripExecution untuk setiap Departure. Start hanya diterima untuk Departure PUBLISHED dan mengunci Departure; jika operator cancellation menang lebih dahulu, start ditolak. Jika start menang lebih dahulu, pre-trip cancellation ditolak dan penghentian setelah mulai memakai abort. Operasi start/complete/abort bersifat idempoten; status terminal tidak dapat kembali menjadi aktif. Timestamp dari client tidak diterima. Memulai eksekusi tidak terhalang oleh ketiadaan checklist/readiness PRE_TRIP atau roster kru yang kosong/belum dikonfirmasi. Complete mengorkestrasi Scheduling.CompleteDeparture dan Booking.CompleteForDeparture dalam transaction context yang sama; Booking menulis BookingStatusHistory. Seluruh Booking CONFIRMED dengan allocation ACTIVE pada Departure menjadi COMPLETED. Departure History difinalisasi melalui endpoint terpisah setelah Departure terminal. Abort memanggil Scheduling.AbortDeparture tetapi tidak otomatis membuat History atau mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation; penanganan peserta dan remedy komersial setelah perjalanan sudah dimulai merupakan SOP/internal NUN di luar workflow Core; tidak ada efek otomatis pada Booking, Payment, Refund, atau CapacityAllocation.

### 3.2 Template dan record checklist eksekusi

ChecklistRecord hanya digunakan untuk ON_TRIP/POST_TRIP. Panduan perlengkapan peserta PRE_TRIP merupakan konten editorial CMS; V1 tidak memiliki pemilihan template checklist PRE_TRIP atau aggregate DeparturePreparation.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/operations/checklist-templates` | `operations.checklist.read` | Query scope/isActive | OperationalChecklist + ChecklistItem (hanya ON_TRIP/POST_TRIP untuk penggunaan V1) |
| POST `/admin/operations/checklist-templates` | `operations.checklist.manage` | `Idempotency-Key`, `name`, scope ON_TRIP/POST_TRIP, `items[]` | Checklist template |
| PUT `/admin/operations/checklist-templates/{id}` | `operations.checklist.manage` | Field template yang dapat diubah | Template yang telah diperbarui |
| GET `/admin/operations/departures/{departureId}/execution/checklists` | `operations.checklist.read` | — | ChecklistRecord snapshots |
| PUT `/admin/operations/departures/{departureId}/execution/checklists/{recordId}` | `operations.checklist.manage` | `Idempotency-Key`, `status` COMPLETED/SKIPPED, `notes?` | ChecklistRecord yang telah diperbarui |

### 3.3 Catatan operasional

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/notes` | `operations.execution.read` | Filter category | Operational notes |
| POST `/admin/operations/departures/{departureId}/notes` | `operations.execution.manage` | `category`, `content` | Catatan yang telah dibuat |

OperationalNote harus terikat pada TripExecution dan kategori allowlist. Catatan ini tidak boleh digunakan untuk menyimpan data kesehatan/PII berlebihan atau dokumen bukti.

## 4. Kru

### 4.1 CrewProfile

| Metode & path | Permission | Permintaan | Respons / invariant |
|---|---|---|---|
| GET `/admin/crew` | `crew.read` | Query status/search/pagination | CrewProfile list; private phone masked/omitted |
| GET `/admin/crew/{crewProfileId}/private-contact` | `crew.pii.read` | `departureId`, `reason` | Private phone hanya jika CrewProfile terhubung ke roster aktif pada exact Departure ID dalam installation; AuditEvent wajib; permission installation-scoped; tidak ada akses kontak massal |
| POST `/admin/crew` | `crew.manage` | `Idempotency-Key`, `fullName`, `publicBio?`, `phonePrivate?` | CrewProfile ACTIVE; tidak membuat User |
| PUT `/admin/crew/{crewProfileId}` | `crew.manage` | `Idempotency-Key`, mutable profile fields, `expectedVersion` | CrewProfile; private phone response separately permissioned |
| POST `/admin/crew/{crewProfileId}/deactivate` | `crew.manage` | `Idempotency-Key`, reason | INACTIVE/ARCHIVED hanya jika tidak ada DepartureCrewRosterEntry aktif yang masih mereferensikan profil; tidak ada cascade atau mutasi CrewAssignment |

### 4.2 Roster kru Departure — SG-004

Admin Dashboard mencatat roster kru saat ini untuk setiap Departure. Konfirmasi, ketersediaan, koordinasi penggantian, dan komunikasi kru tetap dilakukan secara offline melalui WhatsApp/telepon. Roster ini bukan alur penerimaan penugasan kru atau perpindahan planned-to-actual.

| Metode & path | Permission | Permintaan | Respons / invariant |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/crew-roster` | `operations.crew.roster.read` | — | Roster Departure saat ini; hanya field CrewProfile yang boleh ditampilkan |
| POST `/admin/operations/departures/{departureId}/crew-roster` | `operations.crew.roster.manage` | `crewProfileId`, `roleLabel`, `notes?`, `Idempotency-Key` | Entri roster; CrewProfile wajib ACTIVE |
| PUT `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `operations.crew.roster.manage` | `Idempotency-Key`, `crewProfileId?`, `roleLabel?`, `notes?`, `expectedVersion` | Entri roster aktif yang telah diperbarui |
| DELETE `/admin/operations/departures/{departureId}/crew-roster/{entryId}` | `operations.crew.roster.manage` | `Idempotency-Key` | Menghapus entri roster aktif; AuditEvent wajib dibuat |

Label peran merupakan teks bebas yang dapat diedit; NUN dapat mengubah istilahnya sendiri melalui Admin tanpa perlu menetapkan katalog baku. Tidak diperlukan katalog CrewRole tetap, status konfirmasi kru, validasi multi-peran, mesin overlap/buffer lintas Departure, atau handoff ke TripExecution. Domain/invariant berada pada D3; use case OPS-007 pada D6; UI Admin pada D7 §13A; CSRF/security pada D8; acceptance SG-004/SEC-CSRF-001 pada D10.

### 4.3 Kru aktual selama eksekusi — di luar NUN V1

NUN V1 tidak menyediakan endpoint, permission, atau persistence workflow untuk mencatat partisipasi kru aktual selama TripExecution. Model `CrewAssignment` tetap deferred: tidak digunakan, dibuat, dibaca, diubah, atau diekspos oleh runtime/API NUN V1. Tidak ada actual/planned assignment lifecycle, konfirmasi, source link, handoff dari roster, atau transisi `ACTUALIZED`.

## 5. Riwayat Departure

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/operations/departures/{departureId}/history` | `operations.departure_history.read` | — | Immutable history revisions |
| GET `/admin/operations/departure-history/{historyId}` | `operations.departure_history.read` | — | Snapshot + participant roster |
| POST `/admin/operations/departures/{departureId}/history/finalize` | `operations.departure_history.finalize` + step-up | `expectedUpdatedAt` current revision (or null for first finalize), reason, Idempotency-Key | Creates revision 1 on first finalization; creates revision N+1 for an authorized correction; never updates/deletes an existing revision |

Finalisasi adalah use case Admin terpisah dan hanya dapat dilakukan setelah Departure terminal; untuk Departure CANCELLED oleh operator, event harus CLOSED dan seluruh resolution terminal. Complete/abort tidak membuat history otomatis. Snapshot riwayat mencakup produk/gunung terkait, jadwal, Departure, Meeting Point, itinerary, kru, referensi Booking, dan opaque reference peserta yang pernah terdaftar melalui allocation pada Departure tersebut, termasuk allocation RELEASED karena reschedule/operator cancellation. Snapshot ini tidak merepresentasikan kehadiran fisik atau verifikasi keberangkatan aktual. Jangan menyalin NIK lengkap, bukti pembayaran, Restricted Evidence, atau PII yang tidak diperlukan.

Riwayat tidak dapat diubah setelah finalisasi. Endpoint `POST /admin/operations/departures/{departureId}/history/finalize` yang sama membuat revision 1 saat pertama kali dipanggil dan revision N+1 untuk koreksi berikutnya; koreksi wajib memakai `expectedUpdatedAt` revision terkini, reason, Idempotency-Key, permission, step-up, dan AuditEvent. Revision sebelumnya serta seluruh participant snapshot tetap immutable. Tautan identitas peserta dapat di-null/anonymize di kemudian hari, sementara snapshot referensi peserta tetap dipertahankan untuk traceability historis.

## 6. Finance

Finance merupakan pencatatan keuangan operasional sederhana, bukan General Ledger/ERP penuh. Modul ini tidak menetapkan pengakuan pendapatan formal, akuntansi akrual/kas, pelaporan pajak, chart of accounts, atau periode tutup buku.

### 6.1 Ringkasan dan pengeluaran

| Method & path | Permission | Status pada main | Request | Response dan aturan |
|---|---|---|---|---|
| POST `/admin/finance/expenses/{expenseId}/attachment-upload-intents` | `finance.expense.attachment.upload` | Target; route tidak ditemukan pada subset runtime main | File metadata | Server assigns EXPENSE_ATTACHMENT + RESTRICTED; short-lived upload target; no client purpose |
| PUT `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.upload` | Target; route tidak ditemukan pada subset runtime main | `uploadIntentId` | Intent wajib CLEAN, purpose EXPENSE_ATTACHMENT, terikat pada Expense ini, dan belum di-claim |
| GET `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.read` + fresh MFA step-up | Target; route tidak ditemukan pada subset runtime main | Purpose/reason | Exact Expense scope + AuditEvent; private binary no-store; no storage key, archive locator, or permanent URL |


| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/overview` | `finance.read` | Date range/filter allowlist | Separate currency-grouped measures: Booking value, recognized inflow, outstanding obligation, successful refund outflow, verified exceptional refund cash-out (separate metric), successful PaymentException return outflow (separate metric), RECORDED expenses, FinanceAdjustment, PaymentException queue, reconciliation status |
| GET `/admin/finance/expense-categories` | `finance.expense_category.read` | — | Expense categories |
| POST `/admin/finance/expense-categories` | `finance.expense_category.manage` | `Idempotency-Key`, `code`, `name` | Category |
| PUT `/admin/finance/expense-categories/{id}` | `finance.expense_category.manage` | `name`, `isActive` | Kategori yang telah diperbarui |
| GET `/admin/finance/expenses` | `finance.expense.read` | Date/category/status filters | Expense list |
| POST `/admin/finance/expenses` | `finance.expense.create` | `expenseCategoryId`, `amount`, `currency`, `occurredAt`, `description?`, `Idempotency-Key` | RECORDED expense |
| POST `/admin/finance/expenses/{id}/void` | `finance.expense.void` + fresh step-up per policy | `reason`, `Idempotency-Key` | VOIDED expense + immutable void metadata + AuditEvent |

Lampiran Expense harus berupa MediaAsset dengan purpose EXPENSE_ATTACHMENT dan visibility RESTRICTED, ditetapkan oleh alur upload Finance, serta diikat ke Expense melalui MediaAssetUploadIntent. Buat Expense terlebih dahulu, lalu unggah/pasang lampiran. Claim mengunci Expense → upload intent → MediaAsset dan hanya diterima selama Expense RECORDED; void mengunci Expense yang sama sehingga operasi bersamaan terserialisasi. Jika void lebih dahulu commit claim ditolak; jika claim lebih dahulu commit, attachment tetap terikat setelah void. Asset CMS/Catalog/payment/refund tidak dapat digunakan ulang. Akses metadata tidak otomatis memberi akses binary: gunakan `finance.expense.attachment.read` dengan exact Expense scope, fresh MFA step-up, purpose/reason, dan AuditEvent; akses binary tetap terpisah meskipun Expense VOIDED untuk kebutuhan audit. Nominal harus positif, currency dinyatakan secara eksplisit, dan kategori harus aktif. VOIDED memerlukan alasan dan audit; tidak ada hard delete. Kontrak mutasi Expense M3E pada dokumen ini mencakup `POST /admin/finance/expenses/:expenseId/void`; upload intent, claim, dan binary read memiliki kontrak domain tersendiri dan tidak boleh diasumsikan sebagai bagian dari endpoint void.

### 6.2 Penyesuaian dan rekonsiliasi

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/adjustments` | `finance.adjustment.read` | Filters/pagination | Adjustment list |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` + fresh step-up 300s | `referenceType` allowlisted to `BOOKING`, `PAYMENT_TRANSACTION`, `REFUND`, `REFUND_PAYOUT`, `EXPENSE`, `PAYMENT_EXCEPTION`, `RECONCILIATION_RECORD`; `referenceId` must exist in the mapped source table in the same isolated client DB; signed non-zero `amount`, `currency`, `reason`, optional `reversalOfAdjustmentId`, mandatory `Idempotency-Key` | Append-only reporting-only FinanceAdjustment; installation-scoped permission; actor-bound idempotency; AuditEvent includes request ID/source IP/user-agent; reversal derives exact negative amount and same source/currency; no source mutation |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` | Source type/ID, statement provider/account/date filters, pagination | Reconciliation list + discrepancy status |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` + step-up per policy | `sourceType` + exactly one typed source ID, statement provider/account/line identity, amount/date/currency, required `referenceNote`, `Idempotency-Key` | Immutable Admin-created ReconciliationRecord; duplicate key/payload returns first result |
| POST `/admin/finance/reconciliations/{reconciliationId}/reverse` | `finance.reconciliation.reverse` + fresh MFA step-up | `reason`, `evidenceReference`, `Idempotency-Key` | Append one full `ReconciliationReversal`; no partial reversal; original row/statement identity remains immutable and reserved |

ReconciliationRecord, FinanceAdjustment, source eligibility, statement-line identity, cumulative ceiling, full reversal, idempotency, dan definisi metrik dimiliki D3 [Transaction Rules](../domain/TransactionRules.md) §§13–14. Appendix ini hanya menetapkan route/DTO. Import `SYSTEM_IMPORT` adalah workload-only dan kontraknya dimiliki D9 [Finance Importer](../operations/FinanceImporter.md); API tidak membuat atau mengubah fakta finansial sumber.

### 6.3 Laporan dan ekspor

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/reports/{reportKey}` | `finance.report.read` | Date range and allowlisted filters | Report projection |
| POST `/admin/finance/reports/{reportKey}/exports` | `finance.report.export` + step-up/approval per policy | Same allowlisted filters + `format` + `Idempotency-Key` | `FinanceReportExportJob` (QUEUED) |
| GET `/admin/finance/reports/exports/{exportId}` | `finance.report.export` | Export ID + requester/source scope | Job status and safe metadata/failure code |
| GET `/admin/finance/reports/exports/{exportId}/download` | `finance.report.download` + fresh step-up per policy | Export ID + reason if required | Short-lived download URL after scope/status/expiry checks |

Definisi metrik, basis tanggal, currency grouping, snapshot konsisten, serta FinanceReportExportJob transaction contract dimiliki D3 [Transaction Rules](../domain/TransactionRules.md) §14. Lifecycle worker, lease/fencing, private storage, cleanup, dan download authorization runtime dimiliki D9. D10 memiliki test ID/acceptance; T hanya mencatat hasil eksekusi aktual. Bagian ini hanya menetapkan route, request, response, dan permission API.

## 7. Outbox dan Notification

### 7.1 Batas worker

Outbox event envelope, at-least-once delivery, retry/dead-letter semantics, idempotency, dan dependency antar-modul dimiliki D6 [Module Contracts](../architecture/ModuleContracts.md) §§6–8. Lease, worker claim, provider I/O, observability, alert, dan recovery runbook dimiliki D9. Appendix API ini hanya mendefinisikan endpoint pemantauan/replay Admin dan template Notification; replay tidak boleh melewati domain guard atau consumer idempotency.

### 7.2 Endpoint pemantauan Admin dan template

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/integrations/outbox` | `outbox.read` | Status/event/date filters | Sanitized queue metadata |
| GET `/admin/integrations/outbox/{messageId}` | `outbox.read` | — | Event metadata and sanitized error; payload redacted |
| POST `/admin/integrations/outbox/{messageId}/replay` | `outbox.replay` + fresh MFA step-up | `Idempotency-Key`, `reason` | Message moved DEAD_LETTER → RETRY_WAIT; replay tidak mengubah event/payload/deduplication key |
| GET `/admin/notifications/deliveries` | `notification.delivery.read` | Recipient hash/channel/status/date filters | Delivery metadata |
| GET `/admin/notifications/templates` | `notification.template.read` | Channel/status filters | Template list |
| POST `/admin/notifications/templates` | `notification.template.manage` | `Idempotency-Key`, `code`, `channel`, `subjectTemplate?`, `bodyTemplate` | Template baru; validasi channel/content dan uniqueness `(code, channel)` |
| PUT `/admin/notifications/templates/{id}` | `notification.template.manage` | `Idempotency-Key`, `expectedUpdatedAt`, konten template/status aktif | Template diperbarui; stale `expectedUpdatedAt` menghasilkan conflict |

Replay tidak mengubah payload, identitas event, referensi aggregate, atau deduplication key. Replay diaudit dan hanya diizinkan untuk DEAD_LETTER. Jangan menampilkan payload PII mentah, credential, evidence, atau secret provider pada tampilan antrean Admin.

Kosakata channel pada schema/API adalah EMAIL, WHATSAPP, SMS, IN_APP, tetapi allowlist ini tidak berarti semua channel aktif pada V1. Email/in-app merupakan channel otomatis awal; koordinasi WhatsApp tetap manual bagi NUN. Pengiriman melalui provider WhatsApp/SMS memerlukan implementasi dan konfigurasi terpisah yang disetujui engineering.

## 8. Audit, Restricted Evidence, Legal Hold, dan retensi

### 8.1 AuditEvent

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/audit-events` | `audit.read` | Filter actor/action/entity/outcome/date/requestId; pagination | Sanitized immutable events |

AuditEvent bersifat append-only; tidak ada endpoint create/update/delete untuk Admin. AuditRecordPort, fail-closed behavior, dan security-access telemetry dimiliki D8 [Security Rules](../security/SecurityRules.md). Route di sini hanya menyediakan pembacaan metadata yang tersanitasi dan tidak mengembalikan payload/PII/secret.

### 8.2 Restricted Evidence (opsional per instalasi; tidak diaktifkan untuk NUN V1)

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/restricted-evidence/search` | `evidence.restricted.search`; `participant.pii.read` additionally for name/phone filters | Booking/participant/Departure scope + evidence type; optional participant name/phone only within authorized scope | Hanya metadata minimum dalam scope; tidak mengembalikan storage key/binary dan tidak menyediakan pencarian NIK |
| GET `/admin/restricted-evidence/{id}` | `evidence.restricted.metadata.read` | — | One evidence metadata record; PII masked by default |
| POST `/admin/restricted-evidence/{id}/access` | `evidence.restricted.file.read` + fresh MFA step-up | `Idempotency-Key`, purpose/reason, subject scope | Akses file berumur pendek; otorisasi diperiksa ulang dan diaudit; tidak ada URL permanen |
| POST `/admin/restricted-evidence/{id}/disclosures` | `evidence.disclose` + fresh MFA step-up | `Idempotency-Key`, recipient, authority/legal basis reference, scope, purpose | Disclosure audit result |

RestrictedEvidence adalah domain terpisah dari MediaAsset. Purpose, klasifikasi, storage boundary, step-up, disclosure, dan audit access dimiliki D8 [Media Access Rules](../security/MediaAccessRules.md). Capability ini opsional per instalasi dan tidak diaktifkan untuk NUN V1; checkout tidak membuat RestrictedEvidenceRecord dan tidak mengumpulkan foto KTP.

### 8.3 Pemenuhan hak privasi peserta

Permintaan akses/salinan dan penghapusan diterima NUN melalui email/WhatsApp resmi dan diverifikasi secara manual oleh Admin sebelum tindakan. V1 tidak menyediakan customer account, privacy portal, public endpoint, atau upload dokumen verifikasi. `requestReference` adalah referensi opaque ke korespondensi NUN; jangan menyalin isi pesan atau bukti identitas ke AuditEvent.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| POST `/admin/privacy/access-exports` | `participant.privacy.access.fulfill`; tambahkan `participant.identity.read_full` + fresh MFA step-up bila export memuat NIK/full identity | `bookingId`, `participantIds[]` terbatas pada Booking, `requestReference`, `verificationMethod` (EMAIL/WHATSAPP), `reason`, `includeFullIdentity` | Stream export allowlisted melalui authenticated TLS response; private/no-store, tanpa URL publik atau persistent export artifact; AuditEvent menyimpan actor, scope, verification method, reason, outcome, bukan payload PII |
| POST `/admin/privacy/erasure-reviews` | `participant.privacy.erasure.review` + fresh MFA step-up | `bookingId`, `participantIds[]` terbatas pada Booking, `requestReference`, `reason` | Disposition per subject/category: RETAIN, ELIGIBLE, DEFERRED, REJECTED; AuditEvent wajib; tidak melakukan DELETE/ANONYMIZE langsung dan tidak membuat/mengubah RetentionAssignment dari request |

Access export hanya mencakup subject yang telah diverifikasi dan field allowlist yang relevan; tidak ada global search/bulk export. NIK hanya disertakan bila diminta dan actor memiliki permission full-identity terpisah dengan step-up terbaru. Erasure review tidak melakukan DELETE/ANONYMIZE langsung dan tidak membuat/mengubah RetentionAssignment dari request. Data category, minimum retention, dan legal basis mengikuti D2 §2.4.1; permission/privacy boundary mengikuti D8; lifecycle assignment dan destructive worker mengikuti D9. API ini tidak membuka portal pelanggan atau endpoint publik.

### 8.4 Legal Hold dan kebijakan retensi — target API contract

Route di bawah mendefinisikan target API setelah D4 typed-retention/duration migration tersedia. Route ini bukan bukti implementasi aktif. Pada NUN V1, cleanup yang berjalan dibatasi pada MediaAsset sesuai D9; generic Booking/Participant retention, Finance evidence archive, dan propagation worker tidak diaktifkan.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/legal-holds` | `legal_hold.read` | Status/subject filters | Case list |
| POST `/admin/legal-holds` | `legal_hold.manage` + step-up | `Idempotency-Key`, `caseReference`, `reason`, `authorityReference?`, `subjects[]` (setiap item wajib `retentionSubjectId` yang valid; tidak menerima polymorphic `subjectType`/`subjectId`) | OPEN LegalHoldCase |
| POST `/admin/legal-holds/{id}/close` | `legal_hold.manage` + step-up | `Idempotency-Key`, `reason` | CLOSED case |
| GET `/admin/data-retention-policies` | `retention_policy.read` | Category/status | Policy versions |
| POST `/admin/data-retention-policies` | `retention_policy.manage` + step-up | `Idempotency-Key`, `dataCategory`, `retentionBasis`, `retentionDurationValue`, `retentionDurationUnit` (DAY/MONTH/YEAR), `retentionAction`, `effectiveFrom` | DRAFT policy |
| POST `/admin/data-retention-policies/{id}/approve` | `retention_policy.manage` + step-up | `Idempotency-Key`, approval reason | Policy ACTIVE beserta approver |
| POST `/admin/data-retention-policies/{id}/retire` | `retention_policy.manage` + step-up | `Idempotency-Key`, reason/effective date | RETIRED policy |

Policy dan Legal Hold hanya dapat diubah oleh Admin dengan permission serta step-up yang sesuai. Tidak ada endpoint untuk mengirim due date/assignment action dari client, menjalankan worker, memaksa completion, atau menghapus data secara langsung. Legal Hold yang aktif/ambigu menghentikan tindakan destruktif; detail lock order, claim/lease, worker, Outbox, retry, dan propagation dimiliki D9. Field target, typed FK, duration unit, dan migration dependency dimiliki D4. Kebijakan durasi/legal basis dimiliki D2/D8; tidak ada default universal retention duration dan engineering tidak boleh mengarang legal basis/durasi. Generic Booking/Participant retention serta Finance archive tetap future target, bukan release gate NUN V1.

## 9. Penambahan katalog permission

- Finance: `finance.expense_category.read`, `finance.expense_category.manage`, `finance.expense.attachment.read`, `finance.expense.attachment.upload`.
- Outbox/Notification: `outbox.read`, `outbox.replay`, `notification.delivery.read`, `notification.template.read`, `notification.template.manage`.
- Audit/evidence/retention: `evidence.intake` (opsional bila Restricted Evidence diaktifkan oleh policy instalasi), `legal_hold.read`, `legal_hold.manage`, `retention_policy.read`, `retention_policy.manage`.
- Permission `evidence.restricted.search`, `evidence.restricted.metadata.read`, `evidence.restricted.file.read`, dan `evidence.disclose` hanya diaktifkan bila policy instalasi mengaktifkan Restricted Evidence; capability ini tidak diaktifkan pada NUN V1. Permission Operations, Finance, dan Audit lainnya mengikuti Authorization Matrix.

Permission code merupakan capability; pemetaan role NUN tetap menjadi konfigurasi setiap instalasi.

## 10. Kesalahan domain

| Kode kesalahan | HTTP | Kondisi |
|---|---:|---|
| `PARTICIPANT_NOT_ON_DEPARTURE` | 404 | Participant bukan anggota Departure |
| `EXECUTION_ALREADY_TERMINAL` | 409 | TripExecution sudah COMPLETED/ABORTED |
| `CHECKLIST_REQUIRED_INCOMPLETE` | 409 | Required checklist belum selesai |
| `CREW_NOT_ASSIGNABLE` | 422 | CrewProfile tidak ACTIVE saat ditambahkan atau diganti pada roster Departure |
| `CREW_PROFILE_HAS_ACTIVE_ROSTER_ENTRIES` | 409 | CrewProfile tidak dapat dinonaktifkan selama masih direferensikan roster aktif; Admin harus menghapus entri roster terkait terlebih dahulu |
| `CREW_ROSTER_ENTRY_ALREADY_EXISTS` | 409 | Entri roster Departure/CrewProfile/role label yang sama sudah ada |
| `CREW_ROSTER_ENTRY_NOT_FOUND` | 404 | Roster entry tidak berada dalam scope Departure yang diizinkan |
| `IDEMPOTENCY_CONFLICT` | 409 | Idempotency-Key yang sama digunakan dengan payload request berbeda |
| `HISTORY_REVISION_IMMUTABLE` | 409 | Percobaan mengubah/menghapus revision historis; koreksi harus membuat revision baru melalui endpoint finalize |
| `FINANCE_SOURCE_CEILING_EXCEEDED` | 409 | Cumulative reconciliation melampaui nominal canonical source: PaymentTransaction, RefundPayout sukses, VERIFIED RefundPayoutException, atau PaymentExceptionResolution RETURN_FUNDS yang finalized |
| `OUTBOX_NOT_REPLAYABLE` | 409 | Outbox status bukan DEAD_LETTER |
| `LEGAL_HOLD_ACTIVE` | 409 | Record masih berada dalam Legal Hold aktif |
| `RETENTION_POLICY_NOT_APPROVED` | 409 | Policy belum berstatus ACTIVE/disetujui |

## 11. Acceptance dan release evidence

Acceptance scenario, test ID, dependency, residual risk, dan production gate Operations/Finance/Outbox dimiliki D10. MediaAsset upload/claim/read, Finance archive generation, Legal Hold, worker/Outbox lifecycle, dan destructive boundary dimiliki D9; SQL event/schema berada pada D4. Status runtime per route, source/test evidence, exact SHA, dan verifikasi environment hanya dicatat pada tracker T.
