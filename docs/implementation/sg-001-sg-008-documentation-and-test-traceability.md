# SG-001 / SG-008 Documentation and Test Traceability V1

> **SG-003/SG-004 amendment notice:** Historical SG-003/SG-004 traceability rows in this index must be read under the current [controlled operational simplification amendment](./sg-003-sg-004-operational-simplification-amendment.md): SG-003 has no PRE_TRIP readiness subsystem; SG-004 retains a minimal Departure crew roster only. Reconcile scenario IDs and implementation readiness before closure.


> Status: **DOCUMENTATION COMPLETION TRACKER — TEST EXECUTION DEFERRED UNTIL IMPLEMENTATION.** This living document links the frozen requirements to implementation specifications, frontend behavior, test design, and release evidence. It does not claim that runtime code or E2E tests exist.

## 1. Purpose and change control

This document is the navigation and completion index for SG-001 and SG-008. It is maintained as implementation planning evolves.

Frozen documents remain authoritative and must not be edited during ordinary implementation. If a genuine contradiction or new requirement is found, stop the affected work and submit a separate change proposal with evidence, impact, and approval. Update this living tracker and living implementation plans only.

## 2. Canonical document map

| Concern | SG-001 | SG-008 |
|---|---|---|
| Frozen design | [SG-001 Design V1](./sg-001-booking-public-checkout-design.md) | [SG-008 Design V1](./sg-008-cms-media-purpose-isolation-design.md) |
| Specialized data/storage contract | [Restricted Evidence and Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md) | Frozen SG-008 Design §4–9 |
| Runtime implementation | [SG-001 Runtime Implementation Specification](./sg-001-runtime-implementation-specification.md) | [SG-008 Media Runtime Implementation Specification](./sg-008-media-runtime-implementation-specification.md) and [SG-008 Runtime Implementation Plan](./sg-008-runtime-implementation-plan.md) |
| Controlled API amendment | [15-minute payment expiry API amendment record](./sg-001-15-minute-payment-expiry-contract-change-proposal.md) and amended [Booking/Payment API](../api/api-contracts-booking-payment-v1.md) §4.1–4.2 | Not applicable |
| API contract | [Booking/Payment API](../api/api-contracts-booking-payment-v1.md) | [CMS/Catalog API](../api/api-contracts-cms-catalog-scheduling-v1.md), plus Booking/Payment API for PAYMENT_PROOF |
| Frontend contract | [Frontend Integration Specification](./sg-001-sg-008-frontend-integration-specification.md) | Same |
| Authorization | [Backend Authorization Matrix](./backend-authorization-matrix.md) | Same |
| Module integration | [Backend Module Integration Contracts](./backend-module-integration-contracts.md) | Same |
| Test strategy | [Backend Testing Specification](./backend-testing-specification.md) | Same |
| Business decisions | [Client Decision Register](../business/client-decisions-and-open-items.md) | NUN retention/legal-hold and provider decisions in runtime specification |

## 3. Current verified baseline

### SG-001
- Engineering design closed and frozen.
- Prisma/SQL/API migration merged to `main` through PR #40.
- Current schema includes Booker-level attestation, participant intake fields/version, PublicCheckoutContext, CheckoutParticipantSlot, and TemporaryRestrictedUpload.
- DP API/application rule permits only one aggregate Booking-level DP choice of 50%, 60%, or 70%; the database retains its broad >=50% and <100% integrity CHECK; FULL remains 100%. One Booking has one PaymentObligation and no participant-level payment allocation/status.
- CI evidence previously recorded in the design and readiness documents validates Prisma, clean PostgreSQL migration/catalog assertions, lint, typecheck, tests, and build.
- Public checkout runtime, application-layer encryption/age service, Restricted Evidence storage/scanner adapter, frontend, and SG-002 confirmation integration are not implemented.

### SG-008
- Engineering design closed and frozen through PR #44.
- Prisma purpose field, MediaAssetUploadIntent, database enforcement, typed target binding, financial source claims, association guards, publication checks, fail-closed backfill, preflight SQL, and behavior probes merged through PR #46.
- Living status/traceability, preflight CI, and runtime plan were added through PRs #47–#49.
- CI preflight validates SQL against a clean CI database only; it is not a populated target database or object-storage inventory.
- Storage/scanner/delivery adapters, media runtime APIs, workers, frontend, and E2E are not implemented.

No production database migration, provider provisioning, populated target preflight, or production activation is claimed by this tracker.

## 4. SG-001 test traceability matrix

| Test ID | Requirement / scenario | Minimum layer | Expected evidence |
|---|---|---|---|
| SG001-CTX-001 | Context creation with exactly one typed target | API + PostgreSQL | One context, exact slot count, immutable target/count |
| SG001-CTX-002 | Wrong cookie, Origin, CSRF, context, target, expiry, or revoked state | API/security | Denied; no state mutation or information leak |
| SG001-SLOT-001 | Slot ownership and stable slot binding after UI reorder | API + frontend | Slot remains bound to the same participant; cross-slot rejected |
| SG001-PAX-001 | Required fields, participant count, NIK string/leading zero, gender vocabulary | Unit + API + PostgreSQL | Invalid input rejected before transaction; canonical values persisted |
| SG001-AGE-001 | Age 16/17 boundary and server clock behavior | Unit + API | Under-17 rejected; eligible 17+ accepted using server-calculated age |
| SG001-ATT-001 | Booker attestation absent/false/tampered timestamp/version | API + PostgreSQL | Checkout rejected unless true; server owns timestamp/version |
| SG001-EVD-001 | KTP_FRONT only, MIME/size/format mismatch, malformed image | Adapter + API/security | Invalid file rejected; no CLEAN state or evidence claim |
| SG001-EVD-002 | Scanner pending/error/timeout/rejected and forged browser CLEAN | Worker + API/security | Fail closed; only trusted scanner provenance can mark terminal state |
| SG001-EVD-003 | Upload bound to wrong context/slot, expired, claimed, or exact object version mismatch | PostgreSQL + API | Claim rejected; no cross-participant evidence association |
| SG001-EVD-004 | Claim vs cleanup race and Legal Hold | PostgreSQL concurrency + worker | Exactly one winner; claimed/legal-held object not deleted |
| SG001-BKG-001 | Open Trip checkout happy path | API integration | One PENDING_PAYMENT Booking, exact participants/evidence, snapshots, allocation, obligation |
| SG001-BKG-002 | Incomplete participants or count mismatch | API + PostgreSQL | No Booking, participant, allocation, evidence claim, or obligation partial writes |
| SG001-BKG-003 | Same idempotency key/payload retry and same key/different payload | API + PostgreSQL concurrency | One logical result for retry; deterministic conflict for mismatch |
| SG001-BKG-004 | Capacity last-slot race and price/state revalidation | PostgreSQL concurrency | One valid winner; no oversell or partial state |
| SG001-PRI-001 | Private Trip Offer context/recipient/expiry/participant-count binding | API integration | Only exact verified recipient and Offer can be accepted |
| SG001-PRI-002 | Concurrent Offer acceptance | PostgreSQL concurrency | One Booking and one GROUP allocation per Offer/Request invariant |
| SG001-PAY-001 | FULL and aggregate Booking-level DP amount boundaries, both trip types | Unit + API + PostgreSQL | FULL=100%; one aggregate DP at 50%, 60%, or 70%; one final remainder only; no participant-level allocation/status |
| SG001-PAY-002 | Proof submitted vs payment verified vs recognized transaction and aggregate status | API integration | Submission alone never marks paid/confirmed; `UNPAID`/`PARTIALLY_PAID`/`PAID` derive from aggregate Booking obligation and remain separate from Booking status |
| SG001-PAY-003 | Group Booking with multiple participants and one aggregate DP payment | API + PostgreSQL | One PaymentObligation per Booking; aggregate amount received/balance; Booking `CONFIRMED` with PaymentObligation `PARTIALLY_PAID`; no participant payment rows/statuses |
| SG001-EXP-001 | 15-minute payment-instruction expiry for Open Trip and public Private Trip | API + PostgreSQL + worker | Server deadline persisted; unpaid attempt expires and releases capacity once; browser timer cannot extend it |
| SG001-EXP-002 | Provider callback after deadline but payment succeeded before deadline | Provider adapter + API/Admin reconciliation | Authenticated provider timestamp prevents false late classification; if capacity was already released, only audited Admin recovery after capacity check; no automatic reacquisition |
| SG001-EXP-003 | Payment succeeds after expiry or timestamp is ambiguous | API + Admin workflow | No automatic reactivation; payment enters reconciliation; no oversell; refund path if capacity unavailable |
| SG001-EXP-004 | Concurrent expiry worker and payment callback | PostgreSQL concurrency + provider adapter | Deterministic single outcome; no double capacity release or duplicate confirmation |
| SG001-EXP-005 | Frontend countdown reaches deadline and refreshes server state | Frontend component + API integration | Client cannot extend deadline, confirm payment, or reacquire capacity; expired guidance follows authoritative API state |
| SG001-OPS-001 | Confirmation + SG-002 registration succeeds atomically | PostgreSQL integration | One attendance row per participant and Booking confirmed |
| SG001-OPS-002 | Operations port fails or confirmation retried | PostgreSQL concurrency | Whole confirmation rolls back; retry is idempotent |
| SG001-PRIV-001 | Encryption, masking, restricted search/metadata/file permissions, audit redaction | Security + integration | Least privilege; no PII/evidence leakage |
| SG001-FE-001 | Browser checkout, upload states, lost response retry, payment status | Browser E2E | First-party journey works; no duplicate Booking or false confirmation |

## 5. SG-008 test traceability matrix

| Test ID | Requirement / scenario | Minimum layer | Expected evidence |
|---|---|---|---|
| SG008-PUR-001 | Purpose taxonomy and server-side assignment | Unit + API + PostgreSQL | Only five canonical purposes; client cannot choose purpose |
| SG008-PUR-002 | Purpose immutable after creation | PostgreSQL | Direct update rejected by DB enforcement |
| SG008-ASSOC-001 | Every purpose-to-association guard | PostgreSQL behavior probes | Wrong-purpose association rejected for all eight guarded association families |
| SG008-INT-001 | Intent creation and idempotency | API + PostgreSQL | Correct domain target, purpose, visibility, intent, audit/outbox |
| SG008-UP-001 | One-object write-only capability and expiry | Storage adapter contract | No list/read/overwrite; expired capability rejected |
| SG008-UP-002 | Actual bytes, size, MIME, checksum, version verification | Storage adapter + API | Mismatch rejected; exact immutable version pinned |
| SG008-SCAN-001 | Authenticated scan of exact pinned version | Worker + adapter | CLEAN/REJECTED/QUARANTINED with trusted provenance |
| SG008-SCAN-002 | Scanner unavailable, timeout, duplicate job, forged result | Worker + security | Fail closed; idempotent retry; untrusted identity rejected |
| SG008-CLAIM-001 | CMS/Catalog purpose-scoped attach | API + PostgreSQL | Only own-purpose asset and allowed target/usage accepted |
| SG008-CLAIM-002 | Payment/Refund/Finance exact source binding and one-time claim | PostgreSQL concurrency + API | Wrong source/purpose or duplicate claim rejected |
| SG008-PUB-001 | Publish only CLEAN + PUBLIC + current revision + allowed role | PostgreSQL + API | Publish transaction rejected for any unmet condition |
| SG008-READ-001 | CMS/Catalog cross-domain list/read/attach | API/security | Cross-domain access denied without existence disclosure |
| SG008-READ-002 | Financial metadata vs binary permission | API/security | Separate grants enforced and file read audited |
| SG008-READ-003 | RestrictedEvidence isolation | PostgreSQL + API | KTP/evidence never appears in MediaAsset list, attach, or delivery |
| SG008-DEL-001 | Public delivery for draft, stale, private, pending, rejected, quarantined, detached asset | API + CDN/cache | No public delivery |
| SG008-CLEAN-001 | Claim vs cleanup race, exact-version delete, Legal Hold | PostgreSQL concurrency + storage | No claimed/legal-held object deleted; retry idempotent |
| SG008-RET-001 | Category/purpose retention policy evaluation | Unit + PostgreSQL | Correct trigger/duration applied by category; no global TTL assumption |
| SG008-RET-002 | Legal Hold blocks primary and derived-object deletion | API + worker + storage | Hold is authoritative, audited, and prevents all deletion paths |
| SG008-RET-003 | Retention deletion across DB, object versions, variants, CDN cache, and backups | Worker + provider integration | Deletion is auditable, retryable, reconciled, and backup expiry documented |
| SG008-OBS-001 | Storage/scanner/CDN/KMS/worker outage and backlog alerting | Observability integration | Alerts fire with redacted diagnostics and actionable ownership |
| SG008-REC-001 | Orphan object/row reconciliation and deletion retry | Worker integration | Reportable, bounded, idempotent reconciliation |
| SG008-FE-001 | CMS/Catalog upload, scan status, attach, publish, retry | Browser E2E | Domain-isolated UI follows server state |
| SG008-FE-002 | Financial proof/attachment and restricted access | Browser E2E | No public URL; correct permission and source binding |

## 6. Test execution stages

### Documentation stage — now
- Test IDs, scenarios, expected outcomes, required layers, and release evidence are specified.
- Existing database behavior probes and CI checks remain evidence only for the code they actually exercise.
- No test is marked passed merely because a scenario is documented.

### Implementation stage — later
1. Unit tests for domain validation, state transitions, error mapping, and pure policy.
2. PostgreSQL integration tests for constraints, transactions, lock ordering, idempotency, and concurrency.
3. Adapter contract tests for storage, scanner, encryption/key management, and delivery.
4. API integration tests for authorization, cookies, Origin/CSRF, DTOs, and error contracts.
5. Frontend component/accessibility tests for form state and upload state.
6. Browser E2E tests against the running stack and deterministic fake/sandbox providers.
7. Security and operational exercises including outage, recovery, deletion, retention, and audit.

### Release stage — after implementation
- Execute all mandatory tests against CI and release-candidate configuration.
- Record workflow run, commit SHA, environment/provider capability manifest version, test report, and any approved waiver.
- A test pass is valid only for the commit and environment actually tested.
- E2E is not required to declare documentation complete, but it is required for the relevant runtime release gate.

## 7. Documentation completion checklist

The detailed owner-by-owner closure register is [SG-001 / SG-008 Documentation Closure Plan](./sg-001-sg-008-documentation-closure-plan.md). The checklist below separates documentation completeness from later provider and environment execution; do not mark an environment gate complete based on documentation or clean-database CI.

### SG-001
- [x] Frozen business/engineering design exists.
- [x] Schema and migration baseline merged.
- [x] API contract exists.
- [x] Restricted Evidence upload/security contract exists.
- [x] Backend runtime implementation specification added.
- [x] Frontend integration contract added.
- [x] SG-specific test traceability added.
- [x] NUN V1 WNI-only policy recorded as tenant-level business policy; shared Core schema neutrality remains an engineering requirement.
- [ ] NUN-approved participant cancellation/refund policy and published policy version.
- [x] Initial Booking payment-instruction expiry (15 minutes), capacity release, and late-payment reconciliation baseline recorded; H-3 reachable-participant consequence remains pending NUN.
- [x] Controlled API contract change proposal for the §4.1 expiry discrepancy is documented and indexed.
- [x] Controlled amendment to Booking/Payment API Contract §4.1–4.2 records the confirmed initial 15-minute expiry, `validUntil` response, server authority, existing state transitions, late-payment reconciliation, and explicit exclusion of later H-3 BALANCE instruction validity.
- [x] Runtime, frontend, API, and scenario traceability reconciled against the amended contract; unresolved NUN operational decisions remain explicitly gated and are not hard-coded.
- [x] ZiroCraft encryption/storage/scanner/provider capability requirements and ownership are documented; vendor selection remains an engineering/provider gate.
- [x] Documentation consistency review and SG-001 Documentation Complete sign-off recorded in the [closure review](./sg-001-sg-008-documentation-closure-review.md).

### SG-008
- [x] Frozen purpose-isolation design exists.
- [x] Prisma/SQL enforcement and CI preflight SQL merged.
- [x] Living runtime implementation plan exists.
- [x] Media runtime implementation specification added.
- [x] Frontend integration contract added.
- [x] SG-specific test traceability added.
- [x] Category/purpose-based configurable retention, Legal Hold, audited deletion, and backup-expiry mechanism accepted as engineering baseline; final durations/legal authority remain pending NUN.
- [x] ZiroCraft storage/scanner/delivery/KMS/monitoring capability requirements and ownership are documented; vendor selection remains an engineering/provider gate.
- [x] Documentation consistency review and SG-008 Documentation Complete sign-off recorded in the [closure review](./sg-001-sg-008-documentation-closure-review.md).

### SG-008 later environment / activation gates — not Documentation Complete checkboxes
- [ ] Read-only preflight against each populated target database.
- [ ] Existing object-storage inventory and versioned manifest.
- [ ] Selected storage/scanner/delivery providers verified in a representative environment.

## 8. Documentation-complete vs implementation-complete

### Closure review — 7 December 2026

The original cross-document review covered 19 canonical SG-001/SG-008 files on main commit `24aaf90a4a6dba75a2eef825ff913988666ce5d1` and found 0 broken relative Markdown links. The controlled API amendment and dependent runtime/frontend/traceability docs are now reconciled in the current change. The updated link audit is recorded in the [closure review](./sg-001-sg-008-documentation-closure-review.md). This remains documentation-only: no runtime or E2E tests were executed and no populated customer database/object storage was inspected.

**Documentation Complete** means:
- Every implementation-relevant behavior has an authoritative source.
- API, DB, runtime, frontend, security, operations, and testing specifications are cross-linked and consistent.
- Every unresolved business/infrastructure choice is explicitly assigned, with no silent assumption.
- Acceptance criteria and implementation sequencing are testable.
- Frozen sources remain unchanged except through approved change control.

**Implementation Complete** means:
- Runtime and frontend code exist on the intended branches.
- Database, provider adapters, workers, and integrations are operational.
- Required automated tests and security checks pass.
- E2E flows pass in a representative environment.
- Operational runbooks, monitoring, recovery, retention, and go-live gates are signed off.

These milestones must never be conflated. SG-001 and SG-008 are not implementation-complete today.

## 9. Definition of Ready for future implementation

A future runtime PR must:
- Identify the SG and exact frozen clauses/contracts it implements.
- Reference this test traceability matrix and the exact test IDs covered.
- State schema/API compatibility and avoid changing frozen contracts silently.
- Include positive, negative, authorization, concurrency, failure, retry, and audit tests relevant to its scope.
- Include operational observability and rollback/recovery behavior.
- Avoid marking a whole SG complete from a partial module PR.

## 10. Related living trackers

- [SG-001 Runtime Implementation Specification](./sg-001-runtime-implementation-specification.md)
- [SG-008 Media Runtime Implementation Specification](./sg-008-media-runtime-implementation-specification.md)
- [SG-001 / SG-008 Frontend Integration Specification](./sg-001-sg-008-frontend-integration-specification.md)
- [SG-008 Runtime Implementation Plan](./sg-008-runtime-implementation-plan.md)
- [Implementation Readiness Matrix](./implementation-readiness-matrix.md)
