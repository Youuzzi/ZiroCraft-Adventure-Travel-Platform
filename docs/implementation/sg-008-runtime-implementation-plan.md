# SG-008 Runtime Implementation Plan

> Status: **DATABASE BASELINE MERGED; RUNTIME NOT STARTED.** This is a new, living implementation plan. The frozen SG-008 engineering design remains the source of truth for purpose, schema, API boundaries, security invariants, and acceptance criteria.

## 1. Source of truth and document change control

Frozen specifications that govern implementation:

- [SG-008 CMS Media Purpose Isolation Design V1](./sg-008-cms-media-purpose-isolation-design.md) — final purpose taxonomy, schema, state machine, target binding, locking, migration, security, cleanup, and acceptance.
- [CMS Runtime Implementation Specification](./cms-runtime-implementation-specification.md) — CMS publication, revision, media, and public delivery behavior.
- [CMS/Catalog/Scheduling API Contracts V1](../api/api-contracts-cms-catalog-scheduling-v1.md) — canonical route, DTO, response, permission, and error contracts.
- [Backend Authorization Matrix](./backend-authorization-matrix.md) — permission and resource-scope enforcement.
- [Backend Module Integration Contracts](./backend-module-integration-contracts.md) — module ownership, ports, transaction context, outbox, and failure handling.
- [Backend Testing Specification](./backend-testing-specification.md) — required unit, PostgreSQL, API, security, concurrency, and E2E evidence.
- [SG-008 Media Runtime Implementation Specification](./sg-008-media-runtime-implementation-specification.md) — provider-neutral storage/scanner/delivery lifecycle, domain API integration, cleanup, security, and activation evidence.
- [SG-001 / SG-008 Frontend Integration Specification](./sg-001-sg-008-frontend-integration-specification.md) — UI/API behavior for anonymous checkout, KTP upload, payment, CMS/Catalog media, and restricted attachments.
- [SG-001 / SG-008 Documentation and Test Traceability](./sg-001-sg-008-documentation-and-test-traceability.md) — test scenario IDs, release evidence, and documentation-vs-implementation completion criteria.

**Do not edit these frozen documents during ordinary runtime implementation.** If code reveals a genuine contradiction or new requirement, stop the affected work and submit a separate change proposal with evidence, impact, and approval. Update this living plan and the implementation status documents instead.

Some pre-SG-008 status sentences in the frozen CMS/API/Authorization specifications say the purpose migration is still missing or a blocker. Those statements describe the state when those documents were authored. PR #46 has since merged the purpose schema and DB guards; this plan records the current state without rewriting the frozen baselines.

## 2. Verified repository state

### 2.1 Database

Merged to main:

- PR #44 — SG-008 engineering design closure.
- PR #46 — Prisma purpose field, MediaAssetUploadIntent, purpose/visibility checks, typed target FKs, source-bound financial claims, eight association guards, publication checks, fail-closed backfill, read-only preflight SQL, and behavior probes.
- PR CI #47846784125 passed; main push CI #47847232577 passed.

Main baseline before this documentation/schema audit: seven migrations, 100 tables/models, 876 scalar columns, and 197 CHECK constraints. Audit branch baseline after the eighth SG-003 scope migration:

- 100 tables/models and 876 scalar columns.
- 187 foreign keys (33 composite).
- 122 non-primary unique indexes (25 partial/expression).
- 48 operational indexes, 198 CHECK constraints, and 53 triggers after the SG-003 execution-checklist scope constraint.

No production database was migrated. The migration aborts on ambiguous/orphan/cross-purpose/reused financial assets, invalid purpose/visibility, or invalid storage metadata. It does not guess provenance or copy objects automatically.

### 2.2 API application

At the time this plan was authored, apps/api/src/app.module.ts imports only DatabaseModule, HealthModule, and IdentityAccessModule. CMS, Catalog, Media, Payment, Refund, and Finance runtime modules are not present yet. MediaStoragePort, scanner workers, and media delivery adapters are not implemented.

The API contracts already define domain-scoped endpoints. Do not create a generic /media upload/attach endpoint.

## 3. Hard gates before runtime activation

1. **Target data preflight:** run packages/database/prisma/preflight/sg008_media_asset_purpose_preflight.sql using a read-only credential against every populated target database. The CI run only validates the script against a clean database; it does not inspect a developer, staging, or production database.
2. **Storage preflight:** verify every referenced object exists, immutable version/write-once semantics are available, and actual bytes match persisted size/checksum/MIME. Record a versioned manifest. Stop on missing objects, checksum mismatch, unknown provenance, cross-purpose reuse, or same-purpose financial reuse.
3. **Provider decision:** choose and verify a private quarantine object-storage adapter, scanner, and delivery/CDN strategy before enabling uploads or public media delivery. Vendor choice does not reopen the frozen schema/API baseline.
4. **Security provisioning:** provision least-privilege application/scanner credentials, secret rotation, worker identity, private bucket policy, cache invalidation, monitoring, and deletion retry.
5. **Runtime tests:** PostgreSQL claim/concurrency tests, scanner failure/retry tests, negative authorization tests, storage adapter contract tests, and domain E2E tests must pass before activation.

## 4. Runtime architecture

Keep media infrastructure provider-neutral and domain ownership explicit:

- **MediaStoragePort:** create one-object private upload target; verify uploaded object; read exact immutable bytes for scanning; return an opaque delivery reference; delete exact object version idempotently.
- **MediaScanPort / MediaScanWorker:** consume verified upload jobs, scan the same immutable object version, and update scan status only through authenticated scanner identity.
- **MediaAssetRepository:** metadata and purpose/owner/reference queries; never expose storage credentials or raw storage keys.
- **MediaDeliveryService:** enforce purpose, visibility, CLEAN status, current published revision, usage role, and resource scope before returning a short-lived delivery reference.
- Domain services own upload-intent creation, completion, attachment, claim, and read authorization. The shared media layer does not own CMS, Catalog, Payment, Refund, or Finance business decisions.
- All external storage/scanner calls occur outside PostgreSQL transactions. Use outbox/retry for external side effects.

### 4.1 Canonical flow

1. Domain service authenticates actor/resource and derives purpose/visibility server-side.
2. One DB transaction creates MediaAsset (PENDING_SCAN), MediaAssetUploadIntent (AUTHORIZED), audit, and outbox job.
3. After commit, MediaStoragePort returns a short-lived, single-object, write-only upload target in private quarantine.
4. CMS/Catalog use their existing domain-specific complete endpoints. Server verifies actual bytes, checksum, MIME, size, and immutable object version, then transitions the intent to UPLOADED and queues scanning.
5. Payment/Refund/Finance keep their existing domain claim/finalization endpoints. They verify the uploaded object and queue scanning if needed; while scan status is not CLEAN they return retryable MEDIA_SCAN_PENDING without creating the source association or claiming the intent.
6. Authenticated scanner worker reads the exact immutable object version and sets CLEAN, REJECTED, or QUARANTINED.
7. CMS/Catalog may attach CLEAN assets only within their own purpose. Financial proof/attachment claims are one-time and atomic with the exact Booking, RefundPayoutAttempt, or Expense association.
8. Public delivery is only for CMS_CONTENT/CATALOG_CONTENT + PUBLIC + CLEAN + currently published revision + allowed usage role. Financial purposes and RestrictedEvidence never enter CMS/Catalog lists or public delivery.

### 4.2 Domain API boundaries

Use the existing API contract paths and permissions:

- CMS: POST /admin/cms/media/upload-intents, POST /admin/cms/media/{mediaAssetId}/complete, GET /admin/cms/media, GET /admin/cms/media/{mediaAssetId}.
- Catalog: POST /admin/catalog/media/upload-intents, POST /admin/catalog/media/{mediaAssetId}/complete, GET /admin/catalog/media, GET /admin/catalog/media/{mediaAssetId}.
- Payment: POST /public/bookings/{bookingReference}/payment-proof-upload-intents, then POST /public/bookings/{bookingReference}/payment-submissions.
- Refund: POST /admin/refunds/{refundId}/payout-attempts/{attemptId}/proof-upload-intents, then the existing payout-attempt completion route.
- Finance: POST /admin/finance/expenses/{expenseId}/attachment-upload-intents, then PUT /admin/finance/expenses/{expenseId}/attachment.

Purpose and visibility are never client-selectable. No route accepts a generic resource type/resource ID pair. Binary read is separately permissioned; metadata read does not imply binary access.

## 5. File and storage policy

- CMS_CONTENT/CATALOG_CONTENT: JPEG and PNG only.
- PAYMENT_PROOF/REFUND_PROOF/EXPENSE_ATTACHMENT: JPEG, PNG, and PDF.
- Maximum 10 MiB per object; images max 12,000 px per edge and 40 MP total; PDFs max 20 pages.
- Reject HEIC, SVG, GIF/animated images, archives, executables, office macro files, unknown MIME, mismatched extension/MIME, malformed/password-protected/active-content PDFs, and scanner threats.
- Strip image EXIF/location metadata and create delivery-safe variants.
- Upload capability: 15 minutes, one object, write-only, no list/read/overwrite. Verified UPLOADED assets do not expire merely because the capability TTL later passes.
- Never expose storage_key, bucket URL, scanner credentials, private signed URLs, proof bytes, or PII in logs, audit metadata, public DTOs, or error messages.
- RestrictedEvidenceRecord/KTP remains a separate encrypted evidence subsystem, not MediaAsset.

## 6. Implementation sequence

| Step | Work | Exit evidence |
|---|---|---|
| 1 | Run actual target DB/storage preflight and produce versioned manifest | Zero blockers or reviewed split/quarantine manifest; object checksum/version proof |
| 2 | Define provider-neutral TypeScript ports and adapter contracts | Unit + contract tests with deterministic fake adapter |
| 3 | Implement storage and scanner adapters | Private quarantine, immutable object version, authenticated scan, fail-closed retry tests |
| 4 | Implement Media infrastructure services and workers | Intent lifecycle, verification, scan queue, cleanup/outbox, no raw key leakage |
| 5 | Implement CMS and Catalog domain media routes/services | Scoped list/create/complete/attach/read and publish integration |
| 6 | Implement Payment, Refund, and Finance proof/attachment routes | Exact target binding, one-time claim, idempotency, audit, binary-read permissions |
| 7 | Implement public delivery and cache invalidation | Only current published CLEAN/PUBLIC CMS/Catalog media can be delivered |
| 8 | Run full security, concurrency, migration, adapter, API, and E2E suites | All acceptance criteria in frozen SG-008 design pass |
| 9 | Activate by environment | Secrets, backup/restore, monitoring, retention, legal hold, rollback runbook verified |

Frontend media-library/upload UI should integrate against the stable domain-specific API contracts after their DTOs and error semantics are implemented. It must not invent client-side purpose values or bypass server-side upload completion/scanning.

## 7. Non-goals for this implementation slice

- No change to SG-008 purpose taxonomy, schema, API route boundaries, or permissions.
- No OPERATIONAL_PRIVATE purpose until a real Operations/Crew association is separately designed.
- No CMS page builder or arbitrary HTML/CSS/JS upload.
- No direct public bucket delivery or generic cross-domain asset reuse.
- No production activation before the target preflight and provider/scanner gates pass.
- No edits to frozen baseline/design documents as part of implementation PRs.
