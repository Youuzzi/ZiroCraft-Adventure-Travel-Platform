# SG-001 Runtime Implementation Specification V1

> Status: **DOCUMENTATION BASELINE — RUNTIME NOT IMPLEMENTED.** This is a living implementation specification. It operationalizes, but does not replace or amend, the frozen SG-001 design, Restricted Evidence contract, API contracts, database schema, authorization matrix, and testing specification.

## 1. Purpose and authority

This document translates SG-001 into an implementation-ready backend plan for anonymous public checkout, participant intake, KTP evidence handling, Booking creation, payment-stage initialization, and Booking confirmation hand-off.

Authority order:
1. Frozen [SG-001 Booking and Public Checkout Design](./sg-001-booking-public-checkout-design.md).
2. [Restricted Evidence and Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md).
3. [Booking and Payment API Contract](../api/api-contracts-booking-payment-v1.md).
4. Existing Prisma schema/migrations on `main`.
5. [Backend Authorization Matrix](./backend-authorization-matrix.md), [Module Integration Contracts](./backend-module-integration-contracts.md), and [Backend Testing Specification](./backend-testing-specification.md).
6. This document for implementation sequencing, logical component boundaries, operational behavior, and traceability only.

If this document appears to conflict with a higher-authority source, stop the affected work and raise a documented discrepancy. Do not silently change frozen specifications.

## 2. Scope and non-goals

### In scope
- Anonymous checkout context lifecycle for Open Trip and Private Trip Offer acceptance.
- Booker and participant data intake in one NUN website checkout session.
- Participant-slot-bound KTP_FRONT upload and Restricted Evidence claim.
- Server-side validation, age eligibility, encryption, masking, audit, idempotency, and abuse controls.
- Atomic initial Booking creation and PaymentObligation creation.
- Payment instructions/submission boundary and the approved Booking `CONFIRMED` trigger. The future attendance hand-off is deferred while SG-002 is ON HOLD and blocks release of any runtime path that requires atomic attendance registration.
- Future Booking-to-Operations attendance registration through the SG-002 port, which is ON HOLD and is not available for implementation.
- Expiry, cleanup, retry, and reconciliation behavior.

### Explicitly out of scope
- Customer account, password, OTP, participant self-confirmation, participant intake token, invitation/link delivery, guardian/minor flow, WNA checkout, KTP_BACK, public refund request form, hosted payment redirect, and direct Booking writes to Operations tables.
- Selecting a storage/scanner vendor or claiming an adapter exists.
- Implementing SG-002 attendance runtime in this SG. SG-002 is ON HOLD; do not create a placeholder/mock/no-op port or bypass the boundary. The approved future port call is deferred until SG-002 is explicitly resumed.
- Production rollout until all operational and security gates are signed off.

## 3. Runtime module boundaries

Use the existing NestJS modular-monolith architecture and Prisma/PostgreSQL. The following are logical responsibilities; names may be adapted to repository conventions without changing behavior.

| Logical boundary | Owns | Must not own |
|---|---|---|
| PublicCheckout | Context creation, cookie binding, slot lifecycle, context expiry | Customer identity/account |
| Booking | Open Trip creation, Private Trip Offer conversion, Booking snapshots, participant persistence, Booking lifecycle | Payment provider internals, Operations tables |
| ParticipantIntake | Field validation, normalization, age eligibility, intake version | Identity-document policy changes |
| RestrictedEvidence | Temporary upload intents, exact-object verification, scanning state, evidence claim, restricted read | CMS MediaAsset |
| Payment | Obligation, instructions, submissions, verification and recognized transaction | Direct public Booking status mutation |
| Operations port (future SG-002 dependency) | Target contract: register departure participants during confirmation; unavailable while SG-002 is ON HOLD | Booking policy |
| Audit/Outbox | Append-only audit facts and durable asynchronous work | Business authorization decisions |

Controllers remain thin: parse DTOs, enforce request-level guards, invoke an application use case, map domain errors to stable API errors. Domain/application services own invariants and transactions. Repositories own persistence queries. Provider adapters implement explicit ports.

## 4. Anonymous checkout context lifecycle

### 4.1 Create context
Canonical endpoint: `POST /public/checkout/contexts`.

- Accept exactly one typed target: `departureId` for Open Trip or `privateTripOfferId` for Private Trip Offer acceptance.
- Accept immutable `participantCount` and checkout kind.
- Validate target is eligible and visible to public checkout; Private Trip acceptance additionally requires verified Offer-recipient access.
- Create one context and exactly `participantCount` participant slots in one transaction.
- Bind context to one target and count. Changing either requires revoke/expire and create a new context.
- Set opaque context credential only in a host-only, Secure, HttpOnly cookie. Never return cookie secret in JSON, URL, logs, analytics, or client storage.
- Context ID and slot IDs are identifiers, not credentials. Require cookie binding and exact Origin/CSRF checks for mutations.
- Apply rate limits and abuse controls by suitable combination of IP, context, and target without logging raw identity data.

### 4.2 Context state
Use the persisted lifecycle and constraints already defined by SG-001 schema. The application must reject expired, revoked, completed, target-mismatched, count-mismatched, or cookie-mismatched contexts. Context completion is one-time and server-timestamped. A completed context cannot be rebound or reused for another Booking.

### 4.3 Participant slots
- The server issues opaque slot IDs; the browser preserves the slot ID with its participant form state.
- Slot IDs remain stable if the user reorders participant cards.
- Each slot belongs to exactly one context. The API must reject cross-context or cross-slot upload references.
- The number of submitted participants must equal the immutable context count exactly. Do not create placeholders.

## 5. Participant intake and validation

### 5.1 Booker
Required: legal name, WhatsApp number, and email. Normalize phone numbers to the canonical format while preserving the user-visible input where useful for correction. Validate email syntax and bounded lengths. Do not infer identity verification from contact validation.

### 5.2 Each participant
Required V1 fields:
- Legal name as shown on KTP.
- Date of birth.
- NIK as a string (never numeric JSON); exactly 16 decimal digits, preserving leading zeroes.
- Gender code `MALE` or `FEMALE`; Indonesian labels are presentation-only.
- Participant WhatsApp.
- KTP address required for SIMAKSI.
- Official hiking/permit booking code.
- One KTP_FRONT evidence upload.
- Emergency contact name, relationship, and phone.
- Health/allergy notes where the contract marks them optional.

The exact DTO field names and required/optional flags remain those in the canonical API contract and schema. Do not create new fields or relax required fields in this document.

### 5.3 Eligibility and validation
- V1 eligibility is WNI-only; do not add nationality/region/passport fields to the V1 request.
- Minimum age is 17 at server-evaluated checkout time. Calculate using the authoritative server clock and a defined timezone/date-only rule; do not trust browser-calculated age.
- Reject missing, malformed, out-of-range, or inconsistent participant records before opening the Booking transaction.
- Gender values must match database enum/check vocabulary. UI labels must not be persisted.
- NIK/KTP collection is not proof that nationality was verified. The NUN operational verification procedure is a go-live gate.
- Destination-specific SIMAKSI/permit mapping must be checked during destination onboarding. Do not silently transform gender codes.

### 5.4 Booker attestation
Require `bookerAttestation: true` for checkout. The server generates the timestamp and persists the agreed attestation text version. The browser must not provide the timestamp or text version. This is a Booker-level statement covering the submitted group; it is not individual participant confirmation or identity verification.

## 6. Restricted KTP upload workflow

KTP evidence is a separate Restricted Evidence subsystem. It must never be stored, listed, attached, or delivered through SG-008 MediaAsset.

### 6.1 Intent creation
Canonical endpoint: `POST /public/checkout/contexts/{contextId}/participants/{slotId}/ktp-upload-intents`.

- Require matching active context cookie, exact Origin/CSRF, rate limit, and slot ownership.
- Accept only `KTP_FRONT` in V1.
- Enforce JPEG/PNG allowlist and the single 10 MiB engineering limit. HEIC remains disabled unless a later explicit capability and policy gate is satisfied.
- Server generates opaque object key and intent; client never chooses bucket, key, visibility, evidence owner, or scan status.
- Return only intent ID, short-lived write-only upload target, expiry, and required transport headers.
- Upload capability is single-object, write-only, no list/read/overwrite, and short-lived. The precise TTL must use the shared configuration specified in the frozen Restricted Evidence contract.

### 6.2 Completion and scanning
Canonical endpoints:
- `POST /public/checkout/contexts/{contextId}/uploads/{uploadIntentId}/complete`
- `GET /public/checkout/contexts/{contextId}/uploads/{uploadIntentId}`

Completion is a request for server verification, not proof of upload. The backend verifies the exact immutable object version, actual bytes, size, MIME, checksum, and object binding outside a database transaction. It then records UPLOADED and queues scanning. Only a trusted scanner identity can record terminal scan outcome and provenance. Browser input cannot set CLEAN.

Scanner timeout, unavailable provider, malformed file, MIME mismatch, checksum mismatch, or scanner error remains blocked; fail closed. Checkout can proceed only when every participant's exact KTP_FRONT intent is CLEAN, unexpired, unclaimed, and bound to that participant slot.

### 6.3 Claim
During Booking creation, each CLEAN temporary upload is claimed exactly once into the corresponding RestrictedEvidenceRecord in the same transaction that creates the participant and Booking. Verify context, slot, evidence type, object version, checksum, expiry, scan provenance, and unclaimed state under the lock order defined by the frozen design.

If the Booking transaction rolls back, no permanent evidence association may remain. The verified temporary object remains retryable while its context/intent is valid. Cleanup must use the DELETING reservation protocol and exact object version; it must not race a successful claim or bypass Legal Hold.

## 7. Booking creation use cases

### 7.1 Open Trip
Canonical endpoint: `POST /public/bookings`.

Pre-transaction:
1. Validate idempotency key and request shape.
2. Resolve active context from the protected cookie; verify exact Departure target and participant count.
3. Validate current public-bookable product/Departure/package/Meeting Point/add-ons and all immutable price inputs.
4. Validate Booker and all participant fields; calculate age server-side.
5. Verify all participant KTP uploads are CLEAN, correctly bound, and claimable.
6. Validate selected payment plan and compute monetary values using currency-safe decimal/minor-unit rules.
7. Confirm a published, effective refund-policy snapshot exists before paid production checkout; if absent, block production checkout rather than inventing policy.

Transaction:
- Lock resources in the canonical lock order in the frozen SG-001 design.
- Revalidate capacity, Departure/product state, price snapshot inputs, context state, idempotency, and evidence claimability after locks.
- Create Booking as `PENDING_PAYMENT`, Booker snapshot/attestation, exactly one BookingParticipant per submitted participant, restricted evidence claims, immutable product/package/Meeting Point/itinerary/price/terms/refund-policy snapshots, add-ons, CapacityAllocation/counter, one PaymentObligation, BookingStatusHistory, AuditEvent, OutboxMessage, IdempotencyRecord, and one-time context completion.
- Do not create DepartureParticipantAttendance during checkout.
- Commit all database facts atomically.

### 7.2 Private Trip Offer acceptance
Canonical endpoint: `POST /public/private-trip-offers/{offerCode}/accept`.

- Require verified Offer-recipient access and a checkout context bound to that exact Offer.
- Require the participant count to equal the immutable Offer count.
- Reuse the same participant validation, CLEAN KTP claim, attestation, pricing/payment-plan, and idempotency guarantees as Open Trip.
- Atomically validate Offer/Request/recipient/expiry, create or assign Departure, create Booking/participants/snapshots/GROUP capacity allocation/PaymentObligation, claim evidence, and transition Offer/Request.
- One accepted Offer per Request and one Booking per Offer. A failed transaction leaves no partial conversion.

### 7.3 Payment plan
- `FULL`: one payment of 100%.
- `DEPOSIT_AND_BALANCE`: one DP payment of at least 50% and less than 100%, then one final payment of the full remainder.
- Both Open Trip and Private Trip support both options.
- No third installment.
- Backend recalculates and validates all amounts; never trust client totals.
- DP remainder due H-3 as the current business baseline. Initial `FULL`/`DEPOSIT` payment-instruction deadline is 15 minutes from successful instruction issuance after Booking commit for both Open Trip and public Private Trip checkout; expired unpaid Booking releases held capacity. Late or ambiguous funds never auto-reactivate the Booking; they enter reconciliation.

### 7.4 Payment instruction expiry and late-payment reconciliation
- Start the 15-minute deadline only after the Booking transaction commits and the system successfully issues the payment instruction/reference. The server is authoritative; the browser countdown is display-only.
- Apply the same behavior to public Open Trip and public Private Trip Offer acceptance, regardless of trip format.
- Persist the initial `FULL`/`DEPOSIT` deadline in the existing `PaymentInstruction.valid_until` field and expose it as server-generated `validUntil` in the payment-instructions API response. Record the instruction only after successful issuance and calculate `valid_until` from the server-recorded issuance time; replacement instructions/payment-method selection must preserve the original checkout deadline and never reset it.
- This 15-minute rule does not apply to the later `BALANCE` instruction generated for the H-3 remainder. Its separate validity policy must not be inferred from the initial checkout rule.
- At expiry, under the canonical transaction lock order, transition Booking `PENDING_PAYMENT` → `EXPIRED`, active CapacityAllocation `ACTIVE` → `RELEASED`, and active PaymentInstruction `ACTIVE` → `REVOKED`; leave PaymentObligation status derived from recognized transactions. These are existing allowed schema states; do not introduce an unsupported `EXPIRED` PaymentInstruction status. Persist/outbox the transition atomically and make retries/callback races idempotent.
- A callback received after the deadline is not automatically a late payment: compare the authenticated provider transaction timestamp with persisted `valid_until`. A payment proven successful before deadline is not classified as late solely due to delayed webhook delivery; it enters reconciliation against current Booking/capacity state. If expiry has already released capacity, only an audited Admin recovery decision may proceed, after checking remaining capacity; never auto-reacquire capacity. A genuinely late or ambiguous payment also enters audited Admin reconciliation. Customer-submitted `transferredAt` and browser clocks are not authoritative provider evidence.
- Admin checks transaction reference, verified amount/currency, provider timestamp, Booking expiry, and current capacity. Any manual acceptance requires an explicit audited recovery operation; otherwise follow the approved refund procedure. Never oversell or automatically reacquire capacity.
- Align provider-side expiry to the same initial 15-minute deadline where supported. If a provider cannot honor it, backend expiry remains authoritative and post-deadline funds follow reconciliation. Do not reset the deadline when retrying/reissuing an instruction.
- On expiry the payment-instructions read returns `bookingStatus=EXPIRED` and no active instructions; the frontend follows this state rather than inventing a client-side expiry status.

## 8. Payment and Booking confirmation boundary

- Payment proof submission is not a recognized transaction and does not confirm Booking.
- Only accepted verification and recorded recognized payment facts may invoke the Booking confirmation use case.
- A verified selected DP stage (at least the agreed DP amount) or verified FULL stage triggers confirmation according to the frozen contract.
- The Booking confirmation use case updates Booking and invokes `Operations.RegisterDepartureParticipants` in the same PostgreSQL transaction through the SG-002 port.
- It creates exactly one ACTIVE/PENDING/PENDING attendance row per BookingParticipant. Booking must not write Operations tables directly.
- If the Operations port fails, the entire confirmation transaction rolls back. No confirmed Booking may exist without its attendance registration.
- Duplicate verification/confirmation is idempotent. A late, duplicate, underpaid, overpaid, or wrong-stage submission follows the documented exception path and cannot silently confirm Booking.

## 9. Data protection, authorization, and audit

- Encrypt NIK, KTP address, and health/allergy notes at application layer before persistence. Use a managed key/envelope-encryption design with versioned key identifiers; exact KMS/HSM provider and key custody remain infrastructure decisions, not assumptions in this document.
- Define authenticated decryption only inside narrowly scoped use cases. Do not return ciphertext, key identifiers, or full identity values in ordinary DTOs.
- Mask sensitive values by default. Full identity/evidence access requires separate permissions, resource scope, reason, step-up where specified, and immutable audit.
- Never place NIK, KTP image bytes, address, health notes, raw upload URLs, cookies, or secrets in logs, analytics, error messages, or ordinary AuditEvent metadata.
- Separate restricted-evidence search, metadata read, and binary read permissions.
- Apply Origin/CSRF protections, Secure/HttpOnly/SameSite cookie policy consistent with the API security contract, rate limits, request-size limits, and generic public errors that do not leak whether a participant or identity exists.
- Define retention, deletion, legal hold, backup encryption, and key rotation operational procedures before production use.

## 10. Failure, retry, and reconciliation

| Failure | Required outcome |
|---|---|
| Invalid participant or age | Reject before Booking transaction; no partial records |
| Wrong context/slot/upload binding | Reject; no evidence claim |
| Upload pending/rejected/error/expired | Block checkout; allow documented retry/new intent |
| Booking payment deadline reached without verified payment | Expire attempt, release held capacity once, and reject stale checkout retries |
| Provider callback arrives after Booking deadline | Verify authenticated provider timestamp; timely payment may be accepted idempotently, genuinely late/ambiguous payment goes to reconciliation and never auto-reactivates Booking |
| Duplicate idempotency key, same payload | Return the original logical result |
| Same key, different payload | Deterministic conflict |
| Capacity lost before commit | Roll back; no partial Booking/evidence claim |
| Storage/scanner unavailable | Fail closed; preserve retryable state where safe |
| DB transaction failure | Roll back all Booking facts; no attendance row |
| Operations registration failure on confirmation | Roll back Booking confirmation and attendance together |
| Cleanup vs claim race | Row reservation protocol chooses one winner; never delete claimed/legal-held object |
| Worker crash | Outbox retry and reconciliation; operations idempotent |

Required scheduled/reconciliation processes: expire abandoned contexts, revoke unused upload capabilities, clean expired unclaimed exact object versions, retry failed deletion, detect orphan objects/rows, reconcile scanner jobs, and reconcile outbox delivery. Each worker must be idempotent, observable, bounded, and auditable.

## 11. Observability and operational runbooks

Record correlation IDs, context/Booking references, safe state transitions, retry counts, and provider-neutral error codes. Never record participant PII or raw evidence identifiers in general telemetry.

Runbooks must cover: scanner outage, storage outage, stuck upload, context abuse, encryption-key unavailability/rotation, failed evidence deletion, outbox backlog, capacity conflict, payment verification retry, and Operations registration rollback. Define alert thresholds and on-call ownership before production.

## 12. Implementation sequence and Definition of Ready

1. Close NUN operational/business gates in §13.
2. Verify frozen schema/API/permission contracts against current `main`; do not alter them silently.
3. Provision and verify encryption/key-management, private Restricted Evidence storage, scanner, and deletion capability.
4. Implement context and participant-intake application services.
5. Implement Restricted Evidence adapter/worker lifecycle and claim/cleanup.
6. Implement Open Trip checkout transaction.
7. Implement Private Trip Offer acceptance using the same invariants.
8. Implement payment submission/verification integration. SG-002 confirmation/attendance port integration remains deferred and blocked until explicit SG-002 resumption.
9. Implement observability, reconciliation workers, and operational runbooks.
10. Complete all unit, PostgreSQL, adapter, API, security, concurrency, browser, and E2E tests before activation.

A runtime PR is Ready only when it references the exact API routes/DTOs, transaction/lock order, permission IDs, schema constraints, error codes, audit/outbox behavior, tests, and rollback behavior it implements.

## 13. NUN / product-owner gates — do not assume

| Gate | Current documentation status | Required closure |
|---|---|---|
| WNI-only tenant policy | NUN V1 is WNI-only; shared Core schema remains nationality-neutral and must not infer nationality from NIK/KTP | Enforce tenant policy; any additional manual check is an operational go-live item |
| Refund policy publication | Participant cancellation/refund policy remains open; operator cancellation outcome is defined | NUN supplies approved customer-facing policy/version before paid production checkout |
| Booking/payment expiry and late payment | 15-minute payment-instruction expiry and no-auto-reactivation reconciliation are confirmed; H-3 no-response treatment remains temporary | Implement server deadline, capacity release, provider timestamp reconciliation; final H-3 policy remains NUN-owned |
| DP balance due H-3 | H-3 confirmed. Temporary assumption: unpaid + no response = no-show/no refund; reachable participant outcome is pending NUN | Keep policy configurable; do not hard-code reachable-participant consequence before NUN approval |
| Destination SIMAKSI mapping | Gender code vocabulary is fixed | NUN confirms destination-specific permit form mapping and accepted booking-code format |
| Payment methods | Manual transfer/evidence verification baseline; provider methods are future integrations | NUN confirms launch methods and reconciliation responsibility |
| Sensitive-data retention | Technical controls specified; business/legal retention schedule not finalized | NUN approves retention duration, deletion triggers, and legal-hold owner |
| Booking access after checkout | API requires verified access context; exact customer-facing recovery/support journey must follow API contract | Confirm support procedure without introducing OTP or participant intake links |

These gates do not authorize inventing new schema fields or reopening closed decisions. Record closure in the living decision register through a separate approved change.

## 14. Acceptance evidence required before release

- Exact participant count and required-field validation, including age boundary and NIK leading zero preservation.
- Booker attestation server timestamp/version and tamper rejection.
- Context cookie, Origin/CSRF, rate-limit, expiry, slot-binding, and cross-context negative tests.
- CLEAN-only exact-object evidence claim, scanner provenance, MIME/checksum/size verification, and KTP_FRONT-only behavior.
- Encryption/decryption, masking, permission separation, reason/step-up, audit redaction, key rotation and recovery evidence.
- PostgreSQL transaction rollback, capacity race, idempotency, duplicate request, evidence claim/cleanup race, and lock-order tests.
- Open Trip and Private Trip Offer acceptance end-to-end.
- Payment stage/amount boundary, verification, duplicate/late submission tests. Atomic SG-002 confirmation/attendance rollback tests are deferred until SG-002 is explicitly resumed.
- Outbox/worker retry, reconciliation, retention/legal hold, and operational runbook exercises.
- No production-readiness claim until actual provider, target database, security, and operational evidence exists.

## 15. Related documents

- [SG-001 Design V1](./sg-001-booking-public-checkout-design.md)
- [Restricted Evidence and Checkout Upload Contract](./restricted-evidence-and-checkout-upload-contract.md)
- [Booking and Payment API Contract](../api/api-contracts-booking-payment-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Module Integration Contracts](./backend-module-integration-contracts.md)
- [Backend Testing Specification](./backend-testing-specification.md)
- [Client Decision Register](../business/client-decisions-and-open-items.md)
- [SG-001 / SG-008 Documentation and Test Traceability](./sg-001-sg-008-documentation-and-test-traceability.md)
