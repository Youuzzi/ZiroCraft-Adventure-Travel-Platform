# Spesifikasi Pengujian Backend V1

> **Current scope:** SG-003/SG-004 replacement scenarios SG003-OPS-001..004 and SG004-ROSTER-001..006 are the active V1 acceptance baseline. Earlier SG003-PREP and SG004-CREW scenarios are historical/superseded. See [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md).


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
| PAY-AGGREGATE | Booking grup 12 peserta memiliki satu PaymentObligation; DP agregat pada pilihan 50%, 60%, atau 70% diverifikasi | Satu kewajiban dan total diterima/saldo dihitung per Booking; Booking `CONFIRMED`, PaymentObligation `PARTIALLY_PAID`; tidak ada payment allocation/status per peserta |
| PAY-STATUS | Zero payment, recognized DP, recognized FULL, and final BALANCE | PaymentObligation derives `UNPAID` / `PARTIALLY_PAID` / `PAID`; Booking lifecycle remains independent; balance is the entire remainder and is due by H-3 |
| PAY-MINIMUM | Unsupported `depositPercentage` values (including values below 50%, above 70%, or non-50/60/70 values) under DEPOSIT_AND_BALANCE | Underpayment/invalid stage follows exception review and cannot confirm Booking; FULL remains the separate 100% plan |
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
- Attendance persistence rejects any row whose participant, Booking, and Departure ownership chain does not match; this is a referential-integrity test, not a NUN walk-in policy.

## SG-003 — simplified PRE_TRIP scope

The former scenarios SG003-PREP-001..019 are retired. V1 has no DeparturePreparation, PRE_TRIP checklist CRUD, readiness state, evidence center, or mandatory readiness gate.

| Scenario | Layer | Expected result |
|---|---|---|
| SG003-OPS-001 — no PRE_TRIP readiness dependency | API + integration | TripExecution start is not rejected because a PRE_TRIP Preparation/READY record is absent |
| SG003-OPS-002 — no PRE_TRIP preparation routes | API/security | No Preparation create/read/update/ready/reopen route is exposed |
| SG003-OPS-003 — checklist scope | API + PostgreSQL | Execution ChecklistRecord use is limited to ON_TRIP/POST_TRIP; PRE_TRIP packing guidance remains CMS editorial content |
| SG003-OPS-004 — Restricted Evidence boundary | Security/API | KTP/health evidence remains in Restricted Evidence and cannot be attached through CMS Media or WhatsApp workflows |

## SG-004 — minimal Departure crew roster

The former scenarios SG004-CREW-001..023 for planned/actual lifecycle, overlap/buffer enforcement, role catalogue, and atomic handoff are retired.

| Scenario | Layer | Expected result |
|---|---|---|
| SG004-ROSTER-001 — roster read scope | API + authorization | Admin reads only the roster for an authorized tenant/Departure |
| SG004-ROSTER-002 — add roster entry | API + PostgreSQL | Active CrewProfile and non-empty role label create one Departure roster entry |
| SG004-ROSTER-003 — edit/remove roster entry | API + audit | Authorized edit/remove persists and records administrative audit; no assignment lifecycle state machine |
| SG004-ROSTER-004 — inactive crew | API + PostgreSQL | Inactive CrewProfile cannot be newly assigned |
| SG004-ROSTER-005 — privacy | API/security | Roster responses never expose phone_private; private contact access remains separately authorized/audited |
| SG004-ROSTER-006 — history snapshot and execution independence | API + PostgreSQL | Departure History snapshots display name/role label; empty/unconfirmed roster does not block TripExecution and no automatic handoff occurs |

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
- PostgreSQL DP CHECK boundary test membaca definisi production `payment_obligations_deposit_amount_ck` dari `pg_constraint` dan menerapkan ekspresi yang sama pada temporary probe: untuk amount_due 100.00, 49.99 ditolak, 50.00 dan 99.99 diterima, 100.00 dan NULL ditolak; FULL memakai 100% tanpa deposit amount. PaymentObligation bersifat agregat per Booking dan tidak terhubung ke pembayaran peserta individual.
- Private Trip Request bukan Booking; Offer acceptance mengonversi semua resource atomik.
- Meeting Point dan itinerary snapshots konsisten.
- FULL 100% atau satu DP agregat per Booking pada pilihan 50%, 60%, atau 70% + satu pelunasan seluruh sisa; nominal divalidasi server-side.
- Satu Booking memiliki satu PaymentObligation; recognized payments, amountPaid, balanceDue, dan payment status dihitung secara agregat. Tidak ada payment allocation/status per peserta.
- Submission, verification, PaymentTransaction, PaymentObligation status (`UNPAID`/`PARTIALLY_PAID`/`PAID`), dan Booking state (`PENDING_PAYMENT`/`CONFIRMED`/...) tidak disatukan. Booking `CONFIRMED` dapat bersamaan dengan PaymentObligation `PARTIALLY_PAID`.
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
- TripExecution start has no PRE_TRIP readiness dependency. Checklist template scope is ON_TRIP/POST_TRIP only; the database rejects PRE_TRIP templates. Departure crew roster CRUD is scoped, audited, and independent from execution-bound CrewAssignment; no automatic handoff, multi-role, overlap, or buffer engine is required.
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
