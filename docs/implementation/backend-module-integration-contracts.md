# Kontrak Integrasi Antar Modul Backend V1

> Model Operasional V1: persiapan PRE_TRIP dan koordinasi kehadiran ditangani NUN di luar Core. Operations hanya mempertahankan roster kru Departure sederhana dan fakta TripExecution yang memang sudah ada.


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
| Public Website API | CMS | PublishedContentQuery, PublishedTeamDirectoryQuery | Membaca draft/revision private secara langsung; membaca CrewProfile operasional sebagai profil publik |
| Public Website API | Catalog | PublishedCatalogQuery | Membaca mutable draft sebagai konten publik |
| Public Website API | Scheduling | PublicAvailabilityQuery | Memperlakukan availability read sebagai reservasi kapasitas |
| Booking Orchestrator | Catalog | ProductEligibilityQuery | Mengubah product/catalog tables |
| Booking Orchestrator | Pricing | QuoteAndSnapshotPort | Menghitung harga sendiri dari payload browser |
| Booking Orchestrator | Scheduling | Allocate/ReleaseCapacityPort | Mengubah counter/allocation langsung |
| Booking Orchestrator | Payment | CreateObligationPort | Menulis payment obligation/transaction secara langsung |
| Booking Orchestrator | CMS/Media | PrivateEvidenceReferencePort bila diperlukan | Menggunakan public media URL untuk bukti privat |
| Payment | Booking | BookingPaymentTransitionPort | Menulis Booking status melalui Prisma table update lintas modul |
| Payment | Media | RefundPayoutProofMediaPort | Mengelola bukti payout Refund/PaymentException RETURN_FUNDS melalui REFUND_PROOF intent yang terikat pada payout attempt; tidak membuat/membaca PAYMENT_PROOF untuk Midtrans pelanggan NUN V1 |
| Finance | Booking/Payment | Read-only source facts/query ports, termasuk PaymentTransaction provider audit, PaymentException queue, finalized PaymentExceptionResolution RETURN_FUNDS, RefundPayout dan RefundPayoutException VERIFIED | Mengubah Booking, PaymentTransaction, PaymentException, Refund atau payout; PaymentSubmission generic extension tidak digunakan NUN V1 |
| Operations | Booking | ManifestParticipantQuery | Mengubah data peserta/Booking |
| CMS Team Profile | Media | CmsTeamProfileMediaPort | Mengaitkan media tanpa purpose CMS_CONTENT, CLEAN/PUBLIC, revision ownership, atau cache/publication guard |
| CMS/Catalog Media Manager | Media | MediaPublicationApprovalPort (`MakeMediaPublic`, asset-wide same-purpose approval) | Mempromosikan asset PRIVATE→PUBLIC atau menghapus `public_delivery_blocked_at` tanpa permission domain, fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN/purpose/owner-association checks, server-managed `updated_at`/expectedUpdatedAt, AuditEvent + OutboxMessage atomik, atau scanner/publish lock ordering |
| CMS Team Profile | Site Configuration | OfficialContactQuery | Menyalin nomor pribadi anggota tim atau menerima nomor tujuan dari query pengunjung |
| Public Website API | CMS Team Profile | PublishedTeamDirectoryQuery | Mengembalikan draft, PII, storage key, atau profil nonaktif |
| CMS Team Profile | Booking / Scheduling / Crew | Tidak ada command dependency pada V1 | Membuat Booking/PrivateTripRequest/Offer, capacity allocation, payment, atau CrewAssignment dari CTA WhatsApp |
| Operations | Crew | CrewProfileQuery | Mengakses field privat CrewProfile di luar scope atau membuat CrewAssignment/actual assignment workflow V1 |
| Domain modules | Audit | AuditRecordPort | Mengirim secret, token, full NIK, evidence binary ke metadata audit |
| Domain modules | Outbox | EnqueueOutboxPort | Mengirim notifikasi/provider call sebelum commit |
| Outbox worker | Notification/provider adapters | DeliveryPort | Mengubah source state domain karena delivery gagal |

Setiap interface memiliki owner, input/output typed, actor context, resource scope, transaction behavior, error taxonomy, dan test contract. Untuk TeamMemberProfile, CMS memiliki seluruh operasi draft/publish/archive/reorder dan asosiasi media; website publik hanya membaca published projection. CTA WhatsApp dibentuk server-side oleh PublishedTeamDirectoryQuery dari published profile revision dan `SiteConfigurationRevision` kontak resmi; frontend hanya merender URL yang dikembalikan. Tidak ada command ke Booking, Scheduling, Payment, atau Crew.

## 2.1 Installation and internal workload boundary

- Setiap installation memiliki database, runtime secrets, satu principal worker in-process dari trusted bootstrap, provider credentials, dan callback ingress sendiri. Internal application interfaces tidak menjadi jalur lintas instalasi.
- Worker in-process V1 menerima satu principal `SYSTEM_WORKER` stabil per instalasi hanya dari trusted application bootstrap; setiap handler/job type tetap dibatasi capability dan resource scope. Media Runtime mempertahankan database capability roles sempit untuk scan/variant/delivery/public-read/cleanup dan cache invalidation provider-only karena SQL grants/triggers menegakkan batas mutasi tersebut; ini bukan service deployment terpisah. `media_retention_manager` hanya digunakan untuk provisioning assignment yang disetujui. Jangan menambah role per job generik tanpa kebutuhan privilege yang nyata.
- Jika worker kelak dipisah menjadi proses/service deployment independen, principal dan authenticated channel (mTLS atau signed short-lived audience-bound credential dengan expiry/revocation/rotation) dibuat per batas proses tersebut. Principal tidak pernah berasal dari HTTP/queue metadata.
- Semua internal command mengikat principal ke installation lokal dan memuat ulang target/resource dari database. Payload/`actor_reference` hanya metadata, bukan credential. Unknown/expired/revoked/wrong-audience principal atau resource scope mismatch ditolak fail-closed.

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

interface BookingAccessGrantPort {
  issueOrRotateForBooking(
    bookingId: UUID,
    command: IssueBookingAccessGrant,
    tx: TransactionContext,
  ): Promise<BookingAccessGrantResult>;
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

### 4.1 Publikasi konten publik

Pembagian kepemilikan:
- CMS memublikasikan snapshot Page statis dan SiteConfiguration.
- Catalog memublikasikan snapshot TravelProduct dan halaman detail produk.
- CMS tidak boleh menulis tabel Catalog; kartu produk pada homepage menggunakan CatalogPublishedReadPort.
- Row sumber Navigation/FAQ bukan sumber publik; SiteConfigurationRevision adalah snapshot global yang dipublikasikan.
- Row sumber Gallery bukan publikasi mandiri; asosiasinya harus disalin ke revision Page/SiteConfiguration/TravelProduct yang dipublikasikan.

CMS Page publish:
1. CMS locks Page owner and current draft revision.
2. Validate expectedRevisionId, templateKey/templateVersion/schemaVersion, required fields, slug and media associations.
3. Verifikasi seluruh media berstatus CLEAN, visibility sesuai, dan terpasang pada revision ini dengan usage role yang diizinkan.
4. Atomically supersede prior published revision, promote draft, update owner pointers/status, and insert AuditEvent + OutboxMessage.
5. Setelah commit, consumer cache/index memproses `cms.content.published.v1`. Kegagalan consumer dicoba ulang secara idempoten; publikasi tetap berstatus berhasil.

Publikasi SiteConfiguration membuat snapshot Header/Footer/Navigation/FAQ/SEO global dan mengganti pointer publik secara atomik. Pengeditan row sumber saja tidak mengubah output publik.

Publikasi produk Catalog mengikuti pola revision-pointer yang sama dalam kepemilikan Catalog dan menerbitkan event catalog.product.published.v1. CMS tidak memublikasikan TravelProduct atas nama Catalog.

Pembacaan publik Page/SiteConfiguration mengambil owner berstatus PUBLISHED; TeamMemberProfile memakai status ACTIVE dan `published_revision_id` yang valid. Preview draft memerlukan autentikasi, permission preview terpisah, owner/revision scope, dan `no-store`. Pengiriman media publik juga mensyaratkan CLEAN + PUBLIC + asosiasi ke revision yang sedang dipublikasikan; untuk TeamMemberProfile owner harus ACTIVE dan pointer harus menunjuk revision pemilik media. Media payment/refund/expense/Restricted Evidence dikecualikan.


### 4.2 Open Trip Booking

Satu Booking Orchestrator menjalankan alur berikut sesuai [Spesifikasi Transaksi §4](../domain/transaction-specifications.md):

1. Klaim idempotency key.
2. Kunci/conditional update Departure melalui Scheduling.
3. Validasi ulang status, booking window, kapasitas, product/package/Meeting Point.
4. Minta quote authoritative dan snapshot ke Pricing.
5. Buat/resolve Booker dan Booking beserta seluruh BookingParticipant. Setiap peserta berasal dari satu object `participants[]`; NIK divalidasi sebagai teks dan dienkripsi. Tidak ada upload KTP atau RestrictedEvidenceRecord KTP.
6. Buat BookingAddOn, price/terms/refund-policy/itinerary snapshots, dan PaymentObligation melalui owning module ports.
7. Buat CapacityAllocation melalui Scheduling dan perbarui counter kapasitas.
8. Buat `PublicBookingAccessGrant` dengan token acak 256-bit; simpan hash-nya bersama Booking. Token mentah hanya diterbitkan melalui header `Set-Cookie` setelah commit.
9. Tulis BookingStatusHistory, AuditEvent, OutboxMessage dan hasil idempotency.
10. Commit satu transaksi. Checkout membuat Booking PENDING_PAYMENT; peserta belum masuk manifest sampai Booking menjadi CONFIRMED.

Checkout mengirim `participants[]` dalam satu sesi website; backend memvalidasi satu object per peserta, jumlah sama dengan `participantCount`, seluruh field wajib dan satu `bookerAttestation: true`, serta NIK valid dikirim sebagai teks dan terikat pada record peserta yang benar. Tidak ada konfirmasi individual, participant intake token/invitation link untuk pelanggan, OTP, atau endpoint intake terpisah. Slot peserta sementara digunakan backend untuk menjaga konsistensi urutan dan identitas peserta selama checkout; tidak ada upload KTP. Booker tidak mendapat akses otomatis ke seluruh PII peserta hanya karena menjadi pemesan.

Urutan internal pembuatan Booking dan alokasi counter boleh mengikuti implementasi yang konsisten, tetapi seluruh perubahan harus berada dalam transaksi yang sama. Bila salah satu langkah gagal, seluruh perubahan termasuk counter/ledger, Booking/peserta, PaymentObligation, CapacityAllocation, access grant, AuditEvent, dan OutboxMessage harus di-rollback. Checkout identitas tidak membuat upload atau evidence claim. Jangan memanggil email/payment provider sebelum commit.

> Kontrak detail dan gerbang desain saat ini: [SG-001 Design V1](./booking-public-checkout-design.md). Context terikat pada satu target Departure atau PrivateTripOffer yang bertipe jelas, bukan hanya `participant_count`. Setelah checkout selesai, context tidak digunakan untuk akses Booking; akses pelanggan memakai `PublicBookingAccessGrant` yang terpisah.

#### 4.2.2 Konfirmasi Booking dan manifest Departure

Konfirmasi Booking tidak membuat row attendance dan tidak memanggil Operations attendance port. Setelah Booking menjadi `CONFIRMED`, row peserta menjadi eligible untuk manifest Departure selama CapacityAllocation terkait masih memenuhi syarat. Operations membaca data tersebut melalui manifest query/read interface; Operations tidak menyalin row peserta ke aggregate attendance.

Konfirmasi kehadiran personal, pengingat, penanganan keterlambatan, dan koordinasi peserta menjadi tanggung jawab NUN melalui kanal operasionalnya (misalnya WhatsApp). Core V1 tidak menyimpan check-in, status hadir/tidak hadir, atau hasil keberangkatan aktual.


#### 4.2.1 Input NIK dan perlindungan PII checkout

- Checkout mengirim NIK sebagai string 16 digit dalam object peserta.
- Backend memvalidasi format, mengenkripsi NIK sebelum persistence, dan tidak mengembalikan NIK lengkap pada response publik.
- Tidak ada endpoint upload KTP, temporary upload intent, storage quarantine, scanner, atau RestrictedEvidenceRecord KTP.
- Slot peserta mengikat setiap object peserta pada satu slot server-issued; slot bukan credential dan tidak memuat PII.
- Booking hanya dibuat setelah seluruh data peserta dan satu Booker-level attestation valid.
- Tidak ada penyimpanan NIK pada browser storage, analytics, log, tracing, atau error telemetry.
- NIK lengkap hanya dapat dibaca Admin melalui permission PII terpisah, scope Booking/participant/Departure, alasan akses, dan audit.

### 4.3 Private Trip Offer acceptance

Satu Private Trip Acceptance Orchestrator menjalankan satu transaksi sesuai urutan khusus:

**IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant → PrivateTripOffer → Departure → PublicCheckoutContext → Booking → PaymentObligation.**

Orchestrator memvalidasi akses penerima, status/kedaluwarsa Offer, relasi Request, product/currency/participant count, harga yang diterima, Meeting Point, dan itinerary snapshot; mencabut PublicPrivateTripRequestAccessGrant setelah Request dikonversi; lalu membuat/menetapkan Departure, Booking, GROUP allocation, PaymentObligation, PublicBookingAccessGrant, audit, Outbox, dan hasil idempotency. Hanya satu Offer per Request yang dapat diterima dan satu Offer menghasilkan paling banyak satu Booking.

Jangan memanggil provider/notifikasi saat lock masih dipegang. Outbox baru dikirim setelah commit.

### 4.4 Midtrans payment event dan Booking transition

1. Payment adapter memvalidasi callback Midtrans di luar transaksi bisnis: signature/authenticity, provider, order/reference, nominal, currency, status sukses yang diakui, dan timestamp transaksi. Callback tidak valid ditolak dan dicatat sebagai security event tanpa membuat PaymentTransaction/PaymentException.
2. Klaim IdempotencyRecord/provider-event key sebelum transaksi bisnis. Baca `departure_id` Booking tanpa lock, kunci Departure, lalu Booking dan validasi ulang relasinya. Setelah itu kunci PaymentObligation dan validasi stage/instruction/provider reference; jangan mengunci PaymentSubmission pada NUN V1.
3. Callback duplikat mengembalikan hasil pertama. Callback valid yang amount/currency/stage-nya cocok menghasilkan tepat satu PaymentTransaction agregat dengan unique provider transaction reference; tidak ada PaymentSubmission atau PaymentVerification manual.
4. Buat PaymentTransactionParticipantAllocation immutable untuk seluruh peserta berdasarkan price snapshot dan tahap pembayaran dengan stable largest-remainder allocation serta tie-break deterministik sesuai kontrak alokasi kanonis. Jumlah seluruh alokasi wajib sama persis dengan nominal PaymentTransaction; `PaymentObligation` dan transaksi provider tetap agregat per Booking, bukan per peserta.
5. Hitung ulang status/nominal PaymentObligation agregat dan paid-share/saldo peserta dari ledger alokasi.
6. Minta BookingPaymentTransitionPort menerapkan transisi Booking yang diizinkan berdasarkan fakta provider yang tervalidasi. Booking menjadi CONFIRMED setelah pembayaran awal DP/FULL yang dipilih berhasil diakui.
7. Simpan PaymentTransaction, alokasi peserta, perubahan PaymentObligation/Booking, idempotency result, AuditEvent, dan OutboxMessage dalam satu transaction boundary. Tidak ada Operations registration port atau attendance write.
8. Finance hanya membaca fakta Booking, PaymentTransaction, PaymentException/Application/Resolution, RefundPayout, RefundPayoutException, dan rekonsiliasi; Finance tidak memutuskan atau mengubah status Payment/Booking.

Jika implementasi tidak dapat mempertahankan satu transaksi lintas modul untuk transaksi yang wajib atomik, jangan diam-diam mengubahnya menjadi beberapa commit. Buat RFC konsistensi/compensation terlebih dahulu.

#### 4.4.1 Webhook Midtrans dan pengakuan pembayaran otomatis

1. Payment adapter menerima callback Midtrans di luar transaksi bisnis; validasi signature/authenticity, timestamp, order/reference, status, nominal, dan currency sebelum payload dianggap sebagai bukti provider.
2. Callback dengan signature tidak valid ditolak dan dicatat sebagai security event; callback tersebut tidak membuat PaymentTransaction maupun PaymentException.
3. Provider event/reference unik dan diproses idempoten. Callback duplikat mengembalikan hasil pemrosesan sebelumnya tanpa membuat transaksi atau alokasi kedua.
4. Untuk dana aktual dengan status provider yang sah dan nominal/tahap yang tepat, jalankan alur pengakuan Midtrans: klaim idempotensi provider, lock resource sesuai urutan kanonis, buat satu PaymentTransaction, ledger alokasi peserta, hitung ulang obligation, dan transisi Booking jika memenuhi syarat; tidak ada PaymentSubmission/PaymentVerification manual.
5. Dana aktual yang valid tetapi tidak dapat diakui—misalnya underpayment, overpayment, tahap/referensi tidak cocok, atau pembayaran yang benar-benar terjadi setelah `validUntil`—dicatat sebagai PaymentException. Waktu penerimaan callback tidak boleh dianggap sebagai waktu pembayaran; gunakan timestamp transaksi provider yang terautentikasi untuk membedakan callback terlambat atas transaksi sebelum deadline dari pembayaran yang benar-benar terjadi setelah deadline. Jika Booking sudah EXPIRED/CANCELLED atau kapasitas telah RELEASED, callback tidak mengaktifkan Booking/mengambil kapasitas kembali secara otomatis; kasus masuk rekonsiliasi dan pemulihan Admin terpisah. Jangan membuat PaymentTransaction, mengonfirmasi Booking, mengubah obligation menjadi PAID, atau mengalokasikan dana sebelum penyelesaian yang sah.
6. Pemanggilan API Midtrans, retry provider, dan pengiriman notifikasi tidak boleh dilakukan saat lock/transaksi PostgreSQL masih terbuka. Efek setelah commit dijalankan melalui adapter/Outbox sesuai kebutuhan.

#### 4.4.1.1 Installation-bound callback and provider actor

- Payment callback route, merchant ID/environment, Signature Secret Key, provider adapter identity, inbox, and idempotency namespace are provisioned per installation. The route resolves one local installation before parsing business resource references; no shared callback handler may search across client databases.
- `tenantId`, `installationId`, actor, Booking ID, PaymentObligation ID, amount, currency, status, or destination supplied by callback are not authoritative. The adapter first verifies the provider signature using the installation's secret, then resolves the server-issued `order_id` inside that installation and compares transaction ID, merchant/environment, stage, amount, currency, and provider status against the local PaymentInstruction.
- A signature-valid callback with unknown order, wrong merchant/environment, wrong stage/amount/currency, or resource mismatch is rejected or quarantined as an integrity/security event. It must never trigger lookup against another installation or create source facts. Provider IP allowlists are defense-in-depth only.
- `PROVIDER` actor reference is the configured, verified adapter identity for this installation; raw headers, callback fields, and user-supplied actor labels are never used. Provider callbacks have no Admin cookie/session and are not authenticated by browser Origin/CSRF policy. Current `main` applies Origin middleware globally to unsafe methods, so a future callback POST without Origin/Referer would be rejected before signature validation. Before enabling the adapter, classify browser-cookie/capability routes separately from machine-to-machine routes; exempt only the exact configured callback route/method from browser Origin middleware, then require valid provider signature + merchant/environment/order binding before durable inbox acceptance. No wildcard `/webhooks/*` or generic POST bypass is allowed.

#### 4.4.2 Rekonsiliasi PaymentException

- PaymentException hanya dapat berasal dari callback provider dengan signature valid atau rekonsiliasi mutasi bank/dashboard provider yang diverifikasi Admin. Klaim browser/pelanggan atau timestamp transfer yang diketik sendiri bukan bukti penerimaan dana.
- Admin dengan `payment.exception.resolve` dan fresh MFA step-up dapat menggabungkan satu atau beberapa receipt exception untuk memenuhi tepat satu tahap PaymentObligation. Total receipt yang diaplikasikan harus sama persis dengan nominal tahap; setiap receipt tidak boleh diaplikasikan melebihi nominal yang benar-benar diterima.
- Satu PaymentTransaction agregat dibuat untuk tahap yang tepat, lalu PaymentTransactionParticipantAllocation dihitung dari price snapshot/tahap. PaymentExceptionApplication menghubungkan setiap receipt ke transaksi tersebut. Pembuatan transaksi, alokasi, aplikasi receipt, perubahan obligation/Booking, audit, dan outbox harus atomik.
- Underpayment tetap exception sampai receipt tambahan membuat total tahap tepat. Overpayment hanya menerapkan nominal tahap yang sah; kelebihan wajib dikembalikan atau tetap menjadi dana unapplied yang tercatat.
- Booking EXPIRED/CANCELLED atau CapacityAllocation RELEASED tidak dapat diaktifkan kembali otomatis. Penerapan receipt memerlukan use case pemulihan Admin terpisah yang memeriksa ketersediaan dan mengalokasikan kapasitas secara atomik.
- RETURN_FUNDS memerlukan payout reference dan proof `REFUND_PROOF` yang diunggah melalui intent terikat pada `PaymentExceptionReturnPayoutAttempt` yang sama; payout attempt harus dimiliki PaymentException yang sedang diselesaikan. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent dilakukan atomik. CLOSE_DUPLICATE/CLOSE_INVALID memerlukan alasan dan referensi bukti sumber yang sudah tersimpan, bukan upload REFUND_PROOF baru. PaymentExceptionResolution bersifat append-only.
#### 4.4.3 Retention authorization dan worker transaction boundary

- `RetentionAssignment` dibuat hanya oleh trusted lifecycle service setelah source lifecycle event kategori tervalidasi dan policy version yang berlaku dapat dipilih. Client payload, Booker, CMS, dan Admin tidak dapat menentukan start/due/action/basis snapshot atau membuat assignment langsung.
- Admin API hanya menyediakan scoped Legal Hold management dan retention policy metadata management. `legal_hold.manage` tidak memberi akses ke assignment mutation atau destructive execution; `retention_policy.manage` tidak dapat mengubah assignment yang sudah memiliki snapshot immutable.
- Retention Worker berjalan melalui internal queue/job consumer menggunakan principal in-process dari trusted bootstrap per instalasi dan capability khusus retention. Tidak ada public/Admin HTTP endpoint untuk claim, process, retry, resume, atau complete. Handler hanya memiliki hak minimum untuk membaca/claim assignment, mengunci typed subject dan Legal Hold, melakukan mutasi sumber yang diizinkan, menulis AuditEvent/Outbox, dan memperbarui status/lease.
- Claim lease/`SKIP LOCKED` dilakukan pada transaksi singkat. Transaksi destructive berikutnya mengunci RetentionSubject → LegalHoldSubject → LegalHoldCase, memvalidasi ulang policy snapshot, due timestamp database-side, source pointer, dependency preflight, dan hold; DB mutation + audit + Outbox intent atomik. Tidak ada storage/provider I/O saat lock ditahan.
- Setiap Outbox target diproses oleh consumer terautentikasi yang mengulang pemeriksaan subject dan Legal Hold sebelum efek eksternal. Admin `outbox.replay` tidak dapat melewati guard tersebut. Hold uncertainty atau dependency uncertainty berarti no-action/ON_HOLD; partial propagation tetap retryable dan tidak boleh menandai assignment COMPLETED.

### 4.5 Customer cancellation, operator cancellation, refund

- Customer cancellation: Booking menangani request dan review. Scheduling hanya menerima perintah release setelah keputusan/policy mengizinkan. Payment menangani Refund dan payout terpisah.
- Operator Departure cancellation: Scheduling memiliki Departure, cancellation event/resolution, dan CapacityAllocation. Scheduling mengambil affected Booking IDs melalui Booking query/lock port, lalu mengorkestrasi `Booking.CancelByOperator` atau `Booking.Reschedule` dan `Payment.CreateOperatorRefunds` melalui command ports dalam transaction context yang sama. Payment menjalankan payout setelah commit dan menerbitkan `refund.payout.succeeded.v1`; Scheduling mengonsumsi event tersebut untuk menutup resolution setelah seluruh payout yang diwajibkan sukses. Tidak ada direct write ke tabel Booking/Payment oleh Scheduling.
- Refund approval tidak sama dengan payout. Payment mencatat successful payout setelah transfer benar-benar berhasil dan bukti/reference ada.
- Kebijakan pembatalan peserta mengikuti immutable RefundPolicyCalculationSnapshot: H-14 atau lebih awal refund 100%, H-13 sampai H-7 refund 50%, H-6 sampai H-0 refund 0% dari nominal yang telah dibayar peserta terkait. Backend menghitung nominal eligible; Admin hanya approve seluruh nominal tersebut atau reject, tidak ada discretionary partial approval. Reschedule maksimal satu kali, paling lambat H-7 sebelum jadwal awal, gratis, harga sama. Refund dibuat per peserta; setiap PaymentTransaction sumber wajib memiliki alokasi untuk peserta Refund yang sama dan source amount tidak boleh melebihi refundable share alokasi tersebut. Pelepasan CapacityAllocation setelah pembatalan yang sah merupakan tanggung jawab engineering. Satu Refund yang disetujui hanya memiliki satu payout sukses; payout attempt gagal dicatat terpisah.

#### 4.5.1 Reschedule atas permintaan pelanggan

- Pelanggan menghubungi Admin melalui kanal resmi; tidak ada formulir reschedule publik. Admin menjalankan `POST /admin/bookings/{bookingId}/reschedules` dengan permission `booking.reschedule.manage`, fresh MFA step-up, alasan, target Departure, dan Idempotency-Key.
- V1 memindahkan seluruh Booking beserta semua peserta; tidak ada reschedule sebagian peserta. Maksimal satu pemindahan per Booking. Permintaan pelanggan harus diterima paling lambat H-7 sebelum Departure awal.
- Target harus memiliki TravelProduct/participation type dan capacity unit yang kompatibel, masih bookable, memiliki kapasitas, dan menyediakan Meeting Point yang sama dengan snapshot Booking.
- Booking.Reschedule mengunci Departure asal/tujuan UUID menaik lalu Booking; Booking module menulis `Booking.departure_id` miliknya dan memanggil Scheduling `ReserveCapacityForReschedule`/`ReleaseCapacityForReschedule` command ports untuk counter dan CapacityAllocation. Reserve target → release source → update Booking pointer → insert sequence 2 ACTIVE berlangsung dalam satu TransactionRunner. Setiap module hanya menulis tabel miliknya; AuditEvent, Outbox, dan idempotency result commit atomik.
- Harga, price/terms/refund-policy snapshot, PaymentObligation, status Booking, dan data peserta tidak berubah. Tidak ada charge, refund selisih, atau repricing. Bila alokasi tujuan gagal, seluruh transaksi rollback dan alokasi asal tetap ACTIVE.
- Riwayat CapacityAllocation mencatat sequence 1 untuk alokasi awal dan sequence 2 untuk satu kali reschedule. Tidak boleh ada alokasi sequence ketiga. BookingStatusHistory tidak dibuat karena status Booking tidak berubah; AuditEvent mencatat aktor, alasan, Departure asal/tujuan, dan waktu.
- Pilihan RESCHEDULE pada resolution pembatalan Departure oleh NUN tetap melalui alur operator tersendiri dan tidak tunduk pada batas H-7 untuk permintaan pelanggan, tetapi menggunakan batas satu pemindahan total per Booking yang sama. Jika batas telah digunakan, resolution operator hanya dapat memilih FULL_REFUND.

### 4.6 Operations dan Departure History



 > Kontrak SG-004 saat ini: Operations memiliki roster kru sederhana yang dibatasi pada Departure sesuai [Spesifikasi Roster Kru Departure Sederhana](./departure-crew-roster-specification.md). Tidak diperlukan Scheduling overlap port, katalog CrewRole, lifecycle rencana, atau handoff TripExecution. CrewProfile tetap terpisah dari identitas User; penulisan tabel lintas modul secara langsung tidak diizinkan.

 > Kontrak SG-003 saat ini: tidak ada persistence operasional PRE_TRIP atau gerbang readiness. Panduan peserta merupakan konten editorial CMS yang sudah tersedia; koordinasi offline tetap menjadi proses NUN.

Operations membaca BookingParticipant melalui ManifestParticipantQuery yang hanya mengembalikan Booking CONFIRMED, CapacityAllocation ACTIVE yang cocok dengan `Booking.departure_id`, dan BookingParticipant ACTIVE; Booking PENDING_PAYMENT/CANCELLED/EXPIRED, participant CANCELLED/FORFEITED, atau allocation RELEASED tidak masuk manifest aktif. Manifest adalah read model dari Booking dan Scheduling, bukan salinan attendance. NUN mengonfirmasi kehadiran dan mengoordinasikan peserta secara personal melalui kanal operasional seperti WhatsApp.

TripExecution completion adalah orchestrasi Operations: Operations menulis TripExecution, memanggil `Scheduling.CompleteDeparture` untuk status Departure, dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED yang memiliki allocation ACTIVE; Booking menulis BookingStatusHistory. Semua command ports berbagi transaction context. Abort memanggil `Scheduling.AbortDeparture` tetapi tidak mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar workflow Core; Core hanya mencatat lifecycle ABORTED dan Departure History. Operations tidak menulis tabel Booking atau Scheduling secara langsung.

Departure History dimiliki Operations dan difinalisasi melalui Admin use case terpisah setelah Departure terminal (dan operator-cancellation event CLOSED). Snapshot membaca data Booking, Scheduling, dan Crew melalui query ports; Operations hanya menulis tabel History miliknya. Snapshot bukan status kehadiran fisik.

### 4.7 Pembacaan Finance dan rekonsiliasi

Finance membaca fakta Booking, PaymentTransaction, PaymentException queue/application/resolution, RefundPayout, RefundPayoutException VERIFIED, dan Outbox melalui query contract/read model yang eksplisit. `PaymentExceptionResolution RETURN_FUNDS` finalized adalah canonical exception-return cash-out source terpisah dari successful RefundPayout; `RefundPayoutException VERIFIED` adalah exceptional refund cash-out source terpisah. Finance menulis Expense, FinanceAdjustment, ReconciliationRecord, dan ReconciliationReversal. ReconciliationReversal hanya melakukan full unmatch append-only, memakai source/original-match lock, alasan/bukti/idempotency/AuditEvent, tidak membebaskan statement-line identity, dan menghitung ulang net source ceiling tanpa mengubah data sumber Payment/Booking. SYSTEM_IMPORT berjalan hanya melalui internal workload command dengan provenance batch/row/hash/workload dan idempotency wajib.

## 5. Transaction context dan urutan lock

TransactionRunner harus memastikan satu koneksi/transaksi PostgreSQL untuk operasi yang wajib atomik. Repository setiap module menerima transaction context yang sama; repository tidak boleh memulai nested independent transaction untuk bagian workflow tersebut.

Ringkasan urutan lock kanonis untuk alur Booking/Payment/Operations yang dibahas pada bagian ini (bukan daftar lengkap seluruh domain): urutan penuh, termasuk Finance, Reconciliation, Expense, FinanceAdjustment, Legal Hold, Retention, dan MediaAsset, tetap mengikuti Transaction Specifications serta kontrak Finance/Media khusus:

1. IdempotencyRecord untuk operasi idempoten.
2. Departure terkait, urut UUID menaik bila lebih dari satu.
3. PublicCheckoutContext dan CheckoutParticipantSlot (khusus finalisasi checkout).
4. Booking, urut UUID menaik bila lebih dari satu.
5. CapacityAllocation rows terkait, urut Departure lalu Booking.
6. BookingParticipant rows, urut UUID menaik.
7. BookingCancellationRequest dan DepartureCancellationResolution rows yang diputuskan, urut UUID menaik.
8. PaymentObligation.
9. PaymentException rows, urut UUID menaik bila lebih dari satu.
10. PaymentExceptionReturnPayoutAttempt rows, urut UUID menaik, bila transfer RETURN_FUNDS sedang difinalisasi.
11. PaymentExceptionResolution rows yang sudah ada bila resolusi sedang diperiksa.
12. PaymentSubmission (hanya generic manual-payment extension).
13. PaymentInstruction/provider-reference claim, bila use case memvalidasi atau mengakui instruksi provider.
14. PaymentTransaction, urut UUID menaik bila lebih dari satu.
15. PaymentExceptionApplication rows yang sudah ada bila aplikasi receipt diperiksa.
16. PaymentTransactionParticipantAllocation rows, urut peserta/UUID stabil.
17. Refund rows yang sudah ada/akan diubah, urut UUID menaik.
18. RefundPaymentTransactionSource rows terkait, urut UUID menaik.
19. PaymentAllocationAdjustment batch/rows setelah Refund dan source reservation dikunci.
20. RefundPayoutAttempt lalu RefundPayout rows terkait, urut UUID menaik.
21. RefundPayoutException rows terkait, urut UUID menaik; untuk verifikasi duplicate external transfer lock Refund → attempt → exception → upload intent/MediaAsset.
22. TripExecution.
23. CrewProfile rows, urut UUID menaik untuk roster writes.
24. DepartureCrewRosterEntry rows, urut UUID menaik bila snapshot/finalisasi History memerlukannya.
25. DepartureHistoryRecord dan DepartureHistoryParticipant rows.

BookingStatusHistory bersifat append-only dan dibuat setelah lock Booking; tidak memerlukan row lock terpisah. Semua module memakai urutan dan transaction context yang sama.

Pengecualian yang telah ditetapkan:
- Private Trip conversion: IdempotencyRecord (jika digunakan) → PrivateTripRequest → PublicPrivateTripRequestAccessGrant → PrivateTripOffer → Departure → PublicCheckoutContext → Booking → PaymentObligation.
- Midtrans payment recognition: provider-event IdempotencyRecord → Departure → Booking → PaymentObligation → PaymentInstruction/provider-reference claim → PaymentTransaction → PaymentTransactionParticipantAllocation. PaymentSubmission tidak menjadi lock/source pada NUN V1.
- PaymentException application: Departure → Booking → PaymentObligation → PaymentException rows → PaymentTransaction → participant allocation rows; PaymentExceptionApplication dibuat atomik setelah transaksi/alokasi tervalidasi.
- PaymentException RETURN_FUNDS: PaymentException row → PaymentExceptionReturnPayoutAttempt row → upload intent → MediaAsset; finalisasi attempt SUCCEEDED dan append-only PaymentExceptionResolution RETURN_FUNDS dalam transaksi yang sama. Proof intent terikat pada attempt yang dimiliki exception tersebut.
- Participant allocation adjustment: Booking → PaymentObligation → PaymentTransaction → allocation rows dalam urutan stabil → adjustment batch rows; total delta wajib nol.
- Cancellation decision: Departure → Booking → BookingCancellationRequest → PaymentObligation.
- Refund approval: Departure → Booking → PaymentObligation → source PaymentTransaction → allocation peserta terkait → Refund → refund source rows.
- Refund payout: Booking → PaymentObligation → Refund → RefundPayoutAttempt → RefundPayout.
- Refund duplicate-transfer exception: Booking → PaymentObligation → Refund → RefundPayoutAttempt → RefundPayoutException → MediaAssetUploadIntent → MediaAsset; verifikasi bank/provider wajib sebelum exception VERIFIED dan attempt EXTERNAL_DUPLICATE.
- Refund approval/allocation adjustment mengikuti urutan global: PaymentObligation → PaymentTransaction → allocation → Refund → source rows → adjustment; jangan mengunci adjustment sebelum Refund/source.
- Reschedule customer: IdempotencyRecord → Departure asal/tujuan dalam urutan UUID menaik → Booking.

Semua use case harus memvalidasi ulang foreign relation/status setelah memperoleh lock. Jangan menunggu manusia/provider/network ketika lock ditahan. Deadlock/serialization retry terbatas harus mengulang seluruh use case idempoten, bukan hanya query terakhir.

## 6. Outbox event envelope

Event name berikut adalah konvensi rancangan, bukan bukti event telah diproduksi:

| Event type | Owner | Dipublikasikan setelah |
|---|---|---|
| `cms.content.published.v1` | CMS Page/SiteConfiguration | Published Page or SiteConfiguration revision commit |
| `cms.content.unpublished.v1` | CMS Page/SiteConfiguration | Owner changes to UNPUBLISHED while published revision/history is retained |
| `cms.team_member.published.v1` | CMS Team Profile | TeamMemberProfile published pointer commit |
| `cms.team_member.unpublished.v1` | CMS Team Profile | Aggregate menjadi INACTIVE |
| `cms.team_member.archived.v1` | CMS Team Profile | Aggregate menjadi ARCHIVED |
| `cms.team_member.reordered.v1` | CMS Team Profile | sortOrder/directory generation commit |
| `media.asset.upload_authorized.v1` | Media | CMS/Catalog server-authorized private upload intent, MediaAsset, IdempotencyRecord, AuditEvent, and Outbox commit atomically before a create-only upload capability is issued |
| `media.asset.cleanup_candidate.requested.v1` | Media | Upload target issuance fails after intent commit; consumer reloads revoked intent and performs no-reference/no-hold preflight before reserving cleanup; it is not yet an orphan-delete reservation |
| `media.asset.scan_requested.v1` | Media | Verified upload completion pins exact object version, transitions UploadIntent AUTHORIZED→UPLOADED, and inserts Outbox atomically; consumer reloads authoritative asset metadata and scans only the pinned version |
| `media.asset.scan_state_changed.v1` | Media | Authenticated scanner commits a terminal scan-state transition and provenance |
| `media.asset.public_delivery_approved.v1` | Media | Authorized MakeMediaPublic command commits PRIVATE→PUBLIC or clears `public_delivery_blocked_at` after purpose/CLEAN/owner-association checks, with AuditEvent and Outbox atomically |
| `finance.evidence.archive.requested.v1` | Finance/Retention | Finance archive reservation + complete typed source-map snapshot commit; archive copy is a separate worker stage |
| `finance.evidence.original_delete.requested.v1` | Finance/Retention | Only after a matching immutable FinanceEvidenceArchive generation is VERIFIED and source mapping is complete; deletion is a separate worker stage |
| `media.asset.orphan_cleanup.requested.v1` | Media | Atomic orphan-cleanup reservation + Outbox commit for an unreferenced EXPIRED/REVOKED object with no Legal Hold |
| `catalog.product.published.v1` | Catalog | Product revision commit |
| `booking.created.v1` | Booking | Booking + capacity + obligation commit |
| `booking.cancelled.v1` | Booking | Cancellation decision commit |
| `booking.rescheduled.v1` | Booking | Departure/CapacityAllocation move commit |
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
- Uji bahwa Finance hanya membaca domain sumber dan tidak dapat memutasinya.
- Test bahwa public API tidak dapat mengakses draft, PII, payment evidence, Finance, Audit atau Restricted Evidence.
- Test provider outage tidak membatalkan transaksi bisnis yang sudah commit.

## 11. Dependency dan batas aktivasi lintas modul

Bagian ini menetapkan dependency arsitektur yang harus dipatuhi oleh implementasi; status pekerjaan dan bukti deployment dicatat pada Audit Register dan Implementation Readiness Matrix, bukan dijadikan checklist dalam kontrak integrasi.

- `DECISION`: Midtrans adalah arah pembayaran otomatis NUN V1. Adapter, merchant binding, callback authentication, idempotency, dan reconciliation harus mengikuti §4.4; endpoint provider tidak menjadi jalur cookie/Admin dan tidak boleh diaktifkan tanpa konfigurasi per instalasi serta acceptance security.
- `MAIN`: `PublicBookingAccessGrant` dan `PublicPrivateTripRequestAccessGrant` memiliki persistence hash-only. Cookie issuance/rotation, public read/accept/decline routes, expiry/revocation runtime, serta integrasi browser tetap merupakan kontrak target pada §4.2–4.3; checkout context yang COMPLETED bukan credential akses Booking.
- `MAIN`: subset PaymentException/RefundPayoutException persistence, lifecycle, dan test tersedia sesuai M3B/M3B2. Upload proof completion/scanning menggunakan port Media; implementasi Media Runtime yang dibutuhkan untuk port tersebut pada baseline ini hanya tersedia di PR #137. Tidak ada customer payment proof upload untuk NUN V1.
- Email/provider delivery hanya dilakukan sebagai efek setelah commit melalui Outbox apabila use case memang memerlukan delivery otomatis. Koordinasi operasional WhatsApp NUN tetap manual; kontrak ini tidak mewajibkan event bus, queue service terpisah, atau worker/service tambahan.
- Generic Booking/Participant/Finance retention dan Finance evidence archive tetap target terpisah dari lifecycle MediaAsset. Retention/destructive consumer tidak boleh diaktifkan tanpa policy/provenance yang disetujui, typed source/hold safeguards, serta bukti restore yang relevan.
- Urutan dependency berarti invariant yang harus tersedia sebelum use case konsumen diaktifkan, bukan progres checklist: Booking memerlukan query/quote/availability/capacity ports pemilik; payment recognition memerlukan provider-authenticated fact; Finance tetap read-only terhadap source facts; publikasi konten hanya mengonsumsi projection yang sudah dipublikasikan.
- Event bus eksternal bukan prasyarat modular monolith V1. Efek eksternal yang perlu dijamin memakai transactional Outbox yang sudah dimiliki sistem; adopsi infrastruktur lain memerlukan kebutuhan dan keputusan arsitektur terpisah.



Kesenjangan schema untuk persistence peserta pada checkout langsung, pembersihan artefak upload KTP legacy, klasifikasi purpose MediaAsset, dan roster kru Departure sederhana dikonsolidasikan pada [Blueprint Resolusi Kesenjangan Schema V1](./schema-gap-resolution-blueprint.md), [Kontrak Data Identitas dan Checkout](identity-security-implementation-specification.md), serta [Spesifikasi Roster Kru Departure Sederhana SG-004](./departure-crew-roster-specification.md). Tidak ada unggahan Restricted Evidence yang terikat checkout pada NUN V1. Peta purpose/owner MediaAsset, sembilan association/reference paths, lima purpose-association triggers dari 13 trigger SG-008 baseline, binding sumber `MediaAssetUploadIntent`, dan rencana backfill dijelaskan pada [Desain SG-008 V1](./cms-media-purpose-isolation-design.md); jangan membuat workaround attach media generik lintas domain. Kontrak integrasi tidak boleh menggunakan workaround yang melanggar batas tersebut.


## 12. MediaAsset lifecycle integration contract

### 12.1 Ownership and API lock gates

- Media owns MediaAsset, MediaAssetUploadIntent, storage lifecycle state, object-version pinning, and storage adapter boundary. CMS, Catalog, Payment/Finance own their aggregate associations and source facts; they may not write MediaAsset lifecycle columns or another module's tables directly.
- API upload completion locks the owning attempt/aggregate → MediaAssetUploadIntent → MediaAsset. Association/claim locks the owning aggregate/revision/attempt → UploadIntent when applicable → MediaAsset. CMS/Catalog association without upload intent locks owner aggregate/revision → MediaAsset. Under the MediaAsset row lock, every path rechecks tenant/installation, purpose, target binding, scan state, exact object version, and `storage_delete_reserved_at`, `storage_delete_started_at`, `storage_deleted_at`. Any non-null asset-wide latch rejects new association, claim, visibility promotion, publish, and public delivery. No API clears these fields.
- `public_delivery_blocked_at` is a separate scanner/publication latch; MakeMediaPublic may clear it only under its own authorization, step-up, reason, expectedUpdatedAt, idempotency, audit, and Outbox contract. It must never clear a storage deletion latch.
- MediaStoragePort is the only object-storage boundary. Domain modules call typed Media application ports; they do not receive storage keys, provider object IDs, signed URLs, or direct storage SDK access.

### 12.2 Internal Outbox command stages

| Event | Producer/commit boundary | Consumer responsibility |
|---|---|---|
| `media.asset.orphan_cleanup.requested.v1` | Media reservation sets UploadIntent DELETING + asset-wide latch + Outbox in one transaction after no-reference/no-hold preflight | Reload authoritative intent/tenant/purpose/pinned version/reference/hold state; delete exact orphan version; confirm exact-version absence before DELETED/tombstone |
| `finance.evidence.archive.requested.v1` | Finance/Retention locks RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset; atomically snapshots every typed Finance source FK consumer, reserves asset, and inserts Outbox | Copy exact pinned original to private encrypted immutable archive generation; read-back verify SHA-256/length/MIME/key reference; commit VERIFIED only after complete typed map and post-I/O Legal Hold recheck |
| `finance.evidence.original_delete.requested.v1` | Separate event created only after matching archive generation VERIFIED and source map complete | Recheck hold/source map/version under canonical locks; set irreversible `storage_delete_started_at` immediately before external delete; delete exact original version; set `storage_deleted_at` only after exact-version absence |

All three are internal worker commands, never public/Admin endpoints. Payload contains only opaque IDs and immutable version/generation metadata. Consumer reloads tenant, purpose, storage key, exact object version, source FK consumers, archive state, and Legal Hold from authoritative DB; no storage key/provider locator/signed URL/binary/PII/caller-supplied provider identifier in event payload. Reservation and Outbox insert are atomic. Delivery is at-least-once with deterministic target/version/generation deduplication, DB-time lease/fencing, bounded exponential backoff + jitter, dead-letter, and controlled replay. Replay re-runs all domain guards and cannot clear latches or promote unverified archive state.

### 12.3 Lock order, phase reads, and fail-closed behavior

- RetentionAssignment claim uses a standalone short `FOR UPDATE SKIP LOCKED` transaction: increment `attempt_count` (fencing generation), set per-claim `lease_owner` and DB-time `lease_until`, then commit before any RetentionSubject lock. The execution transaction validates that exact lease tuple, then locks RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset when applicable; state/progress updates are conditional on the unchanged lease tuple. A stale/expired worker cannot complete or increment counters.
- Upload/claim/revoke/orphan cleanup: owning domain aggregate/attempt → MediaAssetUploadIntent → MediaAsset. CMS/Catalog association without intent: owning aggregate/revision → MediaAsset. Finance archive/delete: RetentionSubject → LegalHoldSubject → LegalHoldCase → MediaAsset; Finance worker does not lock source aggregates or UploadIntent.
- No object-storage/provider I/O while DB locks are held. Reservation/source-map snapshot commits first; worker reloads and verifies authoritative data, performs I/O without DB locks, then re-locks and rechecks Legal Hold/dependencies before each state transition or destructive action.
- Finance proof reads use existing source-specific permission and exact resource scope, fresh MFA, purpose/reason, and AuditEvent. Before delete-start, only exact pinned live object is readable; after delete-start, only a matching VERIFIED archive generation; after tombstone, never fall back to the original object. Missing/mismatched/quarantined archive or incomplete source map fails closed.
- Legal Hold or uncertain legacy mapping preserves both copies and blocks destructive action. Ambiguous storage result retains reservation and retries the same immutable object version. Original deletion never removes Finance source FKs or MediaAsset metadata tombstone.

### 12.4 Acceptance and implementation status

Required acceptance: MEDIA-CLEANUP-006..007 and RETENTION-MEDIA-009, plus MEDIA-CLEANUP-001..005 and RETENTION-MEDIA-003..008. Status dibedakan per baseline: `origin/main` memiliki purpose/association schema dan guards dasar, tetapi tidak memiliki lifecycle migration/worker Media Runtime pada §12; branch PR #137 memuat migration lifecycle MediaAsset dan subset local Media Runtime/test source, tetapi bukan bagian dari `main` dan belum membuktikan staging/deployment atau seluruh acceptance. Finance archive/source-map, generic typed Booking/Participant retention, archive resolver, original-delete stages, serta restore drill tetap `TARGET`/`OPERATIONAL EVIDENCE REQUIRED`. Daftar status ini bersifat konteks implementasi, bukan progres acceptance; setiap gate hanya dianggap terpenuhi setelah source, test, dan/atau bukti operasional yang relevan diverifikasi.
