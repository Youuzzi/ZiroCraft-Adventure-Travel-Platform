# Audit Silang Skema Logis, Data Dictionary, dan Rancangan DDL

> Status: audit statis dan PostgreSQL migration/catalog CI terhadap main per 9 Desember 2026. Main memiliki 100 Prisma models/tables, 876 scalar columns, delapan migrations, dan SG-003 scope CHECK. Migration SG-003 menambahkan satu CHECK constraint tanpa menambah tabel atau kolom. Tidak ada production database deployment yang diklaim.

## 1. Hasil cakupan

| Pemeriksaan | Hasil |
|---|---:|
| Prisma models / application tables | 100 |
| Scalar columns in Prisma schema | 876 |
| Foreign keys | 187 (33 composite) |
| Non-primary unique indexes | 122 (25 partial/expression) |
| Operational indexes | 48 |
| CHECK constraints | 198 (197 main baseline + 1 SG-003 execution-scope constraint) |
| User-defined triggers | 53 |
| SG-003 PRE_TRIP template scope | Rejected by CHECK; only ON_TRIP/POST_TRIP |
| SG-004 Departure roster table | Not migrated; documented proposal only |
| SG-002 live attendance table | Not migrated; documented proposal only |

The logical schema, data dictionary, DDL design, Prisma schema, and migration chain are the source set for this audit. Any table/column mismatch must be resolved before implementation work proceeds. The migration/catalog CI proves a clean PostgreSQL 18.7 database can be migrated and the asserted constraints/indexes/triggers exist; it does not prove populated production data safety or runtime behavior.

## 2. Implemented schema milestones

- SG-001 checkout persistence is merged via PR #40: participant field extensions, Booker attestation, checkout contexts, participant slots, and temporary Restricted Evidence uploads.
- SG-008 media purpose isolation is merged via PR #46: MediaAsset purpose, MediaAssetUploadIntent, five-purpose allowlist, typed financial targets, association-purpose guards, publication guards, and one-time financial claims.
- SG-003 scope closure migration `20261208100000_sg003_execution_checklist_scopes` adds `operational_checklists_scope_v1_ck`. Migration fails closed if legacy or unknown scope values exist; it does not delete or silently reclassify rows.
- SG-004 DepartureCrewRosterEntry and SG-002 DepartureParticipantAttendance remain proposed schema gaps; neither is represented as a Prisma model/table on the current branch.

## 3. Key schema boundaries

### Booking and Restricted Evidence
- BookingParticipant identity is not a User account.
- Checkout upload context/slot records are ephemeral intake state; KTP is claimed into RestrictedEvidenceRecord.
- Restricted Evidence remains encrypted/private and is never MediaAsset.

### CMS, Catalog, and financial media
- MediaAsset purpose allowlist: CMS_CONTENT, CATALOG_CONTENT, PAYMENT_PROOF, REFUND_PROOF, EXPENSE_ATTACHMENT.
- CMS and Catalog assets are separate purpose domains. Financial evidence is private/restricted.
- OPERATIONAL_PRIVATE is excluded until a real Operations/Crew association exists.

### Operations and Crew
- operational_checklists.scope is ON_TRIP or POST_TRIP only; no PRE_TRIP preparation/readiness model exists.
- ChecklistRecord remains execution-bound to TripExecution.
- CrewProfile and CrewAssignment are existing models; CrewAssignment remains execution-bound.
- The minimal Departure crew roster is a proposed separate record, not an extension of CrewAssignment and not yet migrated.

## 4. CI verification boundary

The current main CI path validates Prisma schema/client generation, clean PostgreSQL migration deployment, catalog assertions, SG-008 media-purpose behavior probes, SG-003 checklist-scope assertion/probe, lint, typecheck, tests, and build. Main push CI #47930574976 passed; the later full successful schema-baseline validation is CI #47932644722. PR #62, #63, and #64 CI runs #48238102958, #48238600676, and #48238938738 each passed the full PostgreSQL migration/catalog, Prisma, lint, typecheck, test, and build pipeline after API, schema, and business/product documentation alignment; none of those PRs changed Prisma or migration files.

Not yet verified:
- populated target DB/storage preflight and object inventory;
- provider/scanner/CDN/KMS staging capability;
- runtime API/controller/frontend behavior;
- full Operations attendance and Departure crew roster migrations;
- concurrency/security/E2E tests for domain runtime;
- production backup/restore, monitoring, incident response, rollout, or rollback.

## 5. Decision

The database baseline is structurally aligned for SG-001 and SG-008. SG-003 removes the obsolete PRE_TRIP template scope at the database boundary. SG-004 DepartureCrewRosterEntry and SG-002 DepartureParticipantAttendance are documented schema proposals, not implemented Prisma models/tables. This audit is not a production readiness sign-off.
