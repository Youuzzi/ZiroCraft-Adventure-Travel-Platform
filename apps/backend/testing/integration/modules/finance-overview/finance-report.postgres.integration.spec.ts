import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { FinanceOverviewService } from '../../../../src/modules/finance-overview/finance-overview.service.js';
import { FinanceReportService } from '../../../../src/modules/finance-overview/finance-report.service.js';

const enabled = Boolean(process.env.DATABASE_URL);

describe.skipIf(!enabled)('FinanceReportService PostgreSQL integration', () => {
  const prisma = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const overview = enabled
    ? new FinanceOverviewService(prisma)
    : (undefined as unknown as FinanceOverviewService);
  const reports = enabled
    ? new FinanceReportService(overview)
    : (undefined as unknown as FinanceReportService);

  beforeAll(async () => {
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('projects a report from the canonical Finance read-only PostgreSQL snapshot', async () => {
    const report = await reports.getReport('recorded-expenses', {});
    expect(report.reportKey).toBe('recorded-expenses');
    expect(report.dataAsOf).toBeInstanceOf(Date);
    expect(report.metricDateBase).toBe('Expense.occurred_at (RECORDED only)');
    expect(report.currencyPolicy).toContain('IDR (Rupiah Indonesia)');
    expect(Array.isArray(report.rows)).toBe(true);
  });
});
