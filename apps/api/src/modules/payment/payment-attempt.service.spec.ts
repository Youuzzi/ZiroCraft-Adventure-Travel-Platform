import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import { PublicAccessGrantService } from '../public-access/public-access-grant.service.js';
import { CapacityAllocationService } from '../scheduling/capacity-allocation.service.js';
import { MidtransService } from './midtrans.service.js';
import { PaymentAllocationService } from './payment-allocation.service.js';
import { PaymentAttemptService } from './payment-attempt.service.js';

describe('PaymentAttemptService Midtrans notification boundary', () => {
  let midtrans: { verifyNotificationSignature: ReturnType<typeof vi.fn>; getTransactionStatus: ReturnType<typeof vi.fn> };
  let service: PaymentAttemptService;

  beforeEach(() => {
    midtrans = {
      verifyNotificationSignature: vi.fn(),
      getTransactionStatus: vi.fn(),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const prisma = { $transaction: vi.fn(async (callback: (tx: object) => Promise<unknown>) => callback({})) };
    service = new PaymentAttemptService(
      prisma as unknown as PrismaService,
      midtrans as unknown as MidtransService,
      {} as PaymentAllocationService,
      {} as PublicAccessGrantService,
      audit as unknown as AuditService,
      {} as OutboxService,
      {} as CapacityAllocationService,
    );
  });

  it('rejects invalid signatures before querying provider status', async () => {
    midtrans.verifyNotificationSignature.mockReturnValue(false);
    await expect(service.handleNotification({ order_id: 'NUN-ORDER' } as never, 'request-1')).rejects.toMatchObject({
      response: { code: 'MIDTRANS_NOTIFICATION_SIGNATURE_INVALID' },
    });
    expect(midtrans.getTransactionStatus).not.toHaveBeenCalled();
  });

  it('acknowledges a signed notification when Midtrans has no transaction status yet', async () => {
    midtrans.verifyNotificationSignature.mockReturnValue(true);
    midtrans.getTransactionStatus.mockResolvedValue(null);
    await expect(service.handleNotification({ order_id: 'NUN-ORDER' } as never, 'request-2')).resolves.toEqual({
      accepted: true,
      outcome: 'STATUS_NOT_AVAILABLE',
    });
  });
});
