# Schema Gap Design Closure — Master Workplan V1

> **Status per 9 December 2026:** SG-001, SG-008, SG-003, and SG-004 documentation packages are closed on main. SG-001 and SG-008 database changes are merged; SG-003 has no PRE_TRIP persistence and PR #61 merged the fail-closed constraint limiting execution checklist templates to ON_TRIP/POST_TRIP. SG-004's simple Departure crew roster remains a proposed schema/runtime capability. SG-002 attendance has a separate design package and an unimplemented schema/runtime capability. No business-domain runtime implementation or production deployment is claimed.

## 1. Purpose and authority

This workplan tracks dependency-aware documentation and schema design closure. It does not authorize runtime implementation. Main is the source of truth; the Client Decision Register owns NUN business decisions, while domain/API/schema/implementation documents own technical contracts.

Every gap must be traceable across business rules and ownership; lifecycle; data model and constraints; API/use-case and authorization; transaction/locking/idempotency; privacy/security/audit/retention; failure/recovery and migration safety; and acceptance tests/readiness.

## 2. Current workstream status

| Workstream | Documentation | Database/schema | Runtime | Remaining gates |
|---|---|---|---|---|
| SG-001 Booking / public checkout | Complete; controlled 15-minute initial payment-instruction amendment merged via PR #55 | Participant checkout schema merged via PR #40 | Not implemented | Checkout services, encryption/age validation, Restricted Evidence storage/scanner, provider capability, remaining NUN policy gates, SG-002 Operations port |
| SG-008 CMS Media purpose isolation | Complete via closure review | Five-purpose MediaAsset isolation, upload intents, association guards, publication/claim protections merged via PR #46 | Not implemented | Populated target DB/storage preflight, provider/scanner/CDN/KMS selection, staging proof, media workers, retention/legal-hold policy |
| SG-003 PRE_TRIP | Complete via controlled amendment PR #60 | No preparation/readiness tables. Execution-only checklist scope CHECK limiting templates to ON_TRIP/POST_TRIP merged via PR #61 | Not implemented | Documentation/schema scope closure complete; no NUN policy gate remains for the removed workflow |
| SG-004 Departure crew roster | Complete via controlled amendment PR #60 and minimal roster specification | Proposed departure_crew_roster_entries; migration not yet created | Not implemented | Physical schema review, roster migration, API/runtime/frontend and history snapshot implementation when implementation is authorized; NUN role labels remain editable text |
| SG-002 Attendance | Design package exists; remaining Core contract review items are recorded separately | DepartureParticipantAttendance not yet migrated | Not implemented | Attendance schema, API integration, and Operations runtime remain unimplemented |

## 3. SG-003 / SG-004 current authority

### SG-003 — no PRE_TRIP subsystem

- Participant packing/equipment guidance is editorial content in the existing CMS package-content capability.
- Participant and internal crew coordination remains offline through NUN's own WhatsApp/phone process.
- No DeparturePreparation, PRE_TRIP checklist CRUD, readiness state, evidence center, approval workflow, or TripExecution READY gate exists in V1.
- OperationalChecklist templates are limited to ON_TRIP and POST_TRIP; ChecklistRecord remains execution-bound.
- KTP, health, and identity data remain in the private Restricted Evidence flow and must not be sent through WhatsApp or CMS Media.

### SG-004 — simple Departure crew roster

- Admin records the current roster per Departure using an existing active CrewProfile, editable free-text role_label, and optional operational note.
- Admin confirms crew availability and coordinates replacements offline.
- No CrewRole catalogue, crew self-service, confirmation state, multi-role validation, overlap/buffer engine, planned/actual lifecycle, or automatic TripExecution handoff.
- Departure History snapshots display name and role label; private phone is not copied.
- Existing CrewAssignment remains an independent execution-bound fact. It is not the Departure roster.

## 4. SG-002 — Departure Participant Attendance

SG-002 is a technical proposal, not an implementation authorization. The remaining review is a ZiroCraft Core contract review, not a set of NUN business-policy questions.

Core contract review:
1. Confirm the minimal attendance record and whether one row per BookingParticipant/Departure is sufficient.
2. Reconcile whether registration, attendance, and actual-departure state axes are all required or whether a smaller generic attendance mechanism is more appropriate.
3. Define timestamp/actor capture, correction reason/version, audit semantics, and authorization scope.
4. Define immutable Departure History mapping and post-finalization correction behavior.
5. Verify composite ownership FKs, uniqueness, idempotency, transaction/lock order, and Booking confirmation integration.
6. Align API, authorization, traceability, data dictionary, DDL, tests, and readiness documents.

Late arrival, walk-in/on-site sales, cancellation after check-in, and zero-participant finalization are NUN operating SOPs. They are explicitly outside the Core design contract and must not be encoded as tenant-neutral policy defaults.

Confirmed Booking/payment rules are not open questions: Booking becomes CONFIRMED after an aggregate Booking-level DP payment selected at 50%, 60%, or 70%, or FULL (100%), is verified. No participant-level payment allocation/status is tracked. Attendance registration is specified to be atomic with that transition, never during initial PENDING_PAYMENT checkout.

## 5. Cross-workstream invariants

- ZiroCraft Core remains brand-neutral; NUN-only rules such as WNI eligibility remain tenant/business policy.
- Public checkout has no customer account, OTP, participant intake link, or individual participant confirmation.
- Restricted Evidence is separate from MediaAsset and never becomes public CMS media.
- Finance consumes Booking/Payment facts; it does not mutate their source lifecycles.
- Departure History is immutable and does not copy participant NIK, KTP, health notes, or private crew contact details.
- TripExecution represents actual execution, not pre-trip planning.
- Current Departure crew roster and execution-bound CrewAssignment are separate facts.
- No runtime implementation or production readiness is inferred from documentation/schema CI.

## 6. Readiness and implementation release

Before runtime work is authorized, reconcile current Prisma schema and migrations; logical schema, DDL, and data dictionary; API/use-case/authorization/data traceability; lifecycle and transaction/locking; privacy/security and operational readiness; PostgreSQL migration/catalog/behavior tests; unit/integration/negative authorization/concurrency/E2E acceptance criteria; remaining NUN decisions and production environment gates.

A green CI validates only the checks actually run. It does not prove provider integration, populated production data safety, runtime domain completeness, or production readiness.

## 7. Primary sources

- [Client Decision Register](../business/client-decisions-and-open-items.md)
- [Schema Gap Resolution Blueprint](./schema-gap-resolution-blueprint.md)
- [Implementation Readiness Matrix](./implementation-readiness-matrix.md)
- [SG-001 Booking and Public Checkout](./sg-001-booking-public-checkout-design.md)
- [SG-002 Departure Participant Attendance](./sg-002-departure-participant-attendance-design.md)
- [SG-003/SG-004 Controlled Operational Simplification](./sg-003-sg-004-operational-simplification-amendment.md)
- [SG-004 Minimal Departure Crew Roster](./sg-004-minimal-departure-crew-roster-specification.md)
- [SG-008 CMS Media Purpose Isolation](./sg-008-cms-media-purpose-isolation-design.md)
- [PostgreSQL Logical Schema](../domain/postgresql-logical-schema.md)
- [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md)
- [PostgreSQL DDL Design](../domain/postgresql-ddl-design.md)
- [Transaction Specifications](../domain/transaction-specifications.md)
