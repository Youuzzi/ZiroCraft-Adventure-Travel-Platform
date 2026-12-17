# Kontrak Integrasi Antar Modul Backend

> Model Operasional V1: persiapan PRE_TRIP dan koordinasi kehadiran ditangani NUN di luar Core. Operations hanya mempertahankan roster kru Departure sederhana dan fakta TripExecution yang memang sudah ada.


> Kontrak arsitektur integrasi untuk modular monolith. Dokumen ini menetapkan batas komunikasi, orkestrasi lintas domain, transaction context, event/outbox, dan failure handling. Kontrak ini tidak mendefinisikan status implementasi application interface atau event worker.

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

### 2.1 Batas instalasi dan workload internal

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

Satu Booking Orchestrator menjalankan alur berikut sesuai [Spesifikasi Transaksi §4](../domain/TransactionRules.md):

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

> Kontrak detail dan gerbang desain saat ini: [SG-001 Design V1](../runtime/BookingRuntime.md). Context terikat pada satu target Departure atau PrivateTripOffer yang bertipe jelas, bukan hanya `participant_count`. Setelah checkout selesai, context tidak digunakan untuk akses Booking; akses pelanggan memakai `PublicBookingAccessGrant` yang terpisah.

#### 4.2.2 Konfirmasi Booking dan manifest Departure

Konfirmasi Booking tidak membuat row attendance dan tidak memanggil Operations attendance port. Setelah Booking menjadi `CONFIRMED`, row peserta menjadi eligible untuk manifest Departure selama CapacityAllocation terkait masih memenuhi syarat. Operations membaca data tersebut melalui manifest query/read interface; Operations tidak menyalin row peserta ke aggregate attendance.

Konfirmasi kehadiran personal, pengingat, penanganan keterlambatan, dan koordinasi peserta menjadi tanggung jawab NUN melalui kanal operasionalnya (misalnya WhatsApp). Core V1 tidak menyimpan check-in, status hadir/tidak hadir, atau hasil keberangkatan aktual.



#### 4.2.1 Identity dan PII checkout ownership

Checkout participant fields, NIK encryption/masking, no KTP photo, age/WNI policy, and sensitive-read controls are owned by D8; request/response and field validation are owned by D5. This integration contract only defines the Booking application orchestration and participant persistence boundary. No separate participant identity service, intake link, or evidence upload flow is introduced.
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
- `PROVIDER` actor reference is the configured, verified adapter identity for this installation; raw headers, callback fields, and user-supplied actor labels are never used. Provider callbacks have no Admin cookie/session and are not authenticated by browser Origin/CSRF policy. Provider callback wajib dipisahkan dari browser-cookie/capability routes. Hanya exact configured callback route/method yang dapat dikecualikan dari browser Origin middleware; callback tetap wajib memakai valid provider signature + merchant/environment/order binding sebelum durable inbox acceptance. No wildcard `/webhooks/*` or generic POST bypass is allowed.

#### 4.4.2 Rekonsiliasi PaymentException

- PaymentException hanya dapat berasal dari callback provider dengan signature valid atau rekonsiliasi mutasi bank/dashboard provider yang diverifikasi Admin. Klaim browser/pelanggan atau timestamp transfer yang diketik sendiri bukan bukti penerimaan dana.
- Admin dengan `payment.exception.resolve` dan fresh MFA step-up dapat menggabungkan satu atau beberapa receipt exception untuk memenuhi tepat satu tahap PaymentObligation. Total receipt yang diaplikasikan harus sama persis dengan nominal tahap; setiap receipt tidak boleh diaplikasikan melebihi nominal yang benar-benar diterima.
- Satu PaymentTransaction agregat dibuat untuk tahap yang tepat, lalu PaymentTransactionParticipantAllocation dihitung dari price snapshot/tahap. PaymentExceptionApplication menghubungkan setiap receipt ke transaksi tersebut. Pembuatan transaksi, alokasi, aplikasi receipt, perubahan obligation/Booking, audit, dan outbox harus atomik.
- Underpayment tetap exception sampai receipt tambahan membuat total tahap tepat. Overpayment hanya menerapkan nominal tahap yang sah; kelebihan wajib dikembalikan atau tetap menjadi dana unapplied yang tercatat.
- Booking EXPIRED/CANCELLED atau CapacityAllocation RELEASED tidak dapat diaktifkan kembali otomatis. Penerapan receipt memerlukan use case pemulihan Admin terpisah yang memeriksa ketersediaan dan mengalokasikan kapasitas secara atomik.
- RETURN_FUNDS memerlukan payout reference dan proof `REFUND_PROOF` yang diunggah melalui intent terikat pada `PaymentExceptionReturnPayoutAttempt` yang sama; payout attempt harus dimiliki PaymentException yang sedang diselesaikan. Finalisasi attempt SUCCEEDED, claim intent, PaymentExceptionResolution RETURN_FUNDS, dan AuditEvent dilakukan atomik. CLOSE_DUPLICATE/CLOSE_INVALID memerlukan alasan dan referensi bukti sumber yang sudah tersimpan, bukan upload REFUND_PROOF baru. PaymentExceptionResolution bersifat append-only.

#### 4.4.3 Retention and worker boundary

Retention policy/authorization is owned by D8; typed subject/assignment physical schema by D4; Media/Finance retention workers, Legal Hold, lease/fencing, and destructive boundary by D9. Payment recognition must not create a generic Booking/Participant retention assignment or trigger a worker side effect inside the payment transaction.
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



 > Kontrak SG-004 saat ini: Operations memiliki roster kru sederhana yang dibatasi pada Departure sesuai [Spesifikasi Roster Kru Departure Sederhana](./BackendUseCases.md). Tidak diperlukan Scheduling overlap port, katalog CrewRole, lifecycle rencana, atau handoff TripExecution. CrewProfile tetap terpisah dari identitas User; penulisan tabel lintas modul secara langsung tidak diizinkan.

 > Kontrak SG-003 saat ini: tidak ada persistence operasional PRE_TRIP atau gerbang readiness. Panduan peserta merupakan konten editorial CMS yang sudah tersedia; koordinasi offline tetap menjadi proses NUN.

Operations membaca BookingParticipant melalui ManifestParticipantQuery yang hanya mengembalikan Booking CONFIRMED, CapacityAllocation ACTIVE yang cocok dengan `Booking.departure_id`, dan BookingParticipant ACTIVE; Booking PENDING_PAYMENT/CANCELLED/EXPIRED, participant CANCELLED/FORFEITED, atau allocation RELEASED tidak masuk manifest aktif. Manifest adalah read model dari Booking dan Scheduling, bukan salinan attendance. NUN mengonfirmasi kehadiran dan mengoordinasikan peserta secara personal melalui kanal operasional seperti WhatsApp.

TripExecution completion adalah orchestrasi Operations: Operations menulis TripExecution, memanggil `Scheduling.CompleteDeparture` untuk status Departure, dan `Booking.CompleteForDeparture` untuk Booking CONFIRMED yang memiliki allocation ACTIVE; Booking menulis BookingStatusHistory. Semua command ports berbagi transaction context. Abort memanggil `Scheduling.AbortDeparture` tetapi tidak mengubah Booking, PaymentObligation, PaymentTransaction, Refund, atau CapacityAllocation. Penanganan peserta dan remedy komersial merupakan SOP/internal NUN di luar workflow Core; Core hanya mencatat lifecycle ABORTED dan Departure History. Operations tidak menulis tabel Booking atau Scheduling secara langsung.

Departure History dimiliki Operations dan difinalisasi melalui Admin use case terpisah setelah Departure terminal (dan operator-cancellation event CLOSED). Snapshot membaca data Booking, Scheduling, dan Crew melalui query ports; Operations hanya menulis tabel History miliknya. Snapshot bukan status kehadiran fisik.

### 4.7 Pembacaan Finance dan rekonsiliasi

Finance membaca fakta Booking, PaymentTransaction, PaymentException queue/application/resolution, RefundPayout, RefundPayoutException VERIFIED, dan Outbox melalui query contract/read model yang eksplisit. `PaymentExceptionResolution RETURN_FUNDS` finalized adalah canonical exception-return cash-out source terpisah dari successful RefundPayout; `RefundPayoutException VERIFIED` adalah exceptional refund cash-out source terpisah. Finance menulis Expense, FinanceAdjustment, ReconciliationRecord, dan ReconciliationReversal. ReconciliationReversal hanya melakukan full unmatch append-only, memakai source/original-match lock, alasan/bukti/idempotency/AuditEvent, tidak membebaskan statement-line identity, dan menghitung ulang net source ceiling tanpa mengubah data sumber Payment/Booking. SYSTEM_IMPORT berjalan hanya melalui internal workload command dengan provenance batch/row/hash/workload dan idempotency wajib.


## 5. Batas transaksi dan kepemilikan urutan lock

Batas transaksi kanonis, urutan lock, isolation, concurrency, retry, dan rollback dimiliki [Spesifikasi Transaksi D3](../domain/TransactionRules.md). Lampiran ini hanya menetapkan application port dan orkestrasi lintas modul; tidak boleh menerbitkan daftar lock order kedua. Orkestrasi baru yang mengubah kepemilikan lock harus memperbarui D3 terlebih dahulu dan menambahkan acceptance pada D10.
## 6. Envelope event Outbox

Event name berikut adalah konvensi rancangan, bukan bukti event telah diproduksi:

| Jenis event | Pemilik | Diterbitkan setelah |
|---|---|---|
| `cms.content.published.v1` | CMS Page/SiteConfiguration | Commit revision Page atau SiteConfiguration yang dipublikasikan. |
| `cms.content.unpublished.v1` | CMS Page/SiteConfiguration | Owner berubah ke UNPUBLISHED sementara published revision dan histori tetap dipertahankan. |
| `cms.team_member.published.v1` | CMS Team Profile | Commit published pointer TeamMemberProfile. |
| `cms.team_member.unpublished.v1` | CMS Team Profile | Aggregate berubah menjadi INACTIVE. |
| `cms.team_member.archived.v1` | CMS Team Profile | Aggregate berubah menjadi ARCHIVED. |
| `cms.team_member.reordered.v1` | CMS Team Profile | Commit perubahan sortOrder/generasi direktori. |
| `media.asset.upload_authorized.v1` | Media | CMS/Catalog membuat upload intent privat yang diotorisasi server; MediaAsset, IdempotencyRecord, AuditEvent, dan Outbox di-commit atomik sebelum create-only upload capability diterbitkan. |
| `media.asset.cleanup_candidate.requested.v1` | Media | Penerbitan upload target gagal setelah intent di-commit; consumer memuat ulang intent yang telah dicabut dan memeriksa tidak adanya reference/Legal Hold sebelum reservasi cleanup. Event ini belum merupakan reservasi orphan-delete. |
| `media.asset.scan_requested.v1` | Media | Penyelesaian upload terverifikasi mengikat exact object version, mengubah UploadIntent AUTHORIZED→UPLOADED, dan memasukkan Outbox secara atomik; consumer memuat ulang metadata otoritatif dan hanya memindai versi yang telah dipin. |
| `media.asset.scan_state_changed.v1` | Media | Scanner terautentikasi meng-commit transisi terminal scan state beserta provenance. |
| `media.asset.public_delivery_approved.v1` | Media | Command MakeMediaPublic yang berizin meng-commit PRIVATE→PUBLIC atau mengosongkan `public_delivery_blocked_at` setelah pemeriksaan purpose/CLEAN/owner-association; AuditEvent dan Outbox di-commit atomik. |
| `finance.evidence.archive.requested.v1` | Finance/Retention — future target | Future target only; tidak diproduksi pada NUN V1. Jika scope disetujui kelak, reservasi Finance archive dan snapshot typed source-map lengkap di-commit sebelum tahap worker copy terpisah. |
| `finance.evidence.original_delete.requested.v1` | Finance/Retention — future target | Future target only; tidak diproduksi pada NUN V1. Jika scope disetujui kelak, event hanya diterbitkan setelah generasi FinanceEvidenceArchive immutable berstatus VERIFIED dan pemetaan source lengkap; penghapusan tetap tahap worker terpisah. |
| `media.asset.orphan_cleanup.requested.v1` | Media | Reservasi orphan-cleanup dan Outbox di-commit atomik untuk object EXPIRED/REVOKED tanpa reference dan tanpa Legal Hold. |
| `catalog.product.published.v1` | Catalog | Commit revision Product yang dipublikasikan. |
| `booking.created.v1` | Booking | Commit Booking, capacity, dan obligation. |
| `booking.cancelled.v1` | Booking | Commit keputusan cancellation. |
| `booking.rescheduled.v1` | Booking | Commit pemindahan Departure/CapacityAllocation. |
| `payment.transaction.recognized.v1` | Payment | Commit PaymentTransaction yang diakui. |
| `refund.payout.succeeded.v1` | Payment | Commit record payout yang berhasil. |
| `departure.cancelled.v1` | Scheduling | Commit pembatalan/resolusi oleh operator. |
| `trip.execution.completed.v1` | Operations | Commit penyelesaian TripExecution. |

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

## 7. Delivery, retry, dan kebijakan kegagalan

| Kondisi | Perilaku |
|---|---|
| Rollback transaksi sumber | Baris Outbox tidak dibuat; tidak ada delivery. |
| Commit transaksi sumber | Baris Outbox siap diproses. |
| Worker gagal setelah claim | Lease expiry memungkinkan claim ulang. |
| Provider timeout/5xx | Retry menggunakan exponential backoff berbatas dan jitter. |
| Provider 4xx permanen | Tandai gagal atau dead-letter sesuai taxonomy; kirim alert untuk pemeriksaan manual. |
| Delivery event duplikat | Consumer/provider harus idempotent berdasarkan eventId/deduplication key. |
| Versi schema consumer tidak dikenal | Tolak dengan aman, dead-letter/alert; jangan menafsirkan payload secara spekulatif. |
| Delivery gagal setelah Booking/payment commit | State sumber tetap commit; retry tidak mengubah sumber kebenaran. |
| Pesan poison | Dead-letter dan alert; replay hanya melalui operasi terkontrol. |

Semantik delivery adalah **at-least-once**, bukan exactly-once. NotificationDelivery dan NotificationDeliveryAttempt menyimpan state/attempt; setiap retry tidak menghapus histori.

## 8. Kontrak error dan retry

- Penolakan validasi/bisnis: tidak di-retry otomatis.
- Penolakan permission/resource scope: tidak di-retry.
- Idempotency key dan payload yang sama mengembalikan hasil awal; key yang sama dengan payload berbeda menghasilkan conflict.
- Unique violation: interpretasikan sesuai constraint bisnis; jangan retry tanpa analisis.
- Deadlock/serialization failure: retry seluruh use case secara terbatas dengan jitter bila operasi idempotent.
- Kegagalan provider: retry melalui Outbox worker, bukan pada request transaksi sumber.
- Kegagalan AuditEvent pada operasi fail-closed: rollback operasi sensitif.
- Kegagalan pemindaian Media: asset tetap tidak dapat dipublikasikan; tidak ada fallback ke public URL.


## 9. Kepemilikan observability

Korelasi lintas request/event, structured logging, metrics, tracing, redaction, alerting, dan incident response dimiliki D9. Lampiran ini tidak menetapkan standar observability kedua; application interface hanya meneruskan correlation/request context yang diwajibkan kontrak D9.

## 10. Kepemilikan acceptance integrasi

Pengujian rollback lintas modul, transaction context, concurrency, Outbox delivery, provider failure, authorization-negative, dan event redaction dimiliki D10. Lampiran ini hanya menunjukkan batas interaksi yang harus diuji; tidak memelihara katalog test kedua.

## 11. Kepemilikan dependency dan aktivasi

Kepemilikan modul dan arah dependency ditetapkan oleh [Arsitektur Sistem Backend D6](./SystemArchitecture.md). Dependency workflow bisnis dimiliki D2/D3; capability/status API dimiliki D5; security gate dimiliki D8; aktivasi provider/worker/environment dimiliki D9; acceptance dan release gate dimiliki D10. Lampiran ini hanya menetapkan application port dan perilaku orkestrasi, bukan daftar readiness atau tracker implementasi kedua.
## 12. Kepemilikan lifecycle MediaAsset

Purpose MediaAsset, upload/claim, scan, delivery, cleanup, retention, Legal Hold, Finance archive, lock order, dan lifecycle worker/Outbox ditetapkan oleh [Media Runtime D9](../runtime/MediaRuntime.md), sedangkan constraint physical purpose/association/DDL dimiliki D4. Lampiran ini tidak menggandakan API atau tahapan worker Media; domain lintas modul menggunakan typed Media application port yang dijelaskan pada D9.
