# Repository-wide Documentation Audit — 9 December 2026

> Baseline: `main` commit `2ee37c94e207c5618dbf7518da3edbf0bf3af6b3` (PR #74). Scope: every tracked Markdown documentation file in the repository root and `docs/`. Inventory: 78 files across 150 repository files. This audit changes documentation only; it does not change Prisma schema, migrations, application runtime, frontend code, or production data.

## 1. Audit objectives

Each file was inspected for:
- Agreement with confirmed NUN ADVENTURE V1 business decisions and current product scope.
- Agreement with current Prisma schema/migrations on `main`, while keeping schema proposal and runtime implementation status distinct.
- Consistency of API, domain ownership, authorization, transaction, test, and readiness contracts.
- Correct treatment of SG-001, SG-002, SG-003, SG-004, SG-005, SG-006, and SG-008.
- Obsolete designs accidentally presented as active requirements.
- Cross-document contradictions and stale decision questions.

Historical documents are preserved. A historical proposal remains useful as decision history but is not an active implementation authority. Current controlling documents are identified by their subject and cross-references; old source documents are not deleted.

## 2. Findings and corrections

### 2.1 Booking payment selection

The product decision is now fixed:
- `FULL`: 100% in one payment.
- `DEPOSIT_AND_BALANCE`: the Booker selects exactly 50%, 60%, or 70% of the aggregate Booking total.
- Backend accepts only `depositPercentage = 50 | 60 | 70` and calculates `depositAmount` from the trusted total.
- Arbitrary DP amounts and other percentages are not accepted.
- One final BALANCE payment settles the entire remainder by H-3. No third installment and no participant-level payment allocation/status.

The existing SQL CHECK remains a broad database integrity guard (deposit amount >= 50% and < 100%). It is not the customer-facing allowlist. The API/application contract is stricter and validates the three approved choices. No schema migration or new percentage column is authorized by this documentation decision; the stored amount remains the calculated `deposit_amount`.

### 2.2 SG-002 boundary

The four formerly listed attendance scenarios—late arrival, walk-in/on-site sales, cancellation after check-in, and finalization with zero active participants—are NUN operating SOPs. They are not Core schema/API design decisions and must not be encoded as tenant-neutral defaults.

SG-002 remains unimplemented. Its existing design is a proposal requiring ZiroCraft engineering review across:
- minimal attendance record and state model;
- event timestamp, actor, correction/version and audit semantics;
- authorization and privacy;
- immutable Departure History mapping and post-finalization correction;
- Booking confirmation integration, idempotency, ownership constraints, and transaction/lock order;
- API, tests, data dictionary, DDL, and readiness alignment.

No SG-002 migration, endpoint, or runtime implementation is included in this audit.

### 2.3 Historical SG-003 / SG-004 proposals

The earlier PRE_TRIP preparation/readiness design and planned/actual crew automation remain historical/superseded. The current V1 scope remains:
- SG-003: existing CMS package editorial content plus offline NUN coordination; no PRE_TRIP checklist/readiness/evidence/approval/READY gate.
- SG-004: simple Admin-maintained Departure crew roster; no crew confirmation lifecycle, role catalogue, overlap/buffer engine, or TripExecution handoff.

These historical files are retained rather than deleted. The controlled operational simplification amendment and current minimal roster specification remain the current authorities.

### 2.4 Implementation truth

Schema/design completion is not runtime completion. No changes in this audit claim that Booking, Payment, Operations attendance, CMS, media providers, or other business runtime modules are implemented or deployed.

## 3. Files updated in this audit

The following 29 existing documents were aligned with the confirmed DP selection and/or SG-002 Core-versus-SOP boundary:

- `docs/api/api-contracts-booking-payment-v1.md`
- `docs/api/api-contracts-v1.md`
- `docs/architecture/backend-system-architecture.md`
- `docs/architecture/prisma-schema-implementation-status.md`
- `docs/audits/departure-trip-execution-lifecycle-audit.md`
- `docs/business/business-workflows.md`
- `docs/business/client-decisions-and-open-items.md`
- `docs/business/nun-schema-gap-decision-brief.md`
- `docs/domain/ddl-readiness-and-open-decisions.md`
- `docs/domain/domain-model-and-data-ownership.md`
- `docs/domain/postgresql-data-dictionary.md`
- `docs/domain/postgresql-ddl-design.md`
- `docs/domain/postgresql-logical-schema.md`
- `docs/domain/status-lifecycle-catalog.md`
- `docs/domain/transaction-and-state-boundaries.md`
- `docs/domain/transaction-specifications.md`
- `docs/implementation/backend-module-implementation-blueprint.md`
- `docs/implementation/backend-testing-specification.md`
- `docs/implementation/backend-use-case-catalog.md`
- `docs/implementation/implementation-readiness-matrix.md`
- `docs/implementation/schema-gap-design-closure-workplan.md`
- `docs/implementation/schema-gap-resolution-blueprint.md`
- `docs/implementation/sg-001-booking-public-checkout-design.md`
- `docs/implementation/sg-001-runtime-implementation-specification.md`
- `docs/implementation/sg-001-sg-008-documentation-and-test-traceability.md`
- `docs/implementation/sg-001-sg-008-documentation-closure-plan.md`
- `docs/implementation/sg-001-sg-008-frontend-integration-specification.md`
- `docs/implementation/sg-002-departure-participant-attendance-design.md`
- `docs/product/v1-feature-scope.md`

## 4. File-by-file review register

### Repository root (1)
- `README.md` — reviewed; project identity, technology baseline, and implementation truth retained.

### Documentation index (1)
- `docs/README.md` — reviewed; updated to link this audit record.

### API (6)
- `docs/api/api-and-integration-requirements.md` — reviewed; requirements and implementation caveats retained.
- `docs/api/api-contracts-booking-payment-v1.md` — updated; fixed DP allowlist, calculated amount, and Booking aggregate contract.
- `docs/api/api-contracts-cms-catalog-scheduling-v1.md` — reviewed; current CMS/Catalog/Scheduling boundaries retained.
- `docs/api/api-contracts-operations-finance-outbox-v1.md` — reviewed; Operations/Finance/Outbox contract checked against SG-003/SG-004 scope.
- `docs/api/api-contracts-v1.md` — updated; checkout request/response and payment summary aligned.
- `docs/api/authentication-and-authorization.md` — reviewed; current Identity/Access implementation and production gates retained.

### Architecture (6)
- `docs/architecture/backend-system-architecture.md` — updated; DP choices aligned.
- `docs/architecture/deployment-and-data-isolation.md` — reviewed; per-client isolation and provider decisions retained.
- `docs/architecture/engineering-quality-strategy.md` — reviewed; CI/testing status retained.
- `docs/architecture/prisma-schema-implementation-status.md` — updated; payment policy and current schema/runtime distinction aligned.
- `docs/architecture/public-admin-finance-architecture.md` — reviewed; Finance remains an Admin Dashboard domain module.
- `docs/architecture/technology-selection.md` — reviewed; selected stack baseline retained.

### Audits (6)
- `docs/audits/README.md` — reviewed; audit index retained.
- `docs/audits/cms-publication-versioning-media-audit.md` — reviewed; current publication/media invariants retained.
- `docs/audits/departure-trip-execution-lifecycle-audit.md` — updated; SG-002 system fields separated from NUN SOP.
- `docs/audits/finance-outbox-reconciliation-audit.md` — reviewed; aggregate Booking payment and Finance boundary retained.
- `docs/audits/identity-access-audit-trail.md` — reviewed; identity, historical data, and audit separation retained.
- `docs/audits/private-trip-request-offer-lifecycle-audit.md` — reviewed; Offer/Booking lifecycle retained.

### Business (3)
- `docs/business/business-workflows.md` — updated; fixed DP selection and payment flow aligned.
- `docs/business/client-decisions-and-open-items.md` — updated; DP choice closed and SG-002 SOP questions removed from Core decision gates.
- `docs/business/nun-schema-gap-decision-brief.md` — updated; SG-002 engineering review separated from NUN SOP.

### Domain and database (17)
- `docs/domain/README.md` — reviewed; domain index retained.
- `docs/domain/cms-publication-versioning-media-audit.md` — reviewed; current CMS/media invariants retained.
- `docs/domain/ddl-readiness-and-open-decisions.md` — updated; fixed DP choice and remaining business gates aligned.
- `docs/domain/domain-model-and-data-ownership.md` — updated; DP selection decision aligned.
- `docs/domain/finance-outbox-cross-domain-integrity-audit.md` — reviewed; Payment/Finance ownership retained.
- `docs/domain/identity-access-audit-trail-audit.md` — reviewed; historical identity and audit boundaries retained.
- `docs/domain/meeting-point-and-package-variation-schema-review.md` — reviewed; explicitly historical review retained.
- `docs/domain/postgresql-data-dictionary.md` — updated; DP policy and stored amount distinction aligned.
- `docs/domain/postgresql-ddl-design.md` — updated; application allowlist distinguished from broad DB CHECK.
- `docs/domain/postgresql-logical-schema.md` — updated; fixed DP choices and DB invariant distinguished.
- `docs/domain/refund-cancellation-schema-review.md` — reviewed; explicitly historical review retained.
- `docs/domain/schema-ddl-audit.md` — reviewed; current schema gaps and implemented migrations retained.
- `docs/domain/schema-integrity-review.md` — reviewed; explicitly historical review retained.
- `docs/domain/schema-review.md` — reviewed; current schema review retained.
- `docs/domain/status-lifecycle-catalog.md` — updated; Booking confirmation and payment-stage semantics aligned.
- `docs/domain/transaction-and-state-boundaries.md` — updated; DP choice and transaction semantics aligned.
- `docs/domain/transaction-specifications.md` — updated; DP choice and Booking confirmation trigger aligned.

### Implementation specifications (34)
- `docs/implementation/README.md` — reviewed; implementation index and historical links retained.
- `docs/implementation/backend-authorization-matrix.md` — reviewed; permission proposals checked against SG-002 and current roster scope.
- `docs/implementation/backend-data-traceability.md` — reviewed; traceability and proposed schema gaps retained.
- `docs/implementation/backend-module-implementation-blueprint.md` — updated; payment validation contract aligned.
- `docs/implementation/backend-module-integration-contracts.md` — reviewed; Booking-to-Operations port boundary retained.
- `docs/implementation/backend-testing-specification.md` — updated; payment allowlist tests and referential integrity test wording aligned.
- `docs/implementation/backend-use-case-catalog.md` — updated; payment obligation use case aligned.
- `docs/implementation/cms-runtime-implementation-specification.md` — reviewed; CMS runtime remains a specification, not an implemented module.
- `docs/implementation/identity-security-implementation-specification.md` — reviewed; implemented security foundation and remaining gates retained.
- `docs/implementation/implementation-readiness-matrix.md` — updated; DP and readiness status aligned.
- `docs/implementation/operational-readiness-specification.md` — reviewed; deployment/provider gates retained.
- `docs/implementation/operational-simplification-and-cms-package-content-change-proposal.md` — reviewed; historical proposal label retained.
- `docs/implementation/restricted-evidence-and-checkout-upload-contract.md` — reviewed; SG-001 evidence binding and implementation status retained.
- `docs/implementation/schema-gap-design-closure-workplan.md` — updated; SG-002 Core contract review and NUN SOP boundary aligned.
- `docs/implementation/schema-gap-resolution-blueprint.md` — updated; SG-002 integrity boundary and DP confirmation semantics aligned.
- `docs/implementation/sg-001-15-minute-payment-expiry-contract-change-proposal.md` — reviewed; controlled expiry amendment retained.
- `docs/implementation/sg-001-booking-public-checkout-design.md` — updated; fixed DP selection aligned.
- `docs/implementation/sg-001-runtime-implementation-specification.md` — updated; fixed DP selection aligned.
- `docs/implementation/sg-001-sg-008-documentation-and-test-traceability.md` — updated; payment allowlist test traceability aligned.
- `docs/implementation/sg-001-sg-008-documentation-closure-plan.md` — updated; fixed DP selection aligned.
- `docs/implementation/sg-001-sg-008-documentation-closure-review.md` — reviewed; explicitly historical review retained.
- `docs/implementation/sg-001-sg-008-frontend-integration-specification.md` — updated; frontend DP selector contract aligned.
- `docs/implementation/sg-002-departure-participant-attendance-design.md` — updated; Core contract review separated from NUN SOP; still proposal only.
- `docs/implementation/sg-003-departure-preparation-design.md` — reviewed; historical/superseded label retained.
- `docs/implementation/sg-003-documentation-closure-review.md` — reviewed; historical/superseded label retained.
- `docs/implementation/sg-003-frontend-integration-specification.md` — reviewed; historical/superseded label retained.
- `docs/implementation/sg-003-sg-004-operational-simplification-amendment.md` — reviewed; current V1 operational simplification authority retained.
- `docs/implementation/sg-004-documentation-closure-review.md` — reviewed; historical/superseded label retained.
- `docs/implementation/sg-004-frontend-integration-specification.md` — reviewed; historical/superseded label retained.
- `docs/implementation/sg-004-minimal-departure-crew-roster-specification.md` — reviewed; current simple roster proposal retained.
- `docs/implementation/sg-004-planned-crew-assignment-design.md` — reviewed; historical/superseded label retained.
- `docs/implementation/sg-008-cms-media-purpose-isolation-design.md` — reviewed; schema/runtime boundary retained.
- `docs/implementation/sg-008-media-runtime-implementation-specification.md` — reviewed; provider-neutral runtime contract retained.
- `docs/implementation/sg-008-runtime-implementation-plan.md` — reviewed; provider/staging gates retained.

### Product, research, and website (4)
- `docs/product/product-vision-and-requirements.md` — reviewed; brand-neutral Core and NUN V1 product scope retained.
- `docs/product/v1-feature-scope.md` — updated; fixed DP choices aligned.
- `docs/reference-research/tiga-dewa-adventure-analysis.md` — reviewed; external product observations remain reference research, not NUN policy.
- `docs/website/public-website-information-architecture.md` — reviewed; public website structure retained.

## 5. Explicit implementation boundary

This audit is documentation-only. It does not authorize or perform SG-002 schema changes, migrations, API/runtime implementation, frontend implementation, provider integration, or production deployment. SG-002 discussion must close its Core contract review before any implementation is started.
