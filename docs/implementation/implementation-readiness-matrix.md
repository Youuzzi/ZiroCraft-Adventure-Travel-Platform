# Implementation Readiness Matrix V1

> Status: blueprint/readiness assessment against main. Matrix ini adalah gate untuk memulai implementation PR, bukan klaim bahwa runtime sudah tersedia. Status diperbarui setiap module PR merged.

## 1. Baseline repository

| Area | Status main |
|---|---|
| NestJS API foundation | Ada |
| Health module | Runtime tersedia |
| Identity & Access | Identity runtime foundation and MFA security hardening are on main (PR #29; CI #181/#182 passed) |
| Prisma/PostgreSQL | 96 Prisma models, 5 migrations, constraints/indexes dan catalog assertions tersedia |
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
| CMS | Runtime specification, fixed template registry contract, use cases, API, authorization, traceability, integration and testing blueprint | Page/revision/site config/media/navigation/FAQ/gallery models and revision-pointer triggers exist; MediaAsset purpose missing | SG-008 | DESIGN HOLD: [SG-008 Design V1](./sg-008-cms-media-purpose-isolation-design.md) separates CMS_CONTENT from CATALOG_CONTENT and financial purposes. Immutable purpose, MediaAssetUploadIntent target binding, safe backfill/split manifest, all eight DB association guards, purpose-aware publication/delivery, one-time financial proof claims, and proof permissions must be implemented/tested before CMS/Catalog media runtime. Provider adapter stays behind provider-neutral port. CMS content-only design may proceed behind the media boundary. |
| Catalog / Product | Blueprint, traceability, API contracts complete | TravelProduct/revision/destination/category/relations exist; ProductMedia/TravelProductRevisionMedia exist | SG-008 for media runtime | Catalog domain design may proceed; CATALOG_CONTENT purpose, Catalog-scoped media API/permissions, and DB purpose guards must be delivered with SG-008 before Catalog media list/upload/attach runtime. Versioned TravelProduct contentSnapshot field registry remains required |
| Pricing | Package/A-B-C, inclusions, Meeting Point, add-on API contracts complete | PricePackage/package inclusion/MeetingPoint price/add-on models exist | None | PARTIAL: Meeting Point adjustment sign and application basis remain NUN decisions; non-zero adjustment cannot be silently interpreted |
| Scheduling / Capacity | Lifecycle, transaction, API and tests documented | Departure/capacity/itinerary/mapping models exist | None | PARTIAL: core schedule/capacity can be built after pricing; SG-002 attendance and SG-003/004 preparation/crew are separate schema blockers |
| Booking / Private Trip | Use cases, transaction, API, integration and tests documented | Existing Booking/participant/offer/snapshot/capacity models; SG-001 delta remains unapplied | None | DESIGN HOLD: SG-001 engineering design is documented in [SG-001 Design V1](./sg-001-booking-public-checkout-design.md). Technical contract covers participant field mapping, checkout context/slot/upload model, private storage/scanner, transaction/idempotency, failure/recovery and tests. Still blocked on four NUN semantic gates (meaning of region; gender vocabulary/source form; attestation for minors/absent participants; KTP front/back requirement), cross-document reconciliation (including canonical `/public/checkout/contexts` routes and Departure-first lock order), attestation payload/persistence for declared self-vs-guardian mode, DB-mediated KTP cleanup reservation with exact object-version handling and race tests, migration inventory, HEIC capability verification, SG-002 Booking-confirmation registration transaction reconciliation, and payment SQL constraint alignment (current migration still enforces exactly 50% DP). No schema/runtime implementation authorized. |
| Payment / Refund | Payment stage, verification, cancellation/refund API and lock order documented | Obligation/submission/verification/transaction/refund/payout models exist | None | DESIGN HOLD: FULL 100% or one DP payment of at least 50% and less than 100%, followed by one final payment of the remainder; all Open Trip/Private Trip support DP. Current SQL still enforces deposit_amount exactly 50%; migration/check/tests must be changed together before payment/Booking runtime can support the confirmed policy. Manual reconciliation is designed; do not implement payment runtime until design closure and readiness approval |
| Operations | Manifest, TripExecution, checklist, attendance/history API and tests documented | TripExecution/checklist/history models exist; no DeparturePreparation or operational attendance persistence | SG-002, SG-003, SG-004 | DESIGN HOLD: [SG-002 Design V1](./sg-002-departure-participant-attendance-design.md) separates registration, presence, and actual departure; attendance registers only on Booking CONFIRMED and finalized corrections create new history revisions. [SG-003 Design V1](./sg-003-departure-preparation-design.md) defines PRE_TRIP snapshots/readiness/execution lock. [SG-004 Design V1](./sg-004-planned-crew-assignment-design.md) defines planned/actual crew, role catalogue, source linkage, overlap triggers, and handoff. NUN gates: SG-002 Booking confirmation timing/late arrival/walk-ins/cancellation after check-in; SG-003 template applicability/mandatory readiness/evidence; SG-004 multiple roles/crew confirmation/overlap buffer/role vocabulary. API/authorization/traceability/DDL/tests and DB concurrency guards must be reconciled before implementation. |
| Crew | CrewProfile and planned/actual assignment contracts documented | CrewProfile/CrewAssignment exist; no planned assignment model | SG-004 | DESIGN HOLD: [SG-004 Design V1](./sg-004-planned-crew-assignment-design.md) defines DepartureCrewAssignment, CrewRole, actual source link/soft removal, overlap triggers, and execution handoff; four NUN role/availability/buffer gates remain. CrewProfile remains separate from User identity. |
| Finance | Finance-lite API, ownership and traceability documented | Expense/category/adjustment/reconciliation models exist | None | PARTIAL: implement operational records only; report metric definitions and formal accounting policy must remain explicit |
| Outbox / Notification | Integration contracts, API and worker tests documented | OutboxMessage/NotificationTemplate/Delivery/Attempt models exist | None | PARTIAL: worker/adapter implementation possible after source domain events; provider/sender/consent configuration remains open |
| Audit / Evidence / Retention | Audit/security API and retention contract documented | AuditEvent/LegalHold/RestrictedEvidence/DataRetention models exist | Audit writer foundation only | PARTIAL: Restricted Evidence storage, Legal Hold workflow, retention worker and deletion propagation required |
| Production operations | Deployment, secrets, backup, observability, runbooks documented | N/A | Not deployed | BLOCKED: provider choices, RPO/RTO/SLO, backups/restore drill, secrets, monitoring, incident ownership |

## 3. Design closure gate — implementation is on hold

**No implementation is authorized yet for SG-001, SG-008, SG-002, SG-003, or SG-004.** Do not create Prisma models/fields, SQL migrations, controllers, DTOs, workers, storage/scanner adapters, or production configuration for these gaps until their designs are complete, cross-document contracts agree, and the readiness review explicitly releases the hold.

Design work must close in dependency-aware order. The approved discussion sequence and detailed per-gap workplan are maintained in [Schema Gap Design Closure — Master Workplan V1](./schema-gap-design-closure-workplan.md):

1. **SG-001 — Booking/checkout:** use [SG-001 Design V1](./sg-001-booking-public-checkout-design.md) as the detailed engineering proposal; close the two NUN semantic gates, verify provider/HEIC capability, reconcile every API/DDL/data dictionary/authorization/test contract, and complete migration inventory before readiness approval.
2. **SG-008 — CMS/Media boundary:** inventory every MediaAsset association; finalize purpose ownership, safe backfill/provenance/conflict handling, immutability, DB association guards, scoped query/delivery and migration rollback strategy. RestrictedEvidence remains separate.
3. **SG-003 — PRE_TRIP preparation:** finalize template/version snapshots, required/optional item behavior, readiness/reopen rules, audit and TripExecution handoff.
4. **SG-004 — planned crew:** finalize role cardinality, overlap prevention, confirmation/cancellation lifecycle, actual execution assignment snapshot and history.
5. **SG-002 — Operations attendance:** finalize live attendance state transitions, correction authority, audit, eligibility and immutable departure-history snapshot mapping.
6. Reconcile API contracts, authorization matrix, data traceability, integration contracts, transaction specifications, test cases, DDL/logical schema, data dictionary, and readiness matrix against the approved designs.
7. Only after the design review is complete, derive the implementation sequence from the dependency graph and module readiness matrix. Do not treat folder order or this design checklist as permission to implement.

SG-005 durable rate limiting and SG-006 MFA challenge expiry-index decision are already resolved on main through PR #29; they are not part of this hold.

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
- Data retention durations by category/legal basis and disclosure process.
- Payment provider integration details for QRIS, Virtual Account, and e-Wallet; the customer journey must remain on the NUN website and must not depend on a separate payment link or external hosted-checkout redirect. Manual proof submission/reconciliation remains supported.

Technical services must expose flexible, validated structures and keep unresolved decisions behind explicit configuration/policy gates.

## 6. Explicit V1 exclusions

- Merchandise catalog/inventory/sales.
- Standalone equipment rental.
- Standalone transport/fleet rental or driver management.
- Standalone lodging inventory/reservation.
- Page builder/arbitrary page layout.
- CMS Article runtime/public API.
- Full General Ledger/ERP, formal revenue recognition, tax filing and accounting close.
- Multi-trip cart and multi-installment payment beyond FULL or one DP payment of at least 50% followed by one final payment of the remaining balance.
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


Client decisions that must not be reopened: minimum 50% DP (not fixed at exactly 50%), FULL 100% remains available, all Open Trip/Private Trip support DP, H-3 balance deadline, required participant data, one real bootstrap Owner/no dummy accounts, and NUN-operator cancellation choice. See [Client Decision Register](../business/client-decisions-and-open-items.md).
