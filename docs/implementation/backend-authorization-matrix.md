# Matriks Authorization Backend V1




> Status: kontrak teknis permission dan resource-scope untuk rancangan implementasi. Dokumen ini tidak menetapkan role assignment final NUN. Permission codes dimiliki ZiroCraft; NUN menentukan staf/role mana yang memperoleh grants sesuai tanggung jawab. Default adalah deny.

## 1. Prinsip enforcement

1. Setiap Admin API terlindungi memerlukan session valid, User ACTIVE, permission yang sesuai, dan resource-scope check.
2. Guard pada controller bukan satu-satunya lapisan: application use case harus memeriksa konteks resource/ownership sebelum membaca atau mengubah data sensitif.
3. Public endpoint hanya boleh mengakses public/published resources. Identifier UUID atau booking reference bukan bukti otorisasi.
4. Permission bersifat granular dan tidak diwariskan implisit. CMS Editor tidak otomatis mendapat Finance, Payment verification, PII, Restricted Evidence, atau Audit.
5. Backend adalah enforcement point. Menyembunyikan menu/tombol frontend bukan kontrol keamanan.
6. Role-to-permission mapping dapat berbeda antar instalasi; role name tidak boleh di-hardcode dalam domain service.
7. Aksi sensitif memakai MFA step-up/freshness sesuai security policy. Daftar operasi yang mewajibkan step-up harus eksplisit dan diuji.
8. Setiap perubahan privilege, akses data sensitif, ekspor, keputusan uang, dan disclosure menghasilkan AuditEvent.
9. Bila audit diwajibkan untuk aksi sensitif dan audit gagal, aksi harus fail closed.
10. Permission yang belum terdaftar tidak boleh diterima hanya karena pola nama atau role yang dikenal.
11. Jabatan Admin tidak otomatis memberi akses Restricted Evidence. Search metadata, metadata detail, full identity, dan file access adalah permission terpisah. Role grants ditentukan NUN berdasarkan job responsibility; CMS/Finance/manifest permissions tidak imply evidence access.

### Batas otorisasi Legal Hold dan Retention

- `legal_hold.manage` hanya mengizinkan pembuatan/penutupan case dan pengaitan subject yang eksplisit. Setiap subject harus berada dalam scope instalasi dan memiliki subject reference yang tervalidasi; `LegalHoldSubject` saat ini masih polymorphic, sedangkan `RetentionSubject`/`RetentionAssignment` pada `main` baru dibatasi untuk `MEDIA_ASSET`. Retention typed Booking/Participant dan Finance archive tetap target. Create/close wajib reason, authority reference bila relevan, fresh step-up, AuditEvent, idempotency, serta transaksi atomik sesuai lock order. Permission ini tidak memberi hak mengubah `RetentionAssignment` atau menjalankan DELETE/ANONYMIZE/ARCHIVE.
- `retention_policy.manage` hanya mengelola metadata policy melalui DRAFT → ACTIVE → RETIRED. Approval tidak boleh mengubah assignment snapshot yang sudah dibuat. Policy ACTIVE wajib memiliki basis, approver, effective period, action, dan durasi yang disetujui; tidak ada endpoint Admin untuk memaksa due date atau mengubah assignment.
- `RetentionAssignment` hanya dibuat oleh trusted lifecycle service dari event sumber yang tervalidasi. Public checkout, Booker, CMS, dan Admin tidak boleh mengirim/menentukan `retentionStartedAt`, `dueAt`, `policyVersion`, `retentionBasisSnapshot`, `retentionActionSnapshot`, atau status assignment.
- Claim, process, retry, resume, dan completion Retention Worker adalah internal workload operations melalui queue/job consumer; tidak ada public/Admin HTTP endpoint untuk menjalankan destructive worker. Worker memakai principal internal trusted bootstrap per instalasi, terpisah dari sesi Admin, dengan capability khusus untuk handler retention dan akses minimum ke assignment/subject/hold/outbox/audit.
- Worker wajib fail-closed bila identity, assignment provenance, due timestamp, typed source, atau Legal Hold tidak dapat diverifikasi. Outbox replay umum tidak boleh melewati pemeriksaan Legal Hold pada setiap target eksternal.

## 2. Actor dan konteks akses

| Actor | Identitas | Batas akses |
|---|---|---|
| Pengunjung publik | Anonim | Site/Catalog yang telah dipublikasikan, pembacaan ketersediaan, pembuatan Request/Booking publik; akses privat mengikuti capability terpisah |
| Booker | Cookie `PublicBookingAccessGrant` yang valid untuk satu Booking | Ringkasan aman Booking dan instruksi/status pembayaran Midtrans; tidak memiliki upload bukti, PaymentSubmission, binary evidence, Finance, atau PII peserta |
| Admin staff | User + session + effective permissions | Hanya resource/action yang diizinkan; scope berdasarkan modul dan konteks resource |
| System worker | Principal internal non-human dari trusted bootstrap per instalasi | Hanya job/action yang diberikan capability handler; tidak menggunakan akun Admin manusia atau identitas dari caller |
| Payment provider | Verified provider identity/signature | Hanya callback/event yang sesuai integrasi aktif; tidak dapat memilih status internal |
| Authorized authority recipient | Bukan actor aplikasi | Penerima disclosure; identitas, legal basis, scope dan keputusan dicatat oleh Admin berwenang |

### Batas instalasi dan principal non-human

- V1 menjalankan satu backend dan satu database operasional per klien; instalasi adalah security/tenant boundary. Tidak ada cross-installation query atau shared tenant table. Konteks instalasi ditentukan deployment/host routing yang tervalidasi, bukan `tenantId`, `X-Tenant-*`, `installationId`, atau resource ID yang dikirim client.
- Setiap request tetap memverifikasi resource ownership/relationship terhadap database instalasi aktif. Foreign resource ID, mismatched owner, unknown host, atau resource dari instalasi lain harus menghasilkan deny/not-found tanpa enumeration dan tanpa fallback ke instalasi lain.
- Worker in-process V1 memakai satu principal `SYSTEM_WORKER` non-human stabil per instalasi dari trusted bootstrap. Capability dan typed resource scope tetap dibatasi per handler/job type; `actor_reference`/queue payload tidak mengautentikasi dirinya sendiri. Media Runtime mempertahankan database capability roles sempit yang ditegakkan SQL grants/triggers untuk scan/variant/delivery/public-read/cleanup serta cache invalidation provider-only; ini bukan service deployment terpisah. `media_retention_manager` hanya untuk provisioning assignment retensi yang disetujui. Tidak ada role/credential per job generik lain tanpa kebutuhan privilege yang nyata. Jika kelak worker dipisah menjadi proses/service deployment independen, provision principal tersendiri untuk batas proses tersebut.
- Payment provider hanya memperoleh kemampuan mengirim callback terautentikasi untuk merchant/environment instalasi yang terikat. Signature/provider identity diverifikasi sebelum event lookup; payload tidak boleh memilih tenant, User, Booking, atau status internal. Callback yang valid secara kriptografis tetapi tidak cocok dengan order/resource lokal dikarantina/ditolak, bukan dicari pada instalasi lain.
- Jika kelak shared-database multi-tenant ditawarkan, wajib ada ADR terpisah yang menetapkan tenant context propagation, database row-level isolation, tenant-scoped unique/FK constraints, worker/provider scope, backup/restore, dan adversarial cross-tenant tests. Hal itu bukan asumsi atau permission V1.

## Akses publik Booking tanpa akun pelanggan

- `bookingReference` hanya locator, bukan credential. Public Booking read/mutation setelah checkout memerlukan cookie capability `PublicBookingAccessGrant` yang hash-nya cocok dengan Booking tujuan.
- Cookie diterbitkan setelah Booking/Offer acceptance commit, host-only, Secure, HttpOnly, SameSite=Lax, dan path-scoped ke resource Booking terkait. Cookie tidak pernah dikirim melalui JSON/URL atau dicatat pada log.
- Grant hanya mengizinkan ringkasan aman serta pembacaan instruksi/status pembayaran Midtrans untuk Booking yang sama. Tidak ada upload bukti pembayaran, PaymentSubmission, akses binary evidence, full participant PII, KTP, Finance, atau Booking lain.
- `PublicCheckoutContext` bukan credential pasca-checkout: context selesai menjadi COMPLETED dan tetap dibatasi idle 30 menit/absolute 2 jam. Grant akses Booking adalah resource terpisah.
- Tidak ada akun pelanggan, password, OTP, magic link, atau public recovery endpoint. Kehilangan cookie ditangani melalui kanal resmi NUN.

## Akses Private Trip Request/Offer melalui website

- Pelanggan membaca Request/Offer dan menerima/menolaknya melalui website dengan cookie `PublicPrivateTripRequestAccessGrant` yang dibuat saat Request dikirim.
- `offerCode` dan `offerReference` hanya locator; keduanya tidak memberi otorisasi tanpa cookie grant yang valid.
- Grant disimpan hash-only, dibatasi pada satu `PrivateTripRequest`, berlaku maksimum 180 hari, dan dicabut ketika Request ditutup atau dikonversi menjadi Booking. Grant tidak memberi akses ke Booking atau PII peserta.
- Tidak ada akun pelanggan, password, OTP, magic link, atau participant-intake link. Jika cookie hilang, pelanggan menghubungi kanal resmi NUN untuk bantuan Admin yang dicatat dan diaudit; tidak ada recovery lintas perangkat otomatis.
- Kontrak endpoint public read/accept/decline tersedia pada API Booking & Payment. Persistence `PublicPrivateTripRequestAccessGrant` telah tersedia pada schema/migration `main` melalui M2A. Runtime cookie issuance, public read/accept/decline, revocation, dan E2E tetap harus diverifikasi; jangan menyatakan endpoint siap hanya berdasarkan persistence.
## 3. Permission catalog dan resource scope

| Domain / permission | Operasi yang diizinkan | Resource scope dan pembatasan |
|---|---|---|
| `identity.user.read` | Membaca direktori staf dan metadata minimum | Filter/pagination allowlist; status lifecycle boleh ditampilkan; tidak membuka password/hash, session secret, MFA/recovery secret, invitation/reset token, atau PII yang tidak diperlukan |
| `identity.user.invite` | Mengundang staf | Hanya role/permission yang boleh didelegasikan oleh actor |
| `identity.user.manage` | Suspend, reactivate, atau disable sesuai lifecycle | Fresh TOTP step-up, reason, Idempotency-Key, audit atomik; self-suspend/self-disable ditolak; disable terminal |
| `identity.session.revoke` | Mencabut seluruh session user lain | Fresh TOTP step-up, reason, Idempotency-Key; termasuk MFA_PENDING; tidak mengaktifkan ulang session |
| `identity.role.read` | Membaca role/permission mapping | Tidak menampilkan secret |
| `identity.role.manage` | Grant/revoke role yang sudah ada untuk user lain | Fresh step-up + reason + Idempotency-Key; role harus explicitly delegable; seluruh permission role target berada dalam delegation ceiling actor; self-target/self-grant ditolak; audit atomik; tidak dapat mengubah roles/permissions/role_permissions catalog |
| `cms.page.read` | Membaca page/revision Admin | Draft hanya untuk actor dengan permission; preview terpisah |
| `cms.page.create` | Membuat page draft | Template dan field allowlist |
| `cms.page.update` | Mengubah draft | Expected revision dan owner/resource check |
| `cms.page.preview` | Preview draft | Authenticated; no public cache/share by default |
| `cms.page.publish` | Publish/unpublish revision | Step-up sesuai policy; optimistic concurrency; audit/outbox; media must be CLEAN/PUBLIC/unblocked and revision-owned; visibility promotion is separate `cms.media.manage` action |
| `cms.media.read` | Membaca media metadata | Hanya purpose CMS_CONTENT; tidak dapat enumerate CATALOG_CONTENT atau payment/refund/expense assets |
| `cms.media.upload` | Upload media ke private quarantine | Server menetapkan purpose CMS_CONTENT; size/type/checksum/object verification; scanner worker only may set CLEAN |
| `cms.site_configuration.read` | Membaca revision/pointer konfigurasi situs | Admin-only; draft/preview tidak public |
| `cms.site_configuration.manage` | Mengubah/menerbitkan konfigurasi situs | Expected revision, step-up sesuai policy, audit |
| `cms.navigation.read` | Membaca navigation source records | Tidak membaca draft/published snapshot lintas scope |
| `cms.navigation.manage` | Mengubah menu dan item navigasi | Parent harus berada pada menu yang sama; no cycles |
| `cms.faq.read` | Membaca FAQ source records | Public hanya melalui published SiteConfiguration snapshot |
| `cms.faq.manage` | Mengelola FAQ source records | Perubahan public menunggu SiteConfiguration publish |
| `cms.gallery.read` | Membaca album/item galeri | Hanya metadata; media download tetap terpisah |
| `cms.gallery.manage` | Mengelola album/item galeri | Hanya media yang sesuai ownership/visibility |
| `cms.team_member.read` | Membaca daftar/profil sumber pada Admin | Draft hanya sesuai resource scope; tidak membuka PII staf atau CrewProfile private fields |
| `cms.team_member.preview` | Preview revision profil Tim/Pemandu | Session valid, resource/revision scope; `no-store`; tidak memberikan URL media publik atau akses preview anonim |
| `cms.team_member.create` | Membuat profil tim/pemandu draft | Category allowlist, fixed content schema, slug unik |
| `cms.team_member.update` | Mengubah draft profil | Expected revision, owner check, optimistic concurrency |
| `cms.team_member.publish` | Publish/unpublish/reaktivasi profil | Expected revision/published pointer; media CMS_CONTENT CLEAN/PUBLIC/unblocked revision-owned; explicit media promotion memerlukan `cms.media.manage`; audit/cache invalidation; tidak memberi akses ke source SiteConfiguration atau media purpose lain |
| `cms.team_member.archive` | Mengarsipkan profil | Tidak menghapus revision/audit yang direferensikan |
| `cms.team_member.reorder` | Mengubah urutan profil publik | Hanya ID profil dalam scope instalasi; idempotent; audit |
| `cms.media.manage` | Rescan dan explicit PRIVATE→PUBLIC approval CMS media | Fresh step-up, reason, expectedUpdatedAt, Idempotency-Key, CLEAN + CMS_CONTENT + owner association; installation-wide asset-level approval applies to all valid CMS associations; clear delivery-revocation latch + updated_at, AuditEvent/OutboxMessage atomik; tidak dapat menandai CLEAN atau mengubah purpose |
| `catalog.product.read` | Membaca katalog Admin | Draft scope; tidak membuka private evidence |
| `catalog.product.create` | Membuat product draft | Field/category allowlist |
| `catalog.product.update` | Mengubah product draft | Expected revision; snapshot transaksi tidak berubah |
| `catalog.product.publish` | Publish catalog revision | Step-up sesuai policy; media CATALOG_CONTENT CLEAN/PUBLIC/unblocked + revision-owned; explicit media promotion memerlukan `catalog.product.media.manage`; audit |
| `catalog.product.media.read` | Membaca metadata media Catalog | Hanya purpose CATALOG_CONTENT; tidak membaca CMS/payment/refund/finance assets |
| `catalog.product.media.upload` | Upload media Catalog ke quarantine | Server menetapkan CATALOG_CONTENT; scanner worker only may set CLEAN |
| `catalog.product.media.manage` | Attach/detach dan explicit PRIVATE→PUBLIC approval media Product | Installation-wide Catalog media-library scope; asset-level approval applies to all valid Catalog associations; fresh step-up, reason, expectedUpdatedAt, Idempotency-Key; hanya CATALOG_CONTENT + CLEAN + owner association; clear delivery-revocation latch + updated_at + AuditEvent/OutboxMessage atomik; historical revision association tetap immutable |
| `catalog.destination.read` | Membaca destination | Draft/public distinction |
| `catalog.destination.manage` | Create/update destination | Tidak mengubah Booking snapshot |
| `catalog.experience_category.read` | Membaca kategori pengalaman | Participation type tetap terpisah |
| `catalog.experience_category.manage` | Mengelola kategori pengalaman | Archive/deactivate bila sudah direferensikan |
| `catalog.itinerary.read` | Membaca itinerary variants | Product/package scope |
| `catalog.itinerary.manage` | Mengelola itinerary variants | Product/package compatibility dan snapshot historis |
| `pricing.package.read` | Membaca package | Package inactive/history tetap dapat dibaca Admin |
| `pricing.package.manage` | Create/update/archive package, inclusion, add-on dan konfigurasi harga | Tidak hard-delete yang sudah direferensikan transaksi |
| `pricing.meeting_point.read` | Membaca Meeting Point master | Tidak otomatis memberi participant PII |
| `pricing.meeting_point.manage` | Mengelola Meeting Point master | Booking/Offer snapshot tidak berubah |
| `pricing.add_on.read` | Membaca add-on services | Hanya trip-attached supplements |
| `pricing.add_on.manage` | Mengelola add-on services | Tidak mengelola merchandise/rental |
| `scheduling.departure.read` | Membaca Departure/availability Admin | Scope operasional; PII peserta tidak otomatis termasuk |
| `scheduling.departure.create` | Membuat Departure | Validasi product/time/capacity |
| `scheduling.departure.update` | Mengubah Departure | State/allocations membatasi field yang dapat diubah |
| `scheduling.departure.meeting_point.manage` | Mengelola mapping Meeting Point/itinerary pada Departure | Open Trip mapping; product/package compatibility |
| `scheduling.departure.cancel` | Membatalkan Departure sebagai operator | Step-up, reason, resolutions, audit; bukan customer cancellation |
| `booking.read` | Membaca Booking | Field-level PII policy; booking scope sesuai tanggung jawab |
| `booking.private_trip.read` | Membaca Private Trip Request/Offer pada Dashboard Admin | Kontak dan quotation dibatasi pada kebutuhan tugas |
| `booking.private_trip.public.read` | Membaca Request/Offer melalui browser pelanggan | Hanya cookie `PublicPrivateTripRequestAccessGrant` yang valid; scope satu Request; tidak ada PII peserta atau internal notes |
| `booking.private_trip.offer` | Membuat/revisi/kirim/menarik Offer | Step-up bila mengubah nilai/komitmen; penarikan DRAFT/SENT mempertahankan snapshot historis; snapshot SENT tidak dapat diedit |
| `booking.private_trip.close` | Menutup atau membatalkan PrivateTripRequest melalui target status yang diizinkan lifecycle | Fresh MFA step-up, reason, `expectedUpdatedAt`, Idempotency-Key; parent Request lock, revoke seluruh grant aktif, AuditEvent atomik; tidak membuat Booking/Departure/Payment/Capacity |
| `booking.cancellation.create` | Mencatat permintaan pembatalan customer yang disampaikan melalui kanal resmi | Admin merekam contact; tidak otomatis cancel/release/refund |
| `booking.cancellation.review` | Approve/reject cancellation request | Actor, reason, policy snapshot wajib; bukan izin payout |
| `booking.reschedule.manage` | Memindahkan seluruh Booking ke Departure lain atas permintaan pelanggan yang dicatat Admin | Fresh MFA step-up, satu kali per Booking, batas H-7, target product/participation type kompatibel, kapasitas tujuan tersedia, harga/snapshot dan PaymentObligation tidak berubah, tanpa biaya tambahan, idempotency dan audit |
| `payment.obligation.read` | Membaca PaymentObligation agregat | Read-only; tidak mengubah Booking |
| `payment.allocation.read` | Membaca atribusi nominal pembayaran per peserta | Scope wajib pada Booking; tidak menampilkan NIK; read-only |
| `payment.allocation.adjust` | Mengoreksi ledger alokasi peserta melalui batch adjustment append-only zero-sum | Fresh step-up, alasan dan `sourceReference` wajib, minimal dua peserta berbeda pada Booking/transaksi yang sama, total delta batch wajib nol, saldo net peserta tidak negatif, idempotency dan audit; tidak dapat mengubah allocation sumber |
| `payment.submission.read` / `payment.submission.proof.read` / `payment.submission.verify` | Generic manual-payment extension only | Tidak diberikan/diaktifkan pada NUN V1 Midtrans; tidak ada endpoint customer upload atau Admin proof verification untuk pembayaran pelanggan |
| `payment.transaction.read` | Membaca transaksi Midtrans yang diakui untuk audit Finance | Booking/obligation scope; provider/order reference, stage, amount, currency, receivedAt, status pengakuan; no raw webhook payload, secret, atau full PII; read-only dan AuditEvent untuk sensitive detail sesuai policy |
| `payment.exception.read` | Membaca dana yang belum dapat diakui sebagai PaymentTransaction | PAY-EXCEPTION-001; scope Booking/PaymentObligation/receipt, masking PII, audit |
| `payment.exception.resolve` | Mencatat aplikasi receipt, membuat/memfinalisasi return payout attempt (PENDING/UNKNOWN/SUCCEEDED/FAILED), dan resolusi exception/unapplied receipt | PAY-EXCEPTION-001..019; fresh step-up, reason, source evidence, Idempotency-Key, proof intent claim attempt-scoped, audit; tidak otomatis memberi izin mengubah fakta penerimaan dana |
| `payment.exception.proof.read` | Membaca binary bukti pengembalian dana dari PaymentException | Exception scope; fresh step-up, reason, AuditEvent; tidak otomatis memberi akses Refund payout proof lain |
| `payment.refund.read` | Membaca refund | Mask sensitive data; payout proof sesuai scope |
| `payment.refund.create` | Membuat refund request internal | Tidak berarti approve/payout |
| `payment.refund.approve` | Approve/reject refund | Step-up; ceiling transaction; reason/policy snapshot |
| `payment.refund.payout` | Catat payout attempt/success | Step-up; proof/reference; hanya successful payout dihitung |
| `payment.refund.payout.proof.read` | Membaca binary bukti payout refund | Refund scope, fresh step-up, reason, audit |
| `payment.refund.payout.exception.read` | Membaca metadata transfer refund eksternal tambahan | Refund scope; masked metadata; AuditEvent |
| `payment.refund.payout.exception.manage` | Mencatat dan memverifikasi transfer refund eksternal tambahan | Fresh MFA step-up, bank/provider verification reference, REFUND_PROOF, reason, idempotency, AuditEvent; tidak membuat RefundPayout kedua atau mengubah Refund |
| `payment.refund.payout.exception.proof.read` | Membaca binary bukti exceptional refund cash-out | Exception scope, fresh step-up, reason, AuditEvent |
| `operations.manifest.read` | Membaca manifest | Participant fields default minimal/masked; PII permission terpisah |
| `operations.execution.read` | Membaca TripExecution dan operational notes | Scope Departure; notes redacted sesuai klasifikasi |
| `operations.execution.manage` | Manage TripExecution | Scope Departure; lifecycle validation |
| `operations.checklist.read` | Read checklist | Scope assigned/authorized Departure |
| `operations.checklist.manage` | Update checklist | Scope Departure; state validation/audit |
| `operations.departure_history.read` | Membaca Departure History snapshot | PII minimal/masked; snapshot immutable |
| `operations.departure_history.finalize` | Finalisasi awal atau koreksi Departure History | Step-up, expectedUpdatedAt revision terkini, reason, Idempotency-Key, AuditEvent; hanya membuat revision baru, tidak mengubah revision lama |
| `crew.read` | Read CrewProfile | Tidak berarti membaca staff identity/credential |
| `crew.manage` | Membuat/mengubah/deaktivasi CrewProfile | Create/update/deactivate requires Idempotency-Key; PUT juga requires expectedVersion; deactivation ditolak saat roster aktif masih mereferensikan profil; tidak membuat User/Admin account; private phone tidak otomatis terbaca |
| `operations.crew.roster.read` | Membaca roster kru aktif untuk Departure | Scope Departure; hanya field tampilan/CrewProfile publik; tidak pernah mengekspos nomor telepon privat |
| `operations.crew.roster.manage` | Add, edit, and remove current Departure crew roster entries | Departure scope; ACTIVE CrewProfile for new/changed assignments; non-empty role label; administrative AuditEvent |
| `crew.pii.read` | Membaca phone/contact private CrewProfile | `DepartureCrewRosterEntry` aktif + Departure scope; wajib reason dan AuditEvent; tidak ada akses massal atau melalui `crew.read/manage` saja |

`CrewAssignment` yang mungkin masih ada pada schema `main` bukan bagian dari roster V1 dan tidak digunakan, dibuat, dibaca, diubah, atau diekspos oleh runtime/API NUN V1. Tidak ada permission `operations.crew.actual.manage`, actual/planned crew assignment lifecycle, confirmation state, overlap/buffer engine, atau handoff otomatis ke TripExecution. Roster V1 hanya menggunakan `DepartureCrewRosterEntry` yang dikelola Admin per Departure.

| `finance.read` | Read Finance overview | Finance aggregate/read-model scope only; no source-domain mutation, no implicit `participant.pii.read`, `participant.identity.read_full`, or `evidence.*`; participant names/contact/NIK/full identity and evidence metadata/binary are excluded |
| `finance.expense.read` | Read expense metadata/records | Expense scope only; does not grant attachment metadata beyond the Expense response contract or binary access; `finance.expense.attachment.read` remains separate and audited |
| `finance.expense.attachment.read` | Membaca binary lampiran expense | Exact Expense scope, fresh MFA step-up, purpose/reason, dan AuditEvent; metadata read tidak otomatis memberi binary access |
| `finance.expense.attachment.upload` | Upload lampiran expense | Finance service menetapkan EXPENSE_ATTACHMENT; tidak menerima purpose dari client |
| `finance.expense.create` | Create expense | Amount/currency validation; audit |
| `finance.expense.void` | One-way RECORDED→VOIDED | Fresh step-up per policy; non-empty reason; actor/time metadata; mandatory idempotency; Expense row lock; immutable facts; AuditEvent; no reactivation |
| `finance.expense_category.read` | Membaca ExpenseCategory | Kategori aktif untuk input baru |
| `finance.expense_category.manage` | Mengelola ExpenseCategory | Tidak mengubah expense historis |
| `finance.adjustment.read` | Read adjustment | Finance scope |
| `finance.adjustment.create` | Append signed reporting-only adjustment/exact reversal | Fresh step-up per policy; reason; mandatory idempotency; source context scope; original-row lock for reversal; server-derived exact opposite amount/same currency/reference; one reversal per original; cannot mutate source or affect cash/expense/Booking/refund totals |
| `finance.reconciliation.read` | Read reconciliation | Source scope restricted to committed PaymentTransaction, successful RefundPayout, VERIFIED RefundPayoutException, or finalized PaymentExceptionResolution RETURN_FUNDS; statement/account references masked as needed |
| `finance.reconciliation.create` | Create immutable statement match/discrepancy | Source and settlement-account scope; typed source validation; idempotency; source/statement locks; net cumulative ceiling; step-up per policy; reason/evidence reference and AuditEvent; cannot mutate source or recognize cash |
| `finance.reconciliation.reverse` | Full unmatch of one immutable reconciliation match | Same source/account scope; one full reversal only; fresh MFA step-up; reason + evidence reference; idempotency; source/original-match locks; AuditEvent; no partial reversal, statement-line reuse, or source/cash mutation |
| `finance.report.read` | Read report projections | Allowlisted report keys/filters; source scope; currency/date basis disclosed; data minimization; no arbitrary query |
| `finance.report.export` | Create/read own scoped export job status | Step-up/approval per policy; export idempotency; actor/filter/format/row count metadata; audit creation; PII minimized |
| `finance.report.download` | Download successful export | Fresh step-up per policy; requester/resource scope; SUCCEEDED + not expired; short-lived private URL; audit download |
| `audit.read` | Read AuditEvent | Sanitized metadata only; no secrets/evidence payload |
| `outbox.read` | Memantau Outbox metadata | Payload/error redacted; no secrets/PII |
| `outbox.replay` | Replay DEAD_LETTER Outbox | Fresh step-up, reason, Idempotency-Key, immutable event identity/payload/deduplication key, audit; only DEAD_LETTER may transition to RETRY_WAIT |
| `notification.delivery.read` | Membaca delivery metadata | Recipient masked/normalized; no provider secrets |
| `notification.template.read` | Membaca template notification | Provider credentials tidak ditampilkan |
| `notification.template.manage` | Membuat/mengubah template notification | Idempotency-Key; PUT requires `expectedUpdatedAt` optimistic concurrency; channel/content validation, unique `(code, channel)`, AuditEvent; provider credentials never editable/readable |
| `evidence.intake` | Terima/claim Restricted Evidence generik bila diaktifkan oleh policy instalasi | Service/use-case only; subject scope, scan CLEAN, retention policy; tidak digunakan untuk foto KTP/checkout NUN V1 dan bukan grant pencarian/download Admin |
| `legal_hold.read` | Membaca Legal Hold cases | Subject-scoped access |
| `legal_hold.manage` | Membuat/menutup Legal Hold | Fresh step-up, reason/authority, audit |
| `retention_policy.read` | Membaca retention policies | Policy metadata only |
| `retention_policy.manage` | Membuat/approve/retire retention policy | Fresh step-up; approver/basis/effective period wajib |
| `participant.privacy.access.fulfill` | Memenuhi permintaan akses/salinan data pribadi yang telah diverifikasi NUN melalui email/WhatsApp | Satu Booking/participant scope; field allowlist; requester identity verification; private authenticated stream/no-store; reason + AuditEvent; no persistent public URL or bulk export; NIK/full identity additionally requires `participant.identity.read_full` + fresh MFA step-up |
| `participant.privacy.erasure.review` | Menilai dan merekam disposition per kategori untuk permintaan penghapusan setelah trip | Verified request reference; reason + AuditEvent; 12 MONTH minimum, active category policy/basis, Legal Hold and financial/FK dependency check; fresh MFA step-up; cannot directly delete or write RetentionAssignment. Generic Booking/Participant retention worker is not available on `main`; no automated erasure may be claimed |
| `participant.pii.read` | Membaca PII peserta yang diizinkan | Terikat purpose dan scope Departure/Booking; manifest hanya mengizinkan full name + phone masked last-4; DOB, gender, NIK, address, hiking code, emergency-contact data, health/allergy notes, dan free-text special notes dilarang pada manifest/list projection; nomor telepon mentah memerlukan scoped participant PII use case terpisah; default masked |
| `participant.identity.read_full` | Read full identity reference | Step-up, reason, explicit audit; no bulk access by default |
| `evidence.restricted.search` | Cari metadata Restricted Evidence bila diaktifkan oleh policy instalasi | Opsional; wajib Booking/participant/Departure scope; tidak mengembalikan binary, storage key, NIK, atau global listing; tidak diaktifkan pada NUN V1 |
| `evidence.restricted.metadata.read` | Membaca metadata satu evidence bila diaktifkan | Opsional; subject/Booking scope; data minimum; PII permission terpisah; tidak diaktifkan pada NUN V1 |
| `evidence.restricted.file.read` | Membuka/mengunduh file Restricted Evidence bila capability diaktifkan | Opsional; explicit subject scope, fresh step-up, purpose/reason, AuditEvent, short-lived read-only access; tidak diaktifkan pada NUN V1 |
| `evidence.disclose` | Mengungkapkan Restricted Evidence kepada penerima berwenang bila capability diaktifkan | Opsional; verifikasi kewenangan/dasar hukum, subject scope, dan penerima; audit sebelum/bersamaan disclosure; tidak diaktifkan pada NUN V1 |

### 3.1 Baseline grants Owner dan Admin untuk CMS/Media

ZiroCraft menyiapkan role sistem dan grants dasar berikut melalui migration. Role adalah kumpulan permission; setiap request tetap diperiksa oleh backend.

| Role sistem | Grants CMS/Media |
|---|---|
| `OWNER` | Seluruh permission `cms.page.*`, `cms.team_member.*`, serta `cms.media.read`, `cms.media.upload`, dan `cms.media.manage`. |
| `ADMIN` | Seluruh permission `cms.page.*` dan `cms.team_member.*`, serta `cms.media.read` dan `cms.media.upload`. Tidak mendapat `cms.media.manage` secara default. |

- `cms.media.manage` mencakup rescan dan persetujuan perubahan visibilitas media CMS dari PRIVATE menjadi PUBLIC. Aksi ini dipisahkan dari hak mengedit atau menerbitkan konten; baseline hanya memberikannya kepada Owner.
- Kedua role baseline ini tidak memperoleh permission `booking.*`, `payment.*`, `finance.*`, `scheduling.*`, atau `evidence.*`. Hak operasional, pembayaran, Finance, dan data sensitif harus diberikan melalui role/permission domain tersendiri.
- `OWNER` adalah Owner pada instalasi klien, bukan Platform Administrator. Owner tidak otomatis memperoleh seluruh hak operasional.
- Migration hanya membuat katalog permission, role sistem, dan relasi `role_permissions`. Migration tidak membuat akun Owner/Admin dan tidak menambahkan baris `user_roles`; provisioning akun tetap dilakukan melalui jalur bootstrap yang terotorisasi.
- Role grants dapat diperluas secara eksplisit oleh migration domain berikutnya. Tidak ada pewarisan permission lintas domain hanya berdasarkan nama role.

### 3.2 Kontrak delegation dan role lifecycle

- `identity.role.read` hanya membaca katalog role/permission yang aman dan current grants; tidak menampilkan secret atau data internal.
- `identity.role.manage` hanya mengelola assignment `user_roles` untuk role yang sudah ada. Role/permission catalog dan `role_permissions` dikelola ZiroCraft melalui deployment seed/migration, bukan Admin runtime.
- Actor hanya boleh memberikan role yang tercantum dalam delegation allowlist dan seluruh permission efektif role target harus berada di dalam delegation ceiling actor. Permission `identity.role.manage` sendiri tidak berarti boleh mendelegasikan semua role.
- Grant/revoke ke akun sendiri ditolak. Target harus user yang ada dan berstatus INVITED atau ACTIVE; SUSPENDED/DISABLED tidak memperoleh effective permissions.
- Invitation create/resend/revoke memakai `identity.user.invite`, reason, Idempotency-Key, expiry, single-use token hash, dan audit. Role grant bukan bagian invitation payload.
- Suspend/disable dilakukan atomik dengan revoke seluruh session target (termasuk MFA_PENDING) dan AuditEvent. Authenticated request membaca ulang status User dan effective permission dari database; runtime V1 tidak memakai permission cache lintas-request yang memerlukan invalidasi.
- Reactivate hanya menerima SUSPENDED; session lama tidak pernah dipulihkan. DISABLED terminal.
- `identity.session.revoke` hanya untuk target user lain dan tidak menggantikan logout self-session. Self-suspend/self-disable ditolak.
- MFA enrollment, login challenge, step-up, dan recovery-code rotation adalah current-user self-service yang diotorisasi melalui kepemilikan session aktif; tidak memerlukan staff RBAC grant. Recovery rotation tetap memerlukan full session, same-session fresh TOTP step-up, rate limit, dan AuditEvent.
- Password reset/change adalah current-user self-service, bukan permission Admin untuk menetapkan password target lain. Reset request publik tetap generik; confirmation token single-use dan revoke-all session atomik.
- First Owner bootstrap hanya dijalankan oleh authorized ZiroCraft deployment identity melalui non-HTTP command; Admin NUN tidak memiliki permission bootstrap. Setelah activation, Owner hanya boleh mengakses self-service MFA enrollment/verification dan logout/session endpoints sampai TOTP verified; semua privileged permission ditolak. Last privileged operator recovery bukan Admin API dan memerlukan approved two-person break-glass runbook.
- Grant/revoke memerlukan fresh TOTP step-up dari session yang sama (maksimum 300 detik), reason, Idempotency-Key, scope check, dan AuditEvent dalam transaksi yang sama.
- Revoke menghapus current assignment dan harus membuat effective permission tidak berlaku pada request berikutnya; cache harus di-invalidate atau divalidasi dengan permission version.
- `user_roles` adalah current-state relation; AuditEvent menjadi histori append-only. Jangan menghapus atau mengubah AuditEvent ketika grant dicabut.

## 4. Rekomendasi pemisahan kontrol (bukan penetapan role final NUN)

Tabel ini mendefinisikan pemisahan fungsi yang harus dapat ditegakkan. Ini bukan pernyataan bahwa NUN telah menyetujui nama role atau siapa yang akan memegangnya.

| Capability | Separation rule |
|---|---|
| CMS authoring | Boleh create/update draft; publish dapat dipisahkan sebagai permission tersendiri |
| Catalog/pricing | Pengelola katalog tidak otomatis mendapat `payment.exception.resolve` atau Finance; tidak ada customer-proof verification pada NUN V1 Midtrans |
| Booking operations | Booking read/review tidak otomatis memberi PII full identity |
| Pengakuan pembayaran Midtrans | Callback/Get Status tervalidasi dan rekonsiliasi Admin atas dana nyata; tidak memakai verifikasi bukti pelanggan. `PaymentVerification` hanya generic manual-payment extension |
| Refund approval vs payout | ZiroCraft menetapkan separation melalui permission/RBAC sesuai threat-risk dan kebutuhan audit; bukan keputusan bisnis yang perlu diminta kepada NUN. Identitas aktor berbeda hanya diwajibkan bila kebijakan instalasi menerapkannya |
| Finance | Tidak memiliki write permission ke Booking/Payment source of truth |
| Finance reporting | `finance.read`, `finance.report.read`, `finance.report.export`, dan `finance.report.download` adalah capability terpisah; tidak saling memberi akses implisit. Export job status tetap requester/resource-scoped; download memerlukan permission tersendiri dan fresh step-up. |
| Finance recordkeeping | Expense create/void, FinanceAdjustment create/reversal, reconciliation create/reversal adalah permission terpisah; tidak memberi hak mengubah Booking/Payment/Refund source facts. Void/adjustment/reconciliation wajib reason, step-up sesuai matrix, idempotency, dan AuditEvent. |
| Finance vs Payment operations | Finance permissions tidak memberi `payment.submission.verify` (generic manual-payment extension), `payment.exception.resolve`, `payment.refund.approve`, atau `payment.refund.payout`; Payment permissions juga tidak memberi Finance report/export/download. `payment.submission.verify` tidak diberikan pada NUN V1 Midtrans. |
| Audit | Read-only terhadap AuditEvent; tidak dapat mengubah atau menghapus |
| Identity administration | Role grant terbatas pada delegation boundary; tidak dapat menaikkan privilege sendiri |
| Restricted evidence | Capability generik opsional dan nonaktif pada NUN V1; jika diaktifkan instalasi lain, search metadata hanya melalui Booking/participant/Departure scope; file access terpisah, subject-scoped, step-up + reason + audit; tidak ada folder global/bulk export |
| System worker | Service identity terpisah dari user Admin; scope hanya job yang dibutuhkan |

## 5. Step-up policy matrix

Step-up freshness window dan faktor yang diterima harus ditetapkan dalam security configuration. Matriks berikut adalah minimum operasi yang harus dievaluasi untuk step-up; tidak boleh ditafsirkan sebagai implementasi yang sudah tersedia.

| Operation | Minimum control |
|---|---|
| Change role/permission grants | Fresh MFA step-up |
| Invite/resend/revoke invitation, suspend/reactivate/disable staff, or revoke all sessions | Fresh MFA step-up + reason + Idempotency-Key + atomic AuditEvent |
| Recovery-code rotation (current user) | Current-user full session + same-session fresh TOTP step-up + rate limit; no staff RBAC permission |
| MFA credential revoke/replace (Admin-assisted) | Blocked until ZiroCraft defines independent identity verification, dual-control decision, notification, session revocation, and forced re-enrollment policy; no V1 endpoint |
| Publish high-impact content/catalog revision | Step-up sesuai policy; audit |
| Verify/reject payment | Fresh MFA step-up |
| Approve/reject refund | Fresh MFA step-up |
| Record refund payout success | Fresh MFA step-up |
| Resolve PaymentException / mark return attempt UNKNOWN / record return-funds proof | Fresh MFA step-up + reason + Idempotency-Key; UNKNOWN menahan retry; proof upload intent CLEAN/RESTRICTED terikat ke PaymentExceptionReturnPayoutAttempt milik exception yang sama; finalisasi attempt + intent claim + resolution + AuditEvent atomik |
| Read PaymentException return-funds proof | `payment.exception.proof.read` + fresh step-up + reason + audit |
| Void Expense (`finance.expense.void`) | Fresh MFA step-up + non-empty reason + idempotency + atomic AuditEvent |
| Create/reverse FinanceAdjustment (`finance.adjustment.create`) | Fresh MFA step-up + non-empty reason + source-context scope + idempotency + AuditEvent |
| Create reconciliation (`finance.reconciliation.create`) | Fresh MFA step-up + non-empty reason/evidence reference + source/settlement-account scope + idempotency + AuditEvent |
| Export Finance report (`finance.report.export`) | Step-up atau approval sesuai klasifikasi; persist actor/filter/format and audit lifecycle |
| Download Finance report (`finance.report.download`) | Separate permission + fresh MFA step-up; requester/resource scope; SUCCEEDED and unexpired job; short-lived private URL; audit download |
| Read full participant identity | Fresh step-up + purpose/reason + audit |
| Search restricted evidence metadata | Explicit search permission + Booking/participant/Departure scope + audit metadata |
| Read restricted evidence metadata | Explicit metadata permission + subject scope + audit |
| Open/download restricted evidence file | Fresh step-up + explicit file-read permission + reason/purpose + subject scope + short-lived access + audit |

## 6. Authorization decision algorithm

Untuk setiap request Admin:

1. Resolve session dari cookie dan validasi hash, expiry, revocation serta User ACTIVE.
2. Resolve effective permission codes dari normalized RBAC.
3. Require semua permission eksplisit yang dideklarasikan endpoint/use case.
4. Resolve resource dan verifikasi scope/relationship di application layer sebelum mengembalikan data.
5. Periksa field-level visibility dan data classification.
6. Periksa step-up freshness bila operasi membutuhkannya.
7. Jalankan transaksi/use case.
8. Tulis AuditEvent sesuai kebijakan; fail closed bila audit diwajibkan dan gagal.
9. Kembalikan response yang telah disanitasi.

Urutan ini adalah kontrak perilaku; implementasi boleh mengoptimalkan query selama tidak mengurangi enforcement.

## 7. Negative authorization test matrix

Semua modul wajib memiliki test deny cases berikut sesuai relevansi:

- Anonymous request ke Admin endpoint → 401.
- Expired/revoked session atau User non-ACTIVE → 401/403 sesuai kontrak.
- Authenticated user tanpa permission → 403.
- Permission benar tetapi resource di luar scope → deny tanpa membocorkan keberadaan resource.
- CMS-only actor mencoba Finance → deny.
- Finance actor mencoba verify Payment atau update Booking → deny.
- `finance.read`-only actor mencoba membaca report atau membuat/mengunduh export tanpa permission terpisah → deny.
- `finance.report.export` actor mencoba download tanpa `finance.report.download`, fresh step-up, requester/resource scope, atau sebelum SUCCEEDED/sebelum expiry → deny.
- Finance actor mencoba resolve PaymentException, approve/payout refund, atau mengubah source Booking/Payment → deny kecuali capability domain tersebut diberikan secara eksplisit.
- Generic manual-payment verifier (bila capability diaktifkan pada instalasi lain) mencoba approve/payout refund tanpa permission terpisah → deny.
- Manifest reader mencoba full identity/evidence → masked/deny.
- User mencoba mengubah permission dirinya melewati delegation boundary → deny.
- Actor mencoba grant role yang tidak dapat didelegasikan atau yang permission set-nya melampaui delegation ceiling → deny.
- Admin mencoba mengubah role/permission catalog atau role_permissions melalui runtime API → deny.
- Role revoke harus menghilangkan effective permission pada request berikutnya karena assignment dibaca ulang dari database; runtime V1 tidak memakai permission cache lintas-request.
- Public client mencoba membaca draft, preview, PII, evidence, atau audit → deny/not found.
- Worker identity mencoba endpoint Admin manusia atau operasi di luar job scope → deny.
- Missing/stale step-up pada aksi sensitif → deny.
- Audit failure pada aksi fail-closed → transaksi dibatalkan.
- Idempotency key milik actor/resource lain tidak boleh mengembalikan data lintas scope.

## 8. Keputusan dan konfigurasi yang masih perlu ditutup

### 8.1 Tanggung jawab engineering ZiroCraft

- ZiroCraft menetapkan katalog role bawaan, role-to-permission mapping, permission code, scope, guard, dan aturan delegation. NUN tidak diminta merancang atau menamai struktur RBAC teknis.
- ZiroCraft menetapkan apakah refund approval dan payout harus dipisahkan sebagai dual control, berdasarkan threat/risk dan kebutuhan audit. Ini bukan pertanyaan desain untuk NUN.
- ZiroCraft menetapkan operasi yang memerlukan step-up berdasarkan klasifikasi risiko, termasuk export Finance dan pembacaan Restricted Evidence bila capability tersebut diaktifkan pada instalasi terkait.
- ZiroCraft menetapkan default grant paling rendah (default-deny) dan memastikan permission lintas domain tidak diwariskan implisit.

### 8.2 Konfigurasi akses NUN saat onboarding

- NUN menetapkan orang/staf nyata yang membutuhkan akses berdasarkan pekerjaan dan tanggung jawabnya.
- Jika suatu instalasi kelak mengaktifkan Restricted Evidence berdasarkan kebutuhan sah, NUN/owner instalasi menentukan staf yang secara operasional memerlukan akses tersebut. Capability ini tidak digunakan pada NUN V1; NUN tidak perlu menetapkan grant Restricted Evidence saat onboarding V1.
- Penetapan staf dan grant aktual dilakukan saat provisioning/onboarding, bukan menjadi pertanyaan untuk merancang sistem pada pertemuan discovery.

## Batas otorisasi MFA mandiri

- Pendaftaran MFA, verifikasi, step-up, dan rotasi recovery code merupakan operasi mandiri yang terikat pada `request.auth.userId` terautentikasi; route tidak menerima target user ID dan tidak dapat mengelola akun staf lain.
- MFA mandiri tidak bergantung pada grant permission RBAC staf. `SessionAuthGuard` memastikan kepemilikan sesi penuh yang aktif; `StepUpGuard` juga melindungi rotasi recovery dengan bukti TOTP terbaru (300 detik). Login menggunakan recovery code tidak diterima sebagai bukti step-up.
- Reset/pencabutan MFA milik user lain merupakan workflow privileged terpisah dan tidak diimplementasikan oleh endpoint mandiri ini.


### Batas resource CMS

- Permission cms.page.* hanya berlaku untuk resource Page/PageRevision statis; detail Product dimiliki Catalog dan memerlukan catalog.product.*.
- cms.gallery.manage hanya mengubah record sumber; permission ini tidak menerbitkan endpoint galeri tersendiri.
- cms.media.upload hanya memberi hak upload ke quarantine, bukan unduhan bebas atau akses ke evidence privat payment/refund/expense.
- Pengiriman media publik dikendalikan policy (CMS_CONTENT untuk revision Page/SiteConfiguration/TeamMemberProfile atau CATALOG_CONTENT untuk revision TravelProduct + CLEAN + PUBLIC + asosiasi revision yang sedang dipublikasikan), bukan diberikan oleh cms.media.read.

### Isolasi purpose media

> Detailed purpose map, MediaAssetUploadIntent target binding, and DB guard design: [SG-008 Design V1](./cms-media-purpose-isolation-design.md).


CMS media list/read/attach hanya boleh mengakses CMS_CONTENT. Catalog media list/read/attach hanya boleh mengakses CATALOG_CONTENT melalui permission Catalog terpisah. NUN V1 tidak membuat PAYMENT_PROOF untuk transaksi Midtrans; PAYMENT_PROOF hanya generic manual-payment extension. Refund/PaymentException payout menggunakan REFUND_PROOF, dan Finance expense menggunakan EXPENSE_ATTACHMENT melalui alur server-side. Satu asset tidak boleh digunakan lintas purpose; bila binary dibutuhkan oleh dua domain, buat salinan asset/object terpisah. RestrictedEvidenceRecord tetap menggunakan penyimpanan evidence terenkripsi yang terpisah dan permission `evidence.*`; subsistem ini bukan purpose MediaAsset. Purpose tidak dapat dipilih client atau diubah setelah create. OPERATIONAL_PRIVATE tidak masuk allowlist V1 karena belum ada association Operations/Crew. Migration SG-008, Team Directory purpose-association trigger keenam, lifecycle latches, MediaAssetVariant, local Media Runtime, dan Media Cleanup Worker sudah tersedia pada `main`. Sebelum production activation, jalankan populated-database/storage preflight dan verifikasi filesystem, ClamAV, reverse proxy/no-store, cleanup retry, dan E2E upload-to-public-delivery. Generic Booking/Participant retention dan Finance evidence archive tetap target, bukan capability runtime saat ini.


### Finance reconciliation reversal — negative authorization cases

- `finance.reconciliation.create` tidak mengizinkan reversal; hanya `finance.reconciliation.reverse` dengan fresh MFA step-up, source/account scope, reason, evidence reference, idempotency, dan AuditEvent.
- Tolak partial/duplicate reversal, cross-source/account scope, original match yang sudah direverse, missing/stale step-up, serta upaya memakai ulang statement-line identity original.


### Finance evidence archive-backed binary access

Existing source-specific permissions remain canonical; no generic archive-read permission is introduced. payment.exception.proof.read, payment.refund.payout.proof.read, payment.refund.payout.exception.proof.read, and finance.expense.attachment.read authorize only their own typed source scope. Every binary read requires fresh MFA step-up, reason/purpose, and AuditEvent, including Expense attachment reads. The service resolves the source MediaAsset internally and may serve only its live pinned object or its VERIFIED FinanceEvidenceArchive. A tombstoned original without a valid archive, an integrity mismatch, or a source-scope mismatch fails closed. Finance read/metadata/report/export permissions never grant binary access, archive locator access, or storage-key visibility. No archive-specific endpoint/permission or public URL is exposed.


### MediaAsset lifecycle authorization boundary

No new permission is introduced for cleanup, archive, or storage operations; these are internal workload identities only. Existing domain permissions remain the only way to upload, attach, promote, or read proof. Application commands must enforce the shared asset-wide gate under MediaAsset FOR UPDATE: reject association, claim, publish, MakeMediaPublic, or public delivery when storage_delete_reserved_at, storage_delete_started_at, or storage_deleted_at is non-null. The caller cannot supply or change these fields, object version, archive generation, storage key, or Outbox state. MakeMediaPublic may clear only public_delivery_blocked_at after its existing owner/CLEAN/step-up checks; it never clears a deletion latch.

Finance proof read resolution stays source-specific and read-only. Before delete-start, serve only the exact pinned live object. At/after delete-start, serve only a VERIFIED archive generation matching MediaAsset ID and pinned source version; if unavailable, fail closed. After storage_deleted_at, never fallback to the original object. Require existing source-specific permission, exact source scope, fresh MFA, reason/purpose, and AuditEvent. No finance metadata/report/export grant permits binary or archive access.


## 6. API edge dan deployment authorization boundary

- Installation scope adalah batas deployment yang dipilih server dari konfigurasi runtime/connection binding yang tervalidasi. Client tidak dapat memilih atau override scope melalui tenantId, installationId, Host, forwarded host, query, cookie tambahan, atau header custom.
- V1 mengisolasi klien melalui backend/database/secrets/storage/provider credentials terpisah. Tidak ada shared-database tenant partitioning V1. Di dalam satu instalasi, seluruh use case tetap memvalidasi ownership/resource scope dan relasi aggregate; identifier yang valid bukan bukti akses.
- Workload identity merupakan actor terpisah dari Admin dan Provider. Worker in-process V1 memakai principal internal per instalasi dengan capability/action scope terbatas per handler; Outbox event/payload tidak mengautentikasi pengirim. Credential audience-bound, rotatable/revocable, dan principal per proses baru diwajibkan jika worker kelak benar-benar dipisah ke deployment independen. DB/secret access tetap dibatasi pada kebutuhan runtime.
- Provider actor hanya dapat masuk melalui adapter callback terdaftar dengan provider-specific signature/authentication dan merchant/environment binding. Payload tidak dapat memilih installation, tenant, actor, role, permission, Booking state, atau resource owner. Adapter mencari internal instruction/order binding dan menolak mismatch.
- Trusted proxy hanya mengubah request context setelah peer lolos konfigurasi trust; X-Forwarded-* dari client langsung diabaikan/ditolak. Canonical host/origin berasal dari allowlist konfigurasi instalasi.
- Browser cookie mutation wajib memenuhi CSRF token yang terikat session/capability dan Origin/Referer allowlist. Tidak ada bypass berdasarkan public route, login, atau endpoint yang dianggap low risk. Server-to-server routes memakai workload/provider authentication dan tidak menerima cookie session.

Default deny berlaku pada seluruh boundary di atas.
