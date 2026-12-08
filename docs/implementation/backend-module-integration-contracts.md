# Kontrak Integrasi Antar Modul Backend V1

> **SG-002 hold:** Booking confirmation after verified selected DP/FULL remains the approved Booking business transition. The Operations attendance registration transaction described in §4.2.2 is a future target contract only; SG-002 is ON HOLD. Do not implement the attendance port, table, or handoff until explicitly resumed. Any runtime release requiring that atomic handoff is blocked; do not substitute a no-op/mock or direct cross-module table write.

> **SG-003/SG-004 amendment notice:** Operations no longer owns PRE_TRIP DeparturePreparation or its Scheduling invalidation/TripExecution readiness integration. Crew roster remains an Operations-owned Departure-scoped record, but Scheduling overlap ports and TripExecution planned-to-actual handoff are removed from V1. Existing actual execution records remain separate. See [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md).


> Status: kontrak arsitektur integrasi untuk modular monolith. Dokumen ini menetapkan batas komunikasi, orkestrasi lintas domain, transaction context, event/outbox, dan failure handling. Kontrak ini tidak mengklaim bahwa application interface atau event worker sudah diimplementasikan.

## 1. Prinsip integrasi

1. Satu NestJS modular monolith dan satu PostgreSQL database per instalasi NUN ADVENTURE.
2. Modul berkomunikasi melalui application interface/query port yang dimiliki modul sumber; bukan melalui controller HTTP internal.
3. Modul hanya menulis tabel miliknya. Tidak ada cross-module Prisma update/delete.
4. Use case lintas modul boleh diorkestrasi oleh application service khusus. Orchestrator meminta operasi melalui interface pemilik data.
5. Bila konsistensi atomik lintas modul diwajibkan, seluruh operasi menggunakan satu transaction context dari Unit of Work. Transaction context bersifat opaque pada application boundary; jangan mengekspos Prisma Client ke domain layer.
6. Sinkronisasi dipakai untuk keputusan yang harus diketahui sebelum transaksi commit (validasi, quote, capacity allocation). Event/outbox dipakai untuk pekerjaan setelah commit (email, provider delivery, indexing, webhook follow-up).
7. External side effect tidak boleh dilakukan di dalam transaksi PostgreSQL.
8. Tidak ada distributed transaction/2PC pada V1. Jika kelak integrasi lintas deployment dibutuhkan, desain ulang menjadi explicit saga dengan compensating action dan idempotency.
9. Event adalah fakta yang sudah commit, bukan perintah untuk mengubah source state secara sewenang-wenang.
10. Public API dan Admin API adalah adapter presentation; keduanya memanggil application use case yang sama dengan policy/actor context berbeda.

## 2. Batas komunikasi dan ownership

| Modul pemanggil | Modul tujuan | Kontrak yang boleh dipakai | Larangan |
|---|---|---|---|
| Public Website API | CMS | PublishedContentQuery | Membaca draft/revision private secara langsung |
| Public Website API | Catalog | PublishedCatalogQuery | Membaca mutable draft sebagai konten publik |
| Public Website API | Scheduling | PublicAvailabilityQuery | Memperlakukan availability read sebagai reservasi kapasitas |
| Booking Orchestrator | Catalog | ProductEligibilityQuery | Mengubah product/catalog tables |
| Booking Orchestrator | Pricing | QuoteAndSnapshotPort | Menghitung harga sendiri dari payload browser |
| Booking Orchestrator | Scheduling | Allocate/ReleaseCapacityPort | Mengubah counter/allocation langsung |
| Booking Orchestrator | Payment | CreateObligationPort | Menulis payment obligation/transaction secara langsung |
| Booking Orchestrator | CMS/Media | PrivateEvidenceReferencePort bila diperlukan | Menggunakan public media URL untuk bukti privat |
| Payment | Booking | BookingPaymentTransitionPort | Menulis Booking status melalui Prisma table update lintas modul |
| Finance | Booking/Payment | Read-only source facts/query ports | Mengubah Booking, PaymentSubmission, PaymentTransaction, Refund atau payout |
| Operations | Booking | ManifestParticipantQuery | Mengubah data peserta/Booking |
| Operations | Crew | CrewAssignmentQuery/Command | Menyamakan CrewProfile dengan User/staff account |
| Domain modules | Audit | AuditRecordPort | Mengirim secret, token, full NIK, evidence binary ke metadata audit |
| Domain modules | Outbox | EnqueueOutboxPort | Mengirim notifikasi/provider call sebelum commit |
| Outbox worker | Notification/provider adapters | DeliveryPort | Mengubah source state domain karena delivery gagal |

Setiap interface memiliki owner, input/output typed, actor context, resource scope, transaction behavior, error taxonomy, dan test contract.

## 3. Pola application interface

Nama di bawah adalah target contract; nama class final boleh mengikuti konvensi repository selama ownership dan perilaku tetap sama.

- **Query port**: read-only, tidak menimbulkan side effect, mengembalikan projection minimal.
- **Command port**: mengubah state milik module owner; wajib actor/context, idempotency, dan transaction behavior eksplisit.
- **Orchestrator**: koordinasi beberapa module untuk satu use case; tidak memiliki tabel domain yang diorkestrasi.
- **TransactionRunner / UnitOfWork**: membuat satu transaksi PostgreSQL dan memberi transaction context opaque ke repository/application adapters.
- **Domain event**: fakta internal setelah perubahan berhasil; external delivery selalu melalui Outbox.
- **Provider adapter**: satu-satunya boundary untuk komunikasi eksternal; tidak dipanggil dari entity/domain policy.

Contoh bentuk kontrak konseptual:

```ts
interface TransactionRunner {
  run<T>(work: (context: TransactionContext) => Promise<T>): Promise<T>;
}

interface CapacityAllocationPort {
  allocateOpenTrip(
    context: TransactionContext,
    command: AllocateOpenTripCapacity,
  ): Promise<CapacityAllocationResult>;
}

interface PaymentObligationPort {
  createForBooking(
    context: TransactionContext,
    command: CreatePaymentObligation,
  ): Promise<PaymentObligationResult>;
}
```

`TransactionContext` tidak boleh memuat request/HTTP object, secret, atau business data bebas. Implementasi infrastructure boleh membungkus Prisma transaction client, tetapi tipe konkret Prisma tidak bocor ke domain/application contract.

## 4. Orkestrasi lintas modul

### 4.1 Public content publication

Ownership split:
- CMS publishes static Page and SiteConfiguration snapshots.
- Catalog publishes TravelProduct snapshots and product detail pages.
- CMS cannot write Catalog tables; homepage product cards use CatalogPublishedReadPort.
- Navigation/FAQ source rows are not public sources; SiteConfigurationRevision is the published global snapshot.
- Gallery source rows are not standalone public publications; associations must be copied to a published Page/SiteConfiguration/TravelProduct revision.

CMS Page publish:
1. CMS locks Page owner and current draft revision.
2. Validate expectedRevisionId, templateKey/templateVersion/schemaVersion, required fields, slug and media associations.
3. Verify all media are CLEAN, visibility-compatible, and attached to this revision with an allowed usage role.
4. Atomically supersede prior published revision, promote draft, update owner pointers/status, and insert AuditEvent + OutboxMessage.
5. After commit, cache/index consumers process CMS_PAGE_PUBLISHED. Consumer failure retries idempotently; publication remains committed.

SiteConfiguration publish snapshots header/footer/navigation/FAQ/global SEO and switches them atomically. Source-row edits alone do not change public output.

Catalog product publication follows the same revision-pointer pattern inside Catalog ownership and emits catalog.product.published.v1. CMS does not publish a TravelProduct on Catalog's behalf.

Public reads resolve owner status PUBLISHED + published_revision_id only. Draft preview is authenticated/no-store. Public media delivery additionally requires CLEAN + PUBLIC + published revision association; payment/refund/expense/restricted evidence is excluded.


### 4.2 Open Trip Booking

Satu Booking Orchestrator menjalankan alur berikut sesuai [Spesifikasi Transaksi §4](../domain/transaction-specifications.md):

1. Klaim idempotency key.
2. Kunci/conditional update Departure melalui Scheduling.
3. Validasi ulang status, booking window, kapasitas, product/package/Meeting Point.
4. Minta quote authoritative dan snapshot ke Pricing.
5. Buat/resolve Booker dan Booking beserta seluruh BookingParticipant. Setiap peserta berasal dari satu object participants[] dan temporary KTP upload CLEAN di-claim menjadi RestrictedEvidenceRecord pada transaction boundary yang sama.
6. Buat BookingAddOn, price/terms/refund-policy/itinerary snapshots, dan PaymentObligation melalui owning module ports.
7. Buat CapacityAllocation melalui Scheduling dan perbarui counter kapasitas.
8. Tulis BookingStatusHistory, AuditEvent, OutboxMessage dan hasil idempotency.
9. Commit satu transaksi. Checkout membuat Booking PENDING_PAYMENT dan belum membuat attendance row.

Checkout mengirim participants[] dalam satu sesi website; backend memvalidasi satu object per peserta, jumlah sama dengan participantCount, seluruh required fields dan satu `bookerAttestation: true`, serta upload intent terikat pada context+slot yang benar. Tidak ada konfirmasi individual, customer-facing participant intake token/invitation link, OTP, atau endpoint intake terpisah. Ephemeral participant slots hanya dipakai backend untuk mengikat temporary KTP upload ke peserta yang benar. Booker tidak mendapat akses otomatis ke seluruh PII peserta hanya karena menjadi pemesan.

Urutan internal create Booking vs allocate counter boleh mengikuti implementasi yang konsisten, tetapi seluruh perubahan harus berada dalam transaksi yang sama. Bila salah satu langkah gagal, seluruh perubahan termasuk counter/ledger, Booking/participant, PaymentObligation, dan evidence claim harus rollback. Jangan memanggil email/payment provider sebelum commit.

> Detailed contract and current design gates: [SG-001 Design V1](./sg-001-booking-public-checkout-design.md). The context is bound to one typed Departure or PrivateTripOffer target, not merely participant_count.

#### 4.2.2 Booking confirmation and attendance registration (FUTURE TARGET — SG-002 ON HOLD)

Attendance is not created during public checkout because the new Booking is PENDING_PAYMENT. When Booking later transitions to CONFIRMED, the Booking confirmation use case invokes `Operations.RegisterDepartureParticipants` in the same PostgreSQL transaction as Booking.status/confirmed_at. Operations creates one ACTIVE/PENDING/PENDING DepartureParticipantAttendance per BookingParticipant; duplicate confirmation is idempotent. If Operations registration fails, Booking confirmation rolls back. Payment verification triggers the Booking confirmation use case but never writes Operations tables directly. The confirmation trigger is settled: verified selected DP payment (minimum 50%, below 100%) or verified FULL payment (100%) transitions Booking to CONFIRMED. Late-arrival and other attendance policies remain separate NUN decisions. See [SG-002 Design V1](./sg-002-departure-participant-attendance-design.md).

### 4.2.1 Checkout-bound Restricted Evidence upload

KTP diunggah sebelum Booking dan BookingParticipant permanen ada. Karena itu Booking tidak boleh dibuat lebih awal hanya untuk memperoleh ID peserta. Gunakan anonymous checkout context, server-issued participant slots, temporary upload intents, private quarantine storage, dan scanner. Browser menerima short-lived write-only upload authorization; ini transport internal website, bukan link intake/payment dan tidak dikirim keluar.

Pada submit Booking, orchestrator memvalidasi bahwa setiap upload intent milik checkout context dan slot peserta yang benar, object ada, checksum/size sesuai, scan state CLEAN, belum expired, dan belum claimed. Satu SQL transaction membuat Booking/BookingParticipant, RestrictedEvidenceRecord untuk peserta terkait, dan menandai temporary upload CLAIMED. Idempotency memastikan retry tidak membuat Booking/evidence ganda. SQL rollback harus meninggalkan temporary upload yang masih retryable; object storage tidak dianggap ikut transaksi SQL.

Temporary cleanup memakai reservation DB yang eksplisit: setelah grace period dan pemeriksaan Legal Hold, worker mengunci row TemporaryRestrictedUpload dan mengubah EXPIRED/REVOKED menjadi DELETING secara conditional. Hanya setelah commit reservation worker menghapus exact object version di storage lalu menandai DELETED. Claim hanya menerima UPLOADED+CLEAN+belum expired+belum claimed; DELETING/DELETED tidak dapat di-claim. Claim dan cleanup bersaing pada row yang sama sehingga hanya satu yang menang. Kegagalan delete tetap DELETING untuk retry. Cleanup tidak boleh memakai automatic bucket lifecycle deletion pada quarantine namespace bersama, dan tidak mengunci Departure/Booking. CLAIMED object tidak boleh dihapus. KTP tidak menggunakan MediaAsset/CMS. Rincian lifecycle, scanner failure, RBAC, audit, dan test contract ada di [Restricted Evidence dan Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md).

### 4.3 Private Trip Offer acceptance

Satu Private Trip Acceptance Orchestrator menjalankan satu transaksi sesuai urutan khusus:

**IdempotencyRecord (jika digunakan) → PrivateTripRequest → PrivateTripOffer → Departure → PublicCheckoutContext → TemporaryRestrictedUpload (urut UUID) → Booking → PaymentObligation.**

Orchestrator memvalidasi recipient access, offer status/expiry, request relation, product/currency/participant count, accepted price, Meeting Point dan itinerary snapshot; lalu membuat/menetapkan Departure, Booking, GROUP allocation, PaymentObligation, audit, outbox dan idempotency result. Hanya satu Offer per Request dapat diterima dan satu Offer menghasilkan paling banyak satu Booking.

Jangan memanggil provider/notifikasi saat lock masih dipegang. Outbox baru dikirim setelah commit.

### 4.4 Payment verification dan Booking transition

1. Payment membaca `departure_id` tanpa lock, lalu mengunci Departure terlebih dahulu; setelah itu Booking dan memvalidasi ulang bahwa `Booking.departure_id` masih cocok. Jika berubah, rollback/retry dengan Departure terbaru; kemudian PaymentObligation → PaymentSubmission sesuai transaction specification.
2. Payment memverifikasi claim dan membuat PaymentVerification.
3. Jika accepted, Payment membuat satu PaymentTransaction yang diakui dan menghitung ulang obligation.
4. Payment meminta BookingPaymentTransitionPort untuk menerapkan transisi Booking yang diizinkan berdasarkan fakta pembayaran.
5. FUTURE / DEFERRED while SG-002 is ON HOLD: if the transition makes Booking `CONFIRMED`, the future Booking confirmation orchestrator is intended to call `Operations.RegisterDepartureParticipants` after payment records are locked, in the same PostgreSQL transaction. Operations failure would roll back the confirmation and related payment changes; do not implement this port until SG-002 is explicitly resumed.
6. Payment, Booking history, AuditEvent and Outbox remain within the applicable transaction boundary. Operations attendance is a future SG-002 dependency only and is not available while the hold remains.
7. Finance hanya membaca PaymentTransaction dan Booking facts; tidak ikut memutuskan atau mengubah status.

Jika implementasi tidak dapat mempertahankan satu transaksi lintas module, jangan mengubahnya diam-diam menjadi beberapa commit. Buat RFC konsistensi/compensation terlebih dahulu.

### 4.5 Customer cancellation, operator cancellation, refund

- Customer cancellation: Booking menangani request dan review. Scheduling hanya menerima perintah release setelah keputusan/policy mengizinkan. Payment menangani Refund dan payout terpisah.
- Operator Departure cancellation: Scheduling mencatat cancellation event/resolution per Booking terdampak. Pilihan pelanggan yang disepakati adalah 100% refund dana diterima atau reschedule tanpa biaya. Booking, Payment, dan Scheduling mengorkestrasi hasil sesuai kontrak.
- Refund approval tidak sama dengan payout. Payment mencatat successful payout setelah transfer benar-benar berhasil dan bukti/reference ada.
- Kebijakan participant-side cancellation, capacity release timing, partial payout, dan deadline refund tetap unresolved; jangan menulis branching policy berdasarkan asumsi.

### 4.6 Operations dan Departure History

> Live attendance, Booking confirmation registration, two-axis state, and post-finalization revision: [SG-002 Design V1](./sg-002-departure-participant-attendance-design.md).

 > SG-004 current contract: Operations owns the simple Departure-scoped crew roster described in [Minimal Departure Crew Roster Specification](./sg-004-minimal-departure-crew-roster-specification.md). No Scheduling overlap port, CrewRole catalogue, planned lifecycle, or TripExecution handoff is required. CrewProfile remains separate from User identity; no direct cross-module table writes are allowed.

 > SG-003 current contract: no PRE_TRIP operational persistence or readiness gate. Participant guidance is existing CMS editorial content; offline coordination remains NUN's process.

Future SG-002 target only, ON HOLD: Operations will read BookingParticipant through a ManifestParticipantQuery limited to CONFIRMED Bookings with eligible CapacityAllocation. The future Booking confirmation orchestrator is intended to register participants through the application port in the same transaction; initial PENDING_PAYMENT checkout creates no attendance row. Cancellation/reschedule after confirmation would update registration_status via the Operations port. Live attendance would track registrationStatus ACTIVE/CANCELLED/RESCHEDULED, attendanceStatus PENDING/PRESENT/ABSENT, and departureStatus PENDING/DEPARTED/NOT_DEPARTED. Do not implement or treat this manifest/attendance flow as available until SG-002 is explicitly resumed. Final history snapshot rules remain future SG-002 design. PRE_TRIP participant guidance remains CMS editorial content; Operations does not persist DeparturePreparation and Scheduling has no readiness-invalidation integration. The Departure crew roster is an Operations-owned simple record; Scheduling has no crew-overlap port and TripExecution start performs no crew handoff. Departure History snapshots the current crew display names and role labels without private phone. Finalisasi Departure History also preserves attendance/participant operational facts; it does not copy full NIK or identity documents. AuditEvent records actor and corrections.

### 4.7 Finance read and reconciliation

Finance membaca fakta Booking, PaymentTransaction, RefundPayout dan Outbox melalui query contract/read model yang eksplisit. Finance hanya menulis Expense, FinanceAdjustment dan ReconciliationRecord miliknya. Reconciliation mengikat source transaction; tidak boleh mengubah source Payment/Booking.

## 5. Transaction context dan urutan lock

TransactionRunner harus memastikan satu koneksi/transaksi PostgreSQL untuk operasi yang wajib atomik. Repository setiap module menerima transaction context yang sama; repository tidak boleh memulai nested independent transaction untuk bagian workflow tersebut.

Urutan lock kanonis dari Transaction Specifications:

1. Departure terkait, urut UUID menaik bila lebih dari satu.
2. Booking.
3. BookingCancellationRequest bila cancellation.
4. PaymentObligation.
5. PaymentSubmission.
6. PaymentTransaction.
7. Refund.

Pengecualian yang telah ditetapkan:
- Private Trip conversion: PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation.
- Payment verification: Booking → PaymentObligation → PaymentSubmission.
- Cancellation decision: Departure → Booking → BookingCancellationRequest → PaymentObligation.
- Refund approval: Booking → PaymentObligation → source PaymentTransaction → Refund.
- Reschedule: Departure asal dan tujuan dalam urutan UUID menaik, lalu Booking.

Semua use case harus memvalidasi ulang foreign relation/status setelah memperoleh lock. Jangan menunggu manusia/provider/network ketika lock ditahan. Deadlock/serialization retry terbatas harus mengulang seluruh use case idempoten, bukan hanya query terakhir.

## 6. Outbox event envelope

Event name berikut adalah konvensi rancangan, bukan bukti event telah diproduksi:

| Event type | Owner | Dipublikasikan setelah |
|---|---|---|
| `cms.content.published.v1` | CMS | Published revision commit |
| `catalog.product.published.v1` | Catalog | Product revision commit |
| `booking.created.v1` | Booking | Booking + capacity + obligation commit |
| `booking.cancelled.v1` | Booking | Cancellation decision commit |
| `payment.transaction.recognized.v1` | Payment | PaymentTransaction commit |
| `refund.payout.succeeded.v1` | Payment | Successful payout record commit |
| `departure.cancelled.v1` | Scheduling | Operator cancellation/resolution commit |
| `trip.execution.completed.v1` | Operations | TripExecution completion commit |

Envelope minimum:

```json
{
  "eventId": "uuid",
  "eventType": "booking.created.v1",
  "schemaVersion": 1,
  "aggregateType": "BOOKING",
  "aggregateId": "uuid",
  "occurredAt": "2026-12-05T18:00:00.000Z",
  "correlationId": "opaque-request-id",
  "causationId": "optional-event-or-command-id",
  "payload": {
    "bookingReference": "BK-2027-000001"
  }
}
```

Payload wajib minimal dan versioned. Jangan memasukkan password, session token, MFA/recovery secret, full NIK, evidence binary, payment proof, atau participant PII yang tidak dibutuhkan consumer. Consumer mengambil detail melalui owner query contract dengan workload authorization.

## 7. Delivery, retry, dan failure policy

| Kondisi | Perilaku |
|---|---|
| Source transaction rollback | Outbox row tidak ada; tidak ada delivery |
| Source transaction commit | Outbox row siap diproses |
| Worker crash setelah claim | Lease expiry memungkinkan reclaim |
| Provider timeout/5xx | Retry dengan bounded exponential backoff + jitter |
| Provider permanent 4xx | Mark failure/dead-letter sesuai taxonomy; alert/manual review |
| Duplicate event delivery | Consumer/provider idempotency berdasarkan eventId/deduplication key |
| Consumer schema version tidak dikenal | Reject safely, dead-letter/alert; jangan menafsirkan payload secara spekulatif |
| Delivery gagal setelah Booking/payment commit | Source state tetap commit; retry tidak mengubah source truth |
| Poison message | Dead-letter dan alert; replay hanya melalui controlled operation |

Semantik delivery adalah **at-least-once**, bukan exactly-once. NotificationDelivery dan NotificationDeliveryAttempt menyimpan state/attempt; setiap retry tidak menghapus histori.

## 8. Error dan retry contract

- Validation/business rejection: tidak di-retry otomatis.
- Permission/resource-scope denial: tidak di-retry.
- Idempotency same key + same payload: return hasil awal; same key + different payload: conflict.
- Unique violation: interpretasikan sesuai business constraint; jangan retry membabi buta.
- Deadlock/serialization failure: retry seluruh use case terbatas dengan jitter bila idempoten.
- Provider failure: retry di Outbox worker, bukan pada request transaksi sumber.
- Audit failure pada operasi fail-closed: rollback operasi sensitif.
- Media scan failure: media tetap non-publishable; tidak ada fallback public URL.

## 9. Kontrak observability lintas modul

Setiap request/command/event membawa correlation ID. Log terstruktur mencatat module, useCaseId, requestId/correlationId, actor type/id (pseudonymous bila perlu), aggregate reference, outcome, duration, dan error code. Jangan mencatat secret, token, full NIK, evidence, credential, atau payload PII. Metrics memisahkan business rejection, authorization denial, infrastructure failure, retry, dead-letter, dan concurrency conflict.

## 10. Integration contract tests

- Test bahwa setiap module hanya menulis tabel miliknya.
- Test bahwa transaction context yang sama digunakan oleh seluruh repository dalam satu orchestration.
- Test rollback total pada setiap titik kegagalan lintas modul.
- Test lock order dan concurrency untuk Booking, Private Trip conversion, payment verification, cancellation, refund, reschedule.
- Test outbox row commit/rollback bersama source transaction.
- Test worker lease/reclaim, at-least-once redelivery, deduplication, backoff dan dead-letter.
- Test event payload redaction dan schema-version compatibility.
- Test bahwa Finance read-only terhadap source domains.
- Test bahwa public API tidak dapat mengakses draft, PII, payment evidence, Finance, Audit atau Restricted Evidence.
- Test provider outage tidak membatalkan transaksi bisnis yang sudah commit.

## 11. Open decisions

- Provider gateway dan webhook contract jika dipilih.
- Provider email/WhatsApp dan template/consent policy.
- Apakah public booking flow perlu notification channel tambahan.
- Retention untuk Outbox, NotificationDelivery, NotificationDeliveryAttempt dan idempotency record.
- Apakah event bus eksternal diperlukan pada masa depan; tidak menjadi prasyarat V1 modular monolith.



Schema gap proposals for direct-checkout participant persistence, checkout-bound Restricted Evidence upload, MediaAsset purpose classification, operational attendance, and the minimal Departure crew roster are consolidated in [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md), [Restricted Evidence dan Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md), and the [SG-004 minimal roster specification](./sg-004-minimal-departure-crew-roster-specification.md). The detailed MediaAsset purpose/owner map, `MediaAssetUploadIntent` source binding, eight association-purpose guards, and backfill plan are specified in [SG-008 Design V1](./sg-008-cms-media-purpose-isolation-design.md); do not introduce generic cross-domain media attach workarounds. The integration contracts must not use workarounds that violate those boundaries.
