# Implementation Readiness Matrix V1

> **Current scope:** SG-003/SG-004 documentation closure was merged via PR #60 and schema scope closure via PR #61. SG-003 has no PRE_TRIP persistence or readiness gate; main DB CHECK restricts operational checklist templates to ON_TRIP/POST_TRIP. SG-004 is a simple Admin-maintained Departure roster; confirmation/availability remain offline and automated multi-role, overlap-buffer, and handoff engines are out of V1. See [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md).


> Status: blueprint/readiness assessment against main per 9 Desember 2026. Matrix ini adalah gate untuk memulai implementation PR, bukan klaim bahwa runtime sudah tersedia. Migration SG-003 scope constraint sudah merged melalui PR #61; PR #62–#73 hanya menyelaraskan dokumentasi dan tidak mengubah schema/runtime.

## 1. Baseline repository

| Area | Status main |
|---|---|
| NestJS API foundation | Ada |
| Health module | Runtime tersedia |
| Identity & Access | Identity runtime foundation and MFA security hardening are on main (PR #29; CI #181/#182 passed) |
| Prisma/PostgreSQL | 100 tables/models, 8 migrations, 876 scalar columns, 187 foreign keys (33 composite), 122 non-primary unique indexes (25 partial/expression), 48 operational indexes, 198 CHECK constraints, 53 triggers, dan catalog assertions tersedia |
| CMS runtime | Belum ada |
| Catalog/Product/Pricing runtime | Belum ada |
| Departure/Scheduling/Capacity runtime | Belum ada |
| Booking/Private Trip runtime | Belum ada |
| Payment/Refund runtime | Belum ada |
| Operations/Crew runtime | Belum ada |
| Finance runtime | Belum ada |
| Outbox/Notification workers | Belum ada |
| Production deployment | Belum ada |

Current CI validates dependency install, Prisma validation/client generation, PostgreSQL 18.7 migration deployment/catalog assertions, lint, typecheck, tests, and build. CI green does not imply production readiness.

## 2. Module readiness matrix

| Module | Design/API/use-case docs | Schema foundation | Runtime on main | Readiness / blocker |
|---|---|---|---|---|
| API / Health | Complete baseline contract | N/A | Health runtime exists | Foundation available; production hardening remains |
| Identity / Access | Security spec and permission matrix complete | Schema + MFA replay/challenge/recovery/rate-limit migrations are on main | Partial | PARTIAL: MFA security foundation implemented on main and PostgreSQL CI passed; remaining identity workflows and production hardening include full browser E2E, broader session revocation, secret provisioning, and key restore/rotation drills |
| CMS | Runtime specification, fixed template registry contract, use cases, API, authorization, traceability, integration and testing blueprint | Page/revision/site config/media/navigation/FAQ/gallery models, MediaAsset purpose, and MediaAssetUploadIntent now exist in main via PR #46 | SG-008 implementation | DESIGN + DOCUMENTATION COMPLETE; DATABASE IMPLEMENTED (SG-008 design PR #44, schema/enforcement PR #46; CI #47846784125 passed): main enforces CMS_CONTENT, purpose/visibility matrix, immutable purpose, MediaAssetUploadIntent, fail-closed backfill, all eight DB association guards, financial source binding, and purpose-aware publication checks. Runtime, frontend, and test-traceability specifications plus provider-neutral storage/scanner/CDN/KMS/monitoring direction are complete and cross-linked (closure review on main baseline `24aaf90`). Runtime is still NOT implemented and remains gated by populated-target DB/object-store preflight, vendor selection, staging capability proof, and provider/scanner adapters. NUN retention durations and Legal Hold authority remain a production-activation gate. |
| Catalog / Product | Blueprint, traceability, API contracts complete | TravelProduct/revision/destination/category/relations exist; ProductMedia/TravelProductRevisionMedia exist | SG-008 implementation | DESIGN CLOSED; DATABASE IMPLEMENTED: CATALOG_CONTENT ownership, Catalog-scoped API/permissions, purpose guard, and publication gate are frozen in SG-008 PR #44 and database enforcement is merged via PR #46. Catalog media list/upload/attach runtime remains blocked until target data preflight and storage/scanner adapter pass. Versioned TravelProduct contentSnapshot field registry remains required. |
| Pricing | Package/A-B-C, inclusions, Meeting Point, add-on API contracts complete | PricePackage/package inclusion/MeetingPoint price/add-on models exist | None | PARTIAL: Meeting Point adjustment sign and application basis remain NUN decisions; non-zero adjustment cannot be silently interpreted |
| Scheduling / Capacity | Lifecycle, transaction, API and tests documented | Departure/capacity/itinerary/mapping models exist | None | PARTIAL: core schedule/capacity can be built after pricing; the participant manifest is derived from confirmed Booking and CapacityAllocation schema gap. SG-003 has no PRE_TRIP persistence; SG-004 needs only a minimal Departure crew roster model |
| Booking / Private Trip | Use cases, transaction, API, integration and tests documented | Main includes SG-001 participant fields, Booker attestation, checkout context/slot/upload models and migration (PR #40); runtime not implemented | None | ENGINEERING DESIGN + IMPLEMENTATION DOCUMENTATION COMPLETE; RUNTIME NOT IMPLEMENTED: participant field mapping, Booker-level group attestation, context/slot/upload models, typed/composite ownership, aggregate Booking-level DP SQL range, schema, and canonical API amendment are documented/merged. One PaymentObligation covers the total Booking; no participant-level payment allocation/status exists. Runtime, frontend, and test-traceability specifications are cross-linked (PRs #50–#55). The 15-minute initial `FULL`/`DEPOSIT` payment-instruction expiry is now aligned across Booking/Payment API §4.1–4.2, runtime spec, frontend spec, and traceability; it uses `validUntil`, existing schema states, server authority, and late-payment reconciliation. Runtime gates remain checkout services, encryption/age service, Restricted Evidence storage/scanner, JPEG/PNG validation, and SG-002 Operations port. HEIC remains disabled unless explicitly enabled after capability proof. WNI-only remains NUN tenant policy while Core schema stays nationality-neutral; participant cancellation/refund policy and final H-3 consequence for reachable participants remain NUN gates. No participant self-confirmation, guardian flow, customer account, OTP, or participant intake link. |
| Payment / Refund | Payment stage, verification, cancellation/refund API and lock order documented | Obligation/submission/verification/transaction/refund/payout models plus SG-008 proof-purpose/upload-intent schema and claim guards exist | None | DESIGN COMPLETE / SCHEMA IMPLEMENTED: FULL 100% or one aggregate Booking-level DP payment at the fixed 50%, 60%, or 70% choice, followed by one final payment of the entire remainder; all Open Trip/Private Trip support DP. No participant-level payment allocation/status exists; Booking `CONFIRMED` may coexist with PaymentObligation `PARTIALLY_PAID`. SG-001 payment-stage CHECK is merged via PR #40. SG-008 PAYMENT_PROOF/REFUND_PROOF purpose isolation, exact Booking/RefundPayoutAttempt binding, one-time claims, and restricted evidence guards are merged via PR #46. Payment calculation/verification services, proof upload/storage/scanner runtime, and service-level boundary/concurrency tests remain required before runtime release. |
| Operations | Manifest, TripExecution, ON_TRIP/POST_TRIP checklist, participant manifest and Departure History contracts documented | TripExecution/checklist/history models exist; no DeparturePreparation or attendance persistence is required in V1; checklist templates constrained to ON_TRIP/POST_TRIP | SG-002 | SG-003 documentation complete; no PRE_TRIP persistence. SG-002 attendance design and its remaining NUN policy gates are documented separately; attendance persistence and Operations runtime are not implemented. |
| Crew | CrewProfile and minimal Departure crew roster contract documented | CrewProfile/CrewAssignment exist; proposed DepartureCrewRosterEntry is not yet migrated | SG-004 | SG-004 documentation complete via PR #60. Admin records simple roster entries per Departure with editable role labels and optional notes; confirmation/availability remain offline. No role catalogue, overlap/buffer automation, or TripExecution handoff. Runtime, roster migration/API, and Admin UI are not implemented. CrewProfile remains separate from User identity. |
| Finance | Finance-lite API, ownership and traceability documented | Expense/category/adjustment/reconciliation models plus SG-008 EXPENSE_ATTACHMENT purpose and MediaAssetUploadIntent binding exist | None | PARTIAL: SG-008 database attachment purpose, exact Expense binding, and one-time claim enforcement are merged via PR #46; upload/attachment storage and scanner runtime remain unimplemented. Implement operational records only; report metric definitions and formal accounting policy must remain explicit. |
| Outbox / Notification | Integration contracts, API and worker tests documented | OutboxMessage/NotificationTemplate/Delivery/Attempt models exist | None | PARTIAL: worker/adapter implementation possible after source domain events; provider/sender/consent configuration remains open |
| Audit / Evidence / Retention | Audit/security API and retention contract documented | AuditEvent/LegalHold/RestrictedEvidence/DataRetention models exist | Audit writer foundation only | PARTIAL: Restricted Evidence storage, Legal Hold workflow, retention worker and deletion propagation required |
| Production operations | Deployment, secrets, backup, observability, runbooks documented | N/A | Not deployed | BLOCKED: provider choices, RPO/RTO/SLO, backups/restore drill, secrets, monitoring, incident ownership |

## 3. Documentation closure and implementation readiness

SG-001 and SG-008 documentation/schema closure are complete; their runtime remains unimplemented. SG-003/SG-004 documentation closure was merged via PR #60. SG-003 has no PRE_TRIP workflow; SG-004 has a simple roster contract but no roster migration/runtime. SG-002 attendance design exists, but its attendance table is not present in the current schema and Operations runtime is not implemented. Documentation closure does not itself authorize implementation.

Design work must close in dependency-aware order. The approved discussion sequence and detailed per-gap workplan are maintained in [Schema Gap Design Closure — Master Workplan V1](./schema-gap-design-closure-workplan.md):

1. **SG-001 — Booking/checkout:** engineering design, Prisma/SQL baseline, and controlled 15-minute initial payment-instruction API amendment are merged/documented. Runtime checkout, encryption/age services, storage/scanner adapters, JPEG/PNG upload validation, refund policy, and SG-002 port integration remain implementation/release gates. WNI-only is a NUN tenant policy; Core schema must remain nationality-neutral. The initial `FULL`/`DEPOSIT` instruction deadline is 15 minutes; later H-3 `BALANCE` instruction validity is not defined by that rule. Do not implement until runtime/provider/security readiness gates are met.
2. **SG-008 — CMS/Media boundary:** design and database enforcement are closed/merged via PRs #44 and #46. Next: run target DB/storage preflight, verify provider/scanner adapters, then implement domain-scoped upload/complete/claim/read/delivery and cleanup workers. RestrictedEvidence remains separate.
3. **SG-003/SG-004 — documentation closed:** controlled amendment PR #60 is merged; this audit validates downstream documents and aligns the physical checklist scope constraint.
4. **SG-002 — Operations attendance:** design package and remaining NUN decisions are recorded; schema and runtime are not implemented.
5. Complete whole-repository consistency/readiness review before any runtime implementation sequence is authorized.

SG-005 durable rate limiting and SG-006 MFA challenge expiry-index decision are already resolved on main through PR #29; they are not part of the remaining documentation scope.

SG-005 durable rate limiting is implemented on main via PR #29 with PostgreSQL-backed buckets and a passing multi-client integration test. SG-006 is resolved by removing the unused challenge expiry index; CI #181/#182 catalog assertions pass.

## 4. Definition of Ready per implementation PR

Every implementation PR must:
- Reference one or more Use Case IDs.
- Implement only its bounded module responsibilities; no cross-module table writes.
- Update API contract/OpenAPI (when introduced), authorization matrix, data traceability, integration contract, transaction spec and testing spec where relevant.
- Include Prisma migration/catalog assertion when schema changes.
- Include unit tests and PostgreSQL integration/concurrency tests for database invariants.
- Include positive and negative authorization tests.
- Include AuditEvent/outbox behavior where required.
- Include no unresolved business policy encoded as a default.
- Pass CI; update main docs in the same PR.
- State implemented vs still pending; do not mark design-only endpoints as runtime.

## 5. Business decisions that remain open

These are not reasons to block unrelated technical foundations, but no implementation may invent their policy outcome:

- Meeting Point adjustment sign and application basis (per participant/per Booking).
- NUN assignment of Restricted Evidence search/metadata/file-read permissions to staff roles based on operational responsibilities; technical permission boundaries are defined by ZiroCraft.
- Under/overpayment operational resolution.
- Customer-requested cancellation eligibility, DP treatment, refund amount and refund SLA start.
- Capacity release after participant cancellation.
- Exact cancellation reason categories and force majeure details.
- Final data retention durations by category/legal basis and disclosure process; category-based configurable retention mechanism is accepted as engineering baseline.
- Payment provider integration details for QRIS, Virtual Account, and e-Wallet; the customer journey must remain on the NUN website and must not depend on a separate payment link or external hosted-checkout redirect. Manual proof submission/reconciliation remains supported.
- Follow the amended [SG-001 15-minute payment expiry API contract](../api/api-contracts-booking-payment-v1.md) for affected runtime work; complete the normal provider/security/readiness gates before implementation.

Technical services must expose flexible, validated structures and keep unresolved decisions behind explicit configuration/policy gates.

## 6. Explicit V1 exclusions

- Merchandise catalog/inventory/sales.
- Standalone equipment rental.
- Standalone transport/fleet rental or driver management.
- Standalone lodging inventory/reservation.
- Page builder/arbitrary page layout.
- CMS Article runtime/public API.
- Full General Ledger/ERP, formal revenue recognition, tax filing and accounting close.
- Multi-trip cart and multi-installment payment beyond FULL or one DP payment at 50%, 60%, or 70% followed by one final payment of the remaining balance.
- Public refund request form.
- Automatic refund/cancellation policy not approved by NUN.

## 7. Readiness rule

A module is Ready only when:
1. Its use cases, API contract, ownership, authorization, transaction boundaries and test evidence are explicit.
2. Required schema exists and is catalog-verified.
3. All upstream dependencies have stable contracts.
4. No blocking schema gap remains for its core workflow.
5. Any unresolved NUN decision is isolated and does not silently alter policy.
6. Implementation PR CI and main CI are green.

This matrix is the implementation source of truth for sequencing. Update it after every implementation PR merge.


Client decisions that must not be reopened: fixed DP choices of 50%, 60%, or 70% (not arbitrary percentages), FULL 100% remains available, all Open Trip/Private Trip support DP, H-3 balance deadline, required participant data, one real bootstrap Owner/no dummy accounts, and NUN-operator cancellation choice. See [Client Decision Register](../business/client-decisions-and-open-items.md).
