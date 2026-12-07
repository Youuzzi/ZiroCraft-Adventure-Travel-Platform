# SG-003 / SG-004 — Controlled Operational Simplification Amendment V1

> Status: **Approved direction for documentation amendment; this document supersedes the earlier SG-003/SG-004 workflow designs where explicitly stated below.** Documentation-only. No Prisma model, SQL migration, API runtime, dashboard implementation, or production behavior is authorized by this amendment.

## 1. Purpose and change control

This amendment records the user's confirmed operating direction for NUN ADVENTURE and replaces unnecessary operational workflow complexity while preserving reusable, brand-neutral ZiroCraft Core boundaries.

- SG-003 is simplified to editorial participant guidance plus offline Admin coordination. The PRE_TRIP internal checklist/readiness aggregate is removed from V1 scope.
- SG-004 retains a minimal dashboard record of crew assignments per Departure. Crew contact, confirmation, availability decisions, and coordination remain offline through WhatsApp/phone.
- Existing SG-003/SG-004 V1 design documents remain historical baselines. This amendment is the controlling current decision where they conflict.
- This is not a runtime authorization. Schema/API/frontend/test implementation follows only after the overall documentation readiness review and explicit implementation stage.

## 2. SG-003 — PRE_TRIP operating model (supersedes checklist/readiness workflow)

### 2.1 Confirmed V1 flow

For an Open Trip or Private Trip Departure:

1. NUN maintains the trip package and participant-facing package information through the existing CMS package-content capability.
2. CMS presents participant packing/equipment guidance as ordinary editorial content, where NUN chooses to include it.
3. NUN may describe package-specific facilities or equipment included in the package (for example, a package may include a tent or cooking equipment). Participants bring other personal equipment unless the package description says otherwise.
4. Admin coordinates participants through a participant WhatsApp group for briefing and trip information.
5. Admin coordinates Leader, Guide, Porter, Driver, and any other NUN-selected crew through an internal WhatsApp group or direct contact.
6. Admin handles transport, equipment, food, and other operational arrangements using NUN's existing offline process.
7. The trip proceeds. Ordinary readiness coordination/evidence remains outside the Core system unless NUN later identifies a concrete need.

### 2.2 Explicit V1 exclusions

Do not build or require:
- DeparturePreparation or DeparturePreparationChecklistRecord aggregates;
- PRE_TRIP checklist template selection, snapshots, per-item completion, skip, reopen, or append workflows;
- READY state, readiness dashboard, mandatory readiness button, or readiness gate before TripExecution;
- PRE_TRIP photo/document evidence upload center or per-item evidence requirement;
- approval/reapproval, operational readiness sign-off, or evidence collection workflow;
- equipment inventory, equipment ownership/provider taxonomy, per-item equipment assignment, equipment checklist/fulfillment workflow, or automatic surcharge calculator.

The existing CMS package description/pricing capability is not a new feature and must not be duplicated or expanded by this amendment. NUN authors package descriptions, prices, inclusions, and participant guidance using the already documented CMS content fields. Backend stores and serves that content; frontend presents it clearly.

### 2.3 Data and privacy boundaries

- Participant KTP and other Restricted Evidence continue to be collected through the SG-001 booking flow and stored in the private Restricted Evidence subsystem.
- KTP, NIK, health/allergy details, and other sensitive participant information must not be posted in participant or crew WhatsApp groups.
- CMS Media/MediaAsset is not a substitute for Restricted Evidence.
- No new PRE_TRIP evidence storage or media purpose is introduced.
- SG-002 attendance and SG-004 crew assignment remain separate workstreams; this amendment does not change booking-to-attendance registration.

### 2.4 SG-003 downstream contract consequences

The following earlier SG-003 contracts are retired for V1 and must not be implemented:
- API routes under `/admin/operations/departures/{departureId}/preparation`;
- `operations.preparation.read` and `operations.preparation.manage` permissions;
- `DeparturePreparation` and `DeparturePreparationChecklistRecord` tables/models and related lifecycle states;
- PRE_TRIP-specific template/item snapshot, hashing, lock-order, READY/reopen, cancellation, and history-snapshot logic;
- mandatory or conditional Preparation READY checks in TripExecution start;
- scenarios `SG003-PREP-001..019` as executable acceptance requirements.

Keep `OperationalChecklist` / `ChecklistRecord` only for their remaining ON_TRIP/POST_TRIP use cases as defined by the current Operations contract. Do not create PRE_TRIP ChecklistRecord rows as a workaround.

## 3. SG-004 — minimal Departure crew assignment

### 3.1 Confirmed operating model

The Admin Dashboard retains a simple **Crew Assignment** section on each Departure. Admin records which CrewProfile is assigned and the role they will perform. The system is an administrative record, not a crew coordination or workforce automation platform.

NUN continues to:
- contact crew by WhatsApp or phone;
- confirm willingness and availability offline;
- decide role allocation and resolve multiple-role situations operationally;
- arrange replacements and communicate changes directly;
- decide any practical buffer between trips manually.

### 3.2 Minimal V1 capabilities

The eventual dashboard workflow should support:
- viewing the crew assignments recorded for a Departure;
- adding an existing CrewProfile to a Departure with a role label;
- editing the assigned CrewProfile or role label;
- removing an assignment from the current Departure roster;
- showing the current crew roster in the Departure detail.

The assignment record is not a confirmation workflow. Do not introduce PLANNED/CONFIRMED/ACTUALIZED/ WITHDRAWN/CANCELLED/SUPERSEDED states, crew self-acceptance, crew notifications, or a required offline-confirmation checkbox in V1.

Role vocabulary must remain operationally understandable and editable. Until NUN confirms its actual role list, do not freeze an exhaustive CrewRole catalogue or make any role mandatory. Role examples such as Leader, Guide, Porter, Driver, Cook, Sweeper, and Medic are examples only, not a confirmed NUN roster.

### 3.3 Explicit V1 exclusions

Do not build:
- crew login, crew self-service portal, invitation/acceptance links, or crew-facing dashboard;
- automated availability or scheduling engine;
- multi-role validation engine or rule that one person can only hold one role;
- automated crew buffer calculation or cross-Departure overlap trigger/locking;
- planned-to-actual atomic handoff at TripExecution start;
- unresolved planned-row blocking of TripExecution start;
- replacement state machine, approval workflow, or automated notifications;
- mandatory crew confirmation state.

Admin remains responsible for checking availability and handling conflicts manually.

### 3.4 Data ownership and boundaries

- CrewProfile remains a professional profile and is not a User/login identity.
- Crew assignment data is owned by Operations and scoped to a Departure.
- Crew private phone remains protected by existing crew PII authorization; ordinary roster reads must not expose private phone.
- Crew assignment notes must not contain participant KTP/NIK, health data, credentials, or unnecessary sensitive personal data.
- Existing execution-bound CrewAssignment records, if retained for actual execution facts, remain distinct from the simple Departure roster. Do not silently repurpose their current schema or imply automatic copying from the Departure roster.
- Departure History should preserve the crew roster snapshot applicable to the finalized Departure, with role labels and crew display-name snapshots, without private phone data.

### 3.5 SG-004 downstream contract consequences

The earlier SG-004 lifecycle and automation contracts are retired for V1:
- no CrewRole immutable-code catalogue requirement;
- no DepartureCrewAssignment PLANNED/CONFIRMED/etc. lifecycle;
- no confirm/withdraw/cancel/replace command endpoints;
- no cross-Departure overlap trigger, buffer policy, or CrewProfile row-lock protocol;
- no unresolved PLANNED-row execution-start gate;
- no automatic planned-to-actual handoff or ACTUALIZED source link;
- no 23-scenario acceptance suite as currently written.

The minimal roster API, proposed logical record, privacy, history snapshot, and acceptance criteria are specified in [SG-004 Minimal Departure Crew Roster Specification](./sg-004-minimal-departure-crew-roster-specification.md). Physical schema details remain subject to the normal PostgreSQL design review; do not reintroduce the retired lifecycle/overlap/handoff machinery.

## 4. Cross-workstream impact map

| Contract area | SG-003 change | SG-004 change |
|---|---|---|
| Operations API | Remove preparation routes and conditional READY gate | Replace planned lifecycle routes with minimal roster CRUD; remove handoff and unresolved-plan gate |
| Authorization | Retire preparation read/manage permissions | Retain scoped crew roster read/manage; remove assignment lifecycle/actual-manage permissions if no longer used elsewhere |
| PostgreSQL schema | Do not add preparation tables or ChecklistItem.is_active solely for PRE_TRIP | Do not add planned lifecycle/role catalogue/overlap columns or triggers solely for retired workflow; define minimal Departure roster persistence separately |
| Transaction/locking | Remove preparation snapshot/readiness lock protocol | Remove planned/actual crew overlap and handoff lock protocol; retain ordinary transactional roster writes |
| Lifecycle catalog | Remove proposed Preparation states | Remove planned assignment and CrewRole state machines |
| Frontend | No Preparation tab/checklist/readiness UI | Simple Crew Assignment section on Departure detail |
| Testing | Retire SG003-PREP-001..019; test that execution start has no PRE_TRIP readiness dependency | Replace SG004-CREW-001..023 with minimal roster CRUD, scope/privacy, audit, and history snapshot tests |
| History | No Preparation readiness snapshot | Snapshot Departure crew roster and role labels; no private phone |
| Documentation readiness | Mark SG-003 simplified/closed at documentation level after cross-doc reconciliation | Mark SG-004 simplified/closed at documentation level after minimal roster contract is specified |

## 5. Required reconciliation before documentation closure

The following files contain earlier SG-003/SG-004 contracts and must be reconciled to this amendment or explicitly marked as historical/superseded:

- `docs/api/api-contracts-operations-finance-outbox-v1.md`
- `docs/implementation/backend-authorization-matrix.md`
- `docs/domain/transaction-specifications.md`
- `docs/domain/postgresql-data-dictionary.md`
- `docs/domain/postgresql-logical-schema.md`
- `docs/domain/status-lifecycle-catalog.md`
- `docs/implementation/backend-testing-specification.md`
- `docs/implementation/backend-data-traceability.md`
- `docs/implementation/backend-module-integration-contracts.md`
- `docs/implementation/implementation-readiness-matrix.md`
- `docs/implementation/operational-readiness-specification.md`
- `docs/implementation/schema-gap-resolution-blueprint.md`
- `docs/implementation/sg-003-departure-preparation-design.md`
- `docs/implementation/sg-003-frontend-integration-specification.md`
- `docs/implementation/sg-003-documentation-closure-review.md`
- `docs/implementation/sg-004-planned-crew-assignment-design.md`
- `docs/implementation/sg-004-minimal-departure-crew-roster-specification.md`
- `docs/implementation/sg-004-frontend-integration-specification.md`
- `docs/implementation/sg-004-documentation-closure-review.md`
- `docs/implementation/sg-001-sg-008-documentation-and-test-traceability.md`

A reference-only mention of existing CMS package descriptions is not a new CMS contract and must not create duplicate CMS requirements.

## 6. Remaining NUN confirmations (do not invent)

1. Confirm the exact crew role labels NUN uses in practice. Until then, role labels remain editable and no exhaustive catalogue is fixed.
2. Confirm any additional fields NUN needs on a simple crew assignment beyond CrewProfile, role label, and optional operational note.
3. Confirm any legal/retention requirements that apply to crew profile data through the separate privacy decision process.

These confirmations must not reintroduce automated multi-role or buffer engines.

## 7. Completion and implementation boundary

Documentation closure requires all cross-references to agree with this amendment, old acceptance scenarios to be retired or replaced, and no remaining statement to imply mandatory PRE_TRIP readiness or automated crew handoff.

This amendment does not authorize implementation. Runtime work, database migrations, Admin UI, API execution, integration tests, browser E2E, and production deployment remain not started until the overall documentation audit and explicit implementation stage are complete.
