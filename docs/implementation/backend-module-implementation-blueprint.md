# Cetak Biru Implementasi Modul Backend

> Status: spesifikasi implementasi V1. Dokumen ini melengkapi desain domain/schema/API yang sudah ada. Semua endpoint yang belum memiliki controller, DTO, authorization, OpenAPI, dan integration test pada main tetap berstatus rancangan. Tidak ada bagian dokumen ini yang mengklaim modul bisnis sudah berjalan.

## 1. Tujuan dan aturan penggunaan

Dokumen ini menjadi jembatan antara rancangan produk dan implementasi NestJS modular monolith. Setiap modul harus mempunyai ownership, use case, public interface, dependensi, batas transaksi, authorization, failure handling, dan acceptance tests.

Sumber kebenaran rinci tetap berada pada Domain Model, Logical Schema, Data Dictionary, DDL Design, Status Lifecycle Catalog, Transaction Specifications, API Contract V1, dan audit lintas domain. Blueprint ini menghubungkan dokumen tersebut ke pekerjaan runtime. Jika ada ketidaksesuaian, hentikan implementasi bagian yang terdampak dan rekonsiliasi dokumen/schema; jangan membuat aturan baru secara implisit.

## 2. Standar struktur modul NestJS

Gunakan feature module eksplisit. Bentuk target per modul:

- Module: komposisi dependency injection dan exported application interface.
- Presentation: controller, DTO, request mapping, response serialization.
- Application: use case/command/query orchestration dan transaction boundary.
- Domain: invariant/policy/value object/domain error bila kompleksitas memerlukannya.
- Infrastructure: Prisma repository, provider adapter, object storage, dan integrasi eksternal.
- Tests: unit tests serta PostgreSQL-backed integration tests.

Tidak semua folder harus dibuat kosong. Controller tidak menyimpan business logic. Domain/application code tidak bergantung pada HTTP request. Prisma hanya diakses melalui infrastructure/repository boundary. Modul tidak membaca atau menulis tabel milik modul lain secara langsung; gunakan public application interface atau kontrak event. Hindari circular dependency dan global providers yang tidak perlu.

## 3. Peta implementasi dan status

| Area | Ownership / tanggung jawab | Status runtime yang diverifikasi |
|---|---|---|
| API bootstrap | Composition root, request pipeline, config, error mapping | Fondasi tersedia |
| Health | Liveness dan readiness | Module tersedia |
| Identity and Access | Staff account, credential, session, RBAC, MFA, step-up | Fondasi Identity/MFA dan invitation/password-reset tersedia pada `main`; IAM-014 role catalog/assignment + grant/revoke ADMIN dan First Owner bootstrap command berada pada branch PR #137; staff lifecycle/session revoke-all dan production provisioning tetap terpisah |
| Database | Prisma client, migrations, PostgreSQL access | Package/schema/migrations tersedia |
| CMS | Structured content, revisions, publication, navigation/FAQ/gallery, dan direktori profil publik Tim/Pemandu | `main`: runtime CMS belum tersedia. Branch PR #137: CMS Page templates, TeamMemberProfile Admin/Public, dan integrasi Media backend telah tersedia; UI Admin/website serta staging/E2E deployment masih terpisah |
| Media | MediaAsset/MediaAssetUploadIntent, object storage/version lifecycle, scanner, delivery, public-delivery approval, cleanup | `main`: baseline purpose/intent tersedia, runtime belum ada. Branch PR #137: local filesystem, ClamAV, variants, public delivery, MakeMediaPublic, cleanup dan MediaAsset retention tersedia pada backend; belum merge dan belum dibuktikan di staging/VPS |
| Destination Catalog | Destination, travel product, format/category, facilities, requirements, itinerary | Belum ada runtime module |
| Pricing | Packages, inclusions, add-ons, Meeting Point pricing, quote/snapshot | Belum ada runtime module |
| Scheduling | Departure, availability, capacity, allocation/release | Belum ada runtime module |
| Booking | Booking, participants, Private Trip Request/Offer, cancellation request | Belum ada runtime module |
| Payment | PaymentObligation, instruksi Midtrans, callback/Get Status, PaymentTransaction, PaymentException, refund/payout; PaymentSubmission/PaymentVerification hanya generic manual-payment extension | Belum ada runtime module lengkap pada `main`; adapter Midtrans dan orchestration runtime tetap gerbang terpisah |
| Operations | Participant manifest, TripExecution, checklist, Departure History | Belum ada runtime module |
| Crew | CrewProfile dan roster administratif Departure | M2E CrewProfile Admin, private-contact audit, DepartureCrewRosterEntry, history snapshot, dan concurrency tests tersedia pada `main`; CrewAssignment tidak digunakan pada NUN V1; Admin UI tetap terpisah |
| Finance | Expense, adjustment, reconciliation matches/reversals, reports | M3C reconciliation, M3E Expense Void, dan M3F FinanceAdjustment create/reversal backend tersedia pada `main`; Finance frontend, M3D export/archive, parser provider, dan production importer provisioning tetap terpisah |
| Outbox / Notification | Durable post-commit work, delivery attempts, provider adapters | Belum ada runtime module |
| Audit | AuditEvent, sensitive-read/disclosure trace, redaction | Fondasi writer awal ada pada Identity; coverage domain belum lengkap |

Status di atas adalah baseline dokumentasi yang harus diverifikasi ulang terhadap `main` pada setiap audit/PR. Perubahan status wajib didukung file runtime, test, authorization, dan CI; tidak boleh disimpulkan dari schema atau dokumen.

## 4. API bootstrap, Health, dan Database

### Kepemilikan

API adalah satu NestJS backend untuk public website dan Admin Dashboard. AppModule mengimpor feature modules secara eksplisit. Database package menjadi satu-satunya package koneksi Prisma/PostgreSQL. Shared request context menyediakan request ID, correlation context, dan actor context.

### Use case dan kontrak

- Bootstrap konfigurasi, request pipeline, DTO validation, centralized exception mapping, CORS/security headers, authentication dan authorization.
- Liveness memeriksa proses; readiness memeriksa dependency kritis seperti database.
- Prisma migrations menjadi jalur perubahan schema; setiap migration direkonsiliasi dengan Prisma Schema, Logical Schema, Data Dictionary, DDL Design, dan catalog assertions.
- Transaction boundary berada pada application use case; SQL constraint/trigger tetap menjadi lapisan integritas.

### Pengujian penerimaan

Readiness gagal saat PostgreSQL tidak tersedia; liveness tidak bergantung pada database; request ID konsisten; unknown DTO fields ditolak; error tidak membocorkan stack/query/secret/PII; migration clean deploy dan catalog assertions lulus; shutdown menutup koneksi.

## 5. Identitas dan Akses

### Kepemilikan dan use case

Memiliki staff users, credentials, sessions, roles, permissions, user-role assignment, MFA credentials/recovery, step-up, serta authorization decisions. Bookers, booking participants, dan crew profiles adalah identitas domain berbeda.

Kasus penggunaan minimum: login/logout/me, session revoke/revoke-all, initial Owner provisioning/invitation, password reset/rotation, MFA enrollment/verify/challenge/recovery/rotation/revoke, step-up, user lifecycle, role/permission assignment, permission evaluation, dan resource-scope checks.

### Invariant keamanan

- Session token acak hanya dikirim melalui secure HttpOnly cookie; database menyimpan hash.
- MFA-enabled user tidak memperoleh session penuh hanya dengan password.
- MFA_PENDING challenge memiliki expiry pendek tersendiri.
- TOTP counter yang diterima harus dikonsumsi atomik; replay dan parallel replay ditolak.
- Recovery code disimpan sebagai hash dan dikonsumsi single-use secara atomik.
- Login/MFA/recovery rate limit harus durable lintas instance.
- Cookie-authenticated mutation wajib memakai synchronizer CSRF token terikat session/capability plus exact Origin dan strict Referer fallback hanya bila Origin tidak ada; missing token atau Origin/Referer tidak valid ditolak. `SameSite`/Fetch Metadata hanya defense-in-depth. `main` saat ini baru mengimplementasikan Origin/Referer middleware; synchronizer token tetap production blocker.
- `TRUST_PROXY` adalah satu-satunya konfigurasi proxy yang didukung (default trust 0); hanya trusted hop/CIDR yang boleh memasok forwarded headers. Edge strips/re-writes forwarded headers dan direct-to-app access diblokir. TRUSTED_PROXY_HOPS bukan alias yang didukung.
- Worker memakai principal non-human per workload class dan instalasi, dibentuk dari trusted bootstrap atau authenticated workload channel; queue payload/actor_reference bukan credential. Worker tidak memperoleh Admin session atau privilege lintas instalasi.
- Sensitive actions memerlukan step-up dan freshness check.
- Perubahan akses dan sensitive read/disclosure diaudit; secret/token/PII tidak masuk log/audit metadata.

### Pengujian penerimaan dan penghambat

Uji login/session lifecycle, suspended user, challenge expiry, TOTP replay/race, recovery single-use/rotation/rollback, step-up freshness, CSRF/Origin matrix, durable rate limit, permission deny, resource-scope deny, audit redaction, dan audit failure. PR #29 menutup replay, challenge, recovery rotation, durable rate limit dan index catalog; CI #181/#182 lulus. Full browser E2E, session revocation lifecycle lanjutan, key provisioning/restore/rotation tetap production gates.

## 6. CMS dan Media

### Ownership dan use case

CMS memiliki Page/PageRevision statis, SiteConfiguration dan revision-nya, Navigation, FAQ, record sumber Gallery, asosiasi media revision, template registry, lifecycle publikasi, dan proyeksi baca CMS publik. CMS juga memiliki katalog profil Tim/Pemandu terstruktur melalui TeamMemberProfile, TeamMemberProfileRevision, dan TeamMemberProfileRevisionMedia; modul ini terpisah dari Crew operasional dan bukan Page generic. MediaModule memiliki MediaAsset/MediaAssetUploadIntent, metadata dan storage lifecycle, object-version pinning, scanner, delivery, serta MakeMediaPublic approval. CMS, Catalog, Payment, Refund, dan Finance mengonsumsi typed Media application ports dan tetap memiliki relasi owner/source mereka sendiri. Rancangan rinci mengikuti [Spesifikasi Modul Profil Tim dan Pemandu](./team-guide-profile-specification.md).

Catalog memiliki TravelProduct/TravelProductRevision serta seluruh relasi produk/harga/jadwal. Halaman detail Open Trip/Private Trip publik merupakan halaman TravelProduct milik Catalog, bukan Page CMS kedua. CMS boleh menggunakan CatalogPublishedReadPort untuk kartu produk homepage, tetapi tidak boleh menulis tabel Catalog.

CMS V1 merupakan konten terstruktur dengan template tetap yang dimiliki kode. Admin hanya mengisi field yang diizinkan dan daftar berulang yang didukung; Admin tidak dapat membuat komponen, mengubah urutan section, atau membangun layout bebas. Tidak ada runtime Article/page builder pada V1.

Use [CMS Runtime Implementation Specification](../implementation/cms-runtime-implementation-specification.md) as the detailed implementation source of truth.

### Invariants

- Page, TravelProduct, dan SiteConfiguration menggunakan `current_draft_revision_id` dan `published_revision_id`; composite FK owner/revision, deferred pointer trigger, dan partial unique index satu draft sudah tersedia pada schema.
- `PageRevision.content_snapshot` menyimpan schemaVersion/templateVersion dan field terstruktur yang ditetapkan template. Template registry dimiliki kode.
- State publik Navigation/FAQ/header/footer dibekukan pada SiteConfigurationRevision; API publik tidak pernah membaca row sumber yang masih dapat diubah secara langsung.
- TravelProduct public presentation is owned by Catalog and frozen in TravelProductRevision.
- Pengeditan draft tidak mengubah response publik sebelum publish. Revision PUBLISHED/SUPERSEDED tetap immutable.
- Publish berlangsung atomik bersama pembaruan pointer owner, AuditEvent, dan OutboxMessage.
- MediaModule memiliki `MediaAsset.storage_key` yang opaque; CMS tidak memiliki MediaAssetRepository atau akses SDK storage. Pengiriman publik mensyaratkan purpose CMS_CONTENT atau CATALOG_CONTENT + CLEAN + PUBLIC + asosiasi ke revision yang sedang dipublikasikan oleh domain terkait. Media PRIVATE/RESTRICTED/evidence tidak pernah dikirim ke publik.
- Schema purpose MediaAsset dan MediaAssetUploadIntent beserta guard asosiasi/publikasi sudah digabung melalui SG-008 PR #46; runtime masih menunggu preflight target serta adapter provider/scanner.
- GalleryAlbum/GalleryItem merupakan record sumber, bukan pemilik publikasi publik mandiri.
- Penyimpanan media menggunakan MediaStoragePort milik MediaModule yang netral provider; CMS memanggil typed Media application ports dan tidak mengakses storage SDK atau menulis lifecycle MediaAsset.

### Pengujian penerimaan

Validasi allowlist dan schema version template; pemisahan draft/public; optimistic concurrency; integritas pointer owner/revision; atomicity publish/unpublish; rollback audit/outbox; snapshot navigasi/FAQ SiteConfiguration; slug redirect; karantina media dan kepercayaan scanner; gerbang delivery CLEAN/PUBLIC/published-association; larangan pengungkapan evidence privat; retensi referensi media historis; isolasi kepemilikan Catalog; invalidasi cache dan retry outbox.


## 7. Katalog Destinasi dan Pricing

### Ownership dan use case

Catalog memiliki destination, travel product, experience category/format, fasilitas, requirements, safety notes, product media, serta itinerary variants. Pricing memiliki package, package inclusions, add-ons, Meeting Point pricing configuration, quotation lines, kalkulasi, dan price snapshots sesuai schema ownership.

Use case Catalog: create/edit product draft, manage destination/category/format, facilities/requirements/safety/gallery, itinerary variants, dan publish catalog revision. Use case Pricing: manage package slots A/B/C, inclusion, add-on, Meeting Point configuration, quote calculation, dan immutable price snapshot.

### Invariants

- Maksimum tiga package slot A/B/C per product; code tidak bermakna urutan harga/tingkat layanan.
- Package inactive/unpublished tidak dapat dipilih pada Booking baru; package historis diarsipkan, bukan dihapus.
- Inclusion termasuk harga package; add-on merupakan pilihan tambahan.
- Public catalog tidak membaca mutable draft relations.
- Itinerary variant harus kompatibel secara eksplisit dengan product/package/Meeting Point.
- Harga dihitung backend menggunakan decimal/currency; payload frontend bukan sumber total.
- Penyesuaian harga Meeting Point disimpan fleksibel. Default V1 nol; bila NUN kelak mengaktifkan nilai non-nol, nilai dan cakupan per peserta/per Booking dicatat pada konfigurasi serta snapshot harga. Ini bukan keputusan yang menghambat desain saat ini.
- Tidak ada merchandise, equipment rental, fleet rental, atau standalone lodging inventory pada V1.

### Acceptance tests

Package uniqueness/limit, inactive package rejection, snapshot setelah master edit, inclusion/add-on arithmetic, currency precision, Meeting Point/itinerary compatibility, unpublished isolation, price tampering, dan publish conflict.

## 8. Scheduling, Departure, dan Capacity

### Ownership dan use case

Scheduling memiliki Departure, schedule/status, Meeting Point availability mapping, capacity unit/total, allocations, releases, dan reconciliation. Booking meminta alokasi melalui interface Scheduling; tidak mengubah counter langsung.

Kasus penggunaan: create/update Departure, assign Meeting Points, query availability, allocate/release capacity, reconcile allocations, operator cancellation/reschedule, dan bagian scheduling dari Private Trip conversion.

### Invariants

- Open Trip memakai unit kapasitas peserta.
- Private Trip memakai unit GROUP; satu Booking/group mengalokasikan satu GROUP unit, participant_count tetap dicatat terpisah.
- Alokasi atomik, idempoten, dan mencegah oversell saat concurrent requests.
- Release idempoten dan tidak ditentukan otomatis oleh status refund/DP forfeiture.
- Open Trip Meeting Point dipetakan pada Departure; Private Trip Meeting Point berasal dari accepted Offer snapshot.
- Status Departure operator cancellation berbeda dari customer cancellation.

### Acceptance tests

Concurrent last-seat allocation, duplicate idempotency key, rollback saat Booking gagal, release replay, participant-count adjustment, group capacity, invalid Meeting Point, product/package mismatch, operator cancellation, dan Private Trip conversion.

## 9. Booking dan Private Trip

### Ownership dan use case

Booking memiliki booker/booking references, participant records, selected product/departure/package/Meeting Point, price/terms/itinerary snapshots, lifecycle, cancellation request/decision. Private Trip Request/Offer/revision berada pada domain Booking sesuai schema.

Kasus penggunaan: membuat Open Trip Booking, mengumpulkan data tiap peserta, membuat snapshot transaksi, membuat Private Trip Request, menerbitkan/merevisi/mengirim Offer, menerima/menolak/kedaluwarsa, mengonversi Offer secara atomik, mencatat/memutuskan cancellation request, menangani expiry, dan reschedule.

### Invariants

- Satu Booking V1 memiliki satu produk utama, satu Departure, beberapa peserta, dan optional trip-attached add-ons; tidak ada multi-trip cart.
- Setiap participant adalah record individual dengan stable opaque reference; bukan nama/NIK/payment transaction ID.
- Booking reference immutable dibuat saat Booking tercipta.
- Snapshot tidak berubah karena master data diedit.
- Cancellation request tidak otomatis membatalkan Booking, melepas kapasitas, atau membuat payout.
- Maksimum satu active submitted/under-review cancellation request per Booking.
- Offer harus konsisten dengan Request, product, currency, participant count, schedule, Meeting Point, itinerary, dan accepted price.
- Offer conversion atomik; hanya satu Offer revision per Request dapat diterima.

### Acceptance tests

Pembuatan Booking idempoten, integritas peserta/snapshot, kompatibilitas product/package/Meeting Point/itinerary, transisi pembatalan, penerimaan Offer bersamaan, satu Booking per Offer, ketidakcocokan Request/Offer, replay setelah expiry, pemindahan kapasitas saat reschedule, dan kontrol akses PII.

Kebijakan pembatalan/refund peserta telah dikonfirmasi: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, di bawah H-7 sampai H-0 0% dari nominal yang telah dibayar peserta terkait; reschedule maksimal satu kali minimal H-7, gratis, harga sama, sesuai ketersediaan. SLA refund publik belum dijanjikan. Pelepasan kapasitas dan pemodelan exception under/overpayment merupakan pekerjaan engineering ZiroCraft, bukan pertanyaan kebijakan untuk NUN.

## 10. Pembayaran dan Refund

### Ownership dan use case

Payment memiliki PaymentObligation, instruksi Midtrans, callback/Get Status, PaymentTransaction yang diakui, PaymentException/receipt resolution, Refund lifecycle, RefundPayout, dan payout attempts. PaymentSubmission/PaymentVerification hanya ekstensi generik pembayaran manual untuk instalasi lain dan tidak digunakan pada NUN V1 Midtrans. Finance mengonsumsi fakta Payment; tidak mengubahnya.

Use case: membuat obligation, menghitung due amount, menerbitkan instruksi Midtrans, menerima callback provider tervalidasi, memeriksa status melalui Get Status, mencatat PaymentException untuk dana yang belum dapat diakui, melakukan rekonsiliasi Admin atas dana nyata, mencatat/menyetujui/menolak Refund, mencatat payout dan proof/reference, serta menyediakan kontrak baca rekonsiliasi. Tidak ada upload bukti pembayaran pelanggan pada NUN V1.

### Invariants

- FULL = satu tahap 100%.
- Satu Booking memiliki satu PaymentObligation dan transaksi provider agregat untuk total tagihan. Setiap transaksi yang diakui memiliki ledger alokasi immutable per peserta; ledger bukan transaksi provider atau status kewajiban individual, tetapi menjadi sumber perhitungan paid-share, saldo, refund, dan forfeiture.
- DEPOSIT_AND_BALANCE = satu DP agregat tepat 50% dari grand total, lalu satu pelunasan akhir seluruh sisa kewajiban.
- Backend menghitung grand total dari trusted pricing snapshot. Client hanya mengirim `paymentPlan`; untuk DEPOSIT_AND_BALANCE, backend menghitung `depositAmount` tepat 50% secara otomatis. Client tidak boleh mengirim `depositPercentage` atau `depositAmount`. M1B pada `main` telah mengganti CHECK legacy menjadi invariant DP tepat 50%; tidak diperlukan migration tambahan untuk batas DP. Populated-database preflight tetap wajib mendeteksi nominal historis yang tidak sesuai dan berhenti tanpa mengubah fakta uang. Backend menghitung balance dari nominal DP yang diakui; nilai browser bukan sumber kebenaran.
- Satu recognized transaction per obligation/stage.
- Callback/provider event yang sama diproses idempoten dan tidak dapat menghasilkan transaksi recognized duplikat. Pengajuan ulang hanya berlaku pada ekstensi generic manual-payment untuk instalasi lain; NUN V1 tidak menggunakan PaymentSubmission.
- Under/overpayment menjadi exception review, bukan auto-PAID.
- Untuk NUN V1, callback Midtrans tervalidasi atau rekonsiliasi Admin atas dana nyata menghasilkan fakta pembayaran; tidak ada customer submission/verifikasi bukti. PaymentSubmission/PaymentVerification hanya fakta terpisah pada ekstensi generic manual-payment untuk instalasi lain.
- Persetujuan Refund bukan bukti bahwa dana telah dikirim. Hanya payout sukses yang dihitung sebagai uang keluar.
- Refund PAID hanya setelah tepat satu RefundPayout sukses dengan amount sama persis dengan approved_amount serta bukti/reference tersedia; payout kedua untuk Refund yang sama ditolak oleh UNIQUE `refund_payouts_one_success_per_refund_uq` yang tersedia pada `main` melalui M1D.
- Batas maksimum Refund diperiksa secara atomik dengan mengunci sumber pembayaran kanonis.
- Refund peserta mengikuti immutable policy calculation snapshot: H-14 atau lebih awal 100%, H-13 sampai H-7 50%, H-6 sampai H-0 0% dari paid-share peserta terkait; backend menghitung nominal eligible dan Admin hanya approve nominal itu secara penuh atau reject. Satu Refund yang disetujui memiliki satu payout sukses; payout sukses lebih dari satu untuk Refund yang sama tidak diaktifkan.
- Pembatalan oleh NUN: refund 100% dana diterima atau reschedule tanpa biaya. Pembatalan peserta: H-14+ 100%, H-13 sampai H-7 50%, di bawah H-7 0% dari nominal yang dibayar; reschedule satu kali minimal H-7, gratis, harga sama.

### Acceptance tests

Nominal tahap Payment, derivasi nominal/status agregat (`UNPAID`/`PARTIALLY_PAID`/`PAID`), Booking `CONFIRMED` dengan PaymentObligation `PARTIALLY_PAID`, alokasi ledger internal per peserta yang jumlahnya sama dengan transaksi agregat tanpa membuat transaksi provider atau status pembayaran publik individual, batch adjustment zero-sum, callback/provider event duplikat atau bersamaan, keunikan transaksi, exception receipt under/overpayment, signature/replay Midtrans, race batas refund, retry payout gagal, bukti payout, agregat PAID, dan isolasi pembacaan Finance. Tidak ada customer PaymentSubmission test pada NUN V1.

## 11. Operations dan Kru

### Ownership dan use case

Operations menyediakan manifest peserta, TripExecution, checklist ON_TRIP/POST_TRIP, operational event, Departure History, dan `DepartureCrewRosterEntry` sederhana per Departure. Modul Crew hanya memiliki katalog `CrewProfile` yang dipilih Admin pada roster. Model `CrewAssignment` yang mungkin masih ada pada schema `main` tidak digunakan/dibuat dalam V1; tidak ada actual/planned assignment lifecycle, confirmation state, source linkage, overlap/buffer engine, atau handoff otomatis ke TripExecution. CrewProfile bukan otomatis akun staf.

Use case: menyusun manifest dari Booking CONFIRMED dan CapacityAllocation yang memenuhi syarat, mengelola roster Departure, memulai/memperbarui/menyelesaikan TripExecution, mengelola checklist eksekusi/catatan insiden, dan memfinalisasi Departure History yang immutable. Tidak ada workflow attendance/check-in atau keberangkatan aktual.

### Invariants

Manifest berisi peserta terdaftar dari Booking CONFIRMED dengan CapacityAllocation eligible; manifest bukan catatan kehadiran fisik. NUN mengonfirmasi kehadiran dan mengoordinasikan peserta di luar Core. Participant PII hanya untuk role/permission berwenang. Crew profile, assigned crew, dan staff account tetap terpisah. Departure History adalah operational snapshot, bukan AuditEvent atau Restricted Evidence Archive. Koreksi history harus berupa controlled correction event.

### Acceptance tests

Manifest aggregation, confirmed Booking/allocation eligibility, crew assignment authorization, invalid lifecycle transition, finalization, immutable history, PII masking/full access, dan private evidence denial.

## 12. Finance

### Ownership dan use case

Finance memiliki Expense, append-only FinanceAdjustment, ReconciliationRecord, ReconciliationReversal (full unmatch only), dan reports. Finance reads remain source-domain read-only. Reconciliation create/reverse serializes on canonical source lock; source ceiling uses net unreversed matches; original statement-line identity remains reserved after reversal. SYSTEM_IMPORT is an internal workload command with immutable batch/row/hash/workload provenance and mandatory idempotency. Finance membaca Booking/Payment facts melalui interface read-only, termasuk PaymentException queue/application/resolution, RefundPayout, dan RefundPayoutException VERIFIED sebagai exceptional refund cash-out source.

Use case: mencatat/membatalkan Expense, membuat adjustment/reversal, merekonsiliasi statement dengan committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, atau finalized PaymentExceptionResolution RETURN_FUNDS, dan menyusun laporan dengan definisi terpisah untuk booking value, kas yang diakui, outstanding obligation, Refund requested/approved/paid, Expense, adjustment, dan reconciled amount. Pembayaran dan saldo kewajiban provider ditampilkan agregat per Booking. Ledger alokasi internal per peserta tersedia bagi Finance/Admin berizin untuk menghitung paid-share, sisa kewajiban, refundable ceiling, dan forfeiture; tidak ada transaksi provider atau PaymentObligation individual per peserta.

### Invariants

Finance tidak mengubah Booking, Payment verification, PaymentTransaction, PaymentException, Refund approval, atau payout. Booking value bukan otomatis cash received atau formal accounting revenue. Expense void membutuhkan reason/audit. Reconciliation hanya mengikat satu typed canonical source (PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, atau finalized PaymentExceptionResolution RETURN_FUNDS), tidak boleh melebihi nominal source tersebut, dan harus menggunakan lock order konsisten. General ledger, pengakuan pendapatan, pajak, kebijakan kas/akrual, dan periode penutupan berada di luar V1 sampai diputuskan.

### Acceptance tests

Finance permission isolation, expense void audit, append-only adjustment, concurrent reconciliation ceiling, report arithmetic, dan source facts read-only.

## 13. Outbox, Notifikasi, dan Audit

### Outbox / Notification

Outbox menyimpan pekerjaan eksternal secara atomik dengan transaksi sumber. Worker menggunakan workload identity, melakukan claim/lease aman untuk multi-instance, lalu mengirim setelah commit. Notification memiliki delivery state/attempt append-only dan provider adapters. Admin hanya memantau metadata/error yang telah disanitasi; replay hanya untuk DEAD_LETTER dengan permission `outbox.replay`, fresh MFA step-up, reason, dan Idempotency-Key. Replay tidak mengubah event/payload/aggregate/deduplication identity. NotificationTemplate dikelola terpisah melalui `notification.template.read/manage`; `(code, channel)` unik, channel/content allowlist, create/update idempotent, PUT memakai `expectedUpdatedAt`, dan seluruh perubahan diaudit. EMAIL/IN_APP adalah channel otomatis awal; WHATSAPP/SMS memerlukan implementasi/konfigurasi terpisah, dan koordinasi WhatsApp NUN tetap manual.

Invariant: tidak ada efek samping eksternal sebelum commit; retry memakai bounded backoff + jitter; consumer/provider idempoten bila didukung; exactly-once delivery tidak diasumsikan; poison event menghasilkan dead-letter/alert; delivery state tidak mengubah source of truth Booking/Payment. Payload minimal dan tidak mengandung secret, token, full NIK, evidence, atau PII tidak perlu.

Acceptance tests: atomic enqueue, double-claim prevention, lease reclaim/stale owner, retry/backoff, poison event, duplicate delivery, controlled replay/idempotency, template validation/concurrency, no send before commit, consumer idempotency, channel activation, dan payload redaction.

### Audit

AuditEvent menjawab siapa melakukan apa, pada objek mana, kapan, request mana, dan hasilnya. AuditEvent berbeda dari operational history, Departure History, dan Restricted Evidence Archive. Pembacaan/pengungkapan sensitif, perubahan permission, verifikasi pembayaran, keputusan Refund, publikasi, penyesuaian Finance, akses evidence, dan tindakan keamanan harus diaudit. Redaction menggunakan allowlist; append-only diperkuat database grants; operasi yang wajib fail-closed dibatalkan jika audit gagal.

Acceptance tests: event coverage, redaction/leak tests, append-only/tamper denial, sensitive-read authorization, audit failure behavior, dan correlation ID.

## 14. Aturan transaksi dan dependensi lintas domain

- Booking orchestration meminta capacity allocation ke Scheduling dan payment obligation ke Payment melalui kontrak aplikasi.
- Acceptance Private Trip mengikuti urutan lock dan alur transaksi pada Transaction Specifications; Request/Offer/Departure/Booking/Capacity/Payment tidak boleh dipecah menjadi keberhasilan parsial.
- Payment verification membuat recognized PaymentTransaction dan memicu Booking transition melalui use case terorkestrasi, bukan direct table update dari Finance.
- Keputusan pembatalan, pelepasan kapasitas, dan payout Refund merupakan keputusan/fakta yang terpisah.
- Finance hanya membaca fakta uang otoritatif dan mencatat fakta Finance sendiri.
- Outbox enqueue berada pada transaksi sumber; delivery terjadi sesudah commit.
- Lock order canonical dari Transaction Specifications wajib dipatuhi. Setiap perubahan urutan lock harus disertai analisis deadlock dan concurrency tests.

## 15. Kriteria kesiapan setiap modul

Sebelum implementasi dimulai, checklist berikut harus terpenuhi:

1. Tabel yang dimiliki dan tabel yang hanya dibaca sudah dipetakan.
2. Use case dan actor/permission matrix sudah lengkap.
3. API contract memiliki request/response/error/idempotency dan tidak bertentangan dengan product rules.
4. State machine dan valid transition sudah cocok dengan Status Lifecycle Catalog.
5. Transaction boundary, lock order, retry, rollback, dan outbox effects sudah jelas.
6. Negative authorization, PII/evidence boundary, dan audit requirements sudah jelas.
7. Keputusan bisnis terbuka ditandai sebagai blocker hanya untuk fitur/policy yang membutuhkannya; jangan menebak.
8. Acceptance tests dan migration/catalog impacts sudah ditentukan.

## 16. Kriteria penyelesaian setiap modul

- Controller/DTO/use case/repository/provider adapter mengikuti batas tanggung jawab.
- OpenAPI dan API Contract aktual disinkronkan.
- Permission checks ada di backend dan diuji dengan negative cases.
- PostgreSQL integration tests membuktikan constraint, trigger, transaksi, dan rollback.
- Idempotency, retry, dan concurrency tests tersedia untuk operasi kritis.
- Audit/redaction dan resource-scope access diuji.
- Logs/metrics/traces tidak mengandung secret atau PII berlebih.
- CI lint, typecheck, unit/integration tests, migration/catalog assertions, dan build lulus.
- Dokumentasi modul, API, lifecycle, schema, dan status implementasi diperbarui dalam PR yang sama.


## 17. Kesenjangan schema yang memblokir implementasi domain terkait

API/use-case blueprint mengidentifikasi gap schema yang tidak boleh diselesaikan dengan workaround di service:

| Gap / work item | Defined change or required work | Modul terdampak |
|---|---|---|
| SG-001 | BookingParticipant direct-checkout persistence audit | Booking / public checkout participant forms |
| SG-003 | No PRE_TRIP persistence; execution checklist scope limited to ON_TRIP/POST_TRIP | Operations / execution checklist templates |
| SG-004 | Minimal DepartureCrewRosterEntry | Crew / Departure roster |
| SG-005 | RateLimitBucket atau durable adapter setara | Identity / abuse protection |
| SG-006 | Remove or justify challenge expiry index with real cleanup query | Identity / MFA |

Detail field, constraint, transaksi, pengujian, dan keputusan yang belum ditetapkan ada pada [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md). Persistence roster SG-004 memiliki kontrak target yang sudah ditentukan, tetapi belum ditambahkan ke Prisma atau migration pada `main`; entri lain menjelaskan pengecualian eksplisit atau pekerjaan schema yang sudah selesai.


## Urutan implementasi

Gunakan [Matriks Kesiapan Implementasi V1](./implementation-readiness-matrix.md) sebagai gerbang dan urutan resmi setelah audit Docs-First ditutup dan implementasi diotorisasi. Blueprint modul ini menjelaskan target; matriks membedakan target tersebut dari runtime/schema yang benar-benar tersedia pada `main`.
