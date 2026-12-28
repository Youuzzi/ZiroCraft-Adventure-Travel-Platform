import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceReportService } from '../../../../src/modules/finance-overview/finance-report.service.js';

const snapshot = {
  dataAsOf: new Date('2026-12-27T00:00:00.000Z'),
  dateFilters: { from: '2026-12-01T00:00:00.000Z', to: '2026-12-27T00:00:00.000Z' },
  metricDateBases: {
    bookingValue: 'Booking.created_at',
    recognizedInflow: 'PaymentTransaction.received_at',
    outstandingObligation: 'BookingParticipantDepartureAssignment.balance_due_at',
    refundOutflow: 'RefundPayout.paid_at',
    exceptionalRefundCashOut: 'RefundPayoutException.transferred_at (VERIFIED only)',
    paymentExceptionReturnCashOut:
      'PaymentExceptionResolution.resolved_at (final RETURN_FUNDS only)',
    recordedExpenses: 'Expense.occurred_at (RECORDED only)',
    financeAdjustments: 'FinanceAdjustment.created_at',
    paymentExceptionQueue: 'PaymentException.received_at',
    reconciliationStatus: 'ReconciliationRecord.reconciled_at',
  },
  currencyPolicy: 'Currencies remain separate.',
  metrics: {
    bookingValue: [
      { currency: 'IDR', bookingStatus: 'CONFIRMED', amount: '100.00', bookingCount: 1 },
    ],
    recognizedInflow: [{ currency: 'IDR', amount: '50.00', recordCount: 1 }],
    outstandingObligation: [{ currency: 'IDR', amount: '50.00', bookingCount: 1 }],
    refundOutflow: [{ currency: 'IDR', amount: '0.00', recordCount: 0 }],
    exceptionalRefundCashOut: [],
    paymentExceptionReturnCashOut: [],
    recordedExpenses: [{ currency: 'IDR', amount: '10.00', recordCount: 1 }],
    financeAdjustments: [],
    paymentExceptionQueue: [],
    reconciliationStatus: [],
  },
};

describe('FinanceReportService', () => {
  const overview = { getOverview: vi.fn(), getOverviewFromDatabase: vi.fn() };
  let service: FinanceReportService;

  beforeEach(() => {
    vi.resetAllMocks();
    overview.getOverview.mockResolvedValue(snapshot);
    overview.getOverviewFromDatabase.mockResolvedValue(snapshot);
    service = new FinanceReportService(overview as never);
  });

  it('projects the selected allowlisted metric and its canonical date basis from the overview snapshot', async () => {
    await expect(
      service.getReport('recorded-expenses', { from: '2026-12-01', to: '2026-12-27' }),
    ).resolves.toEqual({
      reportKey: 'recorded-expenses',
      dataAsOf: snapshot.dataAsOf,
      dateFilters: snapshot.dateFilters,
      metricDateBase: 'Expense.occurred_at (RECORDED only)',
      currencyPolicy: snapshot.currencyPolicy,
      rows: snapshot.metrics.recordedExpenses,
    });
    expect(overview.getOverview).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-27' });
  });

  it('projects a report using the explicitly supplied restricted reader connection', async () => {
    const reader = { $transaction: vi.fn() };
    await expect(
      service.getReportFromReader('recorded-expenses', {}, reader as never),
    ).resolves.toMatchObject({
      reportKey: 'recorded-expenses',
      rows: snapshot.metrics.recordedExpenses,
    });
    expect(overview.getOverviewFromDatabase).toHaveBeenCalledWith(reader, {});
    expect(overview.getOverview).not.toHaveBeenCalled();
  });

  it('maps every canonical D3 metric to a report key without recomputing figures', async () => {
    const keys = [
      'booking-value',
      'recognized-inflow',
      'outstanding-obligation',
      'refund-outflow',
      'exceptional-refund-cash-out',
      'payment-exception-return-cash-out',
      'recorded-expenses',
      'finance-adjustments',
      'payment-exception-queue',
      'reconciliation-status',
    ];
    for (const key of keys) {
      const result = await service.getReport(key, {});
      expect(Array.isArray(result.rows)).toBe(true);
      expect(result.currencyPolicy).toBe(snapshot.currencyPolicy);
      expect(result.metricDateBase.length).toBeGreaterThan(0);
    }
    expect(overview.getOverview).toHaveBeenCalledTimes(keys.length);
  });

  it('rejects report keys outside the server allowlist before querying the overview', async () => {
    await expect(service.getReport('users;DROP_TABLE', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(overview.getOverview).not.toHaveBeenCalled();
  });
});
