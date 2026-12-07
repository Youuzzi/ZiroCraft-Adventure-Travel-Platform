# SG-001 / SG-008 Documentation Closure Review

> Review date: 7 December 2026  
> Original baseline: main commit `24aaf90a4a6dba75a2eef825ff913988666ce5d1` (PR #53 merge); controlled amendment baseline: this SG-001 API amendment PR.  
> Scope: documentation consistency and relative-link integrity only. No runtime, provider, populated target database, E2E, or production verification is claimed.

## 1. Executive verdict

| Workstream | Documentation verdict | Runtime verdict |
|---|---|---|
| SG-001 — Booking/Public Checkout | **DOCUMENTATION COMPLETE** | Not implemented |
| SG-008 — CMS Media Purpose Isolation | **DOCUMENTATION COMPLETE** | Not implemented |

These verdicts are intentionally separate. A documentation-complete status is not implementation-complete, E2E-passed, or production-ready.

## 2. Review evidence

The review checked 19 canonical files covering:
- SG-001 and SG-008 frozen design sources and specialized evidence contract.
- Runtime implementation specifications and SG-008 runtime plan.
- Booking/Payment and CMS/Catalog API contracts.
- Frontend integration and test traceability.
- Authorization, module integration, and backend testing specifications.
- Client decision register and implementation readiness matrix.
- Documentation indexes and the SG-001/SG-008 closure plan.

All 19 original review files were present in the main repository tree and their relative Markdown links resolved: **0 broken relative links**. The controlled amendment updates the canonical API, proposal/amendment record, SG-001 runtime/frontend specs, traceability, closure plan, readiness matrix, and indexes; the final PR audit will re-check all touched files against the branch tree.

PR #53 CI run #547 passed the repository workflow, including Prisma validation/client generation, PostgreSQL 18.7 migration/catalog assertions, SG-008 read-only preflight and purpose-behavior checks, lint, typecheck, tests, and build. These checks validate the repository code and clean CI database only; they do not establish populated customer database or object-storage readiness.

## 3. SG-001 — controlled API change hold

### Completed documentation
- Frozen SG-001 design and specialized Restricted Evidence contract are indexed.
- Schema/migration and Booking/Payment API baseline are present.
- Runtime implementation specification, frontend integration specification, and scenario-level test traceability are present.
- WNI-only V1 is recorded as NUN tenant policy; the shared Core schema remains nationality-neutral.
- Initial payment-instruction expiry is recorded as 15 minutes, with capacity release, authoritative server deadline, display-only browser countdown, and late-payment reconciliation.
- Unresolved NUN decisions have named owners, downstream impact, and explicit safe interim behavior/activation gates.

### Blocking discrepancy
The controlled [Booking/Payment API Contract §4.1–4.2](../api/api-contracts-booking-payment-v1.md) amendment now records the 15-minute initial `FULL`/`DEPOSIT` instruction deadline, server-generated `validUntil`, the existing schema state transitions (`Booking.EXPIRED`, `CapacityAllocation.RELEASED`, `PaymentInstruction.REVOKED`), and late-payment reconciliation. The [amendment record](./sg-001-15-minute-payment-expiry-contract-change-proposal.md) documents the rationale and impact. Runtime/frontend/traceability specifications are reconciled to the canonical contract.

The amendment does not alter the H-3 `BALANCE` due schedule, define the later balance-instruction validity, or settle remaining NUN-owned cancellation/refund, reachable-participant H-3, destination mapping, launch provider operations, retention/legal-hold, or Restricted Evidence role-assignment decisions. Those remain explicit implementation/production gates.

Other NUN-owned items remain explicitly gated, including participant cancellation/refund policy, final H-3 consequence for reachable participants, destination-specific SIMAKSI mapping, launch payment-method operations, checkout recovery procedure, retention schedule/Legal Hold authority, and Restricted Evidence staff role assignment. ZiroCraft must not invent these policies.

## 4. SG-008 — Documentation Complete

The SG-008 documentation pack is internally cross-linked and covers:
- Frozen purpose taxonomy and domain isolation.
- Merged Prisma/SQL enforcement, association guards, publication rules, and CI preflight behavior.
- Provider-neutral media runtime lifecycle, exact immutable object version verification, fail-closed scanning, claims, delivery, cleanup, retention, and recovery.
- Frontend integration behavior and SG-specific test IDs/layers/expected outcomes.
- Accepted ZiroCraft engineering direction for private versioned object storage, authenticated malware scanning, approved-public-variant CDN delivery, managed KMS/envelope encryption, and structured monitoring/alerting.
- NUN-owned retention durations, legal basis, exceptions, and Legal Hold authority as explicit production-activation gates.

The following remain later implementation/environment/release gates and do not invalidate documentation closure:
1. Read-only preflight against each populated target database.
2. Existing object-storage inventory and object-to-database reconciliation.
3. Vendor selection and representative staging capability proof for storage/scanner/CDN/KMS.
4. Provider adapters, runtime APIs/workers, frontend implementation, automated integration tests, and browser E2E.
5. Approved NUN retention schedule and named Legal Hold authority before production retention activation.

No production database migration, storage provisioning, runtime media API, or E2E execution is claimed.

## 5. Frozen-source integrity

No frozen SG-001/SG-008 design, API, authorization, module integration, transaction, or backend testing contract was modified by this review. The 15-minute expiry discrepancy remains visible and controlled through the separate proposal; it has not been silently reconciled.

## 6. Next actions

1. Keep SG-001 and SG-008 in Documentation Complete; runtime implementation remains a separate stage.
2. Before affected SG-001 runtime work, follow the amended API contract exactly and complete application/security/provider readiness gates.
3. Obtain the remaining NUN-owned policy decisions before activating their affected production workflows.
4. Keep runtime implementation, integration testing, browser E2E, and production readiness as later, distinct stages.
