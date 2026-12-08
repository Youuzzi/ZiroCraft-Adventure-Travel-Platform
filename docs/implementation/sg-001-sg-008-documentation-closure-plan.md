# SG-001 / SG-008 Documentation Closure Plan V1

> Status: **SG-001 AND SG-008 DOCUMENTATION COMPLETE — DOCUMENTATION ONLY.** SG-001's controlled 15-minute initial payment-instruction expiry amendment is applied to Booking/Payment API Contract §4.1–4.2 and reconciled with runtime/frontend/traceability specifications. SG-008's design, schema enforcement, runtime/frontend/testing specifications, engineering baseline, and cross-document review are closed. Neither status authorizes runtime implementation, provider provisioning, database migration, E2E execution, or production activation. **SG-002 remains ON HOLD; closure of this documentation plan or the repository-wide audit does not resume or authorize SG-002.**

## 1. Purpose and authority

This plan is the closure checklist for the documentation phase. It must be read together with:

- [Client Decision Register](../business/client-decisions-and-open-items.md) — business decisions and decision ownership.
- [SG-001 / SG-008 Documentation and Test Traceability](./sg-001-sg-008-documentation-and-test-traceability.md) — canonical documents, scenario IDs, and test layers.
- [SG-001 Runtime Implementation Specification](./sg-001-runtime-implementation-specification.md).
- [SG-001 15-Minute Payment Expiry API Amendment Record](./sg-001-15-minute-payment-expiry-contract-change-proposal.md) — controlled amendment record; exact API semantics are now in the canonical Booking/Payment API contract.
- [SG-008 Media Runtime Implementation Specification](./sg-008-media-runtime-implementation-specification.md).
- [SG-008 Runtime Implementation Plan](./sg-008-runtime-implementation-plan.md).
- [Implementation Readiness Matrix](./implementation-readiness-matrix.md).

Frozen design, API, authorization, module integration, transaction, and testing contracts remain authoritative. This plan must not silently amend them. A real conflict requires a separate evidence-backed change proposal and approval.

## 2. Closure vocabulary

| Status | Meaning |
|---|---|
| DOCUMENTED | Requirement, owner, source, downstream impact, and closure evidence are explicit. |
| PENDING NUN | Requires NUN business/operational decision or sign-off. ZiroCraft must not invent the policy. |
| ENGINEERING | ZiroCraft owns the technical choice or capability verification. It is not a client questionnaire item. |
| ENVIRONMENT GATE | Requires access to an actual populated database, object store, staging environment, or production-like provider. It cannot be truthfully completed by editing documentation alone. |
| CLOSED | Evidence has been recorded in the living decision register and relevant documents are consistent. |

A gate may be fully documented while its business approval, engineering selection, or environment execution remains pending. Never describe a documented gate as operationally completed.

## 3. SG-001 — Booking and Public Checkout

### 3.1 Confirmed decisions — do not reopen

- Anonymous customer checkout; no customer account, login, OTP, participant intake link, or individual participant confirmation.
- Booker enters every participant's required data in one checkout and gives one versioned Booker-level attestation.
- WNI-only V1, minimum age 17 at checkout, KTP front only; NIK/KTP alone is not proof of nationality.
- Open Trip and Private Trip both support FULL (100%) or one DP payment (at least 50% and below 100%) followed by one final balance payment.
- Balance due H-3; verified selected DP/FULL stage confirms Booking. Atomic SG-002 attendance registration remains the future target integration but is deferred while SG-002 is ON HOLD; do not implement it until explicitly resumed.
- QRIS, Virtual Account, and e-Wallet are required method categories in the product baseline; manual proof submission/reconciliation remains supported.
- Operator cancellation outcome already defined in the client register. Do not confuse it with participant-requested cancellation.

### 3.2 Remaining NUN decisions and sign-offs

| ID | Decision / evidence required | Owner | Downstream documents / behavior | Closure evidence |
|---|---|---|---|---|
| SG001-NUN-01 | Confirm any operational WNI eligibility handling needed for NUN V1; WNI-only is a tenant/business policy and must not become a shared Core schema constraint. Do not treat NIK/KTP as automatic nationality proof. | NUN (operational detail); ZiroCraft (tenant-policy enforcement) | Checkout policy/configuration and Admin SOP | Tenant policy documented; any additional manual verification remains an operational go-live item, not a schema rule |
| SG001-NUN-02 | Approve participant-requested cancellation policy: eligibility windows, DP treatment, refund amount/percentage, admin deductions, accepted reasons, illness/accident, replacement participant, and reschedule. | NUN | Cancellation/refund use cases, policy snapshot, customer disclosure, Admin workflow | Versioned customer-facing policy approved |
| SG001-NUN-03 | Approve the policy publication/version rule before paid production checkout. The current engineering recommendation is to block paid production checkout if no applicable approved policy snapshot exists. | NUN (policy); ZiroCraft (enforcement) | Checkout terms, Booking snapshot, release gate | Published policy version and explicit applicability/effective date |
| SG001-NUN-04 | **CLOSED for initial payment instruction:** 15-minute expiry from successful Booking creation/payment-instruction issuance; expired Booking releases held capacity. Late funds do not auto-reactivate; Admin reconciliation checks provider transaction timing and remaining capacity. | Product owner decision (7 Dec 2026); ZiroCraft implements | Booking/payment state transitions, capacity, exception handling, notifications | Runtime spec/tests implement deadline, expiry, capacity release, and late-payment reconciliation; provider timestamp semantics verified per adapter |
| SG001-NUN-05 | H-3 remains confirmed. Temporary assumption: if balance remains unpaid and participant gives no response, treat as no-show with no refund; if participant communicates, consequence remains undecided pending NUN. | NUN (final policy); ZiroCraft (configurable enforcement) | Payment reminders, overdue workflow, cancellation/exception operations | Final NUN-approved rule and reminder/escalation SOP before policy is finalized; do not hard-code unresolved reachable-participant outcome |
| SG001-NUN-06 | Confirm destination-specific SIMAKSI/permit field mapping, accepted official booking-code format, and any additional destination-required evidence. | NUN | Destination configuration, participant intake validation, Admin checklist | Per-destination mapping/requirements matrix |
| SG001-NUN-07 | Confirm launch priority/availability for QRIS, Virtual Account, and e-Wallet, plus the staff responsibility for manual reconciliation. The required product method categories remain the confirmed baseline; provider choice and integration are ZiroCraft engineering work. | NUN (launch operations); ZiroCraft (provider/integration) | Payment UI, reconciliation SOP, provider rollout | Launch-method matrix and named reconciliation responsibility |
| SG001-NUN-08 | Approve the customer support/recovery procedure for lost checkout access, interrupted submission, and payment-status questions without introducing customer accounts, OTP, or participant intake links. | NUN (operational channel); ZiroCraft (safe mechanism) | Checkout recovery, support SOP, API access context | Approved support procedure and tested recovery contract |
| SG001-NUN-09 | Approve final statutory/operational retention durations, disclosure requirements, and legal-hold authority. ZiroCraft's category-based configurable retention mechanism is accepted as the engineering baseline. | NUN (durations/legal basis); ZiroCraft (mechanism) | SG-001 privacy, Restricted Evidence, retention worker, backup deletion | Approved category-by-category schedule and named legal-hold authority before production activation |
| SG001-NUN-10 | Assign real staff roles/personnel for Restricted Evidence metadata search and file-read permissions; access remains least-privilege and requires the technical controls already specified. | NUN | Authorization assignment, Admin SOP, onboarding | Named role-to-duty assignment approved; no broad default access |

### 3.3 ZiroCraft engineering closure

| ID | Engineering work to document/verify | Status / closure evidence |
|---|---|---|
| SG001-ENG-01 | Application-layer encryption for NIK, KTP address, and health/allergy notes; managed key/envelope design, key versioning, rotation, recovery, and restore. | Architecture and adapter contract documented; concrete KMS/HSM selection and key-custody proof are engineering/provider gates. |
| SG001-ENG-02 | Server-side age calculation, input normalization, NIK string handling, and fail-closed validation. | Runtime and test specifications exist; implementation tests are deferred until coding. |
| SG001-ENG-03 | Restricted Evidence storage, exact-object verification, malware scanning, claim/cleanup race, Legal Hold, and audited read authorization. | Contract exists; provider/scanner capability manifest and runtime adapters remain pending. |
| SG001-ENG-04 | Future Booking confirmation → SG-002 Operations registration in the same PostgreSQL transaction. | **ON HOLD:** SG-002 design/API/DDL readiness and explicit product-owner resumption are prerequisites; do not implement the port or use a workaround before then. |
| SG001-ENG-05 | Payment-provider integration must preserve first-party NUN website journey and must not assume hosted checkout or external redirect. | Provider-neutral boundary documented; provider selection and actual method availability require evidence. |
| SG001-ENG-06 | Reconcile the confirmed 15-minute initial payment-instruction deadline with Booking/Payment API Contract §4.1–4.2 and expose server-generated instruction validity to checkout clients. | CLOSED by the controlled amendment in this change: canonical `validUntil`, existing persisted deadline/status semantics, browser display-only behavior, H-3 BALANCE exclusion, and late-payment reconciliation are documented. Affected runtime work remains gated by the normal implementation/provider/security readiness criteria, not by an unresolved documentation conflict. |

### 3.4 Runtime and production gates for unresolved NUN decisions

The following decisions are intentionally still owned by NUN. Their unresolved status does not permit ZiroCraft to invent a policy or silently enable an affected workflow:

| Decision | Safe behavior until NUN approval | Activation gate |
|---|---|---|
| SG001-NUN-01 — WNI operational eligibility procedure | Keep WNI-only as tenant policy; never treat NIK/KTP as proof of nationality or invent a manual verification process. | NUN must approve any additional operational verification procedure before it is used at checkout. |
| SG001-NUN-02/03 — participant cancellation/refund and published policy | Do not invent participant cancellation outcomes, deductions, refund percentages, or policy wording. Preserve policy version/snapshot boundaries. | Paid production checkout and customer-facing cancellation/refund activation require the applicable NUN-approved policy and effective version. |
| SG001-NUN-05 — H-3 overdue consequence | Keep the no-response assumption temporary; do not hard-code an outcome for a participant who remains reachable or communicates. | Automated final consequence for reachable participants remains disabled until NUN approval; route the case to controlled Admin review. |
| SG001-NUN-06 — destination/SIMAKSI mapping | Do not invent destination-specific fields, code formats, or evidence requirements. | Enable destination-specific validation only after its mapping/requirements are approved. |
| SG001-NUN-07 — launch payment methods and reconciliation ownership | Keep QRIS, Virtual Account, and e-Wallet as required product categories; never display or claim a method is available without a verified provider configuration. | Each launch method requires provider capability evidence and named NUN reconciliation responsibility. |
| SG001-NUN-08 — checkout recovery/support | Do not add customer accounts, OTP, participant links, or an unapproved recovery credential as a workaround. | Production support recovery must follow an approved NUN channel and a tested safe recovery contract. |
| SG001-NUN-09 / SG008-NUN-01 — retention and Legal Hold | Keep category/purpose-based retention configurable; do not invent durations or execute destructive retention schedules without approved policy. | Production retention activation requires the approved schedule, legal basis, exceptions, and named Legal Hold authority. |
| SG001-NUN-10 — Restricted Evidence staff access | Keep metadata/file permissions least-privilege; do not grant broad/default staff file access. | Staff role-to-duty assignment must be approved before corresponding search/read grants are activated. |

These are explicit policy/activation gates, not implied approvals. The 15-minute initial expiry business decision and its API semantics are documented in the amended canonical contract; remaining NUN decisions do not block documentation closure because safe interim behavior and affected activation gates are explicit.

## 4. SG-008 — CMS Media Purpose Isolation

### 4.1 Confirmed technical baseline — do not reopen

- Canonical purposes: `CMS_CONTENT`, `CATALOG_CONTENT`, `PAYMENT_PROOF`, `REFUND_PROOF`, and `EXPENSE_ATTACHMENT`.
- `OPERATIONAL_PRIVATE` remains excluded until a real Operations/Crew association exists; `PUBLIC_CONTENT` is superseded.
- KTP/Restricted Evidence is a separate encrypted subsystem and must never be represented as MediaAsset.
- Purpose is assigned by the server and immutable; visibility is purpose-scoped.
- Storage/scanner calls happen outside PostgreSQL transactions, with outbox/retry boundaries.
- Public delivery is limited to eligible CLEAN, PUBLIC, currently published/revision-bound CMS/Catalog assets. Financial proof/attachments remain private.
- File limits, verification, immutable object version, scanner provenance, claim guards, cleanup, and fail-closed behavior are specified in the frozen design/runtime specification.

### 4.2 ZiroCraft engineering decisions and capability proof

| ID | Decision / evidence required | Owner | Closure evidence |
|---|---|---|---|
| SG008-ENG-01 | Select object storage supporting private quarantine, exact immutable version/generation reads/deletes, scoped one-object write-only upload, private-by-default policy, and lifecycle controls. | ZiroCraft | Provider comparison/decision record and tested capability manifest |
| SG008-ENG-02 | Select malware scanner supporting authenticated submission/result provenance, exact immutable object version scanning, fail-closed timeout, bounded retry, and auditable engine/version. | ZiroCraft | Scanner decision record and adapter contract/behavior evidence |
| SG008-ENG-03 | Select public delivery/CDN strategy with private origin access, approved public variants, cache invalidation/purge, and no direct access to private financial assets. | ZiroCraft | Delivery architecture and tested cache/security behavior |
| SG008-ENG-04 | Select encryption/key-management service and define credential/secret custody, rotation, backup/restore, and incident procedures for Restricted Evidence and private media. | ZiroCraft | Key-management decision and operational runbook |
| SG008-ENG-05 | Define monitoring ownership, SLO/alert thresholds, worker retry/dead-letter handling, incident escalation, and provider outage runbooks. | ZiroCraft | Operational ownership matrix and runbooks |

**Accepted engineering direction (7 Dec 2026):** provider-neutral ports; private, versioned object storage with exact-version operations and short-lived single-object write-only upload capabilities; authenticated malware-scanning worker with fail-closed behavior; CDN/public delivery only for approved public CMS/Catalog variants with private origin; managed KMS/envelope encryption; and structured monitoring/alerting for API, DB, storage, scanner, workers/queues, CDN, retention, and deletion failures. Actual vendors remain unselected until capability comparison and staging proof. Provider choice does not reopen frozen purpose/schema/API contracts.

### 4.3 NUN policy/operations decision

| ID | Decision / evidence required | Owner | Downstream behavior | Closure evidence |
|---|---|---|---|---|
| SG008-NUN-01 | Approve final statutory/operational retention durations, legal-hold authority, and exceptions by purpose. ZiroCraft's accepted recommendation is category/purpose-based configurable retention with deletion triggers, Legal Hold override, audited deletion, and backup-expiry propagation. Coordinate with SG001-NUN-09. | NUN (durations/legal basis); ZiroCraft (mechanism) | Retention worker, Legal Hold, cleanup, backup expiry, Admin policy | Approved category-by-category schedule and named legal-hold authority before production activation |

### 4.4 Environment gates — execute later against real environments

| ID | Required operation | Owner | Evidence required |
|---|---|---|---|
| SG008-ENV-01 | Run read-only SG-008 preflight SQL against every populated target database, not merely an empty CI database. | ZiroCraft / environment owner | Target inventory, read-only run output, blockers and disposition |
| SG008-ENV-02 | Inventory existing object storage and reconcile each object to rows/associations, versions, checksums, size, MIME, purpose, and legal hold. | ZiroCraft / environment owner | Versioned object-to-database manifest; unresolved objects quarantined |
| SG008-ENV-03 | Verify selected storage/scanner/CDN in a representative staging environment, including outage, retry, cache purge, exact-version delete, and restore. | ZiroCraft | Signed provider capability manifest and test report |
| SG008-ENV-04 | Verify credentials, private bucket/origin policy, backup/restore, monitoring, deletion retry, and rollback before production activation. | ZiroCraft / operations owner | Release evidence bundle and operational sign-off |

These environment checks are not satisfied by documentation or clean-database CI. They are release/activation gates and must be executed against the actual target environment.

## 5. Documentation consistency audit findings

The following distinctions must remain explicit across all documents:

1. **Business method requirement vs provider implementation:** QRIS, Virtual Account, and e-Wallet are product method categories in the client baseline. NUN confirms launch operations and reconciliation responsibility; ZiroCraft selects and integrates providers. Do not describe the required methods as optional future product scope.
2. **Policy vs mechanism:** NUN owns cancellation/refund, expiry consequences, eligibility procedure, retention durations, and operational role assignment. ZiroCraft owns validation, state enforcement, encryption, authorization mechanisms, storage, scanning, and audit.
3. **Documentation vs environment evidence:** clean PostgreSQL CI proves migration/preflight behavior only against that CI database. It does not prove populated target DB or object-store integrity.
4. **Documentation vs runtime:** scenario IDs and acceptance criteria are test plans, not executed test results. E2E execution remains deferred until the real runtime/frontend/integrations exist.
5. **Frozen sources:** this plan is living. Do not edit frozen SG designs, API contracts, authorization matrix, module integration contracts, transaction specs, or backend testing specification during ordinary implementation. A real conflict requires a separate evidence-backed controlled change proposal, owner approval, and an isolated PR. The SG-001 15-minute expiry amendment is the approved example of that process and is now applied to the canonical API contract.

## 6. Documentation-complete exit criteria

### Review verdict against the current main baseline

- **SG-008 — DOCUMENTATION COMPLETE:** frozen purpose-isolation design, merged database enforcement, provider-neutral runtime requirements, frontend integration, test traceability, accepted engineering direction, retention mechanism, explicit NUN retention gate, and later environment gates are documented and cross-linked. This verdict covers documentation only; populated-target preflight, object inventory, vendor selection, staging proof, runtime, and E2E remain pending.
- **SG-001 — DOCUMENTATION COMPLETE:** the controlled API amendment now aligns Booking/Payment API Contract §4.1–4.2 with the confirmed 15-minute initial `FULL`/`DEPOSIT` instruction deadline, server-generated `validUntil`, existing Booking/CapacityAllocation/PaymentInstruction state transitions, and late-payment reconciliation. Runtime, frontend, and traceability documents are reconciled. Remaining NUN decisions have explicit safe interim behavior and implementation/production activation gates; they are not silently assumed.

SG-001 or SG-008 may be marked **Documentation Complete** only when:

- Every implementation-relevant behavior has one authoritative source and is cross-linked.
- Frozen design, schema, API, authorization, module integration, transaction, runtime, frontend, operations, security, and test specifications agree.
- All business decisions needed to define the V1 behavior are either approved and recorded, or explicitly isolated behind a documented hard gate that prevents the affected workflow from being implemented/activated incorrectly.
- Every remaining engineering choice has a named ZiroCraft owner, required capability, and selection/verification point; no vendor is silently assumed.
- Every environment-dependent operation is classified as a later environment/release gate, not falsely reported as completed.
- Test scenarios have IDs, layers, expected outcomes, and evidence requirements; no test is marked passed without an actual run.
- All relative document links resolve, and the readiness/traceability matrices accurately distinguish documentation, schema, runtime, test execution, and production readiness.
- A final review records the exact main commit and explicit SG-specific closure verdict.

**Important:** Documentation Complete does not mean provider provisioned, target database preflight executed, E2E passed, runtime implemented, or production-ready. Those are separate milestones.

## 7. Recommended closure order

1. Reconcile wording and cross-links among the living SG-001/SG-008 documents without changing frozen sources.
2. Obtain NUN decisions only where required to finalize a business behavior. Other unresolved decisions may remain open for documentation closure only when owner, evidence, safe interim behavior, and the affected implementation/production gate are explicit as in §3.4 and §4.3.
3. Keep the accepted ZiroCraft provider-neutral engineering baseline documented. Vendor selection and staging capability proof are implementation/environment gates, not documentation prerequisites.
4. Keep SG008 environment preflight/inventory as explicit later environment gates.
5. Run a final documentation consistency/link audit and update the traceability checklist.
6. Declare each SG Documentation Complete only after its own exit criteria are met. Runtime implementation and E2E remain separate future stages.

## 8. Change log

- V1.3 — Applied the controlled SG-001 15-minute initial payment-instruction expiry API amendment, reconciled dependent runtime/frontend/traceability docs, and recorded SG-001 + SG-008 Documentation Complete. No runtime code, schema, or migration changed.
- V1.2 — Recorded SG-008 Documentation Complete and SG-001 controlled API change hold after cross-document review; mapped unresolved SG-001 NUN decisions to explicit safe interim behavior and activation gates.
- V1.1 — Recorded 15-minute payment-instruction expiry, late-payment reconciliation, temporary H-3 no-response assumption, WNI tenant-policy clarification, and accepted SG-008 engineering direction. Living documentation only; no frozen source or runtime code changed.
- V1 — Initial consolidated closure plan based on the verified `main` documentation baseline after PR #50. No frozen design or runtime code changed.
