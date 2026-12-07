# NUN ADVENTURE — Business Decision Brief for Schema Gap Design

> Purpose: a concise meeting aid for decisions that belong to NUN. Technical architecture, database design, API contracts, security controls, transaction boundaries, and implementation choices remain ZiroCraft's responsibility.
>
> Status: recommendations remain proposals unless marked otherwise. WNI-only V1 is a product-owner decision awaiting NUN operational sign-off; the other listed items remain business questions. Record answers in the [Client Decision Register](./client-decisions-and-open-items.md). Do not start schema/runtime implementation for a gap until its required business gates are closed and engineering review passes.

## 1. SG-001 — Booking and Public Checkout

### 1.1 V1 nationality eligibility and future WNA support
- **Baseline decided by product owner:** V1 checkout is WNI-only. Do not add a `region` field, nationality selector, passport upload, or WNA validation flow to V1.
- **Engineering direction:** This is a V1 eligibility policy, not a permanent database restriction. Keep participant identity separate from identity-document representation so WNA can be added later through a deliberate additive design (for example passport/document type and issuing country), without treating NIK as the universal identity key.
- **Client confirmation:** Confirm NUN's operational launch policy is WNI-only. Record the client sign-off in the Client Decision Register; do not ask NUN to choose database structure.

### 1.2 Who may attest for a minor or an adult who is not present?
- **Ask:** May a parent/legal guardian attest for a minor? Can an adult participant who is absent be represented by the Booker, or must that participant review and attest personally? Confirm the age threshold and reference date used to classify a participant as a minor.
- **Recommended approach:** A parent/legal guardian may attest for a minor with the relationship recorded. For an adult, preserve the rule that the participant reviews/confirms their own data; the Booker may assist with entry but must not be represented as the participant's attestor. No OTP, customer account, or separate participant link is introduced in V1.
- **Impact:** Required checkout fields, attestor identity/relationship, and whether checkout can proceed when a participant is absent.

### 1.3 Which gender values must the form accept?
- **Ask:** Must the field follow the KTP or official hiking/permit form vocabulary? Which exact values are accepted?
- **Recommended approach:** Use a controlled code list that matches the official form NUN actually submits; do not invent free-form values or assume a standard without checking the form.
- **Impact:** API/schema allowlist and validation.

### 1.4 Which KTP sides are required?
- **Ask:** Front only, or front and back?
- **Recommended approach:** Front only unless the relevant official permit process demonstrably requires the back. Apply data minimization.
- **Impact:** Evidence types, upload count/limits, retention, and operational checklist.

## 2. SG-008 — CMS Media

No NUN business-policy decision is currently required for the purpose-isolation design. ZiroCraft owns the technical classification and enforcement. NUN may later confirm which staff roles should receive CMS, Catalog, Payment, Refund, and Finance permissions, but that does not change the database purpose boundary.

## 3. SG-002 — Departure Participant Attendance

### 3.1 When is a Booking considered confirmed?
- **Ask:** Does a verified DP payment (minimum 50%, below 100%) confirm the Booking, or must the customer pay 100% first?
- **Recommended approach:** Keep the policy explicitly undecided until NUN confirms it. The system can record payment verification independently; Operations attendance registration follows the Booking's CONFIRMED transition and must not infer the trigger.
- **Impact:** Capacity/roster eligibility, attendance creation, customer status, and cancellation timing.

### 3.2 How should late arrivals be handled?
- **Ask:** Can a participant arriving after the scheduled departure still be marked PRESENT? Can they join after the group/transport has left?
- **Recommended approach:** Attendance and actual departure remain separate facts. NUN should define a cut-off and an authorized exception path; never backdate or silently mark DEPARTED.

### 3.3 Are walk-ins allowed?
- **Ask:** Must every participant have a valid Booking before appearing on the manifest?
- **Recommended approach:** No walk-in without a Booking in the official system. If NUN needs on-site sales, create a Booking through an authorized staff workflow first, then register attendance normally.
- **Impact:** Whether a separate staff Booking workflow is needed; no bypass of capacity/payment controls.

### 3.4 What if a participant cancels after check-in, or the manifest becomes empty?
- **Ask:** If already marked PRESENT, should the participant be changed to registration CANCELLED, or remain PRESENT and be recorded NOT_DEPARTED? Can a Departure with zero active participants be finalized, and who approves it?
- **Recommended approach:** Preserve the facts: do not erase PRESENT; record NOT_DEPARTED if they do not leave. Registration cancellation/reschedule is a separate axis. Require an authorized reason for zero-participant finalization.
- **Impact:** State transitions, finalization gate, and audit trail.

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
