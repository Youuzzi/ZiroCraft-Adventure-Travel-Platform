# SG-001 / SG-008 Documentation Closure Review

> Status: **HISTORICAL REVIEW SNAPSHOT**. The review-time statement in §5 that the 15-minute expiry discrepancy remained open was superseded by the controlled SG-001 API amendment merged through PR #55 and the repository-wide reconciliation in PR #61. Current API/runtime/frontend/traceability contracts on `main` are authoritative.  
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

All 19 original review files were present in the main repository tree and their relative Markdown links resolved: **0 broken relative links**. After the controlled amendment, all 10 touched canonical API/runtime/frontend/traceability/closure/readiness/index files were re-fetched from the amendment branch and checked against its full repository tree: all 10 were present and **0 broken relative links** were found.

PR #53 CI run #547, PR #54 CI run #549, and main push CI run #550 passed Prisma validation/client generation, PostgreSQL 18.7 migration/catalog assertions, SG-008 read-only preflight and purpose-behavior checks, lint, typecheck, tests, and build. These checks validate the repository code and clean CI database only; they do not establish populated customer database or object-storage readiness.

## 3. SG-001 — controlled API amendment complete

### Completed documentation
- Frozen SG-001 design and specialized Restricted Evidence contract are indexed.
- Schema/migration and Booking/Payment API baseline are present.
- Runtime implementation specification, frontend integration specification, and scenario-level test traceability are present.
- WNI-only V1 is recorded as NUN tenant policy; the shared Core schema remains nationality-neutral.
- Initial payment-instruction expiry is recorded as 15 minutes, with capacity release, authoritative server deadline, display-only browser countdown, and late-payment reconciliation.
- Unresolved NUN decisions have named owners, downstream impact, and explicit safe interim behavior/activation gates.

### Controlled amendment result
The controlled [Booking/Payment API Contract §4.1–4.2](../api/api-contracts-booking-payment-v1.md) amendment now records the 15-minute initial `FULL`/`DEPOSIT` instruction deadline, server-generated `validUntil`, the existing schema state transitions (`Booking.EXPIRED`, `CapacityAllocation.RELEASED`, `PaymentInstruction.REVOKED`), and late-payment reconciliation. The [amendment record](./sg-001-15-minute-payment-expiry-contract-change-proposal.md) documents the rationale and impact. Runtime/frontend/traceability specifications are reconciled to the canonical contract.

The amendment does not alter the H-3 `BALANCE` due schedule, define the later balance-instruction validity, or settle remaining NUN-owned cancellation/refund, reachable-participant H-3, destination mapping, launch provider operations, retention/legal-hold, or Restricted Evidence role-assignment decisions. Those remain explicit implementation/production gates. ZiroCraft must not invent these policies.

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

At the time of this original review, the 15-minute expiry discrepancy was tracked through a controlled proposal. That discrepancy was subsequently resolved by the approved amendment merged through PR #55: Booking/Payment API §4.1–4.2 is canonical, and dependent runtime/frontend/traceability documents were reconciled. This historical review is retained as an audit record, not as current implementation guidance.

## 6. Next actions

1. Preserve SG-001 and SG-008 Documentation Complete as documentation status; runtime implementation remains separate and has not started.
2. Use the amended Booking/Payment API contract and current runtime/frontend/traceability specifications on `main`; do not treat the old discrepancy note as open.
3. Obtain remaining NUN-owned policy decisions before activating their affected production workflows.
4. Keep runtime implementation, integration testing, browser E2E, and production readiness as later, distinct stages.
