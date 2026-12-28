import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { CrewProfilesService } from '../../../../src/modules/operations/crew-profiles/crew-profiles.service.js';
import { CrewRosterService } from '../../../../src/modules/operations/crew-roster/crew-roster.service.js';
import { ExpenseService } from '../../../../src/modules/expense/expense.service.js';
import { FinanceAdjustmentService } from '../../../../src/modules/finance-adjustment/finance-adjustment.service.js';

const enabled = Boolean(process.env.DATABASE_URL);
const audit = new AuditService();
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'm2e-m3e-m3f-postgres-integration',
});

describe.skipIf(!enabled)('M2E/M3E/M3F PostgreSQL concurrency integration', () => {
  const dbA = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const dbB = enabled ? new PrismaService() : (undefined as unknown as PrismaService);

  beforeAll(async () => {
    await Promise.all([dbA.$connect(), dbB.$connect()]);
  });

  afterAll(async () => {
    await Promise.all([dbA.$disconnect(), dbB.$disconnect()]);
  });

  it('serializes CrewProfile deactivation against a concurrent Departure roster create', async () => {
    const userId = randomUUID();
    const email = `m2e-race-${userId}@example.test`;
    const productId = randomUUID();
    const departureId = randomUUID();

    await dbA.$transaction(async (tx) => {
      // The legacy TravelProduct revision-pointer trigger contains an ambiguous-column
      // reference on DRAFT inserts. This fixture inserts a structurally valid parent
      // graph with session-local trigger bypass; all M2E operations under test run
      // with normal triggers and constraints enabled.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
        VALUES (${userId}::uuid, ${email}, ${email}, 'M2E Race Fixture', 'not-a-login-hash', 'ACTIVE')
      `;
      await tx.$executeRaw`
        INSERT INTO travel_products (id, slug, participation_type, status)
        VALUES (${productId}::uuid, ${'m2e-race-' + productId}, 'OPEN_TRIP', 'DRAFT')
      `;
      await tx.$executeRaw`
        INSERT INTO departures (
          id, departure_reference, travel_product_id, starts_at, ends_at,
          booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated
        ) VALUES (
          ${departureId}::uuid, ${'M2E-' + departureId}, ${productId}::uuid,
          NOW() + INTERVAL '30 days', NOW() + INTERVAL '31 days',
          NOW(), NOW() + INTERVAL '29 days', 'DRAFT', 'PARTICIPANT', 10, 0
        )
      `;
    });

    const profiles = new CrewProfilesService(dbA, audit);
    const roster = new CrewRosterService(dbB, audit);
    const profile = await profiles.create(
      {
        fullName: 'M2E Concurrent Crew',
        publicBio: 'Concurrency fixture',
      },
      `profile-create-${randomUUID()}`,
      userId,
      context(),
    );

    const outcomes = await Promise.allSettled([
      roster.create(
        departureId,
        { crewProfileId: profile.id, roleLabel: 'Guide' },
        `roster-create-${randomUUID()}`,
        userId,
        context(),
      ),
      profiles.deactivate(
        profile.id,
        'Crew no longer available',
        `profile-deactivate-${randomUUID()}`,
        userId,
        context(),
      ),
    ]);

    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rows = await dbA.$queryRaw<Array<{ status: string; roster_count: number }>>`
      SELECT profile.status,
        (SELECT count(*)::int FROM departure_crew_roster_entries entry
          WHERE entry.crew_profile_id = profile.id) AS roster_count
      FROM crew_profiles profile
      WHERE profile.id = ${profile.id}::uuid
    `;
    expect(rows).toHaveLength(1);
    if (rows[0]?.status === 'ACTIVE') {
      expect(rows[0].roster_count).toBe(1);
    } else {
      expect(rows[0]?.status).toBe('INACTIVE');
      expect(rows[0]?.roster_count).toBe(0);
    }
  });

  it('allows only one concurrent Expense void and one logical AuditEvent', async () => {
    const userId = randomUUID();
    const email = `m3e-race-${userId}@example.test`;
    const categoryId = randomUUID();
    const expenseId = randomUUID();
    await dbA.$executeRaw`
      INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
      VALUES (${userId}::uuid, ${email}, ${email}, 'M3E Race Fixture', 'not-a-login-hash', 'ACTIVE')
    `;
    await dbA.$executeRaw`
      INSERT INTO expense_categories (id, code, name, is_active)
      VALUES (${categoryId}::uuid, ${'M3E_' + categoryId.replaceAll('-', '')}, 'M3E Race Fixture', TRUE)
    `;
    await dbA.$executeRaw`
      INSERT INTO expenses (
        id, expense_category_id, amount, currency, occurred_at, description, status, created_by_user_id
      ) VALUES (
        ${expenseId}::uuid, ${categoryId}::uuid, 75000.00, 'IDR', NOW(),
        'M3E concurrent void fixture', 'RECORDED', ${userId}::uuid
      )
    `;

    const serviceA = new ExpenseService(dbA, audit);
    const serviceB = new ExpenseService(dbB, audit);
    const outcomes = await Promise.allSettled([
      serviceA.voidExpense(
        expenseId,
        'Concurrent duplicate void request',
        `void-a-${randomUUID()}`,
        userId,
        context(),
      ),
      serviceB.voidExpense(
        expenseId,
        'Concurrent duplicate void request',
        `void-b-${randomUUID()}`,
        userId,
        context(),
      ),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);

    const rows = await dbA.$queryRaw<Array<{ status: string; audit_count: number }>>`
      SELECT expense.status,
        (SELECT count(*)::int FROM audit_events event
          WHERE event.entity_type = 'EXPENSE' AND event.entity_id = expense.id
            AND event.action = 'EXPENSE_VOIDED') AS audit_count
      FROM expenses expense WHERE expense.id = ${expenseId}::uuid
    `;
    expect(rows[0]?.status).toBe('VOIDED');
    expect(rows[0]?.audit_count).toBe(1);
  });

  it('allows only one concurrent full FinanceAdjustment reversal', async () => {
    const userId = randomUUID();
    const email = `m3f-race-${userId}@example.test`;
    const categoryId = randomUUID();
    const expenseId = randomUUID();
    await dbA.$executeRaw`
      INSERT INTO users (id, email, normalized_email, display_name, password_hash, status)
      VALUES (${userId}::uuid, ${email}, ${email}, 'M3F Race Fixture', 'not-a-login-hash', 'ACTIVE')
    `;

    await dbA.$executeRaw`
      INSERT INTO expense_categories (id, code, name, is_active)
      VALUES (${categoryId}::uuid, ${'M3F_' + categoryId.replaceAll('-', '')}, 'M3F source fixture', TRUE)
    `;
    await dbA.$executeRaw`
      INSERT INTO expenses (
        id, expense_category_id, amount, currency, occurred_at, description, status, created_by_user_id
      ) VALUES (
        ${expenseId}::uuid, ${categoryId}::uuid, 10000.00, 'IDR', NOW(),
        'M3F source context fixture', 'RECORDED', ${userId}::uuid
      )
    `;

    const serviceA = new FinanceAdjustmentService(dbA, audit);
    const serviceB = new FinanceAdjustmentService(dbB, audit);
    const source = await serviceA.create(
      {
        referenceType: 'EXPENSE',
        referenceId: expenseId,
        amount: '25000',
        reason: 'Create concurrency reversal source',
      },
      `adjustment-source-${randomUUID()}`,
      userId,
      context(),
    );

    const outcomes = await Promise.allSettled([
      serviceA.create(
        {
          reversalOfAdjustmentId: source.id,
          reason: 'Concurrent full reversal request A',
        },
        `reversal-a-${randomUUID()}`,
        userId,
        context(),
      ),
      serviceB.create(
        {
          reversalOfAdjustmentId: source.id,
          reason: 'Concurrent full reversal request B',
        },
        `reversal-b-${randomUUID()}`,
        userId,
        context(),
      ),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);

    const rows = await dbA.$queryRaw<Array<{ reversal_count: number; audit_count: number }>>`
      SELECT
        (SELECT count(*)::int FROM finance_adjustments
          WHERE reversal_of_adjustment_id = ${source.id}::uuid) AS reversal_count,
        (SELECT count(*)::int FROM audit_events
          WHERE entity_type = 'FINANCE_ADJUSTMENT'
            AND entity_id IN (
              SELECT id FROM finance_adjustments
              WHERE id = ${source.id}::uuid OR reversal_of_adjustment_id = ${source.id}::uuid
            )
            AND action IN ('FINANCE_ADJUSTMENT_CREATED', 'FINANCE_ADJUSTMENT_REVERSED')) AS audit_count
    `;
    expect(rows[0]?.reversal_count).toBe(1);
    expect(rows[0]?.audit_count).toBe(2);
  });
});
