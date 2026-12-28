import { Injectable, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import { FinanceOverviewService } from './finance-overview.service.js';

const reportSpecs = {
  'booking-value': { metric: 'bookingValue', dateBase: 'bookingValue' },
  'recognized-inflow': { metric: 'recognizedInflow', dateBase: 'recognizedInflow' },
  'outstanding-obligation': { metric: 'outstandingObligation', dateBase: 'outstandingObligation' },
  'refund-outflow': { metric: 'refundOutflow', dateBase: 'refundOutflow' },
  'exceptional-refund-cash-out': {
    metric: 'exceptionalRefundCashOut',
    dateBase: 'exceptionalRefundCashOut',
  },
  'payment-exception-return-cash-out': {
    metric: 'paymentExceptionReturnCashOut',
    dateBase: 'paymentExceptionReturnCashOut',
  },
  'recorded-expenses': { metric: 'recordedExpenses', dateBase: 'recordedExpenses' },
  'finance-adjustments': { metric: 'financeAdjustments', dateBase: 'financeAdjustments' },
  'payment-exception-queue': { metric: 'paymentExceptionQueue', dateBase: 'paymentExceptionQueue' },
  'reconciliation-status': { metric: 'reconciliationStatus', dateBase: 'reconciliationStatus' },
} as const;

export type FinanceReportKey = keyof typeof reportSpecs;
type FinanceOverviewSnapshot = Awaited<ReturnType<FinanceOverviewService['getOverview']>>;

@Injectable()
export class FinanceReportService {
  constructor(private readonly overview: FinanceOverviewService) {}

  async getReport(reportKey: string, filters: { from?: string; to?: string }) {
    return this.projectReport(reportKey, () => this.overview.getOverview(filters));
  }

  async getReportFromReader(
    reportKey: string,
    filters: { from?: string; to?: string },
    reader: Pick<PrismaService, '$transaction'>,
  ) {
    return this.projectReport(reportKey, () =>
      this.overview.getOverviewFromDatabase(reader, filters),
    );
  }

  private async projectReport(
    reportKey: string,
    loadSnapshot: () => Promise<FinanceOverviewSnapshot>,
  ) {
    const spec = reportSpecs[reportKey as FinanceReportKey];
    if (!spec) throw new NotFoundException({ code: 'FINANCE_REPORT_NOT_FOUND' });

    const snapshot = await loadSnapshot();
    return {
      reportKey,
      dataAsOf: snapshot.dataAsOf,
      dateFilters: snapshot.dateFilters,
      metricDateBase: snapshot.metricDateBases[spec.dateBase],
      currencyPolicy: snapshot.currencyPolicy,
      rows: snapshot.metrics[spec.metric],
    };
  }
}
