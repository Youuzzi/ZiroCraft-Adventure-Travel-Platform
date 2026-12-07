# SG-008 Runtime Implementation Specification V1

> Status: **DOCUMENTATION BASELINE — DATABASE ENFORCEMENT MERGED; RUNTIME NOT IMPLEMENTED.** This living specification translates the frozen SG-008 design and the merged database baseline into provider-neutral runtime, storage, scanner, delivery, and integration requirements. It does not replace or amend frozen documents.

## 1. Authority and source of truth

Authority order:
1. Frozen [SG-008 CMS Media Purpose and Domain Isolation Design V1](./sg-008-cms-media-purpose-isolation-design.md).
2. Frozen [CMS Runtime Implementation Specification](./cms-runtime-implementation-specification.md).
3. Frozen [CMS/Catalog API Contract](../api/api-contracts-cms-catalog-scheduling-v1.md).
4. Frozen [Backend Authorization Matrix](./backend-authorization-matrix.md), [Backend Module Integration Contracts](./backend-module-integration-contracts.md), and [Backend Testing Specification](./backend-testing-specification.md).
5. Current Prisma schema and migrations on `main`, including SG-008 migration.
6. This document for provider-neutral runtime sequencing and operational details.

A discrepancy against a higher-authority source is a stop-and-propose event. Do not silently alter purpose taxonomy, visibility, ownership, API boundaries, schema constraints, or permission contracts.

## 2. Scope and non-goals

### In scope
- Shared media infrastructure ports and metadata lifecycle.
- Domain-scoped upload intent creation, completion, attachment/claim, read, and delivery.
- Private quarantine storage, immutable object versioning, server verification, authenticated malware scanning, and fail-closed behavior.
- CMS/Catalog public delivery gates and cache invalidation.
- Payment/Refund/Finance restricted proof and attachment claims.
- Cleanup, retention, retries, reconciliation, observability, and security runbooks.
- Frontend integration behavior through the existing domain-specific API contracts.

### Explicit non-goals
- Generic public `/media` upload/list/attach endpoint.
- Client-selected purpose, visibility, ownership, storage key, scan status, or public URL.
- KTP/RestrictedEvidence storage or delivery through MediaAsset.
- Public delivery of financial proof or expense attachments.
- Vendor-specific bucket names, headers, SDKs, or CDN URLs in API contracts.
- Production activation before target preflight, provider/scanner verification, security gates, and E2E evidence.

## 3. Canonical purpose and visibility policy

The only V1 purposes are:
- `CMS_CONTENT`
- `CATALOG_CONTENT`
- `PAYMENT_PROOF`
- `REFUND_PROOF`
- `EXPENSE_ATTACHMENT`

`OPERATIONAL_PRIVATE` is excluded until a real Operations/Crew association exists. `PUBLIC_CONTENT` is a superseded proposal and must not be reintroduced. KTP/RestrictedEvidence remains a separate encrypted subsystem.

| Purpose | Owner domain | Default visibility | Public delivery |
|---|---|---|---|
| CMS_CONTENT | CMS | PUBLIC only when intentionally published; otherwise PRIVATE | Only CLEAN + PUBLIC + referenced by current published revision + allowed usage |
| CATALOG_CONTENT | Catalog | PUBLIC only when intentionally published; otherwise PRIVATE | Only CLEAN + PUBLIC + referenced by current published revision + allowed usage |
| PAYMENT_PROOF | Payment | RESTRICTED | Never |
| REFUND_PROOF | Refund | RESTRICTED | Never |
| EXPENSE_ATTACHMENT | Finance | RESTRICTED | Never |

The server derives purpose and visibility from the authenticated domain use case and target resource. The browser cannot choose or override them. Purpose is immutable after creation. Visibility changes require owner authorization and must preserve current publication invariants.

## 4. Logical runtime architecture

Use the existing NestJS modular monolith and Prisma/PostgreSQL. These are logical boundaries, not a requirement to create one endpoint or generic media module per purpose.

| Logical component/port | Responsibility |
|---|---|
| MediaStoragePort | Create one-object private upload target; verify exact immutable object version; read exact bytes for scanning; delete exact version idempotently; provide opaque delivery reference |
| MediaScanPort / Worker | Scan exact verified object version; authenticate worker identity; emit terminal outcome and provenance |
| MediaAssetRepository | Persist/query metadata, purpose, visibility, owner/target associations; never expose credentials/raw keys |
| MediaIntentService | Enforce intent lifecycle and purpose/target binding; coordinate domain calls |
| MediaDeliveryService | Enforce purpose, visibility, CLEAN state, publication revision, usage role, and resource scope |
| Outbox / Cleanup Worker | Durable scan, deletion, retry, and reconciliation jobs |
| Domain application services | CMS, Catalog, Payment, Refund, and Finance own intent creation, attach/claim, and authorization |

External storage and scanner calls must occur outside PostgreSQL transactions. Use an outbox to bridge committed database state and asynchronous provider work. Never hold row locks while making network calls.

## 5. Accepted provider-neutral engineering direction

The following is the accepted ZiroCraft engineering baseline; actual vendors remain open until capability comparison and staging proof:

1. **Object storage:** private-by-default, versioned object storage (S3-compatible API preferred for portability), exact immutable version/generation read/scan/delete, short-lived single-object write-only upload capability, quarantine separate from public delivery, encryption at rest. Lifecycle rules are safety nets, never the authority for domain deletion.
2. **Malware scanning:** asynchronous authenticated worker scans the exact pinned object version after server-side byte/MIME/checksum verification. Only trusted scanner identity can produce CLEAN/REJECTED. Timeout, outage, malformed response, or uncertain result remains blocked/retryable (fail closed); preserve engine/version/result provenance.
3. **CDN/delivery:** CDN serves only approved CLEAN public CMS/Catalog safe variants. Keep origin private and restrict access to delivery layer. Financial proof/attachments and Restricted Evidence never use public CDN. Support purge/invalidation on unpublish, replacement, revocation, and deletion.
4. **Encryption/KMS:** managed KMS with envelope encryption for Restricted Evidence and sensitive private data where required. Keys are wrapped, versioned, scoped, and rotatable; master keys never enter source, DB, logs, or browser. Define recovery/restore and key-loss procedures.
5. **Monitoring:** structured metrics/logs/traces and alerts for API/DB errors, storage latency/availability, upload failures, scanner queue age/failures, worker retries/dead letters, CDN origin/cache anomalies, retention/deletion backlog, reconciliation drift, KMS errors, and backup/restore. Redact PII, evidence bytes, secrets, signed URLs, and raw storage keys.
6. **Retention:** category/purpose-based configurable policies, not one global TTL. Each policy records category/purpose, trigger, duration, legal basis/owner, deletion action, backup-expiry behavior, and exceptions. Legal Hold blocks deletion across primary storage and downstream cleanup; release is authorized/audited. Propagate deletion through DB metadata, exact object versions, derived variants, caches, and backup lifecycle. Durations remain NUN/legal-owner decisions.

## 6. Provider and target preflight gates

Before any runtime activation:

1. Execute `packages/database/prisma/preflight/sg008_media_asset_purpose_preflight.sql` with a read-only credential against every populated target database. CI execution against an empty database validates SQL syntax/behavior only; it is not a target-data preflight.
2. Inventory actual object storage: objects, keys, versions/generations, metadata, MIME, sizes, checksums, references, duplicate/cross-purpose usage, and orphan objects.
3. Select/provision a private quarantine storage provider supporting exact immutable version/generation reads and deletes, one-object write-only upload capabilities, private-by-default access, and lifecycle controls.
4. Select/provision a malware scanner supporting exact object-version scanning, authenticated results, engine/version/result provenance, timeout handling, and fail-closed semantics.
5. Decide public delivery/CDN architecture, cache invalidation, private signed read strategy, and origin access control.
6. Provision least-privilege application, scanner, and cleanup identities; secrets management/rotation; monitoring; backup; incident response; and deletion retry.
7. Produce a versioned provider capability manifest and record tested configuration without storing secrets.

Do not infer a provider from an SDK already present in the repository. Vendor selection is a separate infrastructure decision; it does not reopen the frozen purpose/schema/API design.

## 7. File policy and verification

Use one shared server-side policy configuration. UI hints, API validation, storage capability, scanner, and tests must consume the same effective policy.

| Purpose group | Allowed formats | Maximum |
|---|---|---|
| CMS_CONTENT / CATALOG_CONTENT | JPEG, PNG | 10 MiB; image edge <= 12,000 px and total <= 40 MP |
| PAYMENT_PROOF / REFUND_PROOF / EXPENSE_ATTACHMENT | JPEG, PNG, PDF | 10 MiB; PDF <= 20 pages |

Reject HEIC, SVG, GIF/animated images, archives, executables, office macro files, unknown or mismatched MIME/extension, malformed files, password-protected or active-content PDFs, decompression bombs, and scanner threats. Do not trust filename extension or browser MIME. Validate actual bytes and format server-side. Strip image EXIF/location metadata and generate delivery-safe image variants as required by the frozen SG-008 design. The adapter/processing pipeline must preserve the immutable original for verification and scanning, record the derived variant relationship, and prove that public delivery serves only the approved safe variant.

Upload capability baseline:
- 15 minutes.
- One object only.
- Write-only; no list/read/overwrite.
- Exact server-generated object key and immutable version/generation.
- No public ACL.
- The capability TTL expiring after a verified UPLOADED state does not invalidate an already verified object.
- Client never receives storage key, bucket URL, scanner credentials, or a permanent download URL.

## 8. Canonical upload lifecycle

### 8.1 Create intent
A domain-specific application use case authorizes actor/resource/purpose, validates declared file metadata and policy, then commits one transaction:
- Create MediaAsset in `PENDING_SCAN` with server-generated opaque storage key, purpose, visibility, owner/target binding and immutable metadata envelope.
- Create MediaAssetUploadIntent in `AUTHORIZED`.
- Append AuditEvent and OutboxMessage.
- Commit before requesting upload target from storage provider.

After commit, MediaStoragePort returns a short-lived one-object write-only upload target in private quarantine. If target creation fails, revoke the intent and enqueue cleanup; retry with the same idempotency key returns the same logical intent or deterministic conflict.

### 8.2 Verify completion
The domain-specific complete endpoint asks the server to verify upload; it does not accept client assertions as proof. Outside a DB transaction:
- Verify object exists at the expected opaque key.
- Pin exact object version/generation.
- Read actual bytes and verify size, MIME, checksum, format, and policy limits.
- Reject overwrite/version ambiguity or mismatch.
- Ensure the same object version will be scanned.

Then in one transaction lock intent then asset, transition `AUTHORIZED -> UPLOADED`, retain `PENDING_SCAN`, and enqueue scanner job plus audit. Repeated completion with identical verified object is idempotent; different bytes/version/checksum is rejected.

### 8.3 Scan
Authenticated scanner worker reads the exact pinned immutable object version. It may transition scan state to `CLEAN`, `REJECTED`, or `QUARANTINED`, with server-generated scan timestamp, engine, version, and result code. Scanner errors/timeouts remain blocked and retryable; they never become CLEAN. Only the dedicated scanner identity may update scan status; normal application DB role cannot.

### 8.4 Attach/claim
- CMS/Catalog may attach only CLEAN assets whose purpose and owner/target are correct for that domain and allowed usage role.
- Payment/Refund/Finance claim only their exact domain purpose and target; one-time claims are atomic with the source association.
- Financial proof/attachment claim remains blocked with retryable `MEDIA_SCAN_PENDING` until CLEAN; do not create the source association or mark intent CLAIMED before the scan is trusted.
- A purpose cannot be changed to make an asset fit another domain. Upload a new asset under the correct purpose.
- Association and target integrity is enforced by database constraints/triggers already merged; application services must still validate and return stable domain errors.

## 9. Domain API integration

Keep the exact routes and DTO contracts in [CMS/Catalog API Contract](../api/api-contracts-cms-catalog-scheduling-v1.md) and [Booking/Payment API Contract](../api/api-contracts-booking-payment-v1.md). No generic media endpoint is permitted.

| Domain | Intent / completion / claim path | Purpose | Visibility |
|---|---|---|---|
| CMS | Existing `POST /admin/cms/media/upload-intents`, `POST /admin/cms/media/{mediaAssetId}/complete`, list/read/attach routes | CMS_CONTENT | Server-derived |
| Catalog | Existing `POST /admin/catalog/media/upload-intents`, `POST /admin/catalog/media/{mediaAssetId}/complete`, list/read/attach routes | CATALOG_CONTENT | Server-derived |
| Payment | `POST /public/bookings/{bookingReference}/payment-proof-upload-intents`, then payment-submission flow | PAYMENT_PROOF | RESTRICTED |
| Refund | Refund payout-attempt proof upload intent and payout-attempt completion flow | REFUND_PROOF | RESTRICTED |
| Finance | `POST /admin/finance/expenses/{expenseId}/attachment-upload-intents`, then attachment association route | EXPENSE_ATTACHMENT | RESTRICTED |

The precise request/response/error shapes remain owned by their canonical API documents. Any missing field or semantic conflict must be raised as a contract discrepancy, not invented in frontend or runtime code.

## 10. Public and restricted delivery

### 10.1 Public CMS/Catalog
Public delivery requires all of:
- Purpose is CMS_CONTENT or CATALOG_CONTENT.
- Visibility is PUBLIC.
- Scan status is CLEAN.
- Asset is associated with a currently published revision/resource.
- Usage role is allowed by that resource and revision.
- Current authorization/publication checks succeed.

A draft, preview, unpublished, superseded, pending-scan, rejected, quarantined, private, detached, or stale-revision asset is never publicly delivered. CMS and Catalog cannot list/read/attach one another's assets.

### 10.2 Restricted financial assets
PAYMENT_PROOF, REFUND_PROOF, and EXPENSE_ATTACHMENT are never public. Binary read is separate from metadata read, requires the specific domain permission and resource scope, and is audited. Return short-lived read access only after authorization; never persist or log signed read URLs.

### 10.3 Restricted Evidence
RestrictedEvidenceRecord and temporary KTP uploads are not MediaAsset and cannot be listed, attached, searched, or delivered through this subsystem. No shared generic media query may return them.

## 11. Cleanup, retention, and recovery

Cleanup is a stateful domain operation, not blind bucket lifecycle deletion:
1. Select expired/revoked/unclaimed candidates with bounded batches.
2. Lock and conditionally reserve the intent row as `DELETING` only if not claimed and not under Legal Hold.
3. Commit reservation before external delete.
4. Delete the exact pinned object version idempotently.
5. Mark `DELETED` after confirmed deletion/reconciliation.
6. On failure, retain `DELETING` and retry; never make it claimable again.
7. Reconcile object-store inventory against DB metadata and associations.

Claim and cleanup races must have a single DB-mediated winner. If claim commits first, deletion reservation fails. If deletion reservation commits first, claim fails. Legal Hold always blocks deletion. Retention duration and deletion authorization are domain/legal policy gates, not invented by storage lifecycle rules.

Rollback must preserve database consistency and allow safe retries. Do not delete a newer object version or any object already claimed by a financial source/published revision. Orphan cleanup must be report-only until its safety is proven.

## 12. Security and privacy requirements

- Purpose and owner are server-derived; purpose immutable.
- Least privilege: application role cannot set scan status; scanner role can update only scan outcome fields; storage credentials are scoped by operation/prefix/object and environment.
- No public bucket/object ACL; no browser read/list/overwrite capability.
- Authenticated worker identity and provenance required for scan outcome.
- Secrets never in source, logs, DB metadata, audit payloads, or client bundles.
- Restrict signed URL TTL, audience, method, object, and content headers.
- Validate Origin/CSRF and authorization at domain endpoints.
- Prevent IDOR/cross-tenant/cross-domain reads and writes; use resource scope and exact target binding.
- Audit intent create/revoke, completion, scan result, attach/claim, restricted read, visibility change, publish/unpublish, delete reservation, delete completion, and administrative override.
- Never expose storage keys, bucket names, scanner internals, proof bytes, or sensitive provider response details in public DTOs/errors.
- Define key/secret rotation, incident response, backup/restore, cache invalidation, and provider outage procedures before go-live.

## 13. Runtime sequence

1. Complete populated target database and object-storage preflight.
2. Provision and verify provider-neutral storage/scanner/delivery capabilities.
3. Implement ports and adapter contract tests.
4. Implement intent creation and object verification lifecycle.
5. Implement authenticated scan worker, outbox retry, and state transitions.
6. Implement cleanup reservation, exact-version delete, retention, and reconciliation.
7. Implement CMS/Catalog scoped list/read/attach and publication integration.
8. Implement Payment/Refund/Finance restricted proof/attachment integration.
9. Implement public delivery and cache invalidation.
10. Complete security, concurrency, PostgreSQL, API, frontend, and E2E tests.
11. Enable runtime gradually only after release gates and operational sign-off.

## 14. Acceptance evidence required before activation

- Read-only preflight on each populated target DB and versioned storage inventory.
- Storage adapter tests for write-only upload, private access, immutable version, actual byte verification, exact-version read/delete, idempotent deletion, and outage behavior.
- Scanner tests for clean/rejected/quarantined, malformed files, timeout, outage, duplicate jobs, provenance, and retry.
- DB tests for immutable purpose, all purpose/association guards, one-time financial claims, source binding, publication gate, and cleanup/claim concurrency.
- Authorization tests for every domain and purpose; negative cross-domain and IDOR cases.
- Public delivery tests for draft/stale/private/unscanned/rejected assets and cache invalidation.
- Restricted financial read tests with separate metadata/binary permissions and audit.
- Frontend tests for upload progress, retry, expiry, pending scan, rejection, and no client-controlled purpose/status.
- E2E tests across CMS, Catalog, Payment, Refund, and Finance source workflows.
- Runbooks exercised for storage/scanner outage, stuck scan, failed delete, orphan object, cache leak, credential rotation, and incident containment.

## 15. Unresolved infrastructure/operations decisions

| Decision | Current status | Closure required |
|---|---|---|
| Decision | Current status | Closure required |
|---|---|---|
| Object storage provider | Vendor not selected; engineering direction accepted | Compare private/versioned storage and prove exact-version operations, scoped upload, restore, deletion |
| Malware scanner/provider | Vendor not selected; engineering direction accepted | Prove authenticated exact-version scan, provenance, fail-closed timeout/retry |
| Public delivery/CDN | Vendor not selected; engineering direction accepted | Prove private origin, approved public variants, purge/invalidation, no private-file exposure |
| Encryption/KMS | Vendor not selected; managed KMS/envelope direction accepted | Prove key isolation, versioning, rotation, recovery, restore |
| Populated target DB preflight | Not executed | Read-only credential and target inventory |
| Existing object inventory | Not executed | Versioned manifest with object-to-row/association reconciliation |
| Retention/legal hold | Mechanism accepted; durations/legal authority pending | Configurable category policy, Legal Hold, audited deletion, backup expiry propagation; approved schedule before activation |
| Operational monitoring | Engineering direction accepted; environment not provisioned | Define SLOs, alerts, worker ownership, dashboards, incident/runbook coverage and verify in staging |

These are implementation/provider gates, not reasons to alter the frozen SG-008 schema or API contract.

## 16. Related documents

- [SG-008 Design V1](./sg-008-cms-media-purpose-isolation-design.md)
- [SG-008 Runtime Implementation Plan](./sg-008-runtime-implementation-plan.md)
- [CMS Runtime Implementation Specification](./cms-runtime-implementation-specification.md)
- [CMS/Catalog API Contract](../api/api-contracts-cms-catalog-scheduling-v1.md)
- [Booking/Payment API Contract](../api/api-contracts-booking-payment-v1.md)
- [Backend Authorization Matrix](./backend-authorization-matrix.md)
- [Backend Testing Specification](./backend-testing-specification.md)
- [SG-001 / SG-008 Frontend Integration Specification](./sg-001-sg-008-frontend-integration-specification.md)
- [SG-001 / SG-008 Documentation and Test Traceability](./sg-001-sg-008-documentation-and-test-traceability.md)
