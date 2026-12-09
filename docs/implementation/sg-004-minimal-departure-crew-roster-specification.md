# SG-004 — Minimal Departure Crew Roster Specification V1

> Status: SG-004 logical/API contract and Prisma/SQL persistence migration are implemented on the schema-completion branch. Runtime API, locked ACTIVE CrewProfile assignment transaction, Departure History snapshot integration, and Admin UI remain pending. The canonical table/constraint design is reconciled in [Schema Design Reconciliation](./schema-design-reconciliation-identity-and-roster.md).

## 1. Goal

Give Admin one reliable place to record which existing CrewProfile is assigned to each Departure and the role that person will perform. The dashboard is an administrative roster only. NUN confirms availability and coordinates all crew through WhatsApp/phone.

## 2. V1 user journey

1. Admin opens a Departure detail page.
2. Admin opens **Crew Assignment**.
3. Admin selects an existing active CrewProfile.
4. Admin enters a role label used by NUN (editable text; no fixed exhaustive role catalogue until NUN confirms its vocabulary).
5. Admin optionally adds a short operational note.
6. The roster displays crew display name, role label, and optional note.
7. Admin may edit or remove a roster row when arrangements change. NUN contacts affected crew outside the system.

There is no separate crew confirmation status. Saving a row means only that Admin recorded an assignment, not that the crew member accepted or confirmed it.

## 3. Minimal logical record

Proposed DepartureCrewRosterEntry:
- id uuid PK
- departure_id uuid NOT NULL
- crew_profile_id uuid NOT NULL
- role_label varchar(80) NOT NULL
- notes text NULL
- created_by_user_id uuid NOT NULL
- updated_by_user_id uuid NOT NULL
- created_at timestamptz NOT NULL
- updated_at timestamptz NOT NULL
- version integer NOT NULL DEFAULT 1 (only if required by common optimistic concurrency conventions)

Constraints:
- FK to Departure and CrewProfile.
- CrewProfile must be ACTIVE when a new row is created or changed to another profile.
- role_label must be non-empty after trimming.
- No fixed CrewRole catalogue, role code, multi-role exclusion, or cross-Departure overlap constraint.
- Reject duplicate current rows using a unique expression index on (departure_id, crew_profile_id, lower(btrim(role_label))); this is SQL migration-owned if Prisma cannot represent the expression.
- Removal is an ordinary authorized delete/current-roster removal with an AuditEvent; if immutable history is needed, the Departure History snapshot preserves the roster at finalization. Do not add an assignment lifecycle state machine.

The canonical table/model name is `DepartureCrewRosterEntry` / `departure_crew_roster_entries`. Require creator/updater User foreign keys and server timestamps. Check CrewProfile ACTIVE status in the application transaction while locking the selected profile; it cannot be enforced by a row-local CHECK. Do not repurpose execution-bound CrewAssignment or add a planned-to-actual source link.

## 4. API shape proposal

- GET /admin/operations/departures/{departureId}/crew-roster — list current roster.
- POST /admin/operations/departures/{departureId}/crew-roster — add { crewProfileId, roleLabel, notes? }.
- PUT /admin/operations/departures/{departureId}/crew-roster/{entryId} — edit { crewProfileId?, roleLabel?, notes?, expectedVersion? }.
- DELETE /admin/operations/departures/{departureId}/crew-roster/{entryId} — remove current roster entry; write an AuditEvent.

All operations require Admin authentication, installation-local access control, Departure scope authorization, and safe not-found behavior. State-changing requests use the repository's common idempotency/concurrency conventions where applicable. The server owns actor and timestamps. No client-provided actor/time is accepted.

## 5. Permissions and privacy

Use a narrowly scoped Operations capability for reading and managing a Departure's crew roster (reuse an existing generic crew capability only if its current contract precisely matches this scope; otherwise define a dedicated operations.crew.roster.read/manage pair).

- Roster read returns CrewProfile display name and public operational fields only.
- phone_private is not returned by roster read.
- Access to private crew contact details remains behind crew.pii.read, resource scope, and audit, according to the existing CrewProfile privacy contract.
- CrewProfile remains separate from User identity and cannot authenticate to the dashboard.
- Do not store participant identity, KTP/NIK, health data, credentials, or unnecessary private information in roster notes.

## 6. Departure History

When Departure History is finalized, snapshot current roster entries as:
- CrewProfile display-name snapshot;
- role-label snapshot;
- optional operational note only if it is safe and useful for the historical record.

Do not snapshot private phone or credentials. History revisions remain immutable. A later correction creates a new history revision according to the existing history contract; it does not rewrite an earlier snapshot.

## 7. TripExecution boundary

Creating or editing the Departure roster does not create actual execution assignments. Starting TripExecution does not require the roster to be non-empty or confirmed and does not copy roster rows into execution-bound CrewAssignment.

If Operations continues to record actual crew during an IN_PROGRESS TripExecution, those records remain a separate execution fact with their existing authorization and lifecycle. This is not a required roster handoff in V1.

## 8. Explicit exclusions

- crew self-service login, invitation, acceptance, or confirmation;
- automated crew availability;
- mandatory crew roles or exhaustive role catalogue;
- multi-role validation;
- overlap checks, schedule buffers, or automatic conflict resolution;
- planned/confirmed/withdrawn/cancelled/superseded/actualized lifecycle;
- atomic TripExecution handoff;
- automatic notifications or WhatsApp integration;
- equipment/transport/food readiness tracking.

## 9. Acceptance criteria

1. Admin can list the current crew roster for an authorized Departure.
2. Admin can add an active CrewProfile with a non-empty role label.
3. Admin can edit the selected crew profile, role label, or note.
4. Admin can remove a roster entry; the change is auditable.
5. An inactive CrewProfile cannot be newly assigned.
6. Roster reads never disclose phone_private; private contact access remains separately authorized/audited.
7. Tenant and Departure isolation are enforced for every operation.
8. Departure History snapshots roster display names and role labels without private phone.
9. TripExecution start is not blocked by an empty/unconfirmed roster and does not perform automatic handoff.
10. No crew account, automated overlap, multi-role, or buffer engine is introduced.

## 10. Non-blocking vocabulary note

No NUN decision blocks this minimal roster contract. Exact crew role labels are intentionally editable text and can be entered by Admin using NUN's operational vocabulary; ZiroCraft must not impose a fixed role catalogue. The optional note is only for non-sensitive operational context and must never contain private phone, identity, health, or other restricted data.
