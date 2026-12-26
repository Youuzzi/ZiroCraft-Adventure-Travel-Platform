import { Injectable, NotFoundException } from '@nestjs/common';
import { FinanceOverviewService } from './finance-overview.service.js';

const reportSpecs = {
  'booking-value': { metric: 'bookingValue', dateBase: 'bookingValue' },
  'recognized-inflow': { metric: 'recognizedInflow', dateBase: 'recognizedInflow' },
  'outstanding-obligation': { metric: 'outstandingObligation', dateBase: 'outstandingObligation' },
  'refund-outflow': { metric: 'refundOutflow', dateBase: 'refundOutflow' },
  'exceptional-refund-cash-out': { metric: 'exceptionalRefundCashOut', dateBase: 'exceptionalRefundCashOut' },
  'payment-exception-return-cash-out': { metric: 'paymentExceptionReturnCashOut', dateBase: 'paymentExceptionReturnCashOut' },
  'recorded-expenses': { metric: 'recordedExpenses', dateBase: 'recordedExpenses' },
  'finance-adjustments': { metric: 'financeAdjustments', dateBase: 'financeAdjustments' },
  'payment-exception-queue': { metric: 'paymentExceptionQueue', dateBase: 'paymentExceptionQueue' },
  'reconciliation-status': { metric: 'reconciliationStatus', dateBase: 'reconciliationStatus' },
} as const;

export type FinanceReportKey = keyof typeof reportSpecs;

@Injectable()
export class FinanceReportService {
  constructor(private readonly overview: FinanceOverviewService) {}

  async getReport(reportKey: string, filters: { from?: string; to?: string }) {
    const spec = reportSpecs[reportKey as FinanceReportKey];
    if (!spec) throw new NotFoundException({ code: 'FINANCE_REPORT_NOT_FOUND' });

    const snapshot = await this.overview.getOverview(filters);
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
