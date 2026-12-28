import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { FinanceOverviewService } from '../../../../src/modules/finance-overview/finance-overview.service.js';

const enabled = Boolean(process.env.DATABASE_URL);

describe.skipIf(!enabled)('FinanceOverviewService PostgreSQL integration', () => {
  const prisma = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const service = enabled
    ? new FinanceOverviewService(prisma)
    : (undefined as unknown as FinanceOverviewService);

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('executes every Finance source projection from one read-only database snapshot', async () => {
    const result = await service.getOverview({});
    expect(result.dataAsOf).toBeInstanceOf(Date);
    expect(result.currencyPolicy).toContain('IDR (Rupiah Indonesia)');
    expect(result.metricDateBases).toMatchObject({
      bookingValue: 'Booking.created_at',
      recognizedInflow: 'PaymentTransaction.received_at',
      refundOutflow: 'RefundPayout.paid_at',
      recordedExpenses: 'Expense.occurred_at (RECORDED only)',
      reconciliationStatus: 'ReconciliationRecord.reconciled_at',
    });
    expect(Object.values(result.metrics).every((value) => Array.isArray(value))).toBe(true);
  });
});
