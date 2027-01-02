import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceReportExportService } from '../../../../src/modules/finance-overview/finance-report-export.service.js';

describe('FinanceReportExportService', () => {
  const tx = { $queryRawUnsafe: vi.fn(), $executeRawUnsafe: vi.fn() };
  const prisma = { $transaction: vi.fn(), $queryRawUnsafe: vi.fn() };
  const reports = { getReport: vi.fn() },
    storage = { read: vi.fn() },
    audit = { record: vi.fn() };
  const databases = { isConfigured: true, isConnected: true };
  let service: FinanceReportExportService;
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.FINANCE_EXPORT_INSTALLATION_ID = 'nun-ci';
    prisma.$transaction.mockImplementation((callback: (client: typeof tx) => unknown) =>
      callback(tx),
    );
    reports.getReport.mockResolvedValue({
      reportKey: 'recorded-expenses',
      dateFilters: { from: '2026-12-01T00:00:00.000Z', to: '2026-12-27T00:00:00.000Z' },
      metricDateBase: 'Expense.occurred_at (RECORDED only)',
    });
    tx.$queryRawUnsafe.mockImplementation((query: string) => {
      if (query.includes('SELECT request_hash')) return [];
      if (query.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-id' }];
      if (query.includes('SELECT id,report_key'))
        return [
          {
            id: 'job-id',
            reportKey: 'recorded-expenses',
            status: 'QUEUED',
            normalizedFilters: { from: '2026-12-01T00:00:00.000Z', to: '2026-12-27T00:00:00.000Z' },
            rowCount: null,
            dataAsOf: null,
            createdAt: new Date('2026-12-27T00:00:00.000Z'),
            completedAt: null,
            expiresAt: null,
            failureCode: null,
          },
        ];
      return [];
    });
    service = new FinanceReportExportService(
      prisma as never,
      reports as never,
      storage as never,
      audit as never,
      databases as never,
    );
  });
  it('creates a requester-scoped job and records an audit event', async () => {
    const result = await service.create(
      {
        reportKey: 'recorded-expenses',
        from: '2026-12-01',
        to: '2026-12-27',
        reason: 'Monthly finance reporting and reconciliation.',
      },
      'key-1',
      'user-id',
      { requestId: 'request-1' },
    );
    expect(result.status).toBe('QUEUED');
    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO finance_report_export_jobs'),
      expect.any(String),
      'recorded-expenses',
      'user-id',
      expect.any(String),
      expect.any(String),
      expect.any(String),
      expect.any(String),
      expect.any(String),
    );
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'FINANCE_REPORT_EXPORT_REQUESTED',
        reason: 'Monthly finance reporting and reconciliation.',
      }),
    );
  });
  it('requires an idempotency key before querying or writing', async () => {
    await expect(
      service.create(
        { reportKey: 'recorded-expenses', reason: 'Monthly finance reporting and reconciliation.' },
        undefined,
        'user-id',
        { requestId: 'r' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reports.getReport).not.toHaveBeenCalled();
  });
  it('fails closed when dedicated export worker connections are unavailable', async () => {
    databases.isConfigured = false;
    await expect(
      service.create(
        { reportKey: 'recorded-expenses', reason: 'Monthly finance reporting and reconciliation.' },
        'key-1',
        'user-id',
        { requestId: 'r' },
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(reports.getReport).not.toHaveBeenCalled();
    databases.isConfigured = true;
  });
  it('rejects idempotency key reuse for a different request', async () => {
    tx.$queryRawUnsafe.mockImplementation((query: string) =>
      query.includes('SELECT request_hash')
        ? [{ request_hash: 'different', response_reference: 'job-id' }]
        : [],
    );
    await expect(
      service.create(
        { reportKey: 'recorded-expenses', reason: 'Monthly finance reporting and reconciliation.' },
        'key-1',
        'user-id',
        { requestId: 'r' },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('requires a reason and records an audit event for private downloads', async () => {
    prisma.$queryRawUnsafe.mockResolvedValue([
      {
        id: 'job-id',
        reportKey: 'recorded-expenses',
        status: 'SUCCEEDED',
        normalizedFilters: {},
        rowCount: '1',
        dataAsOf: new Date('2026-12-27T00:00:00.000Z'),
        createdAt: new Date('2026-12-27T00:00:00.000Z'),
        completedAt: new Date('2026-12-27T00:01:00.000Z'),
        expiresAt: new Date('2026-12-28T00:01:00.000Z'),
        expired: false,
        failureCode: null,
        storageKey: 'private-key',
        checksum: 'a'.repeat(64),
      },
    ]);
    storage.read.mockResolvedValue(Buffer.from('csv'));
    const result = await service.getDownload(
      'job-id',
      'user-id',
      'Monthly finance report download.',
      { requestId: 'download-1' },
    );
    expect(result.content.toString()).toBe('csv');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'FINANCE_REPORT_DOWNLOADED',
        reason: 'Monthly finance report download.',
      }),
    );
    await expect(
      service.getDownload('job-id', 'user-id', 'short', { requestId: 'download-2' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('returns an expired response after the worker marks an export EXPIRED', async () => {
    prisma.$queryRawUnsafe.mockResolvedValue([
      {
        id: 'job-id',
        reportKey: 'recorded-expenses',
        status: 'EXPIRED',
        normalizedFilters: {},
        rowCount: null,
        dataAsOf: null,
        createdAt: new Date('2026-12-27T00:00:00.000Z'),
        completedAt: new Date('2026-12-27T00:01:00.000Z'),
        expiresAt: new Date('2026-12-28T00:01:00.000Z'),
        expired: true,
        failureCode: null,
        storageKey: null,
        checksum: null,
      },
    ]);
    await expect(
      service.getDownload('job-id', 'user-id', 'Monthly finance report download.', {
        requestId: 'download-expired',
      }),
    ).rejects.toBeInstanceOf(GoneException);
    expect(storage.read).not.toHaveBeenCalled();
  });
  it('keeps FAILED exports in NOT_READY rather than treating them as expired', async () => {
    prisma.$queryRawUnsafe.mockResolvedValue([
      {
        id: 'job-id',
        reportKey: 'recorded-expenses',
        status: 'FAILED',
        normalizedFilters: {},
        rowCount: null,
        dataAsOf: null,
        createdAt: new Date('2026-12-27T00:00:00.000Z'),
        completedAt: new Date('2026-12-27T00:01:00.000Z'),
        expiresAt: null,
        expired: false,
        failureCode: 'FINANCE_EXPORT_PROCESSING_FAILED',
        storageKey: null,
        checksum: null,
      },
    ]);
    await expect(
      service.getDownload('job-id', 'user-id', 'Monthly finance report download.', {
        requestId: 'download-failed',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(storage.read).not.toHaveBeenCalled();
  });
  it('does not disclose jobs belonging to another requester', async () => {
    prisma.$queryRawUnsafe.mockResolvedValue([]);
    await expect(service.getStatus('job-id', 'other-user')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
