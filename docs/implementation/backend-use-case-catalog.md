# Katalog Use Case Backend V1

> **SG-002 hold:** OPS-001 manifest-with-live-attendance, OPS-002 attendance recording, and OPS-003 actual-departure recording are future use cases only and must not be implemented or expanded while SG-002 is ON HOLD. OPS-008 history finalization must not assume live attendance persistence is available; any dependency on SG-002 remains blocked until explicit resumption. Booking's verified DP/FULL `CONFIRMED` trigger remains approved and separate from the held Operations delivery.

> Status: spesifikasi use case rancangan untuk implementasi. ID pada dokumen ini menjadi referensi stabil lintas API, authorization, traceability, dan test. Nama application service adalah tanggung jawab target, bukan klaim bahwa class/runtime tersebut sudah ada. Keputusan bisnis NUN yang belum final tetap ditandai terbuka.

## 1. Cara membaca

Setiap use case mencatat aktor, prasyarat, hasil, invariant/transaksi, permission, dan pengujian minimum. Detail payload mengikuti [Kontrak API V1](../api/api-contracts-v1.md); urutan lock dan rollback mengikuti [Spesifikasi Transaksi](../domain/transaction-specifications.md); status mengikuti [Katalog Lifecycle](../domain/status-lifecycle-catalog.md).

- **Public**: pengunjung/pemesan tanpa akun pelanggan.
- **Admin**: staf dengan session aktif dan permission backend.
- **System**: worker terautentikasi melalui mekanisme workload/service identity.
- **Provider**: sistem eksternal, hanya bila integrasi provider benar-benar diaktifkan.
- Permission selalu diperiksa server-side. Role adalah konfigurasi pemetaan permission, bukan aturan domain.
- Nama service di kolom tanggung jawab adalah nama konseptual yang boleh disesuaikan saat implementasi; kontrak ownership dan perilaku tidak boleh hilang.

## 2. API bootstrap, Health, dan Database

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| CORE-001 | Bootstrap API | System; konfigurasi valid | Composition root memuat feature modules, config, request context, validation, exception mapping | Fail-fast untuk konfigurasi wajib; tidak membuka secret pada error | Missing config, invalid config, request ID, DTO whitelist, safe error |
| CORE-002 | Liveness | Public/monitor; proses hidup | Mengembalikan status proses tanpa dependency check | Tidak gagal hanya karena database down | Liveness tetap sukses saat DB unavailable |
| CORE-003 | Readiness | Monitor; API berjalan | Memeriksa dependency kritis yang diperlukan untuk melayani request | Tidak membocorkan host/credential/query | DB down menghasilkan not-ready; DB pulih menghasilkan ready |
| CORE-004 | Apply schema migration | Deployment identity | Migration runner menerapkan perubahan schema | Migration terurut; tidak ada drift Prisma/DDL/catalog | Clean deploy, upgrade dari baseline, catalog assertion |
| CORE-005 | Close database connection | System; shutdown | Menutup Prisma pool dengan graceful shutdown | Tidak menerima pekerjaan baru saat shutdown | Shutdown menutup koneksi dan tidak meninggalkan worker aktif |

## 3. Identity and Access

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| IAM-001 | Login password | Admin; akun ACTIVE | Verifikasi credential, audit outcome, buat session atau MFA challenge | Session token hanya cookie; DB menyimpan hash; MFA-enabled tidak memperoleh full session sebelum challenge selesai | Valid/invalid password, disabled user, enumeration resistance, audit |
| IAM-002 | Complete MFA login | Admin; MFA_PENDING challenge valid | Verifikasi TOTP dan aktifkan session | Challenge expiry pendek; counter TOTP dikonsumsi atomik; replay/parallel replay ditolak | Expired challenge, valid/invalid code, replay, race |
| IAM-003 | Login recovery | Admin; MFA_PENDING challenge valid | Verifikasi dan konsumsi satu recovery code | Recovery code hash-only, single-use atomik, audit tanpa secret | Valid/invalid/reused code, concurrent consumption |
| IAM-004 | Logout | Admin; session aktif atau cookie opsional | Revoke session dan clear cookie | Idempoten; session revoked tidak dapat dipakai ulang | Logout dua kali, revoked session rejected |
| IAM-005 | Read current identity | Admin; session valid | Profil minimal, effective permissions, MFA status aman | Tidak mengembalikan token, hash, secret, atau PII yang tidak perlu | Permission list, revoked/expired session, response redaction |
| IAM-006 | Enroll MFA | Admin; authenticated full session; current-user self scope | Buat enrollment pending dan tampilkan secret/URI satu kali | Secret terenkripsi; belum aktif sebelum verifikasi | Secret tidak tersimpan plaintext, pending credential tidak aktif sebelum verifikasi dan diganti secara aman saat enrollment baru dimulai, audit |
| IAM-007 | Verify MFA enrollment | Admin; authenticated full session; current-user self scope; enrollment pending | Aktifkan credential dan keluarkan recovery codes sekali | TOTP replay protection; revoke session lain sesuai security policy | Valid/invalid code, repeated code, session revocation, recovery disclosure once |
| IAM-008 | Rotate recovery codes | Admin; authenticated full session; current-user self scope; fresh TOTP step-up | Buat set baru dan invalidasi semua code lama | Atomic replacement; hanya hash tersimpan | Old codes invalid, new codes single-use, race |
| IAM-009 | Revoke/replace MFA credential | Admin; step-up dan policy yang sesuai | Revoke credential lama atau ganti melalui re-verification | Tidak boleh membuat akun terkunci tanpa recovery path yang aman | Revoke, replacement, revoke-all, audit |
| IAM-010 | Revoke sessions | Admin/system; alasan sah | Revoke satu atau seluruh session user | Suspend/disable/credential compromise harus mencabut session sesuai policy | Revoke-all race, old cookie denied |
| IAM-011 | Invite/provision first Owner | Authorized bootstrap operator | Buat invitation/provisioning flow untuk Owner awal | Tidak ada default password/akun publik; token invitation hashed, expiry, single-use | Expiry, replay, unauthorized bootstrap, audit |
| IAM-012 | Reset/rotate password | Admin; verified recovery context | Ganti password dan revoke session sesuai policy | Hash scrypt dengan parameter terkelola; tidak pernah mengirim password ke log | Old password rejected, revoke-all, token single-use |
| IAM-013 | Manage staff lifecycle | Admin; user-management permission | Invite, activate, suspend, disable staff | Perubahan status dan revoke session atomik/terkoordinasi; referensi historis tidak cascade-delete | Permission deny, active session revoked, history preserved |
| IAM-014 | Manage roles/permissions | Admin; role-management + step-up | Assign role/permission melalui katalog terkontrol | Tidak ada privilege escalation; system role dilindungi; seluruh perubahan diaudit | Self-escalation denied, system role protected, audit |
| IAM-015 | Authorize resource action | Admin; session valid | Guard/application policy mengevaluasi permission dan scope resource | Deny-by-default; UI visibility bukan kontrol keamanan | Negative permission, cross-resource, cross-domain access denied |

## 4. CMS and Media

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| CMS-001 | Create content draft | Admin; cms create permission | Buat owner dan revision draft dengan template tetap | Slug unik; template/field allowlist; belum public | Duplicate slug, invalid template, public isolation |
| CMS-002 | Edit draft revision | Admin; cms update permission; expected revision | Buat/update draft revision | Optimistic concurrency; edit draft tidak mengubah published snapshot | Stale revision conflict, draft/public separation |
| CMS-003 | Preview content | Admin; preview permission | Render revision tertentu untuk preview terautentikasi | Preview tidak dapat diakses public/cached public | Unauthorized preview, no public leak |
| CMS-004 | Publish revision | Admin; publish permission; step-up bila policy mensyaratkan | Promote revision menjadi public revision | Atomic expected-revision check; audit; cache invalidation/outbox | Concurrent publish, wrong revision, audit failure |
| CMS-005 | Unpublish content | Admin; publish permission | Hentikan public exposure tanpa menghapus history | Published revision tetap historis; invalidasi cache | Unpublish visibility, history retained |
| CMS-006 | Manage site configuration/navigation/FAQ | Admin; resource permission | Kelola structured records dan revisions | Public API hanya membaca published state | Draft isolation, publish, ordering constraints |
| CMS-007 | Create media upload intent | Admin; media upload permission | Buat metadata upload dan target quarantine | Validasi size/type/checksum; private storage | Invalid type/size, unauthorized upload |
| CMS-008 | Complete and scan media | Admin/system scanner | Verifikasi upload dan catat scan result | Media PENDING_SCAN tidak dapat dipublikasikan; scanner callback terautentikasi | Spoofed callback, scan failure, malware rejection |
| CMS-009 | Attach/detach media | Admin; resource update permission | Kaitkan media ke revision/owner | Ownership check; historical revision tidak rusak | Cross-owner attach denied, historical reference retained |
| CMS-010 | Read published public content | Public | Ambil published snapshot untuk website | Draft, preview, private media dan PII tidak pernah keluar | Draft non-disclosure, slug redirect, cache invalidation |
| CMS-011 | Process media scan | System scanner worker | Set scan result dan emit event | Authenticated workload; error tidak pernah dianggap CLEAN | Spoofed callback, malware rejection, retry/idempotency |
| CMS-012 | Manage gallery source records | Admin; cms.gallery.manage | Kelola GalleryAlbum/GalleryItem source records | Gallery bukan standalone public owner; media harus di-attach ke published revision | Cross-owner attach denied, no standalone public gallery |
| CMS-013 | Rename static Page slug | Admin; cms.page.update | Update slug dan buat SlugRedirect atomik | Reject collision/cycle; edit content tidak otomatis rename | Redirect old slug, cycle prevention, concurrent rename |

## 5. Destination Catalog and Pricing

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| CAT-001 | Create/edit destination | Admin; catalog destination permission | Kelola destination draft dan revision | Slug unik; public hanya published | Duplicate slug, draft isolation |
| CAT-002 | Create/edit travel product | Admin; product create/update | Kelola product, format/category, requirements, facilities, safety notices, media | One Day Trip/Tektok satu format dengan label; Open/Private adalah participation model | Invalid relation, duplicate slug, scope validation |
| CAT-003 | Publish catalog revision | Admin; product publish | Publikasikan snapshot katalog | Expected revision, immutable transaction snapshots, audit | Concurrent publish, old booking unchanged |
| CAT-004 | Manage package slots | Admin; pricing package permission | Kelola slot A/B/C per product | Maksimum tiga; A/B/C tidak menyiratkan tier/harga; inactive tidak dapat dipesan | Unique slot, max-three, inactive rejection |
| CAT-005 | Manage package inclusions | Admin; package permission | Kelola inclusion package-specific | Inclusion bukan add-on; snapshot saat Booking | Inclusion snapshot, package edit isolation |
| CAT-006 | Manage add-ons | Admin; pricing permission | Kelola add-on yang melekat pada trip | Tidak menjadi merchandise/rental standalone | Invalid add-on product link, inactive add-on rejection |
| CAT-007 | Configure Meeting Point pricing | Admin; pricing permission | Simpan konfigurasi adjustment tanpa mengarang semantik bisnis | Nilai fleksibel; arti tanda dan unit per peserta/per Booking menunggu keputusan NUN | Decimal precision, configuration snapshot, no hardcoded interpretation |
| CAT-008 | Calculate quotation/price snapshot | Public/Admin through authorized use case | Hitung total dari master published dan pilihan valid | Backend authoritative; decimal currency; snapshot immutable | Price tampering, currency precision, stale catalog |
| CAT-009 | Manage itinerary variants | Admin; catalog permission | Buat itinerary variant, days, items dan compatibility mapping | Explicit product/package/Meeting Point compatibility; tidak ada implicit wildcard | Incompatible mapping rejected, snapshot stability |
| CAT-010 | Read public catalog | Public | Return published destinations/products/packages/itinerary | Tidak membaca draft relations atau unpublished package | Public isolation, package visibility, media access |

## 6. Scheduling, Departure, and Capacity

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| SCH-001 | Create/update Departure | Admin; scheduling permission | Kelola schedule, status, capacity configuration | Valid product/time/state; perubahan dibatasi saat allocation aktif | Invalid transition, protected fields |
| SCH-002 | Configure Departure Meeting Points | Admin; scheduling permission | Map Meeting Point ke Departure | Open Trip pilihan berasal dari mapping Departure; Private Trip dari accepted Offer snapshot | Unavailable Meeting Point rejected |
| SCH-003 | Query availability | Public | Hitung availability dari allocation ledger | Availability bukan sumber kebenaran untuk create; transaksi tetap revalidasi | Concurrent availability stale safely handled |
| SCH-004 | Allocate Open Trip capacity | Booking application service | Reserve participant units | Atomic, idempotent, no oversell | Last-seat race, duplicate key, rollback |
| SCH-005 | Allocate Private Trip capacity | Private Trip conversion | Reserve GROUP units | participant_count terpisah dari capacity unit | Concurrent acceptance, group limit |
| SCH-006 | Release capacity | Booking/Scheduling authorized workflow | Release allocation berdasarkan keputusan lifecycle/policy | Idempoten; tidak otomatis dipicu oleh refund/DP forfeiture | Double release, policy branch |
| SCH-007 | Reconcile capacity | System/Admin with operational permission | Bandingkan counter dan allocation ledger | Repair hanya lewat controlled reconciliation dengan audit | Drift detection, concurrent mutation |
| SCH-008 | Cancel Departure by operator | Admin; scheduling cancellation permission | Catat operator cancellation dan resolution | Pilihan NUN yang disepakati: 100% refund dana diterima atau reschedule tanpa biaya | Both resolutions, no customer-cancel policy leakage |

## 7. Booking and Private Trip

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| BKG-001 | Create Open Trip Booking | Public; product/departure/package valid | Buat Booking, BookingParticipant records dari checkout `participants[]`, snapshots, capacity allocation, payment obligation | Satu product + satu Departure + participantCount + trip add-ons; atomic/idempotent | Last-seat race, duplicate request, rollback |
| BKG-002 | Validate and persist participant checkout forms | Public checkout; Booking creation | Validasi `participants[]` dan buat satu BookingParticipant per orang dalam transaksi Booking | Satu form per peserta; seluruh field wajib lengkap; satu Booker-level attestation untuk seluruh submission; tidak ada konfirmasi individual/token/link/OTP | Count mismatch, missing required fields, duplicate submission/idempotency, PII redaction, restricted KTP evidence |
| BKG-003 | Read Booking summary | Public; secure verification/access token | Return minimal booking summary | Reference alone bukan authorization; no unrelated participant PII | Invalid/expired token, enumeration, scope |
| BKG-004 | Create Private Trip Request | Public | Simpan request awal terpisah dari Booking | Request bukan Booking dan belum mengalokasikan final capacity/payment | Duplicate idempotency, no premature booking |
| BKG-005 | Create/revise/send Private Trip Offer | Admin; private trip offer permission | Buat offer snapshot dan revision | SENT immutable; material change creates revision; schedule/meeting point/itinerary/lines frozen | Revision, stale send, audit |
| BKG-006 | Accept Private Trip Offer | Recipient; verified acceptance context | Atomically convert accepted offer to Departure, Booking, GROUP allocation and payment obligation | One accepted offer per request; one Booking per Offer; canonical locks | Concurrent accept, replay, rollback at each step |
| BKG-007 | Reject/expire Offer | Recipient/System | Update lifecycle and preserve history | Expiry/rejection cannot create Booking/capacity | Concurrent accept vs expire |
| BKG-008 | Request Booking cancellation | Public with verified booking access | Create cancellation request | Does not automatically cancel Booking/release capacity/refund | Duplicate active request, invalid owner |
| BKG-009 | Review cancellation request | Admin; review permission | Approve/reject with actor/reason/policy snapshot | Lock order; capacity/refund decision separate | Concurrent review, duplicate decision, audit |
| BKG-010 | Expire unpaid Booking | System worker | Apply confirmed initial `FULL`/`DEPOSIT` payment-instruction expiry | 15-minute deadline starts after successful instruction issuance; expire Booking, revoke initial instruction, and release capacity once. Later `BALANCE` instruction validity/H-3 outcome remains separate open policy | Duplicate worker, deadline boundary, delayed provider callback, no automatic reactivation |
| BKG-011 | Reschedule Booking | Admin/customer flow only when policy enabled | Move allocation and snapshots to target Departure | Source allocation retained if target fails; policy fee/limits not invented | Target last-seat race, rollback |
| BKG-012 | Finalize Booking snapshot | Booking application service | Persist price, terms, itinerary, meeting point and policy snapshots | Master edits do not mutate existing Booking | Snapshot immutability |

## 8. Payment and Refund

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| PAY-001 | Create payment obligation | Booking/Private Trip conversion | Create amount due and payment plan | FULL 100%; DEPOSIT_AND_BALANCE one DP payment of at least 50% and less than 100%, then one final payment of the entire remainder; backend validation | Exact stage amounts, rounding, duplicate obligation |
| PAY-002 | Create payment instruction | System/Admin | Provide manual transfer instructions | Instruction does not mean money received | Expired instruction, duplicate |
| PAY-003 | Submit payment evidence | Public; verified booking access | Create submission claim and attach private evidence | Submission != verification != recognized transaction; stage uniqueness enforced at recognition | Invalid file, duplicate stage claim, retry after rejection |
| PAY-004 | Verify/reject payment submission | Admin; payment verification permission + step-up where policy says | Record decision and recognized transaction if accepted | Atomic source locks; under/overpayment exception; no auto-paid | Concurrent verification, duplicate recognition, wrong amount |
| PAY-005 | Process provider webhook | Provider; signature valid; only if gateway enabled | Verify event and reconcile with obligation | Signature, timestamp/replay, idempotency; provider cannot set arbitrary Booking state | Invalid signature, replay, duplicate event |
| PAY-006 | Create refund record | Admin; refund create permission | Record requested amount/reason/source | Customer refund policy still open; ceiling checked against source transactions | Exceeds refundable amount, duplicate request |
| PAY-007 | Approve/reject refund | Admin; approval permission + step-up | Record decision and policy snapshot | Approval is not payout; canonical lock order; policy unresolved for participant cancellation | Concurrent approval ceiling, unauthorized decision |
| PAY-008 | Execute/record refund payout | Admin; payout permission + step-up | Record payout attempt and successful payout evidence/reference | Only successful payout counts; partial payout disabled until approved by NUN | Failed attempt not counted, proof required, ceiling |
| PAY-009 | Reconcile payment/refund facts | Admin/System; reconciliation permission | Produce discrepancies and source-linked facts | Payment remains source of truth; no silent mutation | Duplicate reconciliation, source mismatch |

## 9. Operations and Crew

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| OPS-001 | Build Departure manifest | Admin; manifest read + applicable PII permissions | Aggregate all Bookings, participant checkout data completeness, participant rows and attendance for Departure | Registered vs attendance vs actually departed distinct; SG-002 live attendance model | Multiple bookings aggregation, no cross-departure leak |
| OPS-002 | Record attendance | Admin; attendance manage | Record check-in on proposed DepartureParticipantAttendance (SG-002) | Attendance history auditable; does not rewrite participant identity | Invalid state, duplicate scan, concurrency/correction |
| OPS-003 | Record actually departed roster | Admin; attendance manage | Capture actual-departed fact in operational attendance then snapshot to history | Distinct from registered roster; actually_departed requires was_present | Omitted/extra participant, invalid constraint, correction |
| OPS-004 | Manage TripExecution | Admin; execution manage | Start/update/complete operational execution | Valid lifecycle; snapshot facts preserved | Invalid transition, concurrent completion |
| OPS-005 | Manage execution checklist | Admin; checklist permission | ON_TRIP/POST_TRIP templates and records tied to TripExecution; no PRE_TRIP template or preparation aggregate | Checklist scope/status allowlist; execution-bound only | Invalid item, duplicate completion, invalid transition |
| OPS-006 | Record incident/operational note | Admin; scoped permission | Record operational event/note | No unnecessary health/PII; access restricted | Scope, redaction, audit |
| OPS-007 | Manage crew profile and Departure roster | Admin; crew and roster permissions | Manage CrewProfile and simple DepartureCrewRosterEntry; optional actual CrewAssignment remains execution-bound and separate | Crew profile != staff account; free-text role label; no automated handoff/overlap engine | Unauthorized roster CRUD, duplicate row, inactive crew, private-phone redaction |
| OPS-008 | Finalize Departure History | Admin/System; finalize permission | Freeze attendance, Departure crew roster display/role snapshots, execution and final participant roster | Not AuditEvent or Evidence Archive; correction via controlled event | Immutable history, anonymized participant link, no private crew phone |

## 10. Finance

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| FIN-001 | Read Finance overview | Admin; finance read | Show separate booking value, cash recognized, outstanding, refund paid, expenses, adjustments | Measures have explicit definitions; not formal GL/revenue recognition | Arithmetic, access isolation |
| FIN-002 | Record expense | Admin; expense create | Create expense with category, amount, date, optional private evidence | Decimal/currency; source record immutable except controlled void | Invalid category, duplicate idempotency |
| FIN-003 | Void expense | Admin; expense void | Void with reason/audit | No hard delete or silent rewrite | Missing reason, unauthorized void |
| FIN-004 | Create Finance adjustment | Admin; adjustment create | Append adjustment/reversal | Append-only semantics; source facts untouched | Duplicate source, reversal trace |
| FIN-005 | Reconcile payment transaction | Admin; reconciliation create | Link statement/reconciliation fact to recognized PaymentTransaction | Ceiling/source locks; no modification of PaymentTransaction | Concurrent ceiling, source mismatch |
| FIN-006 | Generate/export report | Admin; report read/export | Return filtered report/export | PII minimization, permission and audit | Date filter, export access, data leak |
| FIN-007 | Read source facts | Finance service | Read-only Booking/Payment/Refund interfaces | Finance cannot mutate source domains | Mutation denied, cross-domain contract |

## 11. Outbox, Notification, and Audit

| ID | Use case | Aktor / prasyarat | Hasil dan tanggung jawab aplikasi | Invariant / transaksi | Acceptance test minimum |
|---|---|---|---|---|---|
| INT-001 | Enqueue post-commit work | Source application service | Insert OutboxMessage in same source transaction | No external side effect before commit | Rollback removes message; commit persists |
| INT-002 | Claim Outbox message | System worker | Acquire lease for eligible message | Multi-instance claim safe; lease reclaim idempotent | Double claim, expired lease |
| INT-003 | Deliver notification | System worker/provider | Create delivery attempt and call provider after commit | At-least-once; idempotent consumer; no exactly-once assumption | Retry/backoff, duplicate, provider outage |
| INT-004 | Dead-letter/alert | System worker | Mark terminal failure and alert operations | Poison event not silently dropped | Max attempts, alert, replay controls |
| INT-005 | Record AuditEvent | Application/system | Record actor, action, entity, outcome, request and sanitized metadata | Append-only; allowlist redaction; fail-closed for sensitive actions | Audit failure, tamper denial, redaction |
| INT-006 | Read AuditEvent | Admin; audit read | Query filtered event metadata | Restricted access; no secret/PII payload | Permission deny, pagination, redaction |
| INT-007 | Sensitive read/disclosure | Admin; explicit sensitive permission and verified legal basis where applicable | Record purpose, scope, actor, recipient/outcome | No automatic authority disclosure; audit before/with action | Unauthorized disclosure, missing basis, audit failure |

## 12. Cross-domain orchestration

1. **Open Trip Booking**: Booking application service validates published Catalog/Pricing and Departure availability, then coordinates Capacity allocation, Booking/participant/snapshot creation, Payment obligation, AuditEvent and Outbox in the transaction boundaries specified by Transaction Specifications.
2. **Private Trip acceptance**: one orchestrated transaction converts the accepted Offer into Departure, Booking, GROUP allocation, snapshots and Payment obligation. No partial success.
3. **Payment verification**: Payment owns submission, verification and recognized transaction. Booking status changes only through the agreed application contract; Finance consumes the resulting facts read-only.
4. **Cancellation/refund**: cancellation request, decision, capacity release and refund payout are distinct use cases and independently audited.
5. **Operator cancellation**: NUN cancellation is distinct from customer cancellation and offers 100% refund of received funds or no-cost reschedule, as already agreed.
6. **Outbox**: external email/provider work is enqueued atomically with source state and delivered only after commit.

## 13. Explicitly unresolved decisions

The following are not implementation defaults and must remain policy/configuration blockers only for affected use cases:

- Participant-side cancellation eligibility, refund amount/DP treatment, and refund timeline.
- Capacity release timing after participant-side cancellation.
- Under/overpayment resolution workflow.
- Private Trip temporary hold before Offer acceptance.
- Validity/expiry policy for later H-3 BALANCE payment instructions and the final consequence for reachable participants who miss H-3. The initial FULL/DEPOSIT instruction expiry (15 minutes) and late-payment reconciliation without auto-reactivation are confirmed; do not reopen them.
- Reschedule fees, limits and price-difference rules.
- Meeting Point adjustment sign/meaning and per-person vs per-booking unit.
- Direct checkout participant persistence: one Booker enters all participant records and gives one Booking-level attestation; no participant self-confirmation, customer account, intake link, token delivery/reissue, or OTP. KTP_FRONT is restricted evidence bound through server-issued participant slot and claimed atomically. Required participant fields are CONFIRMED.
- Retention duration by data category and legal basis.
- Whether partial refund payout is ever enabled (disabled until NUN approval).
- Provider/payment gateway and notification provider selection.
- Finance formal accounting definitions, cash/accrual, tax and closing periods.

## 14. Completion rule

Use case implementation is not complete merely because its endpoint returns success. It must satisfy the linked permission, resource scope, transaction, state transition, audit, privacy, idempotency, failure and PostgreSQL integration tests. Update this catalog and the traceability matrix in the same PR as material behavior changes.


Participant field baseline (including KTP/NIK, SIMAKSI code/address, emergency contact, and optional health/allergy notes) is confirmed and listed in [Client Decision Register](../business/client-decisions-and-open-items.md). Do not reopen it as a client design question. The participant form is part of the public website checkout; SG-001 is limited to auditing any missing persistence/constraint, not token or delivery infrastructure.
