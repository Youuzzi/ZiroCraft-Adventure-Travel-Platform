# Traceability Data Backend V1

 > **Otoritas Operasional V1:** baris traceability mengikuti [Model Operasional V1](./operational-model-v1.md) dan [Spesifikasi Roster Kru Departure Sederhana](./sg-004-minimal-departure-crew-roster-specification.md). Kesiapan PRE_TRIP dikoordinasikan secara offline; hanya roster kru Departure sederhana yang direpresentasikan di Core.


> Status: baseline traceability rancangan. Nama use case merujuk [Katalog Use Case Backend V1](./backend-use-case-catalog.md). Model/tabel di bawah diambil dari Prisma schema pada main saat dokumen dibuat; service name adalah target application boundary, bukan class yang diklaim sudah tersedia. Endpoint mengikuti [Kontrak API V1](../api/api-contracts-v1.md), kecuali ditandai belum memiliki kontrak endpoint rinci.

## 1. Tujuan

Traceability menghubungkan kebutuhan ke implementasi dan bukti pengujian. Setiap perubahan harus dapat ditelusuri melalui:

**Use case → aggregate/table owner → application service → endpoint/worker → permission/scope → transaction/invariant → test evidence.**

Jangan menyimpulkan implementasi lengkap hanya karena tabel atau endpoint rancangan tersedia. Kolom status menunjukkan apakah kontrak sudah ada atau masih harus ditetapkan sebelum implementasi.

## 2. Aturan kepemilikan data

- Tabel hanya boleh ditulis oleh owning module.
- Modul lain membaca melalui application query/interface atau event contract; jangan melakukan cross-module Prisma write.
- Foreign key/constraint database adalah pertahanan integritas tambahan, bukan pengganti authorization.
- Service name di bawah adalah nama konseptual. Penamaan akhir harus konsisten dengan NestJS module boundaries.
- Endpoint bertanda **TBD** wajib dilengkapi pada API contract sebelum modul dinyatakan Ready.
- Test ID adalah identifier target untuk file/spec test; path final ditetapkan ketika struktur test diimplementasikan.

## 3. Traceability setiap domain

Design package references:
- [SG-001 — Booking and Public Checkout](./sg-001-booking-public-checkout-design.md)
- [SG-008 — CMS Media Purpose Isolation](./sg-008-cms-media-purpose-isolation-design.md)
- [Operational Model V1](./operational-model-v1.md)
- [SG-004 — Minimal Departure Crew Roster](./sg-004-minimal-departure-crew-roster-specification.md)

| Use case ID | Aggregate / model owner (Prisma) | Target application boundary | API / entry point | Permission / scope | Test evidence minimum | Status kontrak |
|---|---|---|---|---|---|---|
| IAM-001 | User, Session, AuditEvent | Identity.Login | POST /auth/login | Public login; account state | IAM-LOGIN-001..006 | Endpoint awal ada; full security tests pending |
| IAM-002 | Session, MFACredential, AuditEvent | Identity.CompleteMfaLogin | POST /auth/mfa/verify | MFA_PENDING challenge-bound | IAM-MFA-LOGIN-001..008 | Implemented on main via PR #29; PostgreSQL concurrency CI #181/#182 passed |
| IAM-003 | Session, RecoveryCode, AuditEvent | Identity.RecoverMfaLogin | POST /auth/mfa/recovery | MFA_PENDING challenge-bound | IAM-MFA-RECOVERY-001..006 | Implemented on main via PR #29; recovery single-use/rotation/rollback CI #181/#182 passed |
| IAM-004 | Session, AuditEvent | Identity.Logout | POST /auth/logout | Valid/optional session | IAM-SESSION-LOGOUT-001..003 | Endpoint awal ada |
| IAM-005 | User, UserRole, Role, RolePermission, Permission, Session | Identity.GetCurrentUser | GET /auth/me | Session active | IAM-ME-001..004 | Endpoint awal ada |
| IAM-006..009 | MFACredential, RecoveryCode, Session, AuditEvent | Identity.ManageMfa | /auth/mfa/* | self-management + step-up | IAM-MFA-LIFECYCLE-001..012 | Implemented on main via PR #29: atomic TOTP counter + recovery rotation; PostgreSQL tests pass, full browser E2E remains production gate |
| IAM-010..015 | User, Role, Permission, UserRole, RolePermission, Session, AuditEvent | Identity.ManageAccess | GET /admin/roles; GET /admin/users/{userId}/roles; POST /admin/users/{userId}/roles/{roleCode}/grant; POST /admin/users/{userId}/roles/{roleCode}/revoke; staff lifecycle endpoints pada IAM-LIFE traceability | identity.role.read/manage + identity.user.*; explicit delegation ceiling; fresh step-up/reason/idempotency; role catalog deployment-managed | IAM-RBAC-001..012; SEC-AUDIT-001..006 | Target contract; Admin RBAC endpoints, grant/revoke runtime, permission cache invalidation, and DB audit envelope extension belum tersedia/terverifikasi di main |
| CMS-001..006, CMS-012..013 | Page, PageRevision, SiteConfiguration, SiteConfigurationRevision, FaqItem, NavigationMenu, NavigationItem, GalleryAlbum, GalleryItem, SlugRedirect | Cms.ContentManagement | /admin/cms/* | cms.page.*, cms.site_configuration.*, cms.navigation.*, cms.faq.*, cms.gallery.*; owner/revision scope | CMS-TPL-001..003, CMS-REV-001..003, CMS-PUB-001..006, CMS-SITE-001..002, CMS-NAV-001, CMS-SEO-001 | Blueprint diperinci; runtime belum ada |
| CMS-007..009, CMS-011 | MediaAsset (CMS_CONTENT), MediaAssetUploadIntent, GalleryItem, PageRevisionMedia, SiteConfigurationRevisionMedia | Cms.MediaManagement + MediaStoragePort + MediaScanWorker | /admin/cms/media/* + internal scanner worker | cms.media.*; CMS_CONTENT + quarantine/owner/revision scope | CMS-MEDIA-001..008 | Schema/migration/guards merged via PR #46; runtime blocked until target data preflight and provider/scanner adapters |
| CMS-010 | PageRevision, SiteConfigurationRevision, PageRevisionMedia, SiteConfigurationRevisionMedia, MediaAsset | Cms.PublicRead | GET /public/site, /public/pages/{slug} | Public published pointer only; media CLEAN+PUBLIC+revision association | CMS-PUB-005, CMS-MEDIA-003..006 | Blueprint diperinci; runtime belum ada |
| CMS-014..018 | TeamMemberProfile, TeamMemberProfileRevision, TeamMemberProfileRevisionMedia, MediaAsset (CMS_CONTENT), SiteConfigurationRevision (published official WhatsApp contact) | Cms.TeamMemberProfileManagement + Cms.PublicTeamDirectory | /admin/team-members/* termasuk POST /admin/team-members/{id}/preview; GET /public/team-members; GET /public/team-members/{slug}; public web `/team`, `/team/{slug}`; CMS `/cms/team-members`; API `/admin/team-members/*`, `GET /public/team-members`, `GET /public/team-members/{slug}`; API returns `cta.whatsappUrl` server-side; preview permission `cms.team_member.preview` + no-store; cache invalidation on reorder/profile lifecycle/SiteConfiguration publish | cms.team_member.*; published snapshot only; media CLEAN+PUBLIC+revision-bound; official contact from published SiteConfigurationRevision; no booking side effect | CMS-TEAM-001..025 | Desain baru 10 Desember 2026; aggregate/revision/media schema, migration, API/runtime/Admin UI/public UI belum tersedia di main; TeamMemberProfileRevisionMedia menambah association guard CMS_CONTENT kesepuluh pada target SG-008 (sembilan guard baseline sudah ada di main) |
| CAT-001..003 | Destination, ExperienceCategory, TravelProduct, TravelProductRevision, ProductDestination, ProductExperience, ProductMedia, ProductFacility, ProductRequirement, ProductSafetyNotice, MediaAsset (CATALOG_CONTENT), MediaAssetUploadIntent, TravelProductRevisionMedia | Catalog.ProductManagement + CatalogMediaManagement + MediaStoragePort + MediaScanWorker | /admin/catalog/* + /admin/catalog/media/* | catalog.product.* + catalog.product.media.*; CATALOG_CONTENT + product/revision scope | CAT-PUBLISH-001..012, CAT-MEDIA-001..008 | Schema purpose and guards merged via PR #46; media runtime blocked until target data preflight and provider/scanner adapters |
| CAT-004..008 | PricePackage, PackageInclusion, AddOn, ProductAddOn, MeetingPoint, PackageMeetingPointPrice | Pricing.PackageAndQuote | /admin/pricing/*; Booking quote orchestration | pricing.package.*; product scope | PRICE-CALC-001..012 | Rancangan |
| CAT-009 | ItineraryVariant, ItineraryDay, ItineraryItem | Catalog.ItineraryManagement | /admin/catalog/* itinerary contract TBD | catalog.product.update; compatibility scope | CAT-ITINERARY-001..008 | Endpoint detail TBD |
| CAT-010 | Published catalog revisions and relations | Catalog.PublicRead | GET /public/destinations, /public/travel-products | Public published only | CAT-PUBLIC-001..008 | Rancangan |
| SCH-001..002 | Departure, DepartureMeetingPoint | Scheduling.DepartureManagement | /admin/scheduling/departures | scheduling.departure.* | SCH-DEPARTURE-001..010 | Rancangan |
| SCH-003 | Departure, CapacityAllocation | Scheduling.AvailabilityQuery | GET /public/departures | Public catalog scope | SCH-AVAILABILITY-001..005 | Rancangan |
| SCH-004..007 | Departure, CapacityAllocation | Scheduling.CapacityAllocation | Internal application interface / worker | Booking orchestration; system reconciliation | SCH-CAPACITY-001..014 | Internal contract TBD |
| SCH-008 | Departure, DepartureCancellationEvent, DepartureCancellationResolution | Scheduling.OperatorCancellation | Admin Departure cancellation endpoint TBD | scheduling cancellation permission TBD; scope Departure | SCH-CANCEL-001..006 | Endpoint/permission code TBD |
| IDENTITY-001 | BookingParticipant dan policy identitas berversi per instalasi | Booking.ValidateIdentityPolicy | POST /public/checkout/contexts; POST /public/bookings | Policy dibaca server-side; NUN V1 mewajibkan NIK 16 digit + alamat; tidak ada upload KTP; Core tidak mengunci jenis dokumen | IDENTITY-POLICY-001..008 | Blocker schema/migration; lihat schema-design-reconciliation-identity-and-roster.md |
| BKG-001..003, BKG-013 | Booker, Booking, BookingParticipant, PublicCheckoutContext, CheckoutParticipantSlot, `PublicBookingAccessGrant` (target additive), BookingAddOn, BookingPriceSnapshot, BookingPriceSnapshotLine, BookingRefundPolicySnapshot, BookingStatusHistory, IdempotencyRecord | Booking.OpenTripBooking + Booking.ParticipantCheckout + Booking.BookerAccess | POST /public/checkout/contexts; POST /public/bookings (`participants[]` termasuk NIK sebagai teks); penerimaan Private Trip menggunakan context yang terikat pada Offer yang tepat; halaman Booking/pembayaran pada website | Anonymous checkout context terikat pada slot peserta; PII field validation/encryption policy; tidak ada akun pelanggan/OTP/intake link | BKG-OPEN-001..014, BKG-PAX-CHECKOUT-001..010, BKG-ACCESS-001..004, IDENTITY-NIK-CHECKOUT-001..008 | Migration SG-001 yang ada masih memuat artefak upload KTP dari desain sebelumnya; keputusan Owner menghapus upload KTP memerlukan migration additive untuk membuang tabel/guard terkait. `PublicBookingAccessGrant` tetap blocker; runtime Booking belum diimplementasikan |
| BKG-004, BKG-014..015 | PrivateTripRequest, PublicPrivateTripRequestAccessGrant (target additive), PrivateTripOffer | Booking.CreatePrivateTripRequest + Booking.PrivateTripRequestAccess + Booking.ReadPrivateTripOffer | POST /public/private-trip-requests; GET /public/private-trip-requests/current; GET /public/private-trip-requests/current/offers; GET /public/private-trip-requests/current/offers/{offerReference}; POST accept/decline | Cookie request-scoped hash-only; scope satu Request; rate limit; `offerReference` hanya locator | BKG-PRIVATE-REQUEST-001..006, BKG-PRIVATE-ACCESS-001..010 | Desain API/schema/authorization telah ditambahkan; migration dan runtime belum tersedia |
| BKG-005..007 | PrivateTripRequest, PrivateTripOffer, PrivateTripOfferLine, Departure, Booking, CapacityAllocation, PaymentObligation | Booking.PrivateTripOffer | GET/POST /admin/private-trip-requests/*; PUT/POST /admin/private-trip-offers/*; POST /public/private-trip-offers/{offerReference}/accept dan /decline | `booking.private_trip.read` / `booking.private_trip.offer`; cookie `PublicPrivateTripRequestAccessGrant` + checkout context terikat Offer | BKG-PRIVATE-OFFER-001..016 | Desain kontrak telah ditetapkan; migration dan runtime belum tersedia |
| BKG-008..009 | BookingCancellationRequest, Booking, BookingParticipant, BookingStatusHistory, Departure, CapacityAllocation | Booking.Cancellation | `/admin/bookings/*/cancellation-requests/*/review` | `booking.cancellation.review`; scope BOOKING/PARTICIPANT; verified booking access | BKG-CANCEL-001..017 | Main belum memiliki scope_type/participant_id pada BookingCancellationRequest dan status participant hanya ACTIVE; target participant lifecycle memerlukan migration additive. Admin mencatat permintaan melalui kanal resmi NUN; tidak ada endpoint/formulir pembatalan publik |
| BKG-010..012 | Booking, BookingStatusHistory, Departure, CapacityAllocation, BookingPriceSnapshot | Booking.Lifecycle | Worker/admin lifecycle entry points | System lifecycle / scheduling scope | BKG-LIFECYCLE-001..012 | TBD |
| BKG-016 | Booking, Departure, CapacityAllocation, IdempotencyRecord, AuditEvent, OutboxMessage | Booking.Reschedule | POST /admin/bookings/{bookingId}/reschedules | `booking.reschedule.manage` + fresh MFA step-up; seluruh Booking dan peserta; target Departure kompatibel dan tersedia; maksimal satu pemindahan; batas permintaan pelanggan H-7; snapshot harga/pembayaran tidak berubah | BKG-RESCHEDULE-001..010 | Kontrak API/transaction/authorization ditetapkan; migration/runtime belum diimplementasikan; allocation_sequence 1..2 membuktikan satu pemindahan |
| PAY-001..002 | PaymentObligation, PaymentInstruction | Payment.Obligation | Internal Booking orchestration; admin read contract | Satu PaymentObligation per Booking; transaksi provider agregat; ledger alokasi peserta immutable untuk paid-share/refund/forfeiture | PAY-OBLIGATION-001..008 | Internal write contract TBD |
| PAY-003 | PaymentSubmission, MediaAsset (PAYMENT_PROOF), MediaAssetUploadIntent, IdempotencyRecord | Payment.Submission | POST /public/bookings/{bookingReference}/payment-proof-upload-intents; POST /public/bookings/{bookingReference}/payment-submissions | Verified booking access; payment proof purpose + submission scope | PAY-SUBMISSION-001..010 | Database purpose/intent/source-binding guards merged via PR #46; submission runtime and binary read remain unimplemented/separately permissioned |
| PAY-010 | PaymentException, PaymentExceptionApplication, PaymentExceptionResolution, PaymentTransaction, PaymentTransactionParticipantAllocation, PaymentObligation, MediaAsset (REFUND_PROOF), MediaAssetUploadIntent | Payment.ExceptionReconciliation | GET /admin/payment-exceptions; GET /admin/payment-exceptions/{exceptionId}; POST /admin/payment-exceptions/{exceptionId}/proof-upload-intents; GET /admin/payment-exceptions/{exceptionId}/proof; POST /admin/payment-exceptions/applications; POST /admin/payment-exceptions/{exceptionId}/resolutions | `payment.exception.read`, `payment.exception.resolve`, `payment.exception.proof.read` + step-up; receipt tepercaya; proof terikat pada exception | PAY-EXCEPTION-001..012 | Desain API/schema telah ditetapkan; `payment_exception_id` target upload intent memerlukan migration additive; runtime persistence belum tersedia |
| PAY-004..005 | PaymentSubmission, PaymentVerification, PaymentTransaction, PaymentTransactionParticipantAllocation, PaymentObligation, Booking, AuditEvent | Payment.Verification | POST /admin/payments/submissions/{submissionId}/verification; webhook Midtrans | `payment.submission.verify` untuk verifikasi manual; workload identity + signature/provider event validation untuk webhook Midtrans | PAY-VERIFY-001..014 | Rancangan; runtime belum tersedia |
| PAY-006..008 | Refund, RefundPaymentTransactionSource, RefundPayout, RefundPayoutAttempt, PaymentTransactionParticipantAllocation, BookingParticipant, PaymentObligation, MediaAsset (REFUND_PROOF), MediaAssetUploadIntent | Payment.Refund | /admin/refunds/* | payment.refund.*; source-payment scope; payout proof separately permissioned | PAY-REFUND-001..017 | Exact-attempt proof binding dan one-time claim guards merged via PR #46; main belum menegakkan satu payout sukses per Refund (hanya UNIQUE refund_id+payout_sequence). Target UNIQUE(refund_id) dicatat sebagai REFUND-PAYOUT-001; migration dan runtime belum tersedia. |
| PAY-009 | PaymentTransaction, RefundPayout, ReconciliationRecord | Payment.ReconciliationRead + Finance.Reconciliation | GET/POST /admin/finance/reconciliations | finance.reconciliation.read/create; source scope; step-up for create per policy | PAY-RECON-001..008; FIN-RECON-001..010 | Typed source (committed PaymentTransaction or successful RefundPayout), unique statement-line identity, immutable match/discrepancy, idempotency and source ceiling; migration/runtime belum tersedia |
| PAY-011 | PaymentTransactionParticipantAllocation, BookingParticipant, PaymentObligation | Payment.ParticipantAllocationRead | GET /admin/bookings/{bookingId}/payment-allocations | `payment.allocation.read`; scope Booking/peserta/transaksi sumber; tanpa NIK | PAY-ALLOCATION-001..006 | Main belum memiliki ledger alokasi, Refund.booking_participant_id, nullable legacy payment_transaction_id, atau refund_payment_transaction_sources; desain target telah ditetapkan, migration/runtime belum tersedia |
| PAY-012 | PaymentTransaction, PaymentTransactionParticipantAllocation, PaymentAllocationAdjustment, BookingParticipant, PaymentObligation | Payment.ParticipantAllocationAdjustment | POST /admin/bookings/{bookingId}/payment-allocation-adjustments | `payment.allocation.adjust` + fresh step-up; batch reallocation zero-sum, source reference wajib, scope Booking/peserta/transaksi | PAY-ALLOC-007..012 | Desain batch adjustment append-only telah ditetapkan; migration/runtime belum tersedia |
| OPS-001 | Departure, Booking, BookingParticipant, CapacityAllocation, DepartureHistoryParticipant | Operations.ParticipantManifest | /admin/operations/departures/{id}/manifest | operations.manifest.read; scope PII peserta sesuai kebutuhan | OPS-MANIFEST-001..014 | Read model dari Booking terkonfirmasi dan allocation eligible; tidak ada persistence atau endpoint kehadiran fisik |
| OPS-004..006 | TripExecution, OperationalChecklist, ChecklistRecord, OperationalNote | Operations.TripExecution | /admin/operations/departures/{id}/execution/* | operations.execution.manage, operations.checklist.* (hanya ON_TRIP/POST_TRIP) | SG003-OPS-001..004 | SG-003 disederhanakan: panduan perlengkapan peserta merupakan konten editorial CMS yang sudah ada; tidak ada persistence/workflow readiness PRE_TRIP; koordinasi dilakukan offline; runtime belum diimplementasikan |
| OPS-007 | CrewProfile, DepartureCrewRosterEntry, optional execution-bound CrewAssignment | Operations.DepartureCrewRoster | /admin/crew; /admin/operations/departures/{id}/crew-roster | crew.read/manage/pii.read; scoped operations.crew.roster.read/manage | SG004-ROSTER-001..006 | Roster administratif sederhana yang dikelola Admin per Departure; konfirmasi/ketersediaan kru dilakukan offline; tidak ada katalog peran, mesin multi-peran, otomasi benturan jadwal/buffer, state machine lifecycle, atau handoff TripExecution; schema dan runtime belum diimplementasikan |
| OPS-008 | DepartureHistoryRecord, DepartureHistoryParticipant | Operations.DepartureHistory | GET /admin/operations/departures/{id}/history; POST /admin/operations/departures/{id}/history/finalize | operations.departure_history.read/finalize | OPS-HISTORY-001..010 | Rancangan |
| FIN-001 | Booking, PaymentObligation, PaymentTransaction, RefundPayout, Expense, FinanceAdjustment, PaymentException, ReconciliationRecord | Finance.OverviewQuery | GET /admin/finance/overview | finance.read; finance data scope; currency/date-basis disclosure | FIN-OVERVIEW-001..008 | Separate metrics, source/date basis, status scope, aggregate-before-join, no duplicate recognition; reporting projection only |
| FIN-002..003 | Expense, ExpenseCategory, MediaAsset (EXPENSE_ATTACHMENT), MediaAssetUploadIntent, AuditEvent, IdempotencyRecord | Finance.ExpenseManagement + FinanceMediaManagement | /admin/finance/expenses/* + /admin/finance/media/* | finance.expense.*; attachment read/upload separately permissioned; step-up for void | FIN-EXPENSE-001..010 | Exact-Expense binding and one-time attachment claim guards merged via PR #46; void metadata/lifecycle and remaining runtime remain unimplemented |
| FIN-004 | FinanceAdjustment, IdempotencyRecord, AuditEvent | Finance.Adjustment | GET/POST /admin/finance/adjustments | finance.adjustment.read/create; source-context scope; step-up per policy | FIN-ADJUSTMENT-001..008 | Signed reporting-only adjustment, exact immutable reversal, no cash/source mutation; target schema/runtime belum tersedia |
| FIN-005 | ReconciliationRecord, PaymentTransaction, RefundPayout, IdempotencyRecord, AuditEvent | Finance.Reconciliation | GET/POST /admin/finance/reconciliations | finance.reconciliation.read/create; source + settlement-account scope; step-up per policy | FIN-RECON-001..010 | Exactly one canonical typed source; unique statement-line tuple; append-only match/discrepancy/reversal; no cash recognition or source mutation; migration/runtime belum tersedia |
| FIN-006 | Read models from source domains + FinanceReportExportJob, IdempotencyRecord, AuditEvent | Finance.Reporting | GET /admin/finance/reports/{reportKey}; POST /admin/finance/reports/{reportKey}/exports; GET export status; GET scoped download | finance.report.read/export/download; source/requester scope; step-up/approval per policy | FIN-REPORT-001..012; FIN-AUTH-001..006 | Metric definitions/date basis/currency isolation, persisted private export-job contract, permission separation, requester/resource scope, step-up, and fail-closed audit specified; runtime/export persistence belum tersedia |
| INT-001..004 | OutboxMessage, NotificationTemplate, NotificationDelivery, NotificationDeliveryAttempt | Integration.OutboxAndNotification | Worker entry points; /admin/integrations/outbox; /admin/notifications/* | Workload identity; outbox.read/replay, notification.template.*, notification.delivery.read | INT-OUTBOX-001..014 | Internal contract TBD |
| INT-005..007 | AuditEvent, LegalHoldCase, LegalHoldSubject, RestrictedEvidenceRecord generik, DataRetentionPolicy | Security.AuditAndDisclosure + Evidence.RestrictedAccess | /admin/audit-events; scoped /admin/restricted-evidence/search dan akses metadata/file; /admin/legal-holds/*; /admin/data-retention-policies/* | audit.read, evidence.intake, evidence.restricted.search/metadata.read/file.read, evidence.disclose, participant.pii.read, participant.identity.read_full, legal_hold.*, retention_policy.* | SEC-AUDIT-001..014, EVD-ACCESS-001..012 | AuditEvent actor envelope, action payload allowlist, redaction, append-only, dan fail-closed behavior ditentukan; audit/evidence runtime coverage belum lengkap. Restricted Evidence tidak aktif pada NUN V1 dan bukan blocker checkout |

## 4. Traceability wajib per modul sebelum implementasi

Setiap modul yang masuk sprint harus mengganti row agregat/range dengan traceability satu baris per use case kritis, setidaknya:

- Exact Prisma models/tables read and written.
- Exact NestJS application service/use-case handler.
- Exact controller + HTTP method/path or worker/event entry point.
- Exact permission code(s), resource scope, and step-up policy.
- Exact transaction boundary, lock order, idempotency key scope, and outbox effects.
- Exact unit/integration/e2e test file or test case ID, including negative authorization and concurrency.
- Tautkan workflow CI/commit yang berhasil dan benar-benar membuktikan perilaku tersebut.

## 5. Kontrak akses data

- Nama repository method harus mengikuti tujuan domain (misalnya `findPublishedBySlug`, `allocateCapacity`, `consumeRecoveryCode`), bukan passthrough tabel generik.
- Read model boleh menggabungkan beberapa sumber yang dimiliki domain berbeda hanya melalui query contract yang didefinisikan secara eksplisit. Write use case boleh mengoordinasikan beberapa modul, tetapi setiap modul tetap memiliki hak tulis atas datanya.
- Tidak boleh ada Prisma update langsung lintas modul. Jika workflow melibatkan beberapa modul, definisikan orchestrator dan kontrak konsistensi transaksi sebelum implementasi.
- Setiap field yang diklasifikasikan sebagai PII, credential, evidence, bukti pembayaran, record keuangan, atau konten publik wajib memiliki kebijakan read/write eksplisit.
- Baris traceability tidak boleh ditandai implemented sebelum tersedia bukti code, test, permission, dan CI pada branch main.

## 6. Kesenjangan kontrak yang masih terbuka

Sebelum modul terkait dinyatakan Ready, lengkapi kontrak endpoint/worker berikut pada API/Integration Contract:

- Kontrak internal alokasi/pelepasan kapasitas Scheduling dan rekonsiliasi.
- Administrasi itinerary Catalog serta inclusion/add-on paket.
- Pembatalan Departure oleh operator dan reschedule.
- Alur pencatatan permintaan pembatalan oleh Admin setelah pelanggan menghubungi kanal resmi NUN, serta kontrak akses Booking aman/verifikasi untuk kebutuhan checkout.
- Persistence peserta checkout langsung dan satu attestation tingkat Booker; tidak ada konfirmasi mandiri peserta, akun pelanggan, intake token, link pengiriman peserta, OTP, atau upload foto KTP. NIK dikirim sebagai teks dan dienkripsi.
- SG-003 tidak memiliki persistence atau dependensi readiness PRE_TRIP; panduan perlengkapan peserta menggunakan konten editorial CMS yang sudah ada. SG-004 hanya memerlukan record roster kru Departure sederhana; lihat amendemen dan spesifikasi roster minimal.
- Entry point worker untuk expiry Booking dan reschedule.
- Pembuatan PaymentObligation dan webhook provider (jika gateway dipilih).
- Kontrak pembacaan rekonsiliasi pembayaran/refund.
- API-ACCESS-002: desain request-scoped `PublicPrivateTripRequestAccessGrant`, endpoint public read Request/Offer, serta kontrak accept/decline sudah ditetapkan; migration dan runtime masih belum tersedia.
- PAY-EXCEPTION-001: persistence dana aktual yang belum dapat diakui sebagai PaymentTransaction dan kontrak rekonsiliasi exception.
- Finalisasi/koreksi Departure History.
- Lease/claim/dead-letter worker Outbox dan pengelolaan template Notification.
- Kontrak endpoint/proses akses Restricted Evidence, Legal Hold, dan worker retensi.
- Provisioning/invitation Owner awal, reset password, dan lifecycle MFA lengkap.

Jangan mengarang endpoint hanya untuk mengisi matriks; tetapkan bentuk kontrak dan aktor terlebih dahulu.


## Kesenjangan schema yang diketahui sebelum implementasi

| Gap | Target model/decision | Status |
|---|---|---|
| SG-001 | Field peserta checkout langsung dan binding slot peserta; policy identitas tetap dapat dikonfigurasi per instalasi. NUN V1 hanya meminta NIK sebagai teks dan tidak mengunggah foto KTP atau membuat Restricted Evidence untuk identitas | Fondasi checkout dan field peserta telah digabung ke main melalui PR #40. Runtime belum diimplementasikan. Schema/migration main masih memiliki artefak upload KTP legacy yang wajib dibersihkan melalui migration additive sebelum checkout runtime; tidak ada participant intake token/account |
| SG-003 | Tidak ada persistence operasional PRE_TRIP; hanya menggunakan konten CMS yang sudah ada; template checklist eksekusi hanya ON_TRIP/POST_TRIP | CHECK pada migration main membatasi template checklist ke ON_TRIP/POST_TRIP; tidak ada tabel persiapan/readiness |
| SG-004 | Minimal DepartureCrewRosterEntry | Minimal roster contract defined; persistence migration required before runtime CRUD |
| SG-005 | Rate-limit bucket/adapter persisten | Sudah diimplementasikan pada main melalui PR #29; pengujian PostgreSQL multi-instance lulus pada CI #181/#182 |
| SG-006 | Penggunaan/penghapusan index expiry MFA challenge | Selesai: index yang tidak digunakan dihapus; expiry challenge ditegakkan melalui pencarian row dan TTL challenge yang dibatasi |
> Desain kanonis SG-008: [SG-008 — Desain Isolasi Purpose Media CMS dan Domain V1](./sg-008-cms-media-purpose-isolation-design.md). CMS_CONTENT dan CATALOG_CONTENT merupakan purpose terpisah; purpose bukti keuangan diisolasi dan RestrictedEvidence tetap berada pada subsistem tersendiri.

| SG-008 | Klasifikasi purpose MediaAsset dan association guard; RestrictedEvidence tetap terpisah | Migration purpose Prisma + MediaAssetUploadIntent dan sembilan DB association/media-integrity guards baseline sudah digabung melalui PR #46; preflight read-only DB/storage target serta runtime provider/scanner masih wajib sebelum aktivasi CMS/Media |

Kesenjangan ini dipetakan ke use case dan kontrak API. Lihat [Blueprint Resolusi Schema Gaps](./schema-gap-resolution-blueprint.md) dan [Kontrak Restricted Evidence dan Checkout Upload](./restricted-evidence-and-checkout-upload-contract.md).

### Perubahan traceability keamanan identitas

| Use case | Data owner | Application boundary | API | Permission/control | Evidence |
|---|---|---|---|---|---|
| IAM-016 | RateLimitBucket, AuditEvent | Identity.ConsumeLoginRateLimit | POST /auth/login | Account + client IP HMAC scopes; 429 + Retry-After | Unit + PostgreSQL multi-client concurrency test |
| IAM-017 | RateLimitBucket, AuditEvent | Identity.ConsumeMfaRateLimit | MFA verify/recovery/enroll verify/step-up/recovery rotate | Challenge owner resolves to user; HMAC scope; no raw identifiers | Unit + PostgreSQL multi-client concurrency test |
| IAM-018 | RecoveryCode, Session, AuditEvent | Identity.RotateRecoveryCodes | POST /auth/mfa/recovery/rotate | `identity.mfa.rotate_recovery` + 300s step-up | Atomic revoke/insert transaction; PostgreSQL rollback/concurrency coverage pending |
| IAM-011, IAM-013 | User, UserInvitation (target additive), Session, AuditEvent | Identity.ManageStaffLifecycle | POST /admin/users/invitations; POST /admin/users/{id}/invitations/resend; POST /admin/users/{id}/invitations/revoke; POST /auth/invitations/accept; POST /admin/users/{id}/suspend; POST /admin/users/{id}/reactivate; POST /admin/users/{id}/disable | identity.user.invite/manage; invitation token hash-only; fresh step-up, reason, Idempotency-Key; state transition guards | IAM-LIFE-001..014 | Target contract; UserInvitation migration, notification secure delivery, endpoints, and runtime belum tersedia |
| IAM-010 | Session, User, AuditEvent | Identity.RevokeSessions | POST /admin/users/{id}/sessions/revoke-all; also invoked atomically by suspend/disable | identity.session.revoke + fresh step-up/reason/idempotency; revoke MFA_PENDING; no auth_epoch duplication | IAM-SESSION-001..008 | Target contract; revoke-all runtime and cross-instance session guard verification belum tersedia |
| IAM-019 | MFACredential, RecoveryCode, Session, AuditEvent | Identity.AdminAssistedMfaRecovery | No endpoint until ZiroCraft security policy is approved | Independent identity verification; dual-control decision; out-of-band notice; one-time re-enrollment; no bypass | IAM-MFA-ADMIN-001..006 | Explicit policy gate; no permission/API/runtime is authorized yet |


Persyaratan data dan batas policy yang telah dikonfirmasi klien diindeks pada [Register Keputusan Bisnis NUN ADVENTURE V1](../business/client-decisions-and-open-items.md). Persyaratan field peserta bukan keputusan terbuka; pekerjaan engineering yang tersisa adalah memastikan persistence BookingParticipant mendukung formulir checkout langsung. Tidak diperlukan infrastruktur delivery link, token, atau OTP.


### SG-001 migration cleanup traceability

SG-001 pada `main` belum sepenuhnya sesuai keputusan NUN tanpa foto KTP: migration lama masih mewajibkan KTP_FRONT pada dua deferred completion function dan memiliki TemporaryRestrictedUpload di Prisma/SQL. Target cleanup adalah:

- Booking V1 commit tanpa RestrictedEvidence atau upload; Booker attestation, field wajib, participant count, dan slot/context binding tetap diwajibkan.
- PublicCheckoutContext completion memeriksa Booking target/count dan tepat satu slot per peserta, bukan upload CLAIMED.
- RestrictedEvidence generik tetap opsional dan terpisah; composite FK participant/Booking dipertahankan, sedangkan KTP pair CHECK, partial unique KTP index, dan evidence deferred checkout trigger dihapus.
- TemporaryRestrictedUpload beserta model/relations, upload lifecycle, storage references, scanner metadata, dan claim KTP dilepas melalui migration additive.
- Preflight harus membuktikan row upload, claimed evidence, object storage/version/checksum, retention, dan Legal Hold telah memiliki disposition; data historis tidak dihapus otomatis.
- Tambahkan PostgreSQL behavior probes untuk sukses tanpa evidence/upload dan kegagalan pada peserta/slot/context yang tidak cocok, serta upgrade fixtures untuk bukti historis.

Sebelum migration cleanup dan Prisma/SQL/catalog/test sinkron, checkout runtime SG-001 tetap diblokir. Perubahan ini belum tersedia di `main` dan belum diimplementasikan oleh PR dokumentasi.

## Audit persistence dan invariant SG-001 — 10 Desember 2026

- participants[].nik pada API dipersist sebagai BookingParticipant.identity_reference_ciphertext; tidak ada kolom plaintext NIK pada Prisma. Runtime harus memvalidasi string tepat 16 digit dan mengenkripsinya sebelum persistence. SQL SG-001 hanya mensyaratkan ciphertext nonkosong untuk intake versi 1.
- DOB disimpan sebagai DATE dan diwajibkan oleh CHECK completeness versi 1, tetapi usia minimal 17 tahun dihitung oleh runtime saat checkout; belum ada CHECK SQL untuk batas usia. Gender MALE/FEMALE sudah dibatasi CHECK. Alamat KTP adalah teks yang diketik lalu dienkripsi; emergency contact wajib, health notes opsional.
- Participant status pada main masih ACTIVE-only. Status CANCELLED/FORFEITED dan cancellation scope participant adalah migration/application target additive.
- PaymentPlan API hanya FULL atau DEPOSIT_AND_BALANCE dan backend menghitung DP. Namun migration SG-001 main menimpa equality 50% dari migration integrity dengan rentang >=50% dan <100%; catalog assertion/probe masih menerima 50.01%/99.99%. Tambahkan migration additive untuk equality tepat 50% dan perbarui test; preflight harus fail-closed untuk PaymentObligation legacy yang tidak sesuai tanpa mengubah nominal historis.
- Belum ada dedicated SG-001 transaction behavior probe di main. Catalog DP probe saat ini hanya menguji batas minimum/kurang dari 100%, bukan fixed 50%; tambahkan dedicated probe transaksi deferred checkout tanpa evidence setelah migration cleanup dan probe DP exact-50%.
