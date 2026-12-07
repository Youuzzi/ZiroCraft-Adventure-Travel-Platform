# NUN ADVENTURE — Business Decision Brief for Schema Gap Design

> Purpose: a concise meeting aid for decisions that belong to NUN. Technical architecture, database design, API contracts, security controls, transaction boundaries, and implementation choices remain ZiroCraft's responsibility.
>
> Status: recommendations remain proposals unless marked otherwise. WNI-only V1 is a product-owner decision awaiting NUN operational sign-off; the other listed items remain business questions. Record answers in the [Client Decision Register](./client-decisions-and-open-items.md). Do not start schema/runtime implementation for a gap until its required business gates are closed and engineering review passes.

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

## 3. SG-002 — Departure Participant Attendance

### 3.1 Booking confirmation after payment — decided by product owner
- **V1 rule:** Once the selected payment stage is successfully verified, Booking automatically becomes `CONFIRMED`: a verified DP meeting the selected DP amount (minimum 50%, below 100%) is sufficient, and a verified FULL payment (100%) is sufficient.
- **System responsibility:** Payment verification invokes the Booking confirmation use case. Booking status/history/audit/outbox and Operations attendance registration commit atomically. Payment module does not write Operations tables directly.
- **After DP:** Remaining balance is due no later than H-3 before Departure.
- **Impact:** This rule governs Booking eligibility and attendance registration; it is no longer a pending NUN business question.


### 3.2 How should late arrivals be handled?
- **Ask:** Can a participant arriving after the scheduled departure still be marked PRESENT? Can they join after the group/transport has left?
- **Recommended approach:** Attendance and actual departure remain separate facts. NUN should define a cut-off and an authorized exception path; never backdate or silently mark DEPARTED.

### 3.3 Are walk-ins allowed?
- **Ask:** Must every participant have a valid Booking before appearing on the manifest?
- **Recommended approach:** No walk-in without a Booking in the official system. If NUN needs on-site sales, create a Booking through an authorized staff workflow first, then register attendance normally.
- **Impact:** Whether a separate staff Booking workflow is needed; no bypass of capacity/payment controls.

### 3.4 What if a participant cancels after check-in?
- **Ask:** If already marked PRESENT, should registration become CANCELLED, or should the participant remain ACTIVE/PRESENT and be recorded NOT_DEPARTED?
- **Recommended approach:** Preserve the facts: do not erase PRESENT; record NOT_DEPARTED if they do not leave. Registration cancellation/reschedule remains a separate axis.
- **Impact:** Attendance/registration state transitions and audit trail.

### 3.5 Can a Departure with zero active participants be finalized?
- **Ask:** Is finalization allowed when no active participants remain, and who must approve it?
- **Recommended approach:** Require an authorized reason and explicit approval before zero-participant finalization.
- **Impact:** Departure finalization gate and approval/audit requirements.

## 4. SG-003 — PRE_TRIP Preparation

### 4.1 How are templates selected for a Departure?
- **Ask:** Should Admin select applicable PRE_TRIP templates for each Departure, or should every active PRE_TRIP template apply automatically?
- **Recommended approach:** Admin selects applicable templates per Departure. This avoids applying vehicle/logistics/equipment checklists to trips where they do not apply; selected items are snapshotted.
- **Impact:** Preparation creation UI and template selection rules.

### 4.2 Must every Departure be READY before execution?
- **Ask:** Is PRE_TRIP readiness mandatory for every Departure before TripExecution starts?
- **Recommended approach:** Yes. If no checklist applies, Admin must explicitly acknowledge that fact and provide a reason; no fake checklist or TripExecution is created.
- **Impact:** Execution start gate and operational accountability.

### 4.3 Which checklist items require evidence?
- **Ask:** Does NUN require photos/documents for any PRE_TRIP items? If yes, which exact items and who may view them?
- **Recommended approach:** V1 uses status + notes only. Add evidence only after purpose, access, retention, and deletion rules are defined; never place private operational evidence in CMS Media.
- **Impact:** Storage boundary, permissions, upload UI, retention, and audit.

## 5. SG-004 — Planned Crew Assignment

### 5.1 Can one crew member hold multiple roles on one Departure?
- **Ask:** May the same CrewProfile be assigned to multiple roles on the same Departure?
- **Recommended approach:** Allow multiple roles only when NUN confirms that this reflects real operations. Otherwise enforce one crew member per Departure. A role assignment is not a dashboard account.
- **Impact:** Uniqueness constraints and crew planning UI.

### 5.2 What does assignment CONFIRMED mean?
- **Ask:** Does CONFIRMED mean Admin has confirmed after contacting the crew offline, or must the crew personally accept/confirm availability?
- **Recommended approach:** V1 treats CONFIRMED as an Admin-recorded confirmation after offline contact. No Crew login or self-service portal is assumed. If crew self-confirmation is required, it is a separate product/security workflow.
- **Impact:** Actor semantics, API, audit, and whether a crew-facing channel is needed.

### 5.3 What schedule buffer prevents crew conflicts?
- **Ask:** How many minutes/hours should be reserved before and after a Departure for mobilization, travel, and rest?
- **Recommended approach:** Do not treat zero buffer as a final operational policy. NUN must supply the buffer; engineering applies it consistently to planned and actual assignment overlap checks.
- **Impact:** Conflict calculation and schedule-change validation.

### 5.4 Which crew roles does NUN use?
- **Ask:** Confirm the operational role catalogue and labels (for example lead guide, assistant guide, logistics, driver, or other roles actually used).
- **Recommended approach:** NUN owns the business vocabulary; ZiroCraft stores controlled role codes and keeps historical labels stable.
- **Impact:** Role catalogue, assignment forms, reporting, and historical snapshots.

## 6. Decisions that must not be delegated to NUN

ZiroCraft decides and documents:
- Prisma/SQL schema, foreign keys, CHECK constraints, triggers, indexes, and migration/rollback.
- API shape, module ownership, application ports, transaction boundaries, lock ordering, idempotency, and concurrency handling.
- Upload authorization, private storage, scanning, object version/checksum binding, cleanup, and failure recovery.
- RBAC/permission enforcement, audit redaction, encryption, data minimization, and operational observability.
- Test strategy, migration preflight, deployment gates, and rollback procedures.

NUN decides the business meaning, operational policies, required participant information, staffing rules, and the people who should receive each permission. The answers must be recorded before the relevant schema gap leaves DESIGN HOLD.
