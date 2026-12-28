import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import type { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { PaymentExceptionsService } from '../../../../src/modules/payment-exceptions/payment-exceptions.service.js';

const exceptionId = '11111111-1111-4111-8111-111111111111';
const attemptId = '22222222-2222-4222-8222-222222222222';
const actorId = '33333333-3333-4333-8333-333333333333';
const intentId = '44444444-4444-4444-8444-444444444444';
const assetId = '55555555-5555-4555-8555-555555555555';
const ctx = { requestId: '66666666-6666-4666-8666-666666666666' };
const exception = {
  id: exceptionId,
  booking_id: null,
  provider_code: 'MIDTRANS',
  provider_reference: 'provider-ref',
  provider_event_reference: 'event-ref',
  payment_stage: 'DEPOSIT',
  expected_amount: '100.00',
  received_amount: '150.00',
  currency: 'IDR',
  provider_occurred_at: new Date(),
  received_at: new Date(),
  exception_code: 'AMOUNT_MISMATCH',
  status: 'OPEN',
};
const attempt = {
  id: attemptId,
  payment_exception_id: exceptionId,
  attempt_number: 1,
  intended_amount: '50.00',
  currency: 'IDR',
  status: 'PENDING',
  external_reference: null,
  successful_resolution_id: null,
  attempted_at: new Date(Date.now() - 60_000),
};

function setup(queryHandler: (sql: string) => unknown[]) {
  const query = vi.fn(async (sql: string) => queryHandler(sql));
  const execute = vi.fn(async (...args: [string, ...unknown[]]) => {
    void args;
    return 1;
  });
  const tx = { $queryRawUnsafe: query, $executeRawUnsafe: execute, $executeRaw: vi.fn() };
  const prisma = {
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    $queryRawUnsafe: query,
  } as unknown as PrismaService;
  const audit = { record: vi.fn(async () => undefined) } as unknown as AuditService;
  const mediaRuntime = {
    issuePaymentExceptionReturnPayoutProofUploadTarget: vi.fn(async () => ({
      url: 'https://private-upload.example/opaque',
      headers: { 'content-type': 'image/png' },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    })),
    completePaymentExceptionReturnPayoutProofUpload: vi.fn(async (mediaAssetId: string) => ({
      mediaAssetId,
      uploadStatus: 'UPLOADED' as const,
      scanStatus: 'PENDING_SCAN',
      replayed: false,
    })),
  };
  return {
    service: new PaymentExceptionsService(prisma, audit, mediaRuntime as never),
    prisma,
    audit,
    query,
    execute,
    mediaRuntime,
  };
}

describe('PaymentExceptionsService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('audits payment exception list reads in the same transaction', async () => {
    const { service, audit } = setup((sql) => {
      if (sql.includes('FROM payment_exceptions')) return [exception];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await service.list({ limit: 10 }, actorId, ctx);

    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_EXCEPTION_LIST_READ',
        actorUserId: actorId,
      }),
    );
  });

  it('audits payment exception detail reads in the same transaction', async () => {
    const { service, audit } = setup((sql) => {
      if (sql.includes('FROM payment_exceptions')) return [exception];
      if (sql.includes('FROM payment_exception_applications')) return [];
      if (sql.includes('FROM payment_exception_return_payout_attempts')) return [];
      if (sql.includes('FROM payment_exception_resolutions')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await service.detail(exceptionId, actorId, ctx);

    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_EXCEPTION_DETAIL_READ',
        actorUserId: actorId,
        entityId: exceptionId,
      }),
    );
  });

  it('creates a restricted proof upload intent bound to the exact return payout attempt', async () => {
    const { service, execute, audit, mediaRuntime } = setup((sql) => {
      if (
        sql.includes('SELECT payment_exception_id FROM payment_exception_return_payout_attempts')
      ) {
        return [{ payment_exception_id: exceptionId }];
      }
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (
        sql.includes('FROM payment_exception_return_payout_attempts') &&
        sql.includes('FOR UPDATE')
      )
        return [attempt];
      if (sql.includes('FROM media_asset_upload_intents')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const result = await service.createReturnAttemptProofUploadIntent(
      attemptId,
      {
        originalFilename: 'bank-proof.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        checksumSha256: 'a'.repeat(64),
      },
      actorId,
      ctx,
    );

    expect(result).toMatchObject({
      uploadIntentId: expect.any(String),
      mediaAssetId: expect.any(String),
      purpose: 'REFUND_PROOF',
      visibility: 'RESTRICTED',
      uploadUrl: 'https://private-upload.example/opaque',
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[0]?.[0]).toContain('INSERT INTO media_assets');
    expect(execute.mock.calls[1]?.[0]).toContain('media.asset.upload_authorized.v1');
    expect(execute.mock.calls[2]?.[0]).toContain('payment_exception_return_payout_attempt_id');
    expect(mediaRuntime.issuePaymentExceptionReturnPayoutProofUploadTarget).toHaveBeenCalledWith(
      expect.objectContaining({ attemptId, mimeType: 'image/png' }),
      actorId,
      ctx,
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_EXCEPTION_RETURN_PAYOUT_PROOF_INTENT_CREATED',
        entityId: attemptId,
      }),
    );
  });

  it('completes only a proof intent bound to the exact return payout attempt', async () => {
    const { service, mediaRuntime } = setup((sql) => {
      if (
        sql.includes('SELECT payment_exception_id FROM payment_exception_return_payout_attempts')
      ) {
        return [{ payment_exception_id: exceptionId }];
      }
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (
        sql.includes('FROM payment_exception_return_payout_attempts') &&
        sql.includes('FOR UPDATE')
      )
        return [attempt];
      if (sql.includes('FROM media_asset_upload_intents')) return [{ media_asset_id: assetId }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await service.completeReturnAttemptProofUpload(attemptId, intentId, actorId, ctx);

    expect(mediaRuntime.completePaymentExceptionReturnPayoutProofUpload).toHaveBeenCalledWith(
      assetId,
      attemptId,
      actorId,
      ctx,
    );
  });

  it('creates a return payout attempt only within the unapplied receipt ceiling', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-id' }];
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (sql.includes("status IN ('PENDING','UNKNOWN')")) return [];
      if (sql.includes('SUM(applied_amount)')) return [{ applied: '100.00', returned: '0.00' }];
      if (sql.includes('MAX(attempt_number)')) return [{ next_number: 1 }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const result = await service.createReturnAttempt(
      exceptionId,
      '50',
      'Verified excess receipt',
      'create-return-1',
      actorId,
      ctx,
    );

    expect(result).toMatchObject({ attemptNumber: 1, status: 'PENDING' });
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'PAYMENT_EXCEPTION_RETURN_ATTEMPT_CREATED' }),
    );
  });

  it('rejects a return amount that exceeds the remaining receipt ceiling', async () => {
    const { service, execute } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-id' }];
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (sql.includes("status IN ('PENDING','UNKNOWN')")) return [];
      if (sql.includes('SUM(applied_amount)')) return [{ applied: '100.00', returned: '40.00' }];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.createReturnAttempt(
        exceptionId,
        '20',
        'Verified excess receipt',
        'create-return-2',
        actorId,
        ctx,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(execute).not.toHaveBeenCalled();
  });

  it('marks an uncertain payout UNKNOWN and audits the reason', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('SELECT payment_exception_id') && !sql.includes('FOR UPDATE')) {
        return [{ payment_exception_id: exceptionId }];
      }
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-id' }];
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (
        sql.includes('FROM payment_exception_return_payout_attempts') &&
        sql.includes('FOR UPDATE')
      )
        return [attempt];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.markAttemptUnknown(
        attemptId,
        'Provider outcome not confirmed',
        'unknown-key',
        actorId,
        ctx,
      ),
    ).resolves.toEqual({ id: attemptId, status: 'UNKNOWN' });
    expect(execute).toHaveBeenCalledOnce();
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_EXCEPTION_RETURN_ATTEMPT_MARKED_UNKNOWN',
        reason: 'Provider outcome not confirmed',
      }),
    );
  });

  it('finalizes RETURN_FUNDS only with the exact uploaded clean restricted proof intent', async () => {
    const { service, execute, audit } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-id' }];
      if (sql.includes('SELECT payment_exception_id') && !sql.includes('FOR UPDATE')) {
        return [{ payment_exception_id: exceptionId }];
      }
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (
        sql.includes('FROM payment_exception_return_payout_attempts') &&
        sql.includes('FOR UPDATE')
      )
        return [attempt];
      if (sql.includes('SUM(applied_amount)')) return [{ applied: '100.00', returned: '0.00' }];
      if (sql.includes('FROM media_asset_upload_intents')) {
        return [
          {
            id: intentId,
            media_asset_id: assetId,
            purpose: 'REFUND_PROOF',
            status: 'UPLOADED',
            expires_at: new Date(Date.now() - 60_000),
          },
        ];
      }
      if (sql.includes('FROM media_assets'))
        return [
          { id: assetId, purpose: 'REFUND_PROOF', visibility: 'RESTRICTED', scan_status: 'CLEAN' },
        ];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    const result = await service.succeedAttempt(
      attemptId,
      {
        payoutReference: 'bank-transfer-1',
        uploadIntentId: intentId,
        paidAt: new Date().toISOString(),
        reason: 'Return transfer verified',
      },
      'success-key',
      actorId,
      ctx,
    );

    expect(result).toMatchObject({ id: attemptId, status: 'SUCCEEDED' });
    expect(execute).toHaveBeenCalledTimes(4);
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'PAYMENT_EXCEPTION_RETURN_FUNDS_FINALIZED' }),
    );
  });

  it('rejects a proof intent that is not bound to the exact payout attempt', async () => {
    const { service, execute } = setup((sql) => {
      if (sql.includes('INSERT INTO idempotency_records')) return [{ id: 'idem-id' }];
      if (sql.includes('SELECT payment_exception_id') && !sql.includes('FOR UPDATE')) {
        return [{ payment_exception_id: exceptionId }];
      }
      if (sql.includes('FROM payment_exceptions') && sql.includes('FOR UPDATE')) return [exception];
      if (
        sql.includes('FROM payment_exception_return_payout_attempts') &&
        sql.includes('FOR UPDATE')
      )
        return [attempt];
      if (sql.includes('SUM(applied_amount)')) return [{ applied: '100.00', returned: '0.00' }];
      if (sql.includes('FROM media_asset_upload_intents')) return [];
      throw new Error(`Unexpected SQL: ${sql}`);
    });

    await expect(
      service.succeedAttempt(
        attemptId,
        {
          payoutReference: 'bank-transfer-2',
          uploadIntentId: intentId,
          paidAt: new Date().toISOString(),
          reason: 'Return transfer verified',
        },
        'wrong-proof-key',
        actorId,
        ctx,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(execute).not.toHaveBeenCalled();
  });
});
