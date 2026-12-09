# NUN ADVENTURE — Business Decision Brief for Schema Gap Design

> Purpose: a concise meeting aid for decisions that belong to NUN. Technical architecture, database design, API contracts, security controls, transaction boundaries, and implementation choices remain ZiroCraft's responsibility.
>
> Status as of 9 December 2026: this is a meeting aid for remaining NUN decisions, not an active schema authorization. SG-001 checkout and SG-008 media-purpose schema changes are merged; SG-003/SG-004 scope has been simplified and closed via PR #60/#61. WNI-only V1 remains a product-owner policy with NUN operational sign-off tracked separately. The SG-002 attendance questions below remain unanswered in this brief; do not infer their answers from the schema proposal. The Client Decision Register is the current source of truth for open business decisions.

## 1. SG-001 — Booking and Public Checkout

### 1.1 V1 nationality eligibility and future WNA support
- **Baseline decided by product owner:** V1 checkout is WNI-only. Do not add a `region` field, nationality selector, passport upload, or WNA validation flow to V1.
- **Engineering direction:** This is a V1 eligibility policy, not a permanent database restriction. Keep participant identity separate from identity-document representation so WNA can be added later through a deliberate additive design (for example passport/document type and issuing country), without treating NIK as the universal identity key.
- **Client confirmation:** Confirm NUN's operational launch policy is WNI-only. Record the client sign-off in the Client Decision Register; do not ask NUN to choose database structure.

### 1.2 Participant age and Booker-managed group checkout — decided
- **Product-owner V1 baseline:** Participants must already be at least 17 years old at checkout and have a KTP. Participants under 17 and parent/guardian attestation are out of V1 scope. Age is calculated server-side from date of birth at checkout time.
- **Decision:** One Booker may enter and submit all required data for every participant in the same checkout, including participants who are not physically present. Each participant still requires a complete individual data record; participants do not need to visit the website, log in, or confirm individually.
- **System responsibility:** Provide repeatable participant forms, validate each participant's required fields, and record one Booker-level attestation for the submitted group data. Do not create participant OTP, account, invitation, or self-confirmation workflow.

### 1.3 Gender vocabulary — decided
- **Decision:** Use controlled codes `MALE` and `FEMALE`, displayed in Indonesian UI as **Laki-laki** and **Perempuan**.
- **Reference check:** The TNGR eRinjani guide reviewed for this design presents `Male` and `Female`. Other destination-specific permit requirements can be checked when NUN onboards the destination.

### 1.4 KTP image side — decided
- **Product-owner decision:** V1 requires the front side only (`KTP_FRONT`). Do not request or store a back-side image unless a future official requirement is separately confirmed.


## 2. SG-008 — CMS Media

No NUN business-policy decision is currently required for the purpose-isolation design. ZiroCraft owns the technical classification and enforcement. NUN may later confirm which staff roles should receive CMS, Catalog, Payment, Refund, and Finance permissions, but that does not change the database purpose boundary.

## 3. Departure participant manifest

The Core provides a read-only participant manifest derived from confirmed Bookings and eligible CapacityAllocation records. It does not provide attendance/check-in, present/absent, actual-departure tracking, or attendance correction.

NUN is responsible for confirming participant attendance, sending reminders, handling late arrivals, and coordinating participants personally through its own operational channels (for example WhatsApp). These activities are not Core schema/API requirements and do not create unresolved SG-002 decisions.


## 4. PRE_TRIP operating model

The controlled SG-003/SG-004 amendment (PR #60) confirms the simplified operating model:
- Participant packing/equipment guidance is ordinary content in the existing CMS package-content capability.
- NUN coordinates participants and internal crew offline through its existing WhatsApp/phone process.
- V1 has no DeparturePreparation, PRE_TRIP checklist templates/records, readiness state, evidence center, approval workflow, or TripExecution READY gate.
- KTP, health, and identity data remain in the private Restricted Evidence flow; they are not shared in WhatsApp or CMS Media.

Do not ask NUN to decide template applicability, mandatory READY, or per-item evidence for a feature that is no longer in V1.

## 5. Minimal Departure crew roster

The confirmed V1 direction is a simple Admin-maintained crew roster per Departure:
- Admin selects an existing CrewProfile and records an editable free-text role label plus an optional operational note.
- Crew availability, confirmation, and replacements remain coordinated offline by Admin.
- V1 has no CrewRole catalogue, crew self-service/acceptance, confirmation state, multi-role validation, overlap/buffer engine, planned/actual lifecycle, or automatic TripExecution handoff.
- Departure History snapshots display name and role label, never private phone.

NUN's exact role vocabulary is not a blocker: role labels remain editable text until NUN chooses to standardize them. Do not ask about multiple-role validation, confirmation semantics, or schedule buffers for the removed automation.

## 6. Decisions that must not be delegated to NUN

ZiroCraft decides and documents:
- Prisma/SQL schema, foreign keys, CHECK constraints, triggers, indexes, and migration/rollback.
- API shape, module ownership, application ports, transaction boundaries, lock ordering, idempotency, and concurrency handling.
- Upload authorization, private storage, scanning, object version/checksum binding, cleanup, and failure recovery.
- RBAC/permission enforcement, audit redaction, encryption, data minimization, and operational observability.
- Test strategy, migration preflight, deployment gates, and rollback procedures.

NUN decides the business meaning, operational policies, required participant information, staffing rules, and the people who should receive each permission. The answers must be recorded before the relevant schema/runtime contract is finalized and implementation begins.
