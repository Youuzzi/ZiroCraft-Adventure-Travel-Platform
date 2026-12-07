# Operational Simplification and CMS Package Content — Controlled Change Proposal

> Status: **PROPOSAL RECORDED FROM PRODUCT-DESIGN DISCUSSION — NOT YET INCORPORATED INTO FROZEN CANONICAL CONTRACTS.** This document records the agreed direction for a controlled cross-document review. It does not authorize runtime implementation, schema migration, or production activation. NUN client sign-off remains distinct from the ZiroCraft product-design direction recorded here.

## 1. Purpose

The SG-003 and SG-004 documentation packages describe more operational workflow and automation than the latest NUN-oriented discussion considers necessary for V1. This proposal records a simpler operating model and the corresponding CMS content boundary so that canonical documents can be reconciled deliberately rather than silently overwritten.

The governing principle is to support NUN's actual operating practices. The platform should not require a checklist, evidence upload, approval, validation engine, or structured equipment-management process when NUN can reasonably coordinate the work through its existing people and communication channels.

## 2. Agreed product direction — participant-facing trip and package content

### 2.1 Package price and description ownership

- NUN owns the business decisions for package prices, price changes, package descriptions, and the facilities/services represented by each package.
- CMS provides the editing and publication capability. Authorized NUN staff enter and maintain the package description and numeric price themselves.
- ZiroCraft does not determine package prices, calculate equipment surcharges, set commercial price tiers, or decide which equipment/facilities NUN promises.
- Package content remains brand-neutral and reusable in ZiroCraft Core. NUN-specific package wording and values are tenant-managed content.

### 2.2 Equipment and inclusions are editorial content, not an equipment-management subsystem

Use the existing package description and/or existing package inclusion content capability to communicate what a particular package includes. For example, NUN may describe a Papandayan package as including a tent and cooking equipment while participants bring their own personal gear.

V1 does not require:
- An equipment inventory or stock ledger.
- Equipment ownership/provider classifications.
- Per-item assignment of who supplies or carries equipment.
- A structured "provided by NUN / brought by participant" equipment taxonomy.
- Automatic equipment-based price calculation or surcharge rules.
- A package equipment checklist or equipment fulfillment workflow.

The platform stores and displays the content NUN authors. It does not independently verify that NUN's operational fulfillment matches the published description. Public presentation and wording are frontend/content-presentation responsibilities; the backend remains a content and data service.

### 2.3 Participant packing guidance

Packing/equipment guidance is participant-facing CMS content. It is informational content for the participant, not an internal Operations checklist and not a record that NUN has procured or assigned equipment.

Keep this content editorial and simple. Do not create a separate structured equipment checklist, readiness state, or equipment fulfillment workflow solely to publish packing guidance.

NUN remains responsible for the accuracy of its published guidance and package descriptions. Do not infer that every listed item is supplied by NUN; the meaning must come from the content NUN publishes and the frontend presentation.

## 3. SG-003 — simplify PRE_TRIP operations

The proposed V1 operating model is:

1. NUN publishes trip/package information and participant packing guidance through CMS.
2. Admin opens and manages the Departure and its participant bookings through the relevant platform capabilities.
3. Admin creates and manages participant communication (for example, a WhatsApp group) for trip information and briefing.
4. Admin separately coordinates Leader, Guide, Porter, Driver, and other relevant team members using NUN's existing communication practices (for example, an internal WhatsApp group or phone calls).
5. Admin coordinates transport, equipment, food, timing, and other trip needs using NUN's operational process.
6. The team handles preparation issues through direct coordination and proceeds with the trip.

Under this proposed direction, V1 does not require an internal PRE_TRIP checklist system, per-item readiness records, mandatory readiness confirmation/button, evidence upload center for ordinary preparation, or an approval/reopen workflow. Ordinary preparation evidence may remain in NUN's existing offline/communication process where NUN considers it useful.

This simplification does not remove the separate booking, payment, participant identity, privacy, attendance, TripExecution, or historical-record requirements.

### 3.1 Sensitive participant information remains outside messaging groups

This proposal does not authorize sending KTP images, NIK, participant identity records, health/allergy information, or other Restricted Evidence through ordinary WhatsApp groups.

- KTP front image is collected through the booking form and handled by the Restricted Evidence subsystem.
- Sensitive participant data remains subject to the approved access, encryption, audit, retention, and deletion boundaries.
- Participant and internal coordination groups are for operational communication, not a substitute for the Restricted Evidence subsystem.

## 4. SG-004 — simplify crew coordination

The proposed V1 operating direction is:

- Crew confirmation is performed by Admin after offline contact (for example, WhatsApp or phone). V1 does not require a crew self-service account, dashboard, or acceptance workflow.
- NUN's actual role vocabulary should be used. ZiroCraft should not invent an unnecessarily broad role catalogue or make every example role mandatory.
- Role codes remain technical identifiers if a role catalogue is retained; NUN controls the business vocabulary/display labels through authorized administration. The agreed display label for `TRIP_LEADER` is **Leader**.
- Multiple roles for one person may be handled operationally by NUN. V1 should not introduce an automated multi-role validation engine solely to police this practice.
- Crew overlap/buffer checks may remain an Admin operational responsibility; V1 should not introduce an automated buffer engine without a demonstrated NUN requirement.

### 4.1 Open SG-004 product decision

The remaining material scope question is whether V1 should retain a minimal system record of which crew member is assigned to each Departure, while confirmation and coordination happen offline, or whether all crew assignment records should remain outside the platform.

Do not infer this decision from the agreement to simplify multi-role and buffer validation. The minimal-record-versus-fully-offline choice must be resolved separately before SG-004 canonical contracts are amended.

The exact NUN role vocabulary also requires confirmation from NUN; examples such as Leader, Guide, Porter, Driver, Cook, Sweeper, and Medic are illustrative only, not a confirmed mandatory list.

## 5. Boundaries and non-goals

This proposal does not:
- Change Booking, payment, cancellation/refund, capacity, or attendance policy.
- Change Restricted Evidence handling or authorize sensitive-data sharing through WhatsApp.
- Make WhatsApp a ZiroCraft platform integration or system of record.
- Add equipment inventory, rental, procurement, or fulfillment functionality.
- Decide NUN's package prices, package-specific inclusions, or equipment supply commitments.
- Authorize schema, API runtime, frontend runtime, worker, or production implementation.
- Treat the product-design direction as formal NUN client sign-off.

## 6. Canonical documents requiring impact review

Before changing any frozen document, review and map the impact across at least:

- SG-003 Departure PRE_TRIP Preparation Design.
- SG-003 Frontend Integration Specification.
- SG-003 Documentation Closure Review and its scenario/test traceability.
- SG-004 Planned Crew Assignment Design.
- SG-004 Frontend Integration Specification.
- SG-004 Documentation Closure Review and SG004-CREW-001..023 scenario traceability.
- CMS runtime implementation specification and CMS/catalog package content contracts.
- Product scope, business workflows, data ownership, domain model, API contracts, authorization matrix, data dictionary/logical schema, transaction specifications, and implementation readiness matrix wherever they encode the superseded workflow.
- Cross-workstream documentation index and master design-closure workplan.

The impact review must identify each frozen contract or scenario as: unchanged, amended by controlled change, retired/de-scoped, or still open. Do not leave orphaned API endpoints, permissions, schema proposals, test scenarios, frontend states, or readiness gates after an approved de-scope.

## 7. Decision and approval status

| Topic | Current recorded direction | Approval status |
|---|---|---|
| NUN-managed package prices/descriptions | NUN edits its own price and descriptive content in CMS | Agreed product direction; client operational ownership remains NUN |
| Equipment/inclusions | Describe in package content; no equipment-management subsystem | Agreed product direction |
| Participant packing guidance | CMS editorial content, not internal readiness checklist | Agreed product direction |
| SG-003 internal readiness/checklist/evidence workflow | De-scope for V1; use NUN's offline coordination | User-directed product change; obtain NUN confirmation if it changes contracted scope |
| Sensitive participant evidence | Booking form → Restricted Evidence; never ordinary WhatsApp group | Existing security boundary retained |
| SG-004 crew confirmation | Admin confirms after offline contact; no crew self-service | Agreed product direction; NUN operational confirmation may be recorded during client review |
| Automated multi-role validation | Do not build for V1 | Agreed product direction |
| Automated crew buffer engine | Do not build for V1 | Agreed product direction |
| Minimal crew assignment records vs fully offline | Unresolved | Requires explicit decision |
| Exact NUN crew role vocabulary | Unresolved | Requires NUN confirmation |

## 8. Proposed execution sequence

1. Keep this proposal as the controlled change record.
2. Complete the SG-002 documentation audit in the planned dependency sequence; do not let this proposal silently alter SG-002 attendance semantics.
3. Run a focused SG-003/SG-004 and CMS/catalog impact audit against current `main`.
4. Produce a controlled amendment plan listing exact files, sections, API/schema/permission/test artifacts to amend or retire.
5. Confirm the minimal crew-assignment record decision and exact NUN crew role vocabulary.
6. Obtain NUN confirmation for any scope/operational change that affects the client agreement.
7. Implement the approved documentation amendments in a dedicated PR, update cross-document traceability and readiness, and verify CI.
8. Keep all runtime implementation blocked until the overall documentation closure/readiness review authorizes it.

## 9. Implementation status

No runtime code, Prisma model, SQL migration, API endpoint, worker, or frontend implementation is changed by this proposal. The SG-003 and SG-004 documentation packages on `main` remain the current canonical baseline until a separate controlled amendment is reviewed and merged.
