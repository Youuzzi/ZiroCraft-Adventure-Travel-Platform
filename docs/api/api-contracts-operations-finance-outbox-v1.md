# Kontrak API Detail V1 — Operations, Kru, Finance, Outbox, dan Audit

> **Cakupan Operations V1:** manifest peserta, TripExecution, checklist ON_TRIP/POST_TRIP, roster kru Departure sederhana, Departure History, Finance, Outbox, dan Audit. Konfirmasi kehadiran peserta serta koordinasi PRE_TRIP tetap menjadi tanggung jawab operasional NUN di luar Core.

> Status per 15 Desember 2026: dokumen ini tetap menjadi kontrak API canonical. Backend M2E, M3E, dan M3F telah selesai dalam scope modul dan merged melalui PR #129. M3B PaymentException dan M3B2 RefundPayoutException telah tersedia pada `main` melalui PR #123 dan PR #133. M2E memakai installation-scoped permissions pada database terisolasi per client dengan exact Departure/entry binding; M3F memakai allowlist source context dan source existence guard. Endpoint lain tetap berstatus rancangan sampai implementasi dan pengujiannya tersedia.

**Batas bukti keamanan `main`:** `Origin` middleware global memeriksa origin mutasi, tetapi bukan pengganti synchronizer-token CSRF. `CrewProfilesController`, `CrewRosterController`, `ExpenseVoidController`, `FinanceAdjustmentController`, dan `PaymentExceptionsController` belum memasang `CsrfGuard`, serta tidak ditemukan global CSRF `APP_GUARD`. Ini adalah gap penerapan terhadap persyaratan cookie-authenticated mutation; guard/service CSRF yang tersedia pada route lain tidak membuktikan proteksi controller tersebut. Test route-level CSRF untuk mutasi ini juga belum ditemukan. Temuan ini tidak membuktikan exploit; remediasi dan validasi security dibawa sebagai gap Backend/Security.

### 1.1 Subset route runtime yang diverifikasi pada `main`

Daftar berikut adalah subset controller yang source-nya tersedia, bukan pernyataan bahwa keseluruhan kontrak Operations/Finance telah diimplementasikan:

| Modul | Route pada `main` yang ditemukan | Source pembanding | Batas bukti |
|---|---|---|---|
| CrewProfile | `GET/POST /admin/crew`, `GET /admin/crew/:crewProfileId/private-contact`, `PUT /admin/crew/:crewProfileId`, `POST /admin/crew/:crewProfileId/deactivate` | [crew-profiles.controller.ts](../../apps/api/src/modules/operations/crew-profiles/crew-profiles.controller.ts) | Controller memasang session dan permission guards; CSRF belum terpasang. Keberadaan service tidak membuktikan seluruh authorization-negative/E2E behavior. |
| Crew roster M2E | `GET/POST /admin/operations/departures/:departureId/crew-roster`, `PUT/DELETE /admin/operations/departures/:departureId/crew-roster/:entryId` | [crew-roster.controller.ts](../../apps/api/src/modules/operations/crew-roster/crew-roster.controller.ts) | Controller memasang session dan permission guards; CSRF belum terpasang. Persistence M2E ada di `main`; tidak mencakup attendance atau CrewAssignment. |
| Expense M3E | `POST /admin/finance/expenses/:expenseId/void` | [expense-void.controller.ts](../../apps/api/src/modules/expense-void/expense-void.controller.ts) | Route void tersedia; daftar/list/create Expense dan lampiran Media runtime bukan bagian controller ini. CSRF belum terpasang. |
| FinanceAdjustment M3F | `POST /admin/finance/adjustments` | [finance-adjustment.controller.ts](../../apps/api/src/modules/finance-adjustment/finance-adjustment.controller.ts) | Route create append-only tersedia; list/read route yang tercantum dalam kontrak masih target. CSRF belum terpasang. |
| Finance reconciliation M3C | `GET/POST /admin/finance/reconciliations`, `POST /admin/finance/reconciliations/:reconciliationId/reverse` | [finance-reconciliation.controller.ts](../../apps/api/src/modules/finance-reconciliation/finance-reconciliation.controller.ts) | Route create/reverse memasang `CsrfGuard`; provider statement import dan E2E operasional tetap belum terbukti. |
| PaymentException | Route list/detail, create return-payout attempt, mark unknown/fail/succeed attempt, dan resolution di bawah `/admin/payment-exceptions` | [payment-exceptions.controller.ts](../../apps/api/src/modules/payment-exceptions/payment-exceptions.controller.ts) | Controller tersedia pada `main`; CSRF belum terpasang. Ini tidak membuktikan integrasi Midtrans atau payout provider. |
| RefundPayoutException M3B2 | List/create, proof upload intent, proof upload complete, verify/reject, dan proof read di bawah `/admin/refunds/:refundId/payout-exceptions` | [refund-payout-exceptions.controller.ts](../../apps/api/src/modules/refund-payout-exceptions/refund-payout-exceptions.controller.ts) | Controller dan completion/scanning Media Runtime tersedia pada `main`; seluruh lima mutasi memasang CSRF guard, tetapi route-level token tests khusus controller ini belum ditemukan. |

## 1. Prinsip

- Semua mutasi yang pada [Kontrak API V1](./api-contracts-v1.md) ditandai `Wajib` harus mengirim `Idempotency-Key` dengan scope operasi/resource dan hash payload kanonis. Key sama + payload sama mengembalikan hasil pertama; key sama + payload berbeda menghasilkan HTTP 409 `IDEMPOTENCY_CONFLICT`.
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

Label peran merupakan teks bebas yang dapat diedit; NUN dapat mengubah istilahnya sendiri melalui Admin tanpa perlu menetapkan katalog baku. Tidak diperlukan katalog CrewRole tetap, status konfirmasi kru, validasi multi-peran, mesin overlap/buffer lintas Departure, atau handoff ke TripExecution. Lihat [Spesifikasi Roster Kru Departure Sederhana](../implementation/departure-crew-roster-specification.md).

### 4.3 Kru aktual selama eksekusi — di luar NUN V1

NUN V1 tidak menyediakan endpoint, permission, atau persistence workflow untuk mencatat partisipasi kru aktual selama TripExecution. Model `CrewAssignment` yang mungkin sudah ada pada schema `main` tetap deferred: tidak digunakan, dibuat, dibaca, diubah, atau diekspos oleh runtime/API NUN V1. Tidak ada actual/planned assignment lifecycle, konfirmasi, source link, handoff dari roster, atau transisi `ACTUALIZED`.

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

| Metode & path | Permission | Permintaan | Respons | Aturan |
|---|---|---|---|---|
| POST `/admin/finance/expenses/{expenseId}/attachment-upload-intents` | `finance.expense.attachment.upload` | File metadata | `mediaAssetId`, `uploadIntentId`, short-lived upload target, `uploadExpiresAt` | Server assigns EXPENSE_ATTACHMENT + RESTRICTED; no client purpose |
| PUT `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.upload` | `uploadIntentId` | Expense dengan lampiran | Intent wajib CLEAN, memiliki purpose EXPENSE_ATTACHMENT, terikat pada Expense ini, dan belum di-claim |
| GET `/admin/finance/expenses/{expenseId}/attachment` | `finance.expense.attachment.read` | Fresh MFA step-up + purpose/reason | Akses read-only berumur singkat | Exact Expense scope + AuditEvent; metadata read does not imply binary access |


| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/overview` | `finance.read` | Date range/filter allowlist | Separate currency-grouped measures: Booking value, recognized inflow, outstanding obligation, successful refund outflow, verified exceptional refund cash-out (separate metric), successful PaymentException return outflow (separate metric), RECORDED expenses, FinanceAdjustment, PaymentException queue, reconciliation status |
| GET `/admin/finance/expense-categories` | `finance.expense_category.read` | — | Expense categories |
| POST `/admin/finance/expense-categories` | `finance.expense_category.manage` | `Idempotency-Key`, `code`, `name` | Category |
| PUT `/admin/finance/expense-categories/{id}` | `finance.expense_category.manage` | `name`, `isActive` | Kategori yang telah diperbarui |
| GET `/admin/finance/expenses` | `finance.expense.read` | Date/category/status filters | Expense list |
| POST `/admin/finance/expenses` | `finance.expense.create` | `expenseCategoryId`, `amount`, `currency`, `occurredAt`, `description?`, `Idempotency-Key` | RECORDED expense |
| POST `/admin/finance/expenses/{id}/void` | `finance.expense.void` + fresh step-up per policy | `reason`, `Idempotency-Key` | VOIDED expense + immutable void metadata + AuditEvent |

Lampiran Expense harus berupa MediaAsset dengan purpose EXPENSE_ATTACHMENT dan visibility RESTRICTED, ditetapkan oleh alur upload Finance, serta diikat ke Expense melalui MediaAssetUploadIntent. Buat Expense terlebih dahulu, lalu unggah/pasang lampiran. Claim mengunci Expense → upload intent → MediaAsset dan hanya diterima selama Expense RECORDED; void mengunci Expense yang sama sehingga operasi bersamaan terserialisasi. Jika void lebih dahulu commit claim ditolak; jika claim lebih dahulu commit, attachment tetap terikat setelah void. Asset CMS/Catalog/payment/refund tidak dapat digunakan ulang. Akses metadata tidak otomatis memberi akses binary: gunakan `finance.expense.attachment.read` dengan exact Expense scope, fresh MFA step-up, purpose/reason, dan AuditEvent; akses binary tetap terpisah meskipun Expense VOIDED untuk kebutuhan audit. Nominal harus positif, currency dinyatakan secara eksplisit, dan kategori harus aktif. VOIDED memerlukan alasan dan audit; tidak ada hard delete.

### 6.2 Penyesuaian dan rekonsiliasi

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/adjustments` | `finance.adjustment.read` | Filters/pagination | Adjustment list |
| POST `/admin/finance/adjustments` | `finance.adjustment.create` + fresh step-up 300s | `referenceType` allowlisted to `BOOKING`, `PAYMENT_TRANSACTION`, `REFUND`, `REFUND_PAYOUT`, `EXPENSE`, `PAYMENT_EXCEPTION`, `RECONCILIATION_RECORD`; `referenceId` must exist in the mapped source table in the same isolated client DB; signed non-zero `amount`, `currency`, `reason`, optional `reversalOfAdjustmentId`, mandatory `Idempotency-Key` | Append-only reporting-only FinanceAdjustment; installation-scoped permission; actor-bound idempotency; AuditEvent includes request ID/source IP/user-agent; reversal derives exact negative amount and same source/currency; no source mutation |
| GET `/admin/finance/reconciliations` | `finance.reconciliation.read` | Source type/ID, statement provider/account/date filters, pagination | Reconciliation list + discrepancy status |
| POST `/admin/finance/reconciliations` | `finance.reconciliation.create` + step-up per policy | `sourceType` + exactly one typed source ID, statement provider/account/line identity, amount/date/currency, required `referenceNote`, `Idempotency-Key` | Immutable Admin-created ReconciliationRecord; duplicate key/payload returns first result |
| POST `/admin/finance/reconciliations/{reconciliationId}/reverse` | `finance.reconciliation.reverse` + fresh MFA step-up | `reason`, `evidenceReference`, `Idempotency-Key` | Append one full `ReconciliationReversal`; no partial reversal; original row/statement identity remains immutable and reserved |

Internal `SYSTEM_IMPORT` adalah application command workload-only, bukan HTTP/Admin route. Setiap row import wajib menyimpan batch reference, row reference, canonical payload hash, workload identity, dan idempotency record; caller tidak boleh mengirim actor identity. Import tetap menjalankan source/statement locking, uniqueness, currency, ceiling, dan AuditEvent.

List rekonsiliasi hanya memuat match yang tersimpan. `discrepancy_status` bernilai `MATCHED` bila match belum direverse dan `REVERSED` bila sudah memiliki ReconciliationReversal. Baris statement yang belum match/duplicate/mismatch tetap menjadi discrepancy finding di luar ReconciliationRecord; record reversal tidak membebaskan statement-line identity.

ReconciliationRecord adalah snapshot/match append-only, bukan fakta uang. Tepat satu sumber canonical diperbolehkan: PaymentTransaction committed/diakui untuk arus masuk, RefundPayout sukses untuk refund outflow normal, RefundPayoutException VERIFIED untuk exceptional refund cash-out, atau PaymentExceptionResolution RETURN_FUNDS yang difinalisasi setelah transfer sukses untuk exception-return outflow. PaymentSubmission, PaymentException receipt mentah, PaymentExceptionReturnPayoutAttempt PENDING/FAILED, RefundPayoutAttempt PENDING/FAILED/UNKNOWN/EXTERNAL_DUPLICATE, dan event provider mentah bukan source yang dapat dipilih; hanya RefundPayoutException VERIFIED yang merupakan typed source. Satu statement line diidentifikasi oleh tuple unik `(statementProvider, settlementAccountReference, statementLineReference)` dan hanya boleh ditautkan ke satu ReconciliationRecord/source. Replay payload identik idempoten; payload berbeda pada tuple yang sama ditolak. Source row dan statement-line identity dikunci/diklaim atomik; cumulative reconciledAmount per source tidak boleh melebihi amount sumber dan currency harus sama. Partial match tidak mengubah source state. Unmatched/duplicate/mismatch hanya menghasilkan discrepancy/audit finding, bukan cash fact. Transfer tambahan yang benar-benar terverifikasi harus dicatat terpisah oleh Payment sebagai RefundPayoutException VERIFIED; Finance tidak boleh membuatnya dari statement line atau mengubah Booking/payment/refund. Finance tidak pernah mengubah row sumber PaymentTransaction/PaymentException/Refund/Booking. Koreksi hanya melalui full reversal append-only yang menunjuk satu match original, dengan nominal persis sama, actor, reason, evidence reference, idempotency, dan AuditEvent. Satu match hanya dapat direverse sekali; partial reversal tidak didukung. Statement-line tuple tetap reserved dan tidak boleh dipakai ulang; rematch memakai identity statement line baru. Source ceiling dihitung dari total match yang belum direverse. SYSTEM_IMPORT hanya melalui workload command internal dengan provenance lengkap dan idempotency wajib. **Definisi laporan:** recognized inflow = SUM PaymentTransaction.amount; recognized refund outflow = SUM RefundPayout.amount yang sukses; exception-return outflow = SUM PaymentExceptionResolution.resolved_amount untuk RETURN_FUNDS yang finalized; exceptional refund cash-out = SUM RefundPayoutException.amount yang VERIFIED; PaymentException queue = count/amount by current status, never added to cash; unresolved queue amount is based on OPEN/UNDER_REVIEW status and must not be inferred by subtracting only applications/RETURN_FUNDS because CLOSE_DUPLICATE/CLOSE_INVALID are terminal dispositions without cash allocation; matched/reconciled amount adalah status kontrol dan tidak ditambahkan ke inflow/outflow. PaymentException yang telah diaplikasikan tetap dihitung hanya melalui PaymentTransaction hasil aplikasi; RefundPayoutAttempt tidak dihitung; Booking value, PaymentSubmission, dan ReconciliationRecord bukan kas.

### 6.3 Laporan dan ekspor

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/finance/reports/{reportKey}` | `finance.report.read` | Date range and allowlisted filters | Report projection |
| POST `/admin/finance/reports/{reportKey}/exports` | `finance.report.export` + step-up/approval per policy | Same allowlisted filters + `format` + `Idempotency-Key` | `FinanceReportExportJob` (QUEUED) |
| GET `/admin/finance/reports/exports/{exportId}` | `finance.report.export` | Export ID + requester/source scope | Job status and safe metadata/failure code |
| GET `/admin/finance/reports/exports/{exportId}/download` | `finance.report.download` + fresh step-up per policy | Export ID + reason if required | Short-lived download URL after scope/status/expiry checks |

Laporan merupakan read model turunan dengan definisi/date basis per metrik di Transaction Specification §18.1. Overview multi-query dan export memakai satu snapshot PostgreSQL read-only REPEATABLE READ; `data_as_of` menandai awal snapshot. Void yang commit sebelum snapshot dikecualikan dari Expense RECORDED, sedangkan void setelah snapshot tidak mengubah hasil export yang sedang dibuat. Booking value bukan pendapatan; PaymentSubmission, receipt/queue PaymentException, dan payout attempt yang belum sukses bukan recognized cash. `PaymentExceptionResolution RETURN_FUNDS` finalized dihitung terpisah sebagai exception-return outflow dan `RefundPayoutException VERIFIED` sebagai exceptional refund cash-out; reconciliation amount bukan cash. Group by currency; jangan menjumlahkan mata uang berbeda. Join 1:N harus diagregasi per sumber lebih dahulu agar tidak menggandakan amount. Expense hanya RECORDED; FinanceAdjustment tampil sebagai metrik terpisah dan tidak memengaruhi kas/expense/Booking/refund. Filter/reportKey allowlisted; export idempotent, actor/filter/format/row count dicatat, akses dan unduhan diaudit; PII diminimalkan. Export V1 hanya dapat dibaca/diunduh requester yang sama; setiap status/download tetap memeriksa permission terkini, requester dan tenant/resource scope, step-up terbaru, status, serta expiry database-time. URL privat berumur singkat dibatasi oleh sisa umur job; tidak ada URL persisten/public. Worker memakai lease + fencing token, consistent data snapshot, no DB lock during external I/O, dan stale worker tidak dapat menerbitkan artifact. FAILED/partial/EXPIRED artifact tidak dapat diunduh; cleanup private object idempoten dan terpantau.

## 7. Outbox dan Notification

### 7.1 Batas worker

Outbox worker menggunakan workload identity, bukan sesi Admin. Worker melakukan langkah berikut:
1. Claim eligible OutboxMessage rows berstatus PENDING/RETRY_WAIT dengan `available_at <= database_now`, row lock/`FOR UPDATE SKIP LOCKED`, dan lease atomik (`lease_owner`, `lease_until`). Claim tidak boleh menahan transaksi selama external I/O.
2. Lease kedaluwarsa dapat direclaim worker lain. Setiap penyelesaian/perubahan status wajib conditional terhadap lease owner dan lease yang masih berlaku; worker lama yang kehilangan lease tidak boleh menimpa hasil claim baru. Gunakan database time, bukan jam worker.
3. Proses external dilakukan di luar transaksi sumber. Setiap adapter menggunakan deterministic delivery idempotency key/deduplication key yang sama pada retry; jika provider tidak mendukung idempotency, lakukan lookup/reconciliation sebelum mengulang operasi yang hasilnya ambigu.
4. Catat attempt metadata yang cukup untuk audit/diagnosis (attempt number, started/finished time, outcome, provider reference bila aman, normalized error code, next attempt time); jangan menyimpan secret, raw PII, atau payload sensitif. NotificationDelivery dan NotificationDeliveryAttempt tetap append-only.
5. Hasil sukses mengubah status menjadi PROCESSED hanya dengan conditional lease ownership check. Kegagalan transient/timeout mengubah ke RETRY_WAIT dan menetapkan `available_at` dengan bounded exponential backoff + full jitter, dibatasi maksimum delay 6 jam. Timeout setelah provider mungkin berhasil selalu diperlakukan ambiguous dan wajib idempotency/lookup sebelum side effect diulang.
6. Setelah 12 attempt gagal (default operasional yang dapat dikonfigurasi per adapter), atau error permanen/schema poison yang tidak dapat diproses, pindahkan ke DEAD_LETTER; simpan sanitized failure metadata dan alert owner operasional. Jangan retry tanpa batas dan jangan menghapus payload/event identity.
7. DEAD_LETTER hanya dapat direplay oleh Admin dengan `outbox.replay`, fresh MFA step-up, reason, dan Idempotency-Key. Replay mengubah status DEAD_LETTER → RETRY_WAIT tanpa mengganti event, aggregate reference, payload, atau deduplication key. Perbaikan bug/configuration harus dilakukan sebelum replay; replay tidak melewati domain guard, Legal Hold, atau consumer idempotency.
8. Alert pada dead-letter, retry exhaustion, lease starvation/expiry berulang, queue age/lag, provider outage, dan kegagalan consumer. Monitoring tidak boleh membocorkan payload/PII.

Semantik pengiriman adalah at-least-once, bukan exactly-once. Timeout provider setelah pengiriman berhasil dapat memicu retry; deterministic idempotency, provider lookup, serta conditional lease ownership harus mencegah efek ganda dan stale worker overwrite.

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

AuditEvent bersifat append-only. Tidak ada endpoint create/update/delete yang diberikan kepada Admin; aplikasi menulis melalui AuditRecordPort. Kegagalan audit pada operasi sensitif yang fail-closed membatalkan aksi bisnis. Setiap pembacaan AuditEvent (termasuk DENIED/FAILED) wajib dicatat pada append-only security-access telemetry terpisah dengan actor, allowlisted filter/scope, request/correlation reference, waktu, dan outcome; telemetry tidak menyalin event payload/hasil query/PII/secret dan tidak ditulis kembali sebagai AuditEvent. Jika telemetry tidak tersedia, audit read ditolak secara fail-closed.

### 8.2 Restricted Evidence (opsional per instalasi; tidak diaktifkan untuk NUN V1)

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/restricted-evidence/search` | `evidence.restricted.search`; `participant.pii.read` additionally for name/phone filters | Booking/participant/Departure scope + evidence type; optional participant name/phone only within authorized scope | Hanya metadata minimum dalam scope; tidak mengembalikan storage key/binary dan tidak menyediakan pencarian NIK |
| GET `/admin/restricted-evidence/{id}` | `evidence.restricted.metadata.read` | — | One evidence metadata record; PII masked by default |
| POST `/admin/restricted-evidence/{id}/access` | `evidence.restricted.file.read` + fresh MFA step-up | `Idempotency-Key`, purpose/reason, subject scope | Akses file berumur pendek; otorisasi diperiksa ulang dan diaudit; tidak ada URL permanen |
| POST `/admin/restricted-evidence/{id}/disclosures` | `evidence.disclose` + fresh MFA step-up | `Idempotency-Key`, recipient, authority/legal basis reference, scope, purpose | Disclosure audit result |

Jika policy instalasi mengaktifkan Restricted Evidence, binary harus dienkripsi pada restricted storage dan tidak pernah disajikan melalui URL MediaAsset publik. Akses dibatasi berdasarkan kasus/subject dan purpose; storage key atau URL permanen tidak boleh diekspos. Verifikasi kewenangan dan dasar hukum sebelum disclosure; disclosure tidak pernah otomatis. Search, pembacaan metadata, dan akses file merupakan grant terpisah; akses file memerlukan step-up terbaru, alasan/purpose eksplisit, scope subject, dan AuditEvent. Kemampuan ini tidak diaktifkan untuk NUN V1: checkout tidak membuat RestrictedEvidenceRecord, tidak mengumpulkan foto KTP, dan tidak menyediakan endpoint pencarian evidence identitas.

### 8.3 Pemenuhan hak privasi peserta

Permintaan akses/salinan dan penghapusan diterima NUN melalui email/WhatsApp resmi dan diverifikasi secara manual oleh Admin sebelum tindakan. V1 tidak menyediakan customer account, privacy portal, public endpoint, atau upload dokumen verifikasi. `requestReference` adalah referensi opaque ke korespondensi NUN; jangan menyalin isi pesan atau bukti identitas ke AuditEvent.

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| POST `/admin/privacy/access-exports` | `participant.privacy.access.fulfill`; tambahkan `participant.identity.read_full` + fresh MFA step-up bila export memuat NIK/full identity | `bookingId`, `participantIds[]` terbatas pada Booking, `requestReference`, `verificationMethod` (EMAIL/WHATSAPP), `reason`, `includeFullIdentity` | Stream export allowlisted melalui authenticated TLS response; private/no-store, tanpa URL publik atau persistent export artifact; AuditEvent menyimpan actor, scope, verification method, reason, outcome, bukan payload PII |
| POST `/admin/privacy/erasure-reviews` | `participant.privacy.erasure.review` + fresh MFA step-up | `bookingId`, `participantIds[]` terbatas pada Booking, `requestReference`, `reason` | Disposition per subject/category: RETAIN, ELIGIBLE, DEFERRED, REJECTED; AuditEvent wajib; tidak melakukan DELETE/ANONYMIZE langsung dan tidak membuat/mengubah RetentionAssignment dari request |

Access export hanya mencakup subject yang telah diverifikasi dan field allowlist yang relevan; tidak ada global search/bulk export. NIK hanya disertakan bila diminta dan actor memiliki permission full-identity terpisah dengan step-up terbaru. Erasure review memeriksa minimum operasional 12 MONTH setelah trip selesai, policy/basis aktif per kategori, Legal Hold, dependency FK/Finance, dan audit obligations. Status ELIGIBLE hanya menyatakan lolos review; trusted lifecycle/retention worker tetap menjadi satu-satunya pelaksana tindakan sesuai RetentionAssignment due dan immutable snapshot. Jika assignment, basis, due date, atau hold tidak dapat diverifikasi, hasilnya DEFERRED/no-action. Tidak ada penghapusan fakta transaksi/keuangan.

### 8.4 Legal Hold dan kebijakan retensi

| Metode & path | Permission | Permintaan | Respons |
|---|---|---|---|
| GET `/admin/legal-holds` | `legal_hold.read` | Status/subject filters | Case list |
| POST `/admin/legal-holds` | `legal_hold.manage` + step-up | `Idempotency-Key`, `caseReference`, `reason`, `authorityReference?`, `subjects[]` (setiap item wajib `retentionSubjectId` yang valid; tidak menerima polymorphic `subjectType`/`subjectId`) | OPEN LegalHoldCase |
| POST `/admin/legal-holds/{id}/close` | `legal_hold.manage` + step-up | `Idempotency-Key`, `reason` | CLOSED case |
| GET `/admin/data-retention-policies` | `retention_policy.read` | Category/status | Policy versions |
| POST `/admin/data-retention-policies` | `retention_policy.manage` + step-up | `Idempotency-Key`, `dataCategory`, `retentionBasis`, `retentionDurationValue?`, `retentionDurationUnit?` (DAY/MONTH/YEAR), `retentionAction`, `effectiveFrom` | DRAFT policy |
| POST `/admin/data-retention-policies/{id}/approve` | `retention_policy.manage` + step-up | `Idempotency-Key`, approval reason | Policy ACTIVE beserta approver |
| POST `/admin/data-retention-policies/{id}/retire` | `retention_policy.manage` + step-up | `Idempotency-Key`, reason/effective date | RETIRED policy |

LegalHoldCase OPEN menahan hanya `RetentionSubject` yang ditautkan melalui `LegalHoldSubject.retention_subject_id`; create/close mengunci semua subject UUID menaik sebelum case/link mutation. Hold yang commit sebelum destructive DB commit menghentikan tindakan. Hold yang commit setelah DB commit menghentikan external propagation yang belum berjalan, tetapi tidak memulihkan data DB yang telah terhapus. DataRetentionPolicy ACTIVE memerlukan basis, approver, effective period, retention action dan duration sesuai kategori. Tidak ada default universal retention duration.

Retention worker harus:
- claim `RetentionAssignment` berstatus eligible dan `due_at <= database_now`, dengan typed `RetentionSubject` serta composite policy/category/version provenance yang valid; claim memakai lease database-time dan `SKIP LOCKED`, lalu melepaskan claim transaction sebelum external I/O;
- reclaim lease yang kedaluwarsa secara aman; update status/counter hanya jika lease owner masih cocok. Lease hilang, assignment invalid, atau worker crash tidak boleh menandai assignment COMPLETED;
- lock/recheck `LegalHoldSubject` untuk `retention_subject_id` pada destructive transaction boundary; hold aktif atau state hold tidak dapat diverifikasi berarti no-action/ON_HOLD. Setiap propagation target wajib mengulang pemeriksaan hold tepat sebelum mutasi target;
- menghapus/menganonimkan sesuai policy dan data classification hanya setelah dependency preflight, due timestamp database-side, immutable policy snapshot, typed source, dan hold state valid;
- memproses deletion propagation ke object storage/index/cache/archive melalui satu OutboxMessage per target; consumer memakai deterministic deduplication key, opaque target reference tanpa PII, at-least-once delivery, bounded exponential backoff + jitter, lease recovery, dan DEAD_LETTER setelah retry limit. Target ambiguous harus diverifikasi/lookup sebelum retry;
- saat hold muncul selama propagation, assignment menjadi ON_HOLD dan target belum diproses tetap RETRY_WAIT; setelah hold ditutup, worker dapat resume target tersisa tanpa mengulang target PROCESSED. ARCHIVE tidak melepaskan source pointer sebelum archive target tersimpan dan terverifikasi;
- mencatat AuditEvent tanpa menyalin PII; assignment hanya COMPLETED setelah seluruh target terkonfirmasi dan counter completed sama dengan target count. Counter bertambah satu kali pada transisi target pertama ke PROCESSED; replay tidak boleh menaikkan counter lagi;
- retry exhaustion, dead-letter, lease starvation, unresolved legacy subject, dan propagation mismatch menghasilkan alert/quarantine serta no destructive fallback. Admin tidak memiliki endpoint untuk menjalankan worker, mengubah due_at, atau memaksa completion;
- menghormati backup retention yang terpisah dan tidak menjanjikan restore data yang telah dihapus secara permanen.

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

## 11. Kesenjangan penghambat sebelum Operations/Kru/Finance/Outbox digunakan di production

1. Implementasikan read-only participant manifest dari Booking CONFIRMED dan CapacityAllocation yang eligible; tidak ada attendance subsystem.
2. Implementasikan persistence roster kru Departure sederhana sesuai spesifikasi SG-004 setelah runtime Operations diotorisasi.
3. Restricted Evidence generik bersifat opsional per instalasi dan bukan blocker NUN V1. Jika kelak diaktifkan oleh instalasi yang memiliki kebutuhan sah, tetapkan storage terenkripsi, otorisasi, retensi, dan provider adapter secara terpisah.
4. Implementasikan retention/Legal Hold worker dan deletion propagation.
5. Definisikan operational alerting/ownership untuk Outbox dead-letter, retry exhaustion, provider outage, dan queue lag.
6. Tetapkan provider email/WhatsApp/SMS, sender identity, template and consent policy.
7. Tetapkan Finance metric definitions dan export policy; jangan mengasumsikan accounting formal.


SG-003 tidak memiliki persistence PRE_TRIP; template checklist hanya ON_TRIP/POST_TRIP. Backend CRUD roster SG-004, private-contact endpoint, dan Departure History roster snapshot sudah tersedia pada `main` melalui PR #129. M2E memakai installation scope + exact Departure/entry binding sesuai database terisolasi per client. Lihat [Spesifikasi Roster Kru Departure Sederhana](../implementation/departure-crew-roster-specification.md).


## 12. Finance attachment binary read and archive resolution

GET /admin/finance/expenses/{expenseId}/attachment returns the attachment binary through a short-lived private read path, not merely attachment metadata. It requires finance.expense.attachment.read, Expense scope, fresh MFA step-up, purpose/reason, and AuditEvent. The same rule applies whether the binary is served from the live MediaAsset object or a VERIFIED FinanceEvidenceArchive selected internally by the MediaAsset ID. No archive endpoint, storage key, archive locator, or public/permanent URL is exposed. If the archive is absent, unverified, quarantined, or integrity-mismatched after original-object tombstoning, fail closed and alert; do not fallback to arbitrary storage object/version.

Expense metadata and attachment metadata remain separate from binary authorization. finance.expense.read and metadata responses never imply attachment access. VOIDED Expense retains the same scoped proof-read control for audit needs.


## 13. MediaAsset cleanup and Finance archive Outbox contract

The following are internal worker events, never public/Admin endpoints. The exact event type is versioned and the event is committed atomically with its corresponding database reservation/state transition:

| Event type | Atomic producer transaction | Worker responsibility |
|---|---|---|
| `media.asset.orphan_cleanup.requested.v1` | Unclaimed EXPIRED/REVOKED upload intent → DELETING; set intent `delete_reserved_at`, asset `storage_delete_reserved_at`, and Outbox row | Recheck hold/dependencies and exact pinned version; set `storage_delete_started_at` at the final delete boundary; delete only the pinned original version; mark DELETED/tombstone only after confirmed absence |
| `finance.evidence.archive.requested.v1` | RetentionSubject/Legal Hold gate + MediaAsset reservation; persist immutable archive generation, complete typed source map, asset-wide reservation latch, and Outbox row | Copy the exact pinned original version to private encrypted archive storage; verify archive version, SHA-256, length, MIME, key reference, and read-back; never delete source in this phase |
| `finance.evidence.original_delete.requested.v1` | Archive generation becomes VERIFIED after post-copy hold/source-map recheck; create a separate Outbox row for the original-object target | Recheck archive/source identity, all source consumers, Legal Hold and lease; set `storage_delete_started_at` immediately before destructive provider request; delete only the exact original version; retain MediaAsset tombstone and all Finance source FKs |

Outbox payloads contain only opaque internal identifiers and versioned command metadata (e.g. MediaAsset ID, upload-intent ID where applicable, RetentionAssignment ID, archive-generation ID, event ID). Workers reload purpose, tenant/resource scope, exact object version, storage key, source FK consumers, archive metadata, and Legal Hold from authoritative database rows. Never include storage keys, signed URLs, binary bytes, NIK/PII, customer data, or caller-supplied provider identifiers in payloads, logs, or dead-letter records.

Use deterministic deduplication keys scoped to target + immutable source version + archive generation (or upload intent for orphan cleanup). Delivery is at-least-once. Workers claim with database-time leases and fencing tokens; external copy/read/delete occurs outside DB locks; completion is accepted only for the current lease token and expected state/version. A stale worker cannot mark an archive VERIFIED, mark an object DELETED, clear a latch, or overwrite a newer generation. Retry uses the same immutable target/version and idempotency identity. Provider ambiguity leaves the event retryable/quarantined and all reservation markers intact; exhausted attempts move to dead-letter/manual review without restoring eligibility.

Finance archive is explicitly two-phase: archive-copy event first, original-delete event only after VERIFIED commit. A Legal Hold or uncertainty after copy preserves both source and archive and leaves deletion blocked/ON_HOLD; a later authorized release schedules a fresh guarded delete attempt, never by clearing the original reservation. Outbox replay re-runs domain, tenant, purpose, source-map, exact-version, and Legal Hold guards; replay cannot bypass the delete-start boundary or turn an unverified archive into VERIFIED.
