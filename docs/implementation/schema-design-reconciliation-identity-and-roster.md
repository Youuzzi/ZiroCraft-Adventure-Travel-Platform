# Schema Design Reconciliation — Identity Documents, Departure Crew Roster, and Integrity Guards

> Status: **ENGINEERING DESIGN BASELINE + IMPLEMENTATION TRACKING.** This document records the brand-neutral identity target and the schema implementation follow-ups. The current implementation branch adds the SG-004 Departure roster Prisma model/SQL migration and Booker non-blank CHECK with CI behavior probes. Generic identity-document policy migration, Restricted Evidence/Media runtime, and the business-domain runtime modules remain outstanding. No production database migration or deployment is claimed.

## 1. Findings and decision

The current schema is a valid NUN V1 implementation baseline, but it is not yet a reusable brand-neutral identity-document design:

- `BookingParticipant.identity_reference_ciphertext` is generic in name, but SG-001 interprets it as NIK and requires exactly one `KTP_FRONT` Restricted Evidence record per participant.
- `ktp_address_ciphertext` and the temporary upload/evidence constraints hard-code KTP.
- The client decision register already says WNI-only is a NUN installation policy, not a universal Core rule. The physical constraints therefore need a follow-up additive migration before this Core design is reused for a client with a different identity-document policy.

The minimal Departure roster is separately specified but has no persistence table. Existing `CrewAssignment` is correctly bound to `TripExecution` and must not be repurposed.

## 2. Identity-document abstraction

### 2.1 Ownership and scope

Keep the participant identity document and its uploaded evidence in the Restricted Evidence domain. It must never be represented as `MediaAsset`, exposed in public APIs, or copied into ordinary audit/event payloads.

The shared Core must store a document-neutral identity reference and evidence type. Each client installation supplies its own versioned checkout policy. Because deployments are database-per-client, policy is installation configuration; do not add a shared `Tenant` table or `tenant_id` columns.

### 2.2 Target participant fields

Retain encrypted-at-rest storage and avoid plaintext identifiers:

| Target field | Purpose | Rule |
|---|---|---|
| `identity_document_type` | Controlled document kind, e.g. `NATIONAL_ID`, `PASSPORT` | Required for new intake; code is policy-neutral |
| `identity_issuing_country_code` | ISO 3166-1 alpha-2 issuer | Required when the selected document policy needs issuer context; nullable for legacy |
| `identity_reference_ciphertext` | Encrypted document number/reference | Keep existing field; never add plaintext NIK/passport columns |
| `registered_address_ciphertext` | Encrypted registered/residential address where requested | Generic replacement for KTP-named address; optional at Core level |
| `date_of_birth`, `gender_code` | Participant profile fields | Retain current field semantics; gender policy is separately configured if future clients differ |

Do not store a nationality assertion derived from NIK/KTP. If a future business requires nationality, model it as a separately collected and verified attribute with explicit provenance; it is not implied by document type or issuer country.

### 2.3 Evidence and checkout upload target

- Replace the universal `KTP_FRONT` requirement with a generic identity-evidence slot/type, such as `IDENTITY_DOCUMENT_PRIMARY`, while preserving specific evidence subtype metadata where it is useful for document handling.
- Allow the restricted evidence subsystem to store supported document evidence codes without constraining the entire Core to KTP. The evidence record remains bound to exactly one participant and Booking.
- Temporary upload records remain bound to checkout context and immutable participant slot. Their allowed MIME, file size, page/image limits, scanner handling, retention, and encryption are policy/security configuration—not nationality logic.
- The NUN V1 policy maps its required document to Indonesian national ID, requires NIK (16 digits), requires the front-side KTP evidence, and requires the registered address for SIMAKSI. These requirements remain enforced by NUN checkout validation and its versioned policy.
- A future passport policy may require a passport bio page and issuing country; it must not require NIK or KTP address.

### 2.4 Enforcement design

Use a versioned, installation-level checkout identity policy referenced by the Booking/intake context. The policy defines:
1. allowed identity document types;
2. required encrypted reference validation profile;
3. required evidence slot/type and evidence count;
4. whether registered address is required;
5. any issuer-country requirement.

Application validation owns document-specific format rules and encryption. Database constraints enforce structural integrity: non-empty required encrypted values, valid policy reference/version, participant/Booking/slot binding, one-time claim, and required evidence according to the persisted policy requirement. Do not place universal NIK length or `KTP_FRONT` literals in shared deferred triggers.

For NUN's current installation, the policy version continues to require KTP front and NIK. No WNA flow is added to NUN V1 and no NUN business decision is changed.

### 2.5 Safe migration sequence (future implementation)

1. **Preflight only:** inventory existing intake versions, document evidence types, orphan/mismatched evidence, duplicate KTP records, and populated/legacy values. Fail closed on ambiguous rows; do not auto-classify unknown identity documents.
2. Add nullable generic document-type/issuer/address fields and an installation policy/version record. Preserve ciphertext bytes and existing evidence object references.
3. Backfill existing V1 NUN participant rows as the NUN KTP policy only when the row is provably associated with the existing V1 checkout contract. Do not infer KTP from an opaque encrypted reference alone.
4. Introduce generic evidence requirement mapping and replace KTP-specific deferred guards/index assumptions with policy-aware checks. Preserve the existing exact participant/Booking/checkout-slot binding and one-time upload claim guarantees.
5. Keep a compatibility read path for existing `KTP_FRONT` records. Do not rewrite object keys or re-encrypt data in the same migration.
6. Validate constraints after data preflight, then remove KTP-specific structural constraints only after all runtime consumers have moved to the generic contract.
7. Update Prisma, migration catalog assertions, behavior tests, API contracts, data dictionary, and DDL audit together.

Rollback must be additive/forward-fix oriented: do not discard new metadata or rewrite encrypted evidence. No migration should run against a populated target database until a real data preflight and backup/restore plan pass.

## 3. Departure crew roster persistence

### 3.1 Target table

Add `departure_crew_roster_entries` as a separate administrative roster record:

| Column | Type | Rule |
|---|---|---|
| `id` | UUID | Primary key |
| `departure_id` | UUID | Required FK to `departures`, RESTRICT |
| `crew_profile_id` | UUID | Required FK to `crew_profiles`, RESTRICT |
| `role_label` | varchar(80) | Required, trimmed non-empty free text |
| `notes` | text | Optional, non-sensitive operational context only |
| `created_by_user_id`, `updated_by_user_id` | UUID | Required actor FKs to `users`, RESTRICT |
| `created_at`, `updated_at` | timestamptz | Server-generated |
| `version` | integer | Optional; include only if common optimistic concurrency convention requires it |

Indexes/constraints:
- PK on `id`; FK to Departure, CrewProfile, and actor User records.
- Unique current row on `(departure_id, crew_profile_id, lower(btrim(role_label)))` to prevent exact normalized duplicate rows. Implement as a SQL expression index if Prisma cannot represent it.
- CHECK `length(btrim(role_label)) > 0`; CHECK version positive if version is included.
- Require CrewProfile status ACTIVE when adding or changing the selected profile. Enforce in the application transaction while locking the CrewProfile row; a plain CHECK cannot safely enforce a cross-table status.
- No status/lifecycle column, fixed role catalogue, overlap check, multi-role rule, capacity/buffer engine, source link, or TripExecution handoff.

Removal is a hard removal from the current roster with an AuditEvent. Departure History preserves a final snapshot; do not create soft-delete states or a roster lifecycle state machine.

### 3.2 History and execution boundary

At Departure History finalization, include a `crewRoster` snapshot in the existing immutable `DepartureHistoryRecord.snapshot_data`: roster entry ID/reference if useful, display-name snapshot, role-label snapshot, and safe optional note. Never copy `phone_private`, credentials, or unrelated PII.

`CrewAssignment` remains an actual execution fact linked only to `TripExecution`. Creating/editing/removing a Departure roster row must not create, update, or delete `CrewAssignment`. Starting TripExecution must not require a non-empty or confirmed roster.

### 3.3 API and authorization

Retain the SG-004 routes and semantics. Backend derives actor and timestamps, scopes every operation to the requested Departure, checks CrewProfile is ACTIVE on add/change, and writes audit events. Roster read exposes display name and role label only; private crew phone remains behind the separate PII permission and audit path. Notes must reject or prohibit sensitive identity, health, participant, and credential data.

## 4. Booker full-name integrity

Current `bookers.full_name` is NOT NULL but has no database non-blank CHECK. Keep the nullable legacy contact fields as-is, but add a migration-owned constraint:

```sql
CHECK (length(btrim(full_name)) > 0)
```

Before adding it, run a read-only preflight for `full_name IS NULL OR length(btrim(full_name)) = 0`. The column is already NOT NULL; if blank legacy rows exist, fail the migration and require an explicit data remediation decision. Prefer adding the CHECK as NOT VALID, then validate after preflight. Application validation remains required and caps normalized name at 180 characters. Do not trim or rewrite historical names automatically.

## 5. CI comment correction

The CI workflow already uses `pnpm install --frozen-lockfile` and the committed `pnpm-lock.yaml`. The old bootstrap comment is stale; remove it. This is comment-only and does not change install behavior or the PNPM workspace decision.

## 6. Implementation order and acceptance

1. Implement generic identity policy + compatibility migration and tests.
2. Implement Departure roster Prisma model + SQL migration + catalog assertions + behavior tests.
3. Add Booker non-blank CHECK with preflight/validation test.
4. Reconcile SG-001/SG-004 specs, logical schema, data dictionary, decision register, and implementation readiness.
5. Run Prisma validate/generate, clean PostgreSQL migration, catalog and behavior assertions, lint, typecheck, unit/integration tests, and build.

Acceptance requires:
- NUN V1 still requires NIK + KTP front + registered address; no WNA checkout is exposed.
- A separate installation can define passport evidence without NIK/KTP constraints in the shared schema.
- Evidence cannot be cross-bound between participant, Booking, or checkout slot.
- Roster rows are Departure-scoped, auditable, privacy-safe, and distinct from execution CrewAssignment.
- Empty roster does not block TripExecution.
- Blank Booker names are rejected without silently modifying legacy rows.

## 7. Explicit non-changes

No shared-database tenant model; no attendance/check-in fields or workflow; no changes to DP/payment decisions; no customer account/OTP; no PRE_TRIP readiness workflow; no production migration/deployment; no package-manager/Rush migration. PNPM Workspace remains the selected repository setup.
