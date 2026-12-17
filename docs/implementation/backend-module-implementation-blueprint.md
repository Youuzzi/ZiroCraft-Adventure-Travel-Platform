# Cetak Biru Implementasi Modul Backend

> Status: spesifikasi implementasi V1. Dokumen ini melengkapi desain domain/schema/API yang sudah ada. Semua endpoint yang belum memiliki controller, DTO, authorization, OpenAPI, dan integration test pada main tetap berstatus rancangan. Tidak ada bagian dokumen ini yang mengklaim modul bisnis sudah berjalan.

> **Status tracking:** peta runtime di §3 dan catatan implementasi/evidence adalah snapshot berdasarkan baseline yang dirujuk. Tracker progres terkini berada pada [Implementation Progress Checklist](./implementation-progress-checklist.md); ownership dan acceptance normatif tetap dimiliki blueprint serta dokumen canonical terkait.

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
| Identity and Access | Staff account, credential, session, RBAC, MFA, step-up | Fondasi Identity/MFA, invitation/password-reset, IAM-014 role catalog/assignment + grant/revoke ADMIN, serta First Owner bootstrap command tersedia pada `main` setelah PR #137 di-merge; staff lifecycle/session revoke-all dan production provisioning tetap terpisah |
| Database | Prisma client, migrations, PostgreSQL access | Package/schema/migrations tersedia |
| CMS | Structured content, revisions, publication, navigation/FAQ/gallery, dan direktori profil publik Tim/Pemandu | `main`: CMS Page runtime untuk lima template tetap, TeamMemberProfile Admin/Public, dan integrasi Media tersedia. SiteConfiguration management, navigasi/FAQ/Gallery management API, UI Admin/website, serta staging/E2E deployment masih terpisah |
| Media | MediaAsset/MediaAssetUploadIntent, object storage/version lifecycle, scanner, delivery, public-delivery approval, cleanup | `main`: Media Runtime lokal tersedia, mencakup filesystem persisten, ClamAV, safe variants, public delivery, MakeMediaPublic, MediaCleanupWorker, MediaCacheInvalidationWorker untuk provider mode (bukan worker aktif yang diperlukan pada filesystem lokal V1), serta retention assignment khusus MEDIA_ASSET. Generic Booking/Participant retention, Finance archive, provider mode, UI, dan bukti staging/VPS tetap terpisah |
| Destination Catalog | Destination, travel product, format/category, facilities, requirements, itinerary | Subset Catalog Media API tersedia pada `main`; Destination/TravelProduct/product/package runtime belum tersedia |
| Pricing | Packages, inclusions, add-ons, Meeting Point pricing, quote/snapshot | Belum ada runtime module |
| Scheduling | Departure, availability, capacity, allocation/release | Belum ada runtime module |
| Booking | Booking, participants, Private Trip Request/Offer, cancellation request | Belum ada runtime module |
| Payment | PaymentObligation, instruksi Midtrans, callback/Get Status, PaymentTransaction, PaymentException, refund/payout; PaymentSubmission/PaymentVerification hanya generic manual-payment extension | Belum ada runtime module lengkap pada `main`; adapter Midtrans dan orchestration runtime tetap gerbang terpisah |
| Operations | Participant manifest, TripExecution, checklist, Departure History | Belum ada runtime module |
| Crew | CrewProfile dan roster administratif Departure | M2E CrewProfile Admin, private-contact audit, DepartureCrewRosterEntry, history snapshot trigger, service tests, dan PostgreSQL behavior test tersedia pada `main`; test yang diperiksa tidak membuktikan race concurrent add/change roster terhadap deactivation; CrewAssignment tidak digunakan pada NUN V1; Admin UI tetap terpisah |
| Finance | Expense, adjustment, reconciliation matches/reversals, reports | M3C reconciliation, M3E Expense Void, dan M3F FinanceAdjustment create/reversal backend tersedia pada `main`; Finance frontend, M3D export/archive, parser provider, dan production importer provisioning tetap terpisah |
| Outbox / Notification | Durable post-commit work, delivery attempts, provider adapters | `main` memiliki `IdentityEmailDeliveryWorker` terbatas untuk invitation/password-reset; dispatcher umum lintas domain, generic NotificationDelivery/provider adapters, serta controlled Admin replay/template workflow belum tersedia sebagai runtime lengkap |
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
- Cookie-authenticated mutation wajib memakai synchronizer CSRF token terikat session/capability plus exact Origin dan strict Referer fallback hanya bila Origin tidak ada; missing token atau Origin/Referer tidak valid ditolak. `SameSite`/Fetch Metadata hanya defense-in-depth. `origin/main` menyediakan `CsrfTokenService` dan `CsrfGuard`, mengembalikan token pada login/session response, serta menerapkan guard eksplisit pada route mutasi Identity dan Finance Reconciliation. Controller CrewProfile dan CrewRoster M2E yang diperiksa hanya memasang `SessionAuthGuard`/`PermissionsGuard` dan tidak memasang `CsrfGuard`; tidak ditemukan global `APP_GUARD` CSRF pada AppModule/main. Karena itu, synchronizer-token coverage untuk mutasi Crew M2E belum terbukti dan tidak memenuhi kontrak ini berdasarkan bukti yang diperiksa. Ini gap implementasi `main` untuk ditindaklanjuti pada audit Security/API; audit route lain juga tetap terbuka.
- `TRUST_PROXY` adalah satu-satunya konfigurasi proxy yang didukung (default trust 0); hanya trusted hop/CIDR yang boleh memasok forwarded headers. Edge strips/re-writes forwarded headers dan direct-to-app access diblokir. TRUSTED_PROXY_HOPS bukan alias yang didukung.
- Worker memakai principal non-human per workload class dan instalasi, dibentuk dari trusted bootstrap atau authenticated workload channel; queue payload/actor_reference bukan credential. Worker tidak memperoleh Admin session atau privilege lintas instalasi.
- Sensitive actions memerlukan step-up dan freshness check.
- Perubahan akses dan sensitive read/disclosure diaudit; secret/token/PII tidak masuk log/audit metadata.

### Pengujian penerimaan dan penghambat

Uji login/session lifecycle, suspended user, challenge expiry, TOTP replay/race, recovery single-use/rotation/rollback, step-up freshness, CSRF/Origin matrix, durable rate limit, permission deny, resource-scope deny, audit redaction, dan audit failure. PR #29 menutup replay, challenge, recovery rotation, durable rate limit dan index catalog; CI #181/#182 lulus. Full browser E2E, session revocation lifecycle lanjutan, key provisioning/restore/rotation tetap production gates.

## 6. CMS dan Media

### Ownership dan use case

CMS memiliki Page/PageRevision statis, SiteConfiguration dan revision-nya, Navigation, FAQ, record sumber Gallery, asosiasi media revision, template registry, lifecycle publikasi, dan proyeksi baca CMS publik. CMS juga memiliki katalog profil Tim/Pemandu terstruktur melalui TeamMemberProfile, TeamMemberProfileRevision, dan TeamMemberProfileRevisionMedia; modul ini terpisah dari Crew operasional dan bukan Page generic. MediaModule memiliki MediaAsset/MediaAssetUploadIntent, metadata dan storage lifecycle, object-version pinning, scanner, delivery, serta MakeMediaPublic approval. CMS, Catalog, Payment, Refund, dan Finance mengonsumsi typed Media application ports dan tetap memiliki relasi owner/source mereka sendiri. Rancangan rinci mengikuti [Spesifikasi Modul Profil Tim dan Pemandu](frontend-integration-specification.md).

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
| SG-006 | Remove or justify challenge expiry index with real cleanup query | Identity / MFA |

Detail field, constraint, transaksi, pengujian, dan keputusan yang belum ditetapkan ada pada [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md). SG-004 (Departure crew roster) dan SG-005 (durable rate limit) telah tersedia pada `main`, bukan lagi blocker schema. SG-004 mencakup persistence dan backend CRUD M2E; SG-005 mencakup bucket PostgreSQL dan layanan rate limit. Periksa deployment/configuration dan acceptance evidence pada dokumen terkait sebelum menyatakan kesiapan operasional. SG-006 tetap tercantum sebagai work item sampai query cleanup dan kebutuhan index diverifikasi.


## Urutan implementasi

Gunakan [Matriks Kesiapan Implementasi V1](./implementation-readiness-matrix.md) sebagai gerbang dan urutan resmi setelah audit Docs-First ditutup dan implementasi diotorisasi. Blueprint modul ini menjelaskan target; matriks membedakan target tersebut dari runtime/schema yang benar-benar tersedia pada `main`.

## Durable module sequencing dan dependency principles

<!-- consolidated-sections: docs/implementation/v1-implementation-workplan.md -->

> Dipetakan dari sumber dengan pemilihan section menurut ownership arsitektur. Provenance dan source tetap dipertahankan sampai AC-MAP/AC-REM diverifikasi.

### 1. Prinsip pelaksanaan

- `main` adalah sumber kebenaran untuk schema dan implementasi.
- Implementasi mengikuti kepemilikan domain, kontrak API, batas transaksi, otorisasi, dan pengujian penerimaan.
- Jangan membangun workflow hanya karena aktivitas tersebut terjadi dalam bisnis. Sistem hanya menangani kebutuhan yang memiliki manfaat dan kebutuhan data yang jelas.
- Core tidak mengelola SOP NUN yang dapat dilakukan melalui koordinasi langsung.
- Setiap perubahan schema/runtime harus memperbarui seluruh dokumen terkait dalam satu perubahan yang koheren.
- Status rancangan, schema, runtime, CI, staging, dan production harus dilaporkan secara terpisah.
- Tidak boleh mengklaim fitur tersedia hanya karena model Prisma, migration, endpoint draft, atau dokumen spesifikasi sudah ada.

### 3. Panduan peserta dan koordinasi NUN

- Konten paket dan perlengkapan dikelola melalui CMS/Catalog yang sudah tersedia.
- Tidak ada PRE_TRIP checklist, readiness state, evidence center, approval workflow, atau mandatory READY gate.
- NUN mengirim pengingat, mengonfirmasi rencana kedatangan, menyampaikan titik kumpul, dan menangani peserta melalui komunikasi personal seperti WhatsApp.
- NIK, alamat, dan catatan kesehatan peserta dilindungi sebagai PII pada data Booking; tidak dibagikan ke grup komunikasi biasa. Foto/scan KTP tidak dikumpulkan atau diunggah pada NUN V1; dokumen identitas fisik tetap menjadi tanggung jawab peserta dan tidak disimpan oleh Core.

### 4. Manifest peserta Departure

Manifest merupakan read model dari peserta Booking `CONFIRMED` dengan CapacityAllocation yang masih eligible. Booking `PENDING_PAYMENT`, `CANCELLED`, `EXPIRED`, dan allocation `RELEASED` tidak masuk manifest aktif.

Core V1 tidak menyediakan attendance/check-in, status hadir/tidak hadir, actual-departure tracking, atau attendance correction. Booking confirmation tidak membuat attendance row atau memanggil Operations attendance port. Konfirmasi kehadiran dan koordinasi peserta tetap tanggung jawab NUN.

### 5. Invariant lintas workstream

- ZiroCraft Core tetap brand-neutral; kebijakan khusus NUN merupakan business policy instalasi.
- Public checkout tidak memerlukan customer account, OTP, participant intake link, atau konfirmasi individual peserta.
- Payment mengelola kewajiban dan fakta pembayaran; tidak menulis data Operations.
- Meeting Point dipilih pada alur Booking dari opsi yang dikonfigurasi; pilihan yang disetujui disimpan pada Booking.
- Restricted Evidence terpisah dari MediaAsset dan tidak pernah menjadi media CMS publik.
- Departure History menyimpan snapshot Departure, Booking, dan referensi peserta terdaftar; tidak menyatakan kehadiran fisik.
- TripExecution merepresentasikan pelaksanaan aktual, bukan persiapan PRE_TRIP.
- Departure crew roster adalah satu-satunya fakta penugasan kru yang dikelola sistem pada NUN V1. `CrewAssignment` execution-bound yang sudah ada pada schema `main` tetap deferred; tidak dibuat/dibaca melalui runtime/API V1 dan tidak ada actual/planned assignment lifecycle atau handoff.
- Tidak ada klaim kesiapan production tanpa bukti integrasi, keamanan, operasi, backup/restore, dan deployment.

### 6. Urutan implementasi dan rekonsiliasi status

Urutan ini membedakan runtime yang telah tersedia pada `main`, domain yang masih berupa target, dan bukti deployment yang belum tersedia. Jangan mengulang migration atau schema work yang sudah selesai. Perubahan urutan berikutnya hanya dibenarkan oleh dependensi teknis nyata yang didokumentasikan.

1. **Baseline schema M1A–M3C dan M2E — tersedia pada `main`**
   - M1A menghapus artefak upload KTP dan guard `KTP_FRONT`; NUN V1 tetap input NIK teks.
   - M1B menegakkan DP tepat 50%; M1C/M1D menutup guard integritas Booker dan one-successful-payout sesuai kontrak.
   - M2A menyediakan persistence access grant Booker dan Private Trip; M2D menyediakan lifecycle peserta dan cancellation scope; M2E menyediakan persistence roster kru Departure.
   - M3A menyediakan participant allocation ledger; M3B/M3B2 menyediakan PaymentException dan RefundPayoutException; M3C menyediakan typed reconciliation.
   - Tidak ada pekerjaan migration/persistence untuk item di atas yang boleh dimasukkan kembali sebagai gap `main`. Generic identity-document policy lintas instalasi tetap gap terpisah dan bukan blocker NUN V1.
   - Populated-database preflight dan bukti upgrade pada database target tetap merupakan gerbang deployment, bukan alasan menyatakan migration belum tersedia.
2. **Core Foundation**
   - Identity/Access dan provisioning sesuai gap aktual pada Readiness Matrix.
   - Konfigurasi instalasi, audit, security foundation, dan shared infrastructure.
   - Verifikasi Media Runtime SG-008 pada `main` terhadap preflight database/storage, konfigurasi filesystem/ClamAV, reverse proxy, dan bukti staging/VPS; jangan membuat ulang storage/scanner worker yang sudah tersedia.
3. **Content & Catalog**
   - CMS Page template, revision, preview, publication, serta TeamMemberProfile Admin/Public tersedia pada `main`; SiteConfiguration, navigasi/FAQ/Gallery management API dan integrasi UI masih menjadi gap.
   - Direktori profil tim/pemandu menggunakan TeamMemberProfile + revision/media association pada `main`; Admin UI dan website publik tetap pekerjaan repository frontend terpisah.
   - TravelProduct, destination, package, media association, dan public catalog.
4. **Commercial Engine**
   - Pricing, package inclusion, tier/price rules, Meeting Point adjustment, dan add-on.
5. **Scheduling**
   - Departure, availability, CapacityAllocation, locking, dan expiry/reconciliation yang terkait.
6. **Transaction**
   - Booking, public checkout, akses Booker/Private Trip Request/Offer, PaymentObligation, integrasi checkout dan webhook Midtrans, pencatatan fakta pembayaran, exception/unapplied receipt, refund, dan idempotency. `PaymentSubmission`/verifikasi bukti manual hanya ekstensi generik untuk instalasi lain dan tidak digunakan pada NUN V1.
7. **Operations**
   - Private Trip request/quotation, TripExecution, checklist ON_TRIP/POST_TRIP, manifest read model, Departure History, dan roster kru sederhana.
8. **Finance & Supporting Services**
   - Finance operational recordkeeping/reconciliation dan integrasi pendukung sesuai gap runtime aktual. Typed reconciliation persistence M3C sudah tersedia di `main`; Outbox/notification worker dinilai terpisah berdasarkan bukti implementasi.
9. **Security Hardening & Release Readiness**
   - Security hardening, integration/concurrency/E2E tests, observability, backup/restore, deployment, incident response, dan release readiness.

### 7. Sumber utama

- [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md)
- [Register Audit dan Kematangan Dokumentasi](../documentation-audit-register.md)
- [Blueprint Resolusi Kesenjangan Schema](schema-gap-resolution-blueprint.md)
- [Matriks Kesiapan Implementasi](implementation-readiness-matrix.md)
- [Desain Booking dan Checkout Publik SG-001](booking-public-checkout-design.md)
- [Model Operasional V1](../business/business-workflows.md)
- [Spesifikasi Roster Kru Departure Sederhana SG-004](departure-crew-roster-specification.md)
- [Desain Isolasi Purpose Media SG-008](cms-media-purpose-isolation-design.md)
- [Logical Schema PostgreSQL](../domain/postgresql-logical-schema.md)
- [Data Dictionary PostgreSQL](../domain/postgresql-data-dictionary.md)
- [Desain DDL PostgreSQL](../domain/postgresql-ddl-design.md)
- [Spesifikasi Transaksi](../domain/transaction-specifications.md)

## Context and provenance migrated from Rencana Kerja Implementasi V1 — Schema dan Runtime

<!-- consolidated-preamble: docs/implementation/v1-implementation-workplan.md -->

# Rencana Kerja Implementasi V1 — Schema dan Runtime

> **Gerbang wajib:** pekerjaan runtime modul bisnis belum boleh dimulai sampai audit seluruh dokumentasi selesai, seluruh modul memiliki spesifikasi Product/Business, Domain, Database, API, Application/Integration, Security, dan Testing/Acceptance yang saling konsisten, serta dokumen otoritatif disetujui. Rencana ini adalah urutan implementasi setelah tahap Docs-First ditutup; bukan izin untuk mulai coding sekarang.

Dokumen ini menjadi peta kerja implementasi V1 berdasarkan schema PostgreSQL yang sudah ada, kontrak domain/API, dan keputusan bisnis yang telah dikonfirmasi. Keberadaan schema atau dokumen tidak berarti runtime bisnis sudah tersedia.
