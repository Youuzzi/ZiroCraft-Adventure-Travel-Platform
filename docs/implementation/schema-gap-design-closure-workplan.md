# Schema Gap Design Closure — Master Workplan V1

> Status: SG-001 and SG-008 documentation packages are COMPLETE on `main` (controlled SG-001 API amendment PR #55; SG-008 design/schema/runtime-documentation closure PRs #44/#46/#50–#54). Neither workstream has runtime implementation or E2E execution. This workplan now tracks the three remaining SG-003 NUN design decisions, the four SG-004 NUN design decisions, remaining design documentation for SG-002, and separate SG-001/SG-008 runtime readiness gates. The current `main` branch remains the implementation source of truth.

## 1. Tujuan dan batas

Lima schema gap harus ditutup melalui desain yang dapat ditelusuri dari keputusan bisnis sampai invariant database dan acceptance tests. Persetujuan untuk memulai pekerjaan desain bukan persetujuan untuk langsung mengubah schema atau runtime.

Setiap gap akan memiliki Design Closure Package yang mencakup:

1. Business/domain rules dan ownership.
2. Actors, authorization, dan permission boundaries.
3. Workflow, lifecycle, state machine, dan transition table.
4. Data model, cardinality, ERD, field semantics, constraints, indexes, dan invariants.
5. API/use-case contract, idempotency, concurrency, transaction boundary, dan post-commit effects.
6. Security/threat model, privacy classification, audit, retention, dan evidence access.
7. Failure matrix, retry, reconciliation, recovery, dan cleanup.
8. Migration/backfill/compatibility/rollback plan.
9. Positive, negative, integration, concurrency, migration, dan end-to-end acceptance tests.
10. Dependency map, unresolved decisions, risks, and Definition of Ready.

Semua dokumen harus menyebutkan sumber kebenaran, status keputusan, serta apakah sesuatu sudah ada di `main`, baru berupa proposal, atau belum diputuskan.

## 1.1 Current design package status

| Gap | Design package | NUN business gates | Remaining engineering/data gates |
|---|---|---:|---|
| SG-001 | [Booking & Public Checkout](./sg-001-booking-public-checkout-design.md) | 9 documented activation gates | Design + documentation complete (PRs #40, #50–#55); controlled 15-minute initial `FULL`/`DEPOSIT` instruction API amendment is merged. Runtime not started. Remaining gates: checkout/security services, provider/scanner capability, application encryption/age tests, WNI operational sign-off, participant refund policy, H-3 reachable-participant consequence, and SG-002 Operations port runtime integration. |
| SG-008 | [CMS Media Purpose Isolation](./sg-008-cms-media-purpose-isolation-design.md) | 1 documented activation gate | Design + documentation complete (PRs #44, #46, #50–#54); database enforcement merged. Media runtime not started. Remaining gates: NUN retention/legal-hold policy, read-only preflight on each populated target DB/storage, object inventory, provider/scanner/CDN/KMS selection and staging proof, then domain-scoped upload/complete/claim/delivery workers. |
| SG-003 | [PRE_TRIP Preparation](./sg-003-departure-preparation-design.md) | 3 | Documentation package complete and indexed; design remains HOLD for template applicability, mandatory READY, and per-item evidence. Runtime/schema migration not started; PostgreSQL trigger/concurrency implementation and real-database race tests remain later engineering gates |
| SG-004 | [Planned Crew Assignment](./sg-004-planned-crew-assignment-design.md) | 4 documented policy gates | Documentation package complete and indexed; design remains HOLD for multiple roles, crew confirmation semantics, overlap buffer, and role vocabulary. Runtime/schema migration not started; trigger lock/isolation/retry proof and populated-data backfill remain later engineering gates |
| SG-002 | [Participant Attendance](./sg-002-departure-participant-attendance-design.md) | 4 | Booking confirmation/Operations transaction, API, authorization, traceability, data dictionary/logical schema, domain ownership and lifecycle catalog are reconciled; remaining engineering gate is legacy history backfill classification and DB state/immutability guards |

SG-001 and SG-008 documentation packages are complete; runtime readiness remains separate. SG-001 retains nine documented NUN activation gates and SG-008 retains the NUN retention/Legal Hold gate; these do not reopen their documentation packages. SG-003, SG-004, and SG-002 remain design proposals/DESIGN HOLD until their explicit NUN gates in [Client Decision Register](../business/client-decisions-and-open-items.md) and engineering/data reviews are resolved.

## 2. Verified baseline on main

Audit awal membaca `packages/database/prisma/schema.prisma`, `docs/implementation/schema-gap-resolution-blueprint.md`, `docs/implementation/implementation-readiness-matrix.md`, `docs/implementation/restricted-evidence-and-checkout-upload-contract.md`, `docs/domain/transaction-specifications.md`, `docs/domain/postgresql-logical-schema.md`, dan `docs/business/client-decisions-and-open-items.md`.

### SG-001 — Booking dan public checkout

Documentation closure: COMPLETE on main via the SG-001/SG-008 closure review and controlled API amendment PR #55. This does not authorize runtime implementation.

Detailed design package: [SG-001 — Booking dan Public Checkout Design V1](./sg-001-booking-public-checkout-design.md). Business semantics are closed: WNI-only V1, age 17+, KTP front only, controlled gender MALE/FEMALE, and one Booker-level group attestation. Prisma/SQL/API migration is merged to main via PR #40. CI/clean PostgreSQL 18.7 migration and catalog validation passed in PR CI #47816998631 and main push CI #47817463800. Remaining gates are application encryption/age tests, provider/scanner and HEIC capability, WNI operational sign-off, refund-policy go-live, and SG-002 Operations port runtime integration.

Verified existing schema:
- `Booking` memiliki relasi ke `Booker`, `Departure`, `MeetingPoint`, snapshot harga/refund, add-ons, `PaymentObligation`, dan `BookingParticipant`.
- `BookingParticipant` sudah memiliki `participant_reference`, `full_name`, `identity_reference_ciphertext`, `phone`, `emergency_contact_name`, `emergency_contact_phone`, `special_notes`, dan status.
- `BookingParticipant` sudah memiliki relasi ke `RestrictedEvidenceRecord`.
- `RestrictedEvidenceRecord` sudah menyimpan metadata evidence privat, participant/booking association, storage key, encryption key reference, checksum, retention policy, dan creator.
- The pre-SG-001 main baseline did not have DOB, gender, encrypted KTP address, hiking/SIMAKSI code, emergency relationship, Booking-level attestation, or checkout/upload persistence. PR #40 migration adds these fields/models to main; there is deliberately no nationality/region field.
- Dokumen upload contract mengusulkan `PublicCheckoutContext`, `CheckoutParticipantSlot`, dan `TemporaryRestrictedUpload`; ketiganya belum ada sebagai model Prisma.

Design constraints:
- Public checkout langsung; tidak ada customer account, OTP, participant intake link/token, atau separate intake endpoint.
- Booker mengisi seluruh peserta pada satu checkout dan memberikan satu attestation untuk seluruh pengajuan; tidak ada konfirmasi individual peserta.
- KTP adalah Restricted Evidence, bukan `MediaAsset`; object privat dan scanner fail-closed.
- SQL transaction tidak dapat mencakup object storage. Claim metadata/evidence harus atomik di DB, sementara object lifecycle ditangani melalui staged workflow, idempotent reconciliation, dan cleanup aman.
- Booking, seluruh participant rows, required snapshots/allocations/payment obligation/audit/outbox/idempotency records harus mengikuti satu transaction contract yang direkonsiliasi dengan existing transaction specification.

Design closure focus:
- SG-001 main migration (PR #40) changes the SQL DP CHECK to minimum 50% and below 100%; PostgreSQL boundary validation passed in CI; payment calculation/service validation and runtime tests must use the same rule.
- Booker attestation is Booking-level; do not introduce participant attestor mode/name/relationship or parent/guardian flow in V1. Server records the Booker actor through Booking.booker_id, timestamp, and attestation text version.
- Align the initial PENDING_PAYMENT checkout transaction with the separate CONFIRMED transition transaction; attendance must never be created during checkout.
- Close the KTP cleanup race with a DB-mediated DELETING reservation, exact object-version deletion, and claim-vs-cleanup concurrency tests; no automatic lifecycle deletion may bypass the DB state.
- Field-by-field participant data contract, PII classification, encryption boundary, allowlist/length/format, and Booker-level attestation semantics.
- Anonymous checkout credential lifecycle, cookie/CSRF/Origin/rate-limit, context expiry/revocation, participant slot binding, participant-count changes.
- Upload intent, file verification, scanner trust boundary, quarantine, CLEAN gate, retry, idempotency, TTL/size/formats, storage-provider-neutral adapter.
- Evidence claim and Booking transaction, duplicate submission, capacity race, SQL rollback, lost response, object orphan/missing object, cleanup/legal hold.
- Booker response minimization and role-scoped evidence search/read.

### SG-008 — CMS Media boundary

Documentation closure: COMPLETE on main via the SG-001/SG-008 closure review. Media runtime and populated-target/provider verification remain later gates.

Frozen design baseline: [SG-008 — CMS Media Purpose and Domain Isolation Design V1](./sg-008-cms-media-purpose-isolation-design.md), DESIGN CLOSED via PR #44 (CI #47843018589 passed). Five purposes and eight association guards are final for V1; OPERATIONAL_PRIVATE remains excluded until a real Operations/Crew association exists. Prisma model, migration, and database enforcement are merged; upload/storage/scanner runtime has not started.

Verified existing schema:
- `MediaAsset` memiliki storage metadata, visibility, scan status, uploader, dan storage key.
- Satu `MediaAsset` dapat direlasikan ke `GalleryItem`, `ProductMedia`, `PageRevisionMedia`, `TravelProductRevisionMedia`, `SiteConfigurationRevisionMedia`, `PaymentSubmission`, `RefundPayout`, dan `Expense`.
- `MediaAsset` belum memiliki purpose classification pada Prisma model.
- `RestrictedEvidenceRecord` adalah model terpisah dan tidak boleh disatukan ke CMS Media.

Design closure results (frozen in SG-008 V1):
- Five-purpose allowlist, all eight association paths, purpose/visibility matrix, immutable purpose/storage contract, and purpose-aware publication guards are final.
- MediaAssetUploadIntent is bound to Booking, RefundPayoutAttempt, or Expense for financial evidence; claim is one-time and atomic with source association.
- Backfill, cross-purpose split, financial same-purpose de-duplication, orphan/quarantine handling, rollback, storage/scanner contract, and acceptance matrix are specified.
- Existing API routes and permission names are reconciled; no generic media endpoint or client-supplied purpose is permitted.

Next implementation gates:
- Run read-only preflight against the actual target DB and storage; record zero-row proof or a signed/versioned classification manifest. Stop on ambiguous provenance, missing objects, checksum mismatch, or unresolved cross-purpose reuse.
- Implement Prisma + additive migration, typed upload-intent FKs, purpose/visibility CHECKs, immutable guards, eight association-purpose/target guards, financial unique indexes, and publication trigger extensions.
- Pass clean PostgreSQL migration, legacy fixture/backfill, negative/security, concurrency, and rollback tests before enabling CMS/Catalog/financial media runtime.
- Select and verify provider/scanner/CDN adapters before upload runtime activation; provider selection does not reopen the frozen schema/API design.

### SG-002 — Departure participant attendance

Detailed design package: [SG-002 — Departure Participant Attendance Design V1](./sg-002-departure-participant-attendance-design.md). Attendance registration occurs only when Booking becomes CONFIRMED; two status axes separate presence from actual departure; post-finalization corrections create a new immutable history revision. Four NUN decisions remain: late arrival, walk-ins, cancellation after check-in, and zero-active-participant Departure finalization/approval.

Verified existing schema:
- `DepartureHistoryParticipant` adalah snapshot milik `DepartureHistoryRecord`, dengan `was_present`, `actually_departed`, dan `attendance_recorded_at`.
- `BookingParticipant` menjadi sumber participant identity dan Booking mengacu ke Departure.
- Tidak ada operational attendance record terpisah pada Prisma model.
- `DepartureHistoryRecord` mendukung revision number per Departure.

Design closure focus:
- Definisikan record identity dan uniqueness: satu participant per Departure, termasuk perlakuan Booking/participant cancellation, reschedule, duplicate booking, dan perubahan roster.
- Definisikan dua fakta terpisah (presence dan departure outcome) atau alternatif yang setara secara domain; validasi semua kombinasi/transisi legal dan ilegal.
- Tentukan preparation/manifest creation timing, late arrival, walk-in (jika V1 mendukung), absent, present-not-departed, departed, correction, duplicate scans, and finalization eligibility.
- Tentukan correction authority, reason, actor/time, append-only audit, dan snapshot mapping ke immutable `DepartureHistoryParticipant`.
- Pastikan koreksi setelah history finalized menghasilkan revision baru, bukan overwrite.

### SG-003 — Departure PRE_TRIP preparation

Detailed design package: [SG-003 — Departure PRE_TRIP Preparation Design V1](./sg-003-departure-preparation-design.md). It proposes a separate DeparturePreparation aggregate and immutable per-item snapshots, adds ChecklistItem.is_active retirement support, requires a reason when an empty checklist is marked READY, and locks preparation after TripExecution starts. Three NUN gates remain: template applicability, whether every Departure requires READY/no-checklist acknowledgement, and whether checklist items need file evidence.

Verified existing schema:
- `OperationalChecklist` dan `ChecklistItem` menyimpan template/checklist master; item memiliki `is_required`.
- `ChecklistRecord` saat ini wajib memiliki `trip_execution_id` dan snapshot label/scope/order/required.
- `TripExecution` unik per Departure dan memiliki `started_at`; ini adalah fakta execution, bukan persiapan sebelum execution.
- Belum ada `DeparturePreparation` atau pre-trip checklist record model.

Design closure focus:
- Definisikan template scope/selection/versioning, immutable per-Departure snapshot, and behavior when template changes or is deactivated.
- Definisikan required/optional, completion/skipped/not-applicable semantics, notes/evidence, actor/time, bulk updates, and validation.
- Definisikan preparation lifecycle and READY gate; jangan mengasumsikan READY otomatis memulai TripExecution.
- Tentukan kapan preparation dibuat, kapan dapat diedit, reopen authority/reason/audit, cancellation/reschedule behavior, and atomic handoff/consistency when TripExecution starts.
- Tentukan relasi dengan `ChecklistRecord` existing tanpa memaksa PRE_TRIP ke TripExecution.

### SG-004 — Planned crew assignment

Documentation package COMPLETE (PR #57): [SG-004 — Planned Crew Assignment Design V1](./sg-004-planned-crew-assignment-design.md), API/idempotency, canonical lock order, data dictionary/logical schema, lifecycle, 22 test scenarios, and Admin frontend specification are cross-linked. Design remains HOLD for four NUN gates: multiple roles, crew confirmation semantics, overlap buffer, and role vocabulary. Runtime/schema migration and real-database concurrency/backfill proof have not started.

Verified existing schema:
- `CrewAssignment` wajib terkait `TripExecution` dan `CrewProfile`, dengan `assignment_role` dan notes.
- `TripExecution` unik per Departure.
- Tidak ada planned pre-start crew assignment model pada Prisma schema.
- Crew profile is distinct from staff User identity; assignment must not implicitly grant Dashboard access.

Design closure focus:
- Definisikan planned assignment lifecycle, role catalog/validation, confirmation/availability, replacement/withdrawal/cancellation history.
- Tentukan role cardinality (multiple roles per crew per Departure or one role), duplicate prevention, and cross-Departure overlap policy using actual departure time intervals and time-zone semantics.
- Tentukan whether overlap means any interval intersection, travel/rest buffer, and how cancelled/on-hold departures affect conflict checks.
- Define start-of-execution snapshot/transfer into `CrewAssignment`, idempotency, differences between planned and actual crew, and post-start additions/removals.
- Preserve planned and actual facts separately; do not overwrite plan with actual or silently grant User access.

## 3. Dependency-aware design order

This is the approved order for design discussion and cross-contract closure, not a forced implementation sequence:

1. **SG-001 — Booking/checkout.** Closed: participant identity and booking/checkout contract are merged to main via PR #40; next work is runtime implementation.
2. **SG-008 — CMS/Media boundary.** Establish safe reusable media ownership and access boundary; Restricted Evidence remains separate.
3. **SG-003 — PRE_TRIP preparation.** Define Departure readiness and the pre-execution checklist lifecycle.
4. **SG-004 — Planned crew assignment.** Define planned staffing and handoff to actual execution.
5. **SG-002 — Attendance.** Finalize operational attendance and history snapshot after roster and execution lifecycle contracts are understood.

SG-003 and SG-004 may be designed in parallel after shared Departure/TripExecution lifecycle contracts are reconciled. SG-002 must be reconciled with roster eligibility, booking/participant lifecycle, and history finalization. The implementation order may differ after dependency and migration review.

## 4. Cross-gap invariants

- `Departure` is the planning aggregate. `TripExecution` represents actual execution and must not be created merely to host pre-trip or planned data.
- Booking participant identity and booking snapshots are not interchangeable with operational attendance or historical snapshot records.
- Planned crew, actual crew, attendance, preparation, execution, and final history represent distinct facts and must not overwrite each other.
- `MediaAsset` and `RestrictedEvidenceRecord` have separate security and lifecycle contracts.
- No cross-module direct table writes. Domain ownership, use-case contracts, and outbox/post-commit effects must be explicit.
- Business policies marked CONFIRMED in the Client Decision Register are not reopened. PENDING NUN decisions remain explicit and must not be encoded as invented defaults. Engineering decisions remain ZiroCraft responsibility.
- DP policy remains FULL 100% or one DP payment of at least 50% and strictly below 100%, followed by one final payment for the remaining balance. SG-001 main migration (PR #40) replaces the exact-50% Prisma/SQL CHECK; PostgreSQL boundary validation passed in CI; payment service calculation and runtime integration tests must implement the same rule before runtime release.

## 5. Design review and release gates

SG-002, SG-003, and SG-004 remain DESIGN HOLD until all of the following are true. SG-008 has passed this design-closure gate; its separate implementation gates are recorded in the frozen SG-008 design and readiness matrix:

- Current main Prisma, migrations, SQL constraints/triggers, data dictionary, DDL, API/use-case, domain, security, and testing docs have been reconciled.
- All business rules are classified CONFIRMED / PENDING NUN / ENGINEERING.
- All lifecycle transitions, invariants, authorization, audit, failure and recovery paths are explicit.
- Migration/backfill is safe, reversible where possible, and has measurable pre/post validation.
- Positive, negative, concurrency, migration, and integration acceptance criteria are written.
- Cross-gap contracts and ownership have no unresolved contradiction.
- Readiness Matrix explicitly records design closure and authorizes a separate implementation PR.

Approval to work on design does not release implementation hold. No Prisma model/field, SQL migration, controller, DTO, worker, storage/scanner adapter, or production configuration is introduced by this workplan.

## 6. Primary source documents

- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Implementation Readiness Matrix](./implementation-readiness-matrix.md)
- [Restricted Evidence and Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md)
- [Client Decision Register](../business/client-decisions-and-open-items.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [Transaction Specifications](../domain/transaction-specifications.md)
- [Departure and Trip Execution Lifecycle Audit](../audits/departure-trip-execution-lifecycle-audit.md)
- [CMS Publication, Versioning, and Media Audit](../audits/cms-publication-versioning-media-audit.md)
- [PostgreSQL Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [PostgreSQL Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
