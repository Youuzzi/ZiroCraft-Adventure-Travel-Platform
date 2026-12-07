# Spesifikasi Pengujian Backend V1

> **SG-003/SG-004 amendment notice:** Scenarios `SG003-PREP-001..019` and `SG004-CREW-001..023` below describe superseded workflows and are not V1 acceptance requirements. Replace them with: (a) no PRE_TRIP readiness dependency on TripExecution start; (b) minimal Departure crew roster CRUD, tenant/Departure scope, crew PII privacy, administrative audit, and Departure History roster snapshot. See [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md). Exact stable replacement scenario IDs will be assigned during traceability reconciliation.


> Status: spesifikasi strategi dan acceptance testing. Test ID merujuk [Katalog Use Case Backend V1](./backend-use-case-catalog.md). Dokumen ini mendefinisikan bukti minimum; tidak mengklaim semua test telah tersedia atau lulus.

## 1. Tujuan dan release gate

Pengujian harus membuktikan behavior backend, bukan hanya controller dapat merespons. Setiap use case kritis harus memiliki bukti untuk happy path, negative authorization, invalid transition, failure/rollback, idempotency, concurrency bila relevan, audit, dan data protection.

Tidak ada modul yang boleh dinyatakan selesai hanya berdasarkan unit tests atau schema validation. Operasi yang mengandalkan PostgreSQL lock, constraint, trigger, dan transaction harus dibuktikan dengan PostgreSQL nyata.

## 2. Lapisan pengujian

| Lapisan | Fokus | Dependensi | Kriteria |
|---|---|---|---|
| Unit | Domain policy, calculation, validation, state transition, mapping | Isolated; fake hanya pada port boundary | Cepat, deterministic, no database |
| Application/service | Orchestration, permission decision, transaction invocation, audit/outbox intent | Test doubles untuk adapter; real policy | Membuktikan urutan dan error mapping |
| PostgreSQL integration | Repository, FK/CHECK/unique/trigger, transactions, locks, rollback, idempotency | PostgreSQL 18.7 atau versi target yang sama | Wajib untuk semua critical writes |
| API integration | Routing, DTO, guards, cookies, response/error, serialization | NestJS app + PostgreSQL test DB | Membuktikan kontrak endpoint dan auth |
| End-to-end | Public booking, Admin workflows, payment, operations, finance | Full application stack dengan provider sandbox/fake server | Menguji alur lintas modul dari boundary nyata |
| Contract | Module ports, provider adapters, event envelope, API/OpenAPI compatibility | Consumer/provider contract fixtures | Breaking change terdeteksi |
| Security | Authentication, authorization, CSRF/Origin, rate limit, replay, PII/evidence, audit redaction | Real app; PostgreSQL untuk stateful security | Negative tests wajib |
| Migration/catalog | Clean deploy, upgrade, schema counts, indexes, constraints, triggers | PostgreSQL target version | Wajib pada setiap migration PR |

## 3. Test ID dan traceability

- Gunakan format `<DOMAIN>-<USECASE>-<NNN>`, misalnya `BKG-OPEN-001`, `PAY-VERIFY-004`, `IAM-MFA-LOGIN-003`.
- ID pada Katalog Use Case adalah parent group. Test ID spesifik dapat ditambahkan ketika file test dibuat.
- Data Traceability harus menghubungkan setiap use case kritis ke test file/ID dan CI run.
- Test harus menguji behavior eksternal dan invariant; jangan mengikat test ke private method atau struktur folder yang tidak kontraktual.
- Test yang disabled/skipped/flaky tidak dihitung sebagai acceptance evidence tanpa alasan dan waiver tertulis.

## 4. PostgreSQL integration requirements

Gunakan PostgreSQL versi sama dengan CI/target (saat ini pipeline memakai PostgreSQL 18.7). SQLite, in-memory substitute, mocked repository, atau test database yang berbeda engine tidak dapat menggantikan bukti untuk:

- Row lock dan `FOR UPDATE`.
- `FOR UPDATE SKIP LOCKED`.
- Conditional UPDATE dan row count.
- Unique/partial/expression indexes.
- Composite foreign keys.
- CHECK constraints dan triggers.
- Transaction rollback dan isolation behavior.
- Deadlock/serialization retry.
- Concurrent idempotency and duplicate submission.
- Append-only AuditEvent.
- Migration order dan clean deployment.

Setiap test concurrency harus menggunakan setidaknya dua koneksi/transaksi terpisah dan sinkronisasi barrier yang deterministic. Assert final database state, bukan hanya HTTP response.

## 5. Critical concurrency suite

| Test group | Skenario | Hasil wajib |
|---|---|---|
| SCH-CAPACITY | Dua Open Trip booking berebut slot terakhir | Tepat satu berhasil; counter dan allocation ledger konsisten |
| BKG-OFFER | Dua request menerima Offer yang sama/Offer revision berbeda pada Request sama | Hanya satu Offer diterima dan satu Booking tercipta |
| BKG-PAX-CHECKOUT | Checkout mengirim jumlah peserta berbeda dari `participantCount`, satu peserta tidak lengkap, atau `bookerAttestation` tidak diberikan | Request ditolak sebelum commit; tidak ada Booking, BookingParticipant, allocation, atau payment obligation parsial |
| EVD-CHECKOUT | Upload intent salah context/slot, scanner belum CLEAN, expired/claimed, atau evidence ditukar antar peserta | Checkout ditolak; tidak ada evidence association lintas peserta |
| EVD-IDEMPOTENCY | Finalize checkout concurrent/retry dengan idempotency key sama | Satu Booking, satu participant per slot, satu evidence claim per participant |
| PAY-STAGE | Dua submission mencoba recognized transaction untuk stage yang sama | Hanya satu transaksi stage diakui |
| PAY-PLAN | FULL bersamaan dengan DEPOSIT/BALANCE | Kombinasi tidak valid ditolak |
| PAY-REFUND | Dua refund approval bersamaan | Total komitmen tidak melebihi sumber dana |
| SCH-RELEASE | Dua worker/call melepas allocation sama | Counter berkurang satu kali |
| OPS-ATTENDANCE | Dua admin memperbarui attendance peserta sama; PENDING vs ABSENT; DEPARTED tanpa PRESENT; participant/Departure mismatch; Booking cancelled/expired | State konsisten; composite scope enforced; stale version ditolak; cancelled roster excluded; correction auditable; invalid transition ditolak |
| BKG-RESCHEDULE | Dua Booking berebut slot terakhir Departure tujuan | Hanya satu sukses; source allocation tidak hilang bila gagal |
| INT-OUTBOX | Dua worker claim Outbox row sama | Satu lease aktif; redelivery aman |
| IAM-TOTP | Dua request memakai TOTP counter sama | Hanya satu diterima |
| IAM-RECOVERY | Dua request memakai recovery code sama | Hanya satu mengonsumsi code |
| FIN-RECON | Dua reconciliation memperebutkan ceiling sumber | Ceiling tidak terlampaui |
| IDEMPOTENCY | Dua request same key/same payload bersamaan | Satu business effect; response konsisten |

## SG-001 detailed acceptance suite

The canonical scenario list and expected outcomes are maintained in [SG-001 Design V1](./sg-001-booking-public-checkout-design.md). Add at least these PostgreSQL/API/security tests before SG-001 implementation is released:

- Context target mismatch (Open Trip Departure vs Private Trip Offer), count mutation, expired/revoked/completed context, invalid cookie, bad Origin/CSRF, and slot cross-context access.
- Duplicate/missing participant slot, reordered UI cards retaining stable slot binding, swapped upload intent, duplicate participant count, and incomplete required participant fields.
- One Booker-level attestation is required for the complete participant array; participant-level attestation, guardian metadata, OTP, and self-confirmation flows are absent. The server generates the attestation timestamp and fixed text version; browser-supplied timestamps are rejected/ignored.
- Scanner terminal outcomes require server-generated `scan_completed_at`, `scanner_engine`, `scanner_version`, and `scan_result_code`; browser callbacks cannot populate or override them.
- NIK exactly 16 digits before encryption; no plaintext NIK in DB/log/audit/APM/error response; phone normalization and date-only persistence.
- One CLEAN object version/checksum bound to one slot; MIME spoofing, HEIC unsupported, oversized file, decompression bomb, invalid image, checksum mismatch, object overwrite, scanner timeout/error/rejection all block claim.
- Two concurrent upload attempts for one slot; partial unique index allows only one active intent.
- Claim-vs-cleanup race is exercised with both lock acquisition orders; DELETING/DELETED rows cannot be claimed, and CLAIMED/legal-held objects cannot be deleted by cleanup.
- Two concurrent Booking submissions for same context/key; exactly one Booking, one participant per slot, one evidence claim, one allocation, and same response on retry.
- Same idempotency key with changed normalized payload returns conflict; different key cannot finalize completed context.
- Private Trip Offer acceptance uses a context bound to that exact Offer, requires the matching context cookie, and requires one CLEAN slot-bound upload per participant; two concurrent accepts create one Booking and one GROUP allocation.
- Initial checkout SQL rollback after evidence row, allocation, payment obligation, BookingStatusHistory, audit/outbox, or idempotency write leaves no partial checkout DB state and creates no attendance row; uploaded CLEAN object remains retryable if context valid.
- Separate Booking-confirmation transaction rollback leaves neither Booking CONFIRMED nor partial attendance registration when Operations port fails.
- Cleanup worker races claim through the DB-mediated DELETING reservation: if claim wins, no object deletion; if reservation wins, claim is rejected. Exact-version delete retries, already-missing-object reconciliation, and Legal Hold checks are idempotent.
- Legacy Booking/BookingParticipant rows remain intake version 0, readable, and are not fabricated/backfilled with invented PII. V1 Booking commit requires one Booker attestation, exact participant_count complete records, and one KTP_FRONT evidence record per participant.

## SG-002 detailed acceptance suite

Canonical model, registration timing, and state transitions: [SG-002 Design V1](./sg-002-departure-participant-attendance-design.md). Add at least:
- Booking PENDING_PAYMENT creates no attendance; Booking CONFIRMED creates exactly one ACTIVE/PENDING/PENDING row per participant in the same transaction.
- Operations registration failure rolls back Booking confirmation; duplicate confirmation is idempotent.
- Composite FKs reject participant/Booking/Departure mismatches.
- CANCELLED/RESCHEDULED registration is terminal and excluded from active manifest; it remains available in history/audit.
- All five allowed attendance/departure combinations pass; every other combination fails at DB level.
- ABSENT automatically sets NOT_DEPARTED; DEPARTED requires PRESENT.
- Duplicate same-state requests are idempotent; conflicting transitions require correction permission/reason.
- Stale expectedVersion returns conflict; concurrent check-in/outcome updates cannot lost-update.
- Finalization blocks ACTIVE/PENDING attendance and PRESENT/PENDING departure; cancelled/rescheduled rows do not block.
- Finalization snapshots registration status, attendance/departure booleans/timestamps without PII.
- Live attendance and history rows are immutable after finalization; correction creates a new revision with revision_reason and preserves old revision bytes/rows.
- Legacy history backfill preserves unknown nullable values and uses history schema version rather than fabricating statuses.
- No walk-in attendee appears without Booking registration.

## SG-003 detailed acceptance suite

Canonical lifecycle and expected outcomes: [SG-003 Design V1](./sg-003-departure-preparation-design.md). The stable scenario IDs below are also referenced by backend data traceability and the SG-003 frontend specification.

| Scenario | Layer | Expected outcome |
|---|---|---|
| SG003-PREP-001 — create one Preparation | API + PostgreSQL integration | One DRAFT parent per Departure; active PRE_TRIP snapshots only; deterministic hash and server actor/time |
| SG003-PREP-002 — duplicate create | API/idempotency | Same key/payload returns original result; same key/different payload conflicts; no duplicate parent |
| SG003-PREP-003 — template/item selection | PostgreSQL + API | Inactive/wrong-scope/duplicate/foreign template or inactive item rejected; empty selected template rejected |
| SG003-PREP-004 — source ownership | PostgreSQL constraints | ChecklistItem/template pair mismatch rejected by composite FK |
| SG003-PREP-005 — immutable snapshot | PostgreSQL integration | Template/item edits or deactivation do not rewrite existing snapshot values/hash |
| SG003-PREP-006 — required/optional item rules | API + PostgreSQL | Required SKIPPED rejected; optional SKIPPED requires non-empty notes as skip reason; COMPLETED captures actor/time |
| SG003-PREP-007 — READY gate | API + PostgreSQL | Required incomplete blocks READY; zero-item READY requires noChecklistReason |
| SG003-PREP-008 — optimistic version | API + concurrency | Stale expectedVersion returns 409; every accepted child/parent mutation increments parent version |
| SG003-PREP-009 — reopen/correct item | Authorization + API | Reopen requires permission/reason/audit and only before execution; item PENDING correction requires DRAFT + reason |
| SG003-PREP-010 — append new requirement | API + PostgreSQL | Active PRE_TRIP item appended only to DRAFT after explicit reason; old snapshot rows remain unchanged |
| SG003-PREP-011 — material Departure change | PostgreSQL + integration | Schedule/route/Meeting Point change invalidates READY atomically; non-material display edit does not |
| SG003-PREP-012 — execution start gate | API + PostgreSQL | When mandatory policy is approved, absent/not-READY/stale Preparation blocks start; no partial TripExecution |
| SG003-PREP-013 — post-start immutability | PostgreSQL constraints | Parent/child INSERT/UPDATE/DELETE rejected after TripExecution exists, including ABORTED |
| SG003-PREP-014 — cancellation | API + transaction | Departure cancellation before start sets Preparation CANCELLED; terminal state cannot reopen |
| SG003-PREP-015 — concurrency | PostgreSQL concurrency | READY vs start, schedule change vs READY, and duplicate create serialize with deterministic outcomes |
| SG003-PREP-016 — history snapshot | API + PostgreSQL | History captures Preparation status/version/hash/item states; old history revisions immutable |
| SG003-PREP-017 — privacy | Security/API | Notes/history contain no participant PII, KTP, health details, or evidence bytes |
| SG003-PREP-018 — no evidence attachment | API/security | No generic MediaAsset or file upload route exists for PRE_TRIP until separate evidence policy/contract is approved |
| SG003-PREP-019 — idempotent append and transitions | API/idempotency | Duplicate same-key/same-payload append/READY/reopen returns original result without duplicate child rows or duplicate audit events; same key/different payload conflicts |

The earlier acceptance bullets are retained as implementation-level assertions; these IDs provide traceable evidence targets.

## SG-004 detailed acceptance suite

Canonical model, lock protocol, and expected outcomes: [SG-004 Design V1](./sg-004-planned-crew-assignment-design.md). Stable scenario IDs are referenced by data traceability and the SG-004 frontend specification.

| Scenario | Layer | Expected outcome |
|---|---|---|
| SG004-CREW-001 — create planned assignment | API + PostgreSQL | Planned row exists before TripExecution; CrewProfile and CrewRole must be ACTIVE |
| SG004-CREW-002 — idempotent create/commands | API/idempotency | Same key/payload returns original result; different payload conflicts; no duplicate assignment/audit |
| SG004-CREW-003 — role/profile validation | API + PostgreSQL | Inactive profile/role cannot receive a new assignment |
| SG004-CREW-004 — uniqueness and role cardinality | PostgreSQL | Duplicate Departure/CrewProfile/role rejected; multi-role rule follows NUN decision |
| SG004-CREW-005 — confirm/withdraw/cancel | Authorization + API | expectedVersion, actor/time and reason enforced; terminal rows cannot mutate |
| SG004-CREW-006 — replace assignment | API + PostgreSQL | Old row SUPERSEDED with reason and new PLANNED row created atomically |
| SG004-CREW-007 — planned overlap | PostgreSQL trigger | Overlap across different Departures rejected using Departure absolute interval and approved buffer |
| SG004-CREW-008 — concurrent planned overlap | PostgreSQL concurrency | Same CrewProfile row lock serializes conflicting concurrent assignments; exactly one commits |
| SG004-CREW-009 — schedule update overlap | PostgreSQL trigger | Material Departure schedule update rejected if it creates a crew overlap; no update after TripExecution exists |
| SG004-CREW-010 — actual overlap and overrun | PostgreSQL trigger | IN_PROGRESS actual assignment reserves until execution terminal; COMPLETED/ABORTED releases future reservation |
| SG004-CREW-011 — execution start handoff | API + transaction | All PLANNED rows resolved; CONFIRMED rows copied once and marked ACTUALIZED in same transaction |
| SG004-CREW-012 — idempotent start | API/idempotency | Retry returns same TripExecution and actual crew; no duplicate actual rows |
| SG004-CREW-013 — source composite FK | PostgreSQL constraints | Actual source must match same Departure/CrewProfile/role; wrong link rejected |
| SG004-CREW-014 — ad-hoc actual crew | API + authorization | Only IN_PROGRESS; requires actual.manage, reason/notes and overlap validation |
| SG004-CREW-015 — actual removal | API + PostgreSQL | REMOVED soft state with actor/time/reason; only while IN_PROGRESS |
| SG004-CREW-016 — terminal execution freeze | PostgreSQL | COMPLETED/ABORTED blocks actual assignment add/remove |
| SG004-CREW-017 — CrewProfile deactivation | PostgreSQL trigger | INACTIVE/ARCHIVED rejected while PLANNED/CONFIRMED or IN_PROGRESS ACTIVE assignments exist |
| SG004-CREW-018 — CrewRole deactivation | API + PostgreSQL | Inactive role blocks new assignments; existing planned assignments remain valid/actualizable and historical assignments remain readable |
| SG004-CREW-019 — history/privacy | API + PostgreSQL | Planned/actual/replacement/removal facts snapshot separately; no private phone |
| SG004-CREW-020 — identity isolation | Security | CrewProfile/CrewRole never create User, RoleGrant, credential, or Dashboard session |
| SG004-CREW-021 — role/buffer policy boundaries | API + PostgreSQL | Multi-role and overlap buffer behavior follows only approved NUN policy; baseline 0 until decision |
| SG004-CREW-022 — isolation/trigger consistency | PostgreSQL concurrency | Trigger and application use same lock order/isolation; READ COMMITTED re-query after row lock or bounded SERIALIZABLE retry |
| SG004-CREW-023 — Crew PII authorization | API/security | crew.read never exposes phone_private; crew.pii.read plus resource scope is required and every private-phone read is audited |

These IDs replace the earlier unnumbered acceptance bullets as traceable evidence targets.

## 6. Authentication and authorization suite

Setiap Admin endpoint harus memiliki:
- Anonymous → 401.
- Invalid/expired/revoked session → 401.
- User non-ACTIVE → deny dan session revocation behavior.
- Authenticated tanpa permission → 403.
- Permission benar tetapi resource scope salah → deny tanpa resource enumeration.
- Cross-module privilege denial (CMS → Finance, Finance → Payment write, Payment verify → refund payout).
- Missing/stale step-up untuk operasi yang diwajibkan → deny.
- CSRF/Origin matrix untuk cookie mutation, termasuk Origin absent, Referer absent, allowlisted, non-allowlisted, malformed, dan cross-site.
- Durable rate limit across multiple application instances untuk login/MFA/recovery/step-up dan public anti-abuse.
- Session revocation setelah suspend/disable/password change/MFA replacement sesuai policy.
- MFA TOTP replay dan recovery single-use.
- Audit success/denial/failure sesuai event contract.

Public endpoint harus menguji tidak ada akses draft/preview, participant PII, private evidence, Admin Finance, AuditEvent, Restricted Evidence, dan Booking lain.

## 7. Data protection and audit suite

- Password, session token, MFA secret, recovery code, provider secret, full NIK, evidence binary dan PII tidak muncul pada log, error response, AuditEvent metadata, Outbox payload atau test snapshots.
- Field allowlist diuji dengan seeded sensitive values untuk mendeteksi kebocoran.
- Default participant response masked/minimal; full identity membutuhkan explicit permission, purpose, step-up dan audit.
- Evidence object hanya private storage; tidak ada public URL atau unsigned permanent URL. Temporary KTP upload hanya melalui checkout context + participant slot dan write-only short-lived authorization.
- Scanner unavailable/error tidak fail-open; hanya CLEAN evidence yang dapat di-claim.
- SQL rollback mempertahankan temporary upload retryable dan tidak meninggalkan BookingParticipant/RestrictedEvidenceRecord parsial.
- Cleanup menghapus expired unclaimed objects secara idempotent dan tidak pernah menghapus CLAIMED/Legal Hold evidence.
- Restricted Evidence search, metadata read, dan file read diuji sebagai permission terpisah; role tanpa grant ditolak.
- Evidence search selalu subject-scoped; global search, NIK search, dan bulk export tidak tersedia secara default.
- File read memerlukan fresh step-up, purpose/reason, short-lived access, dan AuditEvent; signed URL/storage key tidak masuk log.
- CMS/MediaAsset list/attach/delivery tidak dapat membaca atau mengaitkan RestrictedEvidenceRecord.
- AuditEvent append-only: UPDATE/DELETE ditolak oleh DB trigger/runtime grants.
- Sensitive read/disclosure audit terjadi sebelum/bersama disclosure; audit failure fail-closed.
- Data erasure/anonymization tidak menghapus financial records yang masih memiliki retention basis; Legal Hold mencegah deletion pada subject terkait.

## 8. CMS, Catalog, and Media suite

- Draft edit tidak mengubah public revision.
- Preview memerlukan permission dan tidak masuk public cache.
- Publish menggunakan expected revision; concurrent publish menghasilkan satu pemenang.
- Unpublish menghentikan public visibility tetapi menyimpan history.
- Media upload melalui quarantine dan scan; unscanned/rejected media tidak dapat dipublikasikan.
- MediaAsset purpose immutable dan scoped; CMS_CONTENT hanya dapat diakses CMS, CATALOG_CONTENT hanya oleh Catalog, dan tidak satu pun dapat list/attach Payment, Refund, atau Expense assets.
- Public delivery mensyaratkan CMS_CONTENT untuk Page/SiteConfiguration atau CATALOG_CONTENT untuk TravelProduct, visibility PUBLIC, scan CLEAN, dan published relation valid.
- RestrictedEvidenceRecord tidak memiliki MediaAsset association dan tidak dapat muncul pada CMS media search.
- All eight association INSERT/UPDATE guards reject the wrong purpose; payment/refund/expense proof binary reads require their own explicit permission and resource scope.
- MediaAssetUploadIntent target must match Booking/RefundPayoutAttempt/Expense; financial intent cannot be claimed twice or attached to another resource; CMS/Catalog intents remain confined to their own purpose.
- Migration backfills one CLAIMED intent per legacy financial source; legacy CMS/Catalog assets may remain without intent; same-purpose financial reuse is split per source record.
- Upload authorization expiry blocks late upload; once object is verified UPLOADED, authorization expiry alone does not block claim; cleanup waits for uploaded_at + grace and confirms no association/legal hold.
- Cross-purpose asset reuse is rejected; migration preflight flags ambiguous/unassociated assets and split-copy is checksum-preserving/idempotent.
- Slug collision/redirect diuji.
- Package A/B/C maximum 3; code unique per product; inactive package tidak dapat dipesan.
- Inclusion vs add-on arithmetic benar dan snapshot tidak berubah setelah master edit.
- Meeting Point dan itinerary compatibility eksplisit; tidak ada implicit wildcard.
- Price calculation decimal/currency dan tamper resistance.
- Template registry rejects unknown template/field/schema versions; templateVersion remains compatible with published revisions.
- Page draft optimistic concurrency and partial unique one-draft invariant are enforced.
- Publish validates expected revision, CLEAN/PUBLIC media association and owner pointers; concurrent publish has exactly one winner.
- Audit/outbox failure rolls back publication; consumer failure retries without reverting committed publication.
- Navigation/FAQ source edits do not alter public output until SiteConfiguration snapshot publish.
- Media upload uses private quarantine, server-side object verification, authenticated scan; client cannot set CLEAN.
- Gallery source records do not expose standalone public endpoint; only published revision associations render.
- CMS static Page and Catalog TravelProduct ownership are tested; CMS cannot write Catalog-owned tables.

## 9. Booking, Payment, Scheduling suite

- Open Trip Booking membuat satu Booking, participant per orang, snapshots, capacity allocation dan PaymentObligation secara atomik; satu Booker-level attestation mencakup seluruh peserta.
- Booker dapat mengisi seluruh participant forms dalam satu checkout; tidak ada participant self-confirmation, guardian flow, customer account, OTP atau intake link.
- Setiap BookingParticipant menyimpan checkout slot ID yang sesuai; KTP_FRONT CLEAN upload, participant, Booking dan slot harus tetap cocok pada commit.
- PostgreSQL DP CHECK boundary test membaca definisi production `payment_obligations_deposit_amount_ck` dari `pg_constraint` dan menerapkan ekspresi yang sama pada temporary probe: untuk amount_due 100.00, 49.99 ditolak, 50.00 dan 99.99 diterima, 100.00 dan NULL ditolak; FULL memakai 100% tanpa deposit amount.
- Private Trip Request bukan Booking; Offer acceptance mengonversi semua resource atomik.
- Meeting Point dan itinerary snapshots konsisten.
- FULL 100% atau satu DP minimal 50% dan kurang dari 100% + satu pelunasan seluruh sisa; nominal divalidasi server-side.
- Submission, verification, PaymentTransaction, PaymentObligation dan Booking state tidak disatukan.
- Rejected submission dapat diajukan ulang; accepted stage tidak dapat diakui dua kali.
- Under/overpayment masuk exception review.
- Cancellation request tidak otomatis cancel/release/refund.
- Operator cancellation menyediakan pilihan 100% refund dana diterima atau no-cost reschedule.
- Refund PAID hanya setelah successful payout aggregate dan proof/reference terpenuhi.
- Failed payout tidak dihitung sebagai uang keluar.
- Partial payout tetap disabled sampai disetujui NUN.
- Expiry/reschedule/worker retry idempotent; policy yang belum final tidak diuji sebagai business default.

## 10. Operations, Crew, Finance, and Outbox suite

- Manifest mengagregasi seluruh Booking pada Departure.
- Registered, attendance, dan actually departed berbeda dan dapat direkonsiliasi.
- Operational attendance row dibuat idempotently saat Booking participant didaftarkan; PENDING tidak disamakan dengan ABSENT; DEPARTED mensyaratkan PRESENT; composite Booking/Departure/participant integrity dan correction reason diuji pada PostgreSQL.
- DeparturePreparation snapshot PRE_TRIP dibuat sebelum TripExecution; required item incomplete memblokir READY/start; template/item deactivation tidak mengubah snapshot lama dan inactive item tidak masuk preparation baru. Planned crew assignment dibuat pada Departure dan konflik jadwal kru diuji tanpa TripExecution palsu. Actual CrewAssignment copy idempotent; removal menjadi REMOVED dengan reason/audit, bukan hard delete.
- CrewProfile tidak otomatis menjadi staff account.
- Departure History immutable dan tidak menyalin full NIK/evidence.
- Finance read-only atas Booking/Payment source facts.
- Expense void/adjustment append-only dan memiliki reason/audit.
- Reconciliation tidak melebihi source transaction.
- Outbox enqueue berada dalam source transaction; rollback tidak mengirim.
- Worker claim/lease/reclaim, backoff, max attempts, dead-letter dan alert diuji.
- At-least-once duplicate delivery tidak menghasilkan duplicate business effect.
- Notification/provider outage tidak membatalkan source transaction yang telah commit.

## 11. Test data and environment

- Gunakan fixture builder yang menghasilkan UUID/reference unik dan relasi valid.
- Jangan menggunakan data peserta/PII nyata pada test; gunakan synthetic values.
- Test secrets dibuat sementara dan tidak pernah dicommit.
- Test environment harus memisahkan database dan storage dari development/production.
- Test cleanup tidak boleh bergantung pada urutan test; gunakan isolated transaction/schema/database sesuai kemampuan test.
- Seed RBAC eksplisit per test; jangan mengandalkan role default implisit.
- Uji multi-tenant tidak diperlukan dalam satu deployment NUN V1; isolasi deployment per klien tetap diuji di deployment/architecture layer.

## 12. CI quality gates

CI pada main saat ini menjalankan lint, typecheck, test, build, Prisma validation/client generation, migration deployment, dan PostgreSQL catalog assertions. Pipeline belum memiliki separate formatting step; jangan mendokumentasikan format sebagai check aktif sampai workflow benar-benar menambahkannya.

Setiap PR yang mengubah schema wajib menjalankan clean migration dan catalog assertions. Setiap PR use case wajib menjalankan unit/integration tests relevan dan negative authorization. Test yang memerlukan provider eksternal menggunakan deterministic fake/sandbox, bukan live production credential.

Release gate minimum:
1. CI seluruh job hijau.
2. Migration clean deploy/upgrade dan catalog assertions hijau.
3. Critical concurrency suite hijau.
4. Security negative tests dan data leak tests hijau.
5. OpenAPI/API contract tidak drift.
6. Docs, traceability, lifecycle dan status implementasi diperbarui.
7. Tidak ada critical/high vulnerability atau exception yang belum disetujui.

## 13. Kriteria waiver

Waiver test hanya boleh digunakan bila:
- test tidak dapat dijalankan karena dependency eksternal yang tidak tersedia;
- ada penjelasan risiko, scope, owner, expiry date, dan compensating control;
- tidak mencakup bypass authorization, payment/capacity concurrency, PII/evidence exposure, atau data integrity critical path;
- CI tetap menunjukkan secara eksplisit test mana yang di-waive.

Flaky test tidak boleh diselesaikan dengan retry tanpa diagnosis. Temukan race, isolation leak, time dependency, shared fixture, atau environment instability sebagai root cause.



Schema-level test dependencies for SG-001 through SG-008 are specified in [Blueprint Resolusi Schema Gaps V1](./schema-gap-resolution-blueprint.md) and [Restricted Evidence dan Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md). The corresponding tests become required after each migration is approved and merged.


## 14. Identity security PostgreSQL suite

CI integration suite `identity-security.postgres.integration.spec.ts` menggunakan dua koneksi Prisma independen untuk membuktikan satu matched TOTP counter hanya dapat dikonsumsi oleh satu session secara concurrent, challenge MFA_PENDING yang expired ditolak, dan rate limit account/IP dibagi lintas instance. Suite ini berjalan ketika `DATABASE_URL` tersedia (CI menyediakan PostgreSQL 18.7). CI #181/#182 membuktikan suite lulus. Recovery-code single-use/rotation rollback dan Origin middleware behavior sudah tercakup; full NestJS/browser route E2E, session revocation lifecycle tambahan, dan encryption restore drill tetap production hardening.
