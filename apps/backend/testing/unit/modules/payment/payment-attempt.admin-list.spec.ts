import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '@zirocraft/database';
import { PaymentAttemptService } from '../../../../src/modules/payment/payment-attempt.service.js';
import { MidtransService } from '../../../../src/modules/payment/midtrans.service.js';
import { PaymentAllocationService } from '../../../../src/modules/payment/payment-allocation.service.js';
import { PublicAccessGrantService } from '../../../../src/modules/public-access/public-access-grant.service.js';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';
import { CapacityAllocationService } from '../../../../src/modules/scheduling/capacity-allocation.service.js';

describe('PaymentAttemptService admin listing', () => {
  function createService(queryRaw: ReturnType<typeof vi.fn>) {
    return new PaymentAttemptService(
      { $queryRawUnsafe: queryRaw } as unknown as PrismaService,
      {} as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      {} as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );
  }
  it('returns a paginated non-PII attempt projection with Booking and Trip references', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'attempt-1',
          booking_reference: 'NUN-BOOK-1',
          trip_title: 'Gunung A',
          departure_reference: 'DEP-1',
          payment_stage: 'DEPOSIT',
          amount: '500000.00',
          currency: 'IDR',
          status: 'PENDING',
          provider_status: 'pending',
          provider_order_reference: 'NUN-ORDER-1',
          created_at: new Date('2026-12-24T00:00:00Z'),
          provider_expires_at: null,
        },
      ])
      .mockResolvedValueOnce([{ total: 1n }]);
    const result = await createService(queryRaw).listAttempts({
      q: 'NUN-BOOK',
      status: 'pending',
      limit: '10',
      offset: '0',
    });
    expect(result.meta).toEqual({ limit: 10, offset: 0, total: 1 });
    expect(result.data[0]).toMatchObject({
      id: 'attempt-1',
      bookingReference: 'NUN-BOOK-1',
      tripTitle: 'Gunung A',
      paymentStage: 'DEPOSIT',
      status: 'PENDING',
    });
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw.mock.calls[0]?.[1]).toBe('%NUN-BOOK%');
    expect(queryRaw.mock.calls[0]?.[2]).toBe('PENDING');
  });
  it('hides non-actionable Snap-only attempts from the default list but keeps targeted Booking search available', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 0n }]);
    await createService(queryRaw).listAttempts({});
    const defaultQuery = String(queryRaw.mock.calls[0]?.[0] ?? '');
    expect(defaultQuery).toContain('attempt.provider_status IS NOT NULL');
    expect(defaultQuery).toContain('MIDTRANS_STATUS_NOT_SELECTED');
    expect(defaultQuery).toContain('MIDTRANS_STATUS_NOT_FOUND');
    expect(defaultQuery).toContain(
      "attempt.status IN ('PENDING', 'FAILED', 'CANCELLED') AND ((attempt.provider_status IS NOT NULL AND attempt.provider_status NOT IN ('MIDTRANS_STATUS_NOT_FOUND', 'MIDTRANS_STATUS_NOT_SELECTED')) OR attempt.provider_transaction_reference IS NOT NULL)",
    );
    expect(defaultQuery).toContain(
      "attempt.created_at <= clock_timestamp() - INTERVAL '30 seconds'",
    );
    expect(defaultQuery).toContain('$1::text IS NOT NULL');

    const searchedQuery = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 0n }]);
    await createService(searchedQuery).listAttempts({ q: 'NUN-BOOK-1' });
    expect(String(searchedQuery.mock.calls[0]?.[0] ?? '')).toContain('$1::text IS NOT NULL');
  });
  it('rejects unsupported status filters and unsafe pagination', async () => {
    const service = createService(vi.fn());
    await expect(service.listAttempts({ status: 'NOT_A_STATUS' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.listAttempts({ limit: '101' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
