# SG-004 Documentation Closure Review

> **HISTORICAL CLOSURE REVIEW — SUPERSEDED BY CONTROLLED AMENDMENT PR #60.** All HOLD statements, NUN decision gates, and next actions below reflect the original planned/actual automation proposal and are historical only. PR #60 removed the CrewRole catalogue, confirmation/availability workflow, overlap/buffer automation, and TripExecution handoff from V1; the remaining minimal roster uses editable role labels and has no vocabulary blocker. Current authority is the [controlled amendment](./sg-003-sg-004-operational-simplification-amendment.md) and [minimal roster specification](./sg-004-minimal-departure-crew-roster-specification.md).


> Review scope: documentation consistency only. No Prisma migration, PostgreSQL trigger execution, concurrency test execution, Admin UI implementation, browser E2E, or production behavior is claimed.

## 1. Verdict

**SG-004 documentation package: COMPLETE.**  
**Historical review-time design status: HOLD — superseded by PR #60; the four automation decisions below are no longer active V1 gates.**

The original planned/actual automation package was a proposed design only. PR #60 replaced it with a minimal Departure roster contract; do not use the old automation rules or next actions as current V1 requirements.

## 2. Cross-document coverage

| Concern | Canonical source | Review result |
|---|---|---|
| Planned/actual domain, status lifecycle, source handoff | [SG-004 Design V1](./sg-004-planned-crew-assignment-design.md) and [Status/Lifecycle Catalog](../domain/status-lifecycle-catalog.md) | Planned/actual facts separated; unresolved PLANNED rows block start; no hard delete |
| API, expectedVersion, idempotency, domain errors | [Operations API Contract](../api/api-contracts-operations-finance-outbox-v1.md) | POST commands use Idempotency-Key; actual add/remove and planned transitions are explicit |
| Permission/resource scope and PII | [Backend Authorization Matrix](./backend-authorization-matrix.md) | Existing crew.read/manage/pii.read and operations.crew.assign/actual.manage/roles.manage permissions retained; CrewProfile is not User |
| Overlap and transaction lock order | [Transaction Specifications](../domain/transaction-specifications.md) | CrewRole/CrewProfile row locks, Departure/TripExecution ordering, atomic handoff, schedule revalidation, and history finalization documented |
| Proposed schema/types/constraints | [PostgreSQL Data Dictionary](../domain/postgresql-data-dictionary.md) and [Logical Schema](../domain/postgresql-logical-schema.md) | CrewRole, DepartureCrewAssignment, actual source composite link, soft removal, versioning, and TripExecution composite FK documented; not migrated |
| Cross-module ownership | [Backend Module Integration Contracts](./backend-module-integration-contracts.md) | Operations owns crew assignment; Scheduling uses Operations port; no direct cross-module writes |
| Test evidence targets | [Backend Testing Specification](./backend-testing-specification.md) | Stable `SG004-CREW-001..023` scenario IDs added |
| Data ownership and test mapping | [Backend Data Traceability](./backend-data-traceability.md) | OPS-007 maps to SG004-CREW scenarios and implementation status |
| Admin UI behavior | [SG-004 Frontend Integration Specification](./sg-004-frontend-integration-specification.md) | Planned/actual workflows, role catalogue, overlap, handoff, privacy, conflict, and accessibility documented |
| Workplan/readiness/indexes | Master workplan, readiness matrix, docs indexes | Updated to reflect documentation complete but design held |

## 3. Cross-document link audit

The closure review checked 16 canonical SG-004 design, API, transaction, schema, lifecycle, authorization, integration, test, frontend, readiness, workplan, and index files against the repository tree at review commit `5d870b89d23ef916e725a69ccf41aaacbef4e6df`. All 16 files were present and **0 broken relative Markdown links** were found. This is a documentation link/consistency audit only; it does not execute PostgreSQL migrations, overlap triggers, concurrency tests, runtime APIs, or browser E2E.

## 4. NUN policy gates — remain unresolved

1. Multiple roles for one CrewProfile on one Departure or one role only.
2. Crew confirmation: Admin confirmation after offline contact or a defined crew self-acceptance process.
3. Overlap buffer before/after a Departure interval; baseline is 0 minutes only until decided.
4. Exact CrewRole vocabulary and display labels.

No decision is inferred. Engineering recommendations are documented as proposals, not confirmed NUN rules.

## 5. Current-main and implementation boundary

- Current main has CrewProfile and actual CrewAssignment, but no CrewRole catalogue or DepartureCrewAssignment planned model.
- No Prisma schema, SQL migration, PostgreSQL overlap trigger, runtime API, Admin frontend, or E2E test is added/executed by this documentation package.
- Existing CrewAssignment remains execution-bound; planned staffing is not written into it before TripExecution.
- Historical proposal only: TripExecution start was once specified to reject unresolved PLANNED rows and copy CONFIRMED rows. This behavior is superseded and must not be implemented in V1.
- SG-003 mandatory READY is a conditional dependency only if NUN approves that policy. SG-003 documentation closure does not imply mandatory readiness approval.

## 6. Next actions

1. No further SG-004 planned/actual automation policy decisions remain active V1 gates; PR #60 removed those workflows.
2. Use the controlled amendment and minimal roster specification for any future roster implementation.
3. Keep SG-002 attendance as a separate workstream; it is not part of this historical closure review.
