import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { FinanceReconciliationService } from '../../../../src/modules/finance-reconciliation/finance-reconciliation.service.js';

const actor = '66666666-6666-4666-8666-666666666666';
const recordId = '11111111-1111-4111-8111-111111111111';
const sourceId = '22222222-2222-4222-8222-222222222222';
const context = { requestId: 'm3c-test-request' };
const record = {
  id: recordId,
  source_type: 'PAYMENT_TRANSACTION',
  payment_transaction_id: sourceId,
  refund_payout_id: null,
  refund_payout_exception_id: null,
  payment_exception_resolution_id: null,
  statement_provider: 'BANK_X',
  settlement_account_reference: 'SETTLEMENT-1',
  statement_line_reference: 'LINE-0001',
  reconciled_amount: '100.00',
  currency: 'IDR',
  reconciled_at: new Date('2026-12-12T10:00:00.000Z'),
  reference_note: 'Bank statement line 1',
  creation_channel: 'ADMIN',
  reconciled_by_user_id: actor,
  created_at: new Date(),
};

function setup(handler: (sql: string) => unknown[] = () => []) {
  const query = vi.fn(async (sql: string, ...params: unknown[]) => {
    void params;
    return handler(sql);
  });
  const execute = vi.fn<(...args: [string, ...unknown[]]) => Promise<number>>(async () => 1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    $queryRawUnsafe: query,
    $executeRawUnsafe: execute,
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  return { service: new FinanceReconciliationService(prisma, audit), query, execute, audit };
}

describe('FinanceReconciliationService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('applies typed source, provider, account and date filters with bound SQL parameters', async () => {
    const { service, query, audit } = setup((sql) =>
      sql.includes('FROM reconciliation_records rr') ? [record] : [],
    );
    const rows = await service.list(
      {
        limit: 10,
        offset: 5,
        sourceType: 'PAYMENT_TRANSACTION',
        sourceId,
        statementProvider: 'bank_x',
        settlementAccountReference: 'SETTLEMENT-1',
        reconciledFrom: '2026-12-12T00:00:00.000Z',
        reconciledTo: '2026-12-12T23:59:59.000Z',
      },
      actor,
      context,
    );
    expect(rows).toEqual([record]);
    const call = query.mock.calls.find(([sql]) => sql.includes('FROM reconciliation_records rr'));
    expect(call?.[0]).toContain('rr.source_type = $1');
    expect(call?.[0]).toContain('rr.payment_transaction_id = $2::uuid');
    expect(call?.[0]).toContain('rr.statement_provider = $3');
    expect(call?.[0]).toContain('AS discrepancy_status');
    expect(call?.[1]).toEqual('PAYMENT_TRANSACTION');
    expect(call?.[2]).toEqual(sourceId);
    expect(call?.[3]).toEqual('BANK_X');
    expect(call?.[4]).toEqual('SETTLEMENT-1');
    expect(call?.[5]).toEqual('2026-12-12T00:00:00.000Z');
    expect(call?.[6]).toEqual('2026-12-12T23:59:59.000Z');
    expect(call?.[7]).toEqual(10);
    expect(call?.[8]).toEqual(5);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'FINANCE_RECONCILIATION_LIST_READ' }),
    );
  });

  it('rejects unknown source type filters before querying the database', async () => {
    const { service, query } = setup();
    await expect(service.list({ sourceType: 'UNSUPPORTED' }, actor, context)).rejects.toMatchObject(
      { response: { code: 'INVALID_RECONCILIATION_FILTER' } },
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('creates a typed Admin match with actor-bound idempotency and audit', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('SELECT id, request_hash, response_reference')) return [];
      if (sql.includes('INSERT INTO idempotency_records'))
        return [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }];
      if (sql.includes('SELECT * FROM reconciliation_records')) return [record];
      return [];
    });
    const result = await service.create(
      {
        sourceType: 'PAYMENT_TRANSACTION',
        sourceId,
        statementProvider: 'bank_x',
        settlementAccountReference: 'SETTLEMENT-1',
        statementLineReference: 'LINE-0001',
        reconciledAmount: '100',
        reconciledAt: '2026-12-12T10:00:00.000Z',
        referenceNote: 'Bank statement line 1',
      },
      'm3c-create-1',
      actor,
      context,
    );

    expect(result).toEqual(record);
    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls.some(([sql]) => sql.includes('payment_transaction_id'))).toBe(true);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'FINANCE_RECONCILIATION_CREATED' }),
    );
  });

  it('replays the first result for the same idempotency key and canonical payload', async () => {
    const input = {
      sourceType: 'PAYMENT_TRANSACTION' as const,
      sourceId,
      statementProvider: 'bank_x',
      settlementAccountReference: 'SETTLEMENT-1',
      statementLineReference: 'LINE-0001',
      reconciledAmount: '100',
      reconciledAt: '2026-12-12T10:00:00.000Z',
      referenceNote: 'Bank statement line 1',
    };
    const canonical = {
      sourceType: input.sourceType,
      sourceId,
      statementProvider: 'BANK_X',
      settlementAccountReference: input.settlementAccountReference,
      statementLineReference: input.statementLineReference,
      reconciledAmount: '100',
      currency: 'IDR',
      reconciledAt: new Date(input.reconciledAt).toISOString(),
      referenceNote: input.referenceNote,
    };
    const requestHash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    const { service, execute, audit } = setup((sql) =>
      sql.includes('SELECT id, request_hash, response_reference')
        ? [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              request_hash: requestHash,
              response_reference: recordId,
            },
          ]
        : sql.includes('SELECT * FROM reconciliation_records')
          ? [record]
          : [],
    );
    await expect(service.create(input, 'm3c-replay-1', actor, context)).resolves.toEqual(record);
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects reuse of an idempotency key with a different canonical payload', async () => {
    const original = {
      sourceType: 'PAYMENT_TRANSACTION' as const,
      sourceId,
      statementProvider: 'BANK_X',
      settlementAccountReference: 'SETTLEMENT-1',
      statementLineReference: 'LINE-0001',
      reconciledAmount: '100',
      currency: 'IDR',
      reconciledAt: '2026-12-12T10:00:00.000Z',
      referenceNote: 'Bank statement line 1',
    };
    const requestHash = createHash('sha256').update(JSON.stringify(original)).digest('hex');
    const { service, execute } = setup((sql) =>
      sql.includes('SELECT id, request_hash, response_reference')
        ? [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              request_hash: requestHash,
              response_reference: recordId,
            },
          ]
        : [],
    );
    await expect(
      service.create({ ...original, reconciledAmount: '99' }, 'm3c-replay-2', actor, context),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_CONFLICT' } });
    expect(execute).not.toHaveBeenCalled();
  });
  it('locks the canonical source before the original match and records one full reversal', async () => {
    const reversal = {
      id: '33333333-3333-4333-8333-333333333333',
      reconciliation_record_id: recordId,
      reversed_amount: '100.00',
    };
    const { service, query, execute, audit } = setup((sql) => {
      if (sql.includes('SELECT source_type, payment_transaction_id'))
        return [
          {
            source_type: 'PAYMENT_TRANSACTION',
            payment_transaction_id: sourceId,
            refund_payout_id: null,
            refund_payout_exception_id: null,
            payment_exception_resolution_id: null,
          },
        ];
      if (sql.includes('SELECT id FROM payment_transactions') && sql.includes('FOR UPDATE'))
        return [{ id: sourceId }];
      if (sql.includes('SELECT id, reconciled_amount::text FROM reconciliation_records'))
        return [{ id: recordId, reconciled_amount: '100.00' }];
      if (sql.includes('SELECT id, request_hash, response_reference')) return [];
      if (sql.includes('INSERT INTO idempotency_records'))
        return [{ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }];
      if (sql.includes('SELECT id FROM reconciliation_reversals')) return [];
      if (sql.includes('SELECT * FROM reconciliation_reversals')) return [reversal];
      return [];
    });
    const result = await service.reverse(
      recordId,
      'Correct bank statement match',
      'CASE-2026-001',
      'm3c-reverse-1',
      actor,
      context,
    );

    expect(result).toEqual(reversal);
    const calls = query.mock.calls.map(([sql]) => sql);
    expect(
      calls.findIndex(
        (sql) => sql.includes('FROM payment_transactions') && sql.includes('FOR UPDATE'),
      ),
    ).toBeLessThan(
      calls.findIndex(
        (sql) => sql.includes('FROM reconciliation_records') && sql.includes('FOR UPDATE'),
      ),
    );
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'FINANCE_RECONCILIATION_REVERSED' }),
    );
  });

  it('replays a completed reversal for the same idempotency key and payload', async () => {
    const reason = 'Correct bank statement match';
    const evidenceReference = 'CASE-2026-001';
    const reversal = {
      id: '33333333-3333-4333-8333-333333333333',
      reconciliation_record_id: recordId,
      reversed_amount: '100.00',
    };
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ reconciliationId: recordId, reason, evidenceReference }))
      .digest('hex');
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('SELECT source_type, payment_transaction_id'))
        return [
          {
            source_type: 'PAYMENT_TRANSACTION',
            payment_transaction_id: sourceId,
            refund_payout_id: null,
            refund_payout_exception_id: null,
            payment_exception_resolution_id: null,
          },
        ];
      if (sql.includes('SELECT id FROM payment_transactions') && sql.includes('FOR UPDATE'))
        return [{ id: sourceId }];
      if (sql.includes('SELECT id, reconciled_amount::text FROM reconciliation_records'))
        return [{ id: recordId, reconciled_amount: '100.00' }];
      if (sql.includes('SELECT id, request_hash, response_reference'))
        return [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            request_hash: requestHash,
            response_reference: reversal.id,
          },
        ];
      if (sql.includes('SELECT * FROM reconciliation_reversals')) return [reversal];
      return [];
    });
    await expect(
      service.reverse(recordId, reason, evidenceReference, 'm3c-reverse-replay', actor, context),
    ).resolves.toEqual(reversal);
    expect(execute).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects reversal idempotency-key reuse with a different payload', async () => {
    const reason = 'Correct bank statement match';
    const evidenceReference = 'CASE-2026-001';
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ reconciliationId: recordId, reason, evidenceReference }))
      .digest('hex');
    const { service, execute } = setup((sql) => {
      if (sql.includes('SELECT source_type, payment_transaction_id'))
        return [
          {
            source_type: 'PAYMENT_TRANSACTION',
            payment_transaction_id: sourceId,
            refund_payout_id: null,
            refund_payout_exception_id: null,
            payment_exception_resolution_id: null,
          },
        ];
      if (sql.includes('SELECT id FROM payment_transactions') && sql.includes('FOR UPDATE'))
        return [{ id: sourceId }];
      if (sql.includes('SELECT id, reconciled_amount::text FROM reconciliation_records'))
        return [{ id: recordId, reconciled_amount: '100.00' }];
      if (sql.includes('SELECT id, request_hash, response_reference'))
        return [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            request_hash: requestHash,
            response_reference: '33333333-3333-4333-8333-333333333333',
          },
        ];
      return [];
    });
    await expect(
      service.reverse(
        recordId,
        'Changed reversal reason',
        evidenceReference,
        'm3c-reverse-conflict',
        actor,
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_CONFLICT' } });
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects non-positive reconciliation amounts before persistence', async () => {
    const { service, execute } = setup();
    await expect(
      service.create(
        {
          sourceType: 'PAYMENT_TRANSACTION',
          sourceId,
          statementProvider: 'BANK_X',
          settlementAccountReference: 'SETTLEMENT-1',
          statementLineReference: 'LINE-0001',
          reconciledAmount: '0',
          reconciledAt: '2026-12-12T10:00:00.000Z',
          referenceNote: 'Bank statement line 1',
        },
        'm3c-create-zero',
        actor,
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'INVALID_RECONCILIATION_FACTS' } });
    expect(execute).not.toHaveBeenCalled();
  });
});
