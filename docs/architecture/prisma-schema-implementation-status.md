# Prisma Schema Implementation Status

## Current baseline

The first Prisma schema pass is generated from the canonical PostgreSQL Data Dictionary and includes Departure/Trip Execution, Private Trip Offer snapshots, CMS revision pointers/media snapshots, and generalized audit-event context.

- 95 Prisma models.
- 796 scalar columns.
- 90 single-column primary keys and 5 composite primary keys.
- 143 single-column FK relations and 6 composite owner/revision FK relations represented in Prisma.
- 86 representable unique constraints.
- PostgreSQL provider with Prisma 7's `prisma-client` generator and `@prisma/adapter-pg`.

The schema uses database-native PostgreSQL types for UUID, VARCHAR, CHAR, NUMERIC, TIMESTAMPTZ, DATE, JSONB, BYTEA, INET, and SMALLINT.

## CI verification\n\nThe merged schema head passed GitHub Actions CI: dependency installation, Prisma schema validation, Prisma Client generation, lint, typecheck, tests, and build. This validates the Prisma representation only; it does not validate the SQL-only constraints or a PostgreSQL migration.\n\n## Not yet migration-ready

The following items remain part of the engineering audit and must be completed before a baseline migration is approved:

1. Remaining composite FK constraints that enforce product/package/departure/booking/payment/refund ownership across multiple columns. CMS owner/revision pointers already use composite relations in Prisma.
2. Functional and partial unique indexes, including case-insensitive slugs, one accepted Private Trip Offer per request, one active capacity allocation per booking, one active cancellation request per booking, and one cover media item per product.
3. Remaining database CHECK constraints and status/category allowlists.
4. Operational query indexes from the DDL design.
5. Append-only protections, database runtime privileges, and retention/legal-hold enforcement boundaries.
6. PostgreSQL 18.7 integration verification, including clean database creation and migration replay.

Prisma models the CMS revision-owner composite relations. Other cross-domain composite constraints specified in the DDL design still require explicit SQL migration artifacts.

## Guardrails

- Do not generate or deploy a production migration from this first pass.
- Do not infer unresolved NUN cancellation/refund policy, retention durations, or other business rules.
- Keep immutable booking, payment, offer, departure-history, and evidence snapshots separate from mutable operational records.
- Preserve the approved 50% DP + 50% balance and FULL 100% payment contracts.
- Treat customer cancellation policy as pending NUN confirmation; operator cancellation remains the agreed 100% refund or no-cost reschedule choice.

## Next engineering sequence

1. Validate Prisma schema and generated client.
2. Reconcile every Prisma relation against the logical schema and DDL.
3. Add composite FK, functional/partial unique, CHECK, and index SQL.
4. Run PostgreSQL 18.7 integration tests from an empty database and replay the migration.
5. Finalize the three canonical schema documents against the migration.
6. Only then begin domain implementation beyond health/database foundation.
