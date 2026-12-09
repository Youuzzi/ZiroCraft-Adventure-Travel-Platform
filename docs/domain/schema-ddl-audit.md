# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit statis dan PostgreSQL migration/catalog CI terhadap main per 9 Desember 2026. Baseline sebelum SG-004 persistence update memiliki 100 Prisma models/tables, 876 scalar columns, dan delapan migrations; cabang implementasi ini menambahkan roster table dan Booker integrity guard sebagai migration kesembilan. Migration SG-003 menambahkan satu CHECK constraint tanpa menambah tabel atau kolom. Tidak ada production database deployment yang diklaim.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Prisma models / application tables | 101 (after SG-004 persistence migration) |
| Scalar columns in Prisma schema | 885 |
| Foreign keys | 191 (33 composite) |
| Non-primary unique indexes | 123 (26 partial/expression) |
| Operational indexes | 49 |
| CHECK constraints | 200 (includes SG-003, Booker name, and roster role guards) |
| User-defined triggers | 53 |
| SG-003 PRE_TRIP template scope | Rejected by CHECK; only ON_TRIP/POST_TRIP |
| SG-004 Departure roster table | Implemented in schema/migration; runtime API and Admin UI remain pending |

The logical schema, data dictionary, DDL design, Prisma schema, and migration chain are the source set for this audit. The new [Schema Design Reconciliation](../implementation/schema-design-reconciliation-identity-and-roster.md) documents known discrepancies and target migrations; it does not change the current physical schema. The migration/catalog CI proves a clean PostgreSQL 18.7 database can be migrated and the asserted constraints/indexes/triggers exist; it does not prove populated production data safety or runtime behavior.

## 2. Implemented schema milestones

- SG-001 checkout persistence is merged via PR #40: participant field extensions, Booker attestation, checkout contexts, participant slots, and temporary Restricted Evidence uploads.
- SG-008 media purpose isolation is merged via PR #46: MediaAsset purpose, MediaAssetUploadIntent, five-purpose allowlist, typed financial targets, association-purpose guards, publication guards, and one-time financial claims.
- SG-003 scope closure migration `20261208100000_sg003_execution_checklist_scopes` adds `operational_checklists_scope_v1_ck`. Migration fails closed if legacy or unknown scope values exist; it does not delete or silently reclassify rows.
- SG-004 DepartureCrewRosterEntry persistence is implemented as a separate administrative roster table; execution-bound CrewAssignment remains unchanged. Booker full_name now has a non-blank CHECK with a fail-closed migration preflight.

## 3. Key schema boundaries

### Booking and Restricted Evidence
- BookingParticipant identity is not a User account.
- Current SG-001 checkout upload context/slot records are ephemeral intake state; NUN V1 KTP_FRONT is claimed into RestrictedEvidenceRecord.
- Current KTP/NIK/ktp_address constraints are NUN V1-specific physical behavior and remain a known Core-reuse discrepancy until the policy-driven identity-document migration is implemented.
- Target Core design uses a generic identity document type, issuer context where required, encrypted identity reference, generic registered address, and policy-defined restricted evidence requirements.
- Restricted Evidence remains encrypted/private and is never MediaAsset.

### CMS, Catalog, and financial media
- MediaAsset purpose allowlist: CMS_CONTENT, CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT.
- CMS and Catalog assets are separate purpose domains. Financial evidence is private/restricted.
- OPERATIONAL_PRIVATE is excluded until a real Operations/Crew association exists.

### Operations and Crew
- operational_checklists.scope is ON_TRIP or POST_TRIP only; no PRE_TRIP preparation/readiness model exists.
- ChecklistRecord remains execution-bound to TripExecution.
- CrewProfile and CrewAssignment are existing models; CrewAssignment remains execution-bound.
- The minimal Departure crew roster is a separately defined record contract, not an extension of CrewAssignment; its persistence migration is not yet implemented. Target table/constraints and history snapshot behavior are now defined in the schema reconciliation design.

## 4. CI verification boundary

The current main CI path validates Prisma schema/client generation, clean PostgreSQL migration deployment, catalog assertions, SG-008 media-purpose behavior probes, SG-003 checklist-scope assertion/probe, lint, typecheck, tests, and build. Main push CI #47930574976 passed; the later full successful schema-baseline validation is CI #47932644722. PR #62, #63, and #64 CI runs #48238102958, #48238600676, and #48238938738 each passed the full PostgreSQL migration/catalog, Prisma, lint, typecheck, test, and build pipeline after API, schema, and business/product documentation alignment; none of those PRs changed Prisma or migration files.

Not yet verified:
- populated target DB/storage preflight and object inventory;
- provider/scanner/CDN/KMS staging capability;
- runtime API/controller/frontend behavior;
- Departure crew roster API/UI and locked ACTIVE CrewProfile assignment transaction;
- Generic identity-document policy migration and NUN KTP compatibility behavior;
- Generic identity-document policy migration and NUN KTP compatibility behavior;
- concurrency/security/E2E tests for domain runtime;
- production backup/restore, monitoring, incident response, rollout, or rollback.

## 5. Decision

