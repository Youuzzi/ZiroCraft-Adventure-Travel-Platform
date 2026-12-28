import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { FinanceAdjustmentService } from '../../../../src/modules/finance-adjustment/finance-adjustment.service.js';

const actorId = '22222222-2222-4222-8222-222222222222';
const context = {
  requestId: '55555555-5555-4555-8555-555555555555',
  sourceIp: '127.0.0.1',
  userAgent: 'vitest',
};
const sourceId = '11111111-1111-4111-8111-111111111111';
const referenceId = '33333333-3333-4333-8333-333333333333';
const body = {
  referenceType: 'BOOKING',
  referenceId,
  amount: '125000',
  reason: 'Correct an operational reporting discrepancy',
};

function setup(handler: (sql: string) => unknown[], sourceExists = true) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('set_config')) return [];
    if (sql.includes('FROM bookings') && sourceExists) return [{ id: referenceId }];
    return handler(sql);
  });
  const execute = vi.fn<(...args: unknown[]) => Promise<number>>().mockResolvedValue(1);
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) };
  return {
    service: new FinanceAdjustmentService(prisma, audit as never),
    prisma,
    query,
    execute,
    audit,
  };
}

describe('FinanceAdjustmentService', () => {
  it('creates a signed reporting-only adjustment with an idempotency record', async () => {
    const created = {
      id: sourceId,
      reference_type: 'BOOKING',
      reference_id: referenceId,
      amount: '125000.00',
      currency: 'IDR',
      reason: body.reason,
      reversal_of_adjustment_id: null,
      idempotency_record_id: 'idempotency-id',
      created_at: new Date(),
    };
    const { service, execute } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM finance_adjustments')) return [created];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(service.create(body, 'adjustment-key', actorId, context)).resolves.toEqual(
      created,
    );
    expect(execute).toHaveBeenCalledOnce();
  });

  it('derives a full opposite reversal from the locked source row', async () => {
    const source = {
      id: sourceId,
      reference_type: 'BOOKING',
      reference_id: referenceId,
      amount: '125000.00',
      currency: 'IDR',
      reversal_of_adjustment_id: null,
    };
    const { service, execute } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM finance_adjustments') && sql.includes('FOR UPDATE')) return [source];
      return [
        {
          id: '44444444-4444-4444-8444-444444444444',
          reference_type: 'BOOKING',
          reference_id: referenceId,
          amount: '-125000.00',
          currency: 'IDR',
          reason: 'Reverse incorrect reporting adjustment',
          reversal_of_adjustment_id: sourceId,
          idempotency_record_id: 'idempotency-id',
          created_at: new Date(),
        },
      ];
    });
    const result = await service.create(
      {
        reason: 'Reverse incorrect reporting adjustment',
        reversalOfAdjustmentId: sourceId,
      },
      'reversal-key',
      actorId,
      context,
    );
    expect(result.amount).toBe('-125000.00');
    expect(result.reversal_of_adjustment_id).toBe(sourceId);
    expect(execute).toHaveBeenCalledOnce();
  });

  it('rejects caller-supplied partial reversal fields', async () => {
    const source = {
      id: sourceId,
      reference_type: 'BOOKING',
      reference_id: referenceId,
      amount: '125000.00',
      currency: 'IDR',
      reversal_of_adjustment_id: null,
    };
    const { service, execute } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM finance_adjustments')) return [source];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.create(
        {
          reason: 'Reverse incorrect reporting adjustment',
          reversalOfAdjustmentId: sourceId,
          amount: '-100',
        },
        'partial-key',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects reversal of a reversal and missing sources', async () => {
    const { service } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM finance_adjustments'))
        return [
          {
            id: sourceId,
            reference_type: 'BOOKING',
            reference_id: referenceId,
            amount: '-125000.00',
            currency: 'IDR',
            reversal_of_adjustment_id: '55555555-5555-4555-8555-555555555555',
          },
        ];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      service.create(
        {
          reason: 'Reverse an already reversed adjustment',
          reversalOfAdjustmentId: sourceId,
        },
        'second-reversal',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const missing = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM bookings')) return [];
      if (sql.includes('FROM bookings')) return [];
      if (sql.includes('FROM finance_adjustments')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      missing.service.create(
        {
          reason: 'Reverse a missing adjustment source',
          reversalOfAdjustmentId: sourceId,
        },
        'missing-source',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('replays the first adjustment for an exact idempotent request', async () => {
    const { createHash } = await import('node:crypto');
    const canonical = {
      referenceType: body.referenceType,
      referenceId: body.referenceId,
      amount: body.amount,
      currency: 'IDR',
      reason: body.reason,
      reversalOfAdjustmentId: null,
    };
    const requestHash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    const original = {
      id: sourceId,
      reference_type: 'BOOKING',
      reference_id: referenceId,
      amount: '125000.00',
      currency: 'IDR',
      reason: body.reason,
      reversal_of_adjustment_id: null,
      idempotency_record_id: 'idempotency-id',
      created_at: new Date(),
    };
    const { service, execute } = setup((sql) => {
      if (sql.includes('FROM idempotency_records'))
        return [
          {
            request_hash: requestHash,
            response_reference: sourceId,
          },
        ];
      if (sql.includes('FROM finance_adjustments')) return [original];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(service.create(body, 'same-key', actorId, context)).resolves.toEqual(original);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects unsupported or missing FinanceAdjustment source contexts', async () => {
    const unsupported = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    await expect(
      unsupported.service.create(
        {
          ...body,
          referenceType: 'UNSUPPORTED_SOURCE',
        },
        'unsupported-source-key',
        actorId,
        context,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const missing = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM bookings')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    }, false);
    await expect(
      missing.service.create(body, 'missing-source-key', actorId, context),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('assigns IDR internally instead of accepting a caller currency', async () => {
    const { service, execute } = setup((sql) => {
      if (sql.includes('FROM idempotency_records')) return [];
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idempotency-id' }];
      if (sql.includes('FROM finance_adjustments'))
        return [
          {
            id: sourceId,
            reference_type: 'BOOKING',
            reference_id: referenceId,
            amount: '125000.00',
            currency: 'IDR',
            reason: body.reason,
            reversal_of_adjustment_id: null,
            idempotency_record_id: 'idempotency-id',
            created_at: new Date(),
          },
        ];
      return [];
    });
    await service.create(body, 'fixed-idr', actorId, context);
    expect(execute.mock.calls[0]?.[5]).toBe('IDR');
  });

  it('rejects idempotency-key payload mismatch and missing keys', async () => {
    const { service } = setup((sql) =>
      sql.includes('FROM idempotency_records')
        ? [{ request_hash: 'different', response_reference: sourceId }]
        : [],
    );
    await expect(service.create(body, 'reused-key', actorId, context)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.create(body, undefined, actorId, context)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('lists adjustments with validated filters and records an audit event', async () => {
    const rows = [
      {
        id: sourceId,
        reference_type: 'BOOKING',
        reference_id: referenceId,
        amount: '10.00',
        currency: 'IDR',
        reason: 'Reporting correction',
        reversal_of_adjustment_id: null,
        idempotency_record_id: null,
        created_at: new Date(),
      },
    ];
    const { service, audit } = setup((sql) =>
      sql.includes('FROM finance_adjustments') ? rows : [],
    );
    await expect(
      service.list(
        { referenceType: 'booking', currency: 'IDR', limit: '25', offset: '0' },
        actorId,
        context,
      ),
    ).resolves.toEqual(rows);
    expect(audit.record).toHaveBeenCalledOnce();
  });

  it('rejects invalid adjustment list filters and pagination', async () => {
    const { service, prisma } = setup(() => []);
    await expect(
      service.list({ referenceType: 'UNKNOWN' }, actorId, context),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list({ currency: 'USD' }, actorId, context)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ limit: '101' }, actorId, context)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
