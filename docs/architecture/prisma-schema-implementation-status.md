# Prisma Schema and Migration Implementation Status

## Current canonical inventory

The Prisma schema and SQL migrations are generated/reconciled against the canonical PostgreSQL Logical Schema, Data Dictionary, DDL Design, and Status Lifecycle Catalog.

- 95 Prisma models.
- 796 scalar columns.
- 84 Prisma-representable unique constraints.
- 143 single-column FK relations and 6 composite CMS owner/revision FK relations represented in Prisma.
- PostgreSQL provider with Prisma 7 and @prisma/adapter-pg.
- 95/95 table names and 796/796 column names match between Data Dictionary and Prisma.

## Migration chain

1. `20261205080000_initial_schema` — Prisma-generated baseline: all tables, primary keys, Prisma unique constraints, and Prisma-representable FKs.
2. `20261205090000_integrity_constraints` — SQL integrity layer:
   - 24 additional cross-domain composite FKs.
   - 20 partial/functional unique indexes.
   - 37 operational indexes.
   - 160 row-local CHECK constraints.
   - 28 triggers/functions for append-only facts, one-time attempt finalization, published CMS revision/media immutability, outbox payload immutability, and policy version protection.

The full migration chain successfully applied to a clean PostgreSQL 18.7 database in GitHub Actions CI. Prisma validation, Prisma Client generation, migration deploy, lint, typecheck, tests, and build all passed.

## What this proves — and what it does not

Verified:
- Prisma schema parses and generates a client.
- Both migrations apply from an empty PostgreSQL 18.7 database.
- SQL syntax, FK target keys, CHECK expressions, indexes, triggers, and functions are accepted by PostgreSQL during migration.
- Repository tests and application build pass.

Not yet verified:
- Every expected constraint/index/trigger is present in pg_catalog after migration (catalog assertion suite).
- All trigger behaviors and forbidden transitions through dedicated database integration tests.
- Concurrent capacity allocation, Offer conversion, payment recognition, refund ceiling, reconciliation, Outbox retry, and retention/Legal Hold workflows.
- Upgrade path from an earlier deployed schema.
- Seed/reference-data and production deployment/rollback strategy.
- Query plans for critical Admin/public workloads.

## Next engineering gates

1. Add pg_catalog assertions for the expected 95 tables, FKs, unique/partial indexes, CHECK constraints, and triggers.
2. Add PostgreSQL integration tests for all critical constraints and trigger behavior, including negative cases.
3. Add transaction/concurrency tests for Departure capacity, Private Trip conversion, payment stage uniqueness, refund ceilings, reconciliation, and Outbox idempotency.
4. Add seed/reference data only where it is platform-owned; never seed NUN content, package prices, Meeting Points, or refund policy assumptions.
5. Prepare production backup, migration rollout, monitoring, and rollback procedure before any live deployment.

## Business-policy boundary

The migration does not decide unresolved NUN policies: participant-side refund eligibility/amount, capacity release after participant cancellation, DP-to-Booking confirmation threshold, under/overpayment handling, or retention duration per data category. Technical allowlists and integrity constraints are final for V1; policy outcomes remain explicit configuration or future business decisions.
